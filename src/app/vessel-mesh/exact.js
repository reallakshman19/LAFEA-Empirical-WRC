/**
 * Two geometric tests that are never wrong: which side of a line, and inside or outside a circle.
 * Points are whole numbers (the mesher rounds its coordinates to a fine grid first), so when the quick floating-point
 * answer is too close to call, the same determinant is worked out again in BigInt, exactly. Pure.
 */
const EPS = Number.EPSILON;
const ORIENT_BOUND = 8 * EPS;
const CIRCLE_BOUND = 32 * EPS;

/** Twice the signed area of a, b, c as a sign: > 0 when they turn anticlockwise, 0 on one line. */
export function orient(ax, ay, bx, by, cx, cy) {
  const l = (ax - cx) * (by - cy);
  const r = (ay - cy) * (bx - cx);
  const det = l - r;
  if (Math.abs(det) > ORIENT_BOUND * (Math.abs(l) + Math.abs(r))) return det;
  return exactOrient(ax, ay, bx, by, cx, cy);
}

function exactOrient(...v) {
  const [ax, ay, bx, by, cx, cy] = v.map(BigInt);
  return sign((ax - cx) * (by - cy) - (ay - cy) * (bx - cx));
}

/** > 0 when d is inside the circle through a, b, c (anticlockwise), 0 on it. */
export function inCircle(ax, ay, bx, by, cx, cy, dx, dy) {
  const x1 = ax - dx; const y1 = ay - dy; const x2 = bx - dx; const y2 = by - dy; const x3 = cx - dx; const y3 = cy - dy;
  const p1 = x2 * y3; const q1 = x3 * y2; const p2 = x3 * y1; const q2 = x1 * y3; const p3 = x1 * y2; const q3 = x2 * y1;
  const a = x1 * x1 + y1 * y1; const b = x2 * x2 + y2 * y2; const c = x3 * x3 + y3 * y3;
  const det = a * (p1 - q1) + b * (p2 - q2) + c * (p3 - q3);
  const size = a * (Math.abs(p1) + Math.abs(q1)) + b * (Math.abs(p2) + Math.abs(q2)) + c * (Math.abs(p3) + Math.abs(q3));
  if (Math.abs(det) > CIRCLE_BOUND * size) return det;
  return exactInCircle(ax, ay, bx, by, cx, cy, dx, dy);
}

function exactInCircle(...v) {
  const [ax, ay, bx, by, cx, cy, dx, dy] = v.map(BigInt);
  const x1 = ax - dx; const y1 = ay - dy; const x2 = bx - dx; const y2 = by - dy; const x3 = cx - dx; const y3 = cy - dy;
  return sign((x1 * x1 + y1 * y1) * (x2 * y3 - x3 * y2) + (x2 * x2 + y2 * y2) * (x3 * y1 - x1 * y3) + (x3 * x3 + y3 * y3) * (x1 * y2 - x2 * y1));
}

const sign = (v) => (v > 0n ? 1 : v < 0n ? -1 : 0);
