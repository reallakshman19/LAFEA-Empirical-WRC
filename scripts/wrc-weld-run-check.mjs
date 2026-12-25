/**
 * The WRC 537 tab's nozzle or pipe trunnion solved with its weld, for the fatigue screen (docs/FATIGUE.md section 10; src/app/wrc/wrc-weld-run.js, wrc-fatigue.js).
 *  V1. The model is the case's: corroded shell, the attachment's own wall and place, pad, open for a nozzle and closed for a trunnion; what is missing or cannot
 *      be meshed is said in the tab's words; a solid bar and a head have no such run (a lug: wrc-lug-weld-check.mjs).
 *  V2. The loads: at the shell's surface the model carries the case's six loads, no more (statics, through the model's own equilibrium), and each load
 *      alone pulls and presses the shell where the cross-check has it, turned end for end as docs/VESSEL-MESH.md section 5 says.
 *  V3. Solved from a case like a nozzle of tools/calculix/solid/more.json, it gives that file's numbers on both sides, above the solid's under a pull and bending.
 *  V4. The run: three meshes, kept by its sizes; changed sizes, stop and failure are said, and never give a result.
 *  V5. The screen: with the run, both sides of the weld and its own note, and it can fit; without, the cross-check as before, which gives no pass. Torsion holds a
 *      nozzle's pass and not a trunnion's. Two states take their difference; a blank load is asked for.
 *  V6. The weld leg changes no WRC 537 number.
 * WELD_RUN_QUICK=1 (the falsifiers) leaves out V3.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toeRange } from '../src/app/fatigue/hot-spot-range.js';
import { fatigueBodyHtml } from '../src/app/fatigue/fatigue-card.js';
import { NOT_READ, NOZZLE_TORSION_HELD, TRUNNION_TORSION_HELD } from '../src/app/fatigue/not-read.js';
import { solveNozzleShell, wrcLoadsToShell } from '../src/app/lafea/nozzle-shell.js';
import { buildTrunnionFe, solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { DEFAULT_CASE, calculateWrcAttachment } from '../src/app/wrc/wrc-calc.js';
import { weldBoxHtml, wrcFatigueData, wrcNotRead } from '../src/app/wrc/wrc-fatigue.js';
import { createWeldRun, hasWeldRun, weldParts, weldRunFactors, weldRunModel } from '../src/app/wrc/wrc-weld-run.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const CASE = Object.freeze({ ...DEFAULT_CASE, corrosionAllowance: 2, attachmentThickness: 8, weldLeg: 6, attachmentStation: 900 });
const LOADS = ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt'];

// V1.
{
  const { input, needs, key } = weldRunModel(CASE);
  assert.deepEqual(needs, []); assert.equal(key, JSON.stringify(input));
  assert.deepEqual([input.pipeOutsideDiameter, input.pipeWall, input.trunnionOutsideDiameter, input.trunnionWall, input.weldLeg, input.weldLink, input.open, input.pad, input.pipeLength, input.station],
    [1000, 10, 219.1, 8, 6, 'RIGID', true, null, 3000, 900]);
  const pad = weldRunModel({ ...CASE, padOutsideDiameter: 419.1, padThickness: 12 }).input.pad;
  assert.ok(Math.abs(pad.width - 100) < 1e-9 && pad.thickness === 12);
  assert.equal(weldRunModel({ ...CASE, attachmentType: 'TRUNNION', trunnionConstruction: 'HOLLOW' }).input.open, false, 'V1 a trunnion does not open the shell');
  const long = weldRunModel({ ...CASE, cylinderLength: '', attachmentStation: '' }).input;
  assert.deepEqual([long.pipeLength, long.station], [8 * 495, 4 * 495], 'V1 a blank length is 8 mean radii, as in the cross-check');
  const said = (change, words) => { const m = weldRunModel({ ...CASE, ...change }); assert.equal(m.input, null); assert.match(m.needs.join(' '), words); };
  said({ weldLeg: '' }, /^Input required: Fillet weld leg at the shell\.$/u); said({ weldLeg: '', attachmentThickness: '' }, /Wall thickness at shell \(t\), Fillet weld leg/u);
  said({ padOutsideDiameter: 419.1 }, /Pad thickness/u); said({ weldLeg: 0 }, /leg must be more than 0/u); said({ corrosionAllowance: '' }, /Corrosion allowance/u);
  said({ attachmentOutsideDiameter: 980 }, /^The nozzle is too large for this model.*the shell's mean radius/u);
  said({ padOutsideDiameter: 215, padThickness: 10 }, /wider than the attachment/u);
  assert.throws(() => buildTrunnionFe(weldRunModel({ ...CASE, attachmentStation: 200 }).input, { level: 0 }), /too near the end of the pipe/u);
  assert.equal(buildTrunnionFe({ ...input, station: undefined, pipeLength: 1000 }, { level: 0 }).geometry.L > 1000, true, 'V1 without a place, the model still makes its pipe long enough');
  assert.deepEqual([{}, { attachmentType: 'TRUNNION', trunnionConstruction: 'HOLLOW' }, { attachmentType: 'TRUNNION' }, { attachmentType: 'RECTANGULAR' }, { shellType: 'SPHERE' }].map((c) => hasWeldRun({ ...CASE, ...c })), [true, true, false, true, false]);
  ok('V1. the model is the case\'s, and what stops it is said');
}

// V4.
{
  const posted = []; const workers = []; let changes = 0;
  const run = createWeldRun({ startWorker: () => { const w = { postMessage: (m) => posted.push(m), terminate() { this.ended = true; } }; workers.push(w); return w; }, onChange: () => { changes += 1; } });
  const state = (c = CASE) => run.runOf(c).state; const result = (level) => ({ data: { ok: true, result: { level } } });
  assert.deepEqual([state(), run.runOf({ ...CASE, weldLeg: '' }).needs.length], ['none', 1]);
  run.start({ ...CASE, weldLeg: '' }); assert.equal(workers.length, 0, 'V4 nothing is solved while an input is missing');
  run.start(CASE); assert.equal(state(), 'running'); assert.ok(run.running());
  workers[0].onmessage(result(0)); assert.deepEqual([state(), run.runOf(CASE).solved, run.runOf(CASE).results.length], ['running', 1, 0], 'V4 no result before the last mesh');
  assert.equal(state({ ...CASE, weldLeg: 7 }), 'stale');
  workers[0].onmessage(result(1)); workers[0].onmessage(result(2));
  assert.deepEqual([posted.map((m) => m.level), state(), run.runOf(CASE).results.length, workers[0].ended], [[0, 1, 2], 'done', 3, true]);
  assert.deepEqual(posted[0].input, weldRunModel(CASE).input);
  assert.equal(state({ ...CASE, loads: { P: 9 }, title: 'x' }), 'done', 'V4 the loads need no new run');
  const other = { ...CASE, attachmentOutsideDiameter: 168.3 };
  run.start(other); run.stop(); assert.deepEqual([state(other), state()], ['stopped', 'done'], 'V4 a finished run is kept');
  workers[1].onmessage(result(0)); assert.equal(state(other), 'stopped', 'V4 a stopped run stays stopped');
  run.start(other); workers[2].onmessage({ data: { ok: false, error: 'The trunnion is too near the end of the pipe.' } });
  assert.deepEqual([state(other), run.runOf(other).error, run.runOf(other).results.length], ['error', 'The nozzle is too near the end of the shell.', 0]);
  assert.ok(changes >= 7); run.destroy();
  ok('V4. three meshes, kept by the sizes; stale, stopped and failed runs give nothing');
}

// V5. A made-up run: 1 MPa a kN on the shell and 3 on the nozzle under FA, 2 and 5 MPa a kN·m under any moment.
{
  const point = (place, v) => ({ place, angle: 0, face: 'outside', across: v, along: 0, shear: 0 });
  const mesh = (i, open) => ({ mesh: { unknowns: 5000 * 4 ** i }, geometry: { T: 10, Tpad: 10, tw: 8, H: 200, open, toeWeld: 6, toePad: null, weld: { link: 'RIGID' } },
    cases: Object.fromEntries(['FA', 'FL', 'FC', 'ML', 'MC', 'MT'].map((l) => [l, { round: l[0] === 'M' ? [point('WELD', 2), point('WELD_TUBE', 5)] : [point('WELD', 1), point('WELD_TUBE', 3)] }])) });
  const zero = Object.fromEntries(LOADS.map((l) => [l, 0]));
  const spots = ['A', 'B', 'C', 'D'].flatMap((a) => ['u', 'l'].map((s) => ({ location: a + s, across: 40, along: 0, shear: 0, readable: true })));
  const cross = { name: 'Hot', result: { geometry: { attachmentRadius: 100, thickness: 10 }, mesh: { dofs: 1 }, hotSpots: spots, hotSpotMeshes: [1, 4, 16].map((n) => ({ mesh: { unknowns: 1000 * n }, hotSpots: spots })) } };
  const runs = (loads, { open = true, state = 'done', run = cross, cases = [] } = {}) => ({ run, cases, weld: { run: { state, needs: [], results: state === 'done' ? [0, 1, 2].map((i) => mesh(i, open)) : [] }, name: 'Hot', loads: { ...zero, ...loads }, parts: weldParts({ attachmentType: open ? 'ROUND' : 'TRUNNION' }) } });
  const page = (r, settings = {}) => fatigueBodyHtml('wrc', { cycles: '1000', classId: 'FAT90', gammaM: 1, ...settings }, wrcFatigueData(r, settings), { withhold: Boolean(wrcNotRead(r)?.withhold) });
  const status = (html) => /data-role="wrc-fatigue-verdict" data-status="([A-Z_]+)"/u.exec(html)[1];

  const pull = runs({ P: -10000 });
  assert.deepEqual(wrcFatigueData(pull).groups[0].rows.map((r) => [r.label, r.range, r.thickness, r.verdict]), [['At the weld toe, on the shell', 10, 10, 'PASS'], ['At the weld toe, on the nozzle', 30, 8, 'PASS']]);
  assert.equal(status(page(pull)), 'OK', 'V5 with its weld it can fit'); assert.equal(wrcNotRead(pull), NOT_READ.nozzleWeld);
  assert.equal(status(page(runs({ P: -10000 }, { run: null }))), 'OK', 'V5 no cross-check is needed');
  for (const state of ['none', 'stale', 'running', 'stopped', 'error']) {
    const r = runs({ P: -10000 }, { state });
    assert.deepEqual([wrcFatigueData(r).groups[0].rows[0].range, status(page(r)), wrcNotRead(r)], [40, 'NOT_ALL_READ', NOT_READ.nozzle], `V5 ${state}: the cross-check, which gives no pass`);
    assert.match(wrcFatigueData(runs({}, { state, run: null })).problem, /solve it with its weld above, or run the shell FE cross-check/u);
  }
  // Signs kept within a case: 2 kN·m of Ml against 10 kN·m of Mc.
  assert.equal(wrcFatigueData(runs({ Ml: 2e6, Mc: -10e6 })).groups[0].rows[1].range, 40);
  // Torsion.
  const twist = runs({ P: -10000, Mt: 1000 });
  assert.equal(status(page(twist)), 'NOT_ALL_READ'); assert.ok(page(twist).includes(`No fatigue verdict: ${NOZZLE_TORSION_HELD}`)); assert.doesNotMatch(page(twist), /<td>Fits/u);
  assert.equal(status(page(runs({ P: -200000, Mt: 1000 }), { cycles: '2000000' })), 'FAILS', 'V5 one that already fails still does');
  assert.ok(page(runs({ P: -10000, Mt: 1000 }, { open: false })).includes(`No fatigue verdict: ${TRUNNION_TORSION_HELD}`), 'V5 a trunnion\'s torsion, the same');
  assert.equal(status(page(runs({ P: -10000 }, { open: false }))), 'OK');
  assert.equal(wrcNotRead(runs({}, { open: false })), NOT_READ.trunnion);
  assert.match(page(runs({ P: -10000 }, { open: false })), /At the weld toe, on the trunnion/u);
  // Between two states.
  const cases = [{ id: '0', name: 'Hot', loads: zero }, { id: '1', name: 'Cold', result: null, loads: { ...zero, P: 5000, Mt: 1000 } }, { id: '2', name: 'Blank', loads: { ...zero, P: NaN } }];
  const states = (loads, b) => { const r = runs(loads, { cases }); return [wrcFatigueData(r, { mode: 'STATES', 'B.case': b }), () => page(r, { mode: 'STATES', 'B.case': b })]; };
  const [both, html] = states({ P: -10000, Mt: 1000 }, '1');
  assert.deepEqual([both.groups[0].title, both.groups[0].rows[1].range, both.groups[0].held], ['Between Hot and Cold', 45, undefined], 'V5 the difference, for a case with no cross-check; the same torsion in both holds nothing');
  assert.equal(status(html()), 'OK');
  assert.equal(states({ P: -10000 }, '1')[0].groups[0].held, NOZZLE_TORSION_HELD); assert.equal(states({ P: -10000 }, 'zero')[0].groups[0].rows[1].range, 30);
  assert.match(states({}, '2')[0].problem, /every load of Blank/u); assert.match(states({}, '')[0].problem, /choose the second/u);
  assert.match(wrcFatigueData(runs({ Mc: NaN })).problem, /every load of Hot/u);
  // The box.
  const box = (state, more = {}) => weldBoxHtml({ weld: { parts: { tube: 'nozzle' }, run: { state, needs: [], results: [], ...more } } });
  assert.equal(weldBoxHtml({ weld: null }), ''); assert.match(box('none'), /data-act="weldRun"/u); assert.match(box('running', { solved: 1, seconds: 4 }), /1 of 3 meshes done… 4 s.*|data-act="weldStop"/u);
  assert.match(box('none', { needs: ['Input required: Fillet weld leg at the shell.'] }), /Input required: Fillet weld leg/u); assert.doesNotMatch(box('none', { needs: ['x'] }), /<button/u);
  assert.match(box('error', { error: '<b>' }), /could not be solved: &lt;b&gt;/u); assert.match(box('stale'), /sizes have changed/u); assert.doesNotMatch(box('done'), /<button/u);
  ok('V5. the screen reads the run with the weld, holds torsion, and else gives no pass');
}

// V6.
{
  const numbers = (c) => JSON.stringify(calculateWrcAttachment({ ...c, loads: DEFAULT_CASE.loads }), (k, v) => (k === 'input' || k === 'weldLeg' ? undefined : v));
  assert.equal(numbers({ ...DEFAULT_CASE, weldLeg: 6 }), numbers(DEFAULT_CASE)); assert.notEqual(numbers({ ...DEFAULT_CASE, shellThickness: 13 }), numbers(DEFAULT_CASE));
  ok('V6. the weld leg changes no WRC 537 number');
}
// V2, solved, so after the quick ones.
const solved = solveTrunnionFe(weldRunModel(CASE).input, { level: 0 });
{
  const H = solved.geometry.H; const at = [900, 0, 500]; // where the attachment meets the shell's outside
  assert.equal(solved.geometry.L, 3000);
  const sum = (f, of) => [0, 1, 2].map((i) => Object.entries(f).reduce((t, [name, v]) => t + v * of(solved.cases[name].equilibrium)[i], 0));
  const loads = { P: 1100, Vc: -700, Vl: 900, Mc: 2e6, Ml: -3e6, Mt: 5e6 };
  const f = weldRunFactors(loads, H);
  const F = sum(f, (e) => e.appliedForce); const M = sum(f, (e) => e.appliedMoment);
  // About the attachment's foot: M there = M about the origin − foot × F.
  const foot = [M[0] - (at[1] * F[2] - at[2] * F[1]), M[1] - (at[2] * F[0] - at[0] * F[2]), M[2] - (at[0] * F[1] - at[1] * F[0])];
  const near = (a, b, what) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-3 * Math.max(...b.map(Math.abs)), `V2 ${what}: ${a} against ${b}`));
  near(F, [-900, -700, -1100], 'the forces'); near(foot, [2e6, -3e6, 5e6], 'the moments at the shell\'s surface');
  // Signs against the cross-check, whose x runs the other way: its A is this model's far side.
  const unit = Object.fromEntries(LOADS.map((l) => [l, wrcLoadsToShell({ [l]: l[0] === 'M' ? 1e6 : 1000 })]));
  const plug = solveNozzleShell({ meanRadius: 495, thickness: 10, attachmentRadius: 109.55, length: 3000, station: 1500 }, unit, { plugFactor: 10 });
  const spot = (l, angle, key) => {
    const own = weldRunFactors({ [l]: l[0] === 'M' ? 1e6 : 1000 }, H); const list = solved.cases.FA.round.map((p, i) => ({ p, i })).filter(({ p }) => p.place === 'WELD' && p.face === 'outside');
    const turn = (p) => Math.abs(((((p.angle - angle) % 360) + 540) % 360) - 180); const [{ i }] = list.sort((a, b) => turn(a.p) - turn(b.p));
    return Object.entries(own).reduce((t, [name, v]) => t + v * solved.cases[name].round[i][key], 0);
  };
  const SIDES = { A: 90, B: -90, C: 180, D: 0 };
  for (const [l, places] of [['P', 'ABCD'], ['Mc', 'CD'], ['Vc', 'CD'], ['Ml', 'AB'], ['Vl', 'AB']]) for (const p of places) {
    const its = plug.cases.find((c) => c.loadCaseId === l).hotSpots.find((h) => h.location === `${p}u`).across;
    assert.equal(Math.sign(spot(l, SIDES[p], 'across')), Math.sign(its), `V2 ${l} at ${p}: ${spot(l, SIDES[p], 'across')} against ${its}`);
  }
  // Shear from torsion against that from a sideways force: they add on the same side in both models.
  const adds = (t, v) => Math.sign(t) === Math.sign(v);
  const its = (l, p) => plug.cases.find((c) => c.loadCaseId === l).hotSpots.find((h) => h.location === `${p}u`).shear;
  for (const p of 'AB') assert.equal(adds(spot('Mt', SIDES[p], 'shear'), spot('Vc', SIDES[p], 'shear')), adds(its('Mt', p), its('Vc', p)), `V2 torsion with Vc at ${p}`);
  ok('V2. the loads act at the shell\'s surface, in the cross-check\'s directions');
}

// V3.
if (process.env.WELD_RUN_QUICK !== '1') {
  const file = JSON.parse(readFileSync(new URL('../tools/calculix/solid/more.json', import.meta.url), 'utf8'));
  const row = file.rows.find((r) => r.name === 'nozzle 20 0.5 wall 0.5');
  const D = file.pipe.outsideDiameter; const T = D / 2 / (row.radius + 0.5);
  const c = { ...DEFAULT_CASE, shellOutsideDiameter: D, shellThickness: T, attachmentOutsideDiameter: row.size * D, attachmentThickness: T * row.tube, weldLeg: row.leg * T, cylinderLength: file.pipe.length, attachmentStation: file.pipe.length / 2 };
  const r = solveTrunnionFe(weldRunModel(c).input, { level: 1 });
  for (const [l, k] of [['P', 'FA'], ['Ml', 'ML'], ['Mc', 'MC'], ['Mt', 'MT']]) {
    const f = weldRunFactors({ [l]: l === 'P' ? -1000 : 1e6 }, r.geometry.H);
    const top = (place) => Math.max(...r.cases[k].round.filter((p) => p.place === place && p.face === 'outside').map((p) => toeRange({ across: f[k] * p.across, along: f[k] * p.along, shear: f[k] * p.shear }).range));
    for (const [place, side] of [['WELD', 'round'], ['WELD_TUBE', 'tube']]) assert.ok(Math.abs(top(place) / row.app[side][k] - 1) < 1e-3, `V3 ${k} ${side}: ${top(place)} against the file's ${row.app[side][k]}`);
    if (k !== 'MT') assert.ok(Math.max(top('WELD'), top('WELD_TUBE')) > Math.max(row.solid.round[k], row.solid.tube[k]), `V3 ${k} above the solid`);
  }
  ok('V3. a case gives the numbers compared with the solids');
}

console.log(`wrc-weld-run-check: ${checks} checks passed`);
