/**
 * Decision 25, batch 3b (SHOE-B3-AC1, SHOE-B3-AC3): editing a shoe's plates, and undo.
 *
 *  1. An arrangement turned into its own plates gives exactly the same results as the arrangement (every load case,
 *     every check), and a saved project keeps the plates.
 *  2. Moving a plate snaps its centre to the grid (5 mm; 1 mm; none), changes only that plate and never the input;
 *     the results then equal the engines run by hand on the moved plates.
 *  3. Adding a web or gusset gives it a fresh id and a size; removing one takes only it; updating keeps the id.
 *  4. Problems in the plates are named (a zero length, a plate on another) and stop the run; an arrangement's
 *     dimensions are not asked for once the shoe has its own plates.
 *  5. Undo: each change is one step; changes with the same key (one drag, typing in one field) are one step until
 *     sealed; redo is cleared by a new change; undo and redo walk back and forth exactly.
 */
import assert from 'node:assert/strict';
import { DEFAULT_SHOE_CASE, isCustomShoe, normalizeShoeCase, runShoeCase, shoePlates } from '../src/app/shoe/shoe-case.js';
import { SNAP_MM, addPlate, createHistory, editablePlates, movePlate, removePlate, updatePlate } from '../src/app/shoe/shoe-edit.js';
import { kelloggShoeCheck } from '../src/app/shoe/shoe-kellogg.js';
import { shoeOutline } from '../src/app/shoe/shoe-model.js';
import { shoeWeldCheck } from '../src/app/shoe/shoe-weld.js';
import { buildProject, readProject } from '../src/app/project/project-file.js';
import { vesselFromCase } from '../src/app/wrc/vessel-model.js';
import { DEFAULT_CASE } from '../src/app/wrc/wrc-calc.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const close = (a, b, what, rel = 1e-12) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
const ratios = (r) => r.cases.map((c) => c.items.map((i) => i.ratio));

