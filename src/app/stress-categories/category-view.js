/**
 * The stress category section under a tab's FE results (roadmap 1.2): the Table 5.6 row, the sections with their forces,
 * and each category against its limit with a utilisation bar. Pure: HTML strings, no DOM.
 * c: stressCategories' result with `axes` (what its two normal components are called), `notes`, and `basis` (what the
 * loads are, in words, where the load type's own words do not say it).
 */
import { TABLE_5_6_SOURCE, rowWords } from '../../core/stress-categories/index.js';
import { verdictCell, verdictWords } from '../convergence/verdict-chip.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const SI = Object.freeze({ id: 'SI', stress: 'MPa', mpaPer: 1, mmPer: 1 });
const sub = (s) => esc(s).replace(/\bPm\b/gu, 'P<sub>m</sub>').replace(/\bPL\b/gu, 'P<sub>L</sub>').replace(/\bPb\b/gu, 'P<sub>b</sub>').replace(/S_PS/gu, 'S<sub>PS</sub>');
const LOAD_TYPE_WORDS = Object.freeze({ '': 'no load type set', SUSTAINED: 'sustained', OCCASIONAL: 'occasional', OPERATING: 'operating' });
const APART = 'Read from the section at the junction. These are not IIW hot-spot stresses: do not hold them to a fatigue class, or a hot spot to these limits.';

/** The bar: the share of the limit used, full at 1 and over; the number is beside it. */
const bar = (ratio, state) => `<span class="sc__bar" role="img" aria-label="${(100 * ratio).toFixed(0)} % of the limit"><i data-pass="${state}" style="width:${(100 * Math.min(1, ratio)).toFixed(1)}%"></i></span>`;

function parts(c, u) {
  const digits = u.id === 'US' ? 0 : 2;
  const stress = (v) => (Number.isFinite(v) ? (v / u.mpaPer).toFixed(digits) : '—');
  // N in N/mm = MPa·mm and M in N·mm/mm = MPa·mm²: the same stress and length units again.
  const force = (v) => (v / u.mpaPer / u.mmPer).toFixed(u.id === 'US' ? 0 : 1);
  const moment = (v) => (v / u.mpaPer / u.mmPer ** 2).toFixed(1);
  const forces = c.sections.every((s) => s.section.N);
  const label = (id) => c.sections.find((s) => s.id === id)?.label.replace(/ \(.*\)$/u, '') ?? ''; // "A (along the shell)" is spelt out in the sections' table
  const where = (item) => (item.sectionId ? `${label(item.sectionId)}${item.surface ? `, ${item.surface}` : ''}` : 'by formula');
  const thermal = c.junction.row.membrane === 'Q';
  const basis = c.basis ? esc(c.basis) : thermal ? 'temperature only' : LOAD_TYPE_WORDS[c.loadType];
  const wall = (t) => `${(t / u.mmPer).toFixed(u.id === 'US' ? 4 : 2)} ${u.id === 'US' ? 'in' : 'mm'}`;
  const walls = c.sections.some((s) => Math.abs(s.section.t - c.sections[0].section.t) > 1e-9); // two walls: the pad's and the pipe's
  const intro = `<strong>${esc(c.junction.name)}</strong>, ${basis}. Table 5.6 row: ${sub(rowWords(c.junction.row))}${c.junction.analogy ? `; <strong>${esc(c.junction.analogy)}</strong>` : ''}. ${sub(c.rule)}`;
  const sections = `<thead><tr><th>Section</th>${walls ? '<th>t</th>' : ''}${forces ? `<th>N ${c.axes[0]}, ${c.axes[1]}, shear (${u.id === 'US' ? 'lbf/in' : 'N/mm'})</th><th>M ${c.axes[0]}, ${c.axes[1]}, twist (${u.id === 'US' ? 'in·lbf/in' : 'N·mm/mm'})</th>` : ''}<th>Membrane ${c.axes[0]}, ${c.axes[1]}</th><th>Bending ${c.axes[0]}, ${c.axes[1]}</th><th>Membrane intensity</th><th>Membrane + bending intensity</th></tr></thead><tbody>
    ${c.sections.map((s) => `<tr data-section="${esc(s.id)}"><td>${esc(s.label)}</td>${walls ? `<td>${wall(s.section.t)}</td>` : ''}${forces ? `<td>${s.section.N.map(force).join(', ')}</td><td>${s.section.M.map(moment).join(', ')}</td>` : ''}<td>${s.section.membrane.slice(0, 2).map(stress).join(', ')}</td><td>${s.section.bending.slice(0, 2).map(stress).join(', ')}</td><td>${stress(s.section.membraneIntensity)}</td><td>${stress(s.section.surfaceIntensity)}</td></tr>`).join('')}
    </tbody>`;
  const method = `${forces ? 'Membrane = N/t, bending = 6M/t²' : 'Membrane and bending linearised across the wall'}${walls ? '' : `; t = ${wall(c.sections[0].section.t)}`}. Stress intensity: Tresca. ${c.spsText === '3 S' ? 'S<sub>PS</sub> is taken as 3·S; the code takes the larger of 3·S and 2·Sy, with conditions.' : 'S<sub>PS</sub> as entered.'} ${c.notes.map(esc).join(' ')} ${APART}`;
  return { stress, where, intro, sections, method, wide: forces };
}

