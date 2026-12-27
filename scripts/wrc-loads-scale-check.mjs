/**
 * Multiplying loads (src/app/wrc/loads-scale.js).
 *
 *  1. The tab 1 review's case 1B: 1A's three load cases × 1.2 are the eighteen numbers a user would type, digit for digit, and
 *     give the same results as typing them.
 *  2. The three scopes change the cases they name and no other: loads, names, types, pressure and units stay.
 *  3. A case in global axes: its global loads are multiplied and its WRC loads follow, on every attachment, not only the selected one.
 *  4. With no pressure the stresses go up by the same factor; × −1 turns every sign.
 *  5. Blank loads stay blank and are counted. Nothing, words, 0, 1 and all-zero loads are refused with nothing to apply.
 */
import assert from 'node:assert/strict';
import { scaleLoads } from '../src/app/wrc/loads-scale.js';
import { DEFAULT_CASE } from '../src/app/wrc/wrc-calc.js';
import { EXAMPLE_VESSELS, addAttachment, caseFor, checkVessel, normalizeVessel, vesselFromCase } from '../src/app/wrc/vessel-model.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(1e-12, Math.abs(b)), `${what}: ${a} against ${b}`);
const loads = (P, Vl, Vc, Ml, Mc, Mt) => ({ P, Vc, Vl, Mc, Ml, Mt });
const reviewed = (rows) => vesselFromCase({
  ...DEFAULT_CASE, shellOutsideDiameter: 1219, shellThickness: 16, corrosionAllowance: 3, cylinderLength: 6000, attachmentStation: 2500, attachmentOutsideDiameter: 273,
  designPressure: 1.5, allowableS: 138, forceUnit: 'kN', momentUnit: 'kN·m',
  loadCases: rows.map(([name, loadType, l]) => ({ name, loadType, loads: l })),
});
const before = [['Sustained', 'SUSTAINED', loads(-12, 6, 4, 8, 6, 4)], ['Operating', 'OPERATING', loads(-18, 9, 7, 14, 10, 6)], ['Occasional', 'OCCASIONAL', loads(-20, 12, 10, 16, 13, 7)]];
const typed = [['Sustained', 'SUSTAINED', loads(-14.4, 7.2, 4.8, 9.6, 7.2, 4.8)], ['Operating', 'OPERATING', loads(-21.6, 10.8, 8.4, 16.8, 12, 7.2)], ['Occasional', 'OCCASIONAL', loads(-24, 14.4, 12, 19.2, 15.6, 8.4)]];

// 1. Case 1B.
const start = reviewed(before);
const kept = JSON.stringify(start);
const up = scaleLoads(start, '1.2', 'ATTACHMENT');
assert.equal(JSON.stringify(start), kept, 'the vessel passed in is not changed');
assert.deepEqual(normalizeVessel(up.vessel), reviewed(typed), 'as typed, digit for digit');
assert.equal(up.count, 3);
assert.equal(up.text, 'Loads multiplied by 1.2: 3 load cases of N1.');
const worst = checkVessel(normalizeVessel(up.vessel)).rows[0].batch.cases.map((c) => c.result.governing.stressIntensity.toFixed(2));
assert.deepEqual(worst, ['283.73', '419.78', '513.42'], 'the review\'s case 1B');

