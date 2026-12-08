/**
 * Modelling tool spec, core step C1: the scene model (src/app/sketch/scene.js), its renderer (render-svg.js) and
 * hit-testing (hit.js), and the WRC sketch moved onto them (src/app/wrc/vessel-sketch.js).
 *
 * Checks (criteria C1-AC2 … C1-AC4 in docs/modelling-tool/work-packages.json; C1-AC1, the byte-identical
 * drawings, is the freeze check, scripts/wrc-drawing-freeze-check.mjs):
 *  1. C1-AC2: validateScene passes a good scene and reports each problem class: a duplicate id, a number that is
 *     not finite (in the geometry, in a style, in a path), an unknown kind, layer or glyph, a colour that is not a
 *     palette key, a field on a kind that cannot carry one, an interactive item with no label, a bad move;
 *  2. C1-AC3: hitTest gives the top-most interactive item, keeps to the tolerance, skips items that cannot be
 *     acted on even when they are on top, counts a dimension's line and badge, and undoes a group's turn;
 *  3. C1-AC4: tabOrder lists every interactive item once, by view, then top to bottom, then left to right; ties
 *     keep the drawing order, and the same scene always gives the same order;
 *  4. the renderer: print never carries the editing hooks; empty text keeps its line; glyphs draw;
 *  5. the WRC scenes: every example vessel and case, in SI and US, with the other attachments, validates; the
 *     editable and selectable items in the interactive drawing are exactly those tabOrder lists.
 */
import assert from 'node:assert/strict';
import { boundsOf, hitTest, pathPoints, tabOrder } from '../src/app/sketch/hit.js';
import { renderScene } from '../src/app/sketch/render-svg.js';
import { validateScene } from '../src/app/sketch/scene.js';
import { circlePath } from '../src/app/sketch/svg-kit.js';
import { DEFAULT_CASE, EXAMPLE_CASES } from '../src/app/wrc/wrc-calc.js';
import { EXAMPLE_VESSELS, caseFor, normalizeVessel, vesselFromCase } from '../src/app/wrc/vessel-model.js';
import { vesselSketchScenes } from '../src/app/wrc/vessel-sketch.js';
import { convertCaseUnits } from '../src/app/wrc/wrc-units.js';

const scene = (items, extra = {}) => ({ view: 'v', width: 200, height: 100, title: 'T', label: 'L', items, ...extra });
const rect = (id, x, y, w, h, extra = {}) => ({ id, kind: 'rect', layer: 'base', x, y, w, h, style: { fill: 'fill', stroke: 'line' }, ...extra });
const pick = (id, x, y, w, h) => ({ id, kind: 'group', layer: 'others', select: id, label: `Select ${id}`, items: [rect(`${id}-body`, x, y, w, h)] });
const dimension = (id, x1, y1, x2, y2) => ({ id, kind: 'dimension', layer: 'dims', x1, y1, x2, y2, text: '100 mm', field: 'f', label: 'Length 100 mm' });

