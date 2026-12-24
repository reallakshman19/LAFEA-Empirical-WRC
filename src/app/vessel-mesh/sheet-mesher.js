/**
 * Triangles on a cylinder's wall laid flat: a sheet `width` round (its two sides are the same line on the cylinder) and
 * `length` long, with any number of holes. Each hole is a closed line of given points, which the mesh keeps exactly as
 * they are; it is fine at the holes and coarser away from them (roadmap 3.5a, docs/VESSEL-MESH.md). There is no seam:
 * the points near one side are copied beyond the other before they are joined up. The same input always gives the same
 * mesh. Pure; loaded only where a whole-vessel model is built.
 */
import { delaunay } from './delaunay.js';
import { SHEET_LIMITS, sheetQuality } from './sheet-quality.js';

/** Settings of the method itself (not of the result): how full the mesh is, and how long it is smoothed. */
export const SHEET_METHOD = Object.freeze({
  fill: 1.25, // a triangle whose circle is this much larger than its size asks for gets a point in it
  apart: 0.72, // no new point nearer another than this share of the size there
  clear: 0.62, // ... nor nearer a hole's or an end's line
  fillRounds: 40, smoothRounds: 6,
  poor: 28, polishRounds: 24, // after that, triangles with an angle under `poor` degrees are worked on one by one
});
/** The largest size round the cylinder: at least this many triangles, so that none reaches a copy of itself. */
export const FEWEST_ROUND = 12;

/** Problems with the input, as sentences. */
export function sheetProblems({ width, length, holes = [], cap, growth = 1.3 }) {
  const out = [];
  if (!(width > 0 && length > 0)) return ['the sheet\'s width and length must be more than 0.'];
  if (!(cap > 0)) out.push('the largest element size must be more than 0.');
  if (!(growth > 1)) out.push('the growth must be more than 1.');
  const shapes = [];
  for (const h of holes) {
    if (!(h.points?.length >= 8)) { out.push(`${h.id}: its outline needs at least 8 points.`); continue; }
    if (h.points.some((p) => !p.every(Number.isFinite))) { out.push(`${h.id}: its outline has a point that is not a number.`); continue; }
    const s = outline(h, width);
    if (!(s.area > 0)) { out.push(`${h.id}: its points must go round it anticlockwise.`); continue; }
    if (s.maxS - s.minS > 0.9 * width) { out.push(`${h.id}: it reaches too far round the cylinder.`); continue; }
    if (crossesItself(s.points)) { out.push(`${h.id}: its outline crosses itself.`); continue; }
    const step = Math.max(...s.steps);
    if (s.minX < step || s.maxX > length - step) out.push(`${h.id}: it reaches an end of the shell, or comes nearer than one element to it.`);
    shapes.push(s);
  }
  for (let i = 0; i < shapes.length; i += 1) {
    for (let j = i + 1; j < shapes.length; j += 1) {
      const [a, b] = [shapes[i], shapes[j]];
      const shift = width * Math.round((mid(a) - mid(b)) / width);
      const q = b.points.map(([s, x]) => [s + shift, x]);
      const least = 2 * Math.max(...a.steps, ...b.steps);
      const gap = gapBetween(a.points, q);
      if (gap === 0) out.push(`${a.id} and ${b.id} overlap.`);
      else if (gap < least) out.push(`${a.id} and ${b.id} are ${gap.toFixed(1)} mm apart: at least two elements (${least.toFixed(1)} mm) are needed between them.`);
    }
  }
  return out;
}
const mid = (s) => (s.minS + s.maxS) / 2;

/**
 * The mesh.
 * @param input { width, length, holes: [{ id, points: [[s, x], …] }], cap, growth, limits }
 *   s round the cylinder (any multiple of the width may be added), x along it; `cap` the largest element size and
 *   `growth` the ratio of one element's size to the next, going away from a hole.
 * @returns { nodes: [{ id, s, x, hole, end }], triangles: [[i, j, k], …] (anticlockwise in s, x), quality }
 *   A hole's nodes come first, in its own order (`H1:0`, …), then the ends' and the rest. s is in [-width/2, width/2).
 */
