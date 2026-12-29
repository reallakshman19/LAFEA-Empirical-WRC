/**
 * The check of the nozzle's or trunnion's own wall (src/app/wrc/wrc-nozzle-wall.js), on when it has an allowable of its own.
 *
 *  1. The section: A, Z, J and the highest transverse shear against strips and rings summed, not the closed formulas.
 *  2. The pressure: the mean hoop stress by cutting the pipe in half, its end pull by the force on the bore, Lamé's
 *     radial stress averaged through the wall.
 *  3. The stress intensity: against the largest shear found by turning a cut plane through the 3-D stress; and the value is
 *     never below the true one walked round the wall at the inside and outside.
 *  4. A hand sheet, with the sign of P, the direction option, the load type and k.
 *  5. It changes nothing when off, nor the shell's numbers when on; a FAIL of either fails the attachment; a check that
 *     is asked for and cannot be made stops the result, so it never reads as a pass.
 *  7. The attachment's own corrosion allowance: a corroded wall typed as such, and the as-built one with its allowance, give the
 *     same everywhere the wall is used; blank changes nothing and says so while the shell corrodes; what cannot be is refused.
 *  6. The limits search, the list of attachments, the CSV, files, units and both reports.
 */
import assert from 'node:assert/strict';
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases, calculateWrcAttachment, wrcFeReference } from '../src/app/wrc/wrc-calc.js';
import { attachmentExceptions, nozzleWall, nozzleWallProblem, uncorrodedText, wallIntensity, wallPressure, wallSection } from '../src/app/wrc/wrc-nozzle-wall.js';
import { scaleLimit, thicknessToPass } from '../src/app/wrc/allowable-loads.js';
import { caseFor, normalizeCase, vesselFromCase } from '../src/app/wrc/vessel-model.js';
import { attachmentSide } from '../src/app/wrc/wrc-attachment-side.js';
import { wrcFieldStates } from '../src/app/wrc/wrc-inputs.js';
import { weldRunModel } from '../src/app/wrc/wrc-weld-run.js';
import { convertCaseUnits } from '../src/app/wrc/wrc-units.js';
import { vesselSummaryCsv } from '../src/app/project/csv-export.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b) + 1e-12, `${what}: ${a} against ${b}`);
const ok = (input) => {
  const r = calculateWrcAttachment(input);
  assert.ok(r.ok, `calculated: ${JSON.stringify(r.reasons)}`);
  return r;
};
const none = { P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 };
const pipe = { attachmentType: 'ROUND', attachmentOutsideDiameter: 168.3, attachmentThickness: 7.11, allowableS: 138, nozzleAllowable: 118 };

// 1. The section.
for (const [d, t] of [[168.3, 7.11], [168.3, 40], [273.1, 15], [100, null]]) {
  const s = wallSection(d, t);
  const ro = d / 2; const ri = t === null ? 0 : ro - t;
  const n = 20000;
  const chord = (R, y) => (Math.abs(y) < R ? 2 * Math.sqrt(R ** 2 - y ** 2) : 0);
  let A = 0; let I = 0; let Q = 0; let J = 0;
  for (let i = 0; i < n; i += 1) {
    const y = -ro + d * (i + 0.5) / n;
    const dA = (chord(ro, y) - chord(ri, y)) * d / n;
    A += dA; I += dA * y ** 2; if (y > 0) Q += dA * y;
    const r = ri + (ro - ri) * (i + 0.5) / n;
    J += 2 * Math.PI * r ** 3 * (ro - ri) / n;
  }
  near(s.A, A, 1e-5, `A, ${d} × ${t}`);
  near(s.Z, I / ro, 1e-5, `Z, ${d} × ${t}`);
  near(s.J, J, 1e-5, `J, ${d} × ${t}`);
  // V·Q/(I·b) on the diameter, b the metal cut there.
  near(s.shearFactor / s.A, Q / (I * 2 * (ro - ri)), 1e-5, `the highest shear, ${d} × ${t}`);
}
near(wallSection(100).shearFactor, 4 / 3, 1e-12, 'a solid bar');
near(wallSection(1000, 0.01).shearFactor, 2, 1e-4, 'a thin pipe');

