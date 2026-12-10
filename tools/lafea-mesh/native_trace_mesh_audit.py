"""Corroborate native trace evidence against retained neutral shell triangles."""
from collections import Counter
import math
from native_trace_return import ordered_stations


def audit_retained_traces(traces, nodes, triangles):
    counts = Counter(tuple(sorted((a, b))) for tri in triangles
                     for a, b in zip(tri, tri[1:] + tri[:1]))
    exterior = {n for edge, count in counts.items() if count == 1 for n in edge}
    for row in traces:
        if row.get('state') != 'native-trace-meshed':
            continue
        try:
            stations = ordered_stations(row)
            ids = [p[0] for p in stations]
            topology = row.get('traceTopology', 'boundary')
            if topology not in ('boundary', 'interior'):
                raise ValueError('Unknown physical trace topology')
            tol = row.get('toleranceMm')
            if not isinstance(tol, (int, float)) or isinstance(tol, bool) or not math.isfinite(tol) or tol <= 0:
                raise ValueError('Explicit positive station tolerance required')
            if any(p[0] not in nodes or math.dist(nodes[p[0]], p[1:]) > tol for p in stations):
                raise ValueError('Native station does not match retained shell node')
            adjacency = [counts[tuple(sorted((a, b)))] for a, b in zip(ids, ids[1:] + ids[:1])]
            expected = 2 if topology == 'interior' else 1
            if any(n != expected for n in adjacency) or (expected == 2 and any(i in exterior for i in ids)):
                raise ValueError('Retained shell facet adjacency differs from declared physical trace')
            row['retainedFacetAdjacency'] = expected
        except (ValueError, KeyError, TypeError, IndexError) as exc:
            row.update(state='retained-topology-unresolved', reason=str(exc))
            row.pop('retainedFacetAdjacency', None)
    return traces
