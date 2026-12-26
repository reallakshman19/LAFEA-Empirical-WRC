/**
 * Bare pipe on a bearing: shell theory decides (owner, 2026-12-26; src/app/barepipe/barepipe-check.js, docs/BARE-PIPE.md).
 *  V1. The verdict is the shell theory's highest stress intensity against 0.67·Sh: a load between the two answers passes the workbook's check and fails this one.
 *  V2. The limits in use: each its factor times Sh, with a source; the lowest decides, and only one does.
 *  V3. No verdict with a pad, on a refused case, or with a blank input; the workbook's figure is still there with a pad.
 *  V4. The tab and the record say it: the verdict, the workbook's figure beside it, the limits.
 *  V5. docs/BARE-PIPE.md: its table of cases, worked out again, and no recorded verdict that changes.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_BARE_PIPE_CASE, runBarePipeCase } from '../src/app/barepipe/barepipe-case.js';
import { BARE_PIPE_LIMITS } from '../src/app/barepipe/barepipe-check.js';
import { BARE_PIPE_TABLE, WORKBOOK_ALLOWABLE_FACTOR } from '../src/app/barepipe/barepipe-hand.js';
import { buildBarePipeRecordHtml } from '../src/app/barepipe/barepipe-record.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const D = DEFAULT_BARE_PIPE_CASE; const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const close = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.abs(b), `${what}: ${a}, wanted ${b}`);

{
  const { hand, shell, check } = runBarePipeCase(D);
  assert.equal(check.ok, true); assert.equal(check.stress, Math.max(...shell.rows.map((r) => r.intensity)), 'V1 the highest of the centre and the end');
  close(check.ratio, check.stress / (0.67 * 138), 'V1 its ratio'); assert.equal(check.pass, true); assert.ok(check.stress > 6 * hand.S);
  const between = runBarePipeCase({ ...D, load: { F: 3000 } }); assert.equal(between.hand.pass, true); assert.equal(between.check.pass, false, 'V1 shell theory decides');
  assert.equal(runBarePipeCase({ ...D, load: { F: 0.999 * check.load * 1000 } }).check.pass, true); assert.equal(runBarePipeCase({ ...D, load: { F: 1.001 * check.load * 1000 } }).check.pass, false, 'V1 the load it allows');
  ok('V1 the shell theory\'s stress decides, not the workbook\'s');
}
{
  assert.deepEqual(BARE_PIPE_LIMITS.map((l) => [l.id, l.factor]), [['WORKBOOK', WORKBOOK_ALLOWABLE_FACTOR], ['PRIMARY', 1.5], ['SECONDARY', 3]]);
  const deciding = BARE_PIPE_LIMITS.filter((l) => l.decides); assert.equal(deciding.length, 1); assert.equal(deciding[0].factor, Math.min(...BARE_PIPE_LIMITS.map((l) => l.factor)), 'V2 the lowest decides');
  assert.ok(BARE_PIPE_LIMITS.every((l) => l.source.length > 60));
  const { limits, stress } = runBarePipeCase({ ...D, load: { F: 3000 } }).check; for (const l of limits) { close(l.allowable, l.factor * 138, `V2 ${l.id}`); assert.equal(l.pass, stress <= l.factor * 138); }
  assert.deepEqual(limits.map((l) => l.pass), [false, true, true]);
  ok('V2 three limits in use, each with its source; the lowest decides');
}
{
  const pad = runBarePipeCase({ ...D, pad: { ...D.pad, on: true } }); assert.equal(pad.check.ok, false); assert.equal(pad.check.pass, undefined); assert.equal(pad.hand.ok, true); assert.match(pad.check.reasons.join(' '), /not used with a pad.*The shell FE gives its stress/u);
  for (const c of [{ ...D, load: { F: '' } }, { ...D, pipe: { ...D.pipe, corrosion: 5 } }]) { const { check } = runBarePipeCase(c); assert.equal(check.ok, false); assert.ok(check.reasons.length > 0); }
  ok('V3 no verdict with a pad, without a wall or with a blank input');
}
{
  const record = (c) => buildBarePipeRecordHtml(c, { generatedAt: new Date(0) }); const words = (html) => html.match(/data-role="record-verdict"[^>]*>(.*?)<\/p>/u)[1].replace(/<[^>]+>/gu, '');
  assert.equal(words(record(D)), 'Passes: shell theory 53.3 MPa at the bearing\'s centre (outside) against 0.67 × Sh = 92.46 MPa (ratio 0.576). The workbook\'s figure for comparison: S 8.16 MPa, ratio 0.088.');
  assert.match(words(record({ ...D, load: { F: 3000 } })), /^Fails: shell theory/u); assert.match(words(record({ ...D, pad: { ...D.pad, on: true } })), /^No verdict\..*for comparison: S/u);
  for (const l of BARE_PIPE_LIMITS) assert.ok(record(D).includes(`${l.name.replaceAll("'", '&#39;')}: ${l.factor} × Sh${l.decides ? ' (decides)' : ''}`), `V4 ${l.id}`);
  const panel = read('src/app/barepipe/barepipe-panel.js'); assert.match(panel, /check\.pass \? 'shoe__verdict--ok' : 'shoe__verdict--bad'/u); assert.match(panel, /check\.pass \? 'Passes' : 'Fails'/u); assert.doesNotMatch(panel, /h\.pass/u, 'V4 the workbook\'s own verdict is not on the tab');
  ok('V4 the record and the tab give the shell theory\'s verdict with the workbook\'s figure beside it');
}
{
  const doc = read('docs/BARE-PIPE.md'); const n = (v) => Math.round(v).toLocaleString('en-US');
  const cell = (c) => { const { hand: h, check: k } = runBarePipeCase(c); assert.equal(h.pass && k.limits.every((l) => l.pass), true, 'V5 no verdict changes'); return `${h.S.toFixed(2)}, ${h.ratio.toFixed(2)} | ${k.stress.toFixed(1)}, ${k.ratio.toFixed(2)} | ${n(1000 / h.ratio)} N, ${n(1000 * k.load)} N |`; };
  assert.ok(doc.includes(`| The workbook's example, 4 in, wall 3.05 | ${cell(D)}`), `V5 the example: ${cell(D)}`);
  const times = [];
  for (const { nps, width, radius } of BARE_PIPE_TABLE) {
    const wall = nps <= 8 ? 3.38 : 9.53; const c = { ...D, pipe: { ...D.pipe, nps: '', schedule: '', outsideRadius: radius, wall }, bearing: { length: 100, width } }; const row = cell(c); const r = runBarePipeCase(c); times.push(r.check.stress / r.hand.S);
    if ([1, 8, 12, 24, 42].includes(nps)) assert.ok(doc.includes(`| ${nps} in, wall ${wall} | ${row}`), `V5 ${nps} in: ${row}`);
  }
  const all = [...times, runBarePipeCase(D).check.stress / runBarePipeCase(D).hand.S]; assert.equal(`${Math.min(...all).toFixed(1)} to ${Math.max(...all).toFixed(1)}`, '3.6 to 6.5'); assert.ok(doc.includes('3.6 to 6.5 times less'));
  ok('V5 the document\'s cases, and no recorded verdict changes');
}
console.log(`wrc-bare-pipe-verdict-check: ${checks} checks passed`);
