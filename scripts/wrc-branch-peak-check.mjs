/**
 * Branch connection FE: where the stress index C is read, and the flag on the weld-line peak (roadmap 1.3; docs/BRANCH.md
 * section 4). EPRI TR-110996 section 2.6 and Figure 2-5 (pages 2-9, 2-10) read C half the other wall from the
 * intersection of the mid-surfaces and leave the intersection out as unreliable.
 *  1. The reading: t/2 along the run, T/2 up the branch, exactly; its values frozen for a thin and a thick run (T/t 0.5
 *     and 1.05); that is the C the
 *     page shows. With a pad C is read at the weld line, and says so.
 *  2. The flag, on made-up numbers: a weld-line peak that grows on each mesh is SINGULAR and one that does not is still
 *     never PASS; only a settled reading beside the weld line may be quoted.
 *  3. Against TR-110996 Table 2-5, limits set on 2026-12-19 before any comparison (25, 25 and 30 %), models 3, 6, 11 and
 *     36 with the shell core's default rule (DISPLACEMENT, docs/SHELL-NORMAL-ROTATION.md): all pass beside the weld line,
 *     and models 3 and 6 miss at it. With the rule before (NODAL_FIT) model 6 misses beside it: the two go together.
 *  4. The flag on a real run: model 15 on three meshes.
 * BRANCH_PEAK_QUICK=1 (the falsifiers) runs parts 1 and 2 only.
 */
import assert from 'node:assert/strict';
import { solveBranchFe } from '../src/app/branch/branch-fe.js';
import { judgeBranchPeak } from '../src/app/branch/branch-peak.js';
import { branchConvergence } from '../src/app/convergence/branch-series.js';
import { EPRI_TR110996_MODELS } from '../src/app/branch/branch-benchmarks.js';

const QUICK = process.env.BRANCH_PEAK_QUICK === '1';
const IN = 25.4;
const KEYS = ['inPlane', 'outOfPlane', 'torsion'];
const LIMITS = [0.25, 0.25, 0.3];
// C beside the weld line as run on 2026-12-22 (in-plane, out-of-plane, torsion), held to 2 %. Level 0, each side:
const FROZEN_9 = { run: [19.15, 71.096, 5.254], branch: [7.381, 19.658, 2.688] };
const FROZEN_13 = { run: [4.629, 11.968, 1.933], branch: [4.912, 12.488, 1.556] };
// Level 1, the larger side; then the pass (1) or miss (0) of C at the weld line itself.
const FROZEN_EPRI = [
  [3, [1.419, 1.744, 1.193], '0 0 1'],
  [6, [7.205, 16.429, 1.061], '0 0 1'],
  [11, [10.575, 36.064, 2.739], '1 1 1'],
  [36, [10.463, 28.755, 7.486], '1 1 1'],
];
const BEFORE = 'NODAL_FIT'; // the shell core's rule until 2026-12-22
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const model = (id) => EPRI_TR110996_MODELS.find((m) => m[0] === id);
const solve = (id, level, normalRotation = undefined, extra = {}) => {
  const [, Do, T, dO, t] = model(id);
  return solveBranchFe({ runOutsideDiameter: Do * IN, runWall: T * IN, branchOutsideDiameter: dO * IN, branchWall: t * IN, branchLength: 14.5 * IN, runLength: 39 * IN, runEnds: 'one', ...extra }, { level, poissonRatio: 0.28, normalRotation });
};
const frozen = (name, got, want) => want.forEach((v, i) => assert.ok(Math.abs(got[i] / v - 1) <= 0.02, `${name} ${KEYS[i]}: ${got[i]} vs frozen ${v}`));

// 1. The reading.
{
  for (const [id, want] of [[9, FROZEN_9], [13, FROZEN_13]]) {
    const [, , T, , t] = model(id);
    const r = solve(id, 0);
    for (const c of Object.values(r.cases)) {
      assert.ok(Math.abs(c.junction.beside.pipe.distance - (t * IN) / 2) < 1e-9, 'along the run: half the branch\'s wall');
      assert.ok(Math.abs(c.junction.beside.tube.distance - (T * IN) / 2) < 1e-9, 'up the branch: half the run\'s wall');
    }
    const { C, i, where, readAt, CWeldLine } = r.branch;
    assert.equal(readAt, 'EPRI');
    frozen(`model ${id} run side`, KEYS.map((k) => where[k].run), want.run);
    frozen(`model ${id} branch side`, KEYS.map((k) => where[k].branch), want.branch);
    for (const k of KEYS) {
      assert.equal(C[k], Math.max(where[k].run, where[k].branch), 'the larger side');
      assert.equal(i[k], Math.max(1, C[k] / 2), 'i follows C');
      assert.ok(CWeldLine[k] !== C[k], 'the weld line\'s own reading is kept apart');
    }
  }
  const padded = solve(13, 0, undefined, { pad: { width: 40, thickness: 7 } }).branch;
  assert.equal(padded.readAt, 'WELD_LINE', 'TR-110996 gives no point for a pad');
  assert.deepEqual(padded.C, padded.CWeldLine);
  assert.ok(padded.C.inPlane > 0);
  ok('1. read t/2 along the run and T/2 up the branch, the larger side; at the weld line with a pad');
}

