"""Native common-area witness on trimmed CAD patches in a disposable Gmsh OCC model.
Never mutate the production assembly; never treat a failed Boolean as evidence of equivalence.
"""
import math
import tempfile
from pathlib import Path
import gmsh


def fragment_common_area(source_maps, candidate_maps, area, expected_source, expected_candidate, tolerance):
    def domain(rows, expected):
        if not rows or any(not row for row in rows):
            raise ValueError("Incomplete native surface fragment history")
        tags = set().union(*rows)
        if sum(len(row) for row in rows) != len(tags):
            raise ValueError("Overlapping input patches on one side of trimmed region")
        measures = [area(tag) for tag in tags]
        if any(not math.isfinite(a) or a <= 0 for a in measures):
            raise ValueError("Invalid native fragment surface measure")
        total = sum(measures)
        if not math.isfinite(expected) or expected <= 0 or abs(total-expected) > expected*tolerance:
            raise ValueError("Native fragment side area does not close")
        return tags, total
    if not math.isfinite(tolerance) or tolerance <= 0:
        raise ValueError("Explicit positive native measure tolerance required")
    source, sa = domain(source_maps, expected_source)
    candidate, ca = domain(candidate_maps, expected_candidate)
    common = sum(area(tag) for tag in source & candidate)
    missing = sum(area(tag) for tag in source-candidate)
    extra = sum(area(tag) for tag in candidate-source)
    if not all(math.isfinite(x) and x >= 0 for x in (common, missing, extra)):
        raise ValueError("Invalid native common-area measure")
    return {"state":"corroborated" if missing <= sa*tolerance and extra <= ca*tolerance else "mismatch",
            "method":"native-occ-fragment-common-area","sourceAreaMm2":sa,"candidateAreaMm2":ca,
            "commonAreaMm2":common,"missingAreaMm2":missing,"extraAreaMm2":extra,
            "measureRelativeTolerance":tolerance}


def native_region_witness(faces, selected, native_area, distance_tol, measure_tol, target_model):
    # Imported tags are not stable. Re-associate selected target faces by unique native signatures.
    from native_solid_mesh import signature, same_signature, load_step
    scratch = "region-boolean-witness"
    try:
        if not selected or not faces or len(set(selected)) != len(selected):
            raise ValueError("Missing or duplicate trimmed-region inputs")
        gmsh.model.setCurrent(target_model)
        signatures = [signature(t) for t in selected]
        candidate_area = sum(s[0] for s in signatures)
        with tempfile.TemporaryDirectory() as td:
            path = Path(td)
            gmsh.write(str(path/"target.brep"))
            gmsh.model.add(scratch)
            gmsh.model.occ.importShapes(str(path/"target.brep"), highestDimOnly=False)
            gmsh.model.occ.synchronize()
            target_faces = gmsh.model.getEntities(2)
            target_signatures = {t:signature(t) for _,t in target_faces}
            tags = []
            for sig in signatures:
                candidates = [t for t, other in target_signatures.items() if same_signature(sig, other, distance_tol, measure_tol)]
                if len(candidates) != 1:
                    raise ValueError("Scratch CAD face signature missing or ambiguous")
                tags.append(candidates[0])
            if len(set(tags)) != len(tags):
                raise ValueError("Scratch CAD face identity duplicated")
            copied = gmsh.model.occ.copy([(2,t) for t in tags])
            gmsh.model.occ.synchronize()
            refs = []
            for face in faces:
                before = set(gmsh.model.getEntities(2))
                load_step(face["step"],path/"source.step")
                added = sorted(set(gmsh.model.getEntities(2))-before)
                if len(added) != 1:
                    raise ValueError("Expected one scratch native reference face per patch")
                refs.extend(added)
            if len(copied) != len(tags) or len(refs) != len(faces):
                raise ValueError("Scratch CAD patch count differs")
            imported_area = sum(gmsh.model.occ.getMass(2,t) for _,t in refs)
            if abs(imported_area-native_area) > native_area*measure_tol:
                raise ValueError("Scratch reference area differs from source CAD")
            _, maps = gmsh.model.occ.fragment(refs,copied,removeObject=True,removeTool=True)
            gmsh.model.occ.synchronize()
            if len(maps) != len(refs)+len(copied):
                raise ValueError("Native fragment map length differs")
            groups = [{t for d,t in row if d == 2} for row in maps]
            return fragment_common_area(groups[:len(refs)],groups[len(refs):],
                    lambda t:gmsh.model.occ.getMass(2,t),native_area,candidate_area,measure_tol)
    except Exception as exc:
        return {"state":"unavailable","method":"native-occ-fragment-common-area","reason":str(exc)}
    finally:
        if scratch in gmsh.model.list():
            gmsh.model.setCurrent(scratch)
            gmsh.model.remove()
        gmsh.model.setCurrent(target_model)
