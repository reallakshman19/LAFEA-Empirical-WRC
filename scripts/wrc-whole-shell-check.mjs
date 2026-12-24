/**
 * "Solve the whole shell" on the WRC 537 tab (roadmap 3.4b, src/app/vessel-mesh/whole-shell.js, docs/VESSEL-MESH.md section 5).
 *  W1. The loads: a case typed in global axes puts on the model exactly the reverse of the forces typed (they act on the pipe), at any angle
 *      and for any way the vessel lies; the attachment stands where the vessel has it.
 *  W2. One model of the tab's own references: sizes, the plug's walls, load cases joined by name; what cannot be modelled is
 *      refused with the attachment's own name; the solves in order.
 *  W3. One attachment in the middle: WRC 537's 8 points, by name and by sign, within 3 % of the tab's own cross-check.
 *  W4. Two close attachments: the table's change is the whole over the alone, one without the load case is not loaded but feels the
 *      other, nothing is shown before it is solved, and the vessel and its WRC 537 results are untouched.
 */
import assert from 'node:assert/strict';
import { crossCheckWrc537 } from '../src/app/lafea/nozzle-shell.js';
import { solveVesselFe } from '../src/app/vessel-mesh/vessel-fe.js';
import { addUpLoads } from '../src/app/vessel-mesh/vessel-loads.js';
import { shellLoads, slimResult, wholeShellJobs, wholeShellKey, wholeShellModel, wholeShellRows } from '../src/app/vessel-mesh/whole-shell.js';
import { changeText } from '../src/app/vessel-mesh/whole-shell-panel.js';
import { frameAt, toWrcLoads } from '../src/app/wrc/vessel-axes.js';
import { feOptionsFor, feReferenceFor } from '../src/app/wrc/vessel-fe.js';
import { EXAMPLE_VESSELS, checkVessel, normalizeVessel } from '../src/app/wrc/vessel-model.js';

const QUICK = process.env.WHOLE_SHELL_QUICK === '1';
const ok = (name) => console.log(`PASS ${name}`);
const clone = (v) => JSON.parse(JSON.stringify(v));
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const EXAMPLE = normalizeVessel(clone(EXAMPLE_VESSELS.TWO_NOZZLES_LUG.vessel ?? EXAMPLE_VESSELS.TWO_NOZZLES_LUG));

// W1. The model's axes at an attachment of the vessel's angle a: x, and (0, cos t, −sin t), (0, sin t, cos t) with t = −a.
for (const axes of [{ up: 'Y', axis: '+X', zero: '+Y' }, { up: 'Y', axis: '+Y', zero: '+X' }, { up: 'Z', axis: '-X', zero: '+Z' }]) {
  for (const angle of [0, 37, 90, 200, 315]) {
    const frame = frameAt(axes, angle); const zero = frameAt(axes, 0);
    const t = (-angle * Math.PI) / 180; const local = { along: [1, 0, 0], round: [0, Math.cos(t), -Math.sin(t)], out: [0, Math.sin(t), Math.cos(t)] };
    // The model's x, y, z in global directions: along the shell, to the side of 0° (z × x), and out at 0°.
    const [X, Z] = [zero.L, zero.n]; const Y = zero.c;
    const toGlobal = (v) => [0, 1, 2].map((k) => v[0] * X[k] + v[1] * Y[k] + v[2] * Z[k]);
    assert.ok(Math.abs(dot(toGlobal(local.out), frame.n) - 1) < 1e-12, `W1 ${angle}°: where the attachment stands`);
    const g = { Fx: 3, Fy: -5, Fz: 7, Mx: 11, My: -13, Mz: 17 }; const s = shellLoads(toWrcLoads(g, frame));
    const force = toGlobal([0, 1, 2].map((k) => s.FL * local.along[k] + s.FC * local.round[k] + s.FA * local.out[k]));
    const moment = toGlobal([0, 1, 2].map((k) => s.MC * local.along[k] + s.ML * local.round[k] + s.MT * local.out[k]));
    [g.Fx, g.Fy, g.Fz].forEach((v, k) => assert.ok(Math.abs(force[k] + v) < 1e-9, `W1 ${angle}°: force ${k}`));
    [g.Mx, g.My, g.Mz].forEach((v, k) => assert.ok(Math.abs(moment[k] + v) < 1e-9, `W1 ${angle}°: moment ${k}`));
  }
}
ok('W1 the loads and the places are the vessel\'s, in every direction');

