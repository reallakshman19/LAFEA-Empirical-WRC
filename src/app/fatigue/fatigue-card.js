/**
 * The fatigue screen's section on an FE tab (roadmap 3.2): its own three inputs (load cycles, fatigue class, γM), and a
 * table of the hot spots the tab's shell FE has solved, each with the cycles it would take, its damage at the typed
 * cycles and its convergence verdict. Beside the FE, never part of a hand verdict (FE and empirical apart).
 *
 * mountFatigue(host, { name, intro, rowsOf, unit }) keeps the inputs (kept in this browser, apart from the case) and
 * re-draws when the tab calls refresh(). rowsOf(settings) gives { groups: [{ title, rows }] } from the tab's latest FE
 * run, rows judged by fatigue-ranges.js, null before a run, or { problem } when it has none, in words. A tab with unit loads (the branch) also gives
 * `perUnit: [{ name, unit, range, thickness }]`: the hot-spot range per unit of each load, from which the screen gives
 * the load range that the typed cycles allow. A range that has not passed its convergence verdict gets no cycles, no
 * allowed range and no verdict on either table (iiw-fatigue.js).
 */
import { verdictCell } from '../convergence/verdict-chip.js';
import {
  FATIGUE_LIMITS, FATIGUE_STATUS_WORDS, IIW_CURVE_BASIS, IIW_DEFAULT_CLASS, IIW_DEFAULT_GAMMA_M, IIW_HOT_SPOT_CLASSES, IIW_SOURCE,
  allowableRange, designFat, fatigueSettingsProblems, screenFatigue,
} from './iiw-fatigue.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const f3 = (v) => (Number.isFinite(v) ? v.toFixed(3) : '—');
/** Cycles in words: 1.23e6 as "1,230,000"; above a billion as "over 10⁹". */
export const cyclesWords = (n) => (n === null ? '—' : n === Infinity ? 'no limit (no range)' : n > 1e9 ? 'over 10⁹' : Math.round(n).toLocaleString('en'));

export const DEFAULT_FATIGUE_SETTINGS = Object.freeze({ cycles: '', classId: IIW_DEFAULT_CLASS, gammaM: IIW_DEFAULT_GAMMA_M });
const STATUS_CLASS = Object.freeze({ OK: 'shoe__verdict--ok', NO_VERDICT: '', FAILS: 'shoe__verdict--bad', NO_CYCLES: '' });
const ROW_WORDS = Object.freeze({ OK: 'Fits', NO_VERDICT: 'No verdict', FAILS: 'Does not fit', NO_CYCLES: '—' });