// 1. Own plates = the arrangement.
for (const type of ['A', 'D', 'E', 'H', 'K']) {
  const base = normalizeShoeCase({ ...clone(DEFAULT_SHOE_CASE), shoe: { ...DEFAULT_SHOE_CASE.shoe, type } });
  assert.equal(isCustomShoe(base.shoe), false);
  const own = normalizeShoeCase({ ...base, shoe: { ...base.shoe, plates: editablePlates(shoePlates(base.shoe)) } });
  assert.equal(isCustomShoe(own.shoe), true);
  const a = runShoeCase(base); const b = runShoeCase(own);
  assert.equal(a.ok && b.ok, true, `${type}: both run`);
  assert.deepEqual(ratios(b), ratios(a), `${type}: its own plates give the arrangement's results`);
  const read = readProject(JSON.parse(JSON.stringify(buildProject({ vessel: vesselFromCase(DEFAULT_CASE), shoe: own }))));
  assert.deepEqual(read.shoe.shoe.plates, own.shoe.plates, `${type}: the project keeps the plates`);
}
// 2. Moving.
const start = editablePlates(shoePlates(normalizeShoeCase(DEFAULT_SHOE_CASE).shoe));
{
  const before = JSON.stringify(start);
  const id = start[0].id;
  const moved = movePlate(start, id, 12.4, -7.6);
  assert.equal(JSON.stringify(start), before, 'the input is never changed');
  assert.equal(SNAP_MM, 5);
  assert.deepEqual([moved[0].x, moved[0].y], [Math.round((start[0].x + 12.4) / 5) * 5, Math.round((start[0].y - 7.6) / 5) * 5], 'snapped to 5 mm');
  assert.deepEqual(moved.slice(1), start.slice(1), 'only that plate moves');
  const fine = movePlate(start, id, 12.4, -7.6, { snap: 1 });
  assert.deepEqual([fine[0].x, fine[0].y], [Math.round(start[0].x + 12.4), Math.round(start[0].y - 7.6)]);
  const free = movePlate(start, id, 12.4, -7.6, { snap: 0 });
  close(free[0].x, start[0].x + 12.4, 'no snap: x'); close(free[0].y, start[0].y - 7.6, 'no snap: y');

  const c = normalizeShoeCase({ ...clone(DEFAULT_SHOE_CASE), shoe: { ...DEFAULT_SHOE_CASE.shoe, plates: moved } });
  const r = runShoeCase(c);
  const plates = shoePlates(c.shoe);
  const lc = c.cases[1];
  const loads = { W: lc.W * 1000, WL: lc.WL * 1000, WC: lc.WC * 1000 };
  const k = kelloggShoeCheck({ pipe: c.pipe, pad: c.pad, outline: shoeOutline(plates), height: c.shoe.height, loads, pressure: c.pressure / 10, allowable: r.cases[1].allowable, thermal: true });
  r.cases[1].kellogg.places.forEach((p, j) => { close(p.SL, k.places[j].SL, `moved: ${p.id} SL`); close(p.SC, k.places[j].SC, `moved: ${p.id} SC`); });
  const w = shoeWeldCheck({ plates, weldLeg: c.shoe.weldLeg, height: c.shoe.height, loads, allowable: c.materials.shoeS });
  close(r.cases[1].weld.weld.longitudinal, w.weld.longitudinal, 'moved: weld');
  assert.notDeepEqual(ratios(r), ratios(runShoeCase(DEFAULT_SHOE_CASE)), 'moving a plate changes the results');
}
// 3. Adding, removing, updating.
{
  const a = addPlate(start, 'gusset');
  assert.equal(a.plates.length, start.length + 1);
  const added = a.plates.at(-1);
  assert.equal(added.id, a.id); assert.equal(added.kind, 'gusset'); assert.ok(added.length > 0 && added.thickness > 0);
  assert.ok(!start.some((p) => p.id === a.id), 'a fresh id');
  const again = addPlate(a.plates, 'gusset');
  assert.notEqual(again.id, a.id, 'ids stay unique');
  const clash = addPlate([{ id: 'gusset-2', kind: 'gusset', x: 0, y: 0, length: 100, thickness: 10 }], 'gusset');
  assert.notEqual(clash.id, 'gusset-2', 'a new id never repeats one already there, whatever the count');
  assert.deepEqual(addPlate(start, 'web', { x: 7, y: 9 }).plates.at(-1).x, 7);
  const removed = removePlate(a.plates, start[1].id);
  assert.equal(removed.length, start.length); assert.ok(!removed.some((p) => p.id === start[1].id));
  const up = updatePlate(start, start[0].id, { length: 444, id: 'hijack' });
  assert.equal(up[0].length, 444); assert.equal(up[0].id, start[0].id, 'the id is kept');
  assert.equal(JSON.stringify(start), JSON.stringify(editablePlates(shoePlates(normalizeShoeCase(DEFAULT_SHOE_CASE).shoe))), 'nothing changed the start');
  const dupes = editablePlates([{ id: 'p', kind: 'web', x: 0, y: 0, length: 1, thickness: 1 }, { id: 'p', kind: 'web', x: 0, y: 5, length: 1, thickness: 1 }]);
  assert.notEqual(dupes[0].id, dupes[1].id, 'duplicate ids made unique');
}
// 4. Problems.
{
  const zero = updatePlate(start, start[1].id, { length: 0 });
  const r = runShoeCase({ ...clone(DEFAULT_SHOE_CASE), shoe: { ...DEFAULT_SHOE_CASE.shoe, plates: zero } });
  assert.equal(r.ok, false); assert.match(String(r.problems), /its length must be more than 0/u);
  const stacked = [...start, { ...start[0], id: 'copy' }];
  assert.match(String(runShoeCase({ ...clone(DEFAULT_SHOE_CASE), shoe: { ...DEFAULT_SHOE_CASE.shoe, plates: stacked } }).problems), /lies exactly on another plate/u);
  const own = runShoeCase({ ...clone(DEFAULT_SHOE_CASE), shoe: { ...DEFAULT_SHOE_CASE.shoe, webLength: '', plates: start } });
  assert.equal(own.ok, true, 'own plates do not need the arrangement\'s dimensions');
  assert.match(String(runShoeCase({ ...clone(DEFAULT_SHOE_CASE), shoe: { ...DEFAULT_SHOE_CASE.shoe, webLength: '' } }).problems), /web length/u);
}
// 5. Undo.
{
  const h = createHistory();
  assert.equal(h.canUndo, false); assert.equal(h.undo({ v: 0 }), null);
  let s = { v: 0 };
  h.record(s, 'field:a'); s = { v: 1 };
  h.record(s, 'field:a'); s = { v: 2 }; // the same field: one step
  h.record(s, 'field:a'); s = { v: 3 };
  h.record(s, 'drag:1'); s = { v: 4 };
  h.record(s, 'drag:1'); s = { v: 5 };
  h.seal();
  h.record(s, 'drag:1'); s = { v: 6 }; // sealed: a new step even with the same key
  h.record(s); s = { v: 7 };
  const back = [];
  for (let n = h.undo(s); n; n = h.undo(s)) { back.push(n.v); s = n; }
  assert.deepEqual(back, [6, 5, 3, 0], 'one step per edit: the typing, the drag, the next drag, the click');
  const fwd = [];
  for (let n = h.redo(s); n; n = h.redo(s)) { fwd.push(n.v); s = n; }
  assert.deepEqual(fwd, [3, 5, 6, 7], 'redo walks forward exactly');
  h.undo(s); h.record({ v: 6 }); assert.equal(h.canRedo, false, 'a new change clears redo');
  const kept = { deep: { list: [1] } }; const h2 = createHistory(); h2.record(kept); kept.deep.list.push(2);
  assert.deepEqual(h2.undo({}), { deep: { list: [1] } }, 'a step is a copy, not a reference');
  const h3 = createHistory({ limit: 3 }); for (let i = 0; i < 10; i += 1) h3.record({ i });
  let count = 0; while (h3.undo({})) count += 1; assert.equal(count, 3, 'the history keeps its limit');
}
console.log('PASS shoe-edit: own plates = the arrangement (5 types, saved in the project), moves snap and equal the engines by hand, add/remove/update with unique ids, plate problems, undo one step per edit with redo');
