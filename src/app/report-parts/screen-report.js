/**
 * What the reports of the four newer screens share (pipe trunnion, bare pipe, branch connection, vessel skirt):
 * escaping and the number formats their screens use, the inputs table with where each value came from, the FE
 * section (which says so when the FE was not run on the present inputs), and the page, in the WRC report's look.
 *
 * Every report runs in this order: title, verdict, inputs, hand checks, FE, limits, what is judgement, sign-off.
 * The hand-check part sits in one element (data-role="report-hand") and never depends on the FE, so a report with
 * an FE run and one without have that part byte for byte the same (checked by wrc-screen-reports-check.mjs).
 * Pure: no DOM.
 */
import { REPORT_STYLE, SIGN_HTML, generatedLine, reportDocument } from '../wrc/wrc-report.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fixed = (d) => (v) => (Number.isFinite(v) ? v.toFixed(d) : '—');
export const f1 = fixed(1);
export const f2 = fixed(2);
export const f3 = fixed(3);
export const f4 = fixed(4);
export const pct = (v) => (Number.isFinite(v) ? `${(v * 100).toFixed(1)} %` : '—');
const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

/** What the FE section says when the FE was not run on these inputs. */
export const FE_NOT_RUN = 'The FE was not run on these inputs, so this report has no FE results. Run it on the screen, then print or download the report again.';

/**
 * The inputs, as on the screen: one row per field with its value, unit and source. `groups` is a list of
 * { name, fields, choices }: `fields` are the screen's [path, label, unit, help] rows, `choices` extra
 * [label, value] rows for what is ticked or picked (these are chosen on the screen, so their source is "Chosen").
 */
export function inputsTableHtml(c, groups, sources, sourceWords) {
  const value = (v) => (v === '' || v == null ? '—' : String(v));
  const rows = groups.map((g) => [
    `<tr><th colspan="4">${esc(g.name)}</th></tr>`,
    ...(g.choices ?? []).map(([label, v]) => `<tr><td>${esc(label)}</td><td>${esc(v)}</td><td></td><td>Chosen</td></tr>`),
    ...(g.fields ?? []).map(([path, label, unit]) => `<tr data-path="${esc(path)}"><td>${esc(label)}</td><td class="n">${esc(value(get(c, path)))}</td><td>${esc(unit)}</td><td>${esc(sourceWords[sources[path]] ?? '—')}</td></tr>`),
  ].join('\n')).join('\n');
  return `<table data-role="report-inputs"><tr><th>Input</th><th class="n">Value</th><th>Unit</th><th>Source</th></tr>
${rows}
</table>`;
}

const listHtml = (tag, items, role) => `<${tag}${role ? ` data-role="${role}"` : ''}>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</${tag}>`;

/**
 * The whole report page.
 *  - screen, title: plain text; the heading is "screen: title".
 *  - verdict: { word, pass, html }. word is PASS, FAIL or another short word; pass true, false or null (no class);
 *    html is the screen's own verdict.
 *  - inputs: HTML (inputsTableHtml).
 *  - hand: HTML of the hand checks, with their own headings. It must not depend on the FE.
 *  - fe: { heading, html }, html null when the FE was not run on these inputs.
 *  - limits: [{ heading, items }], plain text items.
 *  - judgement: plain text items.
 */
export function screenReportHtml({ screen, title, generatedAt = new Date(), appVersion = '', verdict, inputs, hand, fe, limits, judgement }) {
  const heading = `${screen}: ${title || 'calculation'}`;
  const cls = verdict.pass === true ? 'pass' : verdict.pass === false ? 'fail' : '';
  const content = `<h1>${esc(heading)}</h1>
${generatedLine(generatedAt, appVersion)}
<div class="tier" data-role="report-verdict"><span${cls ? ` class="${cls}"` : ''}>${esc(verdict.word)}</span> ${verdict.html}</div>
<h2>Inputs</h2>
${inputs}
<div data-role="report-hand">
${hand}
</div>
<h2>${esc(fe.heading)}</h2>
<div data-role="report-fe">${fe.html ?? `<p data-role="report-fe-not-run">${esc(FE_NOT_RUN)}</p>`}</div>
<h2>Limits</h2>
${limits.map((l) => `<h3>${esc(l.heading)}</h3>${listHtml('ol', l.items)}`).join('\n')}
<h2>What is judgement</h2>
${listHtml('ul', judgement, 'report-judgement')}
${SIGN_HTML}`;
  return reportDocument(heading, content, REPORT_STYLE);
}
