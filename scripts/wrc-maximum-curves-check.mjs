/**
 * The dashed "maximum" curves of WRC 537 §3.5.2 on a sphere or head (maximumCurves: 'MAXIMUM'; src/app/wrc/
 * wrc-maximum-curves.js, raiseEmp1Wrc537SphOrdinates in the engine).
 *
 *  1. The curves: every maximum curve is positive and has no pole over the U range it is read for. Two printed fits do
 *     have a pole at the foot of the 0.05 they seem to start from (SP-1 My(max) at U 0.0519, SM-7 Mx(max) at 0.0502); the
 *     bulletin draws both, and two more, from U 0.055 only, and they are read from there.
 *  2. A published example: the guide of scripts/wrc-sphere-directions-check.mjs raises Nx·T/P from 0.0664 to 0.0948 with
 *     the Nx(max) curves of SP-3, 4, 6 and 7, and leaves out the Mx(max) of SP-4 (drawn to U 0.2; the example's U is 0.569).
 *  3. Brute force: at each of the eight points the stress intensity, and PL on its own, is the largest of every choice of
 *     using or not using each raised value (up to 2^8, each a run of the engine with those curve values), with the
 *     pressure, at three pressures, on nozzles between charts, a rigid trunnion and a square lug, for random loads. It is
 *     never below the regular result at any point. Putting every raised value in at once is below it at some points: that
 *     is why the choice is made point by point.
 *  4. With "Worst of every direction" it equals the largest of the 64 sign combinations, by stress intensity and by ratio.
 *  5. The regular curves stay the default and untouched; a cylinder ignores the choice; it goes with the file and the
 *     shell; it works with a held curve end; the notes and both reports say what was raised and what is not covered.
 */
import assert from 'node:assert/strict';
import {
  EMP1_WRC537_SPH_FIGURES, EMP1_WRC537_SPH_LOCATIONS, emp1Wrc537SphCurveValue, emp1Wrc537SphFit, emp1Wrc537SphMaximumRange, emp1Wrc537SphStressIntensity,
  evaluateEmp1Wrc537Spherical, raiseEmp1Wrc537SphOrdinates, readEmp1Wrc537SphOrdinates, selectEmp1Wrc537SphCharts,
} from '../src/core/emp1/emp1-wrc537-spherical.js';
import {
  DEFAULT_CASE, EXAMPLE_CASES, WRC_MAXIMUM_CURVES, WRC_MAXIMUM_CURVES_TEXT, calculateWrc537Cases, calculateWrcAttachment, maximumCurvesMode,
} from '../src/app/wrc/wrc-calc.js';
import { highestIntensity } from '../src/app/wrc/wrc-maximum-curves.js';
import { SHELL_KEYS, caseFor, normalizeCase, vesselFromCase } from '../src/app/wrc/vessel-model.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b) + 1e-12, `${what}: ${a} against ${b}`);

// 1. The curves.
const denominator = ([, b, , d, , f, , h, , j], U) => 1 + b * U + d * U ** 2 + f * U ** 3 + h * U ** 4 + j * U ** 5;
let curves = 0;
for (const [figure, { curves: all }] of Object.entries(EMP1_WRC537_SPH_FIGURES)) {
  for (const [name, curve] of Object.entries(all)) {
    if (!name.endsWith('(max)')) continue;
    curves += 1;
    const range = emp1Wrc537SphMaximumRange(figure, name.slice(0, 2));
    assert.ok(range, `${figure} ${name} has a range`);
    assert.ok(range[0] >= curve.U[0] && range[1] === curve.U[1] && range[0] < range[1], `${figure} ${name}: its range lies in the plotted one`);
    let last = null;
    for (let i = 0; i <= 4000; i += 1) {
      const U = range[0] + (range[1] - range[0]) * i / 4000;
      const y = emp1Wrc537SphFit(curve.coefficients, U);
      assert.ok(denominator(curve.coefficients, U) > 0 === denominator(curve.coefficients, range[1]) > 0, `${figure} ${name}: no pole at U ${U}`);
      assert.ok(y > 0, `${figure} ${name}: positive at U ${U}`);
      if (last !== null) assert.ok(Math.abs(Math.log(y / last)) < 0.02, `${figure} ${name}: no spike at U ${U}`);
      last = y;
    }
  }
}
assert.equal(curves, 39, 'every maximum curve: 4 rigid, 17 for P and 18 for M on the nozzle charts');
assert.equal(emp1Wrc537SphMaximumRange('SP-3', 'My'), null, 'a component with no maximum curve');
for (const key of ['SP-1 My', 'SP-2 My', 'SM-7 Mx']) assert.equal(emp1Wrc537SphMaximumRange(...key.split(' '))[0], 0.055, `${key}(max) is drawn from U 0.055`);
assert.equal(emp1Wrc537SphMaximumRange('SP-4', 'Mx')[0], 0.056);

