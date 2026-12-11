"""Native source boundary ownership through explicit OCC fragmentation history.
No CAD matching or fixture-dependent tag guesses in these pure history checks.
"""


def descendant_boundary_tags(source_tags, history, boundary):
    if not source_tags or len(source_tags) != len(set(source_tags)):
        raise ValueError("Missing or duplicate original region faces")
    descendants = set()
    for tag in source_tags:
        mapped = history.get(tag)
        if not mapped:
            raise ValueError("Missing native fragment history for source face %s" % tag)
        if any(t not in boundary for t in mapped):
            raise ValueError("Fragment face outside original material boundary")
        descendants.update(mapped)
    if not descendants:
        raise ValueError("Empty native region descendants")
    return sorted(descendants)


def native_face_history(source_faces, maps):
    if len(source_faces) != len(set(source_faces)) or len(maps) != len(source_faces):
        raise ValueError("Ambiguous native fragment input history")
    return {tag: {int(t) for d, t in row if d == 2}
            for tag, row in zip(source_faces, maps)}


def region_history_candidates(source_tags, history, boundary):
    """Classify missing evidence separately from contradictory material ownership."""
    if not source_tags or len(source_tags) != len(set(source_tags)):
        raise ValueError("Missing or duplicate original region faces")
    known, missing = set(), []
    for tag in source_tags:
        mapped = history.get(tag) if history is not None else None
        if not mapped:
            missing.append(tag)
            continue
        if any(t not in boundary for t in mapped):
            raise ValueError("Fragment face outside original material boundary")
        known.update(mapped)
    if not missing:
        return {"mode": "native-fragment-history", "required": sorted(known), "candidates": sorted(known), "missing": []}
    return {"mode": "partial-history-geometric" if known else "sampled-union",
            "required": sorted(known), "candidates": None, "missing": missing}


def require_history_selection(plan, selected):
    """Incomplete history may be corroborated, never overridden or fabricated."""
    if not selected or len(selected) != len(set(selected)):
        raise ValueError("Missing or duplicate selected region faces")
    if not set(plan["required"]).issubset(selected):
        raise ValueError("Geometric association omits known native descendants")
    if plan["candidates"] is not None and set(selected) != set(plan["candidates"]):
        raise ValueError("Geometric association changes complete native history")
    return selected
