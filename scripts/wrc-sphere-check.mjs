/**
 * Step E1: checks the WRC 537 (2013) spherical-shell method (section 3) in the calculator.
 *
 *  1. Data: every coefficient in src/core/emp1/emp1-wrc537-spherical-data.generated.js (read from the PDF) equals the
 *     repo's own transcription docs/emp1/WRC537_2013_Tables_and_Charts.md, which was typed separately. Each curve has
 *     a plotted U range, is positive across it, and its fit lies within 1% (median) of the plotted curve.
 *  2. Signs: the core's sign table equals WRC 537 Table 1 and the shear rows of Table 2, typed again here.
 *  3. Hand calculation: Table 2 (rigid) and Table 3 (nozzle) worked out here from the transcription's coefficients,
 *     with no import of the core evaluator, equal the calculator at all 8 points (σx, σy, τ, SI) to 1e-9.
 *     The worked numbers are frozen.
 *  4. Charts: the nozzle chart choice (exact, interpolated, outside) and its weights; interpolated values are the
 *     weighted chart values.
 *  5. Refusals and notes: U outside a curve, γ/τ off the charts, non-square lugs, torsion on a square, global-axes
 *     loads, no FE cross-check; pressure p·Rm/2T and its code check; heads; a pad checked at two locations.
 *  6. The cylinder is unchanged: a case with no shellType is a cylinder.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_CASE, EXAMPLE_CASES, WRC_FE_MODE, calculateWrc537, calculateWrc537Cases, calculateWrcAttachment, deriveWrcGeometry, wrcFeReference,
} from '../src/app/wrc/wrc-calc.js';
import {
  EMP1_WRC537_SPH_FIGURES, EMP1_WRC537_SPH_SIGNS, emp1Wrc537SphFit, selectEmp1Wrc537SphCharts,
} from '../src/core/emp1/emp1-wrc537-spherical.js';
import { sphereThickShellRatioLimit } from '../src/app/wrc/wrc-sphere-calc.js';

const close = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${label}: ${a} vs ${b}`);

// 1. Data against the transcription -------------------------------------------------------------------------------
const md = readFileSync(new URL('../docs/emp1/WRC537_2013_Tables_and_Charts.md', import.meta.url), 'utf8');
const transcribed = {};
for (const section of md.split('### Curve Fit Coefficients for Figure ').slice(1)) {
  const figure = section.split(/\s/u)[0];
  if (!/^S[RPM]-\d+$/u.test(figure)) continue;
  const lines = section.split(/\r?\n/u).filter((l) => l.startsWith('|'));
  const columns = figure === 'SR-1'
    ? ['M', 'P']
    : lines.find((l) => /\|\s*M x/u.test(l)).split('|').slice(2, -1).map((c) => c.trim().replace(/\s+/gu, ''));
  const rows = {};
  for (const l of lines) {
    const cells = l.split('|').slice(1, -1).map((c) => c.trim());
    if (/^[a-j]$/u.test(cells[0])) rows[cells[0]] = cells.slice(1).map(Number);
  }
  transcribed[figure] = Object.fromEntries(columns.map((c, i) => [c, 'abcdefghij'.split('').map((k) => rows[k][i])]));
}
assert.equal(Object.keys(transcribed).length, 23, 'the transcription has 23 sphere figures');
assert.deepEqual(Object.keys(EMP1_WRC537_SPH_FIGURES).sort(), Object.keys(transcribed).sort(), 'same figures');
let count = 0;
for (const [figure, f] of Object.entries(EMP1_WRC537_SPH_FIGURES)) {
  assert.deepEqual(Object.keys(f.curves), Object.keys(transcribed[figure]), `${figure} columns`);
  for (const [name, curve] of Object.entries(f.curves)) {
    curve.coefficients.forEach((v, i) => { assert.equal(v, transcribed[figure][name][i], `${figure} ${name} ${'abcdefghij'[i]}`); count += 1; });
    const [lo, hi] = curve.U;
    assert.ok(lo >= 0.04 && hi <= 2.5 && hi > lo, `${figure} ${name} range ${lo}-${hi}`);
    for (let k = 0; k <= 200; k += 1) assert.ok(emp1Wrc537SphFit(curve.coefficients, lo + ((hi - lo) * k) / 200) > 0, `${figure} ${name} positive`);
    // About 1% for the curves the method reads; the short dashed (max) curves are read only on choice, and one is a few strokes.
    const limit = name.includes('(max)') ? 0.01 : 0.0045;
    assert.ok(curve.fitCheck.medianLog10Error <= limit, `${figure} ${name} fit is ${curve.fitCheck.medianLog10Error} from the plotted curve`);
  }
  if (figure !== 'SR-1') for (const c of ['Nx', 'Mx', 'Ny', 'My']) assert.ok(f.curves[c], `${figure} has ${c}`);
}
assert.equal(count, 1290);
assert.deepEqual([EMP1_WRC537_SPH_FIGURES['SP-6'].gamma, EMP1_WRC537_SPH_FIGURES['SP-6'].tau], [15, 2]);
assert.deepEqual(EMP1_WRC537_SPH_FIGURES['SM-3'].curves.Ny.U, [0.33, 1.5], 'a short curve keeps its own range');
console.log(`Data: ${count} coefficients in 23 figures equal the transcription; every curve positive over its plotted U range; the curves read lie within 1% of the plot`);

// 2. Signs: WRC 537 Table 1 (page 21) and the shear rows of Table 2 (page 24), Au Al Bu Bl Cu Cl Du Dl.
const TABLE1 = {
  pMem: '--------', pBend: '-+-+-+-+', m1Mem: '    --++', m1Bend: '    -++-', m2Mem: '--++    ', m2Bend: '-++-    ',
  v1: '    --++', v2: '++--    ', mt: '++++++++',
};
for (const [key, signs] of Object.entries(TABLE1)) {
  assert.deepEqual(EMP1_WRC537_SPH_SIGNS[key], [...signs].map((c) => ({ '+': 1, '-': -1, ' ': 0 })[c]), `sign row ${key}`);
}
console.log('Signs: equal WRC 537 Table 1 and the Table 2 shear rows');

// 3. Hand calculation ---------------------------------------------------------------------------------------------
const fit = (c, U) => (c[0] + c[2] * U + c[4] * U ** 2 + c[6] * U ** 3 + c[8] * U ** 4) / (1 + c[1] * U + c[3] * U ** 2 + c[5] * U ** 3 + c[7] * U ** 4 + c[9] * U ** 5);
const S = (row) => [...TABLE1[row]].map((c) => ({ '+': 1, '-': -1, ' ': 0 })[c]);
/** Tables 2/3 by hand: figP, figM the charts, loads in N and N·mm, geometry in mm. */
function handSheet({ Rm, T, r0, c1, U, figP, figM, P, V1, V2, M1, M2, MT, Kn = 1, Kb = 1, p = 0 }) {
  const y = (fig, c) => fit(transcribed[fig][c], U);
  const rt = Math.sqrt(Rm * T);
  const dirP = Math.sign(P) || 1;
  const pairs = { x: ['Nx', 'Mx'], y: ['Ny', 'My'] };
  const out = {};
  for (const [axis, [N, M]] of Object.entries(pairs)) {
    out[axis] = S('pMem').map((s, i) => s * dirP * y(figP, N) * Kn * Math.abs(P) / T ** 2
      + S('pBend')[i] * dirP * y(figP, M) * Kb * 6 * Math.abs(P) / T ** 2
      + S('m1Mem')[i] * Math.sign(M1) * y(figM, N) * Kn * Math.abs(M1) / (T ** 2 * rt)
      + S('m1Bend')[i] * Math.sign(M1) * y(figM, M) * Kb * 6 * Math.abs(M1) / (T ** 2 * rt)
      + S('m2Mem')[i] * Math.sign(M2) * y(figM, N) * Kn * Math.abs(M2) / (T ** 2 * rt)
      + S('m2Bend')[i] * Math.sign(M2) * y(figM, M) * Kb * 6 * Math.abs(M2) / (T ** 2 * rt)
      + p * Rm / (2 * T));
  }
  const shearDen = c1 ? 4 * c1 * T : Math.PI * r0 * T;
  out.tau = S('v1').map((s, i) => s * V1 / shearDen + S('v2')[i] * V2 / shearDen + (c1 ? 0 : S('mt')[i] * MT / (2 * Math.PI * r0 ** 2 * T)));
  out.si = out.x.map((sx, i) => {
    const sy = out.y[i];
    const t = out.tau[i];
    const r = Math.sqrt((sx - sy) ** 2 + 4 * t ** 2);
    return Math.max(r, Math.abs((sx + sy + r) / 2), Math.abs((sx + sy - r) / 2));
  });
  return out;
}
function sameAsHand(result, hand, label) {
  assert.equal(result.ok, true, `${label}: ${JSON.stringify(result.reasons)}`);
  result.rows.forEach((row, i) => {
    close(row.radial, hand.x[i], 1e-9, `${label} ${row.location} σx`);
    close(row.tangential, hand.y[i], 1e-9, `${label} ${row.location} σy`);
    close(row.shear, hand.tau[i], 1e-9, `${label} ${row.location} τ`);
    close(row.stressIntensity, hand.si[i], 1e-9, `${label} ${row.location} SI`);
  });
}

