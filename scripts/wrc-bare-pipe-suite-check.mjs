/**
 * Bare pipe on a bearing, roadmap R5.2 (docs/BARE-PIPE-RECORD.md, criteria B1 to B6, set before any run):
 *  B1-B2 the validation suite: the CRF workbook's example and the pinched cylinder, against their sources;
 *  B3    the bare pipe in the project file: saved and opened unchanged; absent leaves the tab alone; broken is refused;
 *  B4    a blank required input says "Input required" and names it (the pad's only with a pad);
 *  B5    the sketch: the case's own values, and no pad without one;
 *  B6    the record: every part present, each step with its source, repeatable with a fixed date.
 * Then the falsifiers named in the criteria: each must make its check fail.
 */
import assert from 'node:assert/strict';
import { BARE_PIPE_SUITE_CASES } from '../src/app/barepipe/barepipe-suite-cases.js';
import { runBarePipeSuite } from '../src/app/barepipe/barepipe-suite.js';
import { BARE_PIPE_FIELDS, DEFAULT_BARE_PIPE_CASE, missingInputs, normalizeBarePipeCase, runBarePipeCase } from '../src/app/barepipe/barepipe-case.js';
import { barePipeSketchSvg } from '../src/app/barepipe/barepipe-sketch.js';
import { BARE_PIPE_RECORD_SOURCES, buildBarePipeRecordHtml } from '../src/app/barepipe/barepipe-record.js';
import { buildProject, readProject } from '../src/app/project/project-file.js';
import { EXAMPLE_VESSELS, normalizeVessel } from '../src/app/wrc/vessel-model.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const vessel = normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL);
const ROLES = Object.freeze(['record-inputs', 'record-sketch', 'barepipe-sketch', 'record-steps', 'record-verdict', 'record-shell', 'record-suite-summary', 'record-suite']);
const missingRoles = (html) => ROLES.filter((role) => !html.includes(`data-role="${role}"`));
const escText = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll("'", '&#39;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// B1-B2: the suite.
{
  const suite = runBarePipeSuite();
  for (const c of suite) for (const k of c.checks) assert.ok(k.pass, `${c.id} ${k.key}: expected ${k.expected}, got ${k.actual}`);
  ok(`B1-B2. ${suite.length} benchmark cases, ${suite.reduce((s, c) => s + c.checks.length, 0)} values within their sources' tolerances`);
}

// B3: the project file.
{
  const c = normalizeBarePipeCase({ ...clone(DEFAULT_BARE_PIPE_CASE), title: 'B-3', pad: { ...DEFAULT_BARE_PIPE_CASE.pad, on: true } });
  const read = readProject(clone(buildProject({ vessel, barePipe: c })));
  assert.deepEqual(normalizeBarePipeCase(read.barePipe), c);
  assert.equal(readProject(clone(buildProject({ vessel }))).barePipe, null);
  const broken = clone(buildProject({ vessel, barePipe: c }));
  broken.barePipe.schema = 'x';
  assert.throws(() => readProject(broken), /bare-pipe section/u);
  ok('B3. project file: bare pipe saved and opened unchanged; absent leaves the tab; broken refused in plain words');
}

// B4: Input required.
{
  const required = Object.entries(BARE_PIPE_FIELDS).filter(([g]) => g !== 'pad').flatMap(([, f]) => f).filter((f) => f[4]?.required !== false);
  assert.equal(required.length, 8, 'only the choices and their temperature are optional');
  for (const [path, label] of required) {
    const c = clone(DEFAULT_BARE_PIPE_CASE);
    const keys = path.split('.');
    keys.slice(0, -1).reduce((o, k) => o[k], c)[keys.at(-1)] = '';
    const r = runBarePipeCase(c);
    assert.equal(r.status, 'INPUT_REQUIRED', path);
    assert.ok(r.hand.reasons[0].includes(label), `${path} names ${label}`);
  }
  assert.deepEqual(missingInputs(normalizeBarePipeCase({ ...clone(DEFAULT_BARE_PIPE_CASE), pad: { on: false, thickness: '', tolerance: '', length: '', width: '' } })), []);
  const padBlank = runBarePipeCase({ ...clone(DEFAULT_BARE_PIPE_CASE), pad: { ...DEFAULT_BARE_PIPE_CASE.pad, on: true, thickness: '' } });
  assert.deepEqual(padBlank.missing, ['Pad nominal thickness']);
  ok(`B4. each of ${required.length} required inputs blank gives Input required with its name; pad inputs only with a pad`);
}

// B5: the sketch.
{
  const c = normalizeBarePipeCase(DEFAULT_BARE_PIPE_CASE);
  const svg = barePipeSketchSvg(c);
  for (const t of ['R 57.15 mm', 'NPS 4, wall 3.05 mm', 'W 1.778 mm round the pipe', 'L 100 mm along the pipe', 'F 1000 N from the support']) assert.ok(svg.includes(t), `sketch shows "${t}"`);
  assert.ok(!svg.includes('sketch-pad'));
  assert.ok(barePipeSketchSvg({ ...c, pad: { ...c.pad, on: true } }).includes('pad 6 mm thick'));
  ok('B5. sketch: the case\'s own values; a pad only with one');
}

// B6: the record.
{
  const at = new Date('2026-12-21T09:30:00Z');
  const html = buildBarePipeRecordHtml(DEFAULT_BARE_PIPE_CASE, { generatedAt: at, appVersion: 'test' });
  assert.equal(html, buildBarePipeRecordHtml(DEFAULT_BARE_PIPE_CASE, { generatedAt: at, appVersion: 'test' }));
  assert.deepEqual(missingRoles(html), []);
  for (const s of Object.values(BARE_PIPE_RECORD_SOURCES)) assert.ok(html.includes(escText(s)), `cites ${s.slice(0, 40)}`);
  assert.ok(html.includes(`${BARE_PIPE_SUITE_CASES.length} of ${BARE_PIPE_SUITE_CASES.length} cases pass`));
  assert.ok(buildBarePipeRecordHtml({ ...clone(DEFAULT_BARE_PIPE_CASE), load: { F: '' } }, { generatedAt: at }).includes('Input required: Bearing load'));
  ok('B6. record: inputs, sketch, steps with sources, verdict, shell theory, suite; repeatable; Input required shown');
}

// Falsifiers.
{
  const failing = (cases) => runBarePipeSuite(cases).some((c) => !c.pass);
  const wb = BARE_PIPE_SUITE_CASES[0];
  const kelloggIn = { ...wb, checks: wb.checks.map((k) => (k.key === 'S' ? { ...k, expected: k.expected * 1.5 } : k)) };
  assert.ok(failing([kelloggIn]), 'F1 Kellogg\'s 1.5 in the workbook line must fail');
  const noW = { ...wb, inputs: { ...wb.inputs, width: 0 } };
  assert.ok(failing([noW]), 'F2 f on L alone must fail');
  const html = buildBarePipeRecordHtml(DEFAULT_BARE_PIPE_CASE, { generatedAt: new Date(0) }).replace(/<svg[\s\S]*<\/svg>/u, '');
  assert.deepEqual(missingRoles(html), ['barepipe-sketch'], 'F3 the record without its sketch is caught');
  const lost = clone(buildProject({ vessel, barePipe: DEFAULT_BARE_PIPE_CASE }));
  delete lost.barePipe;
  assert.throws(() => assert.deepEqual(readProject(lost).barePipe, normalizeBarePipeCase(DEFAULT_BARE_PIPE_CASE)), 'F4 a dropped section is caught');
  ok('F1-F4. falsifiers: Kellogg 1.5 in the workbook line, f without W, no sketch, a dropped section each fail');
}

console.log(`wrc-bare-pipe-suite-check: ${checks} checks passed`);
