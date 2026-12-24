/**
 * The in-browser shell mesher (roadmap 3.5a, docs/VESSEL-MESH.md): a cylinder's wall laid flat, with any number of holes.
 * The limits were written down before the mesher (docs/WHOLE-VESSEL-FE-SCOPE.md and the 3.5 hand-over): least angle 20°,
 * mean ratio 0.3 everywhere and 0.6 on 99 %. What a mesh is, is worked out here again from its nodes and triangles, not
 * taken from the mesher's own report.
 *  V1. The two exact tests: near a tie they give BigInt's answer; on a tie, 0.
 *  V2. The triangulation: no point inside any triangle's circle (every point tried), the hull's own area; a square grid,
 *      where every cell is a tie, too.
 *  V3. 20 random layouts of 1 to 5 holes (round, saddle, rectangular; the same every run): shape limits, every edge in
 *      two triangles but for the holes and ends, every given point and line kept, the area, no two nodes in one place,
 *      and no triangle much larger than the size asked for there.
 *  V4. No seam: a hole across the side, and any turn of the cylinder.
 *  V5. The same input gives the same mesh.
 *  V6. What cannot be meshed is refused, in words.
 *  V7. The shell core's patch test on a flat piece of a mesh with a hole: constant strain and constant curvature exactly.
 */
import assert from 'node:assert/strict';
import { delaunay } from '../src/app/vessel-mesh/delaunay.js';
import { inCircle, orient } from '../src/app/vessel-mesh/exact.js';
import { meshSheet as mesher, sheetProblems } from '../src/app/vessel-mesh/sheet-mesher.js';
import { calculateLocalShell, createCanonicalLocalShellModel } from '../src/core/local-shell/index.js';
import { baseSource, flatNode } from './lafea.4-fixtures.mjs';

const QUICK = process.env.VESSEL_MESH_QUICK === '1';
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const random = (seed) => { let v = seed; return () => { v = (v * 48271) % 2147483647; return v / 2147483647; }; };
const near = (d, w) => d - w * Math.round(d / w);

/** A layout that should mesh: a refusal is a failure of the check. */
const meshSheet = (input) => { try { return mesher(input); } catch (error) { return assert.fail(`refused: ${error.message}`); } };

// Outlines.
const turn = (n, f) => Array.from({ length: n }, (_, k) => f((2 * Math.PI * k) / n));
const roundHole = (id, s, x, r, n = 48) => ({ id, points: turn(n, (p) => [s + r * Math.cos(p), x + r * Math.sin(p)]) });
const saddleHole = (id, s, x, r, n, Rm) => ({ id, points: turn(n, (p) => [s + Rm * Math.asin((r * Math.cos(p)) / Rm), x + r * Math.sin(p)]) });
const rectHole = (id, s, x, a, b, n) => {
  const m = n / 4; const line = (p, q) => Array.from({ length: m }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / m, p[1] + ((q[1] - p[1]) * k) / m]);
  const c = [[s + a, x - b], [s + a, x + b], [s - a, x + b], [s - a, x - b]];
  return { id, points: c.flatMap((p, k) => line(p, c[(k + 1) % 4])) };
};