// W2.
{
  const model = wholeShellModel(EXAMPLE);
  assert.equal(model.ok, true, model.problems.join(' '));
  assert.deepEqual(model.input.shell, { outsideDiameter: 1500, wall: 12, length: 4000 });
  assert.deepEqual(model.input.attachments.map((a) => [a.id, a.station, a.angle, a.walls, a.radius ?? [a.halfRound, a.halfAlong]]), [['A0', 1000, -0, 10, 109.55], ['A1', 2400, -90, 10, 84.15], ['A2', 3000, -180, 4, [50, 100]]]);
  assert.deepEqual(model.cases.map((c) => [c.name, Object.keys(c.loads), c.without]), [['Operating', ['A0', 'A1'], ['L1']], ['Case 1', ['A2'], ['N1', 'N2']]]);
  assert.deepEqual(wholeShellJobs(model).map((j) => [j.id, j.level, j.input.attachments.length]), [['whole-1', 1, 3], ['alone-A0', 1, 1], ['alone-A1', 1, 1], ['alone-A2', 1, 1], ['whole-0', 0, 3], ['whole-2', 2, 3]]);
  assert.equal(wholeShellKey(wholeShellModel(clone(EXAMPLE))), wholeShellKey(model));
  // The point is named as WRC 537 names it: the model's B, towards the far end, is A (a made-up answer, 5 MPa there and 1 elsewhere).
  const edge = ['A', 'B', 'C', 'D'].flatMap((p) => ['u', 'l'].map((f) => ({ place: 'EDGE', location: `${p}${f}`, longitudinal: p === 'B' ? 5 : 1, circumferential: 0, shear: 0 })));
  const madeUp = { attachments: [{ id: 'A0' }], cases: [{ attachment: 'A0', load: 'FA', unit: model.cases[0].loads.A0.FA, points: { A0: { edge, hot: [] } } }] };
  assert.deepEqual(wholeShellRows(model, { 'alone-A0': madeUp })[0].alone, { value: 5, location: 'Au' });
  const changed = (f) => { const v = clone(EXAMPLE); f(v); return wholeShellModel(v); };
  assert.notEqual(wholeShellKey(changed((v) => { v.attachments[1].attachmentStation = 2401; })), wholeShellKey(model));
  assert.notEqual(wholeShellKey(changed((v) => { v.attachments[1].loadCases[0].loads.Mt += 1; })), wholeShellKey(model));
  const same = changed((v) => { v.attachments[2].loadCases[0].name = ' operating'; });
  assert.deepEqual(same.cases.map((c) => [c.name, c.without]), [['Operating', []]], 'W2 names match whatever their case and spaces');
  const said = (f) => { const m = changed(f); assert.equal(m.ok, false); assert.equal(wholeShellKey(m), null); return m.problems.join(' '); };
  assert.match(said((v) => { v.attachments.length = 1; v.active = 0; }), /Add a second attachment/u);
  assert.match(said((v) => { v.attachments[1].attachmentStation = 1080; v.attachments[1].attachmentAngle = 0; }), /N1 and N2 overlap/u);
  assert.match(said((v) => { v.attachments[1].attachmentAngle = ''; }), /N2: enter its angle/u);
  assert.match(said((v) => { v.shell.cylinderLength = ''; }), /length/u);
  assert.match(said((v) => { v.attachments[0].loadCases.push(clone(v.attachments[0].loadCases[0])); }), /N1 has two load cases named "Operating"/u);
  assert.match(said((v) => { v.attachments[1].loadCases[0].loads.Ml = ''; }), /N2/u);
  assert.match(said((v) => { v.shell.shellType = 'SPHERE'; }), /cylinder/u);
}
ok('W2 one model of the tab\'s own references, refused in words where it cannot be');

// Two nozzles on a short, stout shell, so that it solves quickly.
const two = (more = {}) => {
  const v = clone(EXAMPLE); v.attachments.length = 2; v.active = 0;
  Object.assign(v.shell, { shellOutsideDiameter: 1000, shellThickness: 20, cylinderLength: 1500 });
  Object.assign(v.attachments[0], { attachmentStation: 750, attachmentAngle: 0 }); Object.assign(v.attachments[1], { attachmentStation: 750, attachmentAngle: 45, ...more });
  return normalizeVessel(v);
};
const solved = new Map(); // the same model is solved once
const solve = (job, level = job.level) => { const key = JSON.stringify([job.input, level]); if (!solved.has(key)) solved.set(key, slimResult(solveVesselFe(job.input, { level }))); return solved.get(key); };

