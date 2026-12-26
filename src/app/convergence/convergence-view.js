/**
 * The convergence section under a tab's FE results (roadmap 1.1): one small plot per number over the three meshes, and
 * the same data as a table. Pure: HTML strings, no DOM.
 *
 * study: { meshes: [{ label, count }], items: [{ id, name, unit, digits, factor, judged }] } (convergence/*-series.js),
 * with judged from judgeConvergence (factor: display units per unit judged). shown: the index of the mesh the tab's numbers come from.
 */
import { summarizeVerdicts } from '../../core/mesh-convergence/index.js';
import { verdictChip } from './verdict-chip.js';

/**
 * The tabs show the second mesh's numbers, as they did before there was a third: the third only judges them, so no
 * result a user has recorded changes with this step. (Which mesh is shown is the owner's choice.)
 */
export const SHOWN_MESHES = 2;
export const shownResults = (results) => results.slice(0, SHOWN_MESHES);
export const FE_LEVELS = Object.freeze([0, 1, 2]);

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const percent = (x, digits = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(digits)} %` : '—');
const value = (item, v) => (Number.isFinite(v) ? (v * (item.factor ?? 1)).toFixed(item.digits ?? 1) : '—');
const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

const W = 240;
const H = 118;
const BOX = Object.freeze({ left: 38, right: 34, top: 8, bottom: 20 }); // the sides at least; wider for long numbers

/** One number's plot: its value on each mesh, finer to the right, with the limit band round the finest value. */
export function convergencePlotSvg(item, meshes, shown = SHOWN_MESHES - 1) {
  const { judged } = item;
  const { values, meshSizes, limit, kind, richardson } = judged;
  if (values.length < 2 || !values.every(Number.isFinite)) return '';
  const fine = values.at(-1);
  const band = judged.verdict !== 'NOT_JUDGED' && judged.verdict !== 'SINGULAR' && kind !== 'CORNER' && Number.isFinite(limit) ? Math.abs(fine) * limit : 0;
  const line = kind === 'CORNER' ? null : richardson;
  let low = Math.min(...values, fine - band);
  let high = Math.max(...values, fine + band);
  // The Richardson line is drawn where it is near; a far one is in the table, and would flatten the plot.
  const span = high - low || Math.abs(fine) || 1;
  const drawLine = Number.isFinite(line) && line > low - span && line < high + span;
  if (drawLine) { low = Math.min(low, line); high = Math.max(high, line); }
  const pad = (high - low || Math.abs(fine) * 0.02 || 1) * 0.1;
  low -= pad;
  high += pad;
  const room = (v) => 14 + 6 * value(item, v).length; // a label, its gap and the line's overhang
  const left = Math.max(BOX.left, ...values.map(room));
  const right = drawLine ? Math.max(BOX.right, room(line)) : BOX.right;
  const logs = meshSizes.map((h) => -Math.log(h));
  const x = (i) => left + ((logs[i] - logs[0]) / (logs.at(-1) - logs[0] || 1)) * (W - left - right);
  const y = (v) => BOX.top + ((high - v) / (high - low)) * (H - BOX.top - BOX.bottom);
  const n = (v) => v.toFixed(1);
  const [x0, x1] = [left - 6, W - right + 6];
  const ends = [Math.min(...values), Math.max(...values)];
  const ticks = y(ends[0]) - y(ends[1]) < 11 ? [ends[1]] : ends;
  const spoken = `${item.name}: ${values.map((v, i) => `mesh ${i + 1} ${value(item, v)}`).join(', ')} ${item.unit ?? ''}. ${judged.word}. ${judged.reason}`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(spoken)}">
    ${band ? `<rect class="cv__band" x="${x0}" y="${n(y(fine + band))}" width="${x1 - x0}" height="${n(y(fine - band) - y(fine + band))}"/>` : ''}
    ${ticks.map((v) => `<line class="cv__grid-line" x1="${x0}" x2="${x1}" y1="${n(y(v))}" y2="${n(y(v))}"/><text x="${x0 - 4}" y="${n(y(v) + 3.5)}" text-anchor="end">${value(item, v)}</text>`).join('')}
    ${drawLine ? `<line class="cv__limit" x1="${x0}" x2="${x1}" y1="${n(y(line))}" y2="${n(y(line))}"/><text x="${x1 + 4}" y="${n(y(line) + 3.5)}">${value(item, line)}</text>` : ''}
    <polyline class="cv__line" points="${values.map((v, i) => `${n(x(i))},${n(y(v))}`).join(' ')}"/>
    ${values.map((v, i) => `<circle class="cv__dot${i === shown ? ' cv__dot--shown' : ''}" cx="${n(x(i))}" cy="${n(y(v))}" r="4"/><circle class="cv__hit" cx="${n(x(i))}" cy="${n(y(v))}" r="13"><title>Mesh ${i + 1} (${esc(meshes[i]?.label)}): ${value(item, v)} ${esc(item.unit ?? '')}${i === shown ? ', the number shown above' : ''}</title></circle>`).join('')}
    ${values.map((_, i) => `<text x="${n(x(i))}" y="${H - 5}" text-anchor="middle">${esc(meshes[i]?.short ?? compact(meshes[i]?.count ?? 0))}</text>`).join('')}
  </svg>`;
}

