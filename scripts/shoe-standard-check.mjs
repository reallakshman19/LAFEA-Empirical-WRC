/**
 * "From the database" in the pipe-shoe calculator (SHOE-STD-AC1, SHOE-STD-AC3). Runs everywhere, CI included; the
 * end-to-end comparison with the owner's workbook is scripts/shoe-workbook-parity-check.mjs (private).
 *
 *  1. A filled standard shoe is the database's: every field as standardShoe() set it, the title, supports and sizes
 *     kept, the workbook's criteria and five load cases (Blast among them), and the calculator runs it.
 *  2. The weld table's shoe is the weld sheet's own section as plates (a lone web on both faces).
 *  3. The case remembers where it came from: nothing has changed right after a fill; an edit shows as one change with
 *     its old and new value; a saved file keeps the source; a case typed by hand has none.
 *  4. Allowables only: Sc, Sh and the shoe allowable from grades and temperatures, D3 refusals kept as notes.
 *  5. Blast is a kind of load case: its own criteria rule, and the loads paste reads it.
 */
import assert from 'node:assert/strict';
import { CASE_KINDS, DEFAULT_SHOE_CASE, KELLOGG_TOTAL_LIMIT_MPA, isCapped, normalizeShoeCase, runShoeCase, sourceChanges } from '../src/app/shoe/shoe-case.js';
import { kindOf } from '../src/app/shoe/shoe-loads.js';
import { KSI_TO_MPA } from '../src/app/shoe/shoe-db.js';
import { allowableAt, standardShoe } from '../src/app/shoe/shoe-lookup.js';
import { allowablesFrom, applyAllowables, applyStandardShoe, standardSizes, weldTablePlates } from '../src/app/shoe/shoe-standard.js';

const rel = (a, b, r = 1e-12) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
const start = normalizeShoeCase({ ...DEFAULT_SHOE_CASE, title: 'Rack 3 shoes', supports: [{ tag: 'S-1', cases: [] }], sizes: [{ label: 'NPS 8' }] });

// 1. The whole shoe.
const std = standardShoe({ table: 'localStress', cls: 'CS', nps: 10, pad: true, pressure: 19.6, tempC: 300 });
const c = applyStandardShoe(start, std);
assert.equal(c.title, 'Rack 3 shoes');
assert.equal(c.supports.length, 1);
assert.equal(c.sizes.length, 1);
assert.deepEqual(c.pipe, normalizeShoeCase({ pipe: std.fields.pipe }).pipe);
assert.deepEqual([c.pad.width, c.pad.length, c.pad.thickness, c.pad.on], [std.fields.pad.width, std.fields.pad.length, std.fields.pad.thickness, true]);
assert.deepEqual(c.materials, std.fields.materials);
assert.equal(c.shoe.plates, null, 'the local-stress table gives an arrangement');
assert.equal(c.shoe.type, std.fields.shoe.type);
assert.equal(c.criteria.label, std.fields.criteria.label);
for (const [kind, rule] of Object.entries(std.fields.criteria.rules)) assert.deepEqual(c.criteria.rules[kind], rule, `criteria ${kind}`);
assert.deepEqual(c.cases.map((x) => [x.name, x.kind]), [['Sustain', 'SUSTAINED'], ['Thermal', 'THERMAL'], ['Hydrotest', 'HYDROTEST'], ['Occasional', 'OCCASIONAL'], ['Blast', 'BLAST']]);
const r = runShoeCase(c);
assert.ok(r.ok, r.problems?.join('; '));
const blast = r.cases.find((x) => x.kind === 'BLAST');
// K2: the workbook's rules carry Kellogg's 30,000 psi limit, so CS's 2·Sc (about 276 MPa) is held to it.
assert.equal(c.criteria.cap, KELLOGG_TOTAL_LIMIT_MPA, "the workbook's rules carry Kellogg's limit");
assert.ok(std.sources['criteria.cap'].includes('Table B note 1'), 'and say where it comes from');
assert.ok(2 * c.materials.Sc > KELLOGG_TOTAL_LIMIT_MPA && isCapped('BLAST', c.criteria, c.materials), 'CS 2·Sc is above the limit');
assert.ok(rel(blast.allowable, Math.min(2 * c.materials.Sc, KELLOGG_TOTAL_LIMIT_MPA)), 'Blast: 2·Sc, at most the limit');
assert.ok(rel(r.cases.find((x) => x.kind === 'SUSTAINED').allowable, Math.min(2 * c.materials.Sh, KELLOGG_TOTAL_LIMIT_MPA)), 'Sustain: 2·Sh, at most the limit');
assert.ok(rel(c.materials.shoeS, allowableAt('A283 Gr.C', 300).MPa), 'the shoe at the design temperature');
assert.ok(c.source, 'the case remembers where it came from');
assert.match(c.source.label, /Local-stress table \(older\): NPS 10 CS, with pad, 19\.6 bar g, 300 °C/u);
assert.ok(c.source.sources['pipe.wall'] && c.source.sources['materials.shoeS'], 'where each field came from');

