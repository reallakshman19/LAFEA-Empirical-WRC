/**
 * Fatigue screen from the FE hot spots (roadmap 3.2; docs/FATIGUE.md). Criteria F1 to F8 were written in
 * docs/FATIGUE.md before the first run; every expected number here is worked out again in this file, not taken from
 * the module.
 *  F1. The S-N curve: 2·10⁶ cycles at FAT; 10⁷ at the knee; the two pieces meet there (1e-9).
 *  F2. Slopes: half the range, 8 times the cycles above the knee; 2²² times below it.
 *  F3. f(t) = 1 to 25 mm, (25/t)^0.3 above; γM divides the class; a class or γM that cannot be is refused.
 *  F4. A worked example by hand: FAT 90, 30 mm wall, γM 1.15, Δσ 80 MPa, 400,000 cycles.
 *  F5. The screen's words: no cycles, fits, does not fit; blank and bad settings.
 *  F6. A trunnion FE (the tab's example, mesh 0): each place's range is the sum over the loads of |load|·|stress across
 *      the toe| at its worst point, read again from the raw points; twice the loads, twice the range; the beam stress
 *      is in it (never below the stress the table beside Kellogg shows with the beam taken away, at a point along the pipe).
 *  F7. A branch FE (EPRI TR-110996 model 13 dimensions, mesh 0): the per-unit ranges are the same as one moment of 1
 *      kN·m through the trunnion route; each above zero.
 *  F8. A shoe's stations (a made-up result): the stress across the toe only, the total with the beam, signs disregarded.
 *  F9. A hot spot that is not converged, singular or not judged gets its flag and nothing else: no cycles, no allowed
 *      range, no damage, no verdict, in the numbers and on the page, on both tables; it never makes the screen fit, and
 *      never hides a converged hot spot that fails (2026-12-24).
 *  F10. The screen says where the curve was read and what was not checked.
 * FATIGUE_QUICK=1 leaves out the FE solves (F6, F7): the falsifiers run it that way.
 */