// 2. The guide's example.
const both = { P: true, M: true };
const guide = selectEmp1Wrc537SphCharts({ attachment: 'HOLLOW', gamma: 5.375 / 0.75, tau: 2 / 0.75 });
const guideU = 5.75 / Math.sqrt(51 * 2);
const guideRead = readEmp1Wrc537SphOrdinates(guide, guideU, both);
const guideRaised = raiseEmp1Wrc537SphOrdinates(guideRead, guideU);
near(guideRead.ordinates.P.Nx, 6.64e-2, 0.005, 'the guide\'s regular Nx·T/P');
near(guideRaised.ordinates.P.Nx, 9.48e-2, 0.005, 'the guide\'s raised Nx·T/P');
assert.deepEqual(guideRaised.raised.filter((x) => x.load === 'P').map((x) => [x.component, [...x.figures].sort()]), [['Nx', ['SP-3', 'SP-4', 'SP-6', 'SP-7']]], 'only Nx rises for P, from all four charts');
assert.ok(guideRaised.outside.some((x) => x.figure === 'SP-4' && x.component === 'Mx' && x.above < 0.07), 'Mx(max) of SP-4 ends before this U, where it meets the regular curve');
for (const load of ['P', 'M']) for (const c of ['Nx', 'Mx', 'Ny', 'My']) assert.ok(guideRaised.ordinates[load][c] >= guideRead.ordinates[load][c], `${load} ${c}: never lower`);
// A maximum curve a hair below its regular one (two separate fits) does not lower the value: SP-3 Nx at U 0.05.
assert.ok(emp1Wrc537SphCurveValue('SP-3', 'Nx(max)', 0.05) < emp1Wrc537SphCurveValue('SP-3', 'Nx', 0.05));
const sp3 = raiseEmp1Wrc537SphOrdinates(readEmp1Wrc537SphOrdinates(selectEmp1Wrc537SphCharts({ attachment: 'HOLLOW', gamma: 5, tau: 2 }), 0.05, { P: true, M: false }), 0.05);
assert.equal(sp3.ordinates.P.Nx, emp1Wrc537SphCurveValue('SP-3', 'Nx', 0.05), 'the higher of the two curves');
assert.ok(sp3.ordinates.M.Nx === null, 'a load not used stays unread');

