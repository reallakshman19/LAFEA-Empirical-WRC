/**
 * Modelling tool spec, core step C3: the sketch's editing, selecting and keys are shared (src/app/sketch/
 * interact.js), driven by the adapter, and the WRC panel keeps none of its own.
 *
 * Checks (criteria C3-AC2 and C3-AC3 in docs/modelling-tool/work-packages.json; C3-AC1 is the sketch and undo
 * e2e, e2e/wrc-sketch.spec.js and e2e/wrc-undo.spec.js, passing with no edit to them):
 *  1. C3-AC2: wrc-panel.js has no sketch editor of its own (no openSketchEditor, no value rules, no Ctrl+Z
 *     handler, no undo snapshot of its own); it mounts the shared sketch with the WRC adapter and binds the
 *     shared undo keys;
 *  2. C3-AC3: the number box's refusals come from adapter.fields: valueProblem follows min, max and optional,
 *     interact.js reads the field from adapter.fields, and the WRC fields give the messages the sketch e2e expects;
 *  3. the WRC adapter's commit says whether it wrote, so only a changed value becomes an undo step.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { valueProblem } from '../src/app/sketch/interact.js';
import { WRC_SKETCH_FIELDS, wrcVesselAdapter } from '../src/app/wrc/vessel-sketch.js';

const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/^\s*\/\/.*$/gmu, '');
const panel = strip(fs.readFileSync('src/app/wrc/wrc-panel.js', 'utf8'));
const interact = strip(fs.readFileSync('src/app/sketch/interact.js', 'utf8'));

// 1. The panel keeps no sketch editing of its own (C3-AC2).
for (const name of ['openSketchEditor', 'commitSketchEditor', 'cancelSketchEditor', 'sketchValueProblem', 'sketchEdit', 'inputsOf']) {
  assert.doesNotMatch(panel, new RegExp(`\\b${name}\\b`, 'u'), `wrc-panel.js has no ${name}`);
}
assert.doesNotMatch(panel, /key !== 'z' && key !== 'y'/u, 'wrc-panel.js has no Ctrl+Z handler of its own');
assert.doesNotMatch(panel, /vsketch__editbox/u, 'wrc-panel.js does not build the number box');
assert.match(panel, /import \{ bindUndoKeys, mountSketch \} from '\.\.\/sketch\/interact\.js';/u, 'wrc-panel.js uses the shared sketch');
assert.match(panel, /mountSketch\(\$\('\[data-slot="sketch"\]'\), wrcVesselAdapter,/u, 'it mounts the sketch slot with the WRC adapter');
assert.match(panel, /bindUndoKeys\(doc, host, \{ undo: undoStep, redo: redoStep \}\)/u, 'and binds the shared undo keys');
assert.match(panel, /wrcVesselAdapter\.snapshot\(vessel\)/u, 'the undo step is the adapter\'s snapshot');
assert.match(panel, /sketchUi\.draw\(/u, 'the sketch is redrawn through the shared sketch, which puts the focus back');

// 2. The refusals come from the adapter's fields (C3-AC3).
assert.match(interact, /const def = adapter\.fields\[field\];/u, 'interact.js reads each field from adapter.fields');
assert.match(interact, /valueProblem\(o\.input\.value, o\.def,/u, 'and judges the box by it');
assert.doesNotMatch(interact, /\bFIELDS\b|\bwrc|\blafea|\bWRC|\bLAFEA/u,'interact.js knows no engine');
assert.equal(valueProblem('-5', { min: 0 }), 'Enter 0 or more.', 'min 0');
assert.equal(valueProblem('-5', {}), '', 'no min: a negative value is fine');
assert.equal(valueProblem('2', { min: 3 }), 'Enter 3 or more.', 'another min');
assert.equal(valueProblem('400', { max: 360 }), 'Enter 360 or less.', 'max');
assert.equal(valueProblem('', { optional: true }), '', 'blank, when optional');
assert.equal(valueProblem('', {}), 'Enter a number: this one is needed.', 'blank, when needed');
assert.equal(valueProblem('', { optional: true }, { badInput: true }), 'Enter a number.', 'what the box could not read');
assert.equal(valueProblem('abc', {}), 'Enter a number.', 'not a number');
assert.equal(valueProblem('12.5', { min: 0, max: 100 }), '', 'a good value');
// The WRC fields: the messages e2e/wrc-sketch.spec.js expects.
assert.equal(valueProblem('-5', WRC_SKETCH_FIELDS.attachmentOutsideDiameter), 'Enter 0 or more.', 'WRC: a negative diameter is refused');
assert.equal(valueProblem('', WRC_SKETCH_FIELDS.attachmentOutsideDiameter), 'Enter a number: this one is needed.', 'WRC: the diameter is needed');
assert.equal(valueProblem('', WRC_SKETCH_FIELDS.cylinderLength), '', 'WRC: the cylinder length may be blank');
for (const [field, def] of Object.entries(WRC_SKETCH_FIELDS)) assert.equal(def.min, 0, `WRC: ${field} may not be negative`);

// 3. commit says whether it wrote.
const box = { value: '12', dispatchEvent: () => {} };
const root = { querySelector: () => box };
assert.equal(wrcVesselAdapter.commit('shellThickness', '14', root), true, 'a changed value is written');
assert.equal(wrcVesselAdapter.commit('shellThickness', '14', root), false, 'the same value again is not');

console.log('wrc-sketch-interact-check: the panel keeps no sketch editor of its own; the number box\'s refusals come from adapter.fields; commit says whether it wrote. PASS');
