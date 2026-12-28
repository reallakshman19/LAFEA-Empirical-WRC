/**
 * Vessel skirt, the calculation record: a self-contained HTML page to print or save. In order: the inputs with where
 * each came from and the sketch; each step of the hand check, fin theory and the shell estimate with its equation, its
 * numbers and its source; the 3·S screen; the limits; where the method comes from; the sign-off. The FE is not in it.
 * The same case and date give the same page, byte for byte. Pure: no DOM (the page look is the WRC report's).
 */
import { REPORT_STYLE, generatedLine, limitationsHtml, reportDocument } from '../wrc/wrc-report.js';
import { asField, esc, getPath, isBlank, shownValue } from '../ui-kit/fields.js';
import { SKIRT_FIELDS, normalizeSkirtCase, runSkirtCase } from './skirt-case.js';
import { FIN_CHART_CONSTANT, SKIRT_HAND_LIMITS } from './skirt-hand.js';
import { skirtSketchSvg } from './skirt-sketch.js';

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const GROUP_TITLES = Object.freeze({ design: 'Temperatures', skirt: 'Skirt', material: 'Material', vessel: 'Vessel and attachment' });

/** Where each step comes from. */
export const SKIRT_RECORD_SOURCES = Object.freeze({
  WORKBOOK: 'Owner\'s CRF workbook "vessel skirt temp"',
  CHART: 'The CRF workbook\'s own chart table, as it has it',
  FIN: `Fin theory; the constant ${FIN_CHART_CONSTANT} is a fit to the workbook's chart (docs/SKIRT.md)`,
  SHELL: 'Thin-shell theory for a long cylinder (Timoshenko), rigid vessel',
  SCREEN: 'Thermal stress is secondary: the usual primary-plus-secondary range limit (see below)',
});
const S = SKIRT_RECORD_SOURCES;

function inputsHtml(c, states) {
  const words = (raw) => {
    const f = asField(raw);
    const v = getPath(c, f.path);
    return isBlank(v) ? '—' : shownValue(f, v);
  };
  const rows = Object.entries(SKIRT_FIELDS).flatMap(([g, fields]) => [`<tr><th colspan="4">${esc(GROUP_TITLES[g])}</th></tr>`,
    ...fields.filter(([path]) => path !== 'design.Sps' || !isBlank(c.design.Sps)).map((f) => `<tr><td>${esc(f[1])}</td><td class="n">${esc(words(f))}</td><td>${esc(f[2])}</td><td>${esc(states[f[0]].text)}</td></tr>`)]);
  return `<h2>1. Inputs</h2>
<table data-role="record-inputs"><tr><th>Input</th><th>Value</th><th>Unit</th><th>Source</th></tr>
${rows.join('\n')}
</table>
<div data-role="record-sketch">${skirtSketchSvg(c)}</div>`;
}

const step = (n, what, equation, numbers, source) => `<tr><td>${n}</td><td>${esc(what)}</td><td>${esc(equation)}</td><td>${esc(numbers)}</td><td>${esc(source)}</td></tr>`;
const table = (role, rows) => `<table data-role="${role}"><tr><th>Step</th><th>What</th><th>Equation</th><th>Numbers</th><th>Source</th></tr>
${rows.join('\n')}
</table>`;

function handHtml(run) {
  if (!run.ok) return `<h2>2. Calculation</h2><p data-role="record-not-calculated" class="fail"><strong>Not calculated:</strong> ${run.reasons.map(esc).join(' ')}</p>`;
  const { workbook: w, fin } = run;
  return `<h2>2. Temperature and growth</h2>
${table('record-steps', [
    step('2.1', 'Chart parameter', 'K h / √t, h in ft, t in in', fmt(w.chartParameter), S.WORKBOOK),
    step('2.2', 'Fraction F', 'from the chart, rounded to 3 decimals', `${fmt(w.F, 4)}${w.beyondChart ? ' (past the chart\'s end: its last value)' : ''}`, S.CHART),
    step('2.3', 'Average temperature', 'T′ = Ta + F (T − Ta)', `${fmt(w.meanC)} °C`, S.WORKBOOK),
    step('2.4', 'Growth', 'h α (T′ − Ta), α from Ta to T′', `${fmt(w.growthMm, 3)} mm`, S.WORKBOOK),
    step('2.5', 'Fin theory beside it', `F = tanh(mh) / mh, mh = ${FIN_CHART_CONSTANT} K h / √t`, `F ${fmt(fin.F, 4)}, T′ ${fmt(fin.meanC)} °C, growth ${fmt(fin.growthMm, 3)} mm`, S.FIN),
  ])}`;
}

function shellHtml(run) {
  if (!run.ok) return '';
  const head = '<h2>3. Thermal bending at the skirt\'s top</h2>';
  if (!run.shell) return `${head}<p data-role="record-shell-refused" class="fail"><strong>Not calculated:</strong> ${run.shellReasons.map(esc).join(' ')}</p>`;
  const s = run.shell;
  const rows = [
    step('3.1', 'Mean radius', 'R = Rsi + t / 2', `${fmt(s.radius, 1)} mm`, S.SHELL),
    step('3.2', 'Decay constant', 'β = [3(1 − ν²)]^¼ / √(R t)', `${fmt(s.beta, 4)} /mm`, S.SHELL),
    step('3.3', 'Axial bending, outside', 'the top held at R α (T − Ta) with no rotation, the skirt\'s free growth R α θ(x), α from Ta to T', `${fmt(s.topBending, 1)} MPa${s.semiInfinite ? '' : ' (rough: the skirt is short, β h below 3)'}`, S.SHELL),
    ...(s.screen ? [step('3.4', 'Thermal range screen', run.rangeWords === '3·S' ? 'bending / 3 S' : 'bending / S_PS, S_PS typed by the user', `${fmt(s.screen.value, 1)} / ${fmt(s.screen.limit, 1)} = ${fmt(s.screen.ratio, 3)}`, S.SCREEN)] : []),
  ];
  return `${head}${table('record-shell', rows)}${s.screen
    ? `<p data-role="record-screen" class="${s.screen.pass ? 'pass' : 'fail'}">Thermal range alone: ${s.screen.pass ? 'within' : 'over'} ${esc(run.rangeWords)}. Add the primary stresses at the same place for a real check.</p>`
    : '<p class="muted" data-role="record-screen">No allowable S given, so no screen against 3·S.</p>'}`;
}

/** The record for a case. Options: generatedAt (a Date; fixed for a repeatable page), appVersion, shellLimits, basis. */
export function buildSkirtRecordHtml(raw, { generatedAt = new Date(), appVersion = '', shellLimits = [], basis = [] } = {}) {
  const c = normalizeSkirtCase(raw);
  const run = runSkirtCase(c);
  const body = [
    `<h1>Vessel skirt: calculation record</h1><div class="muted">${esc(c.title)}</div>${generatedLine(generatedAt, appVersion)}`,
    inputsHtml(c, run.states), handHtml(run), shellHtml(run),
    '<p class="muted" data-role="record-no-fe">The FE is not part of this record.</p>',
    limitationsHtml([...SKIRT_HAND_LIMITS, ...shellLimits].map(esc)),
    basis.length ? `<h2>Where the method comes from</h2><ol data-role="record-basis">${basis.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : '',
    '<div class="sign"><div>Prepared by / date</div><div>Checked by / date</div></div>',
  ];
  return reportDocument(`Vessel skirt record: ${c.title}`, body.join('\n'), REPORT_STYLE);
}