/** Everything asked of a mesh, from its nodes and triangles alone. */
function inspect({ width, length, holes, cap }, mesh, name) {
  const { nodes, triangles } = mesh;
  const edges = new Map(); let area = 0; let leastAngle = 180; let leastRatio = 1; let good = 0;
  for (const t of triangles) {
    const a = nodes[t[0]]; const p = t.map((i) => [near(nodes[i].s - a.s, width), nodes[i].x]);
    const twice = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
    assert.ok(twice > 0, `${name}: a triangle is flat or inside out`);
    area += twice / 2; let squares = 0;
    for (let k = 0; k < 3; k += 1) {
      const [o, u, v] = [p[k], p[(k + 1) % 3], p[(k + 2) % 3]];
      const [d, e] = [[u[0] - o[0], u[1] - o[1]], [v[0] - o[0], v[1] - o[1]]];
      leastAngle = Math.min(leastAngle, (Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]) * 180) / Math.PI);
      squares += d[0] ** 2 + d[1] ** 2;
      const [i, j] = [t[k], t[(k + 1) % 3]]; const key = `${Math.min(i, j)}-${Math.max(i, j)}`;
      edges.set(key, [...(edges.get(key) ?? []), i < j ? 1 : -1]);
    }
    const ratio = (2 * Math.sqrt(3) * twice) / squares; leastRatio = Math.min(leastRatio, ratio); if (ratio >= 0.6) good += 1;
    const c = [(p[0][0] + p[1][0] + p[2][0]) / 3 + a.s, (p[0][1] + p[1][1] + p[2][1]) / 3];
    const side = Math.sqrt((2 * twice) / Math.sqrt(3)); // the side of an equal triangle of its area
    // Beside a hole the given step rules, not the size: a rectangle's long sides may have longer steps than its short ones.
    const given = Math.max(0, ...[0, 1, 2].filter((k) => nodes[t[k]].hole !== null && nodes[t[k]].hole === nodes[t[(k + 1) % 3]].hole).map((k) => Math.hypot(p[(k + 1) % 3][0] - p[k][0], p[(k + 1) % 3][1] - p[k][1])));
    const asked = Math.max(mesh.size(...c), given);
    assert.ok(side < 1.5 * asked, `${name}: a triangle of side ${side.toFixed(1)} where ${asked.toFixed(1)} was asked for`);
    assert.ok(side < 1.5 * cap, `${name}: a triangle past the largest size`);
  }
  assert.ok(leastAngle >= 20, `${name}: least angle ${leastAngle.toFixed(2)}`);
  assert.ok(leastRatio >= 0.3, `${name}: least mean ratio ${leastRatio.toFixed(3)}`);
  assert.ok(good >= 0.99 * triangles.length, `${name}: ${good} of ${triangles.length} with a mean ratio of 0.6`);
  const kept = new Set();
  const line = (list, what) => list.forEach((i, k) => {
    const j = list[(k + 1) % list.length]; const key = `${Math.min(i, j)}-${Math.max(i, j)}`;
    assert.equal(edges.get(key)?.length, 1, `${name}: ${what} lost its line ${k}`); kept.add(key);
  });
  const nodeOf = new Map(nodes.map((n, i) => [n.id, i])); assert.equal(nodeOf.size, nodes.length, `${name}: ids repeat`);
  let holeArea = 0;
  for (const h of holes) {
    h.points.forEach(([s, x], k) => { const n = nodes[nodeOf.get(`${h.id}:${k}`)]; assert.ok(Math.abs(near(n.s - s, width)) < 1e-9 && n.x === x, `${name}: ${h.id} point ${k} moved`); });
    line(h.points.map((_, k) => nodeOf.get(`${h.id}:${k}`)), h.id);
    h.points.forEach(([s, x], k) => { const [s2, x2] = h.points[(k + 1) % h.points.length]; holeArea += (s * x2 - s2 * x) / 2; });
  }
  for (const [end, x] of [['A', 0], ['B', length]]) {
    const list = nodes.flatMap((n, i) => (n.end === end ? [i] : [])); assert.ok(list.length >= 12 && list.every((i) => nodes[i].x === x)); line(list, `end ${end}`);
  }
  for (const [key, sides] of edges) {
    if (kept.has(key)) continue;
    assert.ok(sides.length === 2 && sides[0] + sides[1] === 0, `${name}: edge ${key} is on ${sides.length} triangle(s)`);
  }
  assert.equal(nodes.length - edges.size + triangles.length, -holes.length, `${name}: not one sheet`);
  assert.ok(Math.abs(area / (width * length - holeArea) - 1) < 1e-9, `${name}: area`);
  const places = new Set(nodes.map((n) => `${(((n.s % width) + width) % width).toFixed(6)}:${n.x.toFixed(6)}`));
  assert.equal(places.size, nodes.length, `${name}: two nodes in one place`);
  assert.ok(nodes.every((n) => n.s >= -width / 2 && n.s < width / 2), `${name}: a node past the side`);
  return { leastAngle, leastRatio, triangles: triangles.length };
}

