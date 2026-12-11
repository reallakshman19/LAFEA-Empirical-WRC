"""Convert actual mapped exterior TET4 facets to consistent pressure forces and translational restraints.
No inferred end-cap thrust, interbody coupling or solid solver invocation."""
import math


def sub(a, b):
    return [x-y for x, y in zip(a, b)]


def cross(a, b):
    return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]


def dot(a, b):
    return sum(x*y for x, y in zip(a, b))


def boundary_conditions(nodes, tets, regions, intents, internal_facets=()):
    xyz = {row[0]: row[1:] for row in nodes}
    by_region = {r["id"]: r for r in regions}
    wanted = {tuple(sorted(tri)) for r in regions if r.get("state") == "mapped" for tri in r.get("triangles", [])}
    forbidden = {tuple(sorted(tri)) for tri in internal_facets}
    opposite = {}
    for tet in tets:
        for i in range(4):
            key = tuple(sorted(tet[:i]+tet[i+1:]))
            if key in wanted:
                opposite[key] = tet[i] if key not in opposite else None
    results = []
    for intent in intents:
        record = {"id": intent["id"], "regionId": intent["regionId"], "state": "unresolved", "solverApplied": False}
        region = by_region.get(intent["regionId"])
        try:
            if intent.get("meshMapping") == "free":
                results.append({**record, "state": "free", "constraints": []})
                continue
            if intent.get("meshMapping") != "mapped" or not region or region.get("state") != "mapped":
                raise ValueError("No current physical facet mapping")
            triangles = region["triangles"]
            keys = [tuple(sorted(t)) for t in triangles]
            if not keys or len(set(keys)) != len(keys) or any(len(k) != 3 or k in forbidden or opposite.get(k) is None for k in keys):
                raise ValueError("Facet ownership is ambiguous or not exterior")
            if intent["kind"] == "support-intent":
                fixed = intent["fixed"]
                if not isinstance(fixed, list) or not fixed or len(set(fixed)) != len(fixed) or any(a not in ('x', 'y', 'z') for a in fixed):
                    raise ValueError('Invalid mapped translational restraint')
                record.update(state="discretized", constraints=[{"nodeId": n, "fixedTranslations": fixed} for n in sorted({n for tri in triangles for n in tri})])
            elif intent["kind"] == "pressure-intent":
                pressure = intent["pressureMPa"]
                if not math.isfinite(pressure) or pressure < 0 or region.get("role") != "inner":
                    raise ValueError("Invalid inner pressure")
                forces = {}
                area = 0
                for tri, key in zip(triangles, keys):
                    a,b,c = (xyz[n] for n in tri)
                    normal = cross(sub(b,a),sub(c,a))
                    side = dot(normal,sub(xyz[opposite[key]],a))
                    if not math.isfinite(side) or side == 0:
                        raise ValueError('Degenerate adjacent tetrahedron')
                    if side > 0:
                        normal = [-x for x in normal]
                    facet_area = math.sqrt(dot(normal,normal))/2
                    if not math.isfinite(facet_area) or facet_area <= 0:
                        raise ValueError("Degenerate pressure facet")
                    area += facet_area
                    for n in tri:
                        f = forces.setdefault(n,[0.,0.,0.])
                        for j in range(3):
                            f[j] -= pressure*normal[j]/6
                resultant = [sum(f[j] for f in forces.values()) for j in range(3)]
                moment = [sum(cross(xyz[n],f)[j] for n,f in forces.items()) for j in range(3)]
                record.update(state="discretized", pressureMPa=pressure, areaMm2=area, forces=[{"nodeId": n,"forceN": f} for n,f in sorted(forces.items())], resultantN=resultant, momentAboutOriginNmm=moment, thrustBasis=intent["thrustBasis"], endCapThrustApplied=False)
            else:
                raise ValueError("Unknown intent")
        except (ValueError, KeyError, TypeError) as exc:
            record["reason"] = str(exc)
        results.append(record)
    return results
