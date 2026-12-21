/**
 * Pipe shoe, roadmap R5.3 (docs/SHOE-RECORD.md, criteria S1 to S10, set before any run):
 *  S1-S6 the validation suite: the CRF workbook's example, Kellogg 3810 and Blodgett hand calculations, Table B's limit;
 *  S7    the CRF workbook's own conventions (X1 to X5) reproduce its cached stresses from the shared line loads;
 *  S8    a blank required input says "Input required" and names it (pad, arrangement and plates only when used);
 *  S9    the sketch: the case's own values, and no pad without one;
 *  S10   the record: every part present, each step with its source, repeatable with a fixed date.
 * The shoe in the project file is checked here too. Then the falsifiers named in the criteria: each must fail.
 */
import assert from 'node:assert/strict';
import { CRF_SHOE_CASE, SHOE_SUITE_CASES } from '../src/app/shoe/shoe-suite-cases.js';
import { runShoeSuite } from '../src/app/shoe/shoe-suite.js';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, runShoeCase } from '../src/app/shoe/shoe-case.js';
import { kelloggStresses, lessMillTolerance } from '../src/app/shoe/shoe-kellogg.js';
import { shoeSketchSvg } from '../src/app/shoe/shoe-sketch.js';
import { SHOE_RECORD_SOURCES, buildShoeRecordHtml } from '../src/app/shoe/shoe-record.js';
import { buildProject, readProject } from '../src/app/project/project-file.js';
import { EXAMPLE_VESSELS, normalizeVessel } from '../src/app/wrc/vessel-model.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.abs(b);
const ROLES = Object.freeze(['record-inputs', 'record-loads', 'record-sketch', 'shoe-sketch', 'record-steps', 'record-verdict', 'record-wrc', 'record-suite-summary', 'record-suite']);
const missingRoles = (html) => ROLES.filter((role) => !html.includes(`data-role="${role}"`));
const escText = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll("'", '&#39;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const setPath = (o, path, v) => { const k = path.split('.'); k.slice(0, -1).reduce((x, y) => x[y], o)[k.at(-1)] = v; return o; };

// S1-S6: the suite.
{
  const suite = runShoeSuite();
  for (const c of suite) for (const k of c.checks) assert.ok(k.pass, `${c.id} ${k.key}: expected ${k.expected}, got ${k.actual}`);
  ok(`S1-S6. ${suite.length} benchmark cases, ${suite.reduce((s, c) => s + c.checks.length, 0)} values within their sources' tolerances`);
}

// S7: the CRF workbook's own conventions, from the app's shared line loads; its cached results at full precision.
{
  const r = runShoeCase(CRF_SHOE_CASE);
  const [shoe, pad] = r.cases[0].kellogg.places;
  const R = 168.3 / 2; const P = 10;
  const shape = (t) => Math.sqrt(R) / t ** 1.5;
  const tShoe = lessMillTolerance(12, { value: 12.5, unit: '%' }); // X1: the pad alone
  const f = shoe.lineLoads; const g = pad.lineLoads; const T = pad.T;
  const wb = {
    shoeSC: [1.17 * 1.5 * (f.fC + f.fA) * shape(tShoe), 102.52088210809335], // X2, X3
    shoeSL: [1.17 * (f.fL + 1.5 * f.fA) * shape(tShoe), 14.896196545620398], // X3
    shoeResultant: [1.17 * 1.5 * (f.fL + f.fC + f.fA) * shape(tShoe), 113.03584437559009], // X5
    padSCbending: [1.17 * 1.5 * (g.fC + g.fA) * shape(T), 39.28955050838674], // X2
    padSLbending: [1.17 * (g.fL + 1.5 * g.fA) * shape(T), 24.546469659978566],
    hoop: [P * R / T, 164.59657701711495], longitudinal: [P * R / (2 * T), 82.29828850855748],
    padSC: [1.17 * 1.5 * (g.fC + g.fA) * shape(T) + P * R / T, 203.8861275255017],
    padSL: [1.17 * (g.fL + 1.5 * g.fA) * shape(T) + P * R / (2 * T), 106.84475816853605],
    allowable: [1.5 * 137.9, 206.85000000000002], // X4
  };
  for (const [k, [mine, cached]] of Object.entries(wb)) assert.ok(same(mine, cached), `${k}: ${mine} vs the workbook's ${cached}`);
  assert.ok(same(pad.SL, wb.padSL[1]), 'the app and the workbook agree on SL at the pad\'s edge');
  assert.ok(shoe.SC > 2 * wb.shoeSC[1] && pad.SC > wb.padSC[1], 'and differ around the pipe, where X1 to X3 apply');
  ok(`S7. the CRF workbook's ${Object.keys(wb).length} cached stresses follow from the shared line loads with its own conventions X1 to X5`);
}

// The shoe in the project file (decision 25, batch 3a): saved and opened unchanged.
{
  const vessel = normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL);
  const c = normalizeShoeCase(CRF_SHOE_CASE);
  assert.deepEqual(normalizeShoeCase(readProject(clone(buildProject({ vessel, shoe: c }))).shoe), c);
  assert.equal(readProject(clone(buildProject({ vessel }))).shoe, null);
  ok('project file: the CRF case saved and opened unchanged; absent leaves the tab alone');
}

