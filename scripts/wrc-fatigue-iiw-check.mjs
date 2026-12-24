/**
 * Fatigue screen from the FE hot spots (roadmap 3.2; docs/FATIGUE.md). Criteria F1 to F8 were written in
 * docs/FATIGUE.md before the first run; every expected number here is worked out again in this file, not taken from
 * the module.
 *  F1. The S-N curve: 2·10⁶ cycles at FAT; 10⁷ at the knee; the two pieces meet there (1e-9).
 *  F2. Slopes: half the range, 8 times the cycles above the knee; 2²² times below it.
 *  F3. f(t) = 1 to 25 mm, (25/t)^0.3 above; γM divides the class; a class or γM that cannot be is refused.
 *  F4. A worked example by hand: FAT 90, 30 mm wall, γM 1.15, Δσ 80 MPa, 400,000 cycles.
 *  F5. The screen's words: no cycles, fits, does not fit; blank and bad settings.
 *  F6. A trunnion FE (the tab's example, mesh 0): each place's range is the largest near-perpendicular principal stress over
 *      every sign of the loads, worked out again from the raw points; never less than the sum of the sizes of the stresses
 *      straight across the toe; twice the loads, twice the range; the beam stress
 *      is in it (never below the stress the table beside Kellogg shows with the beam taken away, at a point along the pipe).
 *  F7. A branch FE (EPRI TR-110996 model 13 dimensions, mesh 0): the per-unit ranges are the same as one moment of 1
 *      kN·m through the trunnion route; each above zero.
 *  F8. A shoe's stations (a made-up result): each toe's own direction, the total with the beam; sides and ends apart; signs
 *      disregarded for a load case, kept between two.
 *  F9. A hot spot that is not converged, singular or not judged gets its flag and nothing else: no cycles, no allowed
 *      range, no damage, no verdict, in the numbers and on the page, on both tables; it never makes the screen fit, and
 *      never hides a converged hot spot that fails (2026-12-24).
 *  F10. The screen says where the curve was read and what was not checked.
 *  F11. The range (2026-12-24, as are F12 to F15): the principal stress within 60° of the perpendicular to the toe, worked
 *      out again by eigenvalues; never below the stress straight across; signs kept or the worst of them.
 *  F12. Mixed sizes: slope 5 past the knee and a damage sum of 0.5, by hand; the class of each hot spot is its own.
 *  F13. Two load states: only their difference counts, whichever comes first; a blank load is asked for, never taken as 0.
 *  F14. The nozzle and lug rings: a stress linear in the distance is carried to the edge exactly; the toe's direction on
 *      each axis; no reading where the rings end short of one wall.
 *  F15. The WRC 537 tab's data: no FE, no result; the case from zero, or against another solved case; never a guess.
 *  F16 the two states' fields are not written again while they are typed in.
 * FATIGUE_QUICK=1 leaves out the FE solves (F6, F7): the falsifiers run it that way.
 */
