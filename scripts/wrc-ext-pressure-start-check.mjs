/**
 * The external pressure tab's starting mill tolerance and a wall typed in metres (docs/EXTERNAL-PRESSURE.md, "The start's mill
 * tolerance"; docs/TABS-2-TO-7-REVIEW.md, T7-06 and T7-07; the owner, 2026-12-27).
 *
 *  M1. the start takes 12.5 % off its wall, shown as an example value, and nothing else of the start changed.
 *  M2. what moves, moves only by the wall: the start gives what a 5.55625 mm wall without a tolerance gives.
 *  M3. a saved case keeps its results: with its tolerance, or without one, which was calculated at 0 %.
 *  M4. a wall in metres is warned about on the tab's result and in the record, with the results unchanged; no pipe of the two standards is.
 */
import assert from 'node:assert/strict';
import { DEFAULT_EXT_PRESSURE_CASE, extPressureFieldStates, normalizeExtPressureCase, runExtPressureCase, withExtPressureInput } from '../src/app/extpressure/extpressure-case.js';
import { buildExtPressureRecordHtml } from '../src/app/extpressure/extpressure-record.js';
import { bressePressure, donnellPressure } from '../src/app/extpressure/extpressure-theory.js';
import { runUg28Case } from '../src/app/extpressure/ug28-case.js';
import { PIPE_DIMENSIONS } from '../src/data/pipe-dimensions.js';

const ok = (name) => console.log(`  ok   ${name}`);
const close = (a, b, name) => assert.ok(Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)), `${name}: ${a}, not ${b}`);
const copy = (v) => JSON.parse(JSON.stringify(v));
const start = normalizeExtPressureCase({});
const pipe = (part, c = start) => ({ ...c, pipe: { ...c.pipe, ...part } });
const table = (c, chart = 'CS-2') => runUg28Case({ ...c, ug28: { ...c.ug28, chart } }).shell;
const numbers = (c) => { const r = runExtPressureCase(c); return { ok: r.ok, input: r.input, spec: r.spec, donnell: r.donnell, bresse: r.bresse, typed: runUg28Case(r.case), cs2: table(r.case), ha5: table(r.case, 'HA-5') }; };
const TOLERANCE = 'pipe.millTolerance';

// The tab's start until 2026-12-27, and what it gave: Donnell, Bresse, and UG-28 with CS-2 at 20 °C (MPa).
const EARLIER = { version: 2, pipe: { nps: '24', schedule: 'B36.10M:6.35', outsideDiameter: 610, wall: 6.35, corrosionAllowance: 0, millTolerance: 0 }, rings: { spacing: 3000, endLoad: true } };
const GAVE = [1.3247416029689807, 0.5116631733096901, 0.3536233144279489];

{
  assert.deepEqual(start, normalizeExtPressureCase(DEFAULT_EXT_PRESSURE_CASE), 'M1 nothing saved: the start');
  assert.deepEqual(start.pipe, { ...EARLIER.pipe, millTolerance: 12.5 }, 'M1 the tolerance, and no other value of the pipe'); assert.deepEqual(start.rings, EARLIER.rings);
  close(runExtPressureCase(start).input.t, 6.35 * 0.875, 'M1 the wall used');
  assert.deepEqual(extPressureFieldStates(start)[TOLERANCE], { state: 'example', text: 'Source: Example (not from a workbook)' }, 'M1 its source, as the other starting values');
  assert.equal(extPressureFieldStates(pipe({ millTolerance: 10 }))[TOLERANCE].text, 'Source: Typed');
  ok('M1 the start has a mill tolerance of 12.5 %, and no other change');
}

{
  const r = numbers(start);
  assert.deepEqual(r, numbers(pipe({ wall: 6.35 * 0.875, millTolerance: 0 })), 'M2 the same as that wall without a tolerance');
  const wall = { Rm: (610 - 5.55625) / 2, t: 5.55625, L: 3000, E: 200000, nu: 0.3, endLoad: true };
  close(r.donnell.p, donnellPressure(wall).p, 'M2 Donnell'); close(r.bresse, bressePressure(wall), 'M2 Bresse');
  assert.deepEqual([r.donnell.p, r.bresse, r.cs2.Pa, r.typed.shell.doT].map((v) => Number(v.toFixed(4))), [1.0142, 0.3414, 0.2545, 109.7863], 'M2 as recorded');
  ok('M2 the start\'s results move only by its wall');
}

