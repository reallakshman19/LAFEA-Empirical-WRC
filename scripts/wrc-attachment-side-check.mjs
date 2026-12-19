/**
 * The attachment's side of the weld fillet (WRC 537 Appendix B §B.4; src/app/wrc/wrc-attachment-side.js), shown when Kn
 * and Kb come from the fillet radius.
 *
 *  1. The factors: Kn and Kb with h = the attachment's outside diameter, 4.930704293 and 4.562082571 in the published
 *     walkthrough (scripts/wrc-sphere-directions-check.mjs, a 0.25 in. fillet on an 11.5 in. nozzle), and Figure B-2's
 *     curves read by eye.
 *  2. The stress: P/A and M/Z against the section summed over 2000 fibres, not the closed formulas, for a solid bar and
 *     two pipes; a hand sheet; the resultant of both moments found by walking round the section.
 *  3. Where none is given: a thin wall (rm/t above 10), no wall entered, a rectangular footprint, typed factors.
 *  4. It changes nothing else: the result is that of a case without it, on every example; it does not change with the
 *     directions of the loads, the pressure, the shear, the torsion, the pad or the shell; US units.
 *  5. The notes and both reports.
 */
import assert from 'node:assert/strict';
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases, calculateWrcAttachment } from '../src/app/wrc/wrc-calc.js';
import { ATTACHMENT_SIDE_THIN, attachmentSide, attachmentSideNotes } from '../src/app/wrc/wrc-attachment-side.js';
import { caseFor, normalizeCase, vesselFromCase } from '../src/app/wrc/vessel-model.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b) + 1e-12, `${what}: ${a} against ${b}`);
const example = (name, more = {}) => ({ ...DEFAULT_CASE, ...EXAMPLE_CASES[name], scfMethod: 'APPENDIX_B', filletRadius: 10, ...more });
const run = (input) => {
  const r = calculateWrcAttachment(input);
  assert.ok(r.ok, `calculated: ${JSON.stringify(r.reasons)}`);
  return r;
};
const bar = (d, r, more = {}) => ({ scfMethod: 'APPENDIX_B', filletRadius: r, attachmentType: 'TRUNNION', trunnionConstruction: 'SOLID', attachmentOutsideDiameter: d, ...more });
const none = { P: 0, Mc: 0, Ml: 0 };

// 1. The factors.
const guide = attachmentSide({ ...bar(11.5, 0.25), attachmentType: 'ROUND', attachmentThickness: 0.75 }, none);
near(guide.Kn, 4.930704293, 1e-9, 'Kn, the walkthrough\'s nozzle side');
near(guide.Kb, 4.562082571, 1e-9, 'Kb, the walkthrough\'s nozzle side');
for (const [abscissa, tension, bending] of [[0.35, 2.05, 1.69], [1, 1.51, 1.29], [2, 1.33, 1.17], [3.5, 1.23, 1.11]]) {
  const a = attachmentSide(bar(200, 100 * abscissa), none);
  near(a.abscissa, abscissa, 1e-12, 'the abscissa of Figure B-2 is 2r/d');
  assert.ok(Math.abs(a.Kn - tension) < 0.05 && Math.abs(a.Kb - bending) < 0.05, `Figure B-2 at ${abscissa}: ${a.Kn} and ${a.Kb}`);
}