// W3.
{
  const model = wholeShellModel(two()); assert.equal(model.ok, true, model.problems.join(' '));
  const at = addUpLoads(solve(wholeShellJobs(model)[1], QUICK ? 0 : 1), { A0: model.cases[0].loads.A0 }).A0.edge;
  const reference = feReferenceFor(two(), 0, 0); const tab = crossCheckWrc537(reference, { ...feOptionsFor(reference), ...(QUICK ? { patchDivisions: 12, rings: 8 } : {}) });
  const top = Math.max(...tab.rows.map((r) => r.fe)); let worst = 0;
  for (const r of tab.rows) {
    const p = at.find((q) => q.location === `${{ A: 'B', B: 'A', C: 'C', D: 'D' }[r.location[0]]}${r.location[1]}`);
    for (const [here, there] of [[p.longitudinal, r.feLongitudinal], [p.circumferential, r.feCircumferential], [p.stressIntensity, r.fe]]) worst = Math.max(worst, Math.abs(here - there) / top);
  }
  console.log(`  against the tab's cross-check: within ${(100 * worst).toFixed(2)} % of its largest`);
  assert.ok(worst < (QUICK ? 0.05 : 0.03), `W3 ${(100 * worst).toFixed(2)} %`);
}
ok('W3 one attachment alone is the tab\'s own cross-check');

// W4.
{
  const vessel = two(); vessel.attachments[1].loadCases.push({ ...clone(vessel.attachments[1].loadCases[0]), name: 'Upset', loads: { ...vessel.attachments[1].loadCases[0].loads, P: 9000 } });
  const before = JSON.stringify([vessel, checkVessel(vessel)]);
  const model = wholeShellModel(vessel); const jobs = wholeShellJobs(model); const done = {};
  assert.ok(wholeShellRows(model, done).every((r) => r.alone === null && r.whole === null && r.change === null && r.judged === null), 'W4 nothing before it is solved');
  for (const j of jobs) if (!QUICK || j.level === 1) done[j.id] = solve(j, QUICK ? 0 : j.level);
  const rows = wholeShellRows(model, done);
  assert.deepEqual(rows.map((r) => [r.name, r.caseName, r.loaded]), [['N1', 'Operating', true], ['N2', 'Operating', true], ['N1', 'Upset', false], ['N2', 'Upset', true]]);
  for (const r of rows.filter((x) => x.loaded)) assert.equal(r.change, r.whole.value / r.alone.value - 1);
  for (const r of rows.filter((x) => x.loaded)) {
    const own = addUpLoads(done[`alone-A${r.index}`], { [`A${r.index}`]: shellLoads(feReferenceFor(vessel, r.index, r.caseName === 'Upset' ? 1 : 0).loadsBase) })[`A${r.index}`].edge;
    assert.equal(r.alone.value, Math.max(...own.map((p) => p.stressIntensity)), 'W4 alone is alone, under its own case');
  }
  assert.ok(Math.abs(rows[0].change) > 0.01, 'W4 the neighbour is felt');
  assert.ok(rows[2].alone === null && rows[2].change === null && rows[2].whole.value > 0.01 * rows[0].whole.value, 'W4 not loaded, but strained by the other');
  console.log(`  45° apart: ${rows.map((r) => `${r.name} ${r.caseName} ${changeText(r.change)}`).join(', ')}`);
  if (!QUICK) assert.ok(rows.every((r) => ['PASS', 'NOT_CONVERGED', 'SINGULAR'].includes(r.judged.verdict)), 'W4 judged on three meshes'); else assert.ok(rows.every((r) => r.judged === null));
  assert.equal(JSON.stringify([vessel, checkVessel(vessel)]), before, 'W4 the vessel and its WRC 537 results are as they were');
  assert.deepEqual([null, 0.004, -0.004, 0.123, -0.2].map(changeText), ['—', 'none', 'none', '+12 %', '−20 %']);
}
ok('W4 the table shows what the attachments do to each other, and touches nothing');
