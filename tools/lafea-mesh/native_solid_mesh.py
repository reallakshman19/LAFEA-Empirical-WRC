"""Optional external Gmsh adapter: native STEP package -> per-body conforming TET4 meshes.
No solver call, inferred weld coupling, shared interbody node IDs, or shell midsurface claim.
Install gmsh==4.15.2 in an independent Python environment. All mesh/tolerance inputs are explicit.
"""
import argparse
import json
import math
from pathlib import Path
import tempfile
import gmsh
from native_trim_witness import native_region_witness
from region_mesh_sizing import apply_region_sizing
from solver_intent_groups import map_solver_intents
from solid_boundary_loads import boundary_conditions
from source_packet_custody import packet_identity
from region_match_choice import choose_region_match


def load_step(text, path):
    if not isinstance(text, str) or not text.startswith("ISO-10303-21;") or "END-ISO-10303-21;" not in text:
        raise ValueError("Missing complete native STEP")
    path.write_text(text, encoding="utf-8")
    gmsh.model.occ.importShapes(str(path))
    gmsh.model.occ.synchronize()


def load_body(body, path):
    before = set(gmsh.model.getEntities(3))
    load_step(body["step"], path)
    volumes = sorted(set(gmsh.model.getEntities(3))-before)
    if body.get("exchangeRepresentation") == "native-complementary-solid-partition" and len(volumes)>1:
        _, maps = gmsh.model.occ.fragment(volumes[:1], volumes[1:])
        gmsh.model.occ.synchronize()
        parts = [{(d,t) for d,t in group if d==3} for group in maps]
        if len(parts)!=len(volumes) or not all(parts) or sum(len(p) for p in parts)!=len(set().union(*parts)):
            raise ValueError("Native exchange partition has overlapping or unowned material")
        volumes = sorted(set().union(*parts))
    return volumes


def signature(tag):
    return (gmsh.model.occ.getMass(2, tag),
            tuple(gmsh.model.occ.getCenterOfMass(2, tag)),
            tuple(gmsh.model.getBoundingBox(2, tag)))


def samples(tag):
    lo, hi = gmsh.model.getParametrizationBounds(2, tag)
    points = []
    for u in (.2, .5, .8):
        for v in (.2, .5, .8):
            uv = [lo[0]+u*(hi[0]-lo[0]), lo[1]+v*(hi[1]-lo[1])]
            if gmsh.model.isInside(2, tag, uv, True):
                points.extend(float(x) for x in gmsh.model.getValue(2, tag, uv))
    return points


def same_signature(a, b, distance_tol, measure_tol):
    return (abs(a[0]-b[0]) <= measure_tol*max(a[0], b[0])
            and math.dist(a[1], b[1]) <= distance_tol
            and max(abs(x-y) for x, y in zip(a[2], b[2])) <= distance_tol)


def projected_inside(tag, points, tol):
    if not points:
        return False
    closest, _ = gmsh.model.getClosestPoint(2, tag, points)
    if len(closest) != len(points):
        return False
    for i in range(0, len(points), 3):
        p = list(closest[i:i+3])
        if math.dist(points[i:i+3], p) > tol:
            return False
        uv = gmsh.model.getParametrization(2, tag, p)
        if not gmsh.model.isInside(2, tag, uv, True):
            return False
    return True


def match_reference(face, boundaries, path, distance_tol, measure_tol, target_model):
    # The native reference is imported separately. A thin trimmed annulus can contain
    # none of the 3x3 interior UV samples. Never replace that failure by nearest-face guessing.
    gmsh.model.add("reference")
    signatures, sampled, source_area = [], [], None
    try:
        load_step(face["step"], path)
        refs = gmsh.model.getEntities(2)
        if len(refs) != 1:
            return None
        ref = refs[0][1]
        sig, points = signature(ref), samples(ref)
        source_area = sig[0]
        gmsh.model.setCurrent(target_model)
        signatures = [tag for tag in boundaries if same_signature(sig, signature(tag), distance_tol, measure_tol)]
        for tag in signatures:
            if not projected_inside(tag, points, distance_tol):
                continue
            reverse = samples(tag)
            gmsh.model.setCurrent("reference")
            if projected_inside(ref, reverse, distance_tol):
                sampled.append(tag)
            gmsh.model.setCurrent(target_model)
    finally:
        gmsh.model.setCurrent("reference")
        gmsh.model.remove()
        gmsh.model.setCurrent(target_model)
    chosen = choose_region_match(signatures, sampled, {})
    if chosen is not None:
        return chosen
    witnesses = {}
    for tag in signatures:
        witness = native_region_witness([face], [tag], source_area, distance_tol, measure_tol, target_model)
        witnesses[tag] = witness["state"]
        print("native face fallback", tag, str(witness), flush=True)
    return choose_region_match(signatures, sampled, witnesses)