// 3. Brute force, at each point.
let seed = 23;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const KEYS = ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt'];
const run = (input) => {
  const r = calculateWrcAttachment(input);
  assert.ok(r.ok, `calculated: ${JSON.stringify(r.reasons)}`);
  return r.locations[0].result;
};
const base = { ...DEFAULT_CASE, shellType: 'SPHERE', corrosionAllowance: 0, shellThickness: 20, shellOutsideDiameter: 2020, padThickness: 0, Kn: 1.3, Kb: 1.6, allowableS: 100 };
const nozzle = (U, gamma, tau, more = {}) => {
  // γ = rm/t and τ = T/t: t = T/τ, r0 = U·√(Rm·T) = (γ + 1/2)·t, so T follows from Rm = 1000.
  const ratio = (gamma + 0.5) / tau; // r0/T
  const T = 1000 * U ** 2 / ratio ** 2;
  return { ...base, attachmentType: 'ROUND', shellThickness: T, shellOutsideDiameter: 2000 + T, attachmentOutsideDiameter: 2 * ratio * T, attachmentThickness: T / tau, ...more };
};
const SHAPES = [
  ['a nozzle between four charts', nozzle(0.45, 9, 2.5)],
  ['a nozzle on one chart', nozzle(0.35, 15, 4)],
  ['a thin nozzle between two charts', nozzle(0.6, 30, 5)],
  ['a solid trunnion', { ...base, attachmentType: 'TRUNNION', trunnionConstruction: 'SOLID', attachmentOutsideDiameter: 60 }],
  ['a very small trunnion', { ...base, attachmentType: 'TRUNNION', trunnionConstruction: 'SOLID', attachmentOutsideDiameter: 20 }],
  ['a square lug', { ...base, attachmentType: 'RECTANGULAR', attachmentLength: 80, attachmentWidth: 80 }],
];
let points = 0; let rises = 0; let plainLower = 0; let plRises = 0; let biggest = 0;
for (const [shape, input] of SHAPES) {
  const maximum = run({ ...input, loads: { P: -8000, Vc: 0, Vl: 0, Mc: 1500, Ml: 0, Mt: 0 }, maximumCurves: 'MAXIMUM' });
  assert.ok(maximum.maximum?.raised.length, `${shape}: something is raised`);
  for (const designPressure of [0, 1, -0.2]) {
    for (let n = 0; n < 6; n += 1) {
      const size = Object.fromEntries(KEYS.map((k) => [k, (random() * 2 - 1) * ({ P: 20000, Vc: 4000, Vl: 4000, Mc: 1200, Ml: 1200, Mt: 600 })[k]]));
      if (input.attachmentType === 'RECTANGULAR') size.Mt = 0;
      if (n === 4) size.P = 0;
      if (n === 5) { size.Mc = 0; size.Ml = 0; }
      const c = { ...input, designPressure, loads: size };
      const plain = run(c);
      const got = run({ ...c, maximumCurves: 'MAXIMUM' });
      assert.deepEqual(plain.ordinates, got.ordinates, `${shape}: the regular values are still the ones listed`);
      const { raised, ordinates } = got.maximum;
      const g = got.geometry;
      const evaluate = (chosen) => {
        const o = { P: { ...got.ordinates.P }, M: { ...got.ordinates.M } };
        for (const { load, component } of chosen) o[load][component] = ordinates[load][component];
        return evaluateEmp1Wrc537Spherical({ geometry: { Rm: g.Rm, T: g.T, shape: g.shape, r0: g.r0, c1: g.c1 }, loads: got.sphereLoads, Kn: 1.3, Kb: 1.6, ordinates: o });
      };
      const sp = designPressure * g.Rm / (2 * g.T);
      const at = (r, i) => [emp1Wrc537SphStressIntensity(r.stresses.radial[i] + sp, r.stresses.tangential[i] + sp, r.stresses.shear[i]), emp1Wrc537SphStressIntensity(r.membrane.radial[i] + sp, r.membrane.tangential[i] + sp, r.stresses.shear[i])];
      const runs = [...Array(2 ** raised.length).keys()].map((b) => evaluate(raised.filter((_, i) => (b >> i) & 1)));
      EMP1_WRC537_SPH_LOCATIONS.forEach((location, i) => {
        const row = got.rows[i];
        const regular = plain.rows[i];
        const what = `${shape}, p ${designPressure}, set ${n + 1}, ${location}`;
        near(row.stressIntensity, Math.max(...runs.map((r) => at(r, i)[0])), 1e-9, `${what}: the largest of every choice`);
        near(row.membraneIntensity, Math.max(...runs.map((r) => at(r, i)[1])), 1e-9, `${what}: PL, the largest of every choice`);
        near(row.stressIntensity, emp1Wrc537SphStressIntensity(row.radial, row.tangential, row.shear), 1e-12, `${what}: the stresses shown give the stress intensity shown`);
        assert.ok(row.longitudinal === row.radial && row.circumferential === row.tangential, `${what}: both names of the stresses`);
        assert.ok(row.stressIntensity >= regular.stressIntensity * (1 - 1e-12) && row.membraneIntensity >= regular.membraneIntensity * (1 - 1e-12), `${what}: never below the regular curves`);
        points += 1;
        if (row.stressIntensity > regular.stressIntensity * 1.001) rises += 1;
        if (row.membraneIntensity > regular.membraneIntensity * 1.001) plRises += 1;
        if (at(runs.at(-1), i)[0] < regular.stressIntensity * 0.999) plainLower += 1;
        biggest = Math.max(biggest, row.membraneIntensity / regular.membraneIntensity);
      });
      assert.ok(got.governing.stressIntensity >= plain.governing.stressIntensity * (1 - 1e-12), `${shape}: the governing stress never falls`);
      assert.equal(got.governing.stressIntensity, Math.max(...got.rows.map((r) => r.stressIntensity)));
      const item = (r, id) => r.codeCheck.items.find((x) => x.id === id);
      for (const id of got.codeCheck.items.map((x) => x.id)) assert.ok(item(got, id).ratio >= item(plain, id).ratio * (1 - 1e-12), `${shape}: the ${id} ratio never falls`);
      near(item(got, 'PL').ratio * item(got, 'PL').limit, Math.max(...got.rows.map((r) => r.membraneIntensity)), 1e-12, `${shape}: PL in the code check is the raised one`);
      // The spread between charts is read the same way.
      if (got.sphereSpread) assert.ok(got.sphereSpread.corners.every((x, i) => x.stressIntensity >= plain.sphereSpread.corners[i].stressIntensity * (1 - 1e-12)), `${shape}: the spread's charts use the maximum curves too`);
    }
  }
}
assert.ok(rises > 100 && plRises > 100, `the curves have work to do here: ${rises} and ${plRises} of ${points} points`);
assert.ok(plainLower > 20, `putting every raised value in is below the regular result at ${plainLower} points`);
assert.deepEqual(highestIntensity(10, [], 4, [-1], 0), { a: 10, b: 4, value: 10 }, 'a raised value that changes nothing is not shown');
assert.deepEqual(highestIntensity(10, [], 4, [1], 0), { a: 10, b: 4, value: 10 }, 'nor one that rises without effect');

