/**
 * Shared page kit, the calculation record (docs/UI-KIT.md): one self-contained page to print or save, in one order:
 * inputs with where each came from, the sketch, each step with its equation, its numbers and its source, the result
 * with its utilisation bars, anything more the tab adds, the limits, the sign-off. A step without an equation, numbers or a source
 * is refused. The same case and date give the same page. Pure: no DOM. Load it with import() when a record is asked for.
 */
import { REPORT_STYLE, SIGN_HTML, generatedLine, limitationsHtml, reportDocument } from '../wrc/wrc-report.js';
import { FIELD_STATES, asField, esc, getPath, isBlank, shownValue } from './fields.js';
import { UTILISATION_PRINT_STYLE, utilisationHtml } from './utilisation.js';

/** groups: [{ title, fields }]; states from fieldStates(). */
function inputsHtml(groups, values, states) {
  const rows = groups.flatMap((g) => [`<tr><th colspan="4">${esc(g.title)}</th></tr>`, ...g.fields.map(asField).map((f) => {
    const s = states[f.path];
    const v = getPath(values, f.path);
    return `<tr><td>${esc(f.label)}</td><td class="n">${isBlank(v) ? '—' : esc(shownValue(f, v))}</td><td>${esc(f.unit)}</td><td${s.state === FIELD_STATES.REQUIRED ? ' class="fail"' : ''}>${esc(s.text.replace(/^Source: /u, ''))}</td></tr>`;
  })]);
  return `<h2>1. Inputs</h2>\n<table data-role="record-inputs"><tr><th>Input</th><th>Value</th><th>Unit</th><th>Source</th></tr>\n${rows.join('\n')}\n</table>`;
}

function stepsHtml(steps, refused) {
  if (!steps.length) return `<h2>2. Calculation</h2><p class="fail" data-role="record-not-calculated">${esc(refused || 'Not calculated.')}</p>`;
  const rows = steps.map((s, i) => {
    for (const key of ['what', 'equation', 'numbers', 'source']) if (isBlank(s[key])) throw new TypeError(`Record step ${i + 1} (${s.what}) needs its ${key}.`);
    return `<tr><td>2.${i + 1}</td><td>${esc(s.what)}</td><td>${esc(s.equation)}</td><td>${esc(s.numbers)}</td><td>${esc(s.source)}</td></tr>`;
  });
  return `<h2>2. Calculation</h2>\n<table data-role="record-steps"><tr><th>Step</th><th>What</th><th>Equation</th><th>Numbers</th><th>Source</th></tr>\n${rows.join('\n')}\n</table>`;
}

/**
 * { title, caseTitle, groups, values, states, sketch (SVG), steps: [{ what, equation, numbers, source }], refused,
 *   verdict: { pass, text }, bars: [utilisation rows], extra (HTML), limits: [text], generatedAt (Date), appVersion }
 */
export function buildRecordHtml(r) {
  const body = [
    `<h1>${esc(r.title)}</h1><div class="muted">${esc(r.caseTitle)}</div>${generatedLine(r.generatedAt, r.appVersion ?? '')}`,
    inputsHtml(r.groups, r.values, r.states),
    r.sketch ? `<div class="sketch" data-role="record-sketch">${r.sketch}</div>` : '',
    stepsHtml(r.steps, r.refused),
    `<h2>3. Result</h2><p data-role="record-verdict" class="${r.verdict.pass ? 'pass' : 'fail'}">${esc(r.verdict.text)}</p>${r.bars?.length ? utilisationHtml(r.bars, { role: 'record-utilisation' }) : ''}`,
    r.extra ?? '',
    limitationsHtml(r.limits.map(esc)),
    SIGN_HTML,
  ];
  return reportDocument(`${r.title}: ${r.caseTitle}`, body.filter(Boolean).join('\n'), `${REPORT_STYLE}${UTILISATION_PRINT_STYLE}`);
}
