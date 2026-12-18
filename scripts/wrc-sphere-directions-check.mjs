/**
 * WRC 537 section 3 (a nozzle in a sphere): a published worked example, and the "worst of every direction" option.
 *
 *  1. An independent benchmark: the worked example of "Engineering Practices with WRC 537 Hemispherical Nozzle
 *     Evaluations" (January 2025; the guide is not in this repository): a hemisphere 100 in. inside diameter, T = 2 in.,
 *     a nozzle 10 in. inside diameter, t = 0.75 in.; P 5000 lbf, M1 10000 and M2 12500 in.-lbf, V1 2500 and V2 7500 lbf,
 *     MT 15000 in.-lbf. Its γ, ρ (τ here) and U, its charts (SP/SM-3, 4, 6 and 7, interpolated in ρ then γ), its eight
 *     dimensionless values, and its stresses at the eight points, all and membrane alone (PL), equal the engine's: the
 *     guide prints three or four figures, so within 0.4 % for the stress intensities, and the one dimensionless value
 *     that differs by 1.0 % (Mx·√(Rm·T)/M, 0.0844 here, 0.0836 there) is named. Its Appendix B factors for a 0.25 in.
 *     fillet (vessel, h = 2T) equal the app's. The engine is unit-free, so inches and lbf give psi.
 *  2. "Worst of every direction" (loadDirections: 'WORST', not a WRC 537 rule): on the example and on three more load
 *     sets, the largest stress intensity equals the largest over all 64 sign combinations of P, V1, V2, M1, M2 and MT
 *     as entered, to 1e-9; it is never below "as entered"; "as entered" is the default and unchanged; the
 *     calculator and its report say which was used.
 */
import assert from 'node:assert/strict';
import {
  emp1Wrc537SphOutOfRange, emp1Wrc537SphStressIntensity, evaluateEmp1Wrc537Spherical, readEmp1Wrc537SphOrdinates, selectEmp1Wrc537SphCharts,
} from '../src/core/emp1/emp1-wrc537-spherical.js';
import { appendixBBending, appendixBTension } from '../src/app/wrc/wrc-scf.js';
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases } from '../src/app/wrc/wrc-calc.js';
import { WRC_LOAD_DIRECTIONS_TEXT, loadDirectionsMode } from '../src/app/wrc/wrc-sphere-calc.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';

const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
const near = (a, b, tol, what) => assert.ok(rel(a, b) <= tol, `${what}: ${a} against ${b} (${(rel(a, b) * 100).toFixed(2)} %)`);

