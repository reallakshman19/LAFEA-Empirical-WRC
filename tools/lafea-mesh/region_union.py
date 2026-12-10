"""Physical-region union checks independent of incidental CAD face partitions."""
import math


def point_groups(flat):
    if not flat or len(flat) % 3 or not all(math.isfinite(v) for v in flat):
        raise ValueError("Missing or invalid physical surface samples")
    return [flat[i:i+3] for i in range(0, len(flat), 3)]


def covered_by_union(points, tags, contains):
    return bool(tags) and all(any(contains(tag, point) for tag in tags) for point in point_groups(points))


def require_area_closure(reference, areas, tolerance):
    if not math.isfinite(reference) or reference <= 0 or not areas or any(not math.isfinite(a) or a <= 0 for a in areas) or not math.isfinite(tolerance) or tolerance <= 0:
        raise ValueError("Invalid physical region area evidence")
    actual = sum(areas)
    if abs(actual-reference) > reference*tolerance:
        raise ValueError("Physical region union area does not close: native=%r, mapped=%r" % (reference, actual))
    return actual
