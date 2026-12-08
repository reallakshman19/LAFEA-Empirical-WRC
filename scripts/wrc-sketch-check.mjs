/**
 * Canvas step A1: the dimensioned sketch of the WRC calculator's inputs (src/app/wrc/vessel-sketch.js).
 *
 * Checks:
 *  1. Every example draws two views (side, end section) with a name for screen readers, and no NaN,
 *     "undefined" or Infinity anywhere in the SVG.
 *  2. The dimensions read the inputs: the lug example in SI and US, the γ = 5 case, the pad example.
 *  3. Missing inputs say so: no shell gives a message, no attachment size and no cylinder length give notes
 *     and draw no dimension for them.
 *  4. The sketch only reads the case: the input is unchanged and the WRC 537 results are identical.
 *  5. The printed report holds the sketch in plain colours (no CSS variables).
 *  6. Canvas steps S1 and S2: on screen the sketch can be edited. Each dimension names the form field it
 *     shows and each other attachment its place in the vessel; without `interactive`, and in the printed
 *     report even with it, the sketch has no such hooks and is the same as before.
 */
import assert from 'node:assert/strict';
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases } from '../src/app/wrc/wrc-calc.js';
import { SKETCH_FIELD_NAMES, buildVesselSketchHtml, sketchGeometry } from '../src/app/wrc/vessel-sketch.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { convertCaseUnits } from '../src/app/wrc/wrc-units.js';

const cases = { DEFAULT: DEFAULT_CASE, ...EXAMPLE_CASES };
const dims = (html) => [...html.matchAll(/data-dim="([^"]*)"/gu)].map((m) => m[1]);