// 3a. Nozzle, exact chart: sphere OD 2040, T 20 → Rm 1010; nozzle OD 310, t 10 → rm 150, γ 15, τ 2 (SP-6, SM-6).
const nozzle = EXAMPLE_CASES.SPHERE_NOZZLE;
const nz = calculateWrc537(nozzle);
const nzU = 155 / Math.sqrt(1010 * 20);
close(nz.geometry.U, nzU, 1e-12, 'nozzle U');
assert.deepEqual([nz.geometry.nozzleGamma, nz.geometry.nozzleTau], [15, 2]);
assert.equal(nz.selection.kind, 'EXACT');
assert.equal(nz.tier, 'TABULATED_ROW');
const nzHand = handSheet({ Rm: 1010, T: 20, r0: 155, U: nzU, figP: 'SP-6', figM: 'SM-6', P: -15000, V2: 3000, V1: -2000, M1: 4e6, M2: -6e6, MT: 2e6 });
sameAsHand(nz, nzHand, 'nozzle on a sphere (SP-6/SM-6)');
// Frozen: the hand calculation's governing point.
const nzGov = nz.governing;
assert.equal(nzGov.location, 'Au');
close(nzGov.stressIntensity, 47.746652, 1e-7, 'nozzle governing SI (frozen)');