function inputsHtml(name, s) {
  return `<div data-role="${name}-fatigue-inputs">
    <label class="wrc__row"><span>Load cycles over the life (blank: show the cycles each hot spot takes)</span><input type="number" min="1" step="any" data-fatigue="cycles" value="${esc(s.cycles)}"><em>cycles</em></label>
    <label class="wrc__row"><span>Fatigue class</span><select data-fatigue="classId">${IIW_HOT_SPOT_CLASSES.map((c) => `<option value="${c.id}"${c.id === s.classId ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label class="wrc__row"><span>Partial safety factor γM</span><input type="number" min="1" step="0.05" data-fatigue="gammaM" value="${esc(s.gammaM)}"><em>–</em></label>
  </div>`;
}

/** One table of screened rows. */
export function fatigueTableHtml(name, screen) {
  return `<table class="wrc__table" data-role="${name}-fatigue-table"><thead><tr><th>Where</th><th>Hot-spot range, MPa</th><th>Wall, mm</th><th>FAT·f(t)/γM, MPa</th><th>Cycles it takes</th><th>Damage at the typed cycles</th><th>Screen</th><th>Convergence of the range</th></tr></thead><tbody>
    ${screen.rows.map((r) => `<tr data-fatigue-row="${esc(r.id)}" data-status="${r.status}"><td>${esc(r.label)}${r.location ? ` <small>(${esc(r.location)})</small>` : ''}</td><td>${f1(r.range)}</td><td>${f1(r.thickness)}</td><td>${f1(r.fatD)}</td><td>${cyclesWords(r.allowable)}</td><td>${r.damage === null ? '—' : f3(r.damage)}</td><td>${ROW_WORDS[r.status]}</td>${verdictCell(r.judged)}</tr>`).join('')}
  </tbody></table>`;
}

/** The section's body for settings and the tab's rows (null before an FE run). Pure: HTML. */
export function fatigueBodyHtml(name, settings, data) {
  if (!data) return '<p class="wrc__help">Run the shell FE above: the screen uses its hot spots.</p>';
  if (data.problem) return `<p class="wrc__help" data-role="${name}-fatigue-none"><strong>${esc(data.problem)}</strong></p>`;
  const parts = [];
  for (const group of data.groups) {
    const screen = screenFatigue(group.rows, settings);
    if (!screen.ok) return `<p class="wrc__help" data-role="${name}-fatigue-problems">${screen.problems.map(esc).join(' ')}</p>`;
    if (!screen.rows.length) continue;
    const g = screen.governing;
    parts.push(`${group.title ? `<h4 class="wrc__h3">${esc(group.title)}</h4>` : ''}
      <div class="shoe__verdict ${STATUS_CLASS[screen.status]}" data-role="${name}-fatigue-verdict" data-status="${screen.status}"><strong>${esc(FATIGUE_STATUS_WORDS[screen.status])}</strong>${g ? ` Governing${screen.rows.some((r) => r.status === 'NO_VERDICT') ? ' of the converged ones' : ''}: ${esc(g.label)}, ${f1(g.range)} MPa, ${cyclesWords(g.allowable)} cycles${screen.cycles === null ? '' : `, damage ${f3(g.damage)}`}.` : ''}</div>
      ${fatigueTableHtml(name, screen)}`);
  }
  if (data.perUnit?.length) {
    const s = settings;
    const problems = fatigueSettingsProblems(s);
    if (problems.length) return `<p class="wrc__help" data-role="${name}-fatigue-problems">${problems.map(esc).join(' ')}</p>`;
    const cls = IIW_HOT_SPOT_CLASSES.find((c) => c.id === s.classId);
    const n = Number(s.cycles) > 0 ? Number(s.cycles) : null;
    parts.push(`<table class="wrc__table" data-role="${name}-fatigue-per-unit"><thead><tr><th>Load</th><th>Hot-spot range per unit, MPa</th><th>Wall, mm</th><th>Range of this load alone that the typed cycles allow</th><th>Convergence of the range</th></tr></thead><tbody>
      ${data.perUnit.map((u) => {
        const allowed = n && cls && u.verdict === 'PASS' ? allowableRange(n, designFat({ fat: cls.fat, thickness: u.thickness, gammaM: Number(s.gammaM) })) / u.range : null;
        return `<tr data-fatigue-unit="${esc(u.id)}"><td>${esc(u.name)}${u.location ? ` <small>(${esc(u.location)})</small>` : ''}</td><td>${f3(u.range)} per ${esc(u.unit)}</td><td>${f1(u.thickness)}</td><td>${u.verdict !== 'PASS' ? 'No verdict' : allowed === null || !Number.isFinite(allowed) ? '—' : `${f3(allowed)} ${esc(u.unit)}`}</td>${verdictCell(u.judged)}</tr>`;
      }).join('')}
    </tbody></table>`);
  }
  if (!parts.length) return '<p class="wrc__help">No load is typed, so there is no stress range to screen.</p>';
  return parts.join('');
}

/** The whole section. */
export function fatigueSectionHtml(name, { intro }) {
  return `<h3 class="wrc__h3">Fatigue screen (IIW hot spot)</h3>
    <p class="wrc__help">${esc(intro)} Method: ${esc(IIW_SOURCE)}; S-N curve 2·10⁶ cycles at FAT, slope 3 to 10⁷ cycles, then slope 22; f(t) = (25/t)^0.3 above 25 mm. ${esc(IIW_CURVE_BASIS)} A hot spot that has not converged gets no verdict. A screen beside the FE: no hand number or verdict above changes.</p>
    <div data-slot="fatigue-inputs"></div>
    <div data-slot="fatigue-body"></div>
    <details class="wrc__limits"><summary>Limits of the fatigue screen</summary><ol>${FATIGUE_LIMITS.map((l) => `<li>${esc(l)}</li>`).join('')}</ol></details>`;
}

/** Keeps the section's inputs and draws it. Returns { refresh, settings, destroy }. */
export function mountFatigue(host, { name, intro, rowsOf, storage = globalThis.localStorage }) {
  const key = `lafea.fatigue.${name}`;
  let settings = { ...DEFAULT_FATIGUE_SETTINGS };
  try { settings = { ...settings, ...JSON.parse(storage?.getItem(key) ?? '{}') }; } catch { /* a bad saved value: defaults */ }
  host.innerHTML = fatigueSectionHtml(name, { intro });
  const $ = (sel) => host.querySelector(sel);
  $('[data-slot="fatigue-inputs"]').innerHTML = inputsHtml(name, settings);
  const draw = () => { $('[data-slot="fatigue-body"]').innerHTML = fatigueBodyHtml(name, settings, rowsOf(settings)); };
  const onInput = (event) => {
    const el = event.target.closest('[data-fatigue]');
    if (!el) return;
    settings = { ...settings, [el.dataset.fatigue]: el.value };
    try { storage?.setItem(key, JSON.stringify(settings)); } catch { /* storage full or blocked: keep it for this page */ }
    draw();
  };
  host.addEventListener('input', onInput);
  host.addEventListener('change', onInput);
  draw();
  return { refresh: draw, settings: () => ({ ...settings }), destroy() { host.removeEventListener('input', onInput); host.removeEventListener('change', onInput); host.replaceChildren(); } };
}
