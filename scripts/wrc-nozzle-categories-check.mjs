/**
 * The WRC 537 γ = 5 nozzle (β 0.155, the independent hand calc's case) in stress categories, shell FE against WRC 537
 * point by point (roadmap 1.2). WRC's own stresses go through the same sections, so only the stresses differ. There is
 * no acceptance band on FE ÷ WRC: at Rm/T = 5 the shell is thick for both. The FE numbers are held to 1 % of the ones
 * recorded in docs/STRESS-CATEGORIES.md, so a change in the solver or the read-out shows.
 */
import assert from 'node:assert/strict';
import { sectionFromSurfaces } from '../src/core/stress-categories/index.js';
import { crossCheckWrc537 } from '../src/app/lafea/nozzle-shell.js';
import { EXAMPLE_CASES, wrcFeReference } from '../src/app/wrc/wrc-calc.js';
import { nozzleCategories, nozzleSections, nozzleVerdictId } from '../src/app/stress-categories/nozzle-categories.js';
import { categoriesReportHtml } from '../src/app/stress-categories/category-view.js';
import { ROUND_FE_OPTIONS } from '../src/app/wrc/vessel-fe.js';

const RECORDED = { // membrane intensity, membrane + bending intensity, MPa
  // Re-recorded 2026-12-22 with the shell core's DISPLACEMENT rule (docs/SHELL-NORMAL-ROTATION.md); the values match the
  // trial of docs/STRESS-CATEGORIES.md section 5. Before: A [39.31, 85.64], B [21.00, 55.03], C [36.91, 65.50],
  // D [30.56, 60.21], so PL governed at A; it now governs at C.
  // Re-recorded 2026-12-23 with the tab's plug for a round attachment, 10 walls in place of 4 (ROUND_FE_OPTIONS,
  // src/app/wrc/vessel-fe.js, owner's approval of ADV/CCX's request). With 4 walls: A [31.84, 84.00], B [32.60, 74.89],
  // C [40.70, 72.68], D [28.43, 65.20]. PL still governs at C and PL + Pb + Q at A, outside.
  // Re-recorded 2026-12-25 with the nozzle at its true place, 80 mm along the 300 mm shell in place of 220 (docs/VESSEL-MESH.md
  // section 5, the owner's go-ahead). Before: A [32.33, 85.77], B [32.61, 75.40], C [41.20, 73.34], D [27.57, 64.60]. PL + Pb + Q
  // now governs at B, outside.
  A: [30.72, 77.31], B: [31.10, 82.80], C: [44.08, 64.91], D: [30.01, 77.24],
};
const input = { ...EXAMPLE_CASES.GAMMA5_ORACLE, allowableS: 120 };
const reference = wrcFeReference(input);
assert.equal(reference.geometry.gamma, 5);
const result = crossCheckWrc537(reference, { ...ROUND_FE_OPTIONS });
const sections = nozzleSections(result);
const point = (l) => reference.rows.find((r) => r.location === l);
const table = sections.map(({ id, section }) => {
  const s = (r) => [r.circumferential, r.longitudinal, r.shear];
  const wrc = sectionFromSurfaces({ outside: s(point(`${id}u`)), inside: s(point(`${id}l`)), t: reference.geometry.T });
  assert.ok(Math.abs(wrc.membraneIntensity - point(`${id}u`).membraneIntensity) < 1e-9, `${id}: WRC's own PL`);
  const [u, l] = ['u', 'l'].map((x) => result.rows.find((r) => r.location === `${id}${x}`).fe);
  assert.ok(Math.abs(section.surfaceIntensity - Math.max(u, l)) < 1e-9, `${id}: the section's surface is the point the tab shows`);
  assert.equal(section.surface, u >= l ? 'outside' : 'inside');
  [section.membraneIntensity, section.surfaceIntensity].forEach((v, i) => assert.ok(Math.abs(v - RECORDED[id][i]) <= 0.01 * RECORDED[id][i], `${id}: FE ${v.toFixed(2)}, recorded ${RECORDED[id][i]}`));
  // Where the bending governs it has the same sign as WRC's.
  const k = Math.abs(wrc.bending[0]) >= Math.abs(wrc.bending[1]) ? 0 : 1;
  assert.equal(Math.sign(section.bending[k]), Math.sign(wrc.bending[k]), `${id}: the bending's sign`);
  return { at: id, 'PL WRC': wrc.membraneIntensity, 'PL FE': section.membraneIntensity, 'PL FE/WRC': section.membraneIntensity / wrc.membraneIntensity, 'PL+Pb+Q WRC': wrc.surfaceIntensity, 'PL+Pb+Q FE': section.surfaceIntensity, 'PL+Pb+Q FE/WRC': section.surfaceIntensity / wrc.surfaceIntensity };
});
console.table(table.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? Number(v.toFixed(2)) : v]))));

// The junction and its row, by what is attached; the pressure; what judges each number.
const c = nozzleCategories({ input, reference, result });
assert.equal(c.junction.id, 'NOZZLE_SHELL');
assert.deepEqual(c.items.map((i) => [i.id, i.sectionId, i.surface, nozzleVerdictId(i)]), [['PM', null, null, null], ['PL', 'C', null, 'membrane-C'], ['PLPBQ', 'B', 'outside', 'point-Bu']]);
assert.equal(nozzleCategories({ input: { ...input, attachmentType: 'TRUNNION' }, reference, result }).junction.id, 'WELDED_ATTACHMENT');
assert.equal(nozzleCategories({ input, reference: { ...reference, feLocation: { id: 'PAD_EDGE' } }, result }).junction.id, 'PAD_EDGE');
const p = nozzleCategories({ input: { ...input, designPressure: 6 }, reference, result });
assert.ok(Math.abs(p.items[0].value - 30) < 1e-12, 'Pm = p·Rm/T = 6·100/20');
for (const [i, s] of p.sections.entries()) {
  assert.ok(Math.abs(s.section.membrane[0] - sections[i].section.membrane[0] - 30) < 1e-9 && Math.abs(s.section.membrane[1] - sections[i].section.membrane[1] - 15) < 1e-9, 'the pressure on every section');
}
const html = categoriesReportHtml(nozzleCategories({ input: { ...input, loadType: 'SUSTAINED' }, reference, result }));
assert.match(html, /near nozzle or other opening/u);
assert.match(html, /conservative rule, not the table/u);
assert.ok(!/NaN|undefined/u.test(html));
console.log('The γ = 5 nozzle in stress categories: FE against WRC 537 at A, B, C and D, as recorded. PASS');