def connectivity(dim, tag, expected_type, width):
    types, element_tags, node_tags = gmsh.model.mesh.getElements(dim, tag)
    rows = []
    for kind, ids, flat in zip(types, element_tags, node_tags):
        if int(kind) != expected_type or len(flat) != width*len(ids):
            raise ValueError("Unexpected element type or connectivity width")
        rows.extend([int(x) for x in flat[i:i+width]] for i in range(0, len(flat), width))
    return rows


def mesh_body(body, regions, size, distance_tol, measure_tol, temp, output, local_sizing=(), solver_intents=()):
    gmsh.clear()
    gmsh.model.add("body")
    volumes = load_body(body, temp/"body.step")
    if not volumes:
        raise ValueError("STEP contains no solid volume")
    volume = sum(gmsh.model.occ.getMass(3, tag) for _, tag in volumes)
    reference = body["volumeMm3"]
    if not math.isfinite(reference) or reference <= 0 or abs(volume-reference)/reference > measure_tol:
        raise ValueError("Independent CAD import volume differs from native reference: native=%r mm3, imported=%r mm3, relative=%r, tolerance=%r" % (reference, volume, abs(volume-reference)/reference if reference else None, measure_tol))
    boundaries = sorted({tag for dim, tag in gmsh.model.getBoundary(volumes, combined=True, oriented=False) if dim == 2})
    if not boundaries:
        raise ValueError("No exterior solid boundary")
    gmsh.model.addPhysicalGroup(3, [tag for _, tag in volumes], name=body["id"])
    mappings = []
    for r in regions:
        record = {"id": r["id"], "target": r["target"], "root": r["root"], "role": r["role"]}
        if r["state"] != "exported":
            mappings.append({**record, "state": "unresolved", "reason": r.get("reason", "Native region unresolved")})
            continue
        try:
            tags = [match_reference(face, boundaries, temp/"region.step", distance_tol, measure_tol, "body")
                    for face in r["faces"]]
            if not tags or None in tags or len(set(tags)) != len(tags):
                raise ValueError("Region face association missing or ambiguous")
            area = sum(gmsh.model.occ.getMass(2, tag) for tag in tags)
            ref_area = r["nativeAreaMm2"]
            if not math.isfinite(ref_area) or ref_area <= 0 or abs(area-ref_area)/ref_area > measure_tol:
                raise ValueError("Mapped native region area differs from reference")
            trim_witness = native_region_witness(r["faces"],tags,ref_area,distance_tol,measure_tol,"body")
            if trim_witness["state"] == "mismatch":
                raise ValueError("Native trimmed region differs: "+str(trim_witness))
            print("native trim witness",r["id"],str(trim_witness),flush=True)
            group = gmsh.model.addPhysicalGroup(2, tags, name=r["id"])
            mappings.append({**record, "state": "mapped", "surfaceTags": tags,
                             "physicalGroup": group, "referenceAreaMm2": ref_area, "trimWitness":trim_witness,
                             **({"warning":"Native trim Boolean unavailable: "+trim_witness["reason"]} if trim_witness["state"]=="unavailable" else {})})
        except Exception as exc:
            print("native region unresolved", r["id"], str(exc), flush=True)
            mappings.append({**record, "state": "unresolved", "reason": str(exc)})
    intent_groups = map_solver_intents(solver_intents, mappings)
    gmsh.option.setNumber("Mesh.ElementOrder", 1)
    sizing_records = apply_region_sizing(local_sizing, mappings, size, size)
    gmsh.option.setNumber("Mesh.SaveAll", 1)
    gmsh.model.mesh.generate(3)
    tags, flat, _ = gmsh.model.mesh.getNodes()
    nodes = [[int(tag), *[float(x) for x in flat[3*i:3*i+3]]] for i, tag in enumerate(tags)]
    tets = [row for _, tag in volumes for row in connectivity(3, tag, 4, 4)]
    boundary = {tag: connectivity(2, tag, 2, 3) for tag in boundaries}
    for r in mappings:
        if r["state"] == "mapped":
            r["triangles"] = [row for tag in r["surfaceTags"] for row in boundary[tag]]
    gmsh.write(str(output.with_suffix(".msh")))
    return {"bodyId": body["id"], "meshSizeMm": size, "referenceVolumeMm3": reference,
            "importedVolumeMm3": volume, "nodes": nodes, "tetrahedra": tets,
            "boundaryTriangles": [row for rows in boundary.values() for row in rows],
            "regions": mappings, "localSizing": sizing_records, "solverIntentGroups": intent_groups,
            "boundaryConditions": boundary_conditions(nodes, tets, mappings, intent_groups)}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("packet", type=Path)
    p.add_argument("--output", type=Path, required=True)
    p.add_argument("--sizes", nargs="+", type=float, required=True)
    p.add_argument("--local-size-ratio", type=float, help="Optional explicit local/base ratio, reused per density; requires existing region sizing requests")
    p.add_argument("--body-size-overrides", type=Path, help="JSON object of body IDs to one explicit mesh size per density index")
    p.add_argument("--distance-tolerance-mm", type=float, required=True)
    p.add_argument("--measure-relative-tolerance", type=float, required=True)
    args = p.parse_args()
    if not all(math.isfinite(x) and x > 0 for x in [*args.sizes, args.distance_tolerance_mm, args.measure_relative_tolerance]):
        p.error("All sizes and tolerances must be finite and positive")
    if len(set(args.sizes)) != len(args.sizes):
        p.error("Mesh sizes must be distinct")
    raw_packet = args.packet.read_bytes()
    packet = json.loads(raw_packet)
    if packet.get("schema") != "local-stress-mesh-preparation/1" or packet.get("idealization") != "solid" or packet.get("units", {}).get("length") != "mm":
        p.error("Expected a millimetre native solid preparation packet; shell idealization is separate")
    if args.local_size_ratio is not None and (not math.isfinite(args.local_size_ratio) or not 0 < args.local_size_ratio < 1):
        p.error("Local/base mesh size ratio must be between zero and one")
    bodies = packet["bodies"]
    ids = packet["bodyIds"]
    if len(set(ids)) != len(ids) or len(bodies) != len(ids) or {b["id"] for b in bodies} != set(ids):
        p.error("Native body set inconsistent with selection")
    overrides = json.loads(args.body_size_overrides.read_text()) if args.body_size_overrides else {}
    if not isinstance(overrides, dict) or any(key not in ids or not isinstance(sizes, list) or len(sizes) != len(args.sizes) or len(set(sizes)) != len(sizes) or not all(isinstance(x, (int, float)) and math.isfinite(x) and x > 0 for x in sizes) for key, sizes in overrides.items()):
        p.error("Explicit body size overrides must name selected bodies and supply one distinct positive size per density index")
    assemblies = packet.get("assemblies", [{"id": "selection", "bodyIds": ids}])
    if len({a["id"] for a in assemblies}) != len(assemblies) or any(not a["bodyIds"] or len(set(a["bodyIds"])) != len(a["bodyIds"]) or not set(a["bodyIds"]).issubset(ids) for a in assemblies):
        p.error("Invalid assembly body references")
    intents = packet.get("engineering", {}).get("solverIntents", [])
    region_targets = {r["id"]: r["target"] for r in packet["regions"]}
    args.output.mkdir(parents=True, exist_ok=True)
    manifest = {"schema": "local-stress-solid-mesh/1", **packet_identity(raw_packet), "engine": "Gmsh "+gmsh.__version__, "records": [],
                "sourcePacket": str(args.packet), "assemblies": assemblies, "densityCount": len(args.sizes), "localSizeRatio": args.local_size_ratio, "unmappedSolverIntents": [i["id"] for i in intents if region_targets.get(i.get("regionId")) not in ids], "limitations": ["Independent per-body TET4 domains; no interbody welding or solver readiness inferred."]}
    gmsh.initialize()
    try:
        gmsh.option.setNumber("General.Terminal", 0)
        with tempfile.TemporaryDirectory() as td:
            temp = Path(td)
            for i, body in enumerate(bodies):
                regions = [r for r in packet["regions"] if r["target"] == body["id"]]
                for j, size in enumerate(overrides.get(body["id"], args.sizes)):
                    record = {"bodyId": body["id"], "meshSizeMm": size, "densityIndex": j}
                    stem = args.output/("body-%03d-size-%02d" % (i, j))
                    try:
                        if body["state"] != "exported":
                            raise ValueError(body.get("reason", "Native body unresolved"))
                        local_sizing = [{**r, "sizeMm": size*args.local_size_ratio} if args.local_size_ratio is not None else r for r in packet.get("localSizing", [])]
                        body_intents = [i for i in intents if region_targets.get(i.get("regionId")) == body["id"]]
                        mesh = mesh_body(body, regions, size, args.distance_tolerance_mm,
                                         args.measure_relative_tolerance, temp, stem, local_sizing, body_intents)
                        stem.with_suffix(".json").write_text(json.dumps(mesh, allow_nan=False))
                        record.update(state="meshed", mesh=stem.with_suffix(".json").name,
                                      msh=stem.with_suffix(".msh").name)
                    except Exception as exc:
                        record.update(state="unresolved", reason=str(exc))
                    manifest["records"].append(record)
                    print(json.dumps(record), flush=True)
    finally:
        gmsh.finalize()
        (args.output/"manifest.json").write_text(json.dumps(manifest, indent=2))
    return 0 if all(r["state"] == "meshed" for r in manifest["records"]) else 1


if __name__ == "__main__":
    raise SystemExit(main())
