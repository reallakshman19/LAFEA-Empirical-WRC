/**
 * The Pipe trunnion tab's comparison of two joints (roadmap 1.3; src/app/trunnion/trunnion-joint*.js on src/app/joint/;
 * docs/PIPE-TRUNNION.md). The solved numbers are in wrc-trunnion-joint-solve-check.mjs.
 *  T1. the weld leg is the one typed; a blank one is Input required by name, and a leg the trunnion cannot have is refused;
 *  T2. k is EPRI TR-110162's from the model, whatever the loads; none for a solid trunnion;
 *  T3. the hot spots are the page's own sums for the loads typed, at the weld toe and the pad's edge; none past a narrow
 *      pad's edge, none with a load blank;
 *  T4. the pad's rows only with a pad; the change is the rigid joint's against the other's;
 *  T5. settled numbers pass the convergence check, a number that was not read is not judged;
 *  T6. the table, the sketch, the note and the record show both joints with their sources; no comparison, no change.
 */
import assert from 'node:assert/strict';
import { DEFAULT_TRUNNION_CASE, normalizeTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { combineFe } from '../src/app/trunnion/trunnion-compare.js';
import { trunnionFlexibility } from '../src/app/trunnion/trunnion-fe.js';
import { TRUNNION_JOINT_LIMITS, trunnionJointConvergence, trunnionJointLeg, trunnionJointNumbers, trunnionJointProblems, trunnionJointRows } from '../src/app/trunnion/trunnion-joint.js';
import { trunnionJointNote, trunnionJointSketch, trunnionJointSummary, trunnionJointTable } from '../src/app/trunnion/trunnion-joint-view.js';
import { buildTrunnionRecordHtml } from '../src/app/trunnion/trunnion-record.js';
import { JOINTS } from '../src/app/joint/joints.js';
import { judgedOf } from '../src/app/convergence/convergence-view.js';

const caseWith = (edit) => { const c = structuredClone(normalizeTrunnionCase(DEFAULT_TRUNNION_CASE)); c.weld.leg = 6; edit?.(c); return c; };
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };

// T1.
assert.equal(trunnionJointLeg(caseWith()), 6);
assert.equal(trunnionJointLeg(caseWith((c) => { c.weld.leg = '7.5'; })), 7.5);
assert.deepEqual(trunnionJointProblems(caseWith()), []);
assert.deepEqual(trunnionJointProblems(DEFAULT_TRUNNION_CASE), ['Input required: Fillet weld leg.'], 'the example has no leg and none is filled in');
assert.match(trunnionJointProblems(caseWith((c) => { c.weld.leg = 0; })).join(' '), /more than 0/u);
assert.match(trunnionJointProblems(caseWith((c) => { c.weld.leg = -2; })).join(' '), /more than 0/u);
assert.match(trunnionJointProblems(caseWith((c) => { c.weld.leg = 90; })).join(' '), /shorter than the pad/u);
assert.deepEqual(trunnionJointProblems(caseWith((c) => { c.pipe.wall = ''; })), ['Input required: Pipe nominal wall.']);
ok('T1. the leg is typed or Input required, and one that cannot be is refused');

// A made-up result: a stress of 1 MPa per unit case, times the place's own factor.
const places = [['WELD', 'Au', 3], ['WELD', 'Cl', 4], ['PAD_EDGE', 'Au', 7], ['PAD_EDGE', 'Du', 9]];
const NAMES = ['FA', 'FL', 'FC', 'ML', 'MC', 'MT'];
const made = ({ scale = 1, pad = true, geometry = {} } = {}) => ({
  geometry: { Rm: 100, T: 10, Tpad: pad ? 20 : 10, rt: 45, ro: 50, tw: 10, solid: false, H: 300, L: 2000, toeWeld: 11, toePad: pad ? 60 : null, ...geometry },
  cases: Object.fromEntries(NAMES.map((name, i) => [name, {
    cap: { rotation: [0.002 * scale, 0.003 * scale, 0.001 * scale] },
    points: places.filter(([place]) => pad || place === 'WELD').map(([place, location, f]) => ({ place, location, longitudinal: f * scale, circumferential: -2 * f * scale, shear: 0.1 * i, beamLongitudinal: 0, stressIntensity: 0 })),
  }])),
});
const c = caseWith();
const result = made();
const numbers = trunnionJointNumbers(result, c);

