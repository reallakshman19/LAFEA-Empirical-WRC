"""Conservative post-fragment boundary association within one explicit material domain.
Requires area closure, unique face ownership, and bidirectional sampled coverage.
This is geometric evidence, not a general exact topological history or structural weld proof.
"""
import math
import gmsh
from native_solid_mesh import load_step, samples, projected_inside

def reference_parts(face, boundaries, path, distance_tol, measure_tol):
    gmsh.model.add("reference")
    try:
        load_step(face["step"], path)
        refs=gmsh.model.getEntities(2)
        if len(refs)!=1:
            raise ValueError("Expected one native reference face")
        ref=refs[0][1]
        area=gmsh.model.occ.getMass(2,ref)
        source_points=samples(ref)
        if not source_points:
            raise ValueError("No reference face interior samples")
        gmsh.model.setCurrent("assembly")
        selected=[]
        for tag in sorted(boundaries):
            candidate_area=gmsh.model.occ.getMass(2,tag)
            if candidate_area<=0 or candidate_area>area*(1+measure_tol):
                continue
            points=samples(tag)
            gmsh.model.setCurrent("reference")
            match=projected_inside(ref,points,distance_tol)
            gmsh.model.setCurrent("assembly")
            if match:
                selected.append((tag,candidate_area))
        if not selected or abs(sum(a for _,a in selected)-area)>area*measure_tol:
            raise ValueError("Fragment region surface area does not close")
        for i in range(0,len(source_points),3):
            if not any(projected_inside(tag,source_points[i:i+3],distance_tol) for tag,_ in selected):
                raise ValueError("Fragment region reference sample not covered")
        return [tag for tag,_ in selected]
    finally:
        gmsh.model.setCurrent("reference")
        gmsh.model.remove()
        gmsh.model.setCurrent("assembly")

def map_regions(regions,boundaries,path,distance_tol,measure_tol):
    out=[]
    for r in regions:
        base={k:r[k] for k in ("id","target","root","role")}
        try:
            if r["state"]!="exported":
                raise ValueError(r.get("reason","Native region unresolved"))
            tags=[t for f in r["faces"] for t in reference_parts(f,boundaries,path,distance_tol,measure_tol)]
            if not tags or len(tags)!=len(set(tags)):
                raise ValueError("Fragment face membership absent or ambiguous")
            area=sum(gmsh.model.occ.getMass(2,t) for t in tags)
            ref=r["nativeAreaMm2"]
            if not math.isfinite(ref) or ref<=0 or abs(area-ref)>ref*measure_tol:
                raise ValueError("Fragment region total area differs from native reference")
            group=gmsh.model.addPhysicalGroup(2,tags,name=r["id"])
            out.append({**base,"state":"mapped","surfaceTags":tags,"physicalGroup":group,"referenceAreaMm2":ref})
        except Exception as exc:
            out.append({**base,"state":"unresolved","reason":str(exc)})
    return out