// 4. With the worst of every direction.
const ratioOf = (r) => Math.max(...r.codeCheck.items.filter((i) => i.id !== 'PM').map((i) => i.ratio));
let directions = 0;
for (const [shape, input] of SHAPES) {
  for (const designPressure of [0, 1.5]) {
    const own = { P: 9000, Vc: -2500, Vl: 1200, Mc: 700, Ml: -1000, Mt: input.attachmentType === 'RECTANGULAR' ? 0 : 400 };
    // The rest have a secondary limit so high that PL alone governs, for random loads: it must be ranked without the bending peaks.
    for (const [allowableS, allowableSps] of [['', ''], [100, ''], [100, 1e6], [100, 1e6], [100, 1e6], [100, 1e6], [100, 1e6], [100, 1e6]]) {
      const loads = allowableSps ? Object.fromEntries(KEYS.map((k) => [k, own[k] * (random() * 4 - 2)])) : own;
      const c = { ...input, designPressure, allowableS, allowableSps, maximumCurves: 'MAXIMUM' };
      const value = allowableS ? ratioOf : (r) => r.governing.stressIntensity;
      const every = [...Array(64).keys()].map((n) => run({ ...c, loads: Object.fromEntries(KEYS.map((k, b) => [k, loads[k] * ((n >> b) & 1 ? -1 : 1)])) }));
      const worst = run({ ...c, loads, loadDirections: 'WORST' });
      near(value(worst), Math.max(...every.map(value)), 1e-9, `${shape}, p ${designPressure}, S ${allowableS || 'none'} ${allowableSps}: the largest of all 64`);
      near(worst.directions.highest, Math.max(...every.map((r) => r.governing.stressIntensity)), 1e-9, `${shape}, p ${designPressure}: the highest stress intensity of any direction`);
      near(worst.directions.stressIntensity, worst.governing.stressIntensity, 1e-9, `${shape}: the search agrees with the full run`);
      near(worst.directions.score, value(worst), 1e-9, `${shape}, S ${allowableS || 'none'} ${allowableSps}: the value the search ranked by is the full run's`);
      directions += 1;
    }
  }
}

// 5. The default, the file, a held end, the notes and the reports.
assert.equal(DEFAULT_CASE.maximumCurves, 'REGULAR');
assert.equal(maximumCurvesMode({}), 'REGULAR');
assert.deepEqual(Object.keys(WRC_MAXIMUM_CURVES), ['REGULAR', 'MAXIMUM']);
const [, trunnion] = SHAPES[3];
const { input: a, ...without } = run({ ...trunnion, maximumCurves: undefined });
const { input: b, ...regular } = run({ ...trunnion, maximumCurves: 'REGULAR' });
assert.ok(a && b);
assert.deepEqual(without, regular, 'a file without the choice uses the regular curves');
assert.equal(regular.maximum, undefined);
assert.equal(regular.warnings.some((w) => w.includes(WRC_MAXIMUM_CURVES_TEXT)), false, 'and says nothing of them');
const cylinder = { ...DEFAULT_CASE, ...EXAMPLE_CASES.TRUNNION_10IN };
const bare = ({ input, ...r }) => { assert.ok(input); return r; };
assert.deepEqual(bare(run({ ...cylinder, maximumCurves: 'MAXIMUM' })), bare(run(cylinder)), 'a cylinder has no such curves');
assert.ok(SHELL_KEYS.includes('maximumCurves'), 'shared by every attachment of the shell');
const { loads, ...shared } = { ...trunnion, maximumCurves: 'MAXIMUM' };
const saved = normalizeCase(JSON.parse(JSON.stringify({ ...shared, loadCases: [{ name: 'A', loads }] })));
assert.equal(caseFor(vesselFromCase(saved)).maximumCurves, 'MAXIMUM', 'kept in a saved file');
assert.equal(normalizeCase({}).maximumCurves, 'REGULAR');