/** The numbers behind the plots, for the tab and for a printed report. */
export function convergenceTableHtml(study, { shown = SHOWN_MESHES - 1 } = {}) {
  return `<div class="cv__tablewrap"><table class="wrc__table" data-role="convergence-table"><thead><tr><th>Number</th>${study.meshes.map((m, i) => `<th>Mesh ${i + 1}${i === shown ? ' (shown)' : ''}<br><small>${esc(m.label)}</small></th>`).join('')}<th>Last change</th><th>Order</th><th>Richardson value</th><th>Error left (GCI)</th><th>Limit</th><th>Verdict</th><th>Why</th></tr></thead><tbody>
    ${study.items.map((item) => {
    const j = item.judged;
    return `<tr data-convergence="${esc(item.id)}"><td>${esc(item.name)}${item.unit ? ` <small>${esc(item.unit)}</small>` : ''}</td>${study.meshes.map((_, i) => `<td>${value(item, j.values[i])}</td>`).join('')}<td>${percent(j.change)}</td><td>${Number.isFinite(j.observedOrder) ? j.observedOrder.toFixed(1) : '—'}</td><td>${value(item, j.kind === 'CORNER' ? NaN : j.richardson)}</td><td>${j.gci === null ? '—' : percent(j.gci)}</td><td>${j.limit === null || j.kind === 'CORNER' ? '—' : percent(j.limit, 0)}</td><td>${verdictChip(j)}</td><td>${esc(j.reason)}</td></tr>`;
  }).join('')}
    </tbody></table></div>`;
}

const count = (n, words) => (n ? [`${n} ${words}`] : []);
/** "5 of 13 pass, 6 not converged, 2 singular". */
export function summaryWords(items) {
  const s = summarizeVerdicts(items.map((item) => item.judged));
  return [`${s.PASS} of ${s.total} pass`, ...count(s.NOT_CONVERGED, 'not converged'), ...count(s.SINGULAR, 'singular'), ...count(s.NOT_JUDGED, 'not judged')].join(', ');
}

/** The heading's count: the numbers in the tab's own tables, and beside them those behind its stress categories (item.category). */
function summaryHtml(items) {
  const categories = items.filter((item) => item.category);
  return `<span data-role="convergence-summary">${summaryWords(items.filter((item) => !item.category))}</span>${categories.length ? `; behind the stress categories: <span data-role="convergence-categories">${summaryWords(categories)}</span>` : ''}`;
}

export const CONVERGENCE_RULES = 'A pass needs a converging trend, and both the change on the finest mesh and the estimated error left (GCI, factor 1.25) within the core\'s limit for that quantity: 5 % for structural stress, 3 % for a section stress, 2 % for an energy ratio, 1 % for a displacement or temperature. A number that goes up and down between meshes passes only when it swings by no more than 2 % in all (1 % for a displacement or temperature); its error left is then not estimated. Singular: a stress at a sharp corner that keeps growing, so it has no finite value.';

/** The whole section, or a plain sentence while there are fewer than three meshes. */
export function convergenceHtml(study, { shown = SHOWN_MESHES - 1, judging = false, open = true } = {}) {
  if (study.meshes.length < 3) {
    return `<p class="wrc__help" data-role="convergence-waiting">${judging ? 'Convergence: judged when all three meshes are solved.' : 'Convergence is not judged: it needs three meshes. Tick "Then two finer meshes" and run again.'}</p>`;
  }
  const key = (mark) => `<svg width="22" height="12" viewBox="0 0 22 12" aria-hidden="true">${mark}</svg>`;
  return `<details class="wrc__limits cv" data-role="convergence"${open ? ' open' : ''}><summary>Convergence on three meshes: ${summaryHtml(study.items)}</summary>
    <ul class="cv__key">
      <li>${key('<circle class="cv__dot--shown" cx="11" cy="6" r="4"/>')}mesh ${shown + 1}, the number shown above</li>
      <li>${key('<circle class="cv__dot" cx="11" cy="6" r="5"/>')}the other meshes, finer to the right (${esc(study.countWords ?? 'unknowns')})</li>
      <li>${key('<rect class="cv__band" width="22" height="12"/>')}the limit, about the finest value</li>
      <li>${key('<line class="cv__limit" x1="0" x2="22" y1="6" y2="6"/>')}the Richardson value, where the trend points</li>
    </ul>
    <div class="cv__grid">${study.items.map((item) => `<figure class="cv__plot" data-convergence-plot="${esc(item.id)}"><figcaption><span>${esc(item.name)}${item.unit ? `, ${esc(item.unit)}` : ''}</span>${verdictChip(item.judged)}</figcaption>${convergencePlotSvg(item, study.meshes, shown)}</figure>`).join('')}</div>
    <details><summary>The same numbers as a table, with the reason for each verdict</summary>${convergenceTableHtml(study, { shown })}</details>
    <p class="wrc__help">${CONVERGENCE_RULES}</p></details>`;
}

/** The verdict of one item by id, or undefined. */
export const judgedOf = (study, id) => study.items.find((item) => item.id === id)?.judged;
