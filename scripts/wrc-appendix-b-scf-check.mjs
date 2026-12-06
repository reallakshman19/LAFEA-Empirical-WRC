/**
 * Step E3: checks the "Kn and Kb" choice: typed (the default) or from the fillet radius by WRC 537 Appendix B.
 *
 *  1. Hand sheet: Kn = 1 + [1/(5.6·r/h)]^0.65 (eq. B.54) and Kb = 1 + [1/(9.4·r/h)]^0.80 (eq. B.56), h = 2T,
 *     worked out here separately at several r/T, and the r/T = 1 case by hand (Kn 1.5121, Kb 1.2899).
 *  2. Figure B-2: the factors agree with values read off the printed curves (scale A at r/T 1.0 and 3.5,
 *     scale B at 0.35) to the reading accuracy of the chart (±0.05). B.56 is the bending curve, not B.55.
 *  3. The default: DEFAULT_CASE says TYPED, and a case with no field (an old file) gives exactly the old
 *     result; Kn = Kb = 1 keeps the frozen γ = 5 Au = 72.67 MPa and sphere Au = 47.746652 MPa.
 *  4. The calculator: Appendix B gives exactly the result of typing the same Kn and Kb, for a nozzle, a lug,
 *     a sphere; a pad's two locations each use their own wall; the FE reference leaves the factors out.
 *  5. Limits: a blank, zero or negative radius is refused; r/T outside 0.04–3.5 is warned, inside is not.
 *  6. Files and reports: the choice and the radius belong to the attachment and survive the vessel file;
 *     the reports are byte-identical for typed values with or without the fields, and show the Appendix B
 *     rows otherwise; US units give the same stresses.
 */