// 2. The pressure.
for (const [p, d, t] of [[5, 168.3, 7.11], [12, 168.3, 30], [-3, 168.3, 7.11]]) {
  const s = wallSection(d, t);
  const { around, through, pull } = wallPressure(s, p);
  const side = p > 0 ? s.ri : s.ro;
  near(around * 2 * t, p * 2 * side, 1e-12, 'half the pipe in balance');
  near(pull * s.A, p * Math.PI * side ** 2, 1e-12, 'the end pull');
  // Lamé's radial stress, averaged over the wall: near half the pressure, and never past it on the safe side.
  let mean = 0;
  for (let i = 0; i < 2000; i += 1) {
    const r = s.ri + t * (i + 0.5) / 2000;
    const [pi, po] = p > 0 ? [p, 0] : [0, -p];
    mean += ((pi * s.ri ** 2 - po * s.ro ** 2) / (s.ro ** 2 - s.ri ** 2) - (pi - po) * s.ri ** 2 * s.ro ** 2 / ((s.ro ** 2 - s.ri ** 2) * r ** 2)) / 2000;
  }
  assert.ok(Math.abs(through - mean) < 0.12 * Math.abs(p), `through the wall: ${through} against ${mean}`);
}
assert.deepEqual(wallPressure(wallSection(100), 5), { around: 0, through: 0, pull: 0 }, 'a solid bar holds no pressure');

// 3. The stress intensity: twice the largest shear on any cut plane.
const largestShear = (along, around, tau, through) => {
  let best = 0;
  for (let a = 0; a <= 180; a += 1) {
    for (let b = 0; b < 360; b += 1) {
      const [u, v] = [a * Math.PI / 180, b * Math.PI / 180];
      const n = [Math.sin(u) * Math.cos(v), Math.sin(u) * Math.sin(v), Math.cos(u)];
      const T = [along * n[0] + tau * n[1], tau * n[0] + around * n[1], through * n[2]];
      const normal = T[0] * n[0] + T[1] * n[1] + T[2] * n[2];
      best = Math.max(best, T[0] ** 2 + T[1] ** 2 + T[2] ** 2 - normal ** 2);
    }
  }
  return 2 * Math.sqrt(Math.max(best, 0));
};
for (const s of [[80, 40, 20, -5], [-60, 35, 10, -3], [50, 48, 2, -2], [-30, -70, 5, -1], [100, 0, 0, 0], [0, 0, 30, 0]]) {
  near(wallIntensity(...s), largestShear(...s), 1e-3, `stress intensity of ${s}`);
}
const heavy = { P: -24000, Vc: 9000, Vl: -14000, Mc: 3.1e6, Ml: -4.7e6, Mt: 2.2e6 };
for (const p of [0, 6]) {
  const w = nozzleWall({ ...pipe, designPressure: p }, heavy);
  const { ro, ri, A, Z, J, shearFactor } = w.section;
  let walked = 0;
  for (let a = 0; a < 720; a += 1) {
    const x = a * Math.PI / 360;
    for (const r of [ri, ro]) {
      for (const pull of [0, w.pressure.pull]) {
        // Beam stresses at that point; the shear of each force is highest on the diameter square to it.
        const along = -heavy.P / A + (heavy.Ml * Math.cos(x) + heavy.Mc * Math.sin(x)) * r / (Z * ro) + pull;
        const tau = shearFactor * (heavy.Vl * Math.sin(x) - heavy.Vc * Math.cos(x)) / A + heavy.Mt * r / J;
        walked = Math.max(walked, wallIntensity(along, w.pressure.around, tau, w.pressure.through));
      }
    }
  }
  assert.ok(w.item.value >= walked, `never below the stress walked round the wall: ${w.item.value} against ${walked}`);
  assert.ok(w.item.value < 1.2 * walked, `and not far above it: ${w.item.value} against ${walked}`);
}

