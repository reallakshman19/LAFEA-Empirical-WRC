"""Mesh actual native reference STEP faces and export revision-bound neutral shell handoffs."""
import argparse
import json
import math
from pathlib import Path
import tempfile
import gmsh
from native_solid_mesh import load_step, connectivity
from shell_wall_properties import normal_properties

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("packet",type=Path)
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--sizes",type=float,nargs="+",required=True)
    p.add_argument("--area-relative-tolerance",type=float,required=True)
    a=p.parse_args()
    if not all(math.isfinite(x) and x>0 for x in [*a.sizes,a.area_relative_tolerance]):
        p.error("Explicit positive mesh sizes and area tolerance required")
    packet=json.loads(a.packet.read_text())
    a.output.mkdir(parents=True,exist_ok=True)
    rows=[]
    gmsh.initialize()
    try:
        gmsh.option.setNumber("General.Terminal",0)
        with tempfile.TemporaryDirectory() as td:
            for i,b in enumerate(packet["bodies"]):
                m=b.get("midwall",{})
                if m.get("state")!="exported":
                    rows.append({"bodyId":b["id"],"state":"unresolved","reason":m.get("reason","No native midwall")})
                    continue
                for j,size in enumerate(a.sizes):
                    row={"bodyId":b["id"],"meshSizeMm":size,"thicknessMm":m["thicknessMm"]}
                    try:
                        gmsh.clear()
                        gmsh.model.add("midwall")
                        for face in m["faces"]:
                            load_step(face["step"],Path(td)/"face.step")
                        # Stitch shared geometric edges, not a shell-solid structural connection.
                        gmsh.model.occ.removeAllDuplicates()
                        gmsh.model.occ.synchronize()
                        surfaces=gmsh.model.getEntities(2)
                        cad_area=sum(gmsh.model.occ.getMass(2,t) for _,t in surfaces)
                        if abs(cad_area-m["areaMm2"])>m["areaMm2"]*a.area_relative_tolerance:
                            raise ValueError("Native midpoint CAD area differs")
                        gmsh.option.setNumber("Mesh.MeshSizeMin",size)
                        gmsh.option.setNumber("Mesh.MeshSizeMax",size)
                        gmsh.option.setNumber("Mesh.ElementOrder",1)
                        gmsh.model.mesh.generate(2)
                        tags,flat,_=gmsh.model.mesh.getNodes()
                        nodes={int(t):[float(x) for x in flat[3*k:3*k+3]] for k,t in enumerate(tags)}
                        tris=[r for _,t in surfaces for r in connectivity(2,t,2,3)]
                        area=0
                        for ids in tris:
                            x,y,z=[nodes[k] for k in ids]
                            u=[y[k]-x[k] for k in range(3)]
                            v=[z[k]-x[k] for k in range(3)]
                            f=math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2
                            if f<=0 or not math.isfinite(f): raise ValueError("Degenerate midpoint triangle")
                            area+=f
                        if not tris or abs(area-cad_area)>cad_area*a.area_relative_tolerance:
                            raise ValueError("Midpoint triangle area differs")
                        properties={tag:normal_properties(m,point) for tag,point in nodes.items()}
                        stem=a.output/("shell-%02d-%02d"%(i,j))
                        gmsh.write(str(stem.with_suffix(".msh")))
                        stem.with_suffix(".json").write_text(json.dumps({"schema":"local-stress-shell-mesh-handoff/1","sourceRevision":packet.get("revision"),"sourceBinding":packet.get("sourceBinding"),"units":{"length":"mm"},"referenceVolumeMm3":b.get("volumeMm3"),"referenceAreaMm2":m["areaMm2"],"importedReferenceAreaMm2":cad_area,"meshSizeMm":size,"bodyId":b["id"],"thicknessMm":m["thicknessMm"],"nodes":[[t,*p] for t,p in nodes.items()],"triangles":tris,"sourceRoot":m["sourceRoot"],"offsetModel":m["offsetModel"],"nodeProperties":[{"nodeId":t,**v} for t,v in properties.items()]},allow_nan=False))
                        row.update(state="meshed",nodes=len(nodes),triangles=len(tris),areaMm2=area,referenceAreaMm2=cad_area,minThicknessMm=min(v["thicknessMm"] for v in properties.values()),maxThicknessMm=max(v["thicknessMm"] for v in properties.values()))
                    except Exception as exc:
                        row.update(state="unresolved",reason=str(exc))
                    rows.append(row)
                    print("native midpoint "+json.dumps(row),flush=True)
    finally:
        gmsh.finalize()
        (a.output/"manifest.json").write_text(json.dumps(rows,indent=2))
    return 0 if sum(r["state"]=="meshed" for r in rows)==sum(b.get("midwall",{}).get("state")=="exported" for b in packet["bodies"])*len(a.sizes) else 1

if __name__=="__main__":
    raise SystemExit(main())
