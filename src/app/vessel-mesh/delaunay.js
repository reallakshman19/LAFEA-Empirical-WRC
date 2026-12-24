/**
 * The Delaunay triangulation of a set of points with whole-number coordinates: points are put in one at a time (in an
 * order that keeps neighbours together), each found by walking, then edges are flipped until every circle is empty.
 * Four points on one circle have two answers; the one with the lowest `rank` among them at the end of the diagonal is
 * taken, so that copies of the same points a period apart are cut the same way. Pure and deterministic.
 */
import { inCircle, orient } from './exact.js';

/**
 * @param xs, ys whole numbers (Float64Array or array), all points different
 * @param rank   one number a point; copies of a point share it
 * @returns { triangles: Int32Array (3 a triangle, anticlockwise), neighbours: Int32Array (across the edge opposite each
 *            corner, -1 on the outside) }
 */
export function delaunay(xs, ys, rank) {
  const n = xs.length;
  let lowX = Infinity; let lowY = Infinity; let highX = -Infinity; let highY = -Infinity;
  for (let i = 0; i < n; i += 1) { lowX = Math.min(lowX, xs[i]); highX = Math.max(highX, xs[i]); lowY = Math.min(lowY, ys[i]); highY = Math.max(highY, ys[i]); }
  const span = Math.max(highX - lowX, highY - lowY, 1);
  // One triangle round everything, far enough out not to touch the shape of the hull that matters (its corners are whole too).
  const far = 64 * Math.ceil(span);
  const midX = Math.round((lowX + highX) / 2); const midY = Math.round((lowY + highY) / 2);
  const X = new Float64Array(n + 3); const Y = new Float64Array(n + 3); const R = new Float64Array(n + 3);
  X.set(xs); Y.set(ys); R.set(rank);
  X.set([midX - 2 * far, midX + 2 * far, midX], n); Y.set([midY - far, midY - far, midY + 2 * far], n); R.fill(Infinity, n);

  const T = new Int32Array(3 * (2 * n + 7)); // corners
  const N = new Int32Array(T.length).fill(-1); // neighbour triangle across the edge opposite each corner
  T.set([n, n + 1, n + 2]);
  let count = 1;
  let last = 0;
  const stack = [];

  const swapWith = (t, from, to) => { if (t >= 0) { const at = 3 * t; N[N[at] === from ? at : N[at + 1] === from ? at + 1 : at + 2] = to; } };

  const locate = (x, y) => {
    let t = last;
    for (let guard = 0; guard < 4 * count + 64; guard += 1) {
      const at = 3 * t; const a = T[at]; const b = T[at + 1]; const c = T[at + 2];
      if (N[at] >= 0 && orient(X[b], Y[b], X[c], Y[c], x, y) < 0) t = N[at];
      else if (N[at + 1] >= 0 && orient(X[c], Y[c], X[a], Y[a], x, y) < 0) t = N[at + 1];
      else if (N[at + 2] >= 0 && orient(X[a], Y[a], X[b], Y[b], x, y) < 0) t = N[at + 2];
      else return t;
    }
    throw new Error('The mesher lost its way looking for a point.');
  };

  const setTriangle = (t, a, b, c, na, nb, nc) => { const at = 3 * t; T[at] = a; T[at + 1] = b; T[at + 2] = c; N[at] = na; N[at + 1] = nb; N[at + 2] = nc; };

  /** Is the edge opposite corner 0 of t to be flipped, seen with the corner beyond it? */
  const wrong = (p, a, b, q) => {
    const s = inCircle(X[p], Y[p], X[a], Y[a], X[b], Y[b], X[q], Y[q]);
    if (s !== 0) return s > 0;
    if (!(orient(X[p], Y[p], X[a], Y[a], X[q], Y[q]) > 0 && orient(X[p], Y[p], X[q], Y[q], X[b], Y[b]) > 0)) return false;
    return Math.min(R[p], R[q]) < Math.min(R[a], R[b]);
  };

  /** Triangles on the stack have the new point p as corner 0. */
  const legalize = () => {
    while (stack.length) {
      const t = stack.pop(); const at = 3 * t; const o = N[at];
      if (o < 0) continue;
      const p = T[at]; const a = T[at + 1]; const b = T[at + 2];
      const oat = 3 * o; const k = N[oat] === t ? 0 : N[oat + 1] === t ? 1 : 2;
      const q = T[oat + k];
      if (!wrong(p, a, b, q)) continue;
      const beyondA = N[oat + ((k + 1) % 3)]; // o = (q, b, a) from k: across the edge a-q
      const beyondB = N[oat + ((k + 2) % 3)]; // across the edge q-b
      const besideA = N[at + 2]; const besideB = N[at + 1]; // of t: across p-a, across b-p
      setTriangle(t, p, a, q, beyondA, o, besideA);
      setTriangle(o, p, q, b, beyondB, besideB, t);
      swapWith(beyondA, o, t);
      swapWith(besideB, t, o);
      stack.push(t, o);
    }
  };

  const insert = (p) => {
    const t = locate(X[p], Y[p]); const at = 3 * t;
    const c0 = T[at]; const c1 = T[at + 1]; const c2 = T[at + 2]; const n0 = N[at]; const n1 = N[at + 1]; const n2 = N[at + 2];
    const on0 = orient(X[c1], Y[c1], X[c2], Y[c2], X[p], Y[p]) === 0; const on1 = orient(X[c2], Y[c2], X[c0], Y[c0], X[p], Y[p]) === 0; const on2 = orient(X[c0], Y[c0], X[c1], Y[c1], X[p], Y[p]) === 0;
    if (on0 + on1 + on2 > 1) throw new Error('Two of the mesh\'s points are the same.');
    if (!(on0 || on1 || on2)) {
      const u = count; const v = count + 1; count += 2;
      setTriangle(t, p, c1, c2, n0, u, v);
      setTriangle(u, p, c2, c0, n1, v, t);
      setTriangle(v, p, c0, c1, n2, t, u);
      swapWith(n1, t, u); swapWith(n2, t, v);
      stack.push(t, u, v);
    } else {
      // On the edge a-b opposite corner e of t; the triangle beyond has corner f.
      const c = [c0, c1, c2]; const nb = [n0, n1, n2];
      const k = on0 ? 0 : on1 ? 1 : 2; const e = c[k]; const a = c[(k + 1) % 3]; const b = c[(k + 2) % 3];
      const nA = nb[(k + 1) % 3]; const nB = nb[(k + 2) % 3]; // across b-e, across e-a
      const o = nb[k]; const oat = 3 * o; const j = N[oat] === t ? 0 : N[oat + 1] === t ? 1 : 2;
      const f = T[oat + j]; const oNearA = N[oat + ((j + 1) % 3)]; const oNearB = N[oat + ((j + 2) % 3)]; // o = (f, b, a): across a-f, across f-b
      const u = count; const v = count + 1; count += 2;
      setTriangle(t, p, b, e, nA, u, v);
      setTriangle(u, p, e, a, nB, o, t);
      setTriangle(o, p, a, f, oNearA, v, u);
      setTriangle(v, p, f, b, oNearB, t, o);
      swapWith(nB, t, u); swapWith(oNearB, o, v);
      stack.push(t, u, o, v);
    }
    last = t;
    legalize();
  };

  for (const p of nearOrder(xs, ys, lowX, lowY, span)) insert(p);

  // Leave out the triangles that touch the outer three corners.
  const place = new Int32Array(count).fill(-1);
  let kept = 0;
  for (let t = 0; t < count; t += 1) if (T[3 * t] < n && T[3 * t + 1] < n && T[3 * t + 2] < n) { place[t] = kept; kept += 1; }
  const triangles = new Int32Array(3 * kept); const neighbours = new Int32Array(3 * kept);
  for (let t = 0; t < count; t += 1) {
    if (place[t] < 0) continue;
    for (let k = 0; k < 3; k += 1) { triangles[3 * place[t] + k] = T[3 * t + k]; const o = N[3 * t + k]; neighbours[3 * place[t] + k] = o < 0 ? -1 : place[o]; }
  }
  return { triangles, neighbours };
}

/** The points in an order in which each is near the one before: along a Hilbert curve through a 1024 by 1024 grid. */
function nearOrder(xs, ys, lowX, lowY, span) {
  const key = new Float64Array(xs.length);
  for (let i = 0; i < xs.length; i += 1) {
    let x = Math.min(1023, Math.floor((1024 * (xs[i] - lowX)) / span)); let y = Math.min(1023, Math.floor((1024 * (ys[i] - lowY)) / span));
    let d = 0;
    for (let s = 512; s > 0; s = Math.floor(s / 2)) {
      const rx = (x & s) > 0 ? 1 : 0; const ry = (y & s) > 0 ? 1 : 0;
      d += s * s * ((3 * rx) ^ ry);
      if (ry === 0) { if (rx === 1) { x = 1023 - x; y = 1023 - y; } [x, y] = [y, x]; }
    }
    key[i] = d * 2 ** 24 + i; // the place on the curve, then the point's own number
  }
  return key.sort().map((k) => k % 2 ** 24);
}
