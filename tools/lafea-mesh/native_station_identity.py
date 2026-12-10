"""Common CAD station identity, corroborated on each retained mesh cycle."""
import math


def valid_point(p):
    return isinstance(p, (list, tuple)) and len(p) == 3 and all(
        isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in p)


def planned_station_ids(witnesses, stations, tolerance):
    """Find the unique *same-body* cycle representation of exact CAD witnesses."""
    n = len(stations)
    if (n < 3 or not isinstance(witnesses, list) or len(witnesses) != n or
            not all(valid_point(p) for p in witnesses) or not isinstance(tolerance, (int, float)) or
            isinstance(tolerance, bool) or not math.isfinite(tolerance) or tolerance <= 0):
        raise ValueError('Invalid common station witnesses or CAD tolerance')
    if any(not isinstance(p, (list, tuple)) or len(p) != 4 or not valid_point(p[1:]) or
           not isinstance(p[0], int) or isinstance(p[0], bool) for p in stations):
        raise ValueError('Invalid retained station coordinates')
    if len({p[0] for p in stations}) != n:
        raise ValueError('Duplicate retained station identity')
    matched = None
    for shift, p in enumerate(stations):
        if math.dist(witnesses[0], p[1:]) > tolerance:
            continue
        for direction in (1, -1):
            order = [(shift + direction*i) % n for i in range(n)]
            if any(math.dist(w, stations[j][1:]) > tolerance for w, j in zip(witnesses, order)):
                continue
            if matched is not None:
                raise ValueError('Same-body CAD witness cycle is ambiguous')
            matched = [stations[j][0] for j in order]
    if matched is None:
        raise ValueError('Common CAD witnesses do not match retained station cycle')
    return matched


def validate_identity(trace, stations):
    identity = trace.get('commonStationIdentity')
    if not isinstance(identity, dict) or not isinstance(identity.get('planId'), str) or not identity['planId']:
        raise ValueError('Missing common station plan identity')
    ids = planned_station_ids(identity.get('witnesses'), stations, trace.get('toleranceMm'))
    if ids != identity.get('nodeIds'):
        raise ValueError('Returned station index differs from native CAD witnesses')
    return identity['planId'], ids


def common_index_pairs(ra, rb, aa, bb, limit):
    """Only old returns without either receipt may use geometric phase search."""
    if 'commonStationIdentity' not in ra and 'commonStationIdentity' not in rb:
        return None
    plan_a, ids_a = validate_identity(ra, aa)
    plan_b, ids_b = validate_identity(rb, bb)
    if plan_a != plan_b or len(ids_a) != len(ids_b):
        raise ValueError('Common station plans differ')
    a = {p[0]: p[1:] for p in aa}
    b = {p[0]: p[1:] for p in bb}
    partner = dict(zip(ids_a, ids_b))
    pairs = [[p[0], partner[p[0]]] for p in aa]
    gap = max(math.dist(a[i], b[j]) for i, j in pairs)
    if not math.isfinite(limit) or limit <= 0 or gap > limit:
        raise ValueError('Common station physical offset exceeds declared limit')
    return pairs, gap