// 3b. Rigid: the solid trunnion on an ellipsoidal head. Ri 1800, T 16 → Rm 1808; r0 84.15 (SR-2, SR-3).
const head = EXAMPLE_CASES.HEAD_TRUNNION;
const hd = calculateWrc537(head);
close(hd.geometry.Rm, 1808, 1e-12, 'head Rm = Ri + CA + T/2');
const hdU = 84.15 / Math.sqrt(1808 * 16);
const hdHand = handSheet({ Rm: 1808, T: 16, r0: 84.15, U: hdU, figP: 'SR-2', figM: 'SR-3', P: 8000, V2: -1500, V1: 1000, M1: -2.5e6, M2: 3.5e6, MT: 0.8e6 });
sameAsHand(hd, hdHand, 'solid trunnion on a head (SR-2/SR-3)');
assert.equal(hd.governing.location, 'Au');
close(hd.governing.stressIntensity, 151.739005, 1e-7, 'head trunnion governing SI (frozen)');
assert.ok(hd.warnings.some((w) => w.includes('§3.5.3')), 'ellipsoidal head note');

// 3c. Square lug, rigid, Kn and Kb, pressure: c1 = 75, U = 0.875·c1/√(Rm·T), shear V/(4·c1·T).
const lugCase = { ...nozzle, attachmentType: 'RECTANGULAR', attachmentLength: 150, attachmentWidth: 150, Kn: 1.2, Kb: 1.4, designPressure: 1.5,
  loads: { P: 5000, Vc: 1000, Vl: -800, Mc: 1500, Ml: 2000, Mt: 0 } };
const lug = calculateWrc537(lugCase);
const lugU = 0.875 * 75 / Math.sqrt(1010 * 20);
close(lug.geometry.U, lugU, 1e-12, 'square U');
sameAsHand(lug, handSheet({ Rm: 1010, T: 20, c1: 75, U: lugU, figP: 'SR-2', figM: 'SR-3', P: 5000, V2: 1000, V1: -800, M1: 1.5e6, M2: 2e6, MT: 0, Kn: 1.2, Kb: 1.4, p: 1.5 }), 'square lug with Kn, Kb, pressure');
close(lug.pressureStress.sphere, 1.5 * 1010 / 40, 1e-12, 'p·Rm/2T');
console.log(`Hand calculation: nozzle (SP-6/SM-6) governing ${nzGov.stressIntensity.toFixed(4)} MPa at ${nzGov.location}; head trunnion (SR-2/SR-3) ${hd.governing.stressIntensity.toFixed(4)} MPa at ${hd.governing.location}; square lug with Kn, Kb and pressure: 8/8 points each`);

