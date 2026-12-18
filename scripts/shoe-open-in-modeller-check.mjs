/**
 * Decision 25, batch 5b (SHOE-B5-AC1, the round trip): "Open in modeller" both ways is exact.
 * Runs everywhere, CI included (the modeller's analytic evaluator; the page itself runs in e2e/shoe-open-in-modeller.spec.js).
 *
 *  1. Tab → modeller → tab changes nothing: every arrangement A–K, with and without a pad, on 4", 10", 24" and 48"
 *     pipes, and shoes of their own plates (off-centre, odd decimals), come back as the very same case; the model
 *     is the pipe (its outside diameter and wall) with the shoe half way along, underneath, and evaluates cleanly.
 *  2. An edit in the modeller is the same shoe on the tab: a plate's length, position and height, the pad's width
 *     and thickness, and the pipe come back as edited; plates no longer the arrangement's become the shoe's own;
 *     opened again, the edited case gives the same shoe. The loads, materials and criteria never change; the weld leg
 *     travels as the weld's size (5c2), and a model without the weld leaves the tab's leg.
 *  3. What changed is listed in plain words; nothing is listed when nothing changed.
 *  4. Refusals, each in plain words: no shoe, a shoe not on a straight pipe made here, a plate no longer a
 *     rectangle, a plate moved up, plates of different heights, a pad and its cut of different thickness.
 *  5. Sending to the tab writes the tab's case, the record its Undo uses, and opens the Pipe shoe sub-tab.
 */
import assert from 'node:assert/strict';
import { createDocument, createEvaluator } from '../src/app/modeller/document.js';
import { operations } from '../src/app/modeller/analytic-operations.js';
import { clean, mergeShoe, readShoe, shoeChanges, shoeModel, shoePipeLength, shoePrefixes, SHOE_PLACE } from '../src/app/modeller/pipe-shoe-link.js';
import { modellerShoe } from '../src/app/modeller/pipe-shoe-source.js';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, shoePlates } from '../src/app/shoe/shoe-case.js';
import { SHOE_TYPES } from '../src/app/shoe/shoe-model.js';

const engine = createEvaluator(operations);
const roundTrip = (c) => mergeShoe(c, readShoe(shoeModel(c).features, 'shoe', { hint: shoePlates(normalizeShoeCase(c).shoe) }));
const withCase = (over) => normalizeShoeCase({ ...structuredClone(DEFAULT_SHOE_CASE), ...over });
const edit = (features, id, params) => features.map((f) => (f.id === id ? { ...f, params: { ...f.params, ...params } } : f));

// 1. Tab → modeller → tab.
const PIPES = [[114.3, 6.02], [273.05, 9.27], [609.6, 9.53], [1219.2, 12.7]];
let trips = 0;
for (const [od, wall] of PIPES) {
  for (const type of Object.keys(SHOE_TYPES)) {
    for (const on of [true, false]) {
      const R = od / 2;
      const c = withCase({
        pipe: { ...DEFAULT_SHOE_CASE.pipe, outsideDiameter: od, wall },
        pad: { ...DEFAULT_SHOE_CASE.pad, on, length: 700, width: Math.min(0.9 * R * Math.PI / 2, 600) + 0.123, thickness: wall },
        shoe: { ...DEFAULT_SHOE_CASE.shoe, type, webLength: 300, gussetLength: Math.min(120, 0.6 * R), plateThickness: 12.5, height: 187.3 },
      });
      if (on && Math.max(...shoePlates(c.shoe).map((p) => Math.abs(p.y) + p.length)) > 0.9 * R) continue;
      let model;
      try { model = shoeModel(c); } catch (error) { if (/wider than the pipe|reach past the pad/.test(error.message)) continue; throw error; }
      const e = engine.evaluate(createDocument(model.features, 0));
      assert.deepEqual([...e.diagnostics], [], `${od} ${type} pad ${on}: the model evaluates cleanly`);
      const byId = new Map(model.features.map((f) => [f.id, f]));
      assert.deepEqual(byId.get('pipe-section').params, { outerRadius: od / 2, thickness: wall }, `${od} ${type}: the tab's pipe`);
      assert.equal(byId.get('pipe-path').params.length, shoePipeLength({ ...modellerShoe(c) }), `${od} ${type}: the pipe's length`);
      assert.equal(byId.get('shoe-placed').params.station, SHOE_PLACE.station);
      assert.equal(byId.get('shoe-placed').params.azimuth, 180, `${od} ${type}: underneath`);
      assert.equal(model.attachment, on ? 'shoe-on-pad' : 'shoe-attachment');
      const back = roundTrip(c);
      assert.deepEqual(back, c, `${od} ${type} pad ${on}: the round trip is exact`);
      assert.deepEqual(shoeChanges(c, back), [], `${od} ${type} pad ${on}: nothing listed as changed`);
      trips += 1;
    }
  }
}
assert.ok(trips >= 50, `enough shoes tried (${trips})`);

