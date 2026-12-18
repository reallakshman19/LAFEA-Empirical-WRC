/**
 * The ellipsoidal head's radius helper (wrc-sphere-calc.js ellipsoidalHeadRadius, headRadiusFromInput, headRadiusNotes).
 *
 *  1. ASME VIII-2 4.3.7.1's equivalent crown radius L = D·(0.44·k + 0.02), k = D/(2h): 0.9·D for a 2:1 head (as the
 *     published WRC 537 hemispherical-nozzle walkthrough of January 2025 says too), its knuckle radius D·(0.5/k − 0.08),
 *     and its range, k from 1.7 to 2.2, outside which L is refused.
 *  2. Where the crown ends, checked by geometry: the point on the line through the two centres is L from the crown's
 *     centre and r from the knuckle's, with the knuckle tangent to the shell at the tangent line.
 *  3. The true ellipsoid's two radii at the attachment's centre, against the parametric ellipse (curvature and the
 *     normal's length to the axis), to 1e-9, at seven offsets and three head shapes.
 *  4. Through the calculator and the report: the note and the report row only when L is the radius in use, the
 *     knuckle warning only past the crown, Rm = L + CA + T/2, nothing for other shells, the examples unchanged.
 */
import assert from 'node:assert/strict';
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases, ellipsoidalHeadRadius, headRadiusFromInput } from '../src/app/wrc/wrc-calc.js';
import { deriveSphereGeometry } from '../src/app/wrc/wrc-sphere-calc.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} against ${b}`);

// 1. ASME VIII-2 4.3.7.1.
for (const D of [1000, 2400, 3657.6]) {
  const two = ellipsoidalHeadRadius({ D });
  near(two.h, D / 4, 1e-15, '2:1 when h is not given');
  near(two.k, 2, 1e-15, 'k of a 2:1 head');
  near(two.L, 0.9 * D, 1e-12, 'L = 0.9·D for a 2:1 head');
  near(two.r, 0.17 * D, 1e-12, 'knuckle radius 0.17·D for a 2:1 head');
  assert.ok(two.inRange && two.inCrown && two.problems.length === 0);
}
const hk = (k) => ellipsoidalHeadRadius({ D: 2000, h: 2000 / (2 * k) });
near(hk(1.7).L, 2000 * (0.44 * 1.7 + 0.02), 1e-12, 'L at k = 1.7');
near(hk(2.2).r, 2000 * (0.5 / 2.2 - 0.08), 1e-12, 'r at k = 2.2');
assert.ok(hk(1.7).inRange && hk(2.2).inRange, 'the ends of the range are in it');
for (const k of [1.69, 2.21, 1]) {
  const out = hk(k);
  assert.ok(!out.inRange && out.problems.some((p) => p.includes('outside ASME VIII-2 4.3.7.1')), `k = ${k} is refused`);
}
assert.deepEqual(ellipsoidalHeadRadius({ D: 0 }).problems, ['Give the head\'s inside diameter.']);
assert.match(ellipsoidalHeadRadius({ D: 1000, h: 600 }).problems[0], /at most half its diameter/u);
assert.match(ellipsoidalHeadRadius({ D: 1000, offset: 500 }).problems[0], /inside the head/u);

// 2. Where the crown ends, by geometry.
for (const k of [1.7, 2, 2.2]) {
  const g = hk(k);
  const a = g.D / 2;
  const knuckle = [a - g.r, 0]; // tangent to the shell (x = a) at the tangent line (z = 0)
  const crown = [0, -Math.sqrt((g.L - g.r) ** 2 - (a - g.r) ** 2)]; // on the axis, L − r from the knuckle's centre
  const s = g.L / (g.L - g.r);
  const J = [crown[0] + s * (knuckle[0] - crown[0]), crown[1] + s * (knuckle[1] - crown[1])];
  near(J[0], g.crownEdge, 1e-12, `k = ${k}: the crown ends where the two arcs meet`);
  near(Math.hypot(J[0] - knuckle[0], J[1] - knuckle[1]), g.r, 1e-9, `k = ${k}: that point is on the knuckle`);
}
near(ellipsoidalHeadRadius({ D: 1 }).crownEdge, 0.33 * 0.9 / 0.73, 1e-12, '2:1: the crown ends 0.4068·D from the axis');