// T2.
const kOwn = trunnionFlexibility(result).k;
for (const key of ['inPlane', 'outOfPlane', 'torsion']) {
  assert.equal(numbers.values[`k-${key}`], kOwn[key]);
  assert.equal(trunnionJointNumbers(result, caseWith((x) => { x.loads.FA = 99999; })).values[`k-${key}`], kOwn[key]);
}
const solid = trunnionJointNumbers(made({ geometry: { solid: true } }), c);
assert.equal(solid.values['k-inPlane'], null);
assert.ok(solid.values['weld-along'] > 0);
ok('T2. k is EPRI TR-110162\'s from the model, for a pipe trunnion only');

// T3.
{
  const fe = combineFe(result, c);
  assert.deepEqual(['weld-along', 'weld-around', 'pad-along', 'pad-around', 'weld-signed'].map((id) => [numbers.values[id], numbers.at[id]]), [
    [fe.places.WELD.along.value, 'Cl'], [fe.places.WELD.around.value, 'Cl'], [fe.places.PAD_EDGE.along.value, 'Du'], [fe.places.PAD_EDGE.around.value, 'Du'],
    [fe.governing.signed.stressIntensity, 'Cl'],
  ]);
  assert.ok(numbers.values['weld-around'] > numbers.values['weld-along'] && numbers.values['pad-along'] > numbers.values['weld-along']);
  const heavier = trunnionJointNumbers(result, caseWith((x) => { for (const k of Object.keys(x.loads)) x.loads[k] *= 2; }));
  assert.ok(Math.abs(heavier.values['weld-along'] / numbers.values['weld-along'] - 2) < 1e-12, 'they follow the loads');
  assert.equal(trunnionJointNumbers(made({ geometry: { toePad: 31 } }), c).values['weld-along'], numbers.values['weld-along'], 'the outer point just on the pad');
  const narrow = trunnionJointNumbers(made({ geometry: { toePad: 30.9 } }), c);
  assert.deepEqual([narrow.values['weld-along'], narrow.values['weld-around'], narrow.values['weld-signed'], narrow.narrow], [null, null, null, true]);
  assert.equal(narrow.values['pad-along'], numbers.values['pad-along']);
  const blank = trunnionJointNumbers(result, caseWith((x) => { x.loads.FC = ''; }));
  assert.deepEqual(['weld-along', 'weld-around', 'weld-signed', 'pad-along', 'pad-around'].map((id) => blank.values[id]), [null, null, null, null, null], 'a blank load is not 0');
  assert.equal(blank.values['k-inPlane'], kOwn.inPlane);
}
ok('T3. the hot spots are the page\'s own sums for the loads typed, or not read');

// T4.
const stiffer = trunnionJointNumbers(made({ scale: 0.5 }), c);
{
  const rows = trunnionJointRows(numbers, stiffer);
  assert.deepEqual(rows.map((r) => r.id), ['k-inPlane', 'k-outOfPlane', 'k-torsion', 'weld-along', 'weld-around', 'weld-signed', 'pad-along', 'pad-around']);
  assert.ok(Math.abs(rows.find((r) => r.id === 'weld-along').change + 0.5) < 1e-12);
  assert.deepEqual(rows.find((r) => r.id === 'pad-around').at, ['Du', 'Du']);
  const bare = trunnionJointNumbers(made({ pad: false }), c);
  assert.deepEqual(trunnionJointRows(bare, bare).map((r) => r.id).filter((id) => id.startsWith('pad-')), []);
  const none = trunnionJointNumbers(result, caseWith((x) => { for (const k of Object.keys(x.loads)) x.loads[k] = 0; }));
  assert.equal(trunnionJointRows(none, none).find((r) => r.id === 'weld-along').change, null, 'no load, no change');
}
ok('T4. the rows and the change');

