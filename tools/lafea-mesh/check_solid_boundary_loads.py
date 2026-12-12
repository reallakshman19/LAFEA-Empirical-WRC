"""Independent analytical boundary integration and mutation checks; no Gmsh dependency."""
from pathlib import Path
import json
import math

source = Path(__file__).with_name("solid_boundary_loads.py").read_text()

def run(text):
    namespace = {}
    exec(compile(text, "solid_boundary_loads.py", "exec"), namespace)
    f = namespace["boundary_conditions"]
    nodes = [[1,0,0,0],[2,2,0,0],[3,0,3,0],[4,0,0,4],[5,0,0,-4]]
    tets = [[1,2,3,4]]
    def region(tris, role="inner", state="mapped"):
        return [{"id":"r","role":role,"state":state,"triangles":tris}]
    pressure = {"id":"p","regionId":"r","kind":"pressure-intent","meshMapping":"mapped","pressureMPa":2.,"thrustBasis":"excluded"}
    support = {"id":"s","regionId":"r","kind":"support-intent","meshMapping":"mapped","fixed":["x","z"]}
    def close(a,b):
        return len(a)==len(b) and all(math.isclose(x,y,abs_tol=1e-12) for x,y in zip(a,b))
    p = f(nodes,tets,region([[1,2,3]]),[pressure])[0]
    assert p["state"]=="discretized" and close(p["resultantN"],[0,0,6]) and close(p["momentAboutOriginNmm"],[6,-4,0]), p
    assert p["endCapThrustApplied"] is False and p["solverApplied"] is False
    assert close(f(nodes,tets,region([[3,2,1]]),[pressure])[0]["resultantN"],[0,0,6])
    assert f(nodes,tets+[[1,2,3,5]],region([[1,2,3]]),[pressure])[0]["state"]=="unresolved"
    assert f(nodes,tets,region([[1,2,3]],"outer"),[pressure])[0]["state"]=="unresolved"
    assert f(nodes,tets,region([[1,2,3],[3,2,1]]),[pressure])[0]["state"]=="unresolved"
    assert f(nodes,tets,region([[1,2,3]]),[{**support,"meshMapping":"free","fixed":[]}])[0]["constraints"]==[]
    assert f(nodes,tets,region([[1,2,3]]),[support])[0]["constraints"]==[{"nodeId":n,"fixedTranslations":["x","z"]} for n in [1,2,3]]
    assert f(nodes,tets,region([[1,2,3]],state="pending"),[support])[0]["state"]=="unresolved"
    for intent in [pressure,support]:
        assert f(nodes,tets,region([[1,2,3]]),[intent],[[3,2,1]])[0]["state"]=="unresolved"
    for fixed in [["r"],["x","x"],[]]:
        assert f(nodes,tets,region([[1,2,3]]),[{**support,"fixed":fixed}])[0]["state"]=="unresolved"
    assert f([*nodes[:3],[4,1,1,0],nodes[4]],tets,region([[1,2,3]]),[pressure])[0]["state"]=="unresolved"
    return p

if __name__ == "__main__":
    p=run(source)
    mutations=[
        ("C1 traction sign","f[j] -= pressure*normal[j]/6","f[j] += pressure*normal[j]/6"),
        ("C2 shared face","tet[i] if key not in opposite else None","tet[i]"),
        ("C3 integration","pressure*normal[j]/6","pressure*normal[j]/3"),
        ("C4 internal conformal face","or k in forbidden or","or"),
        ("C5 invalid restraint","if not isinstance(fixed, list) or not fixed or len(set(fixed)) != len(fixed) or any(a not in ('x', 'y', 'z') for a in fixed):","if False:"),
        ("C6 degenerate tetrahedron","if not math.isfinite(side) or side == 0:","if False:"),
        ("G1 moment","cross(xyz[n],f)[j]","0"),
        ("G2 end-cap claim","endCapThrustApplied=False","endCapThrustApplied=True")]
    results=[]
    for name,old,new in mutations:
        assert source.count(old)==1
        try:
            run(source.replace(old,new))
            state="SURVIVED"
        except AssertionError:
            state="KILLED"
        results.append({"name":name,"status":state})
    print(json.dumps({"force_N":p["resultantN"],"moment_Nmm":p["momentAboutOriginNmm"],"mutations":results},indent=2))
    assert all(r["status"]=="KILLED" for r in results)