// Shoes of their own plates: off-centre, odd decimals, both kinds, a square plate.
const own = withCase({
  title: 'Own plates',
  pad: { ...DEFAULT_SHOE_CASE.pad, on: true, length: 456.789, width: 333.333333333, thickness: 9.123 },
  shoe: { ...DEFAULT_SHOE_CASE.shoe, height: 200.1, plates: [
    { id: 'a', kind: 'web', x: 37.1, y: 12.3456789, length: 301.7, thickness: 9.9, faces: 'both' },
    { id: 'b', kind: 'gusset', x: -80.05, y: 0.1, length: 99.99, thickness: 11 },
    { id: 'c', kind: 'gusset', x: 150.5, y: 0.1, length: 12, thickness: 12 },
  ] },
});
assert.deepEqual(roundTrip(own), own, 'own plates: the round trip is exact');
const square = readShoe(shoeModel(own).features, 'shoe', { hint: shoePlates(own.shoe) }).plates[2];
assert.equal(square.kind, 'gusset', 'a square plate keeps the kind the tab gave it');
assert.equal(readShoe(shoeModel(own).features).plates[2].kind, 'web', 'with no hint a square plate is a web');
for (const height of [0.1 + 9.2, 123.456789012, 250, 1e3 / 3]) {
  const c = withCase({ shoe: { ...DEFAULT_SHOE_CASE.shoe, height: Number(height.toFixed(9)) } });
  assert.deepEqual(roundTrip(c), c, `height ${height}: exact to 9 decimals`);
}
assert.equal(clean(0.30000000000000004), 0.3);
assert.ok(Object.is(clean(-0), 0), 'no minus zero');

// 2. An edit in the modeller is the same shoe on the tab.
const base = withCase({});
const model = shoeModel(base).features;
assert.deepEqual(shoePrefixes(model), ['shoe']);
const overlap = -model.find((f) => f.id === 'shoe-placed').params.offset;
let edited = edit(model, 'shoe-plate-1', { points: JSON.stringify([[-175, -5], [175, -5], [175, 5], [-175, 5]]) });
edited = edit(edited, 'shoe-plate-2-at', { dx: 10 });
for (const id of ['shoe-plate-1', 'shoe-plate-2', 'shoe-plate-3']) edited = edit(edited, id, { depth: 250 + overlap });
edited = edit(edited, 'shoe-reinforcement', { bandThickness: 12 });
edited = edit(edited, 'shoe-pad-cut', { bandThickness: 12 });
const R = base.pipe.outsideDiameter / 2;
edited = edit(edited, 'shoe-pad-footprint', { points: JSON.stringify([[-200, -100], [200, -100], [200, 100], [-200, 100]]) });
edited = edit(edited, 'pipe-section', { thickness: 12.7 });
const read = readShoe(edited, 'shoe', { hint: shoePlates(base.shoe) });
assert.equal(read.plates[0].length, 350, 'a plate made longer comes back longer');
assert.equal(read.plates[1].x, 10, 'a plate moved comes back moved');
assert.equal(read.height, 250, 'the plates made taller: the shoe height');
assert.deepEqual(read.pad, { length: 400, width: clean(2 * R * Math.asin(100 / R)), thickness: 12 }, 'the pad as edited, its width the arc of its chord');
assert.equal(read.wall, 12.7, 'the pipe wall as edited');
const merged = mergeShoe(base, read);
assert.ok(Array.isArray(merged.shoe.plates), 'plates no longer the arrangement\'s become the shoe\'s own');
assert.deepEqual(merged.shoe.plates.map((p) => p.id), ['web-1', 'gusset-2', 'gusset-3'], 'the arrangement\'s plate names kept');
assert.equal(merged.shoe.height, 250); assert.equal(merged.pad.thickness, 12); assert.equal(merged.pipe.wall, 12.7);
for (const key of ['title', 'cases', 'materials', 'criteria', 'pressure', 'supports', 'sizes', 'report']) assert.deepEqual(merged[key], base[key], `${key} never changes`);
assert.equal(merged.shoe.weldLeg, base.shoe.weldLeg, 'the weld leg comes back as it went');
// The weld leg (5c2): it travels as the weld's size; a model without the weld leaves the tab's leg.
const legEdited = mergeShoe(base, readShoe(edit(model, 'shoe-weld', { size: 8.5 })));
assert.equal(legEdited.shoe.weldLeg, 8.5, 'the weld made bigger in the modeller: the weld leg');
assert.deepEqual(shoeChanges(base, legEdited).map((x) => `${x.what}: ${x.was} → ${x.now}`), ['Weld leg, mm: 6 → 8.5'], 'and only it is listed');
assert.equal(mergeShoe(base, readShoe(model.filter((f) => f.id !== 'shoe-weld'))).shoe.weldLeg, base.shoe.weldLeg, 'no weld in the model: the tab keeps its leg');
assert.deepEqual(roundTrip(withCase({ shoe: { ...DEFAULT_SHOE_CASE.shoe, weldLeg: 7.25 } })).shoe.weldLeg, 7.25, 'any weld leg round-trips');
assert.throws(() => readShoe(edit(model, 'shoe-weld', { size: 0 })), /The weld \(shoe-weld\) is not a weld interface with a size more than 0/, 'a weld of no size is refused');
assert.deepEqual(merged.pipe.millTolerance, base.pipe.millTolerance); assert.equal(merged.pipe.corrosionAllowance, base.pipe.corrosionAllowance);
assert.deepEqual(readShoe(shoeModel(merged).features, 'shoe', { hint: shoePlates(merged.shoe) }), read, 'opened again, the edited case is the same shoe');
assert.deepEqual(roundTrip(merged), merged, 'and its round trip is exact');
// Only the height changed: the arrangement stays an arrangement.
const taller = mergeShoe(base, readShoe(['shoe-plate-1', 'shoe-plate-2', 'shoe-plate-3'].reduce((f, id) => edit(f, id, { depth: 210 + overlap }), model)));
assert.equal(taller.shoe.plates, null, 'the same plates keep the arrangement');
assert.equal(taller.shoe.type, base.shoe.type); assert.equal(taller.shoe.height, 210);
// The pad taken away in the modeller.
const noPad = model.filter((f) => !f.id.startsWith('shoe-pad') && f.id !== 'shoe-reinforcement' && f.id !== 'shoe-on-pad');
const padOff = mergeShoe(base, readShoe(noPad));
assert.equal(padOff.pad.on, false, 'no pad in the model: the pad is off');
assert.deepEqual({ ...padOff.pad, on: true }, base.pad, 'its sizes are kept for when it is turned on again');

