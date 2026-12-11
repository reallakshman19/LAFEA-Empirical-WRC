/**
 * Plain words for geometry that could not be built, and which results depend on it. Pure; no DOM, no kernel.
 */

/** OpenCascade (through replicad) throws a bare number for its own exceptions. Say what that means. */
export function kernelErrorText(error) {
  const raw = error?.message ?? error;
  if (typeof raw === 'number' || /^\d+$/u.test(String(raw).trim())) {
    return 'OpenCascade could not build this shape (internal error ' + String(raw).trim() + '). Try another size or position.';
  }
  return String(raw);
}

/** Every feature id that `id` is built from, itself included. */
export function upstreamIds(features, id) {
  const byId = new Map(features.map((f) => [f.id, f]));
  const seen = new Set();
  const stack = [id];
  while (stack.length) {
    const next = stack.pop();
    if (seen.has(next) || !byId.has(next)) continue;
    seen.add(next);
    stack.push(...byId.get(next).inputs);
  }
  return seen;
}

/** The ids `id` is built from that failed to build, in document order. */
export function failedUpstream(features, id, failed) {
  const upstream = upstreamIds(features, id);
  return features.map((f) => f.id).filter((fid) => upstream.has(fid) && failed.has(fid));
}

/** The note shown on a WRC screen whose geometry failed. */
export function geometryFailedNote(ids) {
  return 'Geometry failed (' + ids.join(', ') + '): this WRC result uses the entered sizes, not a built model. ';
}