// 4. A hand sheet: 6 in. schedule 40, A = 3600.6 mm², Z = 139280 mm³, r0 = 84.15 mm, J = 2·Z·r0.
const sheet = nozzleWall(pipe, heavy);
near(sheet.section.A, 3600.6, 1e-4, 'A by hand');
near(sheet.section.Z, 139280, 1e-3, 'Z by hand');
near(sheet.axial, 24000 / 3600.6, 1e-3, 'a pull (P negative) is tension');
near(sheet.bending, Math.sqrt(3.1 ** 2 + 4.7 ** 2) * 1e6 / 139280, 1e-3, 'M/Z by hand');
near(sheet.torsion, 2.2e6 / (2 * 139280), 1e-3, 'MT·r0/J by hand');
near(sheet.shear, 1.9985 * Math.sqrt(9000 ** 2 + 14000 ** 2) / 3600.6, 1e-3, 'the shear by hand');
near(sheet.item.value, Math.sqrt((sheet.axial + sheet.bending) ** 2 + 4 * (sheet.shear + sheet.torsion) ** 2), 1e-9, 'no pressure: √(σ² + 4τ²)');
assert.equal(sheet.item.limit, 118, 'S of the nozzle, not of the shell');
// The direction of P matters only with pressure: a push takes the end pull away and adds to the hoop side.
const withP = (P, more = {}) => nozzleWall({ ...pipe, designPressure: 9, ...more }, { ...none, P, Ml: 1e6 }).item.value;
assert.ok(withP(2e5) > withP(-1e4), 'a push with pressure');
assert.notEqual(withP(1e5), withP(-1e5));
near(withP(1e5, { loadDirections: 'WORST' }), Math.max(withP(1e5), withP(-1e5)), 1e-12, 'every direction: the worse of both');
near(withP(-1e5, { loadDirections: 'WORST' }), Math.max(withP(1e5), withP(-1e5)), 1e-12, 'whichever way it was entered');
for (const signs of [[1, 1, 1, 1, 1], [-1, 1, -1, 1, -1], [-1, -1, -1, -1, 1]]) {
  const turned = { P: heavy.P, ...Object.fromEntries(['Vc', 'Vl', 'Mc', 'Ml', 'Mt'].map((k, i) => [k, signs[i] * heavy[k]])) };
  near(nozzleWall({ ...pipe, designPressure: 4 }, turned).item.value, nozzleWall({ ...pipe, designPressure: 4 }, heavy).item.value, 1e-12, 'the other loads\' signs do not matter');
}
// The load type: k on an occasional case only.
for (const [loadType, k, limit] of [['', 1.5, 118], ['SUSTAINED', 1.5, 118], ['OPERATING', 1.5, 118], ['OCCASIONAL', '', 118], ['OCCASIONAL', 1.2, 1.2 * 118], ['OCCASIONAL', 1.33, 1.33 * 118]]) {
  near(nozzleWall({ ...pipe, loadType, occasionalFactor: k }, heavy).item.limit, limit, 1e-12, `the limit, ${loadType || 'no type'}`);
}
// A trunnion: no pressure; solid without a thickness; a pipe trunnion with one.
const bar = { ...pipe, attachmentType: 'TRUNNION', trunnionConstruction: 'SOLID', attachmentThickness: '', designPressure: 9 };
assert.deepEqual(nozzleWall(bar, heavy).pressure, { around: 0, through: 0, pull: 0 });
near(nozzleWall(bar, heavy).section.A, Math.PI * 84.15 ** 2, 1e-12, 'a solid trunnion');
const tube = nozzleWall({ ...bar, trunnionConstruction: 'HOLLOW', attachmentThickness: 7.11 }, heavy);
near(tube.item.value, sheet.item.value, 1e-12, 'a pipe trunnion is the pipe without its pressure');
assert.equal(tube.pressure.around, 0);