// 3. What changed, in plain words.
const changes = shoeChanges(base, merged);
const said = changes.map((x) => `${x.what}: ${x.was} → ${x.now}`);
for (const want of ['Pipe wall, mm: 9.27 → 12.7', 'Shoe height, mm: 200 → 250', 'Pad thickness, mm: 9.27 → 12', 'Plates: arrangement E → your own plates (3)', 'Plate 1 length, mm: 300 → 350', 'Plate 2 x: 0 → 10']) {
  assert.ok(said.includes(want), `listed: ${want} (got ${said.join(' | ')})`);
}
assert.ok(said.some((s) => s.startsWith('Pad width, mm: 300 → ')), 'the pad width listed');

// 4. Refusals.
const refuses = (features, re, what) => assert.throws(() => readShoe(features), re, what);
refuses(model.filter((f) => !f.id.startsWith('shoe-')), /no pipe shoe "shoe" in this model/, 'no shoe');
refuses(edit(model, 'shoe-plate-2', { points: JSON.stringify([[0, 0], [10, 0], [5, 10]]) }), /Plate 2 is no longer a rectangle/, 'a triangle');
refuses(edit(model, 'shoe-plate-1-at', { dz: 5 }), /Plate 1 was moved up or down/, 'a plate lifted');
refuses(edit(model, 'shoe-plate-3', { depth: 300 }), /not all the same height/, 'plates of different heights');
refuses(edit(model, 'shoe-reinforcement', { bandThickness: 15 }), /pad-cut\) is 9.27 mm thick and the pad 15 mm/, 'a pad thicker than its cut');
refuses(edit(model, 'shoe-pad-footprint', { points: JSON.stringify([[-200, -150], [200, -150], [200, 150], [-200, 150]]) }), /300 mm across, as wide as the pipe or wider/, 'a pad wider than the pipe');
refuses(model.map((f) => (f.id === 'pipe' ? { ...f, op: 'sweep-annulus-x' } : f)), /not on a straight pipe made here/, 'another host');
assert.throws(() => shoeModel(withCase({ pipe: { ...DEFAULT_SHOE_CASE.pipe, wall: 200 } })), /wall less than half the diameter/, 'an impossible pipe');

// 5. Sending to the tab (localStorage as a plain map).
const memory = new Map();
globalThis.localStorage = { getItem: (k) => (memory.has(k) ? memory.get(k) : null), setItem: (k, v) => memory.set(k, String(v)), removeItem: (k) => memory.delete(k) };
const { CASE_KEY, FROM_MODELLER_KEY } = await import('../src/app/shoe/shoe-lazy.js');
const { sendShoeToTab, SHOE_TAB_URL } = await import('../src/app/modeller/pipe-shoe-link-ui.js');
memory.set(CASE_KEY, JSON.stringify(base));
const sent = sendShoeToTab(edited, 'shoe');
assert.deepEqual(JSON.parse(memory.get(CASE_KEY)), merged, 'the tab\'s case is the merged case');
const record = JSON.parse(memory.get(FROM_MODELLER_KEY) ?? 'null');
assert.ok(record, 'a record is kept for the tab\'s Undo');
assert.deepEqual(record.before, base, 'the record keeps the case before, for the tab\'s Undo');
assert.deepEqual(record.after, merged); assert.deepEqual(record.changes, sent);
assert.equal(memory.get('lafea-emp-app/empirical-subview'), 'SHOE', 'the Pipe shoe sub-tab opens');
assert.equal(SHOE_TAB_URL, './index.html#EMPIRICAL');

console.log(`PASS shoe-open-in-modeller: ${trips + 1} shoes round-trip exactly (A–K, pad or not, 4" to 48", and own plates); edits in the modeller (the weld leg too) come back as the same shoe, loads and criteria untouched; changes listed; refusals in plain words`);
