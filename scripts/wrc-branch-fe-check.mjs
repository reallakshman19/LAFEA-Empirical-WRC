/**
 * Branch connection, the shell FE (src/app/branch/branch-fe.js on trunnion/trunnion-fe.js with the hole open).
 * Criteria set before the first comparison (2026-12-19 17:11 Muscat, in the task notes):
 *  F1. k of the branch vs EPRI TR-110996's own FE (Table 4-2), same supports: in-plane and out-of-plane within 15 %,
 *      torsion within 25 %.
 *  F2. The stress index C vs its Table 2-5: in-plane and out-of-plane within 25 %, torsion within 30 %.
 *  F3. Equilibrium and strain energy = work.
 * Two model changes were made after the first comparison, each for a reason found without EPRI's numbers (recorded in
 * docs/BRANCH.md): the branch tube in steps of 0.1·do (longer CST triangles made the tube up to 25 % stiffer than a
 * beam: test 2 below), and with one run end clamped the other is a rigid ring (as a run end that carries TR-110996's
 * run-end loads must be; without it k from its two support cases disagreed by up to 40 %, EPRI's by under 10 %).
 * Result on all 26 models with r/R up to 0.9, both supports (scripts/wrc-branch-epri-benchmark.mjs, about 13 min):
 * k in-plane 25 of 52 within 15 %, out-of-plane 30 of 52, torsion 36 of 52; C in-plane 22 of 26, out-of-plane 25 of
 * 26, torsion 26 of 26. The FE is stiffer than EPRI's (k about 17 % low on average), most for small branches (d/D below
 * 0.3: 23 to 45 % low). Reported as misses, not refitted. Here six models (support case 'one', LC1 to 3) are re-run,
 * their pass or miss frozen and every value frozen to ±2 %.
 */
