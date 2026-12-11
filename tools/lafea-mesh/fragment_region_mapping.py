"""Associate a complete semantic region across CAD fragmentation, not incidental STEP seams.
Geometric evidence: body-scoped candidates, bidirectional sampled union coverage, area closure.
Not a general exact topological history or a structural weld proof.
"""
import gmsh
from native_solid_mesh import load_step, samples, projected_inside, match_reference
from fragment_face_history import region_history_candidates, require_history_selection
from region_union import covered_by_union, require_area_closure, point_groups
from native_trim_witness import native_region_witness


def reference_union(faces, boundaries, path, native_area, distance_tol, measure_tol, history_tags=None):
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
        try:
            require_area_closure(native_area, reference_areas, measure_tol)
        except ValueError as exc:
            raise ValueError('Imported reference patch area: '+str(exc)) from exc
        gmsh.model.setCurrent("assembly")
        selected = []
        for tag in sorted(boundaries if history_tags is None else history_tags):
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
        if history_tags is not None and {tag for tag, _ in selected} != set(history_tags):
            raise ValueError('Native face history disagrees with reference support')
        try:
            require_area_closure(native_area, [a for _, a in selected], measure_tol)
        except ValueError as exc:
            detail=[(tag,gmsh.model.getType(2,tag),area) for tag,area in selected]
            raise ValueError('Final CAD boundary area: '+str(exc)+'; selected faces='+str(detail)) from exc
        tags = [tag for tag, _ in selected]
        if not covered_by_union(source_points, tags, lambda tag, p: projected_inside(tag, p, distance_tol)):
            raise ValueError("Reference union sample not covered by mapped fragment region")
        return tags
    finally:
        gmsh.model.setCurrent("reference")
        gmsh.model.remove()
        gmsh.model.setCurrent("assembly")


def bind_source_regions(regions, boundaries, path, distance_tol, measure_tol):
    """Establish ownership in the unfragmented imported material domain."""
    result = {}
    for r in regions:
        try:
            if r["state"] != "exported":
                raise ValueError(r.get("reason","Native region unresolved"))
            tags = [match_reference(f, boundaries, path, distance_tol, measure_tol, "assembly") for f in r["faces"]]
            if not tags or None in tags or len(tags) != len(set(tags)):
                raise ValueError("Original region face association missing or ambiguous")
            require_area_closure(r["nativeAreaMm2"], [gmsh.model.occ.getMass(2,t) for t in tags], measure_tol)
            result[r["id"]] = {"tags": tags}
        except Exception as exc:
            result[r["id"]] = {"reason": str(exc)}
            print("prefragment region unresolved", r["id"], str(exc), flush=True)
    return result


def map_regions(regions, boundaries, path, distance_tol, measure_tol, source_bindings, history, history_warning):
    out = []
    for r in regions:
        base = {k:r[k] for k in ("id","target","root","role")}
        try:
            if r["state"] != "exported":
                raise ValueError(r.get("reason","Native region unresolved"))
            binding = source_bindings.get(r["id"], {})
            source_tags = binding.get("tags")
            if not source_tags:
                raise ValueError("Original region unavailable: "+binding.get("reason","No source binding"))
            plan = region_history_candidates(source_tags, history, boundaries)
            tags = reference_union(r["faces"], boundaries, path, r["nativeAreaMm2"], distance_tol, measure_tol, plan["candidates"])
            require_history_selection(plan, tags)
            trim_witness = ({"state":"native-history","method":"complete-native-fragment-history"} if not plan["missing"] else
                            native_region_witness(r["faces"],tags,r["nativeAreaMm2"],distance_tol,measure_tol,"assembly"))
            if trim_witness["state"] == "mismatch":
                raise ValueError("Native trimmed region differs: "+str(trim_witness))
            warning = history_warning
            if trim_witness["state"] == "unavailable":
                warning = "; ".join(v for v in [warning,"Native trim Boolean unavailable: "+trim_witness["reason"]] if v)
            print("native trim witness",r["id"],str(trim_witness),flush=True)
            if plan["missing"]:
                warning = "; ".join(v for v in [warning, "Native fragment history missing for original face(s) "+str(plan["missing"])+"; geometric union corroborated with unchanged area and coverage checks"] if v)
                print("fragment region association", r["id"], plan["mode"], warning, flush=True)
            group = gmsh.model.addPhysicalGroup(2, tags, name=r["id"])
            out.append({**base, "state":"mapped", "surfaceTags":tags, "physicalGroup":group, "referenceAreaMm2":r["nativeAreaMm2"],
                        "association":plan["mode"], "trimWitness":trim_witness, "sourceSurfaceTags":source_tags,
                        "knownDescendantSurfaceTags":plan["required"], "missingHistorySourceSurfaceTags":plan["missing"],
                        **({"warning":warning} if warning else {})})
        except Exception as exc:
            out.append({**base, "state":"unresolved", "reason":str(exc)})
            print("fragment region unresolved", r["id"], str(exc), flush=True)
    return out
