"""Mesh actual native reference STEP faces and export revision-bound neutral shell handoffs."""
import argparse
import json
import math
from pathlib import Path
import tempfile
import gmsh
from native_solid_mesh import load_step, connectivity
from shell_wall_properties import normal_properties
from native_joint_trace import native_candidate_cycles, identify_chain, paired_trace_plans, prescribe_native_traces, place_native_stations, observed_native_traces, pair_observed_traces

def load_midwall(midwall,temp):
    gmsh.clear()
    gmsh.model.add("midwall")
    for face in midwall["faces"]:
        load_step(face["step"],Path(temp)/"face.step")
    gmsh.model.occ.removeAllDuplicates()
    gmsh.model.occ.synchronize()
    return gmsh.model.getEntities(2)

def native_trace_preflight(packet,requests,temp):
    metrics={}
    for body in packet["bodies"]:
        reqs=requests.get(body["id"],[])
        if not reqs or body.get("midwall",{}).get("state")!="exported":
            continue
        try:
            surfaces=load_midwall(body["midwall"],temp)
            for req in reqs:
                try:
                    metrics[(body["id"],req.get("jointId"))]=native_candidate_cycles(surfaces,req) if req.get("selection")=="native-pair" else identify_chain(surfaces,req)
                except Exception as exc:
                    print("Native trace preflight unresolved: "+str(exc),flush=True)
        except Exception as exc:
            print("Native trace body preflight unresolved: "+str(exc),flush=True)
    return paired_trace_plans(requests,metrics)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("packet",type=Path)
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--sizes",type=float,nargs="+")
    p.add_argument("--workspace-settings",type=Path,help="Explicit source-bound per-body shell mesh sizes")
    p.add_argument("--area-relative-tolerance",type=float)
    p.add_argument("--batch-return",action="store_true")
    a=p.parse_args()
    packet=json.loads(a.packet.read_text())
    job=packet.get("nativeShellJob")
    if job and job.get("schema")!="native-shell-mesher-job/1":
        p.error("Unknown embedded native shell job schema")
    if job:
        if a.sizes is None:
            a.sizes=[job.get("baseSizeMm")]
        if a.area_relative_tolerance is None:
            a.area_relative_tolerance=job.get("areaRelativeTolerance")
    if not a.sizes or not all(isinstance(x,(int,float)) and math.isfinite(x) and x>0 for x in [*a.sizes,a.area_relative_tolerance]):
        p.error("Explicit positive mesh sizes and area tolerance required")
    overrides={}
    joint_traces={}
    if a.workspace_settings or job:
        settings=json.loads(a.workspace_settings.read_text()) if a.workspace_settings else job.get("settings",{})
        if settings.get("schema")!="native-shell-mesh-settings/1" or settings.get("sourceRevision")!=packet.get("revision") or settings.get("sourceBinding")!=packet.get("sourceBinding"):
            p.error("Workspace mesh settings belong to a different CAD source")
        overrides=settings.get("bodySizes",{})
        joint_traces=settings.get("jointTraces",{})
        if not isinstance(joint_traces,dict) or any(k not in {b['id'] for b in packet['bodies']} or not isinstance(v,list) for k,v in joint_traces.items()):
            p.error("Invalid native joint trace settings")
        if not isinstance(overrides,dict) or any(k not in {b["id"] for b in packet["bodies"]} or not isinstance(v,(int,float)) or not math.isfinite(v) or v<=0 for k,v in overrides.items()):
            p.error("Invalid per-body mesh sizes")
    a.output.mkdir(parents=True,exist_ok=True)
    rows=[]
    returned=[]
    gmsh.initialize()
    try:
        gmsh.option.setNumber("General.Terminal",0)
        with tempfile.TemporaryDirectory() as td:
            plans=native_trace_preflight(packet,joint_traces,td) if joint_traces else {}
            for i,b in enumerate(packet["bodies"]):
                m=b.get("midwall",{})
                if m.get("state")!="exported":
                    rows.append({"bodyId":b["id"],"state":"unresolved","reason":m.get("reason","No native midwall")})
                    continue
                for j,size in enumerate([overrides[b["id"]]] if b["id"] in overrides else a.sizes):
                    row={"bodyId":b["id"],"meshSizeMm":size,"thicknessMm":m["thicknessMm"]}
                    try:
                        surfaces=load_midwall(m,td)
                        cad_area=sum(gmsh.model.occ.getMass(2,t) for _,t in surfaces)
                        if abs(cad_area-m["areaMm2"])>m["areaMm2"]*a.area_relative_tolerance:
                            raise ValueError("Native midpoint CAD area differs")
                        gmsh.option.setNumber("Mesh.MeshSizeMin",size)
                        gmsh.option.setNumber("Mesh.MeshSizeMax",size)
                        gmsh.option.setNumber("Mesh.ElementOrder",1)
                        trace_evidence=prescribe_native_traces(surfaces,joint_traces.get(b["id"],[]),{joint:plan for (body,joint),plan in plans.items() if body==b["id"]})
                        if any(r["state"]=="prescribed" for r in trace_evidence):
                            gmsh.model.mesh.generate(1)
                            place_native_stations(trace_evidence)
                        gmsh.model.mesh.generate(2)
                        observed_native_traces(trace_evidence)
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
                        stem.with_suffix(".json").write_text(json.dumps({"schema":"local-stress-shell-mesh-handoff/1","sourceRevision":packet.get("revision"),"sourceBinding":packet.get("sourceBinding"),"units":{"length":"mm"},"referenceVolumeMm3":b.get("volumeMm3"),"referenceAreaMm2":m["areaMm2"],"importedReferenceAreaMm2":cad_area,"meshSizeMm":size,"bodyId":b["id"],"thicknessMm":m["thicknessMm"],"nodes":[[t,*p] for t,p in nodes.items()],"triangles":tris,"sourceRoot":m["sourceRoot"],"offsetModel":m["offsetModel"],"nodeProperties":[{"nodeId":t,**v} for t,v in properties.items()],"nativeJointTraces":trace_evidence},allow_nan=False))
                        returned.append(stem.with_suffix(".json"))
                        row.update(state="meshed",nativeJointTraces=trace_evidence,nodes=len(nodes),triangles=len(tris),areaMm2=area,referenceAreaMm2=cad_area,minThicknessMm=min(v["thicknessMm"] for v in properties.values()),maxThicknessMm=max(v["thicknessMm"] for v in properties.values()))
                    except Exception as exc:
                        row.update(state="unresolved",reason=str(exc))
                    rows.append(row)
                    print("native midpoint "+json.dumps(row),flush=True)
    finally:
        gmsh.finalize()
        (a.output/"manifest.json").write_text(json.dumps(rows,indent=2))
        if joint_traces:
            (a.output/"joint-manifest.json").write_text(json.dumps(pair_observed_traces(rows),indent=2))
    if job or a.batch_return:
        with (a.output/"shell-return-batch.json").open("w") as f:
            header={"schema":"native-shell-return-batch/1","sourceRevision":packet.get("revision"),"sourceBinding":packet.get("sourceBinding"),"jointManifest":pair_observed_traces(rows)}
            f.write(json.dumps(header)[:-1]+', "bundles":[')
            for i,path in enumerate(returned):
                if i: f.write(",")
                f.write(path.read_text())
            f.write("]}")
    expected=sum(1 if b["id"] in overrides else len(a.sizes) for b in packet["bodies"] if b.get("midwall",{}).get("state")=="exported")
    return 0 if sum(r["state"]=="meshed" for r in rows)==expected else 1

if __name__=="__main__":
    raise SystemExit(main())
