/**
 * The shell core's two rules for a node's rotation about its own normal (src/core/local-shell/transformation.js,
 * docs/SHELL-NORMAL-ROTATION.md). DISPLACEMENT is the default since 2026-12-22; NODAL_FIT, the rule before, stays by name.
 *  1. Left out and named DISPLACEMENT, the elements are identical; an unknown rule is refused.
 *  2. DISPLACEMENT on a curved patch: rigid turns give no nodal force; a plain element's stiffness is NODAL_FIT's
 *     where all normals are parallel (nothing is lost there, so the rules must agree).
 *  3. The closed ring: with an even number of lines round it NODAL_FIT has a seventh motion without stiffness (a
 *     mechanism); DISPLACEMENT has the six rigid motions and no more. Both have six with an odd number.
 *  4. Against shell theory (not another FE), the same mesh and elements: the pinched cylinder (MacNeal and Harder 1985,
 *     1.8248e-5) and a patch load against the double series. Criteria are the ones docs/BARE-PIPE.md set on 2026-12-19:
 *     5 % and 10 %. DISPLACEMENT meets them; NODAL_FIT missed them (-8.67 % and -15.60 %, recorded
 *     2026-12-19, not run again here). Frozen at +-1 percentage point.
 */
import assert from 'node:assert/strict';
import { BASE_LIMITATIONS, CANONICAL_UNITS, FORMULATION, MODEL_SCHEMA, RESULT_REQUEST, createCanonicalLocalShellModel } from '../src/core/local-shell/index.js';
import { buildShellElementEvidence } from '../src/core/local-shell/element.js';
import { NORMAL_ROTATION } from '../src/core/local-shell/transformation.js';
import { qualificationProfile } from '../src/app/lafea/nozzle-shell.js';
import { solveBarePipeFe } from '../src/app/barepipe/barepipe-fe.js';
import { cylinderSeries } from '../src/app/barepipe/barepipe-series.js';

const NEW = { normalRotation: NORMAL_ROTATION.DISPLACEMENT };
const OLD = { normalRotation: NORMAL_ROTATION.NODAL_FIT };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const pct = (v) => `${(v * 100).toFixed(2)} %`;

/** A closed cylinder ring (curved) or a flat strip of triangles. */
function strip({ around, curved, along = 4, R = 100, t = 2, length = 40 }) {
  const nodes = [];
  const id = (i, j) => `N${String(curved ? i % around : i).padStart(3, '0')}_${j}`;
  const columns = curved ? around : around + 1;
  for (let i = 0; i < columns; i += 1) {
    const th = (2 * Math.PI * i) / around;
    const director = curved ? [0, Math.sin(th), Math.cos(th)] : [0, 0, 1];
    for (let j = 0; j < along; j += 1) {
      const x = (length * j) / (along - 1);
      nodes.push({ nodeId: id(i, j), position: curved ? [x, R * director[1], R * director[2]] : [x, 10 * i, 0], director, rotationBasis1: [1, 0, 0], rotationBasis2: cross(director, [1, 0, 0]), sourceReference: 'check' });
    }
  }
  const at = new Map(nodes.map((n) => [n.nodeId, n]));
  const elements = [];
  for (let i = 0; i < around; i += 1) {
    for (let j = 0; j < along - 1; j += 1) {
      const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
      const pair = (i + j) % 2 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [[q[0], q[1], q[3]], [q[1], q[2], q[3]]];
      pair.forEach((ids, h) => {
        const [a, b, c] = ids.map((k) => at.get(k));
        const up = dot(cross(sub(b.position, a.position), sub(c.position, a.position)), a.director) > 0;
        elements.push({ elementId: `E${i}_${j}_${h}`, nodeIds: up ? ids : [ids[0], ids[2], ids[1]], materialId: 'steel', thickness: t, sourceReference: 'check' });
      });
    }
  }
  return createCanonicalLocalShellModel({
    schema: MODEL_SCHEMA, modelIdentity: 'NORMAL_ROTATION_CHECK', modelVersion: '1', sourceAncestry: ['check/1'], units: { ...CANONICAL_UNITS }, formulation: FORMULATION,
    nodes, elements, materials: [{ materialId: 'steel', elasticModulus: 200000, poissonRatio: 0.3, sourceReference: 'check' }], constraints: [],
    loadCases: [{ loadCaseId: 'none', sourceReference: 'check', pressureLoads: [], nodalLoads: [] }],
    resultRequests: { ...RESULT_REQUEST, stressSurfaces: [...RESULT_REQUEST.stressSurfaces] }, qualificationProfile: qualificationProfile(), limitations: [...BASE_LIMITATIONS],
  });
}

/** Motions without stiffness: pivots of the scaled stiffness left at round-off (pivoted elimination). */
function freeMotions(model, options) {
  const n = 5 * model.nodes.length;
  const at = new Map(model.nodes.map((node, i) => [node.nodeId, 5 * i]));
  const K = Array.from({ length: n }, () => new Float64Array(n));
  for (const e of buildShellElementEvidence(model, options)) {
    const ids = e.nodeIds.flatMap((k) => [0, 1, 2, 3, 4].map((d) => at.get(k) + d));
    ids.forEach((r, a) => ids.forEach((c, b) => { K[r][c] += e.globalStiffness[a][b]; }));
  }
  const s = K.map((row, i) => 1 / Math.sqrt(row[i]));
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) K[i][j] *= s[i] * s[j];
  // LDL' with full pivoting on the diagonal: what is left at round-off is the null space.
  const left = new Set(K.keys());
  while (left.size) {
    let p = -1;
    for (const i of left) if (p < 0 || K[i][i] > K[p][p]) p = i;
    if (K[p][p] < 1e-10) break;
    left.delete(p);
    for (const i of left) { const f = K[i][p] / K[p][p]; if (f) for (const j of left) K[i][j] -= f * K[p][j]; }
  }
  return left.size;
}