const REQUIRED = Object.freeze([
  ['pipe.outsideDiameter', 'The pipe outside diameter'], ['pipe.wall', 'The pipe wall'], ['pipe.corrosionAllowance', 'The corrosion allowance'],
  ['pipe.millTolerance.value', 'The pipe mill tolerance'], ['pressure', 'The design pressure'], ['materials.Sc', 'Sc (the pipe\'s cold allowable)'],
  ['materials.Sh', 'Sh (the pipe\'s hot allowable)'], ['materials.shoeS', 'The shoe material\'s hot allowable'], ['shoe.height', 'The shoe height'],
  ['shoe.weldLeg', 'The weld leg'], ['pad.width', 'The pad width'], ['pad.length', 'The pad length'], ['pad.thickness', 'The pad thickness'],
  ['pad.millTolerance.value', 'The pad mill tolerance'], ['shoe.webLength', 'The web length'], ['shoe.gussetLength', 'The gusset length'],
  ['shoe.plateThickness', 'The plate thickness'], ['cases.0.W', 'Load case 1 (Sustained): W'], ['cases.1.WC', 'Load case 2 (Thermal): WC'],
  ['criteria.rules.THERMAL.a', 'Criteria, Thermal (expansion): a'],
]);

/** S8 on one case and one blanked input; throws when the blank is not named. */
function requireNamed(base, path, label, value = '') {
  const r = runShoeCase(setPath(clone(base), path, value));
  assert.equal(r.status, 'INPUT_REQUIRED', `${path} blank`);
  assert.deepEqual(r.missing, [label], `${path} names only ${label}`);
  assert.ok(r.problems[0].startsWith('Input required: '), `${path}: Input required first`);
}

// S8: Input required.
{
  const base = { ...clone(DEFAULT_SHOE_CASE), pad: { ...DEFAULT_SHOE_CASE.pad, on: true } };
  for (const [path, label] of REQUIRED) requireNamed(base, path, label);
  const noPad = { ...clone(base), pad: { on: false, width: '', length: '', thickness: '', millTolerance: { value: '', unit: '%' } } };
  assert.equal(runShoeCase(noPad).ok, true, 'the pad\'s inputs only with a pad');
  const own = clone(CRF_SHOE_CASE); own.shoe.webLength = ''; own.shoe.gussetLength = ''; own.shoe.plateThickness = '';
  assert.equal(runShoeCase(own).ok, true, 'the arrangement\'s dimensions only for an arrangement');
  requireNamed(CRF_SHOE_CASE, 'shoe.plates.2.length', 'Gusset 3: its length');
  assert.equal(normalizeShoeCase(setPath(clone(base), 'cases.0.W', '')).cases[0].W, '', 'a blank load stays blank');
  assert.equal(runShoeCase({ ...clone(base), cases: [{ ...base.cases[0], pressure: '' }] }).ok, true, 'a blank load-case pressure is the design pressure');
  ok(`S8. each of ${REQUIRED.length + 1} required inputs blank gives Input required with its name; pad, arrangement and plates only when used`);
}

