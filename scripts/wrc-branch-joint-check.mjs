/**
 * The branch tab's comparison of two joints (roadmap 1.3; src/app/branch/branch-joint*.js on src/app/joint/; docs/BRANCH.md section 3).
 *  J1. the weld leg is the reinforcement check's own least fillet (B31.3 328.5.4), and there is none when that check stops;
 *  J2. the two specs differ in the joint only, and leave the page's own spec as it was;
 *  J3. k, C and the hot spot are the model's own, the hot spot the largest at the weld toe on M/Z, and not read where a
 *      narrow pad puts its outer point past the pad's edge;
 *  J4. the rigid joint's C is judged as a corner and never passes; the other numbers pass once settled;
 *  J5. the table, the sketch and the record show both joints, each step with its source; no comparison, no change;
 *  J6. solved: the rigid leg lowers every k; the toes on the mesh move the page's own k by under 3 %.
 * BRANCH_JOINT_QUICK=1 (the falsifiers) leaves out J6.
 */
import assert from 'node:assert/strict';
import { DEFAULT_BRANCH_CASE, normalizeBranchCase, runBranchCase } from '../src/app/branch/branch-case.js';
import { branchFeSpec } from '../src/app/branch/branch-fe-spec.js';
import { JOINT_LIMITS, jointConvergence, jointNumbers, jointRows, jointWeldLeg } from '../src/app/branch/branch-joint.js';
import { branchJointSketch, jointSummary, jointTableHtml } from '../src/app/branch/branch-joint-view.js';
import { JOINTS, jointSpecs } from '../src/app/joint/joints.js';
import { buildBranchRecordHtml } from '../src/app/branch/branch-record.js';
import { judgedOf } from '../src/app/convergence/convergence-view.js';

const KEYS = ['inPlane', 'outOfPlane', 'torsion'];
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const caseWith = (edit) => { const c = structuredClone(normalizeBranchCase(DEFAULT_BRANCH_CASE)); c.design.angle = 90; edit?.(c); return c; };
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };

// J1.
const legOf = (c) => jointWeldLeg(runBranchCase(c).reinforcement);
assert.ok(near(legOf(caseWith()), 0.7 * 3.05 * Math.SQRT2), 'a thin branch: 0.7 of its wall');
assert.ok(near(legOf(caseWith((c) => { c.branch.wall = 12; })), 6 * Math.SQRT2), 'a thick one: 6 mm throat');
assert.equal(legOf(caseWith((c) => { c.run.S = ''; })), null, 'no reinforcement check, no leg');
assert.equal(jointWeldLeg(null), null);
ok('J1. the weld leg is the hand check\'s least fillet, or none');

// J2.
{
  const spec = branchFeSpec(caseWith());
  const before = structuredClone(spec);
  const { line, rigid } = jointSpecs(spec, 3);
  assert.deepEqual(line, { ...spec, weldLeg: 3, weldLink: 'LINE' });
  assert.deepEqual(rigid, { ...spec, weldLeg: 3, weldLink: 'RIGID' });
  assert.deepEqual(spec, before);
  ok('J2. the two models differ in the joint only');
}

// J3. A made-up result: z = 1e4 mm³, so M/Z = 100 MPa.
const point = (place, location, stressIntensity) => ({ place, location, stressIntensity });
const points = [point('WELD', 'Au', 150), point('WELD', 'Al', 90), point('WELD', 'Cl', 210), point('WELD', 'Du', 40), point('PAD_EDGE', 'Au', 900)];
const made = (geometry = {}) => ({ geometry: { T: 5, Tpad: 5, toeWeld: 10, toePad: NaN, ...geometry }, branch: { z: 1e4, k: { inPlane: 2, outOfPlane: 8, torsion: 1 }, C: { inPlane: 3, outOfPlane: 6, torsion: 1.5 } }, cases: { ML: { points }, MC: { points: [point('WELD', 'Bu', 300)] }, MT: { points: [point('WELD', 'Al', 50)] } } });
const numbers = jointNumbers(made());
assert.deepEqual(numbers.hot, { inPlane: 2.1, outOfPlane: 3, torsion: 0.5 });
assert.deepEqual(numbers.hotAt, { inPlane: 'across the run, inside', outOfPlane: 'along the run, outside', torsion: 'along the run, inside' });
assert.deepEqual([numbers.k, numbers.C], [made().branch.k, made().branch.C]);
assert.equal(jointNumbers(made({ Tpad: 8, toePad: 18 })).hot.inPlane, 2.1, 'the outer point just on the pad');
const narrow = jointNumbers(made({ Tpad: 8, toePad: 17.9 }));
assert.deepEqual(narrow.hot, { inPlane: null, outOfPlane: null, torsion: null }, 'past the pad\'s edge');
ok('J3. k, C and the hot spot are the model\'s own; no hot spot past a narrow pad\'s edge');