export function meshSheet(input) {
  const { width, length, holes = [], growth = 1.3, limits = SHEET_LIMITS } = input;
  const problems = sheetProblems(input);
  if (problems.length) throw new Error(problems.join(' '));
  const cap = Math.min(input.cap, width / FEWEST_ROUND, length / 3);
  const grid = gridOf(width, length);
  const shapes = holes.map((h) => outline(h, width));
  const size = sizeField(shapes, { width, cap, growth });

  const fixed = [];
  shapes.forEach((h) => h.points.forEach(([s, x], k) => fixed.push({ id: `${h.id}:${k}`, s, x, hole: h.id, end: null, step: Math.max(h.steps[k], h.steps[(k + h.steps.length - 1) % h.steps.length]) })));
  for (const [end, x] of [['A', 0], ['B', length]]) {
    const line = endPoints(width, (s) => size(s, x));
    line.forEach((s, k) => fixed.push({ id: `${end}:${k}`, s, x, hole: null, end, step: Math.max((line[k + 1] ?? line[0] + width) - s, s - (line[k - 1] ?? line.at(-1) - width)) }));
  }
  const walls = segmentsOf(shapes, fixed, width);
  const clear = clearance({ width, cap, walls, shapes });
  const space = { width, length, grid, fixed, size, clear, cap };

  let free = seed(space);
  free = fill(space, free);
  for (let k = 0; k < SHEET_METHOD.smoothRounds; k += 1) {
    free = smooth(space, free);
    if (k === 2 || k === 4) free = tidy(space, free);
  }
  const inside = (points, list) => list.filter((t) => !insideHole(points, t, fixed.length, space, shapes));
  free = polish(space, free, inside);
  const points = [...fixed, ...free];
  const triangles = inside(points, periodicTriangles(space, points));
  const nodes = points.map((p, i) => ({ id: p.id ?? `S:${i - fixed.length}`, s: wrap(p.s, width), x: p.x, hole: p.hole ?? null, end: p.end ?? null }));
  const mesh = { width, length, nodes, triangles };
  const quality = sheetQuality(mesh, { outlines: shapes.map((h) => ({ id: h.id, count: h.points.length })), holeArea: shapes.reduce((sum, h) => sum + h.area, 0), limits });
  if (quality.problems.length) throw new Error(`The mesh is not good enough to solve: ${quality.problems.join(' ')}`);
  return { ...mesh, size, quality };
}

const wrap = (s, width) => { const w = s - width * Math.floor(s / width + 0.5); return w >= width / 2 ? w - width : Math.max(w, -width / 2); };
/** a - b round the cylinder, the short way. */
const round = (d, width) => d - width * Math.round(d / width);

/** A hole's outline, anticlockwise, in one piece (no jump over the side), with its steps and box. */
function outline(hole, width) {
  const points = [];
  for (const [s, x] of hole.points) points.push(points.length ? [points.at(-1)[0] + round(s - points.at(-1)[0], width), x] : [s, x]);
  let area = 0;
  points.forEach(([s, x], k) => { const [s2, x2] = points[(k + 1) % points.length]; area += (s * x2 - s2 * x) / 2; });
  const steps = points.map(([s, x], k) => { const [s2, x2] = points[(k + 1) % points.length]; return Math.hypot(s2 - s, x2 - x); });
  const ss = points.map((p) => p[0]); const xs = points.map((p) => p[1]);
  return { id: hole.id, points, steps, area, minS: Math.min(...ss), maxS: Math.max(...ss), minX: Math.min(...xs), maxX: Math.max(...xs) };
}

function crossesItself(points) {
  const n = points.length;
  for (let i = 0; i < n; i += 1) for (let j = i + 2; j < n; j += 1) if (!(i === 0 && j === n - 1) && cross(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) return true;
  return false;
}
const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

function contains(points, s, x) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [s1, x1] = points[i]; const [s2, x2] = points[j];
    if ((x1 > x) !== (x2 > x) && s < ((s2 - s1) * (x - x1)) / (x2 - x1) + s1) inside = !inside;
  }
  return inside;
}

