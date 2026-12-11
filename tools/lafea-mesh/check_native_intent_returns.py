"""Inspect actual native STEP/Gmsh returns. Independently integrate each exterior facet.
No solid FE solver, curved traction exactness or code acceptance claim.
"""
import argparse
import collections
import json
import math
from pathlib import Path


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def sub(a, b):
    return tuple(x-y for x,y in zip(a,b))


def dot(a, b):
    return sum(x*y for x,y in zip(a,b))


def close(a,b,scale):
    assert all(abs(x-y) <= 1e-9*max(1.,scale) for x,y in zip(a,b)), (a,b)


def audit(mesh, intents):
    nodes = {p[0]:p[1:] for p in mesh["nodes"]}
    faces = collections.defaultdict(list)
    for tet in mesh["tetrahedra"]:
        for i in range(4):
            faces[tuple(sorted(tet[:i]+tet[i+1:]))].append(tet[i])
    regions = {r["id"]:r for r in mesh["regions"]}
    results = {r["id"]:r for r in mesh["boundaryConditions"]}
    assert len(results) == len(intents) == 2
    out = []
    for intent in intents:
        result = results[intent["id"]]
        region = regions[intent["regionId"]]
        assert result["solverApplied"] is False
        assert region["state"] == "mapped", (intent["id"],region.get("reason"))
        if intent["kind"] == "support-intent":
            if not intent["fixed"]:
                assert result["state"] == "free" and result["constraints"] == []
            else:
                assert result["state"] == "discretized"
                assert {c["nodeId"] for c in result["constraints"]} == {n for t in region["triangles"] for n in t}
                assert all(c["fixedTranslations"] == intent["fixed"] for c in result["constraints"])
            out.append({"id":intent["id"],"state":result["state"],"constraints":len(result["constraints"])})
            continue
        assert result["state"] == "discretized" and result["endCapThrustApplied"] is False
        force = [0.,0.,0.]; moment = [0.,0.,0.]; area = 0.
        for tri in region["triangles"]:
            a,b,c = [nodes[n] for n in tri]
            opposite = faces[tuple(sorted(tri))]
            assert len(opposite) == 1
            normal = cross(sub(b,a),sub(c,a))
            sign = 1 if dot(normal,sub(nodes[opposite[0]],a)) > 0 else -1
            traction = [sign*intent["pressureMPa"]*v/2 for v in normal]
            center = [(a[i]+b[i]+c[i])/3 for i in range(3)]
            m = cross(center,traction)
            area += math.hypot(*normal)/2
            for i in range(3):
                force[i] += traction[i]; moment[i] += m[i]
        scale = area*intent["pressureMPa"]
        extent = max(math.hypot(*p) for p in nodes.values())
        close(force,result["resultantN"],scale)
        close(moment,result["momentAboutOriginNmm"],scale*extent)
        close([area],[result["areaMm2"]],area)
        nodal = [sum(r["forceN"][i] for r in result["forces"]) for i in range(3)]
        nodal_m = [sum(cross(nodes[r["nodeId"]],r["forceN"])[i] for r in result["forces"]) for i in range(3)]
        close(nodal,force,scale); close(nodal_m,moment,scale*extent)
        out.append({"id":intent["id"],"areaMm2":area,"resultantN":force,"momentNmm":moment})
    return out


def main():
    p=argparse.ArgumentParser()
    p.add_argument("packet",type=Path);p.add_argument("folder",type=Path)
    a=p.parse_args()
    packet=json.loads(a.packet.read_text());manifest=json.loads((a.folder/"manifest.json").read_text())
    targets={r["id"]:r["target"] for r in packet["regions"]}
    rows=[]
    assert len(manifest["records"])==12
    expected={(body,density) for body in packet["bodyIds"] for density in range(3)}
    assert {(r["bodyId"],r["densityIndex"]) for r in manifest["records"]}==expected
    for row in manifest["records"]:
        result={"body":row["bodyId"],"density":row["densityIndex"]}
        try:
            assert row["state"]=="meshed",row
            mesh=json.loads((a.folder/row["mesh"]).read_text())
            intents=[i for i in packet["engineering"]["solverIntents"] if targets[i["regionId"]]==mesh["bodyId"]]
            result.update(state="pass",conditions=audit(mesh,intents))
        except (AssertionError,KeyError,ValueError) as exc:
            result.update(state="fail",reason=str(exc) or "Boundary check failed")
        rows.append(result)
        print("native intent result",json.dumps(result),flush=True)
    (a.folder/"intent-audit.json").write_text(json.dumps(rows,indent=2))
    passed=sum(r["state"]=="pass" for r in rows)
    print("NATIVE INTENT AUDIT: %d/12 mesh cases passed" % passed,flush=True)
    assert passed==12, "Inspect all failed mesh cases in intent-audit.json"


if __name__=="__main__":
    main()