import assert from 'node:assert/strict';
import {
  FATIGUE_LIMITS, FATIGUE_STATUS_WORDS, IIW_CURVE, IIW_CURVE_BASIS, IIW_DEFAULT_CLASS, allowableCycles, allowableRange, designFat,
  kneeRange, screenFatigue, thicknessFactor,
} from '../src/app/fatigue/iiw-fatigue.js';
import { axisPointRanges, branchUnitRanges, judgedRanges, shoeStationRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { fatigueBodyHtml, fatigueSectionHtml } from '../src/app/fatigue/fatigue-card.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { combineFe, feTrunnionInput, unitFactors } from '../src/app/trunnion/trunnion-compare.js';
import { DEFAULT_TRUNNION_CASE } from '../src/app/trunnion/trunnion-case.js';
import { solveBranchFe } from '../src/app/branch/branch-fe.js';

const QUICK = process.env.FATIGUE_QUICK === '1';
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const close = (a, b, rel, what) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${what}: ${a} against ${b}`);

// F1.
assert.equal(IIW_DEFAULT_CLASS, 'FAT90');
for (const fat of [71, 90, 100]) {
  close(allowableCycles(fat, fat), 2e6, 1e-12, `F1 ${fat} at FAT`);
  const knee = fat * (2e6 / 1e7) ** (1 / 3);
  close(kneeRange(fat), knee, 1e-12, 'F1 knee');
  close(allowableCycles(knee, fat), 1e7, 1e-9, 'F1 knee cycles');
  close(allowableCycles(knee * (1 + 1e-9), fat), allowableCycles(knee * (1 - 1e-9), fat), 1e-7, 'F1 the two pieces meet');
  for (const n of [1e3, 7000, 2e6, 1e7, 5e7, 1e9]) close(allowableCycles(allowableRange(n, fat), fat), n, 1e-9, `F1 round trip at ${n}`);
}
ok('F1 the curve: 2 million cycles at FAT, 10 million at the knee, the inverse agrees');

// F2.
close(allowableCycles(60, 90) / allowableCycles(120, 90), 8, 1e-12, 'F2 slope 3');
const below = kneeRange(90) / 2;
close(allowableCycles(below / 2, 90) / allowableCycles(below, 90), 2 ** 22, 1e-9, 'F2 slope 22');
assert.equal(allowableCycles(0, 90), Infinity);
assert.equal(IIW_CURVE.slope, 3); assert.equal(IIW_CURVE.slopeAfterKnee, 22); assert.equal(IIW_CURVE.kneeCycles, 1e7);
ok('F2 slopes 3 and 22');

// F3.
assert.equal(thicknessFactor(10), 1); assert.equal(thicknessFactor(25), 1);
close(thicknessFactor(50), 0.5 ** 0.3, 1e-15, 'F3 f(50)');
close(designFat({ fat: 90, thickness: 50, gammaM: 1.25 }), (90 * 0.5 ** 0.3) / 1.25, 1e-15, 'F3 design class');
assert.throws(() => designFat({ fat: 90, thickness: 10, gammaM: 0.9 }), /γM/u);
assert.throws(() => thicknessFactor(0), /thickness/u);
assert.throws(() => allowableCycles(-1, 90), /range/u);
ok('F3 thickness and γM');

// F4. By hand: f(30) = (25/30)^0.3 = 0.946772; FAT_d = 90 × 0.946772 / 1.15 = 74.0952 MPa;
// N = 2e6 × (74.0952 / 80)^3 = 1,589,000 (to 4 figures); D = 400,000 / 1,589,000 = 0.2517; the range 400,000 cycles
// allow: 74.0952 × (2e6 / 4e5)^(1/3) = 126.70 MPa.
{
  const s = screenFatigue([{ id: 'x', label: 'x', range: 80, thickness: 30, verdict: 'PASS' }], { cycles: 400000, classId: 'FAT90', gammaM: 1.15 });
  const r = s.rows[0];
  close(r.fatD, 74.0952, 1e-5, 'F4 FAT_d');
  close(r.allowable, 1.589e6, 5e-4, 'F4 cycles');
  close(r.damage, 0.2517, 5e-4, 'F4 damage');
  close(r.allowedRange, 126.70, 1e-4, 'F4 range allowed');
  assert.equal(s.status, 'OK');
}
ok('F4 worked example: 1.589 million cycles, damage 0.252');

// F5.
{
  const rows = [{ id: 'a', label: 'a', range: 50, thickness: 10, verdict: 'PASS' }, { id: 'b', label: 'b', range: 100, thickness: 10, verdict: 'PASS' }];
  assert.equal(screenFatigue(rows, { cycles: '' }).status, 'NO_CYCLES');
  assert.equal(screenFatigue(rows, { cycles: '' }).governing.id, 'b');
  assert.equal(screenFatigue(rows, { cycles: 1000 }).status, 'OK');
  assert.equal(screenFatigue([rows[0]], { cycles: 1000 }).status, 'OK');
  assert.equal(screenFatigue(rows, { cycles: 2e6 }).status, 'FAILS');
  assert.equal(screenFatigue(rows, { cycles: 2e6 }).rows.find((r) => r.id === 'b').status, 'FAILS');
  assert.equal(screenFatigue(rows, { cycles: -5 }).ok, false);
  assert.equal(screenFatigue(rows, { cycles: 10, classId: 'FAT12' }).ok, false);
  assert.equal(screenFatigue(rows, { cycles: 10, gammaM: 0.5 }).ok, false);
  const html = fatigueBodyHtml('t', { cycles: 2e6, classId: 'FAT90', gammaM: 1 }, { groups: [{ rows }] });
  assert.match(html, /data-status="FAILS"/u);
  assert.match(fatigueBodyHtml('t', { cycles: '', classId: 'FAT90', gammaM: 1 }, null), /Run the shell FE/u);
}
ok('F5 the screen\'s words and refusals');

// F6.
if (!QUICK) {
  const input = feTrunnionInput(DEFAULT_TRUNNION_CASE);
  const result = solveTrunnionFe(input, { level: 0 });
  const factors = unitFactors(DEFAULT_TRUNNION_CASE);
  const ranges = axisPointRanges(result, factors);
  const pts = result.cases.FA.points;
  for (const place of ['WELD', 'PAD_EDGE']) {
    let best = 0;
    pts.forEach((p, i) => {
      if (p.place !== place) return;
      const acrossOf = (q) => (p.location[0] === 'A' || p.location[0] === 'B' ? q.longitudinal + q.beamLongitudinal : q.circumferential);
      const v = Object.keys(factors).reduce((s, n) => s + Math.abs(factors[n]) * Math.abs(acrossOf(result.cases[n].points[i])), 0);
      best = Math.max(best, v);
    });
    const row = ranges.find((r) => r.id === `fatigue-${place}`);
    close(row.range, best, 1e-12, `F6 ${place} range`);
  }
  assert.equal(ranges.find((r) => r.id === 'fatigue-WELD').thickness, result.geometry.Tpad);
  assert.equal(ranges.find((r) => r.id === 'fatigue-PAD_EDGE').thickness, result.geometry.T);
  const twice = axisPointRanges(result, Object.fromEntries(Object.entries(factors).map(([k, v]) => [k, 2 * v])));
  twice.forEach((r, i) => close(r.range, 2 * ranges[i].range, 1e-12, 'F6 twice the loads'));
  const kellogg = combineFe(result, DEFAULT_TRUNNION_CASE);
  // At a point along the pipe the local stress with the beam taken away is never above the range with it kept in, by
  // more than the beam stress itself; and with the beam in, the weld's range is at least the largest local stress there
  // less the beam (the triangle inequality on each load's term).
  const weld = ranges.find((r) => r.id === 'fatigue-WELD').range;
  assert.ok(weld >= kellogg.places.WELD.around.value - 1e-9, 'F6 the weld\'s range takes in the stress around');
  assert.ok(weld >= kellogg.places.WELD.along.value - kellogg.places.WELD.along.beam - 1e-9, 'F6 along, beam in');
  const judged = judgedRanges([result, result, result], (r) => axisPointRanges(r, factors), 1, [100, 400, 1600]);
  assert.equal(judged[0].verdict, 'PASS', 'F6 three equal meshes: no change, a pass');
  const one = judgedRanges([result], (r) => axisPointRanges(r, factors), 0);
  assert.equal(one[0].verdict, 'NOT_JUDGED');
}
if (!QUICK) ok('F6 trunnion: ranges read again from the raw points, linear, beam kept in, judged');

// F7.
if (!QUICK) {
  const IN = 25.4;
  const spec = { runOutsideDiameter: 10 * IN, runWall: 0.29 * IN, branchOutsideDiameter: 5.22 * IN, branchWall: 0.275 * IN, branchLength: 14.5 * IN, runLength: 39 * IN, runEnds: 'both' };
  const r = solveBranchFe(spec, { level: 0 });
  const unit = branchUnitRanges(r);
  assert.deepEqual(unit.map((u) => u.id), ['unit-ML', 'unit-MC', 'unit-MT']);
  for (const u of unit) {
    const direct = Math.max(...axisPointRanges(r, { [u.id.slice(5)]: 1 }).map((x) => x.range));
    close(u.range, direct, 1e-12, `F7 ${u.id}`);
    assert.ok(u.range > 0, `F7 ${u.id} above zero`);
    close(u.thickness, 0.29 * IN, 1e-12, 'F7 run wall');
  }
  // Out-of-plane bending of a branch this size loads the run's wall hardest (EPRI's C out-of-plane is the largest).
  assert.ok(unit[1].range > unit[0].range && unit[1].range > unit[2].range, 'F7 out-of-plane governs');
  const html = fatigueBodyHtml('branch', { cycles: 1e5, classId: 'FAT90', gammaM: 1 }, { groups: [], perUnit: unit.map((u) => ({ ...u, verdict: 'PASS', judged: null })) });
  assert.match(html, /data-fatigue-unit="unit-MC"/u);
  assert.match(html, /<td>[\d.]+ kN·m<\/td>/u, 'F7 a converged moment gets its allowed range');
}
if (!QUICK) ok('F7 branch: per-unit ranges');

// F8.
{
  const station = (across, total, place = 'shoe') => ({ place, plate: 0, edge: 'side', T: 12, across, out: { total }, in: { total: { x: -total.x / 2, h: -total.h / 2, xh: 0 } } });
  const result = { cases: {
    W: { stations: [station('x', { x: 10, h: 99, xh: 0 }), station('h', { x: 99, h: -4, xh: 0 }, 'padEdge')] },
    WL: { stations: [station('x', { x: -3, h: 99, xh: 0 }), station('h', { x: 99, h: 2, xh: 0 }, 'padEdge')] },
    WC: { stations: [station('x', { x: 1, h: 99, xh: 0 }), station('h', { x: 99, h: 0, xh: 0 }, 'padEdge')] },
  } };
  const r = shoeStationRanges(result, { W: 2, WL: -1, WC: '3' });
  close(r.find((x) => x.id === 'fatigue-shoe').range, 2 * 10 + 3 + 3 * 1, 1e-12, 'F8 shoe toe');
  close(r.find((x) => x.id === 'fatigue-padEdge').range, 2 * 4 + 2, 1e-12, 'F8 pad edge');
}
ok('F8 shoe stations: across the toe, signs disregarded');

// F9.
{
  const good = { id: 'a', label: 'a', range: 50, thickness: 10, verdict: 'PASS' };
  const rowHtml = (html, id) => html.match(new RegExp(`<tr data-fatigue-row="${id}".*?</tr>`, 'su'))[0];
  for (const verdict of ['NOT_CONVERGED', 'SINGULAR', 'NOT_JUDGED', undefined]) {
    const word = { NOT_CONVERGED: 'Not converged', SINGULAR: 'Singular' }[verdict] ?? 'Not judged';
    const judged = verdict ? { verdict, word, reason: 'x', change: null } : undefined;
    // 100 MPa on 10 mm at FAT 90: 1.458 million cycles, so 1,000 would fit and 2 million would not.
    const bad = { id: 'b', label: 'b', range: 100, thickness: 10, verdict, judged };
    for (const cycles of ['', 1000, 2e6]) {
      const s = screenFatigue([good, bad], { cycles });
      const r = s.rows.find((x) => x.id === 'b');
      assert.deepEqual([r.status, r.allowable, r.allowedRange, r.damage], ['NO_VERDICT', null, null, null], `F9 ${verdict} at ${cycles}`);
      assert.equal(r.range, 100, 'F9 the range itself is still shown');
      assert.equal(s.governing.id, 'a', 'F9 the governing hot spot is a converged one');
      assert.equal(s.status, cycles === '' ? 'NO_CYCLES' : 'NO_VERDICT', `F9 ${verdict}: the screen at ${cycles}`);
      const alone = screenFatigue([bad], { cycles });
      assert.equal(alone.status, 'NO_VERDICT'); assert.equal(alone.governing, null);
      const html = fatigueBodyHtml('t', { cycles, classId: 'FAT90', gammaM: 1 }, { groups: [{ rows: [good, bad] }] });
      const cells = [...rowHtml(html, 'b').matchAll(/<td[^>]*>(.*?)<\/td>/gsu)].map((m) => m[1]);
      assert.deepEqual(cells.slice(4, 7), ['—', '—', 'No verdict'], 'F9 the page: no cycles, no damage, no verdict');
      assert.ok(cells[7].includes(word), 'F9 the page: the convergence flag');
      assert.doesNotMatch(rowHtml(html, 'b'), /Fits|Does not fit|1,458,000/u);
      assert.match(html, /Governing of the converged ones: a,/u);
      const lone = fatigueBodyHtml('t', { cycles, classId: 'FAT90', gammaM: 1 }, { groups: [{ rows: [bad] }] });
      assert.match(lone, /data-status="NO_VERDICT"/u); assert.doesNotMatch(lone, /Governing|shoe__verdict--ok/u);
      const unit = fatigueBodyHtml('t', { cycles, classId: 'FAT90', gammaM: 1 }, { groups: [], perUnit: [{ id: 'u', name: 'u', unit: 'kN·m', range: 10, thickness: 10, verdict, judged }] });
      assert.match(unit, /<td>No verdict<\/td>/u); assert.doesNotMatch(unit, /<td>[\d.]+ kN·m<\/td>/u);
    }
    // A converged hot spot that fails is not hidden by one that has no verdict.
    assert.equal(screenFatigue([{ ...good, range: 100 }, bad], { cycles: 2e6 }).status, 'FAILS');
  }
  assert.match(FATIGUE_STATUS_WORDS.NO_VERDICT, /No fatigue verdict/u);
  assert.equal(screenFatigue([good], { cycles: 1000 }).status, 'OK');
}
ok('F9 a hot spot that has not converged gets its flag and no fatigue verdict');

// F10.
{
  const html = fatigueSectionHtml('t', { intro: 'x' });
  assert.ok(html.includes('IIW-1823-07') && html.includes('2016 edition was not opened'), 'F10 the edition read');
  assert.match(IIW_CURVE_BASIS, /past 10⁷ cycles/u);
  for (const words of ['Cycles of mixed size are not covered', 'twice the yield strength', 'effective thickness', 'gets no cycles and no verdict']) {
    assert.equal(FATIGUE_LIMITS.filter((l) => l.includes(words)).length, 1, `F10 limit: ${words}`);
  }
  for (const l of FATIGUE_LIMITS) assert.ok(html.includes(l.replace(/'/gu, '&#39;')), 'F10 every limit is on the page');
}
ok('F10 where the curve was read, and the limits, on the page');

console.log(`wrc-fatigue-iiw-check: ${checks} pass`);