function toSegment(s, x, [s1, x1], [s2, x2]) {
  const ds = s2 - s1; const dx = x2 - x1;
  const t = Math.max(0, Math.min(1, ((s - s1) * ds + (x - x1) * dx) / (ds * ds + dx * dx)));
  return Math.hypot(s - s1 - t * ds, x - x1 - t * dx);
}

/** The least distance between two outlines, 0 when they meet or one holds the other. */
function gapBetween(a, b) {
  if (contains(a, ...b[0]) || contains(b, ...a[0])) return 0;
  let least = Infinity;
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < b.length; j += 1) {
      const [a1, a2, b1, b2] = [a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length]];
      if (cross(a1, a2, b1, b2)) return 0;
      least = Math.min(least, toSegment(...a1, b1, b2), toSegment(...b1, a1, a2));
    }
  }
  return least;
}

/** Whole-number coordinates: a power of two a millimetre, fine enough that rounding moves a point by under 1e-9 of the sheet. */
function gridOf(width, length) {
  const per = 2 ** Math.floor(Math.log2(2 ** 40 / Math.max(width, length)));
  return { per, width: Math.round(width * per), length: Math.round(length * per) };
}

/** The size wanted at a point: a hole's own step at the hole, one growth larger each element away from it, up to the cap. */
function sizeField(shapes, { width, cap, growth }) {
  const slope = growth - 1;
  const sources = shapes.map((h) => ({ ...h, least: Math.min(...h.steps), local: h.points.map((_, k) => (h.steps[k] + h.steps[(k + h.steps.length - 1) % h.steps.length]) / 2) }));
  return (s, x) => {
    let best = cap;
    for (const h of sources) {
      const near = s - width * Math.round((s - (h.minS + h.maxS) / 2) / width);
      const box = Math.hypot(Math.max(0, h.minS - near, near - h.maxS), Math.max(0, h.minX - x, x - h.maxX));
      if (h.least + slope * box >= best) continue;
      for (let k = 0; k < h.points.length; k += 1) {
        const v = h.local[k] + slope * Math.hypot(near - h.points[k][0], x - h.points[k][1]);
        if (v < best) best = v;
      }
    }
    return best;
  };
}

/** Points along an end: spaced by the size there, the last step closing on the first. */
function endPoints(width, sizeAt) {
  const fine = 2000; const sum = [0];
  for (let k = 0; k < fine; k += 1) sum.push(sum[k] + width / fine / sizeAt(-width / 2 + ((k + 0.5) * width) / fine));
  const count = Math.max(FEWEST_ROUND, Math.ceil(sum[fine]));
  const out = []; let k = 0;
  for (let i = 0; i < count; i += 1) {
    const want = (i * sum[fine]) / count;
    while (sum[k + 1] <= want) k += 1;
    out.push(-width / 2 + ((k + (want - sum[k]) / (sum[k + 1] - sum[k])) * width) / fine);
  }
  return out;
}

/** Every line the mesh must keep, with its two ends. */
function segmentsOf(shapes, fixed, width) {
  const out = [];
  for (const h of shapes) h.points.forEach((p, k) => out.push([p, h.points[(k + 1) % h.points.length]]));
  for (const end of ['A', 'B']) {
    const line = fixed.filter((p) => p.end === end);
    line.forEach((p, k) => out.push([[p.s, p.x], k + 1 < line.length ? [line[k + 1].s, p.x] : [line[0].s + width, p.x]]));
  }
  return out;
}

/** Buckets of a periodic sheet: `near(s, x, reach, visit)` visits what was put within about `reach`. */
function buckets(width, cell) {
  const across = Math.max(1, Math.floor(width / cell)); const wide = width / across;
  const map = new Map();
  const column = (s) => ((Math.floor(s / wide) % across) + across) % across;
  return {
    put(s, x, value) { const key = column(s) + across * (Math.floor(x / cell) + 4); const list = map.get(key); if (list) list.push(value); else map.set(key, [value]); },
    near(s, x, reach, visit) {
      const ks = Math.min(Math.ceil(reach / wide), Math.floor(across / 2)); const kx = Math.ceil(reach / cell);
      const c = column(s); const r = Math.floor(x / cell) + 4;
      const seen = Math.min(across, 2 * ks + 1);
      for (let i = 0; i < seen; i += 1) for (let j = -kx; j <= kx; j += 1) { const list = map.get(((c - ks + i + across) % across) + across * (r + j)); if (list) for (const v of list) if (visit(v)) return true; }
      return false;
    },
  };
}

