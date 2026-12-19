/**
 * Branch connection: the full EPRI TR-110996 comparison (not in check:all: about 13 minutes). Every model with r/R up
 * to 0.9 (26 of 36; the equal tees are outside the FE), both supports, mesh level (argument, default 1); prints the
 * per cent difference of k (support 'one' and 'both') and C from EPRI's own FE. Criteria and result: see
 * wrc-branch-fe-check.mjs and docs/BRANCH.md. Run: node scripts/wrc-branch-epri-benchmark.mjs [level]
 */
import { solveBranchFe, BRANCH_FE_MAX_RATIO } from '../src/app/branch/branch-fe.js';
import { EPRI_TR110996_MODELS } from '../src/app/branch/branch-benchmarks.js';
const IN = 25.4; const level = Number(process.argv[2] ?? 1); const out = [];
for (const [id, Do, T, dO, t, k1, k7, C] of EPRI_TR110996_MODELS) {
  const r = (dO - t) / 2, R = (Do - T) / 2;
  if (r / R > BRANCH_FE_MAX_RATIO) { out.push({ id, skipped: 'r/R ' + (r/R).toFixed(3) }); continue; }
  const row = { id };
  for (const [ends, ref] of [['one', k1], ['both', k7]]) {
    const t0 = Date.now();
    const res = solveBranchFe({ runOutsideDiameter: Do*IN, runWall: T*IN, branchOutsideDiameter: dO*IN, branchWall: t*IN, branchLength: 14.5*IN, runLength: 39*IN, runEnds: ends }, { level, poissonRatio: 0.28 });
    row[ends] = { s: (Date.now()-t0)/1000, k: res.branch.k, C: res.branch.C, kRef: ref };
  }
  row.CRef = C;
  out.push(row);
  const f = (a,b)=> ((a/b-1)*100).toFixed(1).padStart(6);
  const o=row.one, b=row.both;
  console.log(id, 'k1', f(o.k.inPlane,k1[0]), f(o.k.outOfPlane,k1[1]), f(o.k.torsion,k1[2]), '| k7', f(b.k.inPlane,k7[0]), f(b.k.outOfPlane,k7[1]), f(b.k.torsion,k7[2]), '| C', f(o.C.inPlane,C[0]), f(o.C.outOfPlane,C[1]), f(o.C.torsion,C[2]), (o.s+b.s).toFixed(0)+'s');
}