// 5. Nothing changes when it is off; the shell's numbers do not change when it is on.
const strip = (r) => {
  const out = JSON.parse(JSON.stringify(r));
  delete out.input; delete out.nozzleWall; delete out.codeCheck; delete out.warnings;
  for (const l of out.locations) delete l.result.input;
  return out;
};
let checkedExamples = 0;
for (const [name, more] of Object.entries(EXAMPLE_CASES)) {
  const base = { ...DEFAULT_CASE, ...more, allowableS: 138, attachmentThickness: more.attachmentThickness || 10 };
  const off = ok(base);
  assert.equal(off.nozzleWall, undefined, `${name}: off with no allowable of its own`);
  assert.equal(off.codeCheck.wall, undefined);
  const missing = { ...base };
  delete missing.nozzleAllowable;
  assert.deepEqual(ok(missing).codeCheck, off.codeCheck, `${name}: a file from before it`);
  const on = ok({ ...base, nozzleAllowable: 118 });
  assert.deepEqual(strip(on), strip(off), `${name}: the shell's numbers are the same`);
  if (base.attachmentType === 'RECTANGULAR') {
    assert.equal(on.nozzleWall, undefined, 'a lug has no such check');
    assert.deepEqual(on.codeCheck, off.codeCheck);
  } else {
    assert.equal(on.nozzleWall.status, 'OK');
    assert.equal(on.codeCheck.pass, off.codeCheck.pass && on.nozzleWall.item.pass, `${name}: both must pass`);
    near(on.codeCheck.worst.ratio, Math.max(off.codeCheck.worst.ratio, on.nozzleWall.item.ratio), 1e-12, `${name}: the worse ratio`);
    checkedExamples += 1;
  }
}
assert.equal(checkedExamples, 6);
const round = { ...DEFAULT_CASE, allowableS: 138, designPressure: 1, attachmentThickness: 8.18 };
const pass = ok({ ...round, nozzleAllowable: 118 });
assert.ok(pass.codeCheck.pass && pass.nozzleWall.item.pass);
const fail = ok({ ...round, nozzleAllowable: 5 });
assert.ok(!fail.codeCheck.pass && !fail.nozzleWall.item.pass, 'a failing wall fails the attachment');
assert.equal(fail.codeCheck.worst.id, 'WALL');
assert.ok(fail.locations.every((l) => l.result.codeCheck.pass), 'while the shell passes');
assert.ok(!ok({ ...round, allowableS: 20, nozzleAllowable: 118 }).codeCheck.pass, 'a failing shell still fails it');
// The loads are in the case's own units.
const base = ok({ ...round, nozzleAllowable: 118 }).nozzleWall;
near(base.bending, Math.hypot(DEFAULT_CASE.loads.Mc, DEFAULT_CASE.loads.Ml) * 1000 / base.section.Z, 1e-12, 'moments typed in N·m');
// Asked for and not possible: no result, with the reason.
for (const [more, words] of [[{ attachmentThickness: '' }, /wall thickness/u], [{ attachmentThickness: 200 }, /wall thickness/u], [{ nozzleAllowable: 0 }, /above 0/u], [{ nozzleAllowable: -5 }, /above 0/u], [{ nozzleAllowable: 'x' }, /above 0/u]]) {
  const r = calculateWrcAttachment({ ...round, nozzleAllowable: 118, ...more });
  assert.ok(!r.ok && r.codeCheck === null && words.test(r.reasons[0].text), JSON.stringify(more));
}
assert.equal(nozzleWallProblem({ ...round, attachmentThickness: '' }), '', 'not asked for: nothing is needed');
assert.equal(nozzleWallProblem({ ...bar }), '', 'a solid trunnion needs no thickness');
assert.ok(nozzleWallProblem({ ...bar, trunnionConstruction: 'HOLLOW' }), 'a pipe trunnion does');
// Without the shell's S there is no code check, and it says so.
const noS = ok({ ...round, allowableS: '', nozzleAllowable: 118 });
assert.equal(noS.codeCheck, null);
assert.equal(noS.nozzleWall?.status, 'NO_S');
// The FE cross-check stands for the shell only, whatever is missing for the wall.
assert.equal(wrcFeReference({ ...round, attachmentThickness: '', nozzleAllowable: 118 }).feMode, wrcFeReference(round).feMode);
// The notes that say the trunnion's stresses are not calculated, and §3.5.1's.
const ball = ok({ ...DEFAULT_CASE, ...EXAMPLE_CASES.HEAD_TRUNNION, attachmentThickness: 10, allowableS: 138, nozzleAllowable: 118 });
assert.ok(ball.warnings.some((w) => w.endsWith('not calculated, apart from the section check of the trunnion\'s own wall.')), JSON.stringify(ball.warnings));
const sphere = { ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE, allowableS: 138 };
assert.ok(ok(sphere).warnings.some((w) => w.includes('§3.5.1: only the shell is checked.')));
assert.ok(!ok({ ...sphere, nozzleAllowable: 118 }).warnings.some((w) => w.includes('only the shell is checked')));
assert.equal(attachmentExceptions({ status: 'OK' }, { status: 'OK', noun: 'nozzle' }), ', apart from the peak in it at the weld fillet (Appendix B §B.4) and the section check of the nozzle\'s own wall');
assert.equal(attachmentExceptions(null, { status: 'NO_S', noun: 'nozzle' }), '');