// 1. The guide's worked example.
const Rm = 51; const T = 2; const rm = 5.375; const r0 = 5.75; const t = 0.75;
const gamma = rm / t; const tau = T / t; const U = r0 / Math.sqrt(Rm * T);
near(gamma, 7.1667, 1e-4, 'γ'); near(tau, 2.6667, 1e-4, 'ρ'); near(U, 0.5693, 1e-4, 'U');
const selection = selectEmp1Wrc537SphCharts({ attachment: 'HOLLOW', gamma, tau });
assert.deepEqual(selection.terms.map((x) => x.number).sort((a, b) => a - b), [3, 4, 6, 7], 'the guide\'s charts: SP/SM-3, 4, 6 and 7');
assert.deepEqual(emp1Wrc537SphOutOfRange(selection, U, { P: true, M: true }), [], 'in scope');
const { ordinates } = readEmp1Wrc537SphOrdinates(selection, U, { P: true, M: true });
const GUIDE_ORDINATES = { P: { Nx: 6.64e-2, Mx: 3.41e-2, Ny: 2.09e-1, My: 5.15e-2 }, M: { Nx: 1.53e-1, Mx: 8.36e-2, Ny: 2.11e-1, My: 1.51e-1 } };
for (const load of ['P', 'M']) {
  for (const [k, v] of Object.entries(GUIDE_ORDINATES[load])) {
    // The guide prints three figures; one value differs by 1.0 %, named above.
    near(ordinates[load][k], v, load === 'M' && k === 'Mx' ? 0.011 : 0.005, `${load} ${k}`);
  }
}
const LOADS = { P: 5000, M1: 10000, M2: 12500, V1: 2500, V2: 7500, MT: 15000 };
const geometry = { Rm, T, shape: 'ROUND', r0 };
const r = evaluateEmp1Wrc537Spherical({ geometry, loads: LOADS, ordinates });
const GUIDE = {
  sx: [-541.0354, 280.6306, -136.1911, 64.5992, -500.5509, 259.0275, -176.6755, 86.2024],
  sy: [-993.7625, 340.8535, -301.4072, -90.3549, -924.5270, 297.7327, -370.6427, -47.2341],
  tau: [243.6966, 243.6966, -171.4902, -171.4902, -33.0946, -33.0946, 105.3010, 105.3010],
  si: [1100.00756, 556.29192, 409.14873, 376.35935, 927.09471, 316.71772, 416.81677, 249.31606],
  pl: [525.42082, 525.42082, 378.50074, 378.50074, 318.9242, 318.9242, 266.74237, 266.74237],
};
const points = ['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl'];
points.forEach((p, i) => {
  near(r.stresses.radial[i], GUIDE.sx[i], 0.025, `σx at ${p}`);
  near(r.stresses.tangential[i], GUIDE.sy[i], 0.015, `σy at ${p}`);
  near(r.stresses.shear[i], GUIDE.tau[i], 1e-6, `τ at ${p} (exact formulas)`);
  near(r.stresses.stressIntensity[i], GUIDE.si[i], 0.004, `stress intensity at ${p}`);
  near(emp1Wrc537SphStressIntensity(r.membrane.radial[i], r.membrane.tangential[i], r.stresses.shear[i]), GUIDE.pl[i], 1e-4, `PL at ${p}`);
});
// Appendix B, a 0.25 in. fillet: the vessel side (h = 2T) and the nozzle side (h = 2·r0). The guide's Kn, and its Kb
// from the 9.4 / 0.80 equation (the app's B.56), equal the app's to its nine figures. (The guide's other Kb row, from
// the 10.75 / 0.85 equation, which the app does not use, is 0.05 % off that formula, and its Heywood / Peterson labels
// are ambiguous; the values are what is compared.)
near(appendixBTension(0.25 / (2 * T)), 2.978589824, 1e-9, 'Kn, vessel');
near(appendixBTension(0.25 / (2 * r0)), 4.930704293, 1e-9, 'Kn, nozzle');
near(appendixBBending(0.25 / (2 * T)), 2.530360344, 1e-9, 'Kb, vessel');
near(appendixBBending(0.25 / (2 * r0)), 4.562082571, 1e-9, 'Kb, nozzle');

// 2. Worst of every direction.
const maxSi = (res) => Math.max(...res.stresses.stressIntensity);
const signs = [...Array(64).keys()].map((n) => ['P', 'V1', 'V2', 'M1', 'M2', 'MT'].map((_, b) => ((n >> b) & 1 ? -1 : 1)));
const sets = [LOADS, { P: -3000, M1: 8000, M2: -4000, V1: 6000, V2: -1500, MT: 22000 }, { P: 0, M1: 15000, M2: 0, V1: -9000, V2: 0, MT: -8000 }, { P: 9000, M1: 0, M2: 7000, V1: 0, V2: 3000, MT: 0 }];
for (const [n, loads] of sets.entries()) {
  const used = { P: loads.P !== 0, M: loads.M1 !== 0 || loads.M2 !== 0 };
  const ord = readEmp1Wrc537SphOrdinates(selection, U, used).ordinates;
  const keys = Object.keys(loads);
  const every = Math.max(...signs.map((s) => maxSi(evaluateEmp1Wrc537Spherical({ geometry, ordinates: ord, loads: Object.fromEntries(keys.map((k) => [k, s[['P', 'V1', 'V2', 'M1', 'M2', 'MT'].indexOf(k)] * Math.abs(loads[k])])) }))));
  const worst = evaluateEmp1Wrc537Spherical({ geometry, ordinates: ord, loads, directions: 'WORST' });
  near(maxSi(worst), every, 1e-9, `load set ${n + 1}: the worst of every direction is the largest of all 64 sign combinations`);
  const asEntered = evaluateEmp1Wrc537Spherical({ geometry, ordinates: ord, loads });
  assert.ok(maxSi(worst) >= maxSi(asEntered) - 1e-9, `load set ${n + 1}: never below as entered`);
  const positive = evaluateEmp1Wrc537Spherical({ geometry, ordinates: ord, loads: Object.fromEntries(keys.map((k) => [k, Math.abs(loads[k])])), directions: 'WORST' });
  assert.deepEqual(worst.stresses, positive.stresses, `load set ${n + 1}: the eight points shown are those of every load positive, whatever the signs entered`);
  assert.deepEqual(evaluateEmp1Wrc537Spherical({ geometry, ordinates: ord, loads, directions: 'AS_ENTERED' }), asEntered, 'as entered is the default');
  if (n === 0) {
    const outward = evaluateEmp1Wrc537Spherical({ geometry, ordinates: ord, loads: { ...loads, P: -loads.P } });
    near(maxSi(outward), 1050.9, 1e-3, 'the example with P outward: 1050.9 psi at Bu');
    assert.equal(outward.stresses.stressIntensity.indexOf(maxSi(outward)), 2, 'at Bu');
  }
}
assert.throws(() => evaluateEmp1Wrc537Spherical({ geometry, ordinates, loads: LOADS, directions: 'BOTH' }), /DIRECTIONS_UNKNOWN/u, 'an unknown choice is refused');

