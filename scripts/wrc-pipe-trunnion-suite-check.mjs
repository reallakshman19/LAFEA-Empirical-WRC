/**
 * Pipe trunnion, roadmap R5.1 (docs/TRUNNION-RECORD.md, criteria T1 to T10, set before any run):
 *  T1-T6 the validation suite: every benchmark case against its source's printed value (trunnion-suite-cases.js);
 *  T7    the trunnion in the project file: saved and opened unchanged; absent leaves the tab alone; broken is refused;
 *  T8    a blank required input says "Input required" and names it, for the pipe check and the weld check;
 *  T9    the sketch: the case's own values, and no pad without one;
 *  T10   the record: every part present, each step with its source, repeatable with a fixed date;
 *  T11   (in the suite) the second CRF trunnion workbook's line loads, shared SL bending term and trunnion bending;
 *  T12   that workbook's own conventions, written out here (X1 to X5), reproduce every one of its results.
 * Then the falsifiers: each wrong formula or dropped part named in the criteria must make its check fail.
 */
import assert from 'node:assert/strict';
import { TRUNNION_SUITE_CASES } from '../src/app/trunnion/trunnion-suite-cases.js';
import { runTrunnionSuite } from '../src/app/trunnion/trunnion-suite.js';
import { DEFAULT_TRUNNION_CASE, TRUNNION_FIELDS, missingInputs, normalizeTrunnionCase, runTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { trunnionSketchSvg } from '../src/app/trunnion/trunnion-sketch.js';
import { RECORD_SOURCES, buildTrunnionRecordHtml } from '../src/app/trunnion/trunnion-record.js';
import { buildProject, readProject } from '../src/app/project/project-file.js';
import { EXAMPLE_VESSELS, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import * as weldModule from '../src/app/trunnion/trunnion-weld.js';
import { kelloggStresses } from '../src/app/shoe/shoe-kellogg.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const vessel = normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL);
const RECORD_ROLES = Object.freeze(['record-inputs', 'record-sketch', 'trunnion-sketch', 'record-steps', 'record-verdict', 'record-weld', 'record-wrc', 'record-suite-summary', 'record-suite']);
const missingRoles = (html) => RECORD_ROLES.filter((role) => !html.includes(`data-role="${role}"`));

// T1-T6: the suite.
{
  const suite = runTrunnionSuite();
  assert.equal(suite.length, TRUNNION_SUITE_CASES.length);
  for (const c of suite) {
    for (const k of c.checks) assert.ok(k.pass, `${c.id} ${k.key}: expected ${k.expected}, got ${k.actual} (difference ${k.diff})`);
  }
  const n = suite.reduce((s, c) => s + c.checks.length, 0);
  ok(`T1-T6. ${suite.length} benchmark cases, ${n} values, each within its source's printed precision`);
}

// T7: the project file.
{
  const c = normalizeTrunnionCase({ ...clone(DEFAULT_TRUNNION_CASE), title: 'T-7', weld: { leg: 6, normal: 40, shear: 30, equivalent: 45 } });
  const read = readProject(clone(buildProject({ vessel, trunnion: c })));
  assert.deepEqual(normalizeTrunnionCase(read.trunnion), c, 'saved and opened unchanged');
  assert.equal(readProject(clone(buildProject({ vessel }))).trunnion, null, 'no section: the tab is left alone');
  const broken = clone(buildProject({ vessel, trunnion: c }));
  broken.trunnion.schema = 'something-else';
  assert.throws(() => readProject(broken), /pipe-trunnion section/u);
  broken.trunnion = { schema: 'lafea-emp-app/pipe-trunnion/v1', case: { pipe: 3 } };
  assert.throws(() => readProject(broken), /pipe-trunnion section/u);
  ok('T7. project file: trunnion saved and opened unchanged; absent leaves the tab; broken refused in plain words');
}

// T8: Input required.
{
  const required = Object.entries(TRUNNION_FIELDS).filter(([g]) => g !== 'weld').flatMap(([, f]) => f).filter((f) => f[4]?.required !== false);
  assert.equal(required.length, 19, 'only the choices, their temperature and the weld are optional');
  for (const [path, label] of required) {
    const c = clone(DEFAULT_TRUNNION_CASE);
    const keys = path.split('.');
    keys.slice(0, -1).reduce((o, k) => o[k], c)[keys.at(-1)] = '';
    const r = runTrunnionCase(c);
    assert.equal(r.status, 'INPUT_REQUIRED', `${path} blank`);
    assert.ok(r.kellogg.reasons[0].includes(label), `${path}: names ${label}`);
  }
  const noPad = { ...clone(DEFAULT_TRUNNION_CASE), pad: { on: false, width: '', thickness: '' } };
  assert.deepEqual(missingInputs(normalizeTrunnionCase(noPad)), [], 'a blank pad is fine without a pad');
  const weld = runTrunnionCase({ ...clone(DEFAULT_TRUNNION_CASE), weld: { leg: 6, normal: 40, shear: '', equivalent: '' } });
  assert.equal(weld.status, 'INPUT_REQUIRED');
  assert.deepEqual(weld.missing, ['Weld shear stress limit', 'Weld combined stress limit']);
  assert.equal(runTrunnionCase(DEFAULT_TRUNNION_CASE).weld.asked, false, 'no leg: the weld is not checked, nothing filled in');
  ok(`T8. each of ${required.length} required inputs blank gives Input required with its name; weld limits too`);
}

// T9: the sketch.
{
  const c = normalizeTrunnionCase(DEFAULT_TRUNNION_CASE);
  const svg = trunnionSketchSvg(c);
  for (const text of ['pipe OD 228.7 mm', 'wall 35.2 mm', 'trunnion OD 168.275 mm', 'length to the load 300 mm', 'FA 10000 N', 'FL 8000 N', 'FC 10000 N', 'pad 88 mm wide beyond, 13 mm thick']) {
    assert.ok(svg.includes(text), `sketch shows "${text}"`);
  }
  assert.ok(!trunnionSketchSvg({ ...c, pad: { ...c.pad, on: false } }).includes('sketch-pad'), 'no pad drawn without one');
  ok('T9. sketch: the case\'s own values; no pad without one');
}

// T10: the record.
{
  const at = new Date('2026-12-21T08:00:00Z');
  const c = { ...clone(DEFAULT_TRUNNION_CASE), weld: { leg: 6, normal: 40, shear: 30, equivalent: 45 } };
  const html = buildTrunnionRecordHtml(c, { generatedAt: at, appVersion: 'test' });
  assert.equal(html, buildTrunnionRecordHtml(c, { generatedAt: at, appVersion: 'test' }), 'repeatable');
  assert.deepEqual(missingRoles(html), [], 'record has every part');
  for (const s of Object.values(RECORD_SOURCES).filter((x) => !x.includes('Table B'))) assert.ok(html.includes(s.replaceAll('"', '&quot;').replaceAll("'", '&#39;')), `record cites: ${s.slice(0, 40)}`);
  for (const [path] of Object.values(TRUNNION_FIELDS).flat()) assert.ok(html.includes(`>${path.split('.').reduce((o, k) => o[k], normalizeTrunnionCase(c))}<`), `record shows ${path}`);
  assert.ok(html.includes(`${TRUNNION_SUITE_CASES.length} of ${TRUNNION_SUITE_CASES.length} cases pass`));
  const blank = buildTrunnionRecordHtml({ ...clone(DEFAULT_TRUNNION_CASE), pipe: { ...DEFAULT_TRUNNION_CASE.pipe, wall: '' } }, { generatedAt: at });
  assert.ok(blank.includes('Input required: Pipe nominal wall'), 'a blank input shows in the record');
  ok('T10. record: inputs, sketch, steps with sources, verdict, weld, WRC 537, suite; repeatable; Input required shown');
}

// T12: the second CRF workbook's own conventions reproduce all its results (numbers only; none of its names).
{
  const W = { R: 254, tp: 12.7, c: 0, tr: 12.7, P: 7.8, Sh: 219, d: 406.4, tt: 12.7, FL: 34000, FC: 7000, FA: 7500, L: 896 };
  const R = { SLP: 39, SCP: 78, SL: 34.2091112907485, SC: 14.086104649131737, SA: 1.2835154347861588, long: 74.49262672553466, circ: 93.3696200839179, allow: 328.5, member: 20.745012522937575 };
  const close = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
  const t = W.tp - W.c + W.tr; // X1: no mill tolerance; the pad in the wall for bending and pressure (X3)
  const shape = Math.sqrt(W.R) / t ** 1.5;
  const r = W.d / 2;
  const fL = (W.FL * W.L) / (Math.PI * r * r);
  const fC = (W.FC * W.L) / (Math.PI * r * r);
  const fA = W.FA / (2 * Math.PI * r);
  close((W.P * W.R) / (2 * t), R.SLP, 'X3 SLP on t'); close((W.P * W.R) / t, R.SCP, 'X3 SCP on t');
  close(1.17 * fL * shape, R.SL, 'SL'); close(2.34 * fC * shape, R.SC, 'X2 SC = 2.34 fC'); close(1.5 * 1.17 * fA * shape, R.SA, 'SA');
  close(R.SL + R.SA + R.SLP, R.long, 'along'); close(R.SC + R.SA + R.SCP, R.circ, 'around');
  close(1.5 * W.Sh, R.allow, 'X4 1.5 Sh, no cap');
  const di = W.d - 2 * W.tt;
  close(Math.hypot(W.FL * W.L, W.FC * W.L) / ((Math.PI * (W.d ** 4 - di ** 4)) / (32 * W.d)), R.member, 'X5 trunnion bending only');
  // Where Kellogg 3810 (the app) differs, on the same numbers: around the pipe and the pressure wall.
  const k = kelloggStresses({ fL, fC, fA }, { t, T: W.tp - W.c, R: W.R, P: W.P });
  assert.ok(k.SC > R.circ, 'Kellogg 3810 around the pipe (fL with 1.5 fC, pressure on the pipe wall) is higher here');
  ok(`T12. second CRF workbook: its conventions X1 to X5 reproduce its 9 results; Kellogg 3810 SC ${k.SC.toFixed(1)} vs its ${R.circ.toFixed(1)} MPa`);
}

// Falsifiers: each must make its check fail.
{
  const failing = (cases) => runTrunnionSuite(cases).some((c) => !c.pass);
  const vr = TRUNNION_SUITE_CASES.find((c) => c.id === 'VR-01');
  const wrongThroat = { ...vr, inputs: { ...vr.inputs, leg: vr.inputs.leg * Math.SQRT2 } }; // s used as the throat
  assert.ok(failing([wrongThroat]), 'F1 throat s instead of s/√2 must fail');
  const r = weldModule.weldRing(88.9, 6);
  assert.ok(Math.abs(Math.PI * r.a * r.r ** 2 - 1170580.86651) > 1, 'F2 ring I with r² instead of r³ must miss VR-01');
  const shifted = { ...vr, checks: vr.checks.map((k) => (k.key === 'Z' ? { ...k, expected: k.expected + 3 * k.tolerance } : k)) };
  assert.ok(failing([shifted]), 'F3 an expected value off by three tolerances must fail');
  const html = buildTrunnionRecordHtml(DEFAULT_TRUNNION_CASE, { generatedAt: new Date(0) }).replace(/<svg[\s\S]*<\/svg>/u, '');
  assert.deepEqual(missingRoles(html), ['trunnion-sketch'], 'F4 a record without the sketch is caught by T10');
  const lost = clone(buildProject({ vessel, trunnion: DEFAULT_TRUNNION_CASE }));
  delete lost.trunnion;
  assert.throws(() => assert.deepEqual(readProject(lost).trunnion, normalizeTrunnionCase(DEFAULT_TRUNNION_CASE)), 'F5 a project dropping the trunnion is caught by T7');
  const crf = TRUNNION_SUITE_CASES.find((c) => c.id === 'CRF-B-ALONG');
  assert.ok(failing([{ ...crf, inputs: { ...crf.inputs, t: 12.7 } }]), 'F6 the pipe wall alone for bending must miss the workbook\'s t = pipe + pad');
  ok('F1-F6. falsifiers: wrong throat, r² ring, a shifted expected value, no sketch, a dropped section, wrong wall each fail');
}

console.log(`wrc-pipe-trunnion-suite-check: ${checks} checks passed`);
