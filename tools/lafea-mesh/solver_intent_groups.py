"""Associate declared engineering intent with actual Gmsh boundary groups, not solver loads."""
import math
import gmsh


def map_solver_intents(intents, mappings):
    by_id = {r["id"]: r for r in mappings}
    records = []
    for intent in intents:
        rid = intent.get("regionId")
        region = by_id.get(rid)
        record = {**intent, "meshMapping": "unresolved", "applied": False}
        if not region or region.get("state") != "mapped" or not region.get("surfaceTags"):
            record["reason"] = "Native region was not mapped"
        else:
            try:
                kind = intent.get("kind")
                if kind == "support-intent":
                    fixed = intent.get("fixed")
                    if not isinstance(fixed, list) or len(set(fixed)) != len(fixed) or any(a not in ("x", "y", "z") for a in fixed):
                        raise ValueError("Invalid translational support intent")
                    if not fixed:
                        records.append({**record, "meshMapping": "free", "reason": "No restrained DOFs; no physical constraint group"})
                        continue
                elif kind == "pressure-intent":
                    p = intent.get("pressureMPa")
                    if not isinstance(p, (int, float)) or not math.isfinite(p) or p < 0 or region.get("role") != "inner" or intent.get("thrustBasis") not in ("included", "excluded", "not-applicable"):
                        raise ValueError("Invalid internal pressure intent")
                else:
                    raise ValueError("Unknown solver intent")
                group = gmsh.model.addPhysicalGroup(2, region["surfaceTags"], name="intent:" + intent["id"])
                record.update(meshMapping="mapped", physicalGroup=group, surfaceTags=region["surfaceTags"], reason="Physical boundary group only; no solver condition applied")
            except Exception as exc:
                record["reason"] = str(exc)
        records.append(record)
    return records