/** May a free point stand here? Not in a hole, nor so near a kept line that the line would be lost or its triangle flat. */
function clearance({ width, cap, walls, shapes }) {
  const longest = Math.max(...walls.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1])));
  const cell = Math.max(longest, cap / 4);
  const table = buckets(width, cell);
  for (const w of walls) table.put((w[0][0] + w[1][0]) / 2, (w[0][1] + w[1][1]) / 2, w);
  return (s, x, length) => {
    if (!(x > 0 && x < length)) return false;
    for (const h of shapes) {
      const near = s - width * Math.round((s - mid(h)) / width);
      if (near > h.minS && near < h.maxS && x > h.minX && x < h.maxX && contains(h.points, near, x)) return false;
    }
    return !table.near(s, x, 1.5 * longest, ([a, b]) => {
      const near = s - width * Math.round((s - (a[0] + b[0]) / 2) / width);
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return toSegment(near, x, a, b) < SHEET_METHOD.clear * long || Math.hypot(near - (a[0] + b[0]) / 2, x - (a[1] + b[1]) / 2) < 0.55 * long;
    });
  };
}

/** The first free points: rows of the largest triangles, where the size allows them. */
function seed({ width, length, size, clear, cap }) {
  const out = [];
  const round_ = Math.max(FEWEST_ROUND, Math.ceil(width / cap)); const ds = width / round_;
  const rows = Math.max(2, Math.round(length / (cap * Math.sqrt(3 / 4)))); const dx = length / rows;
  for (let j = 1; j < rows; j += 1) {
    for (let i = 0; i < round_; i += 1) {
      const s = -width / 2 + (i + (j % 2 ? 0.5 : 0)) * ds; const x = j * dx;
      if (size(s, x) > 0.8 * cap && clear(s, x, length)) out.push({ s, x });
    }
  }
  return out;
}

/** The triangles of one turn of the sheet, as triples of indices into `points`. */
function periodicTriangles({ width, grid, cap }, points) {
  const n = points.length;
  const margin = Math.min(Math.round(5 * cap * grid.per), Math.floor(grid.width / 2));
  const half = Math.floor(grid.width / 2);
  const xs = []; const ys = []; const rank = [];
  const whole = points.map((p) => { const w = Math.round(wrap(p.s, width) * grid.per); return [w, p.end === 'B' ? grid.length : Math.round(p.x * grid.per)]; });
  whole.forEach(([s, x], i) => { xs.push(s); ys.push(x); rank.push(i); });
  const beyond = (shift, test) => whole.forEach(([s, x], i) => { if (test(s)) { xs.push(s + shift); ys.push(x); rank.push(i); } });
  beyond(grid.width, (s) => s < -half + margin);
  beyond(-grid.width, (s) => s >= half - margin);
  const { triangles } = delaunay(xs, ys, rank);
  const out = []; const turn = 3 * grid.width;
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t], triangles[t + 1], triangles[t + 2]];
    const middle = 2 * (xs[a] + xs[b] + xs[c]); // six times the middle: one copy of each triangle has it in [-w/2, w/2)
    if (middle < -turn || middle >= turn) continue;
    // Start each at its lowest number, so a triangle reads the same wherever it was found.
    const ids = [rank[a], rank[b], rank[c]]; const k = ids.indexOf(Math.min(...ids));
    out.push([ids[k], ids[(k + 1) % 3], ids[(k + 2) % 3]]);
  }
  if (n) out.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  return out;
}

/** The three corners of a triangle in one piece, the first where its node is. */
function corners(points, [i, j, k], width) {
  const a = points[i];
  return [[a.s, a.x], [a.s + round(points[j].s - a.s, width), points[j].x], [a.s + round(points[k].s - a.s, width), points[k].x]];
}