import assert from 'node:assert/strict';
import {
  FATIGUE_LIMITS, FATIGUE_STATUS_WORDS, IIW_CURVE, IIW_CURVE_BASIS, IIW_DEFAULT_CLASS, allowableCycles, allowableRange, designFat,
  kneeRange, screenFatigue, thicknessFactor,
} from '../src/app/fatigue/iiw-fatigue.js';
import { axisPointRanges, branchUnitRanges, judgedRanges, ringSpotRanges, shoeStationRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { fatigueBodyHtml, fatigueSectionHtml, loadStateHtml, mountFatigue, readLoadState } from '../src/app/fatigue/fatigue-card.js';
import { signedRange, toeRange, worstSignRange } from '../src/app/fatigue/hot-spot-range.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { combineFe, feTrunnionInput, unitFactors } from '../src/app/trunnion/trunnion-compare.js';
import { DEFAULT_TRUNNION_CASE } from '../src/app/trunnion/trunnion-case.js';
import { solveBranchFe } from '../src/app/branch/branch-fe.js';
import { ringHotSpots } from '../src/app/lafea/ring-hot-spots.js';
import { wrcFatigueData } from '../src/app/wrc/wrc-fatigue.js';

const QUICK = process.env.FATIGUE_QUICK === '1';
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
/** The range again, by eigenvalues and their vectors: |λ| within 60° of the first axis, or the stress straight across it. */
const eigenRange = (a, b, t) => {
  const root = Math.sqrt((a - b) ** 2 + 4 * t * t);
  const within = [(a + b + root) / 2, (a + b - root) / 2].filter((l) => {
    const v = Math.abs(l - b) > Math.abs(l - a) ? [l - b, t] : [t, l - a]; // the eigenvector of [[a, t], [t, b]]
    const size = Math.hypot(...v);
    return size > 0 && Math.abs(v[0]) / size >= 0.5 - 1e-9; // cos 60°
  });
  return Math.max(Math.abs(a), ...within.map(Math.abs));
};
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
  // The tab's example with a 114.3 mm trunnion: beside its own, the weld toe cannot be read (wrc-trunnion-toe-check).
  const c = { ...DEFAULT_TRUNNION_CASE, trunnion: { ...DEFAULT_TRUNNION_CASE.trunnion, outsideDiameter: 114.3 } };
  const input = feTrunnionInput(c);
  const result = solveTrunnionFe(input, { level: 0 });
  const factors = unitFactors(c);
  const ranges = axisPointRanges(result, factors);
  const pts = result.cases.FA.points;
  const loaded = Object.keys(factors).filter((n) => factors[n]);
  assert.ok(loaded.length >= 3, 'F6 the example has three loads and more');
  for (const place of ['WELD', 'PAD_EDGE']) {
    let best = 0;
    let straight = 0;
    pts.forEach((p, i) => {
      if (p.place !== place) return;
      const onAxis = p.location[0] === 'A' || p.location[0] === 'B';
      const of = (n) => { const q = result.cases[n].points[i]; const x = q.longitudinal + q.beamLongitudinal; return onAxis ? [x, q.circumferential, q.shear] : [q.circumferential, x, q.shear]; };
      straight = Math.max(straight, loaded.reduce((s, n) => s + Math.abs(factors[n] * of(n)[0]), 0));
      for (let mask = 0; mask < 2 ** loaded.length; mask += 1) {
        const sum = [0, 0, 0];
        loaded.forEach((n, k) => of(n).forEach((v, j) => { sum[j] += (mask >> k & 1 ? -1 : 1) * factors[n] * v; }));
        best = Math.max(best, eigenRange(...sum));
      }
    });
    const row = ranges.find((r) => r.id === `fatigue-${place}`);
    close(row.range, best, 1e-12, `F6 ${place} range`);
    assert.ok(row.range >= straight * (1 - 1e-12), `F6 ${place}: never below the sum of the sizes straight across`);
    const signed = axisPointRanges(result, factors, { signed: true }).find((r) => r.id === row.id);
    assert.ok(signed.range > 0 && signed.range <= row.range * (1 + 1e-12), `F6 ${place}: with the signs kept, never above it`);
  }
  assert.equal(ranges.find((r) => r.id === 'fatigue-WELD').thickness, result.geometry.Tpad);
  assert.equal(ranges.find((r) => r.id === 'fatigue-PAD_EDGE').thickness, result.geometry.T);
  const twice = axisPointRanges(result, Object.fromEntries(Object.entries(factors).map(([k, v]) => [k, 2 * v])));
  twice.forEach((r, i) => close(r.range, 2 * ranges[i].range, 1e-12, 'F6 twice the loads'));
  const kellogg = combineFe(result, c);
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
  close(r.find((x) => x.id === 'fatigue-shoe-side').range, 2 * 10 + 3 + 3 * 1, 1e-12, 'F8 shoe toe');
  close(r.find((x) => x.id === 'fatigue-padEdge-side').range, 2 * 4 + 2, 1e-12, 'F8 pad edge');
  const kept = shoeStationRanges(result, { W: 2, WL: 1, WC: 3 }, { signed: true });
  close(kept.find((x) => x.id === 'fatigue-shoe-side').range, 2 * 10 - 3 + 3 * 1, 1e-12, 'F8 signs kept');
  for (const c of ['W', 'WL', 'WC']) result.cases[c].stations.push({ ...station('x', { x: 7, h: 0, xh: 0 }), edge: 'end' });
  close(shoeStationRanges(result, { W: 1, WL: 0, WC: 0 }).find((x) => x.id === 'fatigue-shoe-end').range, 7, 1e-12, 'F8 a plate\'s end has a row of its own');
}
ok('F8 shoe stations: each toe\'s direction, sides and ends apart, signs disregarded or kept');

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
      assert.deepEqual(cells.slice(6, 9), ['—', '—', 'No verdict'], 'F9 the page: no cycles, no damage, no verdict');
      assert.ok(cells[9].includes(word), 'F9 the page: the convergence flag');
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
  for (const words of ['add up the damage of every range yourself', 'twice the yield strength', 'effective thickness', 'gets no cycles and no verdict']) {
    assert.equal(FATIGUE_LIMITS.filter((l) => l.includes(words)).length, 1, `F10 limit: ${words}`);
  }
  for (const l of FATIGUE_LIMITS) assert.ok(html.includes(l.replace(/'/gu, '&#39;')), 'F10 every limit is on the page');
}
ok('F10 where the curve was read, and the limits, on the page');

// F11.
{
  for (const [a, b, t, range, angle] of [[10, 0, 0, 10, 0], [0, 10, 0, 0, 0], [0, 0, 7, 7, 45], [3, 90, 0, 3, 0], [60, 20, 20, 40 + Math.hypot(20, 20), 22.5], [-60, -20, 20, 40 + Math.hypot(20, 20), 22.5]]) {
    const r = toeRange({ across: a, along: b, shear: t });
    close(r.range + 1, range + 1, 1e-12, `F11 ${a}, ${b}, ${t}`);
    assert.ok(Math.abs(r.angle - angle) < 1e-9, `F11 the angle at ${a}, ${b}, ${t}: ${r.angle}`);
  }
  let seed = 7;
  const next = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 200; };
  for (let i = 0; i < 2000; i += 1) {
    const [a, b, t] = [next(), next(), next()];
    const r = toeRange({ across: a, along: b, shear: t });
    close(r.range, eigenRange(a, b, t), 1e-9, `F11 ${a}, ${b}, ${t}`);
    assert.ok(r.range >= Math.abs(a) && r.angle <= 60 + 1e-9);
    const terms = [{ across: a, along: b, shear: t }, { across: next(), along: next(), shear: next() }];
    const [kept, worst] = [signedRange(terms).range, worstSignRange(terms).range];
    assert.ok(worst >= kept * (1 - 1e-12) && worst >= (Math.abs(a) + Math.abs(terms[1].across)) * (1 - 1e-12), 'F11 the worst signs');
  }
  // Along the toe only (past 60° from the perpendicular) counts for nothing; just within it counts whole.
  const turned = (deg) => { const c = Math.cos((deg * Math.PI) / 180); const s = Math.sin((deg * Math.PI) / 180); return toeRange({ across: 100 * c * c, along: 100 * s * s, shear: 100 * s * c }).range; };
  close(turned(59.9), 100, 1e-9, 'F11 at 59.9°'); close(turned(60.1), 100 * Math.cos((60.1 * Math.PI) / 180) ** 2, 1e-9, 'F11 at 60.1°');
}
ok('F11 the range: the principal stress within 60° of the perpendicular, never below the stress straight across');

// F12. By hand, FAT 90, 10 mm: the knee range is 90 × 0.2^(1/3) = 52.632 MPa. At half of it, 1e7 × 2^5 = 3.2e8 cycles on
// slope 5, half of them allowed. At 80 MPa, 2e6 × (90/80)^3 = 2,847,656, half allowed.
{
  const mixed = { classId: 'FAT90', gammaM: 1, amplitude: 'VARIABLE' };
  const at = (range, cycles, extra = {}) => screenFatigue([{ id: 'x', label: 'x', range, thickness: 10, verdict: 'PASS' }], { ...mixed, cycles, ...extra });
  close(at(kneeRange(90) / 2, '').rows[0].allowable, 1.6e8, 1e-9, 'F12 slope 5');
  close(at(80, '').rows[0].allowable, 2847656.25 / 2, 1e-9, 'F12 half the cycles');
  const r = at(80, 1.5e6);
  close(r.rows[0].damage, 1.5e6 / 2847656.25, 1e-9, 'F12 damage is n / N');
  assert.equal(r.status, 'FAILS', 'F12 a sum of 0.527 is over 0.5');
  assert.equal(at(80, 1.5e6, { amplitude: 'CONSTANT' }).status, 'OK');
  assert.equal(at(80, 1.4e6).status, 'OK');
  close(at(r.rows[0].allowedRange, 1.5e6).rows[0].damage, 0.5, 1e-9, 'F12 the range allowed uses the whole sum');
  assert.equal(at(80, 10, { amplitude: 'OTHER' }).ok, false);
  const two = screenFatigue([{ id: 'a', label: 'a', range: 80, thickness: 10, verdict: 'PASS' }, { id: 'b', label: 'b', range: 80, thickness: 10, verdict: 'PASS' }], { cycles: '', classId: 'FAT90', gammaM: 1, 'class:b': 'FAT100' });
  assert.deepEqual(two.rows.map((x) => x.cls.id), ['FAT90', 'FAT100']);
  close(two.rows[1].allowable / two.rows[0].allowable, (100 / 90) ** 3, 1e-12, 'F12 its own class');
  assert.equal(screenFatigue([{ id: 'b', label: 'b', range: 1, thickness: 1 }], { 'class:b': 'FAT112' }).ok, false, 'F12 an unknown class is refused');
  const html = fatigueBodyHtml('t', { ...mixed, cycles: 1.5e6, 'class:x': 'FAT100' }, { groups: [{ rows: [{ id: 'x', label: 'x', range: 80, thickness: 50, verdict: 'PASS' }] }] });
  assert.match(html, /data-fatigue="class:x"[^>]*>.*?value="FAT100" selected/u); assert.match(html, /up to 0\.5/u); assert.match(html, /<td>0\.812<\/td>/u, 'F12 f(50) on its own');
}
ok('F12 mixed sizes: slope 5 and a sum of 0.5; a class for each hot spot; f(t) shown');

// F13.
{
  const point = (location, x, h, xh) => ({ place: 'WELD', location, totalLongitudinal: x, circumferential: h, shear: xh });
  const result = { geometry: { T: 8, Tpad: 8 }, cases: { ML: { points: [point('Au', 30, 5, 2), point('Du', 1, 3, 0)] }, MC: { points: [point('Au', 4, 1, -6), point('Du', 2, 70, 1)] }, MT: { points: [point('Au', 0, 0, 9), point('Du', 0, 0, 9)] } } };
  const change = { ML: 2, MC: -1.5, MT: 1 };
  const at = (f) => axisPointRanges(result, f, { signed: true })[0];
  const byHand = Math.max(eigenRange(2 * 30 - 1.5 * 4, 2 * 5 - 1.5 * 1, 2 * 2 + 1.5 * 6 + 9), eigenRange(2 * 3 - 1.5 * 70, 2 * 1 - 1.5 * 2, -1.5 + 9));
  close(at(change).range, byHand, 1e-12, 'F13 the difference of the two states');
  close(at({ ML: -2, MC: 1.5, MT: -1 }).range, byHand, 1e-12, 'F13 whichever comes first');
  assert.equal(at({ ML: 0, MC: 0, MT: 0 }).range, 0, 'F13 the same state twice: no range');
  const fields = [['ML', 'In-plane', 'kN·m'], ['MC', 'Out-of-plane', 'kN·m']];
  assert.deepEqual(readLoadState('B', fields, { 'B.ML': '0', 'B.MC': '-2.5' }), { loads: { ML: 0, MC: -2.5 } });
  assert.deepEqual(readLoadState('B', fields, { 'B.ML': '', 'A.MC': '3' }), { missing: ['In-plane', 'Out-of-plane'] });
}
ok('F13 two load states: their difference, signs kept; a blank load is asked for');

// F14.
{
  const T = 10;
  const rings = (label, surface) => [1, 3, 6, 11, 18].map((d) => ({ d, long: 100 - 4 * d, circ: (label === 'C' ? 50 : 20) + d, shear: surface === 'TOP' ? 5 : -5 }));
  const spots = ringHotSpots(rings, T);
  assert.deepEqual(spots.map((s) => s.location), ['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl']);
  const [au, cl] = [spots[0], spots[5]];
  // The rule's own rounding (1.67 and 0.67 for 5/3 and 2/3): 1.67 × 84 − 0.67 × 60 = 100.08 for a line that meets the edge at 100.
  close(au.across, 100.08, 1e-12, 'F14 along the shell at A, carried to the edge'); close(au.along, 19.98, 1e-12, 'F14 round it is along that toe');
  close(cl.across, 49.98, 1e-12, 'F14 round the shell at C'); close(cl.along, 100.08, 1e-12, 'F14 along it at C'); close(cl.shear, -5, 1e-12, 'F14 shear');
  assert.ok(spots.every((s) => s.readable && !s.coarse));
  assert.ok(ringHotSpots((l, s) => rings(l, s).map((r) => ({ ...r, d: r.d + 4 })), T).every((s) => s.coarse && s.readable), 'F14 the first ring past 0.4 of a wall');
  assert.ok(ringHotSpots((l, s) => rings(l, s).slice(0, 3), T).every((s) => !s.readable && s.across === null), 'F14 the rings end short of one wall');
  const rows = ringSpotRanges(spots, T);
  assert.deepEqual(rows.map((r) => r.id), ['fatigue-AB', 'fatigue-CD']);
  close(rows[0].range, eigenRange(100.08, 19.98, 5), 1e-12, 'F14 the rows');
}
ok('F14 the nozzle and lug rings: read 0.4 and 1.0 walls out, carried to the edge');

// F15.
{
  const spots = (k) => ['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl'].map((location, i) => ({ location, readable: true, coarse: false, across: k * (10 + i), along: k * i, shear: 0 }));
  const solved = (k) => ({ geometry: { thickness: 12 }, mesh: { dofs: 9000 }, hotSpots: spots(k), hotSpotMeshes: [6000, 9000, 19000].map((unknowns) => ({ mesh: { unknowns }, hotSpots: spots(k) })) });
  const runs = { run: { name: 'Hot', result: solved(3) }, cases: [{ id: '0', name: 'Hot', result: solved(3) }, { id: '1', name: 'Cold', result: solved(-1) }, { id: '2', name: 'Wind', result: null }] };
  assert.match(wrcFatigueData({ run: null, cases: [] }).problem, /run the shell FE/u);
  const zero = wrcFatigueData(runs);
  assert.deepEqual(zero.groups[0].rows.map((r) => [r.id, r.range, r.verdict, r.thickness]), [['fatigue-AB', 39, 'PASS', 12], ['fatigue-CD', 51, 'PASS', 12]]);
  const states = (b) => wrcFatigueData(runs, { mode: 'STATES', 'B.case': b });
  assert.deepEqual(states('1').groups[0].rows.map((r) => r.range), [4 * 13, 4 * 17], 'F15 3 less −1');
  assert.equal(states('1').groups[0].title, 'Between Hot and Cold');
  assert.deepEqual(states('zero').groups[0].rows.map((r) => r.range), [39, 51]);
  assert.match(states('').problem, /Input required/u); assert.match(states('2').problem, /"Wind" has no shell FE result/u);
  const { hotSpotMeshes: _, ...early } = solved(3);
  assert.equal(wrcFatigueData({ run: { name: 'Hot', result: early }, cases: [] }).groups[0].rows[0].verdict, 'NOT_JUDGED', 'F15 one mesh is not judged');
  assert.match(wrcFatigueData({ run: { name: 'Hot', result: { ...early, hotSpots: spots(1).map((s) => ({ ...s, readable: false })) } }, cases: [] }).problem, /cannot be read/u);
}
ok('F15 the WRC 537 tab: a case from zero, or against another solved case, or the reason why not');

// F16. A small stand-in for the page: the slots record what is written in them.
{
  const slots = {}; const heard = {};
  const host = {
    querySelector: (sel) => { const key = /data-slot="([^"]+)"/u.exec(sel)[1]; slots[key] ??= { written: [], set innerHTML(v) { this.written.push(v); } }; return slots[key]; },
    addEventListener: (type, f) => { heard[type] = f; }, removeEventListener() {}, replaceChildren() {}, contains: () => false,
  };
  const fields = [['ML', 'In-plane', 'kN·m'], ['MC', 'Out-of-plane', 'kN·m']]; const seen = [];
  let names = 'one';
  const card = mountFatigue(host, { name: 'x', intro: '', storage: null, statesHtml: (s) => `${names}${loadStateHtml('A', 'State A', fields, s)}`, rowsOf: (s) => { seen.push({ ...s }); return null; } });
  const type = (name, value) => { for (const e of ['input', 'change']) heard[e]({ target: { closest: () => ({ dataset: { fatigue: name }, value }) } }); };
  type('mode', 'STATES'); type('A.ML', '1'); type('A.MC', '2');
  const states = slots['fatigue-states'].written;
  assert.equal(states.filter(Boolean).length, 1, 'F16 typing a load must not write the fields again: the one being typed in would be lost');
  assert.equal(seen.at(-1)['A.MC'], '2'); assert.equal(seen.at(-1)['A.ML'], '1');
  type('mode', 'ZERO'); assert.equal(states.at(-1), '', 'F16 no fields from zero');
  type('mode', 'STATES'); assert.match(states.at(-1), /data-fatigue="A\.ML" value="1"/u, 'F16 back again with what was typed');
  names = 'two'; card.refresh(); assert.match(states.at(-1), /^two/u, 'F16 the tab\'s own list changed');
}
ok('F16 the two states\' fields stay in place while they are typed in');

console.log(`wrc-fatigue-iiw-check: ${checks} pass`);