// V1.
{
  const next = random(11); const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
  const big = (v) => (v > 0n ? 1 : v < 0n ? -1 : 0);
  for (let k = 0; k < 4000; k += 1) {
    const at = () => Math.floor((next() - 0.5) * 2 ** 41); const jog = () => Math.floor(3 * next()) - 1;
    const [ax, ay, dx, dy] = [at(), at(), Math.floor(next() * 2 ** 18), Math.floor(next() * 2 ** 18)];
    const m = Math.floor(next() * 2 ** 20);
    const b = [ax + dx * m, ay + dy * m]; const c = [ax + 2 * dx * m + jog(), ay + 2 * dy * m + jog()];
    const [A, B, C] = [[ax, ay], b, c].map((p) => p.map(BigInt));
    assert.equal(sign(orient(ax, ay, ...b, ...c)), big((A[0] - C[0]) * (B[1] - C[1]) - (A[1] - C[1]) * (B[0] - C[0])), 'V1 a side near a tie');
    // A rectangle's four corners are on one circle; the last is moved by one step or none.
    const w = 1 + Math.floor(next() * 2 ** 40); const h = 1 + Math.floor(next() * 2 ** 40); const e = jog();
    assert.equal(sign(inCircle(ax, ay, ax + w, ay, ax + w, ay + h, ax, ay + h + e)), 0 - e, 'V1 a circle near a tie');
  }
  // Neighbours in Fibonacci's row: the three points are one unit of area from a line 2^40 long, far below rounding.
  for (let k = 0, f = [1, 1, 2]; k < 55; k += 1, f = [f[1], f[2], f[1] + f[2]]) {
    const [a, b, c] = [[7, -3], [7 + f[0], f[1] - 3], [7 + f[1], f[2] - 3]];
    assert.equal(sign(orient(...a, ...b, ...c)), k % 2 ? -1 : 1, `V1 a sliver, step ${k}`);
  }
}
ok('V1 the two exact tests are right on a tie and one step from it');

// V2.
{
  const next = random(5);
  const cloud = Array.from({ length: 400 }, () => [Math.floor(next() * 2 ** 40), Math.floor(next() * 2 ** 40)]);
  const grid = Array.from({ length: 400 }, (_, k) => [(k % 20) * 1000, Math.floor(k / 20) * 1000]);
  for (const [name, points, hull] of [['cloud', cloud, null], ['grid', grid, 19000 ** 2]]) {
    const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
    const { triangles, neighbours } = delaunay(xs, ys, points.map((_, i) => i));
    let area = 0;
    for (let t = 0; t < triangles.length; t += 3) {
      const [a, b, c] = triangles.subarray(t, t + 3); const at = [xs[a], ys[a], xs[b], ys[b], xs[c], ys[c]];
      assert.ok(orient(...at) > 0); area += ((at[2] - at[0]) * (at[5] - at[1]) - (at[3] - at[1]) * (at[4] - at[0])) / 2;
      for (let i = 0; i < points.length; i += 1) assert.ok(i === a || i === b || i === c || inCircle(...at, xs[i], ys[i]) <= 0, `V2 ${name}: a point inside a circle`);
      for (let k = 0; k < 3; k += 1) { const o = neighbours[t + k]; if (o >= 0) assert.ok([0, 1, 2].some((j) => neighbours[3 * o + j] === t / 3), `V2 ${name}: neighbours`); }
    }
    if (hull) assert.equal(area, hull, `V2 ${name}: area`);
  }
}
ok('V2 the triangulation has empty circles, on a cloud and on a grid of ties');

