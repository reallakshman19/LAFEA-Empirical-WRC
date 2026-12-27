/**
 * Bare pipe on a bearing, the per-case validation record (roadmap R5.2, docs/BARE-PIPE-RECORD.md criterion B6): a
 * self-contained HTML page to print or save as PDF. In order: the inputs with where each came from and the sketch;
 * the shell theory, which decides; the verdict with the limits in use; the workbook's figure step by step with its sources, for comparison; the
 * benchmark cases, each expected value against the app's; the limits; the sign-off. The same case and date give the
 * same page, byte for byte. Pure: no DOM (the page look is the WRC report's).
 */
import { REPORT_STYLE, generatedLine, limitationsHtml, reportDocument } from '../wrc/wrc-report.js';
import { activeBarePipeFields, barePipeScheduleOptions, normalizeBarePipeCase, runBarePipeCase } from './barepipe-case.js';
import { BARE_PIPE_HAND_LIMITS, KELLOGG_RADIAL_FACTOR, WORKBOOK_ALLOWABLE_FACTOR, WORKBOOK_CONSTANT } from './barepipe-hand.js';
import { asField, esc, getPath, isBlank, shownValue } from '../ui-kit/fields.js';
import { barePipeSketchSvg } from './barepipe-sketch.js';
import { runBarePipeSuite } from './barepipe-suite.js';

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const GROUP_TITLES = Object.freeze({ pipe: 'Pipe', pad: 'Pad', bearing: 'Bearing', load: 'Load', design: 'Allowable' });

/** Where each source is cited, so every step can name its own. */
export const BARE_PIPE_RECORD_SOURCES = Object.freeze({
  WORKBOOK: 'Owner\'s CRF workbook "Bare Pipe - Local Loading": f = F / 2(L + W), S = 1.17 f √R / t^1.5, limit 0.67 Sh',
  CONSTANT: '1.17: Kellogg, Design Manual, Piping Mechanical, Subject 3810, p. 1, = the long-cylinder ring-load constant 1.5 / [3(1 − ν²)]^¼ at ν 0.3',
  TABLE: 'W: the CRF workbook\'s table by nominal size (its own source is not stated); a typed value wins',
  SERIES: 'Bijlaard\'s double-series shell theory (barepipe-series.js), benchmarked in docs/BARE-PIPE.md: the check, by the owner\'s choice (2026-12-26)',
});

function inputsHtml(c, states) {
  const schedules = barePipeScheduleOptions(c);
  const words = (raw) => {
    const f = asField(raw);
    const v = getPath(c, f.path);
    return isBlank(v) ? '—' : shownValue({ ...f, options: schedules[f.path] ?? f.options }, v);
  };
  const groups = Object.entries(activeBarePipeFields(c));
  const rows = groups.flatMap(([g, fields]) => [`<tr><th colspan="4">${esc(GROUP_TITLES[g])}</th></tr>`,
    ...fields.map((f) => `<tr><td>${esc(f[1])}</td><td class="n">${esc(words(f))}</td><td>${esc(f[2])}</td><td>${esc(states[f[0]].text)}</td></tr>`)]);
  return `<h2>1. Inputs</h2>
<table data-role="record-inputs"><tr><th>Input</th><th>Value</th><th>Unit</th><th>Source</th></tr>
${rows.join('\n')}
</table>
<p class="muted">Pad: ${c.pad.on ? 'yes' : 'none'}. ${esc(BARE_PIPE_RECORD_SOURCES.TABLE)}.</p>
<div data-role="record-sketch">${barePipeSketchSvg(c)}</div>`;
}

const step = (n, what, equation, numbers, source) => `<tr><td>${n}</td><td>${esc(what)}</td><td>${esc(equation)}</td><td>${numbers}</td><td>${esc(source)}</td></tr>`;

function stepsHtml(h) {
  if (!h.ok) return `<h2>4. The workbook's figure</h2><p data-role="record-not-calculated"><strong>Not calculated:</strong> ${h.reasons.map(esc).join(' ')}</p>`;
  const rows = [
    step('4.1', 'Effective wall', 't = (Tnom − tolerance − corrosion) + (pad − pad tolerance)', `t ${fmt(h.t, 3)} mm`, BARE_PIPE_RECORD_SOURCES.WORKBOOK),
    step('4.2', 'Line load on the bearing\'s outline', 'f = F / 2(L + W)', `f ${fmt(h.f, 4)} N/mm`, BARE_PIPE_RECORD_SOURCES.WORKBOOK),
    step('4.3', 'Local stress', `S = ${WORKBOOK_CONSTANT} f √R / t^1.5`, `R ${fmt(h.R, 3)} mm: S ${fmt(h.S, 3)} MPa`, BARE_PIPE_RECORD_SOURCES.CONSTANT),
    step('4.4', 'Its limit', `${WORKBOOK_ALLOWABLE_FACTOR} × Sh`, `${fmt(h.allowable, 2)} MPa, ratio ${fmt(h.ratio, 3)}`, BARE_PIPE_RECORD_SOURCES.WORKBOOK),
    step('4.5', 'With Kellogg\'s factor', `${KELLOGG_RADIAL_FACTOR} × S (Kellogg Table A on a radial line load)`, `${fmt(h.kellogg.S, 3)} MPa, ratio ${fmt(h.kellogg.ratio, 3)}`, 'Kellogg 3810 pp. 4 to 7, Table A'),
  ];
  return `<h2>4. The workbook's figure, for comparison</h2>
<table data-role="record-steps"><tr><th>Step</th><th>What</th><th>Equation</th><th>Numbers</th><th>Source</th></tr>
${rows.join('\n')}
</table>`;
}