{
  const gives = (raw, name) => { const r = numbers(raw); [r.donnell.p, r.bresse, r.cs2.Pa].forEach((v, i) => close(v, GAVE[i], name)); return r; };
  const saved = gives(copy(EARLIER), 'M3 saved at 0 %');
  const without = copy(EARLIER); delete without.pipe.millTolerance;
  for (const [name, raw] of [['a pipe without a tolerance', without], ['the oldest version', { ...without, version: 1 }], ['no pipe at all', { version: 2, title: 'Mine' }], ['only its material', { material: { composition: '' } }]]) {
    assert.deepEqual(gives(raw, `M3 ${name}`).input, saved.input, `M3 ${name}`);
    const once = normalizeExtPressureCase(raw); assert.equal(once.pipe.millTolerance, 0); assert.deepEqual(normalizeExtPressureCase(copy(once)), once, `M3 ${name}, saved and opened again`);
  }
  for (const own of [0, 5, 12.5, '']) assert.equal(normalizeExtPressureCase(copy(pipe({ millTolerance: own }))).pipe.millTolerance, own, `M3 ${own} stays, a blank one too`);
  assert.equal(runExtPressureCase(pipe({ millTolerance: '' })).ok, false, 'M3 a blank is asked for');
  assert.equal(withExtPressureInput(normalizeExtPressureCase(copy(EARLIER)), 'pipe.wall', 8).pipe.millTolerance, 0, 'M3 another input leaves it');
  assert.match(extPressureFieldStates(normalizeExtPressureCase(without))[TOLERANCE].text, /^Source: Typed, or the start before 27 December 2026 \(0 %\)$/u, 'M3 its source does not say that somebody typed it');
  ok('M3 a saved case opens with the results it had');
}

{
  const metres = runExtPressureCase(pipe({ wall: 0.00635 }));
  assert.match(metres.warning, /^Check the wall: 0\.00635 mm is less than a thousandth of the outside diameter, 610 mm\. .*Was it typed in metres\? The results below are for the wall as typed\.$/u);
  assert.equal(metres.ok, true, 'M4 a warning, not a refusal');
  const t = 0.00635 * 0.875; const wall = { Rm: (610 - t) / 2, t, L: 3000, E: 200000, nu: 0.3, endLoad: true };
  close(metres.donnell.p, donnellPressure(wall).p, 'M4 Donnell as typed'); close(metres.bresse, bressePressure(wall), 'M4 Bresse as typed'); close(metres.input.t, t, 'M4 the FE\'s wall as typed');
  assert.match(runUg28Case(metres.case).shell.error, /above Figure G's last line/u, 'M4 UG-28 stops by itself, as before');
  const stopped = runExtPressureCase(pipe({ wall: 0.00635, corrosionAllowance: 1 }));
  assert.equal(stopped.ok, false); assert.match(stopped.warning, /Was it typed in metres\?$/u, 'M4 no wall left: the warning says why, and names no results');
  assert.equal(runExtPressureCase(start).warning, ''); assert.equal(runExtPressureCase(pipe({ wall: '' })).warning, '', 'M4 a blank is asked for');
  assert.equal(runExtPressureCase(pipe({ outsideDiameter: 1000, wall: 1 })).warning, '', 'M4 exactly a thousandth');
  let n = 0;
  for (const { sizes } of Object.values(PIPE_DIMENSIONS)) for (const [nps, , D, walls] of sizes) for (const [, w] of walls) { n += 1; assert.equal(runExtPressureCase(pipe({ outsideDiameter: D, wall: w })).warning, '', `M4 NPS ${nps}, ${w}`); assert.notEqual(runExtPressureCase(pipe({ outsideDiameter: D, wall: w / 1000 })).warning, '', `M4 NPS ${nps}, ${w} in metres`); }
  const record = (c) => buildExtPressureRecordHtml(c, { generatedAt: new Date(0) });
  assert.match(record(pipe({ wall: 0.00635 })), /data-role="record-size-warning"><strong>Check the wall: 0\.00635 mm/u); assert.doesNotMatch(record(start), /record-size-warning/u);
  assert.match(record(start), /<td>Mill tolerance<\/td><td class="n">12\.5<\/td><td>%<\/td><td>Source: Example \(not from a workbook\)<\/td>/u, 'M4 the record names the tolerance and its source');
  ok(`M4 a wall in metres is warned about, and none of the ${n} walls in the tables`);
}
console.log('wrc-ext-pressure-start: 4 checks passed');
