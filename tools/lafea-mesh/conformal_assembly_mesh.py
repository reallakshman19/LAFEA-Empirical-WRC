from region_mesh_sizing import apply_region_sizing
"""Actual conformal two-body solid preparation. No weld constitutive law or solver invocation."""
import argparse
import json
import math
from pathlib import Path
import tempfile
import gmsh
from native_solid_mesh import load_body, connectivity
from solver_intent_groups import map_solver_intents
from solid_boundary_loads import boundary_conditions
from fragment_region_mapping import map_regions, bind_source_regions
from fragment_face_history import native_face_history


def region_boundaries(volumes):
    return {tag for dim, tag in gmsh.model.getBoundary(volumes, combined=True, oriented=False) if dim == 2}


def fragment_pair(bodies, regions, temp, tol, distance_tol, include_history):
    gmsh.clear()
    gmsh.model.add("assembly")
    inputs = []
    for i, body in enumerate(bodies):
        volumes = load_body(body, temp/("body-%d.step" % i))
        if not volumes:
            raise ValueError("Native body has no solid volume")
        inputs.append(volumes)
    bindings = [bind_source_regions([r for r in regions if r["target"]==body["id"]],region_boundaries(volumes),temp/"source-reference.step",distance_tol,tol) for body,volumes in zip(bodies,inputs)]
    source_faces = sorted({tag for owned in bindings for r in owned.values() for tag in r.get("tags",[])}) if include_history else []
    _, maps = gmsh.model.occ.fragment(inputs[0], inputs[1]+[(2,t) for t in source_faces])
    gmsh.model.occ.synchronize()
    n = len(inputs[0])
    nv = n+len(inputs[1])
    if len(maps) != nv+len(source_faces):
        raise ValueError("Fragment provenance incomplete")
    history = native_face_history(source_faces,maps[nv:]) if include_history else None
    parts = [sorted({(d,t) for group in rows for d,t in group if d == 3}) for rows in (maps[:n], maps[n:nv])]
    if not all(parts) or set(parts[0]) & set(parts[1]):
        raise ValueError("Overlapping material domains or missing fragment provenance")
    if set(parts[0]+parts[1]) != set(gmsh.model.getEntities(3)):
        raise ValueError("Unowned fragment volume")
    for body, volumes in zip(bodies, parts):
        ref = body["volumeMm3"]
        volume = sum(gmsh.model.occ.getMass(3, t) for _, t in volumes)
        if not math.isfinite(ref) or ref <= 0 or abs(volume-ref) > ref*tol:
            raise ValueError("Fragment volume changed for "+body["id"])
        gmsh.model.addPhysicalGroup(3, [t for _, t in volumes], name=body["id"])
    boundaries = [region_boundaries(volumes) for volumes in parts]
    shared = sorted(boundaries[0] & boundaries[1])
    if not shared:
        raise ValueError("No common CAD interface after fragmentation")
    # Adjacency must reference both and only the two material domains.
    for tag in shared:
        adjacent, _ = gmsh.model.getAdjacencies(2, tag)
        adj = {int(t) for t in adjacent}
        if not adj.intersection(t for _,t in parts[0]) or not adj.intersection(t for _,t in parts[1]) or len(adj) != 2:
            raise ValueError("Invalid common surface adjacency")
    group = gmsh.model.addPhysicalGroup(2, shared, name="shared-interface")
    area = sum(gmsh.model.occ.getMass(2, tag) for tag in shared)
    if not math.isfinite(area) or area <= 0:
        raise ValueError("No positive interface area")
    return parts, boundaries, shared, group, area, bindings, history