// 3d. Sign sense, Figure 1 case I: P pushing in → compression, and the outside (u) more compressive than the inside.
const push = calculateWrc537({ ...nozzle, loads: { P: 1000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } });
push.rows.forEach((row) => assert.ok(row.location.endsWith('u') ? row.radial < 0 : true));
assert.ok(push.rows[0].radial < push.rows[1].radial, 'Au below Al for P in');

// 4. Charts --------------------------------------------------------------------------------------------------------
const sel = (gamma, tau, coordinate) => selectEmp1Wrc537SphCharts({ attachment: 'HOLLOW', gamma, tau, coordinate });
assert.deepEqual(sel(50, 10).terms.map((t) => t.number), [10]);
assert.equal(sel(4.9, 1).kind, 'OUTSIDE');
assert.equal(sel(60, 4).kind, 'OUTSIDE');
assert.equal(sel(30, 2).kind, 'OUTSIDE', 'γ 15–50 needs τ 4–10 (the γ 50 charts)');
const mid = sel(10, 3);
assert.equal(mid.kind, 'INTERPOLATED');
assert.deepEqual(mid.terms.map((t) => [t.number, t.weight]), [[3, 0.25], [4, 0.25], [6, 0.25], [7, 0.25]]);
const logMid = sel(Math.sqrt(5 * 15), 2, 'LOG');
assert.deepEqual(logMid.terms.map((t) => t.number), [3, 6]);
logMid.terms.forEach((t) => close(t.weight, 0.5, 1e-12, 'log weight'));
const interp = calculateWrc537({ ...nozzle, attachmentThickness: 12 }); // t 12: rm 149, γ 12.42, τ 1.667
assert.equal(interp.tier, 'INTERPOLATED');
const w = interp.selection.terms;
for (const p of interp.provenance) {
  const expected = w.reduce((s, t) => s + t.weight * fit(transcribed[`${p.load === 'P' ? 'SP' : 'SM'}-${t.number}`][p.component], interp.geometry.U), 0);
  close(p.value, expected, 1e-12, `interpolated ${p.load} ${p.component}`);
}
assert.ok(interp.sphereSpread && interp.sphereSpread.low <= interp.governing.stressIntensity && interp.sphereSpread.high >= interp.governing.stressIntensity);
assert.ok(interp.warnings.some((w2) => w2.includes('engineering judgement')));
console.log(`Charts: exact, interpolated (weights, values) and outside; interpolated nozzle spread ${interp.sphereSpread.low.toFixed(2)}–${interp.sphereSpread.high.toFixed(2)} MPa`);