import assert from 'node:assert/strict';
import {
  DEFAULT_CASE, EXAMPLE_CASES, WRC_SCF_METHODS, calculateWrc537, calculateWrc537Cases, calculateWrcAttachment, wrcFeReference,
} from '../src/app/wrc/wrc-calc.js';
import {
  APPENDIX_B_RANGE, appendixBBending, appendixBFactors, appendixBTension, resolveScf, scfMethod,
} from '../src/app/wrc/wrc-scf.js';
import { SHELL_KEYS, caseFor, normalizeVessel, splitCase, vesselFile, vesselFromCase, vesselFromFile } from '../src/app/wrc/vessel-model.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`  ok  ${name}`); };
const close = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${label}: ${a} vs ${b}`);
const at = new Date('2026-12-06T00:00:00Z');
const gamma5 = { ...DEFAULT_CASE, ...EXAMPLE_CASES.GAMMA5_ORACLE };
const sphereNozzle = { ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE };
const pad36 = { ...DEFAULT_CASE, ...EXAMPLE_CASES.PAD_36IN };
const lug = { ...DEFAULT_CASE, ...EXAMPLE_CASES.LUG_200X100 };
const strip = (r) => JSON.stringify({ rows: r.rows, governing: r.governing, codeCheck: r.codeCheck });
const appB = (c, r) => ({ ...c, scfMethod: 'APPENDIX_B', filletRadius: r });

// 1. Hand sheet ---------------------------------------------------------------------------------------------------
check('hand sheet: eqs. B.54 and B.56 with h = 2T', () => {
  for (const [r, T] of [[20, 20], [5, 12.7], [1, 25], [60, 19], [0.8, 20]]) {
    const h = 2 * T;
    const Kn = 1 + Math.pow(1 / (5.6 * (r / h)), 0.65);
    const Kb = 1 + Math.pow(1 / (9.4 * (r / h)), 0.80);
    const a = appendixBFactors(r, T);
    close(a.Kn, Kn, 1e-12, `Kn r=${r} T=${T}`);
    close(a.Kb, Kb, 1e-12, `Kb r=${r} T=${T}`);
    assert.equal(a.h, h);
    close(a.rOverT, r / T, 1e-15, 'r/T');
  }
  // r = T: r/h = 0.5, 5.6·0.5 = 2.8, 1/2.8 = 0.357143, ^0.65 = 0.512091; 9.4·0.5 = 4.7, 1/4.7 = 0.212766, ^0.8 = 0.289949.
  const one = appendixBFactors(20, 20);
  close(one.Kn, 1.512091, 1e-6, 'Kn at r/T = 1');
  close(one.Kb, 1.289949, 1e-6, 'Kb at r/T = 1');
  assert.equal(appendixBTension(0.5), one.Kn);
  assert.equal(appendixBBending(0.5), one.Kb);
});

// 2. Figure B-2 ---------------------------------------------------------------------------------------------------
check('Figure B-2: the printed curves, read by eye (±0.05)', () => {
  // Read from the licensed PDF, printed page 176: scale A (r/T 0–3.5) and the expanded scale B (0–0.35).
  for (const [rOverT, tension, bending] of [[1.0, 1.48, 1.30], [3.5, 1.25, 1.11], [0.35, 2.05, 1.68]]) {
    const a = appendixBFactors(rOverT, 1);
    close(a.Kn, tension, 0.05 / tension, `tension at r/T ${rOverT}`);
    close(a.Kb, bending, 0.05 / bending, `bending at r/T ${rOverT}`);
  }
  // Heywood's B.55 (1/(10.74·r/h))^0.85 is lower at small r/h: the app uses B.56, the plotted curve.
  const b55 = 1 + Math.pow(1 / (10.74 * 0.05), 0.85);
  assert.ok(appendixBFactors(0.1, 1).Kb > b55, 'B.56 is the more conservative bending curve at small r/h');
  // The chart's top, 5.0, is reached near r/T = 0.04, where the range starts.
  close(appendixBFactors(APPENDIX_B_RANGE.minimum, 1).Kn, 5.15, 0.01, 'Kn at r/T 0.04');
});

// 3. The default --------------------------------------------------------------------------------------------------
check('the default is TYPED, and an old case (no fields) gives exactly the old result', () => {
  assert.equal(DEFAULT_CASE.scfMethod, 'TYPED');
  assert.equal(DEFAULT_CASE.filletRadius, '');
  assert.equal(scfMethod({}), 'TYPED');
  assert.equal(scfMethod({ scfMethod: 'anything' }), 'TYPED');
  assert.deepEqual(Object.keys(WRC_SCF_METHODS), ['TYPED', 'APPENDIX_B']);
  for (const base of [gamma5, sphereNozzle, pad36, lug]) {
    const old = { ...base };
    delete old.scfMethod;
    delete old.filletRadius;
    const a = calculateWrcAttachment(old);
    const b = calculateWrcAttachment(base);
    assert.equal(JSON.stringify(a.locations.map((l) => strip(l.result))), JSON.stringify(b.locations.map((l) => strip(l.result))));
    assert.deepEqual(a.warnings, b.warnings);
  }
  // A radius typed while the choice is TYPED is ignored.
  assert.equal(strip(calculateWrc537({ ...gamma5, filletRadius: 3 })), strip(calculateWrc537(gamma5)));
});

check('Kn = Kb = 1 keeps the frozen values', () => {
  const r = calculateWrc537(gamma5);
  close(r.rows.find((x) => x.location === 'Au').stressIntensity, 72.67, 5e-5, 'γ = 5 Au');
  assert.deepEqual([r.stressConcentration.Kn, r.stressConcentration.Kb, r.stressConcentration.method], [1, 1, 'TYPED']);
  const s = calculateWrc537(sphereNozzle);
  close(s.rows.find((x) => x.location === 'Au').stressIntensity, 47.746652, 1e-8, 'sphere Au');
});

// 4. The calculator -----------------------------------------------------------------------------------------------
check('Appendix B equals typing the same factors: nozzle, lug, sphere', () => {
  for (const [base, r] of [[gamma5, 20], [lug, 4], [sphereNozzle, 6]]) {
    const b = calculateWrc537(appB(base, r));
    assert.ok(b.ok, 'calculated');
    const T = b.geometry.T;
    const f = appendixBFactors(r, T);
    assert.equal(b.stressConcentration.method, 'APPENDIX_B');
    assert.equal(b.stressConcentration.Kn, f.Kn);
    assert.equal(b.stressConcentration.Kb, f.Kb);
    const typed = calculateWrc537({ ...base, Kn: f.Kn, Kb: f.Kb });
    assert.equal(strip(b), strip(typed));
    assert.ok(b.governing.stressIntensity > calculateWrc537(base).governing.stressIntensity, 'higher than with no factors');
    const note = b.warnings.find((w) => w.startsWith('Kn = '));
    assert.match(note, /from WRC 537 Appendix B \(eqs\. B\.54 and B\.56, Figure B-2\)/);
    assert.match(note, /in both directions/);
    assert.match(note, /brittle materials and fatigue/);
    assert.ok(!b.warnings.some((w) => w.startsWith('User-supplied')), 'not called user-supplied');
  }
  // The γ = 5 case with r = T = 20 mm.
  close(calculateWrc537(appB(gamma5, 20)).governing.stressIntensity, 89.8543, 1e-5, 'γ = 5, r/T = 1');
});

check('a pad: each location uses its own wall', () => {
  const r = calculateWrcAttachment(appB(pad36, 10));
  assert.ok(r.ok);
  const [junction, edge] = r.locations;
  assert.equal(junction.id, 'JUNCTION');
  assert.equal(junction.result.stressConcentration.appendixB.T, 50); // shell 25 + pad 25
  assert.equal(edge.result.stressConcentration.appendixB.T, 25);
  assert.equal(junction.result.stressConcentration.Kn, appendixBFactors(10, 50).Kn);
  assert.equal(edge.result.stressConcentration.Kb, appendixBFactors(10, 25).Kb);
  assert.equal(r.warnings.filter((w) => /Kn = .* from WRC 537 Appendix B/.test(w)).length, 2, 'a note per location');
});

check('the FE reference leaves the factors out', () => {
  const a = wrcFeReference(appB(gamma5, 20));
  const b = wrcFeReference(gamma5);
  assert.equal(strip(a), strip(b));
  assert.equal(a.stressConcentration.method, 'TYPED');
});

// 5. Limits -------------------------------------------------------------------------------------------------------
check('limits: no radius is refused; r/T outside Figure B-2 is warned', () => {
  for (const r of ['', 0, -2, 'x']) {
    const b = calculateWrc537(appB(gamma5, r));
    assert.equal(b.ok, false, `radius ${JSON.stringify(r)}`);
    assert.match(b.reasons[0].text, /fillet radius must be a positive number/);
  }
  assert.deepEqual(resolveScf({ scfMethod: 'APPENDIX_B', filletRadius: 2 }, 20).reasons, []);
  const low = calculateWrc537(appB(gamma5, 0.5)); // r/T 0.025
  assert.ok(low.ok && low.warnings.some((w) => /below 0\.04, off the top of Figure B-2/.test(w)));
  const high = calculateWrc537(appB(gamma5, 80)); // r/T 4
  assert.ok(high.ok && high.warnings.some((w) => /above 3\.5, past the end of Figure B-2/.test(w)));
  for (const r of [0.8, 70]) { // r/T 0.04 and 3.5: the ends are inside
    assert.ok(!calculateWrc537(appB(gamma5, r)).warnings.some((w) => /Figure B-2\. The formulas|off the top/.test(w)), `r = ${r}`);
  }
  // Typed values keep their own rule.
  assert.match(calculateWrc537({ ...gamma5, Kn: 0 }).reasons[0].text, /Kn and Kb must be positive/);
});

// 6. Files and reports --------------------------------------------------------------------------------------------
check('the choice and the radius belong to the attachment and survive the vessel file', () => {
  assert.ok(!SHELL_KEYS.includes('scfMethod') && !SHELL_KEYS.includes('filletRadius'));
  const vessel = vesselFromCase(appB(pad36, 10));
  assert.equal(vessel.attachments[0].scfMethod, 'APPENDIX_B');
  assert.equal(splitCase(caseFor(vessel, 0)).attachment.filletRadius, 10);
  const reopened = vesselFromFile(JSON.parse(JSON.stringify(vesselFile(vessel))));
  assert.equal(caseFor(reopened, 0).scfMethod, 'APPENDIX_B');
  assert.equal(caseFor(reopened, 0).filletRadius, 10);
  const old = JSON.parse(JSON.stringify(vesselFile(vessel)));
  delete old.vessel.attachments[0].scfMethod;
  delete old.vessel.attachments[0].filletRadius;
  assert.equal(scfMethod(caseFor(normalizeVessel(old.vessel), 0)), 'TYPED');
});

check('reports: typed values are byte-identical with or without the fields; Appendix B shows its rows', () => {
  const old = { ...pad36 };
  delete old.scfMethod;
  delete old.filletRadius;
  const html = (c) => buildWrcReportHtml(calculateWrc537Cases(c), { generatedAt: at });
  assert.equal(html(old), html(pad36));
  const b = html(appB(pad36, 10));
  assert.match(b, /Fillet radius between the attachment and the shell \(WRC 537 Figure B-4\)/);
  assert.equal((b.match(/Stress concentration factors from WRC 537 Appendix B/g) ?? []).length, 2, 'one row per location');
  assert.match(b, /r\/T = 0\.200/);
  assert.ok(!/Stress concentration factors, membrane \/ bending/.test(b), 'no typed row');
  assert.match(buildWrcReportHtml(calculateWrc537Cases(appB(sphereNozzle, 6)), { generatedAt: at }), /Stress concentration factors from WRC 537 Appendix B/);
  assert.equal(buildVesselReportHtml(vesselFromCase(old), { generatedAt: at }), buildVesselReportHtml(vesselFromCase(pad36), { generatedAt: at }));
  assert.match(buildVesselReportHtml(vesselFromCase(appB(pad36, 10)), { generatedAt: at }), /Stress concentration factors from WRC 537 Appendix B/);
});

check('US units: the same stresses; the note in inches', () => {
  const si = calculateWrc537(appB(gamma5, 20));
  const us = calculateWrc537({ ...appB(gamma5, 20), units: 'US' });
  assert.deepEqual(us.rows, si.rows);
  assert.match(us.warnings.find((w) => w.startsWith('Kn = ')), /r = 0\.787 in on the wall T = 0\.787 in/);
});

console.log(`wrc Appendix B Kn/Kb: ${passed} checks passed`);
