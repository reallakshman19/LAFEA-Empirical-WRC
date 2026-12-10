"""Explicit local native-surface refinement; no default size or distance.
Unresolved regions leave the mesh usable and are recorded in the result.
"""
import math
import gmsh

def apply_region_sizing(requests, mappings, base_min, base_max):
    by_id={r["id"]:r for r in mappings}
    fields=[]
    records=[]
    minimum=base_min
    for req in requests:
        rid=req.get("regionId")
        region=by_id.get(rid)
        if region is None:
            continue
        record={"regionId":rid,"bodyId":region["target"],"sizeMm":req.get("sizeMm"),"distanceMm":req.get("distanceMm")}
        try:
            size,dist=req["sizeMm"],req["distanceMm"]
            if not all(isinstance(v,(int,float)) and math.isfinite(v) and v>0 for v in (size,dist)):
                raise ValueError("Explicit positive local size and influence distance required")
            if region.get("state")!="mapped" or not region.get("surfaceTags"):
                raise ValueError("Native physical region is unresolved")
            if req.get("bodyId")!=region["target"]:
                raise ValueError("Local mesh sizing body ownership differs")
            if size>=base_max:
                raise ValueError("Local size does not refine active base mesh size")
            distance=gmsh.model.mesh.field.add("Distance")
            gmsh.model.mesh.field.setNumbers(distance,"FacesList",region["surfaceTags"])
            threshold=gmsh.model.mesh.field.add("Threshold")
            for key,value in [("InField",distance),("SizeMin",size),("SizeMax",base_max),("DistMin",0),("DistMax",dist),("StopAtDistMax",1)]:
                gmsh.model.mesh.field.setNumber(threshold,key,value)
            fields.append(threshold);minimum=min(minimum,size)
            record["state"]="applied-field"
        except Exception as exc:
            record.update(state="unresolved",reason=str(exc))
        records.append(record)
    if fields:
        field=gmsh.model.mesh.field.add("Min")
        gmsh.model.mesh.field.setNumbers(field,"FieldsList",fields)
        gmsh.model.mesh.field.setAsBackgroundMesh(field)
    gmsh.option.setNumber("Mesh.MeshSizeMin",minimum)
    gmsh.option.setNumber("Mesh.MeshSizeMax",base_max)
    return records