// J4. Each number settling as 1 + h² (the unknowns 4 times as many on a mesh of half the size).
const settling = [1.04, 1.01, 1.0025].map((s, i) => ({ mesh: { unknowns: 4000 * 4 ** i }, joint: Object.fromEntries(['k', 'C', 'hot'].map((q) => [q, Object.fromEntries(KEYS.map((key) => [key, numbers[q][key] * s]))])) }));
const studies = Object.fromEntries(JOINTS.map(({ id }) => [id, jointConvergence(id, settling)]));
for (const key of KEYS) {
  for (const id of ['line-k', 'line-C', 'line-hot', 'rigid-k', 'rigid-hot']) assert.equal(judgedOf(studies[id.split('-')[0]], `${id}-${key}`).verdict, 'PASS', `${id} ${key}`);
  const corner = judgedOf(studies.rigid, `rigid-C-${key}`);
  assert.equal(corner.kind, 'CORNER');
  assert.notEqual(corner.verdict, 'PASS', 'a corner never passes');
  assert.equal(judgedOf(studies.line, `line-k-${key}`).quantity, 'SELECTED_DISPLACEMENT', 'k is a rotation');
}
assert.equal(jointConvergence('line', settling.map((r) => ({ ...r, joint: { ...r.joint, hot: narrow.hot } }))).items.length, 6, 'no plots of a hot spot that was not read');
ok('J4. the rigid joint\'s C never passes; settled numbers do');

// J5.
{
  const rigid = { ...numbers, k: { inPlane: 1.5, outOfPlane: 4, torsion: 1 }, C: { inPlane: 4.5, outOfPlane: 6, torsion: 1.5 } };
  const rows = jointRows(numbers, rigid);
  assert.equal(rows.length, 9);
  assert.deepEqual(rows.slice(0, 4).map((r) => r.change), [-0.25, -0.5, 0, 0.5]);
  assert.equal(jointSummary(numbers, rigid), 'Over the three moments, making the weld rigid moves k by −50 % to 0 %, C by 0 % to +50 %, the hot spot by 0 % to 0 %.');
  assert.ok(!jointSummary(narrow, narrow).includes('hot spot'));
  const html = jointTableHtml(numbers, rigid, studies);
  assert.equal(html.match(/data-joint-row=/gu).length, 9);
  assert.ok(html.includes('−25 %') && html.includes('+50 %') && !/NaN|undefined|null/u.test(html));
  assert.ok(jointTableHtml(narrow, narrow).includes('—') && !/NaN|undefined|null/u.test(jointTableHtml(narrow, narrow)));
  const dims = { runWall: 3.4, branchWall: 3.05, padThickness: 3.4, leg: 3.02 };
  const svg = branchJointSketch(dims);
  for (const text of ['weld leg 3.02 mm', 'branch wall 3.05 mm', 'run 3.4 mm + pad 3.4 mm', 'data-role="joint-rigid"', 'data-role="joint-line"']) assert.ok(svg.includes(text), text);
  assert.ok(branchJointSketch({ ...dims, padThickness: 0 }).includes('run wall 3.4 mm') && !/NaN/u.test(svg));
  const c = caseWith();
  const date = { generatedAt: new Date(0) };
  const joint = { leg: 3.02, dims, line: numbers, rigid, studies };
  const record = buildBranchRecordHtml(c, { ...date, joint });
  const steps = (h) => h.split('data-role="record-steps"')[1].split('</table>')[0].match(/<td>2\.\d+<\/td>/gu).length;
  const plain = buildBranchRecordHtml(c, date);
  assert.equal(steps(record), steps(plain) + 4);
  assert.ok(record.includes('In-plane<small>, across the run, inside</small>'));
  for (const text of ['328.5.4, the least fillet weld', 'eqs. 4-3 and 4-4', 'Table 2-8', 'IIW fatigue design recommendations', 'data-role="record-joint"', JOINT_LIMITS[1]]) assert.ok(record.includes(text), text);
  assert.ok(!plain.includes('record-joint') && plain.includes('The shell FE cross-check is not in this record.'));
  assert.ok(!buildBranchRecordHtml(caseWith((x) => { x.run.S = ''; }), { ...date, joint }).includes('record-joint'), 'a refused case has no comparison');
  ok('J5. the table, the sketch and the record show both joints with their sources');
}

// J6.
if (process.env.BRANCH_JOINT_QUICK !== '1') {
  const { solveBranchFe } = await import('../src/app/branch/branch-fe.js');
  const c = caseWith((x) => { x.pad.on = false; });
  const spec = branchFeSpec(c);
  const specs = jointSpecs(spec, legOf(c));
  const page = solveBranchFe(spec, { level: 0 }).branch;
  const [line, rigid] = JOINTS.map(({ id }) => jointNumbers(solveBranchFe(specs[id], { level: 0 })));
  for (const key of KEYS) {
    assert.ok(rigid.k[key] < line.k[key], `${key}: the rigid leg is stiffer`);
    assert.ok(Math.abs(line.k[key] / page.k[key] - 1) < 0.03, `${key}: k ${line.k[key]} against the page's ${page.k[key]}`);
    assert.ok(line.hot[key] > 0 && rigid.hot[key] > 0);
  }
  console.log(`  k ${KEYS.map((k) => `${line.k[k].toFixed(2)} / ${rigid.k[k].toFixed(2)}`).join(', ')}; hot spot ${KEYS.map((k) => `${line.hot[k].toFixed(2)} / ${rigid.hot[k].toFixed(2)}`).join(', ')}`);
  ok('J6. solved: the rigid leg lowers every k, and the weld-line joint is the page\'s own');
}
console.log(`wrc-branch-joint-check: ${checks} checks passed`);