// 2. The stress, from the section summed over fibres.
const section = (d, inside) => {
  // Strips across the diameter: chord width × height, and width × height × distance².
  const n = 2000;
  let A = 0; let I = 0;
  const chord = (R, y) => (Math.abs(y) < R ? 2 * Math.sqrt(R ** 2 - y ** 2) : 0);
  for (let i = 0; i < n; i += 1) {
    const y = -d / 2 + d * (i + 0.5) / n;
    const w = chord(d / 2, y) - chord(inside / 2, y);
    A += w * d / n;
    I += w * y ** 2 * d / n;
  }
  return { A, Z: I / (d / 2) };
};
const loads = { P: -24000, Mc: 3.1e6, Ml: -4.7e6 };
for (const [d, t] of [[168.3, null], [168.3, 18], [273.1, 15]]) {
  const a = attachmentSide(bar(d, 9, t ? { trunnionConstruction: 'HOLLOW', attachmentThickness: t } : {}), loads);
  assert.equal(a.status, 'OK');
  const s = section(d, t ? d - 2 * t : 0);
  near(a.A, s.A, 1e-3, `area, d ${d} t ${t}`);
  near(a.Z, s.Z, 1e-3, `section modulus, d ${d} t ${t}`);
  let bending = 0; let peak = 0;
  for (let i = 0; i < 3600; i += 1) {
    const angle = Math.PI * i / 1800;
    const m = (loads.Mc * Math.cos(angle) + loads.Ml * Math.sin(angle)) / s.Z;
    bending = Math.max(bending, Math.abs(m));
    peak = Math.max(peak, Math.abs(a.Kn * loads.P / s.A + a.Kb * m));
  }
  near(a.bending, bending, 1e-3, 'the bending stress is the highest round the section');
  near(a.peak, peak, 1e-3, 'the peak is the highest round the section, the axial stress and the bending on the side they add');
  near(a.nominal, Math.abs(loads.P) / s.A + bending, 1e-3, 'nominal');
}
// By hand: d 100, r 5: 2r/d 0.1, Kn = 1 + (1/0.28)^0.65 = 3.2875, Kb = 1 + (1/0.47)^0.8 = 2.8295; P 7853.98 N on
// A 7853.98 mm² is 1 MPa; M 98174.8 N·mm on Z 98174.8 mm³ is 1 MPa.
const hand = attachmentSide(bar(100, 5), { P: 7853.9816, Mc: 98174.770, Ml: 0 });
near(hand.axial, 1, 1e-7, 'P/A'); near(hand.bending, 1, 1e-7, 'M/Z');
near(hand.Kn, 1 + Math.exp(0.65 * Math.log(1 / 0.28)), 1e-12, 'Kn'); near(hand.Kb, 1 + Math.exp(0.8 * Math.log(1 / 0.47)), 1e-12, 'Kb');
near(hand.peak, 6.117, 1e-3, 'by hand');
// Through the calculator, in its own load units (N·m).
const head = run(example('HEAD_TRUNNION')).attachmentSide;
near(head.axial, 8000 / (Math.PI * 168.3 ** 2 / 4), 1e-12, 'the head\'s trunnion: P/A');
near(head.bending, Math.hypot(2500e3, 3500e3) / (Math.PI * 168.3 ** 3 / 32), 1e-12, 'and M/Z');

// 3. Where none is given.
const status = (more, name = 'SPHERE_NOZZLE') => run(example(name, more)).attachmentSide;
assert.equal(status({}).status, 'THIN', 'rm/t = 15');
assert.equal(status({}).peak, undefined, 'so no stress');
assert.equal(attachmentSide(bar(210, 8, { trunnionConstruction: 'HOLLOW', attachmentThickness: 10 }), loads).status, 'OK', `rm/t = ${ATTACHMENT_SIDE_THIN} is the limit`);
assert.equal(attachmentSide(bar(210, 8, { trunnionConstruction: 'HOLLOW', attachmentThickness: 9.9 }), loads).status, 'THIN', 'just past it');
for (const attachmentThickness of ['', 0, -3, undefined, 18, 40]) assert.equal(status({ attachmentThickness }, 'GAMMA5_ORACLE').status, 'NO_WALL', `a wall of ${attachmentThickness}`);
assert.equal(status({ attachmentThickness: 8 }, 'GAMMA5_ORACLE').status, 'OK', 'a nozzle on a cylinder with its wall given');
assert.equal(status({ trunnionConstruction: 'SOLID' }, 'GAMMA5_ORACLE').status, 'NO_WALL', 'a nozzle is hollow whatever a trunnion setting left behind says');
assert.deepEqual(status({}, 'LUG_200X100'), { status: 'RECTANGULAR' });
assert.equal('attachmentSide' in run(example('HEAD_TRUNNION', { scfMethod: 'TYPED', Kn: 2, Kb: 2 })), false, 'typed factors');
assert.equal(calculateWrcAttachment(example('HEAD_TRUNNION', { filletRadius: '' })).attachmentSide, undefined, 'no radius');
assert.equal(calculateWrcAttachment(example('HEAD_TRUNNION', { attachmentOutsideDiameter: 1500 })).attachmentSide, undefined, 'a refused case');