const on = run({ ...trunnion, loads: { P: 8000, Vc: 0, Vl: 0, Mc: 900, Ml: 0, Mt: 0 }, maximumCurves: 'MAXIMUM' });
assert.ok(on.warnings[0].startsWith(WRC_MAXIMUM_CURVES_TEXT), 'the first note');
assert.match(on.warnings[0], /Raised here: .*Ny for P 0\.\d{4} → 0\.\d{4} \(SR-2\)/u);
assert.doesNotMatch(on.warnings[0], /Not covered/u, 'a curve that has met the regular one is not a gap');
const large = run({ ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE, maximumCurves: 'MAXIMUM' });
assert.match(large.warnings[0], /Nothing is raised here\. Not covered: these maximum curves are not drawn at U = 1\.091.*SP-6 Nx\(max\), U 0\.05–0\.80/u, 'a curve cut off while still above the regular one is named');
assert.doesNotMatch(large.warnings[0], /SM-6 Ny\(max\)/u);
assert.equal(large.governing.stressIntensity.toFixed(2), '47.75');
// A held curve end: SM-2 Ny is drawn from U 0.26, its maximum curve from 0.05, so at U 0.2 the maximum stands above the held value.
const held = { ...nozzle(0.2, 5, 1), loads: { P: 0, Vc: 0, Vl: 0, Mc: 900, Ml: 0, Mt: 0 }, curveEnd: 'HOLD', maximumCurves: 'MAXIMUM' };
assert.equal(calculateWrcAttachment({ ...held, curveEnd: 'REFUSE' }).ok, false, 'the regular curve still decides what is refused');
const heldRun = run(held);
assert.deepEqual(heldRun.held.map((h) => `${h.figure} ${h.component}`), ['SM-2 Ny']);
near(heldRun.maximum.raised.find((x) => x.component === 'Ny').value, emp1Wrc537SphCurveValue('SM-2', 'Ny(max)', 0.2), 1e-6, 'the maximum curve at the real U');

const html = (input) => buildWrcReportHtml(calculateWrc537Cases({ ...input, loadCases: [{ name: 'A', loads: { P: 8000, Vc: 0, Vl: 0, Mc: 900, Ml: 0, Mt: 0 } }], activeCase: 0 }));
const report = html({ ...trunnion, maximumCurves: 'MAXIMUM' });
assert.match(report, /data-role="report-maximum-curves"/u, 'the report says it was used');
assert.match(report, /data-role="report-raised"><td>Moment M<\/td><td>Ny\(max\)<\/td><td>SR-3<\/td>/u, 'and lists each raised value');
assert.match(report, /are used only over the U range they are drawn for/u);
const plainReport = html(trunnion);
assert.doesNotMatch(plainReport, /report-maximum-curves|report-raised/u);
assert.match(plainReport, /curves of §3\.5\.2 are not used: a stress that peaks slightly away/u, 'the regular report says what it leaves out');
assert.doesNotMatch(html({ ...cylinder, maximumCurves: 'MAXIMUM' }), /report-maximum-curves/u, 'a cylinder\'s report says nothing');

console.log(`PASS wrc-maximum-curves: ${curves} maximum curves have no pole where they are read; the guide's Nx 0.0664 → 0.0948; at ${points} points the largest of every choice of raised values, PL too, never below the regular curves (which plain substitution is at ${plainLower}); PL rises up to ${((biggest - 1) * 100).toFixed(0)} %; with the worst of every direction the largest of 64 in ${directions} cases; off by default, cylinders untouched, notes and report`);
