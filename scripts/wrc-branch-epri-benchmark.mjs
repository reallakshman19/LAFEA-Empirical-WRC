/**
 * Branch connection: the full EPRI TR-110996 comparison (not in check:all: about 13 minutes). Every model with r/R up
 * to 0.9 (26 of 36; the equal tees are outside the FE), both supports, mesh level (argument, default 1); prints the
 * per cent difference of k (support 'one' and 'both') and C from EPRI's own FE. Criteria and result: see
 * wrc-branch-fe-check.mjs and docs/BRANCH.md. Run: node scripts/wrc-branch-epri-benchmark.mjs [level]
 *   [--models 1,3,11] (some of them, so parts can run side by side)
 *   [--support one] (its load cases 1 to 3 only: C and half of k, in half the time)
 *   [--normal-rotation NODAL_FIT] (the shell core's rule until 2026-12-22, docs/SHELL-NORMAL-ROTATION.md)
 */
import { solveBranchFe, BRANCH_FE_MAX_RATIO } from '../src/app/branch/branch-fe.js';
import { EPRI_TR110996_MODELS } from '../src/app/branch/branch-benchmarks.js';
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const only = flag('--models')?.split(',').map(Number); const normalRotation = flag('--normal-rotation');
const support = flag('--support');
const IN = 25.4; const level = Number(args[0] ?? 1); const out = [];
for (const [id, Do, T, dO, t, k1, k7, C] of EPRI_TR110996_MODELS) {
  if (only && !only.includes(id)) continue;
  const r = (dO - t) / 2, R = (Do - T) / 2;
  if (r / R > BRANCH_FE_MAX_RATIO) { out.push({ id, skipped: 'r/R ' + (r/R).toFixed(3) }); continue; }
  const row = { id };
  for (const [ends, ref] of [['one', k1], ['both', k7]]) {
    if (support && ends !== support) continue;
    const t0 = Date.now();
    const res = solveBranchFe({ runOutsideDiameter: Do*IN, runWall: T*IN, branchOutsideDiameter: dO*IN, branchWall: t*IN, branchLength: 14.5*IN, runLength: 39*IN, runEnds: ends }, { level, poissonRatio: 0.28, normalRotation });
    row[ends] = { s: (Date.now()-t0)/1000, k: res.branch.k, C: res.branch.C, CWeldLine: res.branch.CWeldLine, kRef: ref };
  }
  row.CRef = C;
  out.push(row);
  const f = (a,b)=> ((a/b-1)*100).toFixed(1).padStart(6);
  const three = (v, reference) => ['inPlane', 'outOfPlane', 'torsion'].map((key, i) => f(v[key], reference[i])).join(' ');
  const parts = [];
  if (row.one) parts.push(`k1 ${three(row.one.k, k1)}`);
  if (row.both) parts.push(`k7 ${three(row.both.k, k7)}`);
  // C where TR-110996 reads its own (section 2.6, Figure 2-5; what the page shows), then at the weld line.
  if (row.one) parts.push(`C ${three(row.one.C, C)}`, `C at the weld line ${three(row.one.CWeldLine, C)}`);
  console.log(id, parts.join(' | '), `${((row.one?.s ?? 0) + (row.both?.s ?? 0)).toFixed(0)}s`);
}