// 1. Two named views for every example, in both unit systems, with finite numbers only.
for (const [name, c] of Object.entries(cases)) {
  for (const units of ['SI', 'US']) {
    const html = buildVesselSketchHtml(convertCaseUnits({ ...c }, units));
    assert.match(html, /data-role="vessel-sketch"/u, `${name} ${units}: sketch drawn`);
    assert.equal(html.match(/<svg /gu)?.length, 2, `${name} ${units}: two views`);
    assert.ok(html.includes('data-view="side"') && html.includes('data-view="end"'), `${name} ${units}: side and end views`);
    assert.equal(html.match(/role="img" aria-label="[^"]+"/gu)?.length, 2, `${name} ${units}: each view is named`);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/u, `${name} ${units}: finite numbers only`);
    const unit = units === 'SI' ? 'mm' : 'in';
    assert.ok(dims(html).every((d) => d.endsWith(` ${unit}`) || d.endsWith(` ${unit} around`)), `${name} ${units}: every dimension in ${unit}`);
  }
}

// 2. The dimensions read the inputs.
const lug = buildVesselSketchHtml(EXAMPLE_CASES.LUG_200X100);
for (const d of ['200 mm', '100 mm', '2000 mm', '4000 mm', 'Ø1500 mm']) assert.ok(dims(lug).includes(d), `lug SI: ${d}`);
assert.ok(lug.includes('t 12 mm'), 'lug SI: wall thickness');
const lugUs = buildVesselSketchHtml(convertCaseUnits({ ...EXAMPLE_CASES.LUG_200X100 }, 'US'));
for (const d of ['7.874 in', '3.937 in', '78.74 in', '157.5 in', 'Ø59.06 in']) assert.ok(dims(lugUs).includes(d), `lug US: ${d}`);
assert.ok(lugUs.includes('t 0.4724 in'), 'lug US: wall thickness');
const g5 = buildVesselSketchHtml(EXAMPLE_CASES.GAMMA5_ORACLE);
for (const d of ['Ø35.4286 mm', '80 mm', '300 mm', 'Ø220 mm']) assert.ok(dims(g5).includes(d), `γ = 5: ${d}`);
const pad = buildVesselSketchHtml(EXAMPLE_CASES.PAD_36IN);
for (const d of ['Ø914.4 mm', 'pad Ø1064.4 mm', 'pad 1064.4 mm around', 'Ø2161 mm']) assert.ok(dims(pad).includes(d), `pad: ${d}`);
assert.ok(pad.includes('No cylinder length given'), 'pad example has no length: the note says so');
assert.ok(!dims(pad).some((d) => /^\d/u.test(d) && !d.includes('around')), 'no length or station dimension without a cylinder length');
const solid = sketchGeometry({ ...EXAMPLE_CASES.TRUNNION_10IN, trunnionConstruction: 'SOLID' });
assert.equal(solid.kind, 'TRUNNION');
assert.equal(solid.solid, true);
assert.equal(sketchGeometry(EXAMPLE_CASES.TRUNNION_10IN).solid, false, 'the 10-inch trunnion is a pipe');

// 3. Missing inputs.
assert.match(buildVesselSketchHtml({ ...DEFAULT_CASE, shellOutsideDiameter: '' }), /data-role="vessel-sketch-empty"/u, 'no shell: message');
assert.match(buildVesselSketchHtml({ ...DEFAULT_CASE, shellThickness: 600 }), /data-role="vessel-sketch-empty"/u, 'wall thicker than the radius: message');
const noAtt = buildVesselSketchHtml({ ...DEFAULT_CASE, attachmentOutsideDiameter: '' });
assert.ok(noAtt.includes("Enter the attachment's outside diameter to draw it."), 'no attachment: note');
assert.ok(!dims(noAtt).some((d) => d === 'Ø219.1 mm'), 'no attachment: no attachment dimension');
const noStation = buildVesselSketchHtml({ ...DEFAULT_CASE, attachmentStation: '' });
assert.ok(noStation.includes('No attachment position given: it is drawn at mid-length.'), 'no station: note');
assert.ok(!dims(noStation).includes('1500 mm'), 'no station: no station dimension');
assert.ok(dims(noStation).includes('3000 mm'), 'no station: the length is still dimensioned');

// 4. The sketch only reads the case.
for (const [name, c] of Object.entries(cases)) {
  const input = structuredClone({ ...c, loadCases: [{ name: 'Case 1', loads: { ...c.loads } }], activeCase: 0 });
  const before = JSON.stringify(input);
  const resultBefore = JSON.stringify(calculateWrc537Cases(input));
  buildVesselSketchHtml(input);
  buildVesselSketchHtml(input, { theme: 'print' });
  assert.equal(JSON.stringify(input), before, `${name}: input unchanged`);
  assert.equal(JSON.stringify(calculateWrc537Cases(input)), resultBefore, `${name}: WRC 537 results unchanged`);
}

// 5. The report holds the sketch in plain colours.
const report = buildWrcReportHtml(calculateWrc537Cases({ ...EXAMPLE_CASES.LUG_200X100 }), { generatedAt: new Date(0) });
assert.ok(report.includes('<div class="sketch"><figure class="vsketch" data-role="vessel-sketch">'), 'report: sketch after the geometry table');
const reportSketch = report.slice(report.indexOf('<div class="sketch">'), report.indexOf('</figure>'));
assert.ok(!reportSketch.includes('var(--'), 'report sketch: plain colours, no CSS variables');

// 6. Editable dimensions and selectable attachments (screen only).
/** Each editable dimension as "view field label", in drawing order. */
const editables = (html) => [...html.matchAll(/<svg [^>]*data-view="(\w+)"|<g [^>]*data-field="\w+"[^>]*>/gu)]
  .reduce((acc, m) => {
    if (m[1]) { acc.view = m[1]; return acc; }
    const dim = m[0].match(/data-dim="([^"]*)"/u)?.[1];
    acc.list.push(`${acc.view} ${m[0].match(/data-field="(\w+)"/u)[1]}${dim ? ` ${dim}` : ''}`);
    return acc;
  }, { view: '', list: [] }).list;