// 2. The flag on made-up numbers.
{
  const run = (C, beside) => C.map((v, i) => ({ mesh: { unknowns: [1e4, 2e4, 4e4][i] }, branch: { CWeldLine: { inPlane: v }, C: { inPlane: beside ? beside[i] : v }, readAt: beside ? 'EPRI' : 'WELD_LINE' } }));
  const settled = [5, 5.1, 5.15];
  const grows = judgeBranchPeak(run([6, 6.3, 6.5], settled), 'inPlane');
  assert.equal(grows.weldLine.verdict, 'SINGULAR', 'a peak that grows on every mesh is flagged');
  assert.equal(grows.beside.verdict, 'PASS');
  assert.equal(grows.quotable, 'beside', 'only the reading beside the weld line');
  const steady = judgeBranchPeak(run([6, 6, 6], settled), 'inPlane');
  assert.equal(steady.weldLine.verdict, 'NOT_CONVERGED', 'a sharp corner never passes');
  const moving = judgeBranchPeak(run([6, 6.3, 6.5], [5, 6, 7.5]), 'inPlane');
  assert.equal(moving.beside.verdict, 'NOT_CONVERGED', 'a growing smooth reading is not called singular');
  assert.equal(moving.quotable, null);
  const padded = judgeBranchPeak(run([6, 6.3, 6.5], null), 'inPlane');
  assert.equal(padded.beside, null);
  assert.equal(padded.quotable, null, 'with a pad nothing here may be quoted');
  const two = judgeBranchPeak(run([6, 6.3], settled), 'inPlane');
  assert.equal(two.beside.verdict, 'NOT_JUDGED');
  assert.equal(two.quotable, null, 'two meshes judge nothing');
  ok('2. a growing weld-line peak is SINGULAR, a steady one still not a pass; only a settled reading beside it is quotable');

  // The page's own verdict beside C (convergence/branch-series.js) says the same.
  const all = (v) => Object.fromEntries(KEYS.map((k) => [k, v]));
  const page = (C, readAt) => {
    const items = branchConvergence(C.map((v, i) => ({ mesh: { unknowns: [1e4, 2e4, 4e4][i] }, branch: { k: all(1 + v / 1e6), C: all(v), readAt } }))).items;
    return ['k', 'C'].map((q) => new Set(items.filter((item) => item.id.startsWith(`${q}-`)).map((item) => item.judged.verdict))).map((set) => [...set].join());
  };
  assert.deepEqual(page(settled, 'EPRI'), ['PASS', 'PASS'], 'at EPRI\'s points a settled C passes');
  assert.deepEqual(page(settled, 'WELD_LINE'), ['PASS', 'SINGULAR'], 'the same numbers at the weld line do not; k is not touched');
  assert.deepEqual(page([6, 6, 6], 'WELD_LINE'), ['PASS', 'NOT_CONVERGED'], 'nor does a steady one');
  ok('2b. the page never passes C at the weld line, which is where it is read with a pad');
}

if (!QUICK) {
  // 3. Against TR-110996's own C.
  const passes = (values, id) => KEYS.map((k, i) => (Math.abs(values[k] / model(id)[7][i] - 1) <= LIMITS[i] ? 1 : 0)).join(' ');
  for (const [id, want, atWeld] of FROZEN_EPRI) {
    const r = solve(id, 1).branch;
    frozen(`model ${id}`, KEYS.map((k) => r.C[k]), want);
    assert.equal(passes(r.C, id), '1 1 1', `model ${id}: beside the weld line`);
    assert.equal(passes(r.CWeldLine, id), atWeld, `model ${id}: at the weld line`);
    console.log(`  model ${id}: beside ${KEYS.map((k, i) => `${((r.C[k] / model(id)[7][i] - 1) * 100).toFixed(1)} %`).join(', ')}; at the weld line ${KEYS.map((k, i) => `${((r.CWeldLine[k] / model(id)[7][i] - 1) * 100).toFixed(1)} %`).join(', ')}`);
  }
  assert.equal(passes(solve(6, 1, BEFORE).branch.C, 6), '0 0 1', 'the rule before, beside the weld line');
  ok('3. EPRI TR-110996 models 3, 6, 11, 36: C within the pre-set limits beside the weld line');

  // 4. The flag on a real run.
  const runs = [0, 1, 2].map((level) => solve(15, level));
  for (const k of KEYS) assert.equal(judgeBranchPeak(runs, k).weldLine.verdict, 'SINGULAR', `model 15 ${k}`);
  assert.equal(judgeBranchPeak(runs, 'outOfPlane').quotable, 'beside');
  ok('4. model 15 on three meshes: the weld-line peak flagged for all three moments, the out-of-plane C beside it settled');
}
console.log(`wrc-branch-peak-check${QUICK ? ' (quick)' : ''}: ${checks} checks passed`);