/** Within or over the limit; unconfirmed while the FE number behind it has not passed its convergence check. */
const settled = (item, verdictOf) => !item.sectionId || verdictOf(item)?.verdict === 'PASS';
const resultWords = (item, verdictOf) => `${item.pass ? 'Within' : 'Over'}${settled(item, verdictOf) ? '' : ', unconfirmed'}`;
function unsettled(c, verdictOf) {
  const names = c.items.filter((i) => !settled(i, verdictOf)).map((i) => i.words);
  if (!names.length) return '';
  return names.length === 1 ? `The FE number behind ${names[0]} has not passed its convergence check, so do not rely on its result.`
    : `The FE numbers behind ${names.join(' and ')} have not passed their convergence check, so do not rely on their results.`;
}

/** The section on a tab. verdictOf(item): its convergence verdict, or undefined; judging: the finer meshes are being solved. */
export function categoriesHtml(c, { units = SI, verdictOf = () => undefined, judging = false } = {}) {
  const p = parts(c, units);
  const caution = unsettled(c, verdictOf);
  const ready = c.status === 'CALCULATED';
  return `<section class="sc" data-role="stress-categories" data-status="${c.status}">
    <h3 class="wrc__h3">Stress categories at the junction, from the FE</h3>
    <p class="wrc__help" data-role="category-row">${p.intro}</p>
    ${ready ? '' : `<p class="sc__required" data-role="category-required"><strong>Input required:</strong> ${c.missing.map(esc).join(', ')}. The stresses are shown; they are held to no limit.</p>`}
    <div class="sc__wrap"><table class="wrc__table" data-role="category-table"><thead><tr><th>Category</th><th>Stress</th><th>Limit</th><th>Used</th><th></th><th>Convergence</th><th>At</th></tr></thead><tbody>
    ${c.items.map((i) => `<tr data-category="${i.id}"><td>${sub(i.words)}</td><td>${p.stress(i.value)}</td><td>${ready ? `${p.stress(i.limit)} <small>${sub(i.limitText)}</small>` : '—'}</td><td class="sc__used">${ready ? `${bar(i.ratio, settled(i, verdictOf) ? i.pass : 'open')} ${i.ratio.toFixed(2)}` : '—'}</td><td>${ready ? `<strong class="${!i.pass ? 'wrc__bad' : settled(i, verdictOf) ? 'wrc__ok' : 'sc__open'}">${resultWords(i, verdictOf)}</strong>` : ''}</td>${i.sectionId ? verdictCell(verdictOf(i), { judging }) : '<td>—</td>'}<td>${esc(p.where(i))}</td></tr>`).join('')}
    </tbody></table></div>
    ${judging || !caution ? '' : `<p class="sc__required" data-role="category-unsettled">${sub(caution)}</p>`}
    <details class="wrc__limits"${p.wide ? '' : ' open'}><summary>The sections behind them, ${esc(units.stress)}</summary><div class="sc__wrap"><table class="wrc__table" data-role="category-sections">${p.sections}</table></div><p class="wrc__help">${p.method}</p></details>
    <p class="wrc__help" data-role="category-source">${esc(TABLE_5_6_SOURCE)}. A cross-check: no result above changes. ${esc(units.stress)}.</p>
  </section>`;
}

/** The same for a printed report, with the verdicts in words. */
export function categoriesReportHtml(c, { units = SI, verdictOf = () => undefined } = {}) {
  const p = parts(c, units);
  const caution = unsettled(c, verdictOf);
  const ready = c.status === 'CALCULATED';
  return `<div data-role="stress-categories"><h3>Stress categories at the junction, from the FE</h3>
<p>${p.intro}</p>
${ready ? '' : `<p><b>Input required:</b> ${c.missing.map(esc).join(', ')}. The stresses are held to no limit.</p>`}
<table><tr><th>Category</th><th class="n">Stress</th><th class="n">Limit</th><th class="n">Used</th><th>Result</th><th>Convergence</th><th>At</th></tr>
${c.items.map((i) => `<tr><td>${sub(i.words)}</td><td class="n">${p.stress(i.value)}</td><td class="n">${ready ? `${p.stress(i.limit)} (${sub(i.limitText)})` : '—'}</td><td class="n">${ready ? i.ratio.toFixed(2) : '—'}</td><td>${ready ? resultWords(i, verdictOf) : '—'}</td><td>${i.sectionId ? esc(verdictWords(verdictOf(i))) : '—'}</td><td>${esc(p.where(i))}</td></tr>`).join('')}</table>
${caution ? `<p><b>${sub(caution)}</b></p>` : ''}
<table>${p.sections}</table>
<p class="muted">${p.method} ${esc(TABLE_5_6_SOURCE)}. ${esc(units.stress)}.</p></div>`;
}