// 1. Validation (C1-AC2).
const good = scene([
  rect('a', 0, 0, 10, 10),
  { id: 'b', kind: 'path', layer: 'base', d: circlePath(50, 50, 10), style: { fill: 'none', stroke: 'hidden' } },
  { id: 'c', kind: 'text', layer: 'dims', x: 5, y: 5, text: 't 12 mm', field: 'shellThickness', label: 'Thickness' },
  { id: 'd', kind: 'glyph', layer: 'base', x: 1, y: 1, size: 6, shape: 'cross', move: { axis: 'x', fields: ['x'] }, label: 'Drag me' },
  { id: 'e', kind: 'group', layer: 'others', select: 2, label: 'Select N2', items: [rect('e1', 0, 0, 1, 1)] },
  { id: 'f', kind: 'angle', layer: 'dims', cx: 50, cy: 50, r: 20, angle: 90, text: '90°' },
]);
assert.deepEqual(validateScene(good), [], 'a good scene has no problems');
const broken = (change, pattern, why) => {
  const s = structuredClone(good);
  change(s);
  const problems = validateScene(s);
  assert.ok(problems.some((p) => pattern.test(p)), `${why}: expected ${pattern}, got ${JSON.stringify(problems)}`);
};
broken((s) => { s.items[1].id = 'a'; }, /^a: the id is used twice$/u, 'a duplicate id');
broken((s) => { s.items[4].items[0].id = 'a'; }, /^a: the id is used twice$/u, 'a duplicate id inside a group');
broken((s) => { s.items[0].w = NaN; }, /^a\.w: not a finite number$/u, 'NaN in the geometry');
broken((s) => { s.items[0].x = Infinity; }, /^a\.x: not a finite number$/u, 'Infinity in the geometry');
broken((s) => { s.items[0].style.width = NaN; }, /^a\.style\.width: not a finite number$/u, 'NaN in a style');
broken((s) => { s.items[1].d = 'M NaN 0 L 1 1'; }, /^b: the path is not finite$/u, 'NaN in a path');
broken((s) => { delete s.items[0].h; }, /^a: h is missing$/u, 'missing geometry');
broken((s) => { s.items[0].kind = 'blob'; }, /^a: unknown kind "blob"$/u, 'an unknown kind');
broken((s) => { s.items[0].layer = 'top'; }, /^a: unknown layer "top"$/u, 'an unknown layer');
broken((s) => { delete s.items[0].layer; }, /^a: unknown layer undefined$/u, 'a top-level item with no layer');
broken((s) => { s.items[3].shape = 'star'; }, /^d: unknown glyph "star"$/u, 'an unknown glyph');
broken((s) => { s.items[0].style.fill = '#ff0000'; }, /^a: fill "#ff0000" is not a palette key$/u, 'a raw colour');
broken((s) => { s.items[1].style.stroke = 'var(--x)'; }, /^b: stroke "var\(--x\)" is not a palette key$/u, 'a CSS variable');
broken((s) => { s.items[0].field = 'shellThickness'; s.items[0].label = 'x'; }, /^a: a rect cannot edit a field$/u, 'a field on a rect');
broken((s) => { delete s.items[2].label; }, /^c: interactive but has no label$/u, 'an editable item with no label');
broken((s) => { s.items[4].label = '  '; }, /^e: interactive but has no label$/u, 'a selectable group with a blank label');
broken((s) => { s.items[3].move = { axis: 'z', fields: ['x'] }; }, /^d: move needs an axis/u, 'a bad move');
broken((s) => { s.width = 0; }, /width is not a positive number/u, 'a scene with no width');
assert.match(validateScene(null)[0], /not an object/u);

// 2. Hit-testing (C1-AC3).
const stack = scene([
  pick('under', 10, 10, 40, 40),
  pick('over', 30, 30, 40, 40),
  rect('cover', 0, 0, 200, 100), // on top of everything, but cannot be acted on
  dimension('dim', 100, 20, 180, 20),
  { id: 'turned', kind: 'group', layer: 'others', rotate: { angle: 90, cx: 100, cy: 80 }, items: [pick('spun', 110, 78, 30, 4)] },
]);
assert.equal(hitTest(stack, 40, 40, 0)?.id, 'over', 'where two overlap, the one drawn later wins');
assert.equal(hitTest(stack, 15, 15, 0)?.id, 'under', 'the lower one where only it is');
assert.equal(hitTest(stack, 75, 40, 0), null, 'outside, with no tolerance: nothing (the cover cannot be acted on)');
assert.equal(hitTest(stack, 73, 40, 3)?.id, 'over', 'within the tolerance');
assert.equal(hitTest(stack, 74, 40, 3), null, 'just past the tolerance');
assert.equal(hitTest(stack, 140, 20, 0)?.id, 'dim', 'on the dimension badge');
assert.equal(hitTest(stack, 101, 21, 1.5)?.id, 'dim', 'on the dimension line, away from the badge');
assert.equal(hitTest(stack, 101, 25, 1.5), null, 'off the dimension line');
assert.equal(hitTest(stack, 100, 98, 0)?.id, 'spun', 'a turned group is hit where it is drawn (below the centre)');
assert.equal(hitTest(stack, 125, 80, 0), null, 'and not where it would be unturned');
const box = pathPoints(circlePath(50, 50, 10)).reduce((b, [, y]) => ({ y0: Math.min(b.y0, y), y1: Math.max(b.y1, y) }), { y0: Infinity, y1: -Infinity });
assert.ok(Math.abs(box.y0 - 40) < 0.5 && Math.abs(box.y1 - 60) < 0.5, 'a circle path has its full height');
assert.equal(boundsOf({ id: 'z', kind: 'text', text: '' }), null, 'empty text has no extent');