function circle([a, b, c]) {
  const bs = b[0] - a[0]; const bx = b[1] - a[1]; const cs = c[0] - a[0]; const cx = c[1] - a[1];
  const d = 2 * (bs * cx - bx * cs);
  const u = (cx * (bs * bs + bx * bx) - bx * (cs * cs + cx * cx)) / d; const v = (bs * (cs * cs + cx * cx) - cs * (bs * bs + bx * bx)) / d;
  return { s: a[0] + u, x: a[1] + v, radius: Math.hypot(u, v) };
}

function insideHole(points, t, fixedCount, { width }, shapes) {
  if (t.some((i) => i >= fixedCount) || points[t[0]].hole === null || points[t[0]].hole !== points[t[1]].hole || points[t[0]].hole !== points[t[2]].hole) return false;
  const shape = shapes.find((h) => h.id === points[t[0]].hole);
  const c = corners(points, t, width); const s = (c[0][0] + c[1][0] + c[2][0]) / 3;
  return contains(shape.points, s - width * Math.round((s - mid(shape)) / width), (c[0][1] + c[1][1] + c[2][1]) / 3);
}

/** Points put into the triangles that are too large, the worst first, until none is. */
function fill(space, start) {
  const { width, length, fixed, size, clear, cap } = space;
  let free = start;
  for (let k = 0; k < SHEET_METHOD.fillRounds; k += 1) {
    const points = [...fixed, ...free];
    const wanted = [];
    for (const t of periodicTriangles(space, points)) {
      const c = circle(corners(points, t, width));
      if (!(c.radius < 1e6 * cap)) continue;
      const h = size(c.s, c.x);
      const over = (c.radius * Math.sqrt(3)) / h;
      if (over > SHEET_METHOD.fill) wanted.push({ s: wrap(c.s, width), x: c.x, h, over });
    }
    wanted.sort((a, b) => b.over - a.over || a.x - b.x || a.s - b.s);
    const table = buckets(width, cap / 4);
    points.forEach((p) => table.put(p.s, p.x, p));
    const added = [];
    for (const p of wanted) {
      if (!clear(p.s, p.x, length)) continue;
      const least = SHEET_METHOD.apart * p.h;
      if (table.near(p.s, p.x, least, (q) => Math.hypot(round(q.s - p.s, width), q.x - p.x) < least)) continue;
      added.push({ s: p.s, x: p.x }); table.put(p.s, p.x, p);
    }
    if (!added.length) break;
    free = [...free, ...added];
  }
  return free;
}

/** Each free point moved towards the middle of the triangles round it, small ones counting as much as large ones. */
function smooth(space, free) {
  const { width, length, fixed, size, clear } = space;
  const points = [...fixed, ...free]; const m = fixed.length;
  const sum = new Float64Array(3 * points.length);
  for (const t of periodicTriangles(space, points)) {
    const c = corners(points, t, width);
    const s = (c[0][0] + c[1][0] + c[2][0]) / 3; const x = (c[0][1] + c[1][1] + c[2][1]) / 3;
    const h = size(s, x);
    const weight = side(c[0], c[1], c[2]) / (h * h * h * h);
    for (const i of t) { if (i < m) continue; sum[3 * i] += weight; sum[3 * i + 1] += weight * round(s - points[i].s, width); sum[3 * i + 2] += weight * (x - points[i].x); }
  }
  return free.map((p, k) => {
    const i = 3 * (k + m);
    if (!(sum[i] > 0)) return p;
    for (const share of [1.3, 0.6, 0.25]) {
      const s = wrap(p.s + (share * sum[i + 1]) / sum[i], width); const x = p.x + (share * sum[i + 2]) / sum[i];
      if (clear(s, x, length)) return { s, x };
    }
    return p;
  });
}

/** Points that crowd each other taken out, gaps filled again. */
function tidy(space, free) {
  const { width, fixed, size, cap } = space;
  const table = buckets(width, cap / 4);
  fixed.forEach((p) => table.put(p.s, p.x, p));
  const kept = free.filter((p) => {
    const least = 0.66 * size(p.s, p.x);
    if (table.near(p.s, p.x, least, (q) => Math.hypot(round(q.s - p.s, width), q.x - p.x) < least)) return false;
    table.put(p.s, p.x, p); return true;
  });
  return fill(space, kept);
}

