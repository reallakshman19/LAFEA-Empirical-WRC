/**
 * Pipe trunnion, the FE beside the hand checks (src/app/trunnion/trunnion-compare.js), on the tab's example with a 114.3 mm
 * trunnion (one level-0 solve; on the example's own 168.3 mm the weld toe beside the trunnion cannot be read since
 * 24 Dec 2026, which scripts/wrc-trunnion-toe-check.mjs holds):
 *  1. like for like: the FE has Kellogg's walls (the pipe less mill tolerance and corrosion, the pad less its mill
 *     tolerance), the trunnion and the arm; the case's loads become multiples of the unit cases;
 *  2. Kellogg beside the FE is the tab's own Kellogg with exactly its pressure terms taken away; the FE values are the
 *     unit cases added as sizes (signs disregarded, as Kellogg), the larger of outside and inside; with signs for the
 *     8 points beside WRC 537; nothing on the tab changes; the change between two meshes is reported.
 */
import assert from 'node:assert/strict';
import { DEFAULT_TRUNNION_CASE, normalizeTrunnionCase, runTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { combineFe, feCompareProblems, feTrunnionInput, trunnionFeComparison, unitFactors } from '../src/app/trunnion/trunnion-compare.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';

const close = (a, b, what, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
const c = normalizeTrunnionCase(DEFAULT_TRUNNION_CASE);
const input = feTrunnionInput(c);
close(input.pipeWall, 35.2 * (1 - 0.125) - 3, 'the FE wall is Kellogg\'s');
assert.deepEqual(input.pad, { width: 88, thickness: 13 });
assert.equal(input.arm, 300);
assert.deepEqual(unitFactors(c), { FA: 10, FL: 8, FC: 10, ML: 0, MC: 0, MT: 0 });
assert.deepEqual(feCompareProblems(c), []);
assert.ok(feCompareProblems({ ...c, trunnion: { ...c.trunnion, arm: 0 } }).length > 0, 'no arm: the FE says what it needs');
console.log('PASS 1. like for like');

const s = normalizeTrunnionCase({ ...DEFAULT_TRUNNION_CASE, trunnion: { ...DEFAULT_TRUNNION_CASE.trunnion, outsideDiameter: 114.3 } });
const before = structuredClone(s);
const tab = runTrunnionCase(s);
const r0 = solveTrunnionFe(feTrunnionInput(s), { level: 0 });
const cmp = trunnionFeComparison(s, tab.kellogg, [r0, r0]);
assert.deepEqual(s, before, 'the case is not changed');
assert.deepEqual(runTrunnionCase(s), tab, 'every hand number is as it was');
assert.equal(cmp.rows.length, 4, 'SL and SC at the weld and the pad\'s edge');
const P = 58.4; const R = 228.7 / 2;
for (const row of cmp.rows) {
  const place = tab.kellogg.places.find((p) => p.id === row.place);
  const along = row.label.includes('(SL)');
  close(row.kellogg, along ? place.SL - (P * R) / (2 * place.T) : place.SC - (P * R) / place.T, `${row.label}: Kellogg less its pressure term`);
  const f = { FA: 10, FL: 8, FC: 10 };
  const key = along ? 'longitudinal' : 'circumferential';
  const best = Math.max(...r0.cases.FA.points.map((p, i) => (p.place !== row.place ? 0 : Object.entries(f).reduce((s, [n, v]) => s + v * Math.abs(r0.cases[n].points[i][key]), 0))));
  close(row.fe, best, `${row.label}: FE as sizes, the largest point`);
  close(row.ratio, row.fe / row.kellogg, 'ratio');
  close(row.change, 0, 'the same mesh twice: no change');
}
const comb = combineFe(r0, s);
const i = r0.cases.FA.points.findIndex((p) => p.place === 'WELD' && p.location === 'Au');
close(comb.rows[i].signed.longitudinal, 10 * r0.cases.FA.points[i].longitudinal + 8 * r0.cases.FL.points[i].longitudinal + 10 * r0.cases.FC.points[i].longitudinal, 'with signs at Au');
assert.ok(cmp.points.length === 8 && cmp.points.every((p) => p.place === 'WELD'), 'the 8 points at the weld');
console.log('PASS 2. Kellogg less pressure beside the FE hot spots; signs kept for the 8 points; nothing on the tab changes');
console.log('wrc-pipe-trunnion-compare-check: 2 checks passed');