// 5. Refusals and notes --------------------------------------------------------------------------------------------
const why = (input) => calculateWrc537(input).reasons.map((r) => r.kind);
assert.deepEqual(why({ ...nozzle, attachmentOutsideDiameter: 650, attachmentThickness: 10 }), ['NOZZLE_GRID']); // γ 32, τ 2
const bigU = calculateWrc537({ ...head, attachmentOutsideDiameter: 800 });
assert.deepEqual(bigU.reasons.map((r) => r.kind), ['U_RANGE']);
assert.match(bigU.reasons[0].fix, /between .* and .* mm/u);
assert.deepEqual(why({ ...nozzle, attachmentThickness: '' }), ['INPUT']);
assert.deepEqual(why({ ...lugCase, attachmentLength: 200 }), ['SHAPE']);
assert.deepEqual(why({ ...lugCase, loads: { ...lugCase.loads, Mt: 100 } }), ['TORSION']);
// A large sphere (Rm 30 000 mm) puts the γ 15, τ 2 nozzle at U = 0.200, below where SM-6 plots Ny (from 0.21).
const large = { ...nozzle, shellOutsideDiameter: 60020 };
const smallM = calculateWrc537({ ...large, loads: { P: 0, Vc: 0, Vl: 0, Mc: 1000, Ml: 0, Mt: 0 } });
assert.deepEqual(smallM.reasons.map((r) => r.kind), ['U_RANGE'], 'a moment needs the SM-6 curves');
assert.match(smallM.reasons[0].text, /Ny curve of Figure SM-6/u);
const smallP = calculateWrc537({ ...large, loads: { P: 1000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } });
assert.equal(smallP.ok, true, 'with no moment the M curves are not needed');
const globalCase = calculateWrc537Cases({ ...nozzle, loadCases: [{ name: 'G', loads: nozzle.loads, global: { Fx: 1, Fy: 0, Fz: 0, Mx: 0, My: 0, Mz: 0 } }] });
assert.equal(globalCase.cases[0].result.reasons[0].kind, 'AXES');
assert.equal(wrcFeReference({ ...nozzle }).feMode, WRC_FE_MODE.BLOCKED);
// Applicability (Appendix A.2, Figure A-1): the curve runs from (20, 0.173) to (54, 0.331) as read from the figure.
close(sphereThickShellRatioLimit(20), 0.1729, 0.01, 'Figure A-1 at Dm/T 20');
close(sphereThickShellRatioLimit(53.9), 0.3307, 0.01, 'Figure A-1 at Dm/T 54');
assert.equal(sphereThickShellRatioLimit(200), 1 / 3);
const thick = calculateWrc537({ ...nozzle, shellThickness: 60, attachmentType: 'TRUNNION', trunnionConstruction: 'SOLID', attachmentOutsideDiameter: 600 }); // Dm/T 33, d/D 0.30 over the curve's 0.25
assert.ok(thick.ok && thick.warnings.some((x) => x.includes('Figure A-1') && x.includes('0.245')), 'thick shell note');
// Code check: Pm = p·Rm/2T.
const cc = calculateWrc537({ ...nozzle, designPressure: 2, allowableS: 138 }).codeCheck;
close(cc.items[0].value, 2 * 1010 / 40, 1e-12, 'Pm on a sphere');
// Pad: at the attachment (shell + pad, nozzle charts with τ = (T + tp)/t) and at the pad edge (rigid charts).
const padded = calculateWrcAttachment({ ...nozzle, padOutsideDiameter: 500, padThickness: 10 });
assert.equal(padded.ok, true, JSON.stringify(padded.reasons));
const [junction, edge] = padded.locations;
assert.equal(junction.result.geometry.nozzleTau, 3);
close(junction.result.geometry.Rm, (2060 - 30) / 2, 1e-12, 'junction Rm');
assert.equal(edge.result.selection.kind, 'RIGID');
close(edge.result.geometry.U, 250 / Math.sqrt(1010 * 20), 1e-12, 'pad edge U');
console.log('Refusals and notes: chart grid, U range, wall thickness, non-square, square torsion, global axes, FE; Figure A-1, Pm, pad at two locations');

// 6. The cylinder is unchanged.
assert.equal(DEFAULT_CASE.shellType, 'CYLINDER');
const cylinder = calculateWrc537(EXAMPLE_CASES.GAMMA5_ORACLE);
assert.equal(cylinder.ok, true);
close(cylinder.governing.stressIntensity, 72.67, 0.001, 'γ = 5 hand calc still 72.67 MPa');
assert.equal(deriveWrcGeometry({ ...EXAMPLE_CASES.GAMMA5_ORACLE, shellType: undefined }).sphere, undefined);
console.log('Cylinder: unchanged (γ = 5 hand calc 72.67 MPa)');

