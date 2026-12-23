/**
 * Roadmap 2.3: what the modeller draws under its two FE runs, and their records, with the app's shared convergence
 * verdicts and stress categories. Loaded with the first result. HTML strings; no DOM. MPa.
 */
import '../convergence/convergence.css';
import '../stress-categories/stress-categories.css';
import { convergenceHtml, convergenceTableHtml, judgedOf } from '../convergence/convergence-view.js';
import { reportConvergenceNote, verdictCell, verdictWords } from '../convergence/verdict-chip.js';
import { planeIntensity } from '../../core/stress-categories/index.js';
import { nozzleCategories, nozzleVerdictId } from '../stress-categories/nozzle-categories.js';
import { categoriesHtml, categoriesReportHtml } from '../stress-categories/category-view.js';
import { FE_METHOD_NOTE } from '../wrc/fe-contour.js';
import { limitsAsCase } from './fe-limits.js';
import { membraneItem, surfaceItem } from './physical-shell-sections.js';
import { localShellCategories, localVerdicts } from './physical-shell-categories.js';
import { LOAD_DIRECTION } from './local-loads.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const f2 = (v) => v.toFixed(2);
const notJudged = (why) => `<p data-role="fe-not-judged">Convergence is not judged${why ? `: ${esc(why)}` : '.'}</p>`;
const judgedOrWhy = (outcome, judging) => (outcome.convergence ? convergenceHtml(outcome.convergence, { open: false }) : judging ? '<p data-role="fe-judging">Judging the mesh: solving a coarser and a finer one…</p>' : notJudged(outcome.convergenceError));

/** The case the stress categories read: the WRC screen's, with the limits of the FE feature. */
const categoriesOf = ({ input, limits, reference, result }) => nozzleCategories({ input: { ...input, ...limitsAsCase(limits) }, reference, result });
const verdictFrom = (result) => (item) => result.convergence?.items.find((i) => i.id === nozzleVerdictId(item))?.judged;

export function legacyFeHtml({ input, limits, reference, result, judging }) {
  const verdict = (id) => verdictCell(result.convergence ? judgedOf(result.convergence, id) : undefined, { judging });
  return `<div class="fe-study__scroll"><table data-role="fe-points"><thead><tr><th>Point</th><th>σφ around</th><th>σx along</th><th>τ shear</th><th>Shell FE stress intensity</th><th>Convergence</th><th>WRC 537</th></tr></thead><tbody>
    ${result.rows.map((r, i) => `<tr><td>${r.location}</td><td>${f2(r.feCircumferential)}</td><td>${f2(r.feLongitudinal)}</td><td>${f2(r.feShear)}</td><td data-fe>${f2(r.fe)}</td>${verdict(`point-${r.location}`)}<td>${f2(reference.rows[i].stressIntensity)}</td></tr>`).join('')}
    </tbody></table></div><p>MPa. External loads only, in the FE and in WRC 537.</p>
    ${categoriesHtml(categoriesOf({ input, limits, reference, result }), { verdictOf: verdictFrom(result), judging })}
    ${judgedOrWhy(result, judging)}`;
}

function sectionRows(sections, cell) {
  return sections.flatMap(({ id, label, section: s }) => [
    [`${label}, outside`, s.outside, planeIntensity(s.outside), surfaceItem(id, 'outside')],
    [`${label}, inside`, s.inside, planeIntensity(s.inside), surfaceItem(id, 'inside')],
    [`${label}, membrane`, s.membrane, s.membraneIntensity, membraneItem(id)],
  ]).map(([words, [around, along, shear], intensity, item]) => `<tr data-fe-row="${item}"><td>${esc(words)}</td><td>${f2(around)}</td><td>${f2(along)}</td><td>${f2(shear)}</td><td data-fe>${f2(intensity)}</td>${cell(item)}</tr>`).join('');
}
const SECTION_HEAD = '<thead><tr><th>Host at the attachment\'s edge</th><th>σ around</th><th>σ along</th><th>τ shear</th><th>Stress intensity</th><th>Convergence</th></tr></thead>';
const LOCAL_READING = 'MPa, external loads only. The edge is at the attachment\'s mid-wall radius; the stress there is carried on in a straight line from the first two rings of elements. Stress intensity: Tresca.';
const mm = (v) => Number(v.toFixed(1)).toLocaleString('en');
const share = (x) => `${x < 0 ? '−' : '+'}${(100 * Math.abs(x)).toFixed(1)} %`;
const endsWords = (ends) => `The whole host is modelled and held fast at its two ends, ${mm(ends.start)} mm and ${mm(ends.end)} mm from the attachment along its centre line.`;

/** What the ends check found, in a sentence or two. */
function endsCheck({ moved }, outcome) {
  if (!moved.length) return `Not checked with the ends further away${outcome.furtherError ? `: ${outcome.furtherError}` : '.'}`;
  const found = `With the ends twice as far away, on straight pipe: ${moved.map((m) => `${m.words} ${f2(m.further)} MPa (${share(m.change)})`).join('; ')}.`;
  return moved.every((m) => m.ok) ? `${found} The ends are far enough.` : `${found} The result depends on where the pipe is held. Draw the host to its real supports, or enter more straight pipe beyond its ends, and run it again.`;
}
/** The categories, their verdicts and the ends check for one outcome, or why there are none. */
function assessed(plan, outcome) {
  const { categories, reason } = localShellCategories(plan, outcome.sections);
  return categories ? { categories, ...localVerdicts(plan, categories, outcome) } : { reason };
}