// 6. The limits search: the factor found puts the wall at its limit, and no thicker shell or pad helps a failing wall.
const strong = { ...round, shellThickness: 40, attachmentThickness: 3, nozzleAllowable: 118 };
const limit = scaleLimit(strong, strong.loads);
assert.equal(limit.status, 'OK');
assert.equal(limit.worst.id, 'WALL');
const at = (k) => ok({ ...strong, loads: Object.fromEntries(Object.entries(strong.loads).map(([key, v]) => [key, k * v])) }).codeCheck;
assert.ok(at(limit.factor).pass && !at(limit.factor * 1.001).pass);
near(at(limit.factor).worst.ratio, 1, 1e-3, 'the wall is at its limit there');
assert.deepEqual(thicknessToPass({ ...round, nozzleAllowable: 5 }, 'shellThickness'), { status: 'WALL' });
assert.equal(thicknessToPass({ ...round, nozzleAllowable: 118 }, 'shellThickness').status, 'PASSES');
// Load cases, the list, the CSV, files and units.
const cases = { ...round, nozzleAllowable: 40, loadCases: [{ name: 'small', loads: none }, { name: 'big', loads: { ...DEFAULT_CASE.loads, Ml: 9000 } }] };
const batch = calculateWrc537Cases(cases);
assert.equal(batch.codeCheck.pass, false);
assert.equal(batch.codeCheck.worstCase, 'big');
const vessel = vesselFromCase(cases);
assert.equal(vessel.attachments[0].nozzleAllowable, 40, 'it belongs to the attachment, not to the shell');
assert.equal(caseFor(vessel).nozzleAllowable, 40);
assert.equal(normalizeCase({}).nozzleAllowable, '');
assert.match(vesselSummaryCsv(vessel), /FAIL/u);
assert.doesNotMatch(vesselSummaryCsv(vesselFromCase({ ...cases, nozzleAllowable: '' })), /FAIL/u);
const us = convertCaseUnits(normalizeCase(cases), 'US');
near(calculateWrc537Cases(us).cases[1].result.nozzleWall.item.value, batch.cases[1].result.nozzleWall.item.value, 1e-9, 'US units');
// Both reports.
const text = (html) => html.replace(/<[^>]+>/gu, ' ').replace(/&#39;/gu, '\'').replace(/\s+/gu, ' ');
const report = text(buildWrcReportHtml(batch));
const big = batch.cases[1].result.nozzleWall;
assert.match(report, /Own wall of the nozzle/u);
assert.ok(report.includes(big.item.value.toFixed(3)), 'the report gives the stress');
assert.match(report, /Own wall of the nozzle: FAIL/u);
assert.match(report, /Stress in the nozzle's own wall — /u);
assert.match(report, /the extra local bending right at the joint/u);
assert.match(report, /not calculated, apart from the section check of the nozzle's own wall\./u);
assert.doesNotMatch(report, /all cases pass/u);
assert.match(text(buildVesselReportHtml(vessel)), /Own wall of the nozzle: FAIL/u);
assert.match(text(buildWrcReportHtml(calculateWrc537Cases({ ...cases, allowableS: '' }))), /Not checked: enter the shell's allowable stress S too/u);
const plain = text(buildWrcReportHtml(calculateWrc537Cases({ ...cases, nozzleAllowable: '' })));
assert.doesNotMatch(plain, /wall of the nozzle|nozzle's own wall/u, 'an older report is unchanged');

// 7. The corrosion allowance of the attachment's own wall.
// The tab 1 review's case 1A (docs/WRC-TAB1-REVIEW.md): NPS 8 Sch 40 on a 1219 × 16 shell, 3 mm corrosion, 380 × 10 pad, 15 bar.
const mm = (v) => `${v.toFixed(2)} mm`;
const reviewed = {
  ...DEFAULT_CASE, shellOutsideDiameter: 1219, shellThickness: 16, corrosionAllowance: 3, attachmentThickness: 8.18, padOutsideDiameter: 380, padThickness: 10,
  designPressure: 1.5, allowableS: 138, nozzleAllowable: 137.88, forceUnit: 'kN', momentUnit: 'kN·m',
};
const heaviest = { P: -20, Vc: 10, Vl: 12, Mc: 13, Ml: 16, Mt: 7 };
const before = ok({ ...reviewed, loads: heaviest });
const w0 = before.nozzleWall;
near(w0.t, 8.18, 1e-12, 'blank: the wall as typed');
assert.equal(w0.uncorroded?.shell, 3, 'and it is said');
const after = ok({ ...reviewed, attachmentCorrosion: 3, loads: heaviest });
near(after.nozzleWall.t, 5.18, 1e-12, '8.18 less 3');
assert.equal(after.nozzleWall.uncorroded, undefined);
near(after.nozzleWall.item.value, w0.uncorroded.item.value, 1e-12, 'what was announced is what comes');
// By hand: Z = π(ro⁴ − ri⁴)/(4·ro) with ro = 109.55 and ri = 104.37.
near(after.nozzleWall.bending, Math.hypot(13, 16) * 1e6 / (Math.PI * (109.55 ** 4 - 104.37 ** 4) / (4 * 109.55)), 1e-9, 'M/Z on the corroded wall');
// Its three load cases, before and after: the review's own-wall figures (56.28, 83.36, 97.01 MPa), then with 3 mm taken off.
const table = (attachmentCorrosion, occasionalFactor = 1.2) => calculateWrc537Cases({ ...reviewed, attachmentCorrosion, occasionalFactor, loadCases: [
  { name: 'Sustained', loadType: 'SUSTAINED', loads: { P: -12, Vl: 6, Vc: 4, Ml: 8, Mc: 6, Mt: 4 } },
  { name: 'Operating', loadType: 'OPERATING', loads: { P: -18, Vl: 9, Vc: 7, Ml: 14, Mc: 10, Mt: 6 } },
  { name: 'Occasional', loadType: 'OCCASIONAL', loads: heaviest }] }).cases.map((c) => c.result.nozzleWall.item);
assert.deepEqual(table('').map((x) => [x.value.toFixed(2), x.ratio.toFixed(2)]), [['56.28', '0.41'], ['83.36', '0.60'], ['97.01', '0.59']]);
assert.deepEqual(table(3).map((x) => [x.value.toFixed(2), x.ratio.toFixed(2)]), [['87.18', '0.63'], ['128.21', '0.93'], ['148.93', '0.90']]);
assert.deepEqual([table('', 1), table(3, 1)].map((t) => t.map((x) => x.ratio.toFixed(2))), [['0.41', '0.60', '0.70'], ['0.63', '0.93', '1.08']], 'the same with k = 1, the app\'s own since 2026-12-29');
assert.deepEqual(after.locations.map((l) => l.result.rows), before.locations.map((l) => l.result.rows), 'the shell of a cylinder is not touched');
assert.match(uncorrodedText(w0, mm), /^The nozzle's wall is checked at its full 8\.18 mm: no corrosion allowance is entered for it, while the shell's is 3\.00 mm\. With that taken off it too, its ratio would be \d\.\d\d \((passes|FAILS)\), not \d\.\d\d\.$/u);
assert.equal(uncorrodedText(after.nozzleWall, mm), '');
// The corroded wall typed as such gives the same, wherever the wall is used.
const both = (more, read) => {
  const loads = { P: -20000, Vc: 8000, Vl: 12000, Mc: 13e6, Ml: 9e6, Mt: 5e6 };
  const asBuilt = { ...reviewed, attachmentThickness: 18.18, ...more, attachmentCorrosion: 3 };
  const corroded = { ...asBuilt, attachmentThickness: 15.18, attachmentCorrosion: 0 };
  const thick = { ...asBuilt, attachmentCorrosion: 0 };
  assert.ok(read(asBuilt, loads) !== undefined);
  assert.deepEqual(read(asBuilt, loads), read(corroded, loads));
  assert.notDeepEqual(read(asBuilt, loads), read(thick, loads));
};
both({}, (c, loads) => nozzleWall(c, loads).item);
both({ scfMethod: 'APPENDIX_B', filletRadius: 8 }, (c, loads) => attachmentSide(c, loads).peak);
both({ weldLeg: 8 }, (c) => weldRunModel(c).input?.trunnionWall);
const ballOf = (more) => { const l = ok({ ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE, ...more }).locations[0].result; return [l.geometry.t, l.geometry.nozzleGamma, l.geometry.nozzleTau, l.rows]; };
assert.deepEqual(ballOf({ attachmentThickness: 13, attachmentCorrosion: 3 }), ballOf({ attachmentThickness: 10 }), 'the sphere charts read the corroded wall');
// Blank, or a file from before it, changes nothing; 0 is an answer and is not asked about.
const older = { ...reviewed, loads: heaviest };
delete older.attachmentCorrosion;
assert.deepEqual(ok(older).codeCheck, before.codeCheck);
const zero = ok({ ...reviewed, attachmentCorrosion: 0, loads: heaviest });
assert.deepEqual(zero.codeCheck, before.codeCheck);
assert.equal(zero.nozzleWall.uncorroded, undefined, '0: it does not corrode');
assert.equal(ok({ ...reviewed, corrosionAllowance: 0, loads: heaviest }).nozzleWall.uncorroded, undefined, 'nothing corrodes');
assert.equal(nozzleWall({ ...bar, corrosionAllowance: 3 }, heavy).uncorroded, undefined, 'a solid trunnion has no wall');
assert.equal(nozzleWall({ ...pipe, attachmentThickness: 3, corrosionAllowance: 3 }, heavy).uncorroded.item, null, 'no wall would be left');
for (const [more, words] of [[{ attachmentCorrosion: -1 }, /zero or positive/u], [{ attachmentCorrosion: 'x' }, /zero or positive/u], [{ attachmentCorrosion: 8.18 }, /less than its wall/u], [{ attachmentCorrosion: 9 }, /less than its wall/u]]) {
  const r = calculateWrcAttachment({ ...reviewed, loads: heaviest, ...more });
  assert.ok(!r.ok && words.test(r.reasons[0].text), JSON.stringify(more));
  const s = calculateWrcAttachment({ ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE, attachmentThickness: 8.18, ...more });
  assert.ok(!s.ok && s.reasons.some((x) => words.test(x.text)), `on a sphere: ${JSON.stringify(more)}`);
}
// Its line on the form, and both ways in the report.
const line = (more) => wrcFieldStates(normalizeCase({ ...reviewed, ...more })).attachmentCorrosion.text;
assert.equal(line({}), 'Blank: nothing is taken off this wall; the shell\'s is 3 mm');
assert.equal(line({ attachmentCorrosion: 3 }), 'Source: The same as the shell\'s allowance');
assert.equal(line({ attachmentCorrosion: 1.5 }), 'Source: Typed; the shell\'s is 3 mm');
const reportOf = (more) => text(buildWrcReportHtml(calculateWrc537Cases({ ...reviewed, ...more, loadCases: [{ name: 'Occasional', loads: heaviest, loadType: 'OCCASIONAL' }] })));
assert.match(reportOf({}), /checked at its full 8\.18 mm: no corrosion allowance is entered for it/u);
assert.match(reportOf({ attachmentCorrosion: 3 }), /8\.18 − 3\.00/u);
assert.doesNotMatch(reportOf({ attachmentCorrosion: 3 }), /checked at its full/u);

console.log('wrc-nozzle-wall: section, pressure and stress intensity against independent sums, a hand sheet, 6 examples, limits, files and reports: PASS');