const interactiveOf = (c, opts = {}) => buildVesselSketchHtml(c, { ...opts, interactive: true });
// The default nozzle at the top: its size in both views, its position, the length, the shell OD twice, t.
assert.deepEqual(editables(interactiveOf(DEFAULT_CASE)), [
  'side attachmentOutsideDiameter Ø219.1 mm', 'side attachmentStation 1500 mm', 'side cylinderLength 3000 mm', 'side shellOutsideDiameter Ø1000 mm',
  'end attachmentOutsideDiameter Ø219.1 mm', 'end shellOutsideDiameter Ø1000 mm', 'end shellThickness',
], 'default nozzle: every dimension names its field');
// A lug: length along in the side view, width around in the end section.
assert.deepEqual(editables(interactiveOf(EXAMPLE_CASES.LUG_200X100)).map((e) => e.split(' ').slice(0, 2).join(' ')), [
  'side attachmentLength', 'side attachmentStation', 'side cylinderLength', 'side shellOutsideDiameter',
  'end attachmentWidth', 'end shellOutsideDiameter', 'end shellThickness',
], 'lug: length along, width around');
// A pad, and a corrosion allowance; no length given, so no length or position to edit.
assert.deepEqual(editables(interactiveOf({ ...EXAMPLE_CASES.PAD_36IN, corrosionAllowance: 3 })).map((e) => e.split(' ').slice(0, 2).join(' ')), [
  'side attachmentOutsideDiameter', 'side padOutsideDiameter', 'side shellOutsideDiameter',
  'end attachmentOutsideDiameter', 'end padOutsideDiameter', 'end shellOutsideDiameter', 'end shellThickness', 'end corrosionAllowance',
], 'pad: the pad and the corrosion allowance are editable');
// Off the top: the angle is drawn as an arc and can be edited; a rectangular pad has length and width.
const turned = interactiveOf({ ...EXAMPLE_CASES.LUG_200X100, attachmentAngle: 90, padLength: 300, padWidth: 200, padThickness: 10 });
assert.ok(editables(turned).includes('end attachmentAngle 90°'), 'an attachment off the top: its angle is editable');
assert.ok(editables(turned).some((e) => e.startsWith('side padLength')), 'rectangular pad: its length along');
// Every field named is a form field with a name for screen readers, and every hook is a focusable button.
for (const [name, c] of Object.entries(cases)) {
  for (const units of ['SI', 'US']) {
    const html = interactiveOf(convertCaseUnits({ ...c }, units), { others: [{ ...c, attachmentAngle: 180, attachmentName: 'X9' }], otherIndexes: [3] });
    for (const m of html.matchAll(/data-field="(\w+)"([^>]*)>/gu)) {
      assert.ok(SKETCH_FIELD_NAMES[m[1]], `${name} ${units}: ${m[1]} has a name`);
      assert.match(m[2], /tabindex="0" role="button" aria-label="[^"]+: double-click or press Enter to change it"/u, `${name} ${units}: ${m[1]} is a focusable button`);
    }
    assert.equal(html.match(/data-attachment="3" class="vsketch__att" tabindex="0" role="button" aria-label="Select X9"/gu)?.length, 2, `${name} ${units}: the other attachment is selectable in both views`);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/u, `${name} ${units}: finite numbers only`);
  }
}
// Not interactive, or printed: no hooks, and the same drawing as without the option.
for (const [name, c] of Object.entries(cases)) {
  const others = [{ ...DEFAULT_CASE, attachmentAngle: 90, attachmentName: 'N2' }];
  for (const html of [buildVesselSketchHtml(c, { others }), buildVesselSketchHtml(c, { others, theme: 'print', interactive: true, otherIndexes: [1] })]) {
    assert.doesNotMatch(html, /data-field|data-attachment|tabindex|vsketch__edit|vsketch__att/u, `${name}: no editing hooks unless interactive on screen`);
  }
  assert.equal(buildVesselSketchHtml(c, { others, theme: 'print', interactive: true, otherIndexes: [1] }), buildVesselSketchHtml(c, { others, theme: 'print' }), `${name}: the printed sketch ignores interactive`);
}
assert.ok(!reportSketch.includes('data-field'), 'report sketch: no editing hooks');

console.log(`wrc sketch: ${Object.keys(cases).length} examples × SI/US draw two named views; dimensions read the inputs; `
  + 'missing inputs say so; the case and its WRC 537 results are unchanged; the report holds it; on screen every '
  + 'dimension names its form field and the other attachments can be selected, the printed sketch has no hooks. PASS');