// 2. The weld table.
const wstd = standardShoe({ table: 'weld', cls: 'CS', nps: 6, pad: true, pressure: 10, tempC: 200 });
const w = applyStandardShoe(start, wstd);
assert.ok(Array.isArray(w.shoe.plates), 'the weld table gives plates');
assert.deepEqual(w.shoe.plates.map((p) => [p.kind, p.length, p.thickness]), weldTablePlates(wstd.weldSection).map((p) => [p.kind, p.length, p.thickness]));
assert.equal(w.shoe.plates.length, 3, 'section B: a web and two end gussets');
assert.equal(w.shoe.height, 200, 'the weld sheet\'s lever arm');
const a = weldTablePlates({ type: 'A', d: 200, b1: 8, b2: 0 });
assert.deepEqual(a.map((p) => [p.kind, p.faces]), [['web', 'both']], 'a lone web is welded on both faces');
assert.ok(runShoeCase(w).ok, 'the weld table\'s shoe runs');

// 3. Where it came from, and what changed.
assert.deepEqual(sourceChanges(c), [], 'nothing changed right after a fill');
const edited = normalizeShoeCase(JSON.parse(JSON.stringify(c)));
edited.shoe.height = 250;
edited.cases[4].W = 99;
assert.deepEqual(sourceChanges(edited).map((x) => [x.path, x.was, x.now]), [['shoe.height', std.fields.shoe.height, 250], ['cases.4.W', std.fields.cases[4].W, 99]]);
const typed = normalizeShoeCase(JSON.parse(JSON.stringify(c)));
typed.shoe.height = `${c.shoe.height}.0`;
assert.deepEqual(sourceChanges(typed), [], 'the same number typed differently is no change');
const saved = normalizeShoeCase(JSON.parse(JSON.stringify(edited)));
assert.deepEqual(saved.source, edited.source, 'a saved file keeps the source');
const fewer = normalizeShoeCase({ ...JSON.parse(JSON.stringify(c)), cases: c.cases.slice(0, 2) });
assert.ok(sourceChanges(fewer).some((x) => x.path === 'cases' && x.was === 5 && x.now === 2), 'a removed load case shows');
assert.equal(normalizeShoeCase(DEFAULT_SHOE_CASE).source, null, 'a case typed by hand has no source');
assert.equal(normalizeShoeCase({ source: 'not an object' }).source, null);
assert.deepEqual(sourceChanges(normalizeShoeCase({})), []);