// V3.
{
  const next = random(20261224); const rows = []; const count = QUICK ? 6 : 20;
  const levels = [{ cap: 0.6, growth: 1.35, n: 48 }, { cap: 0.4, growth: 1.3, n: 64 }, { cap: 0.28, growth: 1.25, n: 96 }]; // the trunnion model's
  const started = Date.now();
  for (let k = 0; k < count; k += 1) {
    const Rm = 100 + 900 * next(); const T = Rm * (0.015 + 0.045 * next()); const level = levels[k % (QUICK ? 2 : 3)];
    const input = { width: 2 * Math.PI * Rm, length: Rm * (3 + 2 * next()), holes: [], cap: level.cap * Math.sqrt(Rm * T), growth: level.growth };
    const want = 1 + (k % 5);
    for (let tries = 0; input.holes.length < want && tries < 400; tries += 1) {
      const id = `H${input.holes.length + 1}`; const r = Rm * (0.08 + 0.3 * next()); const [s, x] = [(next() - 0.5) * input.width, next() * input.length];
      const kind = (k + input.holes.length) % 3;
      const hole = kind === 0 ? roundHole(id, s, x, r, level.n) : kind === 1 ? saddleHole(id, s, x, r, level.n, Rm) : rectHole(id, s, x, r, r * (0.4 + 0.6 * next()), level.n);
      if (!sheetProblems({ ...input, holes: [...input.holes, hole] }).length) input.holes.push(hole);
    }
    assert.equal(input.holes.length, want, 'the layout has its holes');
    rows.push(inspect(input, meshSheet(input), `V3 layout ${k + 1}`));
  }
  const total = rows.reduce((sum, r) => sum + r.triangles, 0);
  console.log(`  ${rows.length} layouts, ${total} triangles in ${((Date.now() - started) / 1000).toFixed(1)} s (meshing and this check); least angle ${Math.min(...rows.map((r) => r.leastAngle)).toFixed(1)} degrees, least mean ratio ${Math.min(...rows.map((r) => r.leastRatio)).toFixed(2)}`);
}
ok('V3 random layouts of 1 to 5 holes meet the limits');

// V4 and V5.
const TWO = { width: 1200, length: 900, holes: [roundHole('H1', 100, 450, 90), rectHole('H2', -330, 300, 70, 40, 48)], cap: 40, growth: 1.3 };
{
  for (const by of [500, 600, 233.7]) {
    const input = { ...TWO, holes: TWO.holes.map((h) => ({ ...h, points: h.points.map(([s, x]) => [s + by, x]) })) };
    const mesh = meshSheet(input); inspect(input, mesh, `V4 turned by ${by}`);
  }
  // A hole over the side: its triangles join nodes on the two sides.
  const over = { ...TWO, holes: [roundHole('H1', 600, 450, 90)] }; const mesh = meshSheet(over); inspect(over, mesh, 'V4 over the side');
  assert.ok(mesh.triangles.some((t) => t.some((i) => mesh.nodes[i].s > 500) && t.some((i) => mesh.nodes[i].s < -500)), 'V4 triangles cross the side');
  const whole = meshSheet({ ...TWO, holes: TWO.holes.map((h) => ({ ...h, points: h.points.map(([s, x]) => [s + 3 * 1200, x]) })) });
  assert.equal(whole.triangles.length, meshSheet(TWO).triangles.length, 'V4 three whole turns');
}
ok('V4 no seam: a hole over the side, and any turn');
{
  const say = (m) => JSON.stringify([m.nodes, m.triangles]);
  assert.equal(say(meshSheet(TWO)), say(meshSheet(TWO)));
}
ok('V5 the same input, the same mesh');

// V6.
{
  const said = (holes, more = {}) => sheetProblems({ ...TWO, holes, ...more }).join(' ');
  const a = roundHole('H1', 0, 450, 90);
  assert.equal(said([a]), '');
  assert.match(said([a, roundHole('H2', 100, 450, 90)]), /H1 and H2 overlap/u);
  assert.match(said([a, roundHole('H2', 0, 450, 30)]), /H1 and H2 overlap/u, 'one inside the other');
  assert.match(said([a, roundHole('H2', 1200 - 100, 450, 90)]), /H1 and H2 overlap/u, 'across the side');
  assert.match(said([a, roundHole('H2', 190, 450, 90)]), /10\.0 mm apart: at least two elements/u);
  assert.match(said([roundHole('H1', 0, 95, 90)]), /reaches an end/u);
  assert.match(said([roundHole('H1', 0, 850, 90)]), /reaches an end/u);
  assert.match(said([rectHole('H1', 0, 450, 560, 50, 96)]), /too far round/u);
  assert.match(said([{ id: 'H1', points: a.points.slice(0, 6) }]), /at least 8 points/u);
  assert.match(said([{ id: 'H1', points: a.points.map((p, k) => (k === 3 ? [NaN, 1] : p)) }]), /not a number/u);
  assert.match(said([{ id: 'H1', points: turn(48, (p) => [90 * Math.sin(2 * p), 450 + 90 * Math.sin(p)]) }]), /crosses itself|anticlockwise/u);
  assert.match(said([a], { cap: 0 }), /largest element size/u);
  assert.throws(() => mesher({ ...TWO, holes: [a, roundHole('H2', 100, 450, 90)] }), /overlap/u);
  assert.match(said([{ id: 'H1', points: [...a.points].reverse() }]), /anticlockwise/u);
  // A mesh that cannot meet its limits is refused, not handed over.
  assert.throws(() => mesher({ ...TWO, limits: { leastAngle: 45, leastRatio: 0.3, goodRatio: 0.6, goodShare: 0.99, area: 1e-9 } }), /not good enough to solve: .*least angle/u);
}
ok('V6 what cannot be meshed is refused in words');

