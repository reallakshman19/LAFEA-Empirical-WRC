"""A native face may be associated only with a unique supported identity."""


def choose_region_match(signatures, sampled, witnesses):
    candidates = list(signatures)
    if not candidates or len(set(candidates)) != len(candidates):
        return None
    # Existing bidirectional sampled path: retain unique match if it is the sole signature candidate.
    if len(candidates) == 1 and sampled == candidates:
        return candidates[0]
    # Missing or ambiguous sampling: exact common-area evidence must resolve every candidate.
    if any(witnesses.get(tag) not in ("corroborated", "mismatch") for tag in candidates):
        return None
    corroborated = [tag for tag in candidates if witnesses.get(tag) == "corroborated"]
    return corroborated[0] if len(corroborated) == 1 else None
