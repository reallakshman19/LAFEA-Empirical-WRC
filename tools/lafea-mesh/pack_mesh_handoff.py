"""Package actual external mesh records by assembly and explicit density; no fabricated elements."""
import argparse
import json
from pathlib import Path

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("packet", type=Path)
    p.add_argument("mesh_folder", type=Path)
    p.add_argument("--output", type=Path, required=True)
    p.add_argument("--density-index", type=int, required=True)
    args = p.parse_args()
    packet = json.loads(args.packet.read_text())
    manifest = json.loads((args.mesh_folder/"manifest.json").read_text())
    if manifest["sourceRevision"] != packet["revision"] or not 0 <= args.density_index < manifest["densityCount"]:
        p.error("Source revision or density index differs")
    records = {(r["bodyId"], r["densityIndex"]): r for r in manifest["records"]}
    if len(records) != len(manifest["records"]):
        p.error("Duplicate body/density record")
    args.output.mkdir(parents=True, exist_ok=True)
    for i, assembly in enumerate(manifest["assemblies"]):
        meshes, warnings = [], []
        for body_id in assembly["bodyIds"]:
            record = records.get((body_id, args.density_index))
            if not record or record["state"] != "meshed":
                warnings.append(body_id+": mesh unavailable")
                continue
            mesh = json.loads((args.mesh_folder/record["mesh"]).read_text())
            if mesh["bodyId"] != body_id or mesh["meshSizeMm"] != record["meshSizeMm"]:
                p.error("Mesh record differs from manifest")
            meshes.append(mesh)
        result = {"schema": "local-stress-mesh-handoff/1", "sourceRevision": packet["revision"],
                  "sourceBinding": packet.get("sourceBinding"), "units": packet["units"],
                  "assemblyId": assembly["id"], "bodyIds": assembly["bodyIds"],
                  "densityIndex": args.density_index, "meshes": meshes, "warnings": warnings,
                  "interfaceStatus": "not-verified", "solverReady": False}
        (args.output/("assembly-%03d.json" % i)).write_text(json.dumps(result, allow_nan=False))
    print("Actual mesh handoff bundles:", len(manifest["assemblies"]))

if __name__ == "__main__":
    main()
