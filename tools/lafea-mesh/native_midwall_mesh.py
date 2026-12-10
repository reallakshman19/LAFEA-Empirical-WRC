"""Mesh actual native reference STEP faces and export revision-bound neutral shell handoffs."""
import argparse
import json
import math
from pathlib import Path
import tempfile
import gmsh
from native_solid_mesh import load_step, connectivity
from shell_wall_properties import normal_properties
from native_host_imprint import attachment_axis, imprint_host
from native_trace_mesh_audit import audit_retained_traces
from shell_return_variants import density_variants, variant_rows, write_shell_return_batches
from native_joint_trace import native_candidate_cycles, identify_chain, paired_trace_plans, prescribe_native_traces, place_native_stations, observed_native_traces, pair_observed_traces

def load_midwall(midwall,temp):
    gmsh.clear()
    gmsh.model.add("midwall")
    for face in midwall["faces"]:
        load_step(face["step"],Path(temp)/"face.step")
    gmsh.model.occ.removeAllDuplicates()
    gmsh.model.occ.synchronize()
    return gmsh.model.getEntities(2)

def prepare_midwall(body,packet,requests,temp,area_tolerance):
    surfaces=load_midwall(body["midwall"],temp)
    effective=[dict(r) for r in requests]
    interior=[r for r in effective if r.get("traceTopology")=="interior"]
    if not interior:
        return surfaces,effective
    try:
        by_id={b["id"]:b for b in packet["bodies"]}
        for req in interior:
            target=req.get("attachmentBodyId")
            if target==body["id"] or target not in by_id or by_id[target].get("midwall",{}).get("state")!="exported":
                raise ValueError("Current straight annular attachment reference required")
            axis=attachment_axis(by_id[target]["midwall"],req.get("maxOffsetMm"))
            surfaces=imprint_host(gmsh,surfaces,axis,area_tolerance)
            req["imprintAxis"]=axis
    except Exception as exc:
        # Ordinary native shell meshing remains available; never remove host
        # material or substitute an exterior loop for a failed imprint.
        surfaces=load_midwall(body["midwall"],temp)
        for req in interior:
            req.pop("imprintAxis",None)
            req["imprintError"]=str(exc)
        print("Native interior imprint unresolved: "+str(exc),flush=True)
    return surfaces,effective