import assert from 'node:assert/strict';
import { buildTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { BRANCH_FE_LIMITS, branchFeInput, solveBranchFe } from '../src/app/branch/branch-fe.js';
import { EPRI_TR110996_MODELS } from '../src/app/branch/branch-benchmarks.js';
import { branchFeProblems, branchFeSpec } from '../src/app/branch/branch-fe-spec.js';
import { DEFAULT_BRANCH_CASE } from '../src/app/branch/branch-case.js';

const IN = 25.4;
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const spec = (Do, T, dO, t, runEnds, extra = {}) => ({ runOutsideDiameter: Do * IN, runWall: T * IN, branchOutsideDiameter: dO * IN, branchWall: t * IN, branchLength: 14.5 * IN, runLength: 39 * IN, runEnds, ...extra });

// 1. The model: the hole is open, joints on both mid-surfaces, the free run end a rigid ring; F3.
{
  const fe = buildTrunnionFe(branchFeInput(spec(10, 0.29, 5.22, 0.275, 'one')), { level: 0 });
  assert.ok(!fe.elements.some((e) => e.elementId.startsWith('PQ:') || e.elementId.startsWith('PC:')), 'nothing inside the weld line');
  assert.ok(!fe.nodes.some((n) => n.nodeId === 'CENTRE'));
  const g = fe.geometry;
  assert.equal(fe.groups.length, g.m + 2, 'joints, the cap, and the free end ring');
  assert.ok(fe.groups.at(-1).every((i) => Math.abs(fe.nodes[i].position[0] - g.L) < 1e-9), 'the ring is the end at x = L');
  assert.ok(fe.fixed.every((id) => Math.abs(fe.nodes.find((n) => n.nodeId === id).position[0]) < 1e-9), 'only the end at x = 0 is clamped');
  const r = solveBranchFe(spec(10, 0.29, 5.22, 0.275, 'one'), { level: 0, poissonRatio: 0.28 });
  for (const [name, c] of Object.entries(r.cases)) {
    const scale = name.startsWith('F') ? 1000 : 1e6;
    assert.ok(Math.hypot(...c.equilibrium.force) <= 1e-6 * 1000, `${name}: force ${c.equilibrium.force}`);
    assert.ok(Math.hypot(...c.equilibrium.moment) <= 1e-3 * scale, `${name}: moment ${c.equilibrium.moment}`);
    assert.ok(Math.abs(c.energy / c.work - 1) <= 1e-6, `${name}: energy ${c.energy} vs work ${c.work}`);
    assert.ok(c.junction.pipe.stressIntensity > 0 && c.junction.tube.stressIntensity > 0, `${name}: junction peaks read`);
  }
  assert.equal(BRANCH_FE_LIMITS.length, 7);
  ok('1. open hole, joints and cap, rigid free end ring; equilibrium and energy for all six unit cases (F3)');
}

// 2. The branch tube bends as a beam: its FE rotation per length against M/(E·Ib) (the reason for the 0.1·do step).
{
  const E = 200000;
  const Ib = (Math.PI / 64) * ((5.22 * IN) ** 4 - ((5.22 - 0.55) * IN) ** 4);
  const rot = (arm) => solveBranchFe({ ...spec(10, 0.29, 5.22, 0.275, 'one'), branchLength: arm * IN }, { level: 0, poissonRatio: 0.28, elasticModulus: E }).branch.fea;
  const a = rot(3);
  const b = rot(14.5);
  const beam = (1e6 * 11.5 * IN) / (E * Ib);
  for (const key of ['inPlane', 'outOfPlane']) {
    const ratio = (Math.abs(b[key]) - Math.abs(a[key])) / beam;
    assert.ok(Math.abs(ratio - 1) <= 0.01, `${key}: tube flexibility ${ratio} of the beam's`);
  }
  ok('2. 11.5 in more branch adds the beam rotation within 1 % (in-plane and out-of-plane)');
}

// 3. EPRI TR-110996, six models, support 'one' (its load cases 1–3), mesh level 1.
const FROZEN = {
  // id: [k ib, ob, tb, C ib, ob, tb] as run on 2026-12-19; then F1/F2 pass (1) or miss (0) per value.
  2: [[11.772, 40.412, 0.412, 9.62, 17.676, 1.416], '0 1 0 1 1 1'],
  8: [[4.864, 17.971, 0.575, 7.822, 19.147, 1.449], '0 0 1 1 1 1'],
  11: [[9.001, 52.477, 1.109, 11.825, 37.501, 2.949], '1 1 1 1 1 1'],
  13: [[4.495, 15.726, 0.986, 5.53, 13.344, 1.923], '1 1 1 1 1 1'],
  17: [[6.978, 31.446, 3.325, 13.183, 38.199, 6.171], '1 1 1 1 1 1'],
  22: [[7.737, 20.932, 9.67, 14.898, 32.631, 10.668], '1 1 1 0 1 1'],
};
{
  const tol = [0.15, 0.15, 0.25, 0.25, 0.25, 0.3];
  for (const [id, [frozen, pattern]] of Object.entries(FROZEN)) {
    const [, Do, T, dO, t, k1, , C] = EPRI_TR110996_MODELS.find((m) => m[0] === Number(id));
    const r = solveBranchFe(spec(Do, T, dO, t, 'one'), { level: 1, poissonRatio: 0.28 }).branch;
    const got = [r.k.inPlane, r.k.outOfPlane, r.k.torsion, r.C.inPlane, r.C.outOfPlane, r.C.torsion];
    const ref = [...k1, ...C];
    got.forEach((v, i) => assert.ok(Math.abs(v / frozen[i] - 1) <= 0.02, `model ${id} value ${i}: ${v} vs frozen ${frozen[i]}`));
    const passes = got.map((v, i) => (Math.abs(v / ref[i] - 1) <= tol[i] ? 1 : 0)).join(' ');
    assert.equal(passes, pattern, `model ${id}: pass pattern ${passes} vs recorded ${pattern}`);
    console.log(`  model ${id}: k ${got.slice(0, 3).map((v, i) => `${((v / ref[i] - 1) * 100).toFixed(1)} %`).join(', ')}; C ${got.slice(3).map((v, i) => `${((v / ref[i + 3] - 1) * 100).toFixed(1)} %`).join(', ')}`);
  }
  ok('3. EPRI TR-110996 models 2, 8, 11, 13, 17, 22: values frozen ±2 %, the pre-set pass or miss of each as recorded');
}

// 4. The tab's spec: the workbook example needs 90 degrees; at 90 it runs.
{
  assert.ok(branchFeProblems(DEFAULT_BRANCH_CASE).some((t) => t.includes('90 degrees')));
  const square = { ...DEFAULT_BRANCH_CASE, design: { ...DEFAULT_BRANCH_CASE.design, angle: 90 } };
  assert.deepEqual(branchFeProblems(square), []);
  const s = branchFeSpec(square);
  assert.ok(Math.abs(s.runLength - 4 * 168.3) < 1e-9 && Math.abs(s.branchLength - 1.5 * 168.3) < 1e-9 && s.pad.width > 0);
  const r = solveBranchFe(s, { level: 0 }).branch;
  for (const v of [...Object.values(r.k), ...Object.values(r.C)]) assert.ok(Number.isFinite(v));
  assert.ok(branchFeProblems({ ...square, branch: { ...square.branch, outsideDiameter: 168.3, wall: 3.4 } }).some((t) => t.includes('equal-size')));
  ok('4. the tab: 45 degrees refused, 90 degrees with the pad runs; an equal tee refused');
}
console.log(`wrc-branch-fe-check: ${checks} checks passed`);