// V7.
{
  const input = { ...TWO, holes: [roundHole('H1', 0, 450, 90, 32)], cap: 60 }; const mesh = meshSheet(input);
  const inPiece = mesh.triangles.filter((t) => t.every((i) => Math.abs(mesh.nodes[i].s) < 330));
  const uses = new Map();
  for (const t of inPiece) for (let k = 0; k < 3; k += 1) { const key = [t[k], t[(k + 1) % 3]].sort((a, b) => a - b).join('-'); uses.set(key, (uses.get(key) ?? 0) + 1); }
  const rim = new Set([...uses].filter(([, n]) => n === 1).flatMap(([key]) => key.split('-').map(Number)));
  const used = [...new Set(inPiece.flat())].sort((a, b) => a - b); const inner = used.filter((i) => !rim.has(i));
  assert.ok(inner.length > 100, 'V7 has free nodes');
  const [kx, ky, kxy, ex, ey, g] = [2e-6, -3e-6, 1.5e-6, 1e-4, -4e-5, 6e-5];
  const field = ({ s: x, x: y0 }) => { const y = y0 - 450; return [ex * x + 0.5 * g * y, ey * y + 0.5 * g * x, -0.5 * kx * x * x - 0.5 * ky * y * y - 0.5 * kxy * x * y, -ky * y - 0.5 * kxy * x, kx * x + 0.5 * kxy * y]; };
  const DOF = ['UX', 'UY', 'UZ', 'R1', 'R2'];
  const result = calculateLocalShell(createCanonicalLocalShellModel(baseSource({
    nodes: used.map((i) => flatNode(mesh.nodes[i].id, mesh.nodes[i].s, mesh.nodes[i].x - 450)),
    elements: inPiece.map((t, k) => ({ elementId: `E${k}`, nodeIds: t.map((i) => mesh.nodes[i].id), materialId: 'MAT', thickness: 5, sourceReference: 'mesh' })),
    constraints: [...rim].flatMap((i) => field(mesh.nodes[i]).map((value, d) => ({ constraintId: `${i}-${DOF[d]}`, nodeId: mesh.nodes[i].id, dof: DOF[d], value, sourceReference: 'field' }))),
  })), { preconditioner: 'IC0' });
  const moved = new Map(result.loadCaseResults[0].nodalDisplacements.map((n) => [n.nodeId, n]));
  const scale = [0, 1, 2, 3, 4].map((d) => Math.max(...used.map((i) => Math.abs(field(mesh.nodes[i])[d]))));
  let worst = 0;
  for (const i of inner) { const n = moved.get(mesh.nodes[i].id); field(mesh.nodes[i]).forEach((v, d) => { worst = Math.max(worst, Math.abs([n.ux, n.uy, n.uz, n.r1, n.r2][d] - v) / scale[d]); }); }
  assert.ok(worst < 1e-6, `V7 the patch test is off by ${worst}`);
  console.log(`  ${inPiece.length} triangles, ${inner.length} free nodes, largest error ${worst.toExponential(1)}`);
}
ok('V7 the shell core\'s patch test on a piece of the mesh');

console.log(`wrc-vessel-mesh-check: ${checks} pass`);
