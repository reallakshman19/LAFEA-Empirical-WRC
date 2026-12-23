/**
 * The Pipe trunnion tab's two joints, solved (roadmap 1.3; the rest is wrc-trunnion-joint-check.mjs). A 6.63 in trunnion of
 * 7.11 mm wall on a 10.75 in pipe of 9.27 mm (NPS 6 Sch 40 on NPS 10 Sch 40, less the pipe's mill tolerance), 6 mm leg:
 *  S1. the rigid leg lowers every k;
 *  S2. the weld's toes on the mesh, joined at the line, move the page's own k by under 1 %;
 *  S3. the pipe's hot spots are read at the leg's end in both, and the largest is on the same line.
 */
import assert from 'node:assert/strict';
import { DEFAULT_TRUNNION_CASE, normalizeTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { feTrunnionInput } from '../src/app/trunnion/trunnion-compare.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { trunnionJointNumbers, trunnionJointProblems } from '../src/app/trunnion/trunnion-joint.js';
import { JOINTS, jointSpecs } from '../src/app/joint/joints.js';

const c = structuredClone(normalizeTrunnionCase(DEFAULT_TRUNNION_CASE));
Object.assign(c.pipe, { outsideDiameter: 273, wall: 9.27, corrosionAllowance: 0 });
Object.assign(c.trunnion, { outsideDiameter: 168.3, wall: 7.11 });
c.pad.on = false;
c.weld.leg = 6;
assert.deepEqual(trunnionJointProblems(c), []);
const input = feTrunnionInput(c);
const specs = jointSpecs(input, 6);
const solve = (spec) => { const r = solveTrunnionFe(spec, { level: 0 }); return { ...trunnionJointNumbers(r, c), toe: r.geometry.toeWeld }; };
const page = solve(input);
const [line, rigid] = JOINTS.map(({ id }) => solve(specs[id]));
for (const id of ['k-inPlane', 'k-outOfPlane', 'k-torsion']) {
  assert.ok(rigid.values[id] < 0.95 * line.values[id] && rigid.values[id] > 0, `${id}: rigid ${rigid.values[id]}, line ${line.values[id]}`);
  assert.ok(Math.abs(line.values[id] / page.values[id] - 1) < 0.01, `${id}: line ${line.values[id]}, the page ${page.values[id]}`);
}
assert.ok(Math.abs(line.toe - (7.11 / 2 + 6)) < 1e-9);
assert.equal(rigid.toe, line.toe);
assert.equal(line.at['weld-around'][0], rigid.at['weld-around'][0]);
for (const j of [line, rigid]) assert.ok(j.values['weld-around'] > j.values['weld-along'] && j.values['weld-along'] > 0);
const words = (n) => Object.values(n.values).map((v) => v.toFixed(2)).join(' ');
console.log(`page ${words(page)}\nline ${words(line)}\nrigid ${words(rigid)}`);
console.log('wrc-trunnion-joint-solve-check: PASS');