// 2. The scopes.
const three = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const many = normalizeVessel({ ...three, active: 1, attachments: three.attachments.map((a, i) => (i === 1 ? { ...a, activeCase: 1, loadCases: [...a.loadCases, { name: 'Wind', loadType: 'OCCASIONAL', loads: loads(1, 2, 3, 4, 5, 6) }] } : a)) });
const touched = (scope) => {
  const { vessel, text } = scaleLoads(many, 2, scope);
  assert.deepEqual(vessel.shell, many.shell);
  const out = [];
  vessel.attachments.forEach((a, i) => {
    const was = many.attachments[i];
    assert.deepEqual({ ...a, loadCases: 0 }, { ...was, loadCases: 0 }, 'only the load cases change');
    a.loadCases.forEach((lc, j) => {
      assert.deepEqual({ ...lc, loads: 0 }, { ...was.loadCases[j], loads: 0 }, 'names and types stay');
      const factor = lc.loads.P / was.loadCases[j].loads.P;
      for (const [k, v] of Object.entries(lc.loads)) assert.equal(v, factor * was.loadCases[j].loads[k]);
      if (factor !== 1) { assert.equal(factor, 2); out.push(`${i}${j}`); }
    });
  });
  return [out.join(), text];
};
assert.deepEqual(touched('CASE'), ['11', 'Loads multiplied by 2: N2, Wind.']);
assert.deepEqual(touched('ATTACHMENT'), ['10,11', 'Loads multiplied by 2: 2 load cases of N2.']);
assert.deepEqual(touched('VESSEL'), ['00,10,11,20', 'Loads multiplied by 2: 4 load cases on N1, N2, L1.']);

// 3. Global axes, on an attachment that is not the selected one.
const caesar = normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL);
const pair = normalizeVessel({ ...addAttachment(caesar, 0, { loads: true }), active: 1 });
const g = scaleLoads(pair, -1.5, 'VESSEL');
assert.match(g.text, /Every sign is reversed/u);
g.vessel.attachments.forEach((a, i) => a.loadCases.forEach((lc, j) => {
  const was = pair.attachments[i].loadCases[j];
  for (const [k, v] of Object.entries(lc.global)) near(v, -1.5 * was.global[k], 1e-11, `${i}${j} ${k}`);
  for (const [k, v] of Object.entries(lc.loads)) assert.ok(Math.abs(v + 1.5 * was.loads[k]) <= 1e-8 * 5000, `${i}${j} WRC ${k}: ${v} against ${-1.5 * was.loads[k]}`);
}));

// 4. In proportion with no pressure.
const SI = (v) => checkVessel(v).rows.map((r) => r.governing.stressIntensity);
const plain = normalizeVessel(three);
SI(normalizeVessel(scaleLoads(plain, 3, 'VESSEL').vessel)).forEach((s, i) => near(s, 3 * SI(plain)[i], 1e-9, `attachment ${i}`));

// 5. Blanks and refusals.
const added = addAttachment(plain, 0);
const withBlank = scaleLoads(added, 2, 'VESSEL');
assert.equal(withBlank.blank, 6);
assert.match(withBlank.text, /6 blank loads left blank\.$/u);
assert.deepEqual(Object.values(withBlank.vessel.attachments[3].loadCases[0].loads), ['', '', '', '', '', '']);
assert.equal(caseFor(withBlank.vessel, 3).loadCases[0].loads.P, '');
const zero = vesselFromCase({ ...DEFAULT_CASE, loads: loads(0, 0, 0, 0, 0, 0) });
for (const [vessel, factor, scope, words] of [
  [plain, '', 'CASE', /Enter the number/u], [plain, ' ', 'CASE', /Enter the number/u], [plain, 'x', 'CASE', /Enter the number/u], [plain, Infinity, 'CASE', /Enter the number/u], [plain, undefined, 'CASE', /Enter the number/u],
  [plain, 0, 'CASE', /wipe/u], [plain, 1, 'CASE', /changes nothing/u], [plain, 2, 'NONE', /Choose/u], [added, 2, 'CASE', /blank or 0/u], [zero, 2, 'CASE', /blank or 0/u],
]) {
  const r = scaleLoads(vessel, factor, scope);
  assert.match(r.problem ?? '', words, `${factor} ${scope}`);
  assert.equal(r.vessel, undefined);
}
assert.ok(!JSON.stringify(scaleLoads(vesselFromCase({ ...DEFAULT_CASE, loads: loads(-1, 0, 0, 0, 0, 0) }), -1).vessel).includes('-0'), 'no minus zero');

console.log('wrc-loads-scale: the review\'s case 1B as typed, three scopes, global axes on every attachment, in proportion, blanks kept and 10 refusals: PASS');