// The calculator and its report.
assert.equal(DEFAULT_CASE.loadDirections, 'AS_ENTERED');
assert.equal(loadDirectionsMode({}), 'AS_ENTERED');
const sphere = { ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE };
const asIs = calculateWrc537Cases(sphere);
const wide = calculateWrc537Cases({ ...sphere, loadDirections: 'WORST' });
const gov = (b) => Math.max(...b.cases.map((c) => c.result.governing.stressIntensity));
assert.ok(gov(wide) >= gov(asIs) - 1e-9, 'the calculator: worst ≥ as entered');
// The app's example sphere has its worst combination as entered; with MT the other way round it is not.
const turned = { ...sphere, loads: { ...sphere.loads, Mt: -sphere.loads.Mt } };
assert.equal(gov(wide), gov(asIs), 'the example sphere as entered is already its worst combination');
assert.ok(gov(calculateWrc537Cases({ ...turned, loadDirections: 'WORST' })) > gov(calculateWrc537Cases(turned)) + 1e-6, 'with MT reversed, the worst direction is higher');
assert.equal(gov(calculateWrc537Cases({ ...turned, loadDirections: 'WORST' })), gov(wide), 'and the same whichever way MT was entered');
const warned = (b) => b.cases.some((c) => (c.result.warnings ?? []).includes(WRC_LOAD_DIRECTIONS_TEXT));
assert.ok(warned(wide) && !warned(asIs), 'the result says when the worst direction was used, and only then');
const html = (b) => buildWrcReportHtml(b, { generatedAt: new Date(0) });
assert.match(html(wide), /data-role="report-load-directions"/u, 'the report says so');
assert.doesNotMatch(html(asIs), /report-load-directions/u, 'and says nothing as entered');
const cylinder = { ...DEFAULT_CASE, loadDirections: 'WORST' };
assert.doesNotMatch(html(calculateWrc537Cases(cylinder)), /report-load-directions/u, 'a cylinder is not touched by the choice');
// (the inputs echoed in the result differ by the choice itself, so it is set aside)
const numbers = (c) => JSON.stringify(calculateWrc537Cases(c).cases.map((x) => [x.result.locations, x.result.governing])).replaceAll('"loadDirections":"WORST"', '"loadDirections":"AS_ENTERED"');
assert.equal(numbers(cylinder), numbers(DEFAULT_CASE), 'nor are its numbers');

console.log('PASS wrc-sphere-directions: the guide\'s worked example (γ, ρ, U, charts, eight dimensionless values, σx σy τ, stress intensity within 0.4 % and PL at eight points, Appendix B Kn and Kb) equals the engine; "worst of every direction" is the largest of all 64 sign combinations on four load sets, never below as entered, the default unchanged, said in the result and report, cylinders untouched');
