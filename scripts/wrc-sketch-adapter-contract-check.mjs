/**
 * Modelling tool spec, core step C2: every drawing adapter keeps the adapter contract (src/app/sketch/
 * adapter-contract.js), and the contract catches each way of breaking it.
 *
 * Checks (criteria C2-AC1 … C2-AC8 in docs/modelling-tool/work-packages.json):
 *  1. every adapter in src/app/sketch/adapters.json loads from its path and passes checkAdapter on its fixtures;
 *     the ids are unique;
 *  2. a toy adapter that keeps the contract passes; the same adapter broken one way at a time is caught by the
 *     rule for that way: an invalid scene (AC1), a field it does not list or never draws (AC2), a value that is
 *     not a number or blank when needed (AC3), a scene() that changes the model (AC4) or is not the same twice
 *     (AC5), a read-only adapter that can write (AC6), a snapshot that depends on the selection (AC7), a printed
 *     drawing with hooks or CSS variables (AC8);
 *  3. the WRC adapter: value() is in the display units (a length in inches in US), the snapshot ignores the
 *     selection and the load case, and commit writes the form box and fires its input event.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkAdapter } from '../src/app/sketch/adapter-contract.js';
import { wrcVesselAdapter } from '../src/app/wrc/vessel-sketch.js';
import { FIXTURES as WRC_FIXTURES } from './wrc-vessel-sketch-fixtures.mjs';

// 1. Every registered adapter keeps the contract.
const registry = JSON.parse(fs.readFileSync('src/app/sketch/adapters.json', 'utf8'));
assert.ok(Array.isArray(registry.adapters) && registry.adapters.length >= 1, 'at least one adapter is registered');
const ids = registry.adapters.map((r) => r.id);
assert.equal(new Set(ids).size, ids.length, 'adapter ids are unique');
let checked = 0;
for (const entry of registry.adapters) {
  for (const k of ['module', 'fixtures']) assert.ok(fs.existsSync(entry[k]), `${entry.id}: ${entry[k]} exists`);
  const adapter = (await import(pathToFileURL(entry.module).href))[entry.export];
  const { FIXTURES } = await import(pathToFileURL(entry.fixtures).href);
  assert.equal(adapter?.id, entry.id, `${entry.module} exports ${entry.export} with id ${entry.id}`);
  assert.deepEqual(checkAdapter(adapter, FIXTURES), [], `${entry.id} keeps the adapter contract`);
  checked += 1;
}

// 2. The contract catches each way of breaking it, on a toy adapter. Its model: two boxes, one of them selected.
const toyScene = (m, view) => ({
  view, width: 200, height: 100, title: 'Toy', label: 'Two boxes', selectAttribute: 'data-box',
  items: [
    { id: 'w', kind: 'dimension', layer: 'dims', x1: 10, y1: 90, x2: 10 + m.w, y2: 90, text: `${m.w} mm`, field: 'w', label: `Width ${m.w} mm` },
    ...m.boxes.map((b, i) => (i === m.sel
      ? { id: `box${i}`, kind: 'rect', layer: 'base', x: b, y: 10, w: m.w, h: 20, style: { fill: 'att', stroke: 'line' } }
      : { id: `box${i}`, kind: 'group', layer: 'others', select: i, label: `Select box ${i}`, items: [{ id: `box${i}-body`, kind: 'rect', x: b, y: 10, w: m.w, h: 20, style: { fill: 'hidden' } }] })),
  ],
});
const toy = () => ({
  id: 'toy', views: ['top'], readOnly: false,
  fields: { w: { name: 'Width', kind: 'length', min: 0 } },
  scene: (m, view) => toyScene(m, view),
  value: (m, field) => String(m[field]),
  commit: () => {},
  selected: (m, i) => ({ ...m, sel: i }),
  snapshot: (m) => JSON.stringify({ w: m.w, boxes: m.boxes }),
});
const model = { w: 30, boxes: [10, 100], sel: 0 };
const fixtures = [{ name: 'two', model }];
assert.deepEqual(checkAdapter(toy(), fixtures), [], 'the toy adapter keeps the contract');
const caught = (change, pattern, why) => {
  const a = toy();
  change(a);
  const problems = checkAdapter(a, structuredClone(fixtures));
  assert.ok(problems.some((p) => pattern.test(p)), `${why}: expected ${pattern}, got ${JSON.stringify(problems.slice(0, 4))}`);
};
caught((a) => { a.scene = (m, v) => ({ ...toyScene(m, v), items: [...toyScene(m, v).items, { id: 'w', kind: 'line', layer: 'base', x1: 0, y1: 0, x2: 1, y2: 1 }] }); },
  /toy two top (SI|US): w: the id is used twice/u, 'AC1: an invalid scene');
caught((a) => { a.scene = (m, v) => ({ ...toyScene(m, v), width: NaN }); }, /width is not a positive number/u, 'AC1: a scene with no size');
caught((a) => { a.fields = {}; }, /w edits w, which the adapter does not list/u, 'AC2: a field drawn but not listed');
caught((a) => { a.fields = { ...a.fields, h: { name: 'Height', kind: 'length' } }; }, /field h is listed but no fixture draws it/u, 'AC2: a field listed but never drawn');
caught((a) => { a.fields = { w: { name: 'Width', kind: 'weight' } }; }, /field w has an unknown kind "weight"/u, 'AC2: a field of an unknown kind');
caught((a) => { a.value = () => '30 mm'; }, /value\(w\) is "30 mm", not a number/u, 'AC3: a value with its unit in it');
caught((a) => { a.value = () => ''; }, /value\(w\) is empty, but the field is needed/u, 'AC3: a needed value left blank');
caught((a) => { a.value = () => 30; }, /value\(w\) is not text/u, 'AC3: a value that is not text');
caught((a) => { a.scene = (m, v) => { m.w += 1; return toyScene(m, v); }; }, /scene\(\) changed the model/u, 'AC4: a scene() that changes the model');
let calls = 0;
caught((a) => { a.scene = (m, v) => { calls += 1; return { ...toyScene(m, v), label: `call ${calls}` }; }; }, /gave a different scene the second time/u, 'AC5: a scene() that is not the same twice');
caught((a) => { a.readOnly = true; }, /read-only, but has commit/u, 'AC6: a read-only adapter with commit');
caught((a) => { a.readOnly = true; delete a.commit; a.move = () => {}; }, /read-only, but has move/u, 'AC6: a read-only adapter with move');
caught((a) => { a.readOnly = true; delete a.commit; }, /edits w, but the adapter is read-only/u, 'AC6: a read-only scene with a field');
caught((a) => { delete a.commit; }, /can be edited, but has no commit\(\)/u, 'AC6: an editable adapter with no commit');
caught((a) => { a.snapshot = (m) => JSON.stringify(m); }, /selecting 1 changes the snapshot/u, 'AC7: a snapshot with the selection in it');
caught((a) => { delete a.selected; }, /the scene selects, but the adapter has no selected\(\)/u, 'AC7: no way to select');
caught((a) => { a.scene = (m, v) => ({ ...toyScene(m, v), items: [...toyScene(m, v).items, { id: 'raw', kind: 'text', layer: 'base', x: 0, y: 0, text: 'var(--ui-text)' }] }); },
  /the printed drawing has a CSS variable/u, 'AC8: a CSS variable in print');
assert.match(checkAdapter(toy(), [])[0], /no fixtures/u, 'an adapter with no fixtures is not checked as passing');

// 3. The WRC adapter in particular.
const one = WRC_FIXTURES.find((f) => f.name === 'CASE_DEFAULT').model;
const mm = Number(wrcVesselAdapter.value(one, 'shellThickness', 'SI'));
assert.ok(mm > 0, 'the thickness is shown in mm in SI');
assert.ok(Math.abs(Number(wrcVesselAdapter.value(one, 'shellThickness', 'US')) - mm / 25.4) < 1e-9, 'and in inches in US');
assert.equal(wrcVesselAdapter.value(WRC_FIXTURES.find((f) => f.name === 'EDGE_NO_LENGTH').model, 'cylinderLength', 'SI'), '', 'a blank optional field shows blank');
const many = WRC_FIXTURES.find((f) => f.name === 'TWO_NOZZLES_LUG #0').model;
const other = { ...wrcVesselAdapter.selected(many, 2), attachments: many.attachments.map((a) => ({ ...a, activeCase: 1 })) };
assert.equal(wrcVesselAdapter.snapshot(other), wrcVesselAdapter.snapshot(many), 'the snapshot ignores the selected attachment and load case');
assert.notEqual(wrcVesselAdapter.snapshot({ ...many, shell: { ...many.shell, shellThickness: 99 } }), wrcVesselAdapter.snapshot(many), 'but not an input');
assert.equal(wrcVesselAdapter.selected(many, 9), many, 'selecting an attachment that is not there changes nothing');
const fired = [];
const formBox = { value: '12', dispatchEvent: (e) => fired.push(e.type) };
const root = { querySelector: (sel) => (sel === '[data-k="shellThickness"]' ? formBox : null) };
wrcVesselAdapter.commit('shellThickness', '14', root);
assert.deepEqual([formBox.value, fired], ['14', ['input']], 'commit writes the form box and fires input');
wrcVesselAdapter.commit('shellThickness', '14', root);
assert.equal(fired.length, 1, 'an unchanged value fires nothing');
wrcVesselAdapter.commit('noSuchField', '1', root);
assert.equal(fired.length, 1, 'a field with no form box does nothing');

console.log(`wrc-sketch-adapter-contract-check: ${checked} registered adapter(s) keep the contract (${WRC_FIXTURES.length} WRC fixtures, SI and US); each of the 8 rules catches its break. PASS`);