// 3. Keyboard order (C1-AC4).
const reading = scene([
  pick('r2c2', 100, 50, 10, 10),
  pick('r1c2', 100, 10, 10, 10),
  pick('r2c1', 10, 50, 10, 10),
  pick('r1c1', 10, 10, 10, 10),
  rect('plain', 0, 0, 5, 5),
  pick('tieA', 150, 80, 10, 10),
  pick('tieB', 150, 80, 10, 10),
], { view: 'first' });
const second = scene([pick('top', 0, 0, 5, 5)], { view: 'second' });
const order = tabOrder([reading, second]);
assert.deepEqual(order.map((o) => `${o.view}:${o.id}`), ['first:r1c1', 'first:r1c2', 'first:r2c1', 'first:r2c2', 'first:tieA', 'first:tieB', 'second:top'],
  'by view, then top to bottom, then left to right; ties keep the drawing order');
assert.deepEqual(tabOrder([reading, second]), order, 'the same scenes give the same order');
assert.deepEqual(tabOrder(reading).map((o) => o.id).sort(), ['r1c1', 'r1c2', 'r2c1', 'r2c2', 'tieA', 'tieB'], 'complete: every interactive item, once, and nothing else');

// 4. The renderer.
const hooks = /data-field|data-attachment|data-select|vsketch__edit|vsketch__att|tabindex/u;
assert.doesNotMatch(renderScene(good, { theme: 'print', interactive: true }), hooks, 'print never carries the editing hooks');
assert.doesNotMatch(renderScene(good, { theme: 'print', interactive: true }), /var\(--/u, 'print has no CSS variables');
assert.doesNotMatch(renderScene(good), hooks, 'nor does a drawing that is not interactive');
const live = renderScene(good, { interactive: true });
assert.match(live, /<g data-select="2" class="vsketch__att" tabindex="0" role="button" aria-label="Select N2">/u, 'a selectable group is wrapped on screen');
assert.match(live, /<g data-field="shellThickness" class="vsketch__edit" tabindex="0" role="button" aria-label="Thickness"><text/u, 'an editable text is wrapped on screen');
assert.match(live, /<g data-glyph="cross"><line/u, 'a glyph draws');
assert.equal(renderScene(scene([{ id: 't', kind: 'text', layer: 'base', x: 0, y: 0, text: '' }])).split('\n').length,
  renderScene(scene([{ id: 't', kind: 'text', layer: 'base', x: 0, y: 0, text: 'x' }])).split('\n').length, 'empty text keeps its line');

// 5. The WRC scenes.
const vessels = [
  ...Object.values(EXAMPLE_VESSELS).map((v) => normalizeVessel(structuredClone(v))),
  ...Object.values({ DEFAULT: DEFAULT_CASE, ...EXAMPLE_CASES }).map((c) => normalizeVessel(vesselFromCase(structuredClone(c)))),
];
let drawn = 0;
for (const vessel of vessels) {
  for (const units of ['SI', 'US']) {
    const cases = vessel.attachments.map((_, i) => convertCaseUnits(caseFor(vessel, i), units));
    for (let i = 0; i < cases.length; i += 1) {
      const others = cases.filter((_, k) => k !== i);
      const otherIndexes = cases.map((_, k) => k).filter((k) => k !== i);
      const scenes = vesselSketchScenes(cases[i], { others, otherIndexes });
      if (!scenes) continue;
      for (const s of [scenes.side, scenes.end]) {
        assert.deepEqual(validateScene(s), [], `${s.view} of attachment ${i} (${units}) is a valid scene`);
        const html = renderScene(s, { interactive: true });
        const hooked = (html.match(/data-field="|data-attachment="/gu) ?? []).length;
        assert.equal(tabOrder(s).length, hooked, `${s.view} of attachment ${i} (${units}): the keyboard reaches every editable and selectable item`);
        drawn += 1;
      }
    }
  }
}
assert.ok(drawn > 40, `the WRC scenes were drawn (${drawn})`);

console.log(`wrc-sketch-scene-check: validation reports each problem class; hit-testing picks the top-most interactive item within the tolerance; the keyboard order is complete and stable; ${drawn} WRC scenes are valid. PASS`);
