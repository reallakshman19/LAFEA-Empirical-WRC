"""Audit actual returned native stations independently of the Gmsh runtime."""
import math
from native_station_identity import common_index_pairs


def pair_observed_traces(rows):
    """One current density variant; no inferred weld or automatic body pairing."""
    grouped = {}
    for body in rows:
        if body.get('state') != 'meshed':
            continue
        for trace in body.get('nativeJointTraces', []):
            grouped.setdefault(trace['jointId'], []).append((body['bodyId'], trace))
    out = []
    for joint, items in grouped.items():
        result = {'jointId': joint, 'state': 'unresolved'}
        try:
            if len(items) != 2 or items[0][0] == items[1][0]:
                raise ValueError('Select one returned mesh per paired body')
            (a, ra), (b, rb) = items
            if any(r['state'] != 'native-trace-meshed' or not r.get('commonStationPlan') for r in [ra, rb]):
                raise ValueError('Common native station generation unavailable')
            aa, bb = ordered_stations(ra), ordered_stations(rb)
            n = len(aa)
            limit = ra.get('maxOffsetMm')
            if not isinstance(limit, (int, float)) or isinstance(limit, bool) or not math.isfinite(limit) or limit <= 0 or limit != rb.get('maxOffsetMm'):
                raise ValueError('Inconsistent or invalid paired station offset limits')
            if n != len(bb) or n < 3:
                raise ValueError('Different returned station counts')
            indexed = common_index_pairs(ra, rb, aa, bb, limit)
            if indexed is not None:
                pairs, worst = indexed
                result.update(state='paired-native-stations', aBody=a, bBody=b, maxOffsetMm=worst,
                              pairs=pairs, pairingAuthority='common-cad-station-index')
                out.append(result)
                continue
            candidates = []
            for shift in (i for i, p in enumerate(bb) if math.dist(aa[0][1:], p[1:]) <= limit):
                for direction in (1, -1):
                    order = [(shift + direction*i) % n for i in range(n)]
                    worst = max(math.dist(p[1:], bb[j][1:]) for p, j in zip(aa, order))
                    if worst <= limit:
                        candidates.append((worst, order))
            if len(candidates) != 1:
                raise ValueError('Returned station phase ambiguous or beyond offset')
            worst, order = candidates[0]
            result.update(state='paired-native-stations', aBody=a, bBody=b, maxOffsetMm=worst,
                          pairs=[[p[0], bb[j][0]] for p, j in zip(aa, order)])
        except (ValueError, KeyError, TypeError, IndexError) as exc:
            result['reason'] = str(exc)
        out.append(result)
    return out


def ordered_stations(trace):
    ids, points = trace['nodeIds'], trace['stations']
    n = len(ids)
    if n < 3 or len(set(ids)) != n or len(points) != n:
        raise ValueError('Invalid returned station identities')
    if any(len(p) != 4 or not isinstance(p[0], int) or isinstance(p[0], bool) or
           any(not isinstance(x, (int, float)) or isinstance(x, bool) or not math.isfinite(x) for x in p[1:]) for p in points):
        raise ValueError('Invalid returned station coordinates')
    by_id = {p[0]: p for p in points}
    if len(by_id) != n or set(by_id) != set(ids):
        raise ValueError('Returned station identity differs from cycle')
    if any(trace.get(k) != n for k in ['requestedSegments', 'actualSegments']):
        raise ValueError('Returned station count differs from plan')
    return [by_id[i] for i in ids]