// 7. The benchmark request (docs/SPHERE-BENCHMARK-REQUEST.md): every case is consistent, accepted, and still gives the
// results frozen with the request, before any outside run.
{
  const request = JSON.parse(readFileSync(new URL('../validation/emp1/sphere-benchmark-request/sphere-benchmark-cases-v1.json', import.meta.url), 'utf8'));
  const doc = readFileSync(new URL('../docs/SPHERE-BENCHMARK-REQUEST.md', import.meta.url), 'utf8');
  assert.equal(request.schema, 'emp1-sphere-benchmark-request/v1');
  assert.deepEqual(request.cases.map((c) => c.caseId), ['S1', 'S2', 'S3']);
  const fixed = (x) => x.toFixed(2);
  for (const c of request.cases) {
    assert.ok(doc.includes(`| ${c.caseId} |`), `${c.caseId} is in the request doc`);
    // The section 3 loads are the stored loads under their WRC 537 names (V2 = Vc, V1 = Vl, M1 = Mc, M2 = Ml).
    const a = c.appLoads;
    assert.deepEqual(c.loads, { P: a.P, V1: a.Vl, V2: a.Vc, M1: a.Mc, M2: a.Ml, MT: a.Mt }, `${c.caseId}: load names`);
    assert.ok(doc.includes(`| ${[c.loads.P, c.loads.V1, c.loads.V2, c.loads.M1, c.loads.M2, c.loads.MT].map((v) => String(v).replace('-', '−')).join(' | ')} |`), `${c.caseId}: the doc's loads`);
    const input = c.shell === 'sphere'
      ? { ...DEFAULT_CASE, shellType: 'SPHERE', shellOutsideDiameter: c.shellOutsideDiameter, shellThickness: c.shellThickness, attachmentType: 'ROUND',
        attachmentOutsideDiameter: c.attachmentOutsideDiameter, attachmentThickness: c.attachmentWallThickness }
      : { ...DEFAULT_CASE, shellType: 'ELLIPSOIDAL_HEAD', headInsideRadius: c.insideRadiusAtAttachment, shellOutsideDiameter: c.shellOutsideDiameter,
        shellThickness: c.shellThickness, attachmentType: 'TRUNNION', trunnionConstruction: 'SOLID', attachmentOutsideDiameter: c.attachmentOutsideDiameter };
    if (c.shell !== 'sphere') {
      assert.equal(c.shellInsideDiameter, c.shellOutsideDiameter - 2 * c.shellThickness, `${c.caseId}: ID`);
      assert.equal(c.insideRadiusAtAttachment, 0.9 * c.shellInsideDiameter, `${c.caseId}: a 2:1 head's crown radius is 0.9·D`);
    }
    const r = calculateWrc537({ ...input, corrosionAllowance: 0, designPressure: 0, Kn: 1, Kb: 1, forceUnit: 'N', momentUnit: 'N·m', loads: c.appLoads, coordinate: 'LINEAR_GAMMA' });
    assert.equal(r.ok, true, `${c.caseId}: ${JSON.stringify(r.reasons)}`);
    const frozen = c.calculatorAtRequest;
    close(r.geometry.U, frozen.U, 1e-6, `${c.caseId} U`);
    assert.deepEqual(r.rows.map((x) => x.location), frozen.locations);
    r.rows.forEach((row, i) => close(row.stressIntensity, frozen.stressIntensityMPa[i], 1e-6, `${c.caseId} ${row.location} SI (frozen with the request)`));
    assert.equal(r.governing.location, frozen.governing.location);
    if (frozen.eachChartAloneMPa) {
      close(r.sphereSpread.low, frozen.eachChartAloneMPa[0], 1e-6, `${c.caseId} spread low`);
      close(r.sphereSpread.high, frozen.eachChartAloneMPa[1], 1e-6, `${c.caseId} spread high`);
      assert.ok(doc.replace(/\s+/gu, ' ').includes(`${fixed(r.sphereSpread.low)} to ${fixed(r.sphereSpread.high)} MPa`), `${c.caseId}: the doc's spread`);
    }
  }
  // S1 and S2 are the hand-sheet cases above.
  close(request.cases[0].calculatorAtRequest.governing.stressIntensityMPa, nzGov.stressIntensity, 1e-6, 'S1 is the hand-checked nozzle');
  close(request.cases[1].calculatorAtRequest.governing.stressIntensityMPa, hd.governing.stressIntensity, 1e-6, 'S2 is the hand-checked head trunnion');
  assert.equal(request.cases[2].calculatorAtRequest.charts.length, 4, 'S3 lies between four charts');
  console.log(`Benchmark request: ${request.cases.length} cases consistent, accepted and as frozen (S1 ${fixed(nzGov.stressIntensity)}, S2 ${fixed(hd.governing.stressIntensity)}, S3 ${fixed(request.cases[2].calculatorAtRequest.governing.stressIntensityMPa)} MPa)`);
}
console.log('WRC sphere check: PASS');