// 1. The default is the default.
const ring = strip({ around: 25, curved: true });
assert.deepEqual(buildShellElementEvidence(ring, NEW), buildShellElementEvidence(ring));
assert.notDeepEqual(buildShellElementEvidence(ring, OLD), buildShellElementEvidence(ring));
assert.throws(() => buildShellElementEvidence(ring, { normalRotation: 'OTHER' }), /Unknown normal rotation rule/u);
{
  const [e] = buildShellElementEvidence(ring);
  assert.ok(e.formulaIds.some((id) => /DISPLACEMENT_NORMAL_ROTATION/u.test(id)) && !buildShellElementEvidence(ring, OLD)[0].formulaIds.some((id) => /DISPLACEMENT_NORMAL_ROTATION/u.test(id)), 'the default\'s elements carry their own formula id');
}
ok('1 left out = DISPLACEMENT, element by element; an unknown rule is refused');

// 2. Rigid turns; agreement where the normals are parallel.
{
  const at = new Map(ring.nodes.map((n) => [n.nodeId, n]));
  let worst = 0;
  for (const e of buildShellElementEvidence(ring, NEW)) {
    const top = Math.max(...e.globalStiffness.flat().map(Math.abs));
    for (const w of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      const u = e.nodeIds.flatMap((k) => { const n = at.get(k); return [...cross(w, n.position), dot(w, n.rotationBasis1), dot(w, n.rotationBasis2)]; });
      worst = Math.max(worst, ...e.globalStiffness.map((row) => Math.abs(dot(row, u)) / (top * 100)));
    }
  }
  assert.ok(worst < 1e-12, `a rigid turn makes force: ${worst}`);
  const flat = strip({ around: 3, curved: false });
  const a = buildShellElementEvidence(flat, OLD); const b = buildShellElementEvidence(flat, NEW);
  const gap = Math.max(...a.map((e, i) => Math.max(...e.globalStiffness.flatMap((row, r) => row.map((v, c) => Math.abs(v - b[i].globalStiffness[r][c])))) / Math.max(...e.globalStiffness.flat().map(Math.abs))));
  assert.ok(gap < 1e-12, `flat: the two rules differ by ${gap}`);
  ok(`2 DISPLACEMENT: rigid turns make no force (${worst.toExponential(0)}); on a flat plate it equals NODAL_FIT (${gap.toExponential(0)})`);
}

// 3. The ring's motions without stiffness.
{
  const count = (around, options) => freeMotions(strip({ around, curved: true }), options);
  assert.equal(count(24, OLD), 7, 'NODAL_FIT\'s even ring has a mechanism');
  assert.equal(count(25, OLD), 6);
  assert.equal(count(24), 6);
  assert.equal(count(25), 6);
  ok('3 closed ring, motions without stiffness: NODAL_FIT 7 (24 lines), 6 (25 lines); the default 6 and 6');
}

// 4. Against shell theory.
{
  const frozen = (v, seen, what) => assert.ok(Math.abs(v - seen) <= 0.01, `${what}: ${pct(v)}, frozen at ${pct(seen)}`);
  const pinched = { Rm: 300, T: 3, Lp: 600, loads: [0, Math.PI].map((theta0) => ({ x0: 300, theta0, c1: 0, c2: 0, F: 1 })), pad: null };
  const now = solveBarePipeFe(pinched, { level: 1, elasticModulus: 3e6 }).centre.inwardDeflection / 1.8248e-5 - 1;
  assert.ok(Math.abs(now) <= 0.05);
  frozen(now, -0.0079, 'pinched, DISPLACEMENT');
  ok(`4 pinched cylinder (criterion 5 %): DISPLACEMENT ${pct(now)}, pass (NODAL_FIT -8.67 %, a miss)`);
  const load = { x0: 300, theta0: 0, c1: 10, c2: 10, F: 1000 };
  const s = cylinderSeries({ R: 100, t: 2, Lp: 600, E: 200000, nu: 0.3, loads: [load], points: [{ x: 300, theta: 0 }], m: 1500, n: 1500 })[0];
  const c = solveBarePipeFe({ Rm: 100, T: 2, Lp: 600, loads: [load], pad: null }, { level: 1 }).centre;
  const bending = ['h', 'x'].map((k) => (c.in[k] - c.out[k]) / (s.in[k] - s.out[k]) - 1);
  assert.ok(bending.every((v) => Math.abs(v) <= 0.10));
  frozen(bending[0], -0.0003, 'patch round, DISPLACEMENT'); frozen(bending[1], -0.0024, 'patch along, DISPLACEMENT');
  ok(`4 patch load (criterion 10 %), bending round and along: DISPLACEMENT ${bending.map(pct).join(', ')}, pass (NODAL_FIT -9.58 %, -15.60 %, a miss)`);
}
console.log(`shell normal rotation: ${checks} checks PASS`);