def mesh_pair(bodies, regions, temp, sizes, measure_tol, distance_tol, output, local_sizing=(), solver_intents=()):
    history_warning = None
    try:
        parts, boundaries, shared, group, area, bindings, history = fragment_pair(bodies, regions, temp, measure_tol, distance_tol, True)
    except Exception as exc:
        history_warning = "Mixed-dimensional native fragmentation unavailable: "+str(exc)
        print(history_warning+"; retain volume-only geometry with explicit sampled-region audit",flush=True)
        parts, boundaries, shared, group, area, bindings, history = fragment_pair(bodies, regions, temp, measure_tol, distance_tol, False)
    mappings=[map_regions([r for r in regions if r["target"]==body["id"]],boundary,temp/"reference.step",distance_tol,measure_tol,binding,history,history_warning) for body,boundary,binding in zip(bodies,boundaries,bindings)]
    region_ids = {r['id']: r['target'] for r in regions}
    mapped_intents = [map_solver_intents([i for i in solver_intents if region_ids.get(i.get('regionId')) == body['id']], mapped) for body, mapped in zip(bodies, mappings)]
    # Explicit per-domain target sizes. Common boundary points receive the smaller size.
    points = {}
    for volumes, size in zip(parts, sizes):
        for d,t in gmsh.model.getBoundary(volumes, combined=False, oriented=False, recursive=True):
            if d == 0:
                points[t] = min(size, points.get(t, size))
    for tag, size in points.items():
        gmsh.model.mesh.setSize([(0, tag)], size)
    sizing_records = apply_region_sizing(local_sizing, [r for group in mappings for r in group], min(sizes), max(sizes))
    gmsh.option.setNumber("Mesh.ElementOrder", 1)
    gmsh.option.setNumber("Mesh.SaveAll", 1)
    gmsh.model.mesh.generate(3)
    tags, flat, _ = gmsh.model.mesh.getNodes()
    nodes = {int(t): [int(t), *[float(x) for x in flat[3*i:3*i+3]]] for i,t in enumerate(tags)}
    meshes = []
    common = [row for t in shared for row in connectivity(2,t,2,3)]
    for body, volumes, boundary, size, regions, intents in zip(bodies, parts, boundaries, sizes, mappings, mapped_intents):
        tets = [row for _, t in volumes for row in connectivity(3,t,4,4)]
        tris = [row for t in boundary for row in connectivity(2,t,2,3)]
        for r in regions:
            if r["state"]=="mapped":
                r["triangles"]=[row for tag in r["surfaceTags"] for row in connectivity(2,tag,2,3)]
        ids = sorted({n for row in tets for n in row})
        meshes.append({"bodyId":body["id"], "meshSizeMm":size, "referenceVolumeMm3":body["volumeMm3"],
                       "nodes":[nodes[n] for n in ids], "tetrahedra":tets, "boundaryTriangles":tris, "regions":regions,
                       "solverIntentGroups":intents,"boundaryConditions":boundary_conditions([nodes[n] for n in ids],tets,regions,intents,common)})
    gmsh.write(str(output.with_suffix(".msh")))
    return {"meshes":meshes,"localSizing":sizing_records,"nodeIdentity":"assembly-global", "regionAssociation":"native-fragment-history" if history is not None else "sampled-union", **({"associationWarning":history_warning} if history_warning else {}),"interfaces":[{"bodyIds":[b["id"] for b in bodies],
             "physicalGroup":group,"surfaceTags":shared,"referenceAreaMm2":area,"triangles":common}]}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("packet",type=Path)
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--host-sizes",type=float,nargs="+",required=True)
    p.add_argument("--attachment-sizes",type=float,nargs="+",required=True)
    p.add_argument("--measure-relative-tolerance",type=float,required=True)
    p.add_argument("--distance-tolerance-mm",type=float,required=True)
    args=p.parse_args()
    if len(args.host_sizes)!=len(args.attachment_sizes) or not all(math.isfinite(x) and x>0 for x in [*args.host_sizes,*args.attachment_sizes,args.measure_relative_tolerance,args.distance_tolerance_mm]):
        p.error("Supply explicit positive paired density sizes and CAD tolerance")
    packet=json.loads(args.packet.read_text())
    if packet.get("schema")!="local-stress-mesh-preparation/1" or packet.get("units",{}).get("length")!="mm" or packet.get("idealization")!="solid":
        p.error("Expected native millimetre solid preparation")
    bodies={b["id"]:b for b in packet["bodies"]}
    args.output.mkdir(parents=True,exist_ok=True)
    manifest=[]
    gmsh.initialize()
    try:
        gmsh.option.setNumber("General.Terminal",0)
        with tempfile.TemporaryDirectory() as td:
            for i,assembly in enumerate(packet["assemblies"]):
                for j,sizes in enumerate(zip(args.host_sizes,args.attachment_sizes)):
                    row={"assemblyId":assembly["id"],"bodyIds":assembly["bodyIds"],"densityIndex":j}
                    out=args.output/("pair-%03d-density-%02d"%(i,j))
                    try:
                        pair=[bodies[x] for x in assembly["bodyIds"]]
                        if len(pair)!=2 or any(b["state"]!="exported" for b in pair):
                            raise ValueError("Two explicit native solid domains required")
                        result=mesh_pair(pair,packet["regions"],Path(td),sizes,args.measure_relative_tolerance,args.distance_tolerance_mm,out,packet.get("localSizing", []),packet.get("engineering", {}).get("solverIntents", []))
                        bundle={"schema":"local-stress-mesh-handoff/1","sourceRevision":packet["revision"],"sourceBinding":packet.get("sourceBinding"),"units":packet["units"],"bodyIds":assembly["bodyIds"],"assemblyId":assembly["id"],"densityIndex":j,"solverReady":False,**result}
                        out.with_suffix(".json").write_text(json.dumps(bundle,allow_nan=False))
                        row.update(state="meshed",file=out.with_suffix(".json").name)
                    except Exception as exc:
                        row.update(state="unresolved",reason=str(exc))
                    manifest.append(row)
                    print("conformal CAD "+json.dumps(row),flush=True)
    finally:
        gmsh.finalize()
        (args.output/"manifest.json").write_text(json.dumps(manifest,indent=2))
    return 0 if all(r["state"]=="meshed" for r in manifest) else 1

if __name__=="__main__":
    raise SystemExit(main())