// S9: the sketch.
{
  const c = normalizeShoeCase(CRF_SHOE_CASE);
  const svg = shoeSketchSvg(c);
  for (const t of ['Plan: 1 web, 3 gussets', 'Pad 350 mm along × 140 mm around × 12 mm', 'Pipe 168.3 mm OD, wall 12.7 mm', 'h 100 mm', 'CRF example (Sustained): W 10 kN, WL 10 kN, WC 10 kN']) assert.ok(svg.includes(t), `sketch shows "${t}"`);
  assert.equal((svg.match(/opacity="0.45"/gu) ?? []).length, 5, 'four plates and the shoe\'s stem');
  assert.ok(!shoeSketchSvg({ ...c, pad: { ...c.pad, on: false } }).includes('sketch-pad'));
  ok('S9. sketch: the case\'s own values; a pad only with one');
}

// S10: the record.
{
  const at = new Date('2026-12-21T09:30:00Z');
  const html = buildShoeRecordHtml(CRF_SHOE_CASE, { generatedAt: at, appVersion: 'test' });
  assert.equal(html, buildShoeRecordHtml(CRF_SHOE_CASE, { generatedAt: at, appVersion: 'test' }));
  assert.deepEqual(missingRoles(html), []);
  for (const s of Object.values(SHOE_RECORD_SOURCES)) assert.ok(html.includes(escText(s)), `cites ${s.slice(0, 40)}`);
  assert.ok(html.includes(`${SHOE_SUITE_CASES.length} of ${SHOE_SUITE_CASES.length} cases pass`));
  assert.equal((html.match(/<td>2\.1\.\d<\/td>/gu) ?? []).length, 9, 'nine steps for the load case');
  const blank = buildShoeRecordHtml(setPath(clone(DEFAULT_SHOE_CASE), 'pipe.wall', ''), { generatedAt: at });
  assert.ok(blank.includes('Input required: The pipe wall.'));
  ok('S10. record: inputs, loads, sketch, steps with sources, verdict, WRC 537, suite; repeatable; Input required shown');
}

// Falsifiers.
{
  const failing = (cases) => runShoeSuite(cases).some((c) => !c.pass);
  const byId = (id) => SHOE_SUITE_CASES.find((c) => c.id === id);
  const withExpected = (c, key, value) => ({ ...c, checks: c.checks.map((k) => (k.key === key ? { ...k, expected: value } : k)) });
  const hand = byId('KELLOGG-HAND');
  const f = { fL: 1e6 * 150 / 6.75e6, fC: 1e6 * 50 / 250000, fA: 10000 / 600 };
  const R = 84.15; const T = 12.7 * 0.875 - 6; const t = T + 10.5;
  assert.ok(failing([withExpected(hand, 'shoe.SL', kelloggStresses(f, { t, T: t, R, P: 10 }).SL)]), 'F1 the pressure stress at the shoe on t must fail');
  assert.ok(failing([withExpected(hand, 'shoe.SCthermal', kelloggStresses(f, { t, T, R, P: 10 }).SC)]), 'F2 the 1.5 on fC in a thermal case must fail');
  const g = { fL: 1e6 * 175 / 15720833.333333332, fC: 1e6 * 70 / 3887333.3333333335, fA: 10000 / 980 };
  assert.ok(failing([withExpected(byId('CRF-PAD-EDGE'), 'SL', kelloggStresses(g, { t, T, R, P: 10 }).SL)]), 'F3 the pad inside t at the pad\'s edge must fail');
  const noSketch = buildShoeRecordHtml(CRF_SHOE_CASE, { generatedAt: new Date(0) }).replace(/<svg[\s\S]*<\/svg>/u, '');
  assert.deepEqual(missingRoles(noSketch), ['shoe-sketch'], 'F4 the record without its sketch is caught');
  assert.throws(() => requireNamed(DEFAULT_SHOE_CASE, 'cases.0.W', 'Load case 1 (Sustained): W', 0), 'F5 a blank load filled with 0 is caught');
  const moved = runShoeSuite([{ ...byId('CRF-LINE-LOADS'), inputs: { ...CRF_SHOE_CASE, shoe: { ...CRF_SHOE_CASE.shoe, height: 101 } } }])[0];
  const ownValues = { ...byId('CRF-LINE-LOADS'), checks: byId('CRF-LINE-LOADS').checks.map((k, i) => ({ ...k, expected: moved.checks[i].actual })) };
  assert.ok(failing([ownValues]), 'F6 the suite judged against the app\'s own value (from a 1 % taller shoe) must fail');
  ok('F1-F6. falsifiers: K1 undone, thermal 1.5, pad in t at the edge, no sketch, a blank load as 0, the app\'s own value as expected each fail');
}

console.log(`shoe-record-suite-check: ${checks} checks passed`);