// T5. Each number settling as 1 + h² (the unknowns 4 times as many on a mesh of half the size).
const settling = (n) => [1.04, 1.01, 1.0025].map((s, i) => ({ mesh: { unknowns: 4000 * 4 ** i }, joint: { ...n, values: Object.fromEntries(Object.entries(n.values).map(([id, v]) => [id, v === null ? null : v * s])) } }));
const studies = { line: trunnionJointConvergence('line', settling(numbers)), rigid: trunnionJointConvergence('rigid', settling(stiffer)) };
for (const { id } of JOINTS) for (const { id: row } of trunnionJointRows(numbers, stiffer)) assert.equal(judgedOf(studies[id], `${id}-${row}`).verdict, 'PASS', `${id} ${row}`);
assert.equal(judgedOf(studies.line, 'line-k-torsion').quantity, 'SELECTED_DISPLACEMENT', 'k is a rotation');
assert.equal(judgedOf(studies.line, 'line-weld-along').quantity, 'WELD_STRUCTURAL_STRESS');
assert.equal(trunnionJointConvergence('line', settling(solid)).items.length, 5, 'no plots of a k that is not given');
ok('T5. settled numbers pass; what was not read is not judged');

// T6.
{
  const html = trunnionJointTable(numbers, stiffer, studies);
  assert.equal(html.match(/data-joint-row=/gu).length, 8);
  assert.ok(html.includes('−50 %') && html.includes('at Cl') && !/NaN|undefined|null/u.test(html));
  assert.match(trunnionJointSummary(numbers, stiffer), /^Making the weld rigid moves k by −\d+ % to −\d+ %, the hot spots at these loads by −50 %/u);
  const note = trunnionJointNote(6, numbers, c);
  for (const text of ['6.00 mm, as typed', 'EPRI TR-110162 eq. 6-4', 'IIW fatigue design recommendations']) assert.ok(note.includes(text), text);
  assert.ok(!note.includes('Input required') && trunnionJointNote(6, numbers, caseWith((x) => { x.loads.FC = ''; })).includes('Input required: FC around the pipe.'));
  assert.ok(trunnionJointNote(6, solid, c).includes('No k for a solid trunnion'));
  const dims = { runWall: 27.8, branchWall: 10.97, padThickness: 13, leg: 6 };
  const svg = trunnionJointSketch(dims);
  for (const text of ['weld leg 6 mm', 'trunnion wall 10.97 mm', 'pipe 27.8 mm + pad 13 mm', 'data-role="trunnion-joint-sketch"', 'data-role="joint-rigid"', 'data-role="joint-line"']) assert.ok(svg.includes(text), text);
  assert.ok(trunnionJointSketch({ ...dims, padThickness: 0 }).includes('pipe wall 27.8 mm') && !/NaN/u.test(svg));
  assert.ok(!/branch|\brun\b/u.test(svg.replace(/<[^>]*>/gu, ' ') + svg.match(/aria-label="[^"]*"/u)?.[0]), 'the words are the trunnion\'s');
  const date = { generatedAt: new Date(0) };
  const joint = { leg: 6, dims, line: numbers, rigid: stiffer, studies };
  const record = buildTrunnionRecordHtml(c, { ...date, joint });
  for (const text of ['data-role="record-joint"', '7. Shell FE: how much the weld matters', 'Typed (Weld at the pipe)', 'EPRI TR-110162 defines it, eq. 6-4', 'IIW fatigue design recommendations', 'convergence on three meshes']) assert.ok(record.includes(text), text);
  assert.equal(record.split('data-role="record-joint-limits"')[1].split('</ol>')[0].match(/<li>/gu).length, TRUNNION_JOINT_LIMITS.length);
  assert.ok(!/NaN|undefined/u.test(record.split('data-role="record-joint"')[1]));
  const plain = buildTrunnionRecordHtml(c, date);
  assert.ok(!plain.includes('record-joint'));
  const start = record.indexOf('<h2 data-role="record-joint">');
  assert.ok(plain.startsWith(record.slice(0, start)), 'the rest of the record is as it was');
  assert.ok(!buildTrunnionRecordHtml(caseWith((x) => { x.pipe.wall = ''; }), { ...date, joint }).includes('record-joint'), 'a refused case has no comparison');
  const solidRecord = buildTrunnionRecordHtml(c, { ...date, joint: { ...joint, line: solid, rigid: solid } });
  assert.ok(!solidRecord.includes('record-joint-sketch') && !solidRecord.includes('Local flexibility k, both joints'));
}
ok('T6. the table, the sketch, the note and the record show both joints with their sources');
console.log(`wrc-trunnion-joint-check: ${checks} checks passed`);
