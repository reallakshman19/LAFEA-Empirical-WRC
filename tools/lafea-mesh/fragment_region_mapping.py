"""Associate a complete semantic region across CAD fragmentation, not incidental STEP seams.
Geometric evidence: body-scoped candidates, bidirectional sampled union coverage, area closure.
Not a general exact topological history or a structural weld proof.
"""
import gmsh
from native_solid_mesh import load_step, samples, projected_inside
from region_union import covered_by_union, require_area_closure, point_groups


def reference_union(faces, boundaries, path, native_area, distance_tol, measure_tol):
    gmsh.model.add("reference")
    try:
        refs = []
        for face in faces:
            before = set(gmsh.model.getEntities(2))
            load_step(face["step"], path)
            added = sorted(set(gmsh.model.getEntities(2))-before)
            if len(added) != 1:
                raise ValueError("Expected one native reference face per exchange patch")
            refs.append(added[0][1])
        if not refs or len(set(refs)) != len(refs):
            raise ValueError("Missing or duplicate native reference patches")
        source_points = []
        reference_areas = []
        for ref in refs:
            points = samples(ref)
            point_groups(points)
            source_points.extend(points)
            reference_areas.append(gmsh.model.occ.getMass(2, ref))
        require_area_closure(native_area, reference_areas, measure_tol)
        gmsh.model.setCurrent("assembly")
        selected = []
        for tag in sorted(boundaries):
            candidate_area = gmsh.model.occ.getMass(2, tag)
            if candidate_area <= 0 or candidate_area > native_area*(1+measure_tol):
                continue
            points = samples(tag)
            if not points:
                continue
            gmsh.model.setCurrent("reference")
            match = covered_by_union(points, refs, lambda r, p: projected_inside(r, p, distance_tol))
            gmsh.model.setCurrent("assembly")
            if match:
                selected.append((tag, candidate_area))
        require_area_closure(native_area, [a for _, a in selected], measure_tol)
        tags = [tag for tag, _ in selected]
        if not covered_by_union(source_points, tags, lambda tag, p: projected_inside(tag, p, distance_tol)):
            raise ValueError("Reference union sample not covered by mapped fragment region")
        return tags
    finally:
        gmsh.model.setCurrent("reference")
        gmsh.model.remove()
        gmsh.model.setCurrent("assembly")


def map_regions(regions, boundaries, path, distance_tol, measure_tol):
    out = []
    for r in regions:
        base = {k:r[k] for k in ("id","target","root","role")}
        try:
            if r["state"] != "exported":
                raise ValueError(r.get("reason","Native region unresolved"))
            tags = reference_union(r["faces"], boundaries, path, r["nativeAreaMm2"], distance_tol, measure_tol)
            if not tags or len(tags) != len(set(tags)):
                raise ValueError("Fragment face membership absent or ambiguous")
            group = gmsh.model.addPhysicalGroup(2, tags, name=r["id"])
            out.append({**base, "state":"mapped", "surfaceTags":tags, "physicalGroup":group, "referenceAreaMm2":r["nativeAreaMm2"]})
        except Exception as exc:
            out.append({**base, "state":"unresolved", "reason":str(exc)})
            print("fragment region unresolved", r["id"], str(exc), flush=True)
    return out