// 4. Nothing else changes, and what does not change it.
const without = ({ attachmentSide: side, input, ...rest }) => { assert.ok(input); return { side, rest }; };
for (const name of ['GAMMA5_ORACLE', 'TRUNNION_10IN', 'PAD_36IN']) {
  const a = without(run(example(name, { allowableS: 100, attachmentThickness: '' })));
  const b = without(run(example(name, { allowableS: 100, attachmentThickness: name === 'GAMMA5_ORACLE' ? 8 : 15 })));
  assert.ok(a.side && b.side && a.side.status !== b.side.status, `${name}: the wall changes this result`);
  const strip = (r) => JSON.stringify(r, (key, value) => (key === 'input' || key === 'warnings' ? undefined : value));
  assert.equal(strip(a.rest), strip(b.rest), `${name}: and no other`);
}
const base = run(example('HEAD_TRUNNION')).attachmentSide;
for (const more of [{ designPressure: 1 }, { loadDirections: 'WORST', designPressure: 0.5 }, { maximumCurves: 'MAXIMUM' }, { shearCheck: 'ON', allowableS: 100 }, { shellThickness: 20 },
  { padOutsideDiameter: 300, padThickness: 16 }, { loads: { ...EXAMPLE_CASES.HEAD_TRUNNION.loads, Vc: 9e4, Vl: 0, Mt: 5e3 } },
  { loads: Object.fromEntries(Object.entries(EXAMPLE_CASES.HEAD_TRUNNION.loads).map(([k, v]) => [k, k === 'Mc' ? v : -v])) }]) {
  assert.deepEqual(run(example('HEAD_TRUNNION', more)).attachmentSide, base, `${JSON.stringify(more)} leaves it as it was`);
}
const saved = (input) => { const { loads: own, ...shared } = input; return normalizeCase(JSON.parse(JSON.stringify({ ...shared, loadCases: [{ name: 'A', loads: own }], activeCase: 0 }))); };
const us = caseFor(vesselFromCase({ ...saved(example('HEAD_TRUNNION')), units: 'US' }));
near(run({ ...us, loads: us.loadCases[0].loads }).attachmentSide.peak, base.peak, 1e-6, 'US units');

// 5. The notes and the reports.
const fmt = (v, n) => v.toFixed(n);
const notes = (a) => attachmentSideNotes(a, { fmt, noun: 'nozzle' }).join(' ');
assert.match(notes(status({})), /No stress is given: the nozzle's wall is thin \(rm\/t = 15\.0, above 10\).*judgement/u);
assert.match(notes(status({ attachmentThickness: '' }, 'GAMMA5_ORACLE')), /Enter the nozzle's wall thickness/u);
assert.match(notes(status({}, 'LUG_200X100')), /footprint as entered includes the weld legs/u);
assert.match(notes(status({ attachmentThickness: 20 })), /no limit here and is not in the code check.*only for a nozzle that is thick.*rm\/t = 7\.3/u);
assert.doesNotMatch(notes(base), /thick in relation|Figure B-2/u, 'a solid bar inside the figure needs neither caution');
assert.match(notes(attachmentSide(bar(200, 3), loads)), /2r\/d = 0\.030 is below 0\.04/u);
assert.match(notes(attachmentSide(bar(20, 40), loads)), /2r\/d = 4\.000 is above 3\.5/u);

// The older lines that say the attachment's stresses are not calculated name the exception, and only when there is one.
const exception = /not calculated, apart from the peak in it at the weld fillet/u;
for (const name of ['TRUNNION_10IN', 'HEAD_TRUNNION']) {
  assert.match(run(example(name, { attachmentThickness: 15 })).warnings.join(' '), exception, name);
  assert.doesNotMatch(run(example(name, { scfMethod: 'TYPED' })).warnings.join(' '), exception, name);
}
assert.doesNotMatch(run(example('TRUNNION_10IN')).warnings.join(' '), exception, 'no wall, no stress, no exception');

const batch = (input) => calculateWrc537Cases(saved(input));
const report = buildWrcReportHtml(batch(example('HEAD_TRUNNION')));
assert.match(report, /data-role="report-attachment-side"/u);
assert.match(report, /not calculated \(§3\.5\.1\), apart from the peak in it/u, 'the limitations agree');
assert.match(buildWrcReportHtml(batch(example('TRUNNION_10IN', { attachmentThickness: 15 }))), /or its weld are not calculated, apart from the peak in it/u, 'on a cylinder too');
assert.ok(report.includes(`<b>${base.peak.toFixed(3)}</b>`), 'the report gives the peak');
assert.ok(report.includes(`${base.Kn.toFixed(3)} / ${base.Kb.toFixed(3)}`), 'and the factors');
const thin = buildWrcReportHtml(batch(example('SPHERE_NOZZLE')));
assert.match(thin, /No stress is given: the nozzle/u);
assert.doesNotMatch(thin, /Peak stress at the fillet/u);
assert.doesNotMatch(buildWrcReportHtml(batch(example('HEAD_TRUNNION', { scfMethod: 'TYPED' }))), /attachment-side/u, 'nothing with typed factors');
assert.match(buildVesselReportHtml(vesselFromCase(saved(example('HEAD_TRUNNION')))), /report-attachment-side/u, 'the vessel report too');

console.log('PASS wrc-attachment-side: Kn and Kb on the attachment\'s diameter equal the published walkthrough\'s 4.931 and 4.562 and Figure B-2; P/A and M/Z equal the section summed over fibres, the peak the highest round it; none for a thin wall, no wall or a lug; no other result changes; notes and reports');