/** plan: { host, intent, settings }, for the limits; outcome: the worker's. */
export function localShellHtml({ plan, outcome, judging }) {
  const { result, sections, sectionsError, convergence } = outcome;
  const verdict = (id) => verdictCell(convergence ? judgedOf(convergence, id) : undefined, { judging });
  const a = sections && assessed(plan, outcome);
  return `<p data-role="fe-ends">${esc(endsWords(outcome.ends))} ${esc(LOAD_DIRECTION)}</p>
    ${sections ? `<div class="fe-study__scroll"><table data-role="fe-sections">${SECTION_HEAD}<tbody>${sectionRows(sections, verdict)}
    <tr data-fe-row="peak"><td>Highest von Mises stress in the model</td><td colspan="3">${esc(result.maximum.elementId.startsWith('T') ? 'in the attachment' : 'in the host')}</td><td data-fe>${f2(result.maximum.vonMises)}</td>${verdict('peak')}</tr></tbody></table></div><p>${esc(LOCAL_READING)}</p>
    ${a.reason ? `<p class="fe-study__limit" data-role="fe-no-limit">${esc(a.reason)}</p>` : `${categoriesHtml(a.categories, { verdictOf: a.verdictOf, judging })}
    ${judging ? '' : `<p data-role="fe-ends-check" data-ok="${a.moved.length > 0 && a.moved.every((m) => m.ok)}">${esc(endsCheck(a, outcome))}</p>`}`}` : `<p>${esc(sectionsError)}</p>`}
    ${judgedOrWhy(outcome, judging)}`;
}

const STYLE = 'body{font:13px/1.45 Arial,sans-serif;margin:24px;color:#111}h1{font-size:18px}h2,h3{font-size:14px;margin:16px 0 6px}table{border-collapse:collapse;margin:6px 0;width:100%}th,td{border:1px solid #bbb;padding:3px 6px;text-align:left;vertical-align:top;font-size:11.5px}.muted{color:#555}.cv-chip i{margin-right:3px;font-style:normal}@page{size:A4 landscape;margin:12mm}';
const inputTable = (rows) => `<table>${rows.map(([name, v]) => `<tr><th>${esc(name)}</th><td>${esc(v === '' || v === undefined || v === null ? '(blank)' : typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k} = ${x}`).join(', ') : v)}</td></tr>`).join('')}</table>`;
const page = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body><h1>${esc(title)}</h1>${body}</body></html>`;
const convergenceReport = (outcome) => `<h2>Convergence</h2><p>${esc(reportConvergenceNote(outcome.convergence))}${outcome.convergence ? '' : ` ${esc(outcome.convergenceError)}`}</p>${outcome.convergence ? convergenceTableHtml(outcome.convergence) : ''}`;

/** Printed records. inputs: [[name, value]] as shown to the reader; notes: what the result leaves out. */
export function legacyFeRecord({ id, revision, inputs, notes, input, limits, reference, result }) {
  const verdict = (loc) => esc(verdictWords(result.convergence ? judgedOf(result.convergence, `point-${loc}`) : undefined));
  return page(`Shell FE beside WRC 537: ${id}`, `<p>Local modeller, model revision ${revision}. A cross-check, not a code assessment.</p><h2>Inputs</h2>${inputTable(inputs)}
    <h2>Stress at the eight points, MPa</h2><table><tr><th>Point</th><th>σφ around</th><th>σx along</th><th>τ shear</th><th>FE stress intensity</th><th>Convergence</th><th>WRC 537</th></tr>${result.rows.map((r, i) => `<tr><td>${r.location}</td><td>${f2(r.feCircumferential)}</td><td>${f2(r.feLongitudinal)}</td><td>${f2(r.feShear)}</td><td>${f2(r.fe)}</td><td>${verdict(r.location)}</td><td>${f2(reference.rows[i].stressIntensity)}</td></tr>`).join('')}</table>
    ${categoriesReportHtml(categoriesOf({ input, limits, reference, result }), { verdictOf: verdictFrom(result) })}${convergenceReport(result)}<h2>Method and limits</h2><p>${esc(FE_METHOD_NOTE)} ${esc(notes)}</p>`);
}
export function localShellRecord({ id, revision, inputs, notes, plan, outcome }) {
  const verdict = (item) => `<td>${esc(verdictWords(outcome.convergence ? judgedOf(outcome.convergence, item) : undefined))}</td>`;
  const { result, sections } = outcome;
  const a = sections && assessed(plan, outcome);
  return page(`Local shell FE: ${id}`, `<p>Local modeller, model revision ${revision}.</p><p>${esc(endsWords(outcome.ends))} ${esc(LOAD_DIRECTION)}</p><h2>Inputs</h2>${inputTable(inputs)}
    <h2>Stress, MPa</h2><p>Highest von Mises stress in the model: ${f2(result.maximum.vonMises)} (element ${esc(result.maximum.elementId)}).</p>${sections ? `<table>${SECTION_HEAD}<tbody>${sectionRows(sections, verdict)}</tbody></table><p>${esc(LOCAL_READING)}</p>${a.reason ? `<p><b>${esc(a.reason)}</b></p>` : `${categoriesReportHtml(a.categories, { verdictOf: a.verdictOf })}<h2>Distance to the ends</h2><p>${esc(endsCheck(a, outcome))}</p>`}` : `<p>${esc(outcome.sectionsError)}</p>`}
    ${convergenceReport(outcome)}<h2>Balance of the solution</h2>${inputTable([['Largest free residual (N, N·mm)', result.reducedResidual], ['Force balance (N)', result.forceResidual.join(', ')], ['Moment balance (N·mm)', result.momentResidual.join(', ')]])}
    <h2>Method and limits</h2><p>CST/DKT thin-shell triangles on the host's and the attachment's mid-wall, joined by rigid offsets, the host over its whole circumference and length. The typed loads are reversed onto the attachment's free end. ${esc([...result.limitations.filter((l) => !/sensitivity/u.test(l)), notes].join('. '))}</p>`);
}