def native_trace_preflight(packet,requests,temp,area_tolerance):
    metrics={}
    for body in packet["bodies"]:
        reqs=requests.get(body["id"],[])
        if not reqs or body.get("midwall",{}).get("state")!="exported":
            continue
        try:
            surfaces,effective=prepare_midwall(body,packet,reqs,temp,area_tolerance)
            for req in effective:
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
    variants=density_variants(packet['bodies'],a.sizes,overrides)
    gmsh.initialize()
    try:
        gmsh.option.setNumber("General.Terminal",0)
        with tempfile.TemporaryDirectory() as td:
            plans=native_trace_preflight(packet,joint_traces,td,a.area_relative_tolerance) if joint_traces else {}
            for i,b in enumerate(packet["bodies"]):
                m=b.get("midwall",{})
                if m.get("state")!="exported":
                    rows.append({"bodyId":b["id"],"densityIndex":None,"state":"unresolved","reason":m.get("reason","No native midwall")})
                    continue
                for j,size in enumerate([overrides[b["id"]]] if b["id"] in overrides else a.sizes):
                    row={"bodyId":b["id"],"densityIndex":None if b["id"] in overrides else j,"meshSizeMm":size,"thicknessMm":m["thicknessMm"]}
                    try:
                        surfaces,effective=prepare_midwall(b,packet,joint_traces.get(b['id'],[]),td,a.area_relative_tolerance)
                        cad_area=sum(gmsh.model.occ.getMass(2,t) for _,t in surfaces)
                        if abs(cad_area-m["areaMm2"])>m["areaMm2"]*a.area_relative_tolerance:
                            raise ValueError("Native midpoint CAD area differs")
                        gmsh.option.setNumber("Mesh.MeshSizeMin",size)
                        gmsh.option.setNumber("Mesh.MeshSizeMax",size)
                        gmsh.option.setNumber("Mesh.ElementOrder",1)
                        trace_evidence=prescribe_native_traces(surfaces,effective,{joint:plan for (body,joint),plan in plans.items() if body==b["id"]})
                        if any(r["state"]=="prescribed" for r in trace_evidence):
                            gmsh.model.mesh.generate(1)
                            place_native_stations(trace_evidence)
                        gmsh.model.mesh.generate(2)
                        observed_native_traces(trace_evidence)
                        tags,flat,_=gmsh.model.mesh.getNodes()
                        nodes={int(t):[float(x) for x in flat[3*k:3*k+3]] for k,t in enumerate(tags)}
                        tris=[r for _,t in surfaces for r in connectivity(2,t,2,3)]
                        # Only retained host/attachment shell facets own analysis nodes.
                        used={tag for ids in tris for tag in ids}
                        nodes={tag:point for tag,point in nodes.items() if tag in used}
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
                        # Neutral shell winding follows the authoritative native wall director.
                        # The .msh retains Gmsh's raw element orientation.
                        oriented=[]
                        for a0,b0,c0 in tris:
                            a1,b1,c1=[nodes[k] for k in (a0,b0,c0)]
                            u=[b1[k]-a1[k] for k in range(3)];v=[c1[k]-a1[k] for k in range(3)]
                            n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
                            director=[sum(properties[tag]['director'][k] for tag in (a0,b0,c0)) for k in range(3)]
                            oriented.append([a0,c0,b0] if sum(x*y for x,y in zip(n,director))<0 else [a0,b0,c0])
                        tris=oriented
                        audit_retained_traces(trace_evidence,nodes,tris)
                        stem=a.output/("shell-%02d-%02d"%(i,j))
                        gmsh.write(str(stem.with_suffix(".msh")))
                        stem.with_suffix(".json").write_text(json.dumps({"schema":"local-stress-shell-mesh-handoff/1","sourceRevision":packet.get("revision"),"sourceBinding":packet.get("sourceBinding"),"units":{"length":"mm"},"referenceVolumeMm3":b.get("volumeMm3"),"referenceAreaMm2":m["areaMm2"],"importedReferenceAreaMm2":cad_area,"meshSizeMm":size,"bodyId":b["id"],"thicknessMm":m["thicknessMm"],"nodes":[[t,*p] for t,p in nodes.items()],"triangles":tris,"sourceRoot":m["sourceRoot"],"offsetModel":m["offsetModel"],"nodeProperties":[{"nodeId":t,**v} for t,v in properties.items()],"nativeJointTraces":trace_evidence},allow_nan=False))
                        row["returnFile"]=stem.with_suffix(".json").name
                        row.update(state="meshed",nativeJointTraces=trace_evidence,nodes=len(nodes),triangles=len(tris),areaMm2=area,referenceAreaMm2=cad_area,minThicknessMm=min(v["thicknessMm"] for v in properties.values()),maxThicknessMm=max(v["thicknessMm"] for v in properties.values()))
                    except Exception as exc:
                        row.update(state="unresolved",reason=str(exc))
                    rows.append(row)
                    print("native midpoint "+json.dumps(row),flush=True)
    finally:
        gmsh.finalize()
        (a.output/"manifest.json").write_text(json.dumps(rows,indent=2))
        if joint_traces:
            joint_manifest=[dict(r,densityIndex=i) for i in variants for r in pair_observed_traces(variant_rows(rows,i))]
            (a.output/"joint-manifest.json").write_text(json.dumps(joint_manifest,indent=2))
    if job or a.batch_return:
        write_shell_return_batches(a.output,packet,rows,variants)
    expected=sum(1 if b["id"] in overrides else len(a.sizes) for b in packet["bodies"] if b.get("midwall",{}).get("state")=="exported")
    return 0 if sum(r["state"]=="meshed" for r in rows)==expected else 1

if __name__=="__main__":
    raise SystemExit(main())