function verdictHtml(run) {
  const h = run.hand;
  if (run.status === 'INPUT_REQUIRED') return `<h2>3. Result</h2><p data-role="record-verdict" class="fail">Input required: ${run.missing.map(esc).join(', ')}.</p>`;
  if (!h.ok) return '<h2>3. Result</h2><p data-role="record-verdict" class="fail">Not calculated.</p>';
  const k = run.check;
  const own = `The workbook's figure for comparison: S ${fmt(h.S, 2)} MPa, ratio ${fmt(h.ratio, 3)}.${run.warning ? ` <strong data-role="record-size-warning">${esc(run.warning)}</strong>` : ''}`;
  if (!k.ok) return `<h2>3. Result</h2><p data-role="record-verdict" class="fail"><strong>No verdict.</strong> ${k.reasons.map(esc).join(' ')} ${own}</p>`;
  return `<h2>3. Result</h2><p data-role="record-verdict" class="${k.pass ? 'pass' : 'fail'}"><strong>${k.pass ? 'Passes' : 'Fails'}:</strong> shell theory ${fmt(k.stress, 1)} MPa at ${k.at} (${k.surface}) against ${k.limit.factor} × Sh = ${fmt(k.allowable, 2)} MPa (ratio ${fmt(k.ratio, 3)}). ${own}</p>
<table data-role="record-limits"><tr><th>Limit on the stress</th><th>Allowable, MPa</th><th>Ratio</th><th>Source</th></tr>
${k.limits.map((l) => `<tr><td>${esc(l.name)}: ${l.factor} × Sh${l.decides ? ' (decides)' : ''}</td><td class="n">${fmt(l.allowable, 2)}</td><td class="n">${fmt(l.ratio, 3)}</td><td>${esc(l.source)}</td></tr>`).join('\n')}
</table>
<p class="muted">No code gives a limit for the stress a support's load puts in a bare pipe; the lowest of the three in use decides. Pressure is in none of the numbers.</p>`;
}

function shellHtml(shell, h) {
  if (!shell.ok) return `<h2>2. The check: shell theory</h2><p class="muted" data-role="record-shell">Not used: ${(shell.reasons ?? []).map(esc).join(' ')}</p>`;
  const g = shell.governing;
  return `<h2>2. The check: shell theory</h2><p data-role="record-shell">Stress intensity ${fmt(g.intensity, 1)} MPa at the ${g.id === 'CENTRE' ? 'bearing\'s centre' : 'bearing\'s end'} (${g.surface}), ${h.ok ? `${fmt(g.intensity / h.S, 2)} times S. ` : ''}${esc(BARE_PIPE_RECORD_SOURCES.SERIES)}.</p>`;
}

function suiteHtml(suite) {
  const rows = suite.flatMap((c) => [`<tr><th colspan="6">${esc(c.id)}: ${esc(c.label)}<br><span class="muted">${esc(c.source)}</span></th></tr>`,
    ...c.checks.map((k) => `<tr><td>${esc(k.label)}</td><td class="n">${k.expected}</td><td class="n">${Number.isFinite(k.actual) ? k.actual.toPrecision(10) : '—'}</td><td class="n">${k.diff.toExponential(2)}</td><td class="n">${k.tolerance}${k.relative ? ' (relative)' : ''} ${esc(k.unit)}</td><td class="${k.pass ? 'pass' : 'fail'}">${k.pass ? 'pass' : 'MISS'}</td></tr>`)]);
  return `<h2>5. Benchmark cases</h2><p data-role="record-suite-summary">${suite.filter((c) => c.pass).length} of ${suite.length} cases pass. Expected values are the sources' own.</p>
<table data-role="record-suite"><tr><th>Check</th><th>Expected (source)</th><th>This app</th><th>Difference</th><th>Tolerance</th><th></th></tr>
${rows.join('\n')}
</table>`;
}

/** The record for a case. Options: generatedAt (a Date; fixed for a repeatable page), appVersion. */
export function buildBarePipeRecordHtml(raw, { generatedAt = new Date(), appVersion = '' } = {}) {
  const c = normalizeBarePipeCase(raw);
  const run = runBarePipeCase(c);
  const body = [
    `<h1>Bare pipe on a bearing: validation record</h1><div class="muted">${esc(c.title)}</div>${generatedLine(generatedAt, appVersion)}`,
    inputsHtml(c, run.states), shellHtml(run.shell, run.hand), verdictHtml(run), stepsHtml(run.hand), suiteHtml(runBarePipeSuite()),
    limitationsHtml(BARE_PIPE_HAND_LIMITS.map(esc)),
    '<div class="sign"><div>Prepared by / date</div><div>Checked by / date</div></div>',
  ];
  return reportDocument(`Bare pipe record: ${c.title}`, body.join('\n'), REPORT_STYLE);
}