/** The least angle of a triangle given by its corners, degrees; 0 or less when it is flat or inside out. */
function leastAngle([a, b, c]) {
  const twice = side(a, b, c);
  const l = [Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1]), Math.hypot(b[0] - a[0], b[1] - a[1])].sort((p, q) => p - q);
  return twice > 0 ? (Math.asin(Math.min(1, twice / (l[1] * l[2]))) * 180) / Math.PI : twice;
}

/**
 * The few poor triangles left: each free corner of one is moved to where the worst angle round it is largest; a corner
 * with four or fewer triangles, or one that no move helps, is taken out or its triangle given a new point, in turn.
 * The best mesh seen is the one kept.
 */
function polish(space, start, inside) {
  const { width, length, fixed, size, clear } = space; const m = fixed.length;
  let free = start; let best = { free, worst: -Infinity };
  for (let round_ = 0; round_ < SHEET_METHOD.polishRounds; round_ += 1) {
    const points = [...fixed, ...free];
    const triangles = inside(points, periodicTriangles(space, points));
    const poor = triangles.map((t, k) => [leastAngle(corners(points, t, width)), k]).filter(([v]) => v < SHEET_METHOD.poor).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const worst = poor.length ? poor[0][0] : SHEET_METHOD.poor;
    if (worst > best.worst) best = { free, worst };
    if (!poor.length) break;
    const star = new Map(poor.flatMap(([, k]) => triangles[k]).filter((i) => i >= m).map((i) => [i, []]));
    for (const t of triangles) for (const i of t) star.get(i)?.push(t);
    const moved = new Map(); const gone = new Set(); const added = []; const held = new Set();
    const at = (i) => moved.get(i) ?? points[i];
    const angleAt = (list, i, p) => Math.min(...list.map((t) => leastAngle(corners({ [t[0]]: t[0] === i ? p : at(t[0]), [t[1]]: t[1] === i ? p : at(t[1]), [t[2]]: t[2] === i ? p : at(t[2]) }, t, width))));
    for (const [, k] of poor) {
      const t = triangles[k]; let helped = false;
      for (const i of t) {
        if (i < m || held.has(i) || gone.has(i)) { helped ||= held.has(i) || gone.has(i); continue; }
        const list = star.get(i); const h = size(points[i].s, points[i].x);
        const before = angleAt(list, i, at(i)); let p = at(i); let now = before;
        for (let step = 0.3 * h; step > 0.01 * h; step /= 2) {
          for (let again = true, guard = 0; again && guard < 6; guard += 1) {
            again = false;
            for (let d = 0; d < 8; d += 1) {
              const q = { s: wrap(p.s + step * Math.cos((d * Math.PI) / 4), width), x: p.x + step * Math.sin((d * Math.PI) / 4) };
              if (!clear(q.s, q.x, length)) continue;
              const v = angleAt(list, i, q);
              if (v > now + 1e-9) { p = q; now = v; again = true; }
            }
          }
        }
        if (now > before + 0.5) { moved.set(i, p); helped = true; list.flat().forEach((j) => held.add(j)); }
      }
      if (helped) continue;
      const loose = t.filter((i) => i >= m && !held.has(i));
      const few = loose.sort((a, b) => star.get(a).length - star.get(b).length || a - b)[0];
      const c = circle(corners(points, t, width));
      if (round_ % 2 === 0 && few !== undefined) { gone.add(few); star.get(few).flat().forEach((j) => held.add(j)); }
      else if (clear(c.s, c.x, length)) { added.push({ s: wrap(c.s, width), x: c.x }); t.forEach((j) => held.add(j)); }
    }
    if (!moved.size && !gone.size && !added.length) { if (round_ % 2) break; continue; }
    free = [...free.map((p, k) => moved.get(k + m) ?? p).filter((_, k) => !gone.has(k + m)), ...added];
  }
  return best.free;
}