// 4. Allowables only.
const al = allowablesFrom({ grade: 'A106 Gr.B', tempC: 300, shoeGrade: 'A283 Gr.C' });
assert.ok(rel(al.materials.Sh, allowableAt('A106 Gr.B', 300).MPa) && rel(al.materials.shoeS, allowableAt('A283 Gr.C', 300).MPa));
const ss = allowablesFrom({ grade: 'A312 TP316/316L', tempC: 300, shoeGrade: 'A240 TP316/316L' });
assert.ok(ss.materials.Sc > ss.materials.Sh && ss.materials.shoeS === ss.materials.Sh && ss.notes.some((n) => /^Stainless: 316L/u.test(n)), 'SS at 300 °C: 316L throughout, and said (D3)');
const ss316 = allowablesFrom({ grade: 'A312 TP316/316L', tempC: 300, shoeGrade: 'A240 TP316/316L', stainless: '316' });
for (const k of ['Sc', 'Sh', 'shoeS']) assert.ok(ss316.materials[k] > 1.1 * ss.materials[k], `316 is higher: ${k}`);
assert.ok(!al.notes.some((n) => /^Stainless/u.test(n)), 'carbon steel says nothing about stainless');
const hot = allowablesFrom({ grade: 'A312 TP316/316L', tempC: 500, shoeGrade: 'A240 TP316/316L' });
assert.ok(hot.materials.Sh === undefined && hot.materials.shoeS === undefined && hot.notes.some((n) => /up to 482 °C/u.test(n)), 'past the last 316L value: type it');
// A grade is its own row, also where the workbook gave its class another alloy's value (CRA, D3).
assert.ok(rel(allowablesFrom({ grade: 'B444 N06625', tempC: 200, shoeGrade: 'A283 Gr.C' }).materials.Sh, (39.6 + 0.92 * (39.2 - 39.6)) * KSI_TO_MPA), 'alloy 625 at 200 °C (392 °F)');
// Changing the choice leaves one stainless note, the new one.
const both = applyAllowables(applyAllowables(c, ss, 'x'), ss316, 'x');
assert.deepEqual(both.source.notes.filter((n) => /^Stainless/u.test(n)).map((n) => n.slice(0, 15)), ['Stainless: 316 ']);
const ssShoe = applyStandardShoe(start, standardShoe({ cls: 'SS', nps: 10, pad: true, pressure: 10, tempC: 300, stainless: '316' }));
assert.match(ssShoe.source.label, /, 316 values, stainless plate$/u);
assert.equal(normalizeShoeCase(JSON.parse(JSON.stringify(ssShoe))).source.choice.stainless, '316', 'a saved case keeps the choice');
assert.doesNotMatch(c.source.label, /values|plate/u, 'a carbon steel shoe does not name it');
const ssCarbon = applyStandardShoe(start, standardShoe({ cls: 'SS', nps: 10, pad: true, pressure: 10, tempC: 300, plate: 'CARBON' }));
assert.match(ssCarbon.source.label, /, 316L values, carbon steel plate$/u);
assert.equal(normalizeShoeCase(JSON.parse(JSON.stringify(ssCarbon))).source.choice.plate, 'CARBON', 'a saved case keeps the plate');
// Every standard size follows the plate chosen.
for (const [plate, grade] of [['STAINLESS', 'A240 TP316/316L'], ['CARBON', 'A283 Gr.C']]) {
  const many = standardSizes({ table: 'weld', cls: 'SS', nps: 10, pad: true, pressure: 10, tempC: 300, plate }).sizes;
  assert.ok(many.length === 26 && many.filter((x) => rel(Number(x.shoeS), allowableAt(grade, 300).MPa)).length >= 25, `${plate}: the sizes' shoe allowable`);
}
const own = allowablesFrom({ grade: 'A106 Gr.B', tempC: 400, shoeGrade: 'A283 Gr.C', shoeTempC: 206 });
assert.ok(rel(own.materials.shoeS, allowableAt('A283 Gr.C', 206).MPa) && /you set/u.test(own.sources['materials.shoeS']));
const withA = applyAllowables(c, own, 'x');
assert.ok(rel(withA.materials.shoeS, own.materials.shoeS) && sourceChanges(withA).length === 0, 'allowables filled count as filled, not changed');
const handTyped = applyAllowables(normalizeShoeCase(DEFAULT_SHOE_CASE), al, 'Allowables: A106 Gr.B at 300 °C');
assert.equal(handTyped.source.label, 'Allowables: A106 Gr.B at 300 °C');
assert.deepEqual(Object.keys(handTyped.source.values).sort(), ['materials.Sc', 'materials.Sh', 'materials.shoeS']);
assert.deepEqual(allowablesFrom({ grade: 'A106 Gr.B', tempC: '', shoeGrade: 'A283 Gr.C' }).materials, {}, 'no temperature, nothing');

// 5. Blast.
assert.equal(CASE_KINDS.BLAST, 'Blast');
assert.equal(kindOf('blast'), 'BLAST');
assert.equal(kindOf('Blast'), 'BLAST');
assert.deepEqual(normalizeShoeCase({}).criteria.rules.BLAST, { a: 0, b: 1 }, 'the example set has a Blast rule');

console.log('PASS shoe-standard: a filled standard shoe is the database\'s and runs; the weld table gives its own section; the source shows every change; allowables only; Blast is a kind');