// 3. The true ellipsoid, against the parametric ellipse x = a·cos θ, z = b·sin θ.
for (const [D, h] of [[2000, 500], [2000, 2000 / 3.4], [2000, 2000 / 4.4]]) {
  const a = D / 2; const b = h;
  for (const f of [0, 0.1, 0.25, 0.4, 0.6, 0.8, 0.95]) {
    const theta = Math.acos(f); // x = f·a
    const m = Math.sqrt(a ** 2 * Math.sin(theta) ** 2 + b ** 2 * Math.cos(theta) ** 2);
    const R1 = m ** 3 / (a * b); // 1 / curvature
    const R2 = a * m / b; // along the normal to the axis
    const g = ellipsoidalHeadRadius({ D, h, offset: f * a });
    near(g.R1, R1, 1e-9, `R1 at x = ${f}·a, k = ${(D / (2 * h)).toFixed(2)}`);
    near(g.R2, R2, 1e-9, `R2 at x = ${f}·a, k = ${(D / (2 * h)).toFixed(2)}`);
  }
  near(ellipsoidalHeadRadius({ D, h }).R1, D ** 2 / (4 * h), 1e-12, 'on the axis both radii are D²/(4h)');
}

// 4. Through the calculator and the report.
const head = { ...DEFAULT_CASE, ...EXAMPLE_CASES.HEAD_TRUNNION };
const notes = (c) => calculateWrc537Cases(c).cases[0].result.warnings;
const html = (c) => buildWrcReportHtml(calculateWrc537Cases(c), { generatedAt: new Date(0) });
const LNOTE = /ASME VIII-2 4\.3\.7\.1's equivalent crown radius L/u;
const KNOTE = /past the crown/u;
assert.equal(headRadiusFromInput(head), null, 'the example gives no head diameter, so no helper');
assert.ok(!notes(head).some((n) => LNOTE.test(n) || KNOTE.test(n)), 'and no new note');
assert.doesNotMatch(html(head), /report-head-radius/u);
const D = 2000;
const withD = { ...head, headInsideDiameter: D };
const hr = headRadiusFromInput(withD);
assert.ok(hr.used, 'the example\'s radius, 1800, is L already: 0.9·2000');
const used = { ...withD, headInsideRadius: hr.L };
assert.ok(headRadiusFromInput(used).used);
assert.ok(notes(used).some((n) => LNOTE.test(n)), 'the result says where the radius came from');
assert.match(html(used), /data-role="report-head-radius"/u, 'so does the report');
const typed = { ...withD, headInsideRadius: 1750 };
assert.ok(!notes(typed).some((n) => LNOTE.test(n)), 'a radius typed by hand gets no such note');
assert.doesNotMatch(html(typed), /report-head-radius/u, 'nor a report row');
const g = deriveSphereGeometry({ ...used, corrosionAllowance: 2 });
near(g.Rm, hr.L + 2 + (16 - 2) / 2, 1e-12, 'Rm = L + CA + T/2');
// The trunnion is 168.3 mm across; the 2:1 crown of a 2000 mm head ends at 813.7 mm.
const edge = hr.crownEdge - 168.3 / 2;
assert.ok(!notes({ ...used, headAttachmentOffset: edge - 1 }).some((n) => KNOTE.test(n)), 'inside the crown: no warning');
assert.ok(notes({ ...used, headAttachmentOffset: edge + 1 }).some((n) => KNOTE.test(n)), 'its edge past the crown: warned');
const square = { ...used, attachmentType: 'RECTANGULAR', attachmentWidth: 200, attachmentLength: 200, loads: { ...used.loads, Mt: 0 }, headAttachmentOffset: hr.crownEdge - 100 - 1 };
assert.ok(notes(square).some((n) => KNOTE.test(n)), 'a square footprint reaches the crown\'s end with its corner, √2 times its half-width');
assert.ok(notes(square).some((n) => LNOTE.test(n)), 'and still says where its radius came from');
const sphere = { ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE, headInsideDiameter: D };
assert.equal(headRadiusFromInput(sphere), null, 'a sphere ignores the helper');
assert.equal(JSON.stringify(calculateWrc537Cases(sphere).governing), JSON.stringify(calculateWrc537Cases({ ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE }).governing), 'and its numbers are unchanged');
for (const key of ['headInsideDiameter', 'headInsideDepth', 'headAttachmentOffset']) assert.equal(DEFAULT_CASE[key], '', `${key} is empty by default`);

console.log('PASS wrc-head-radius: ASME VIII-2 4.3.7.1 L (0.9·D for 2:1) and knuckle r, its k range 1.7–2.2 refused outside, the crown\'s end proven by geometry, the true ellipsoid\'s radii against the parametric ellipse at 21 points, and through the calculator and report: the note and row only when L is in use, the knuckle warning only past the crown (square corners too), Rm = L + CA + T/2, other shells and the examples untouched');
