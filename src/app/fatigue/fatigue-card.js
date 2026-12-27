/**
 * The fatigue screen's section on an FE tab (roadmap 3.2): its own inputs (load cycles, how they cycle, fatigue class, γM,
 * and the two load states where the tab has them), and a table of the hot spots the tab's shell FE has solved, each with its
 * class, the cycles it would take, its damage at the typed cycles and its convergence verdict. Beside the FE, never part of
 * a hand verdict (FE and empirical apart).
 *
 * mountFatigue(host, { name, intro, rowsOf, statesHtml, limits }) keeps the inputs (kept in this browser, apart from the case) and
 * re-draws when the tab calls refresh(). rowsOf(settings) gives { groups: [{ title, rows }] } from the tab's latest FE
 * run, rows judged by fatigue-ranges.js, null before a run, or { problem } when it has none, in words. A tab with unit loads (the branch) also gives
 * `perUnit: [{ name, unit, range, thickness }]`: the hot-spot range per unit of each load, from which the screen gives
 * the load range that the typed cycles allow. statesHtml(settings): the tab's inputs for the range between two load states
 * (loadStateHtml below, or its own), shown while settings.mode is 'STATES'; a tab without it has no such choice. limits: the
 * tab's own limits, added to the screen's. notRead(): what the tab's screen misses (not-read.js), shown above the results at every draw. A range that has not passed its convergence verdict gets no cycles, no
 * allowed range and no verdict on either table (iiw-fatigue.js). A group or a unit load can carry `held`, the reason it gets no cycles, allowed
 * range or "Fits" though the rest of the tab does (branch-fatigue.js); a hot spot in it that already fails still says so.
 */
import { verdictCell } from '../convergence/verdict-chip.js';
import {
  FATIGUE_LIMITS, FATIGUE_STATUS_WORDS, IIW_AMPLITUDES, IIW_CURVE_BASIS, IIW_DEFAULT_AMPLITUDE, IIW_DEFAULT_CLASS, IIW_DEFAULT_GAMMA_M,
  IIW_HOT_SPOT_CLASSES, IIW_SOURCE, screenFatigue,
} from './iiw-fatigue.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const f3 = (v) => (Number.isFinite(v) ? v.toFixed(3) : '—');
/** Cycles in words: 1.23e6 as "1,230,000"; above a billion as "over 10⁹". */
export const cyclesWords = (n) => (n === null ? '—' : n === Infinity ? 'no limit (no range)' : n > 1e9 ? 'over 10⁹' : Math.round(n).toLocaleString('en'));

export const DEFAULT_FATIGUE_SETTINGS = Object.freeze({ cycles: '', amplitude: IIW_DEFAULT_AMPLITUDE, classId: IIW_DEFAULT_CLASS, gammaM: IIW_DEFAULT_GAMMA_M, mode: 'ZERO' });
const STATUS_CLASS = Object.freeze({ OK: 'shoe__verdict--ok', NO_VERDICT: '', NOT_ALL_READ: '', FAILS: 'shoe__verdict--bad', NO_CYCLES: '' });
const ROW_WORDS = Object.freeze({ OK: 'Fits', NO_VERDICT: 'No verdict', NOT_ALL_READ: 'No verdict', FAILS: 'Does not fit', NO_CYCLES: '—' });

const options = (list, chosen) => list.map((c) => `<option value="${esc(c.id)}"${c.id === chosen ? ' selected' : ''}>${esc(c.name)}</option>`).join('');

function inputsHtml(name, s, { states }) {
  return `<div data-role="${name}-fatigue-inputs">
    <label class="wrc__row"><span>Load cycles over the life (blank: show the cycles each hot spot takes)</span><input type="number" min="1" step="any" data-fatigue="cycles" value="${esc(s.cycles)}"><em>cycles</em></label>
    <label class="wrc__row"><span>Fatigue class</span><select data-fatigue="classId">${options(IIW_HOT_SPOT_CLASSES, s.classId)}</select></label>
    <label class="wrc__row"><span>How it cycles</span><select data-fatigue="amplitude">${options(IIW_AMPLITUDES, s.amplitude)}</select></label>
    <label class="wrc__row"><span>Partial safety factor γM</span><input type="number" min="1" step="0.05" data-fatigue="gammaM" value="${esc(s.gammaM)}"><em>–</em></label>
    <p class="wrc__help" data-role="${name}-fatigue-gamma">Take γM from the design code you work to. The IIW gives its own values by consequence of failure in its section on partial safety factors (5.3 in the 2008 edition), which was not read for this app. 1 is a screening value: no margin beyond the class itself.</p>
    ${states ? `<label class="wrc__row"><span>Stress range</span><select data-fatigue="mode">${options([{ id: 'ZERO', name: states }, { id: 'STATES', name: 'Between two load states, signs kept' }], s.mode)}</select></label>` : ''}
  </div>`;
}

/** One load state's typed loads: fields [[key, label, unit]], kept as settings[`${state}.${key}`]. */
export const loadStateHtml = (state, title, fields, s) => `<fieldset class="wrc__group" data-fatigue-state="${esc(state)}"><legend>${esc(title)}</legend>
  ${fields.map(([key, label, unit]) => `<label class="wrc__row"><span>${esc(label)}</span><input type="number" step="any" data-fatigue="${esc(state)}.${esc(key)}" value="${esc(s[`${state}.${key}`] ?? '')}"><em>${esc(unit)}</em></label>`).join('')}</fieldset>`;

/** A typed load state: { loads: { key: number } }, or { missing: [labels] }: a blank is asked for, never filled in. */
export function readLoadState(state, fields, s) {
  const value = (key) => s[`${state}.${key}`];
  const missing = fields.filter(([key]) => value(key) === undefined || value(key) === '' || !Number.isFinite(Number(value(key)))).map(([, label]) => label);
  return missing.length ? { missing } : { loads: Object.fromEntries(fields.map(([key]) => [key, Number(value(key))])) };
}

/** A hot spot's own class, or the screen's. */
const classCell = (id, s) => `<td><select data-fatigue="class:${esc(id)}" aria-label="Fatigue class of this hot spot"><option value="">As above</option>${IIW_HOT_SPOT_CLASSES.map((c) => `<option value="${c.id}"${s[`class:${id}`] === c.id ? ' selected' : ''}>FAT ${c.fat}</option>`).join('')}</select></td>`;
/** Where the range was read, and how far it acts from straight across the toe. */
const whereWords = (r) => [r.location, r.angle > 0.5 ? `principal stress ${r.angle.toFixed(0)}° from straight across` : ''].filter(Boolean).join('; ');

/** One table of screened rows. */
export function fatigueTableHtml(name, screen, settings = {}) {
  return `<table class="wrc__table" data-role="${name}-fatigue-table"><thead><tr><th>Where</th><th>Class</th><th>Hot-spot range, MPa</th><th>Wall, mm</th><th>f(t)</th><th>FAT·f(t)/γM, MPa</th><th>Cycles it takes</th><th>Damage at the typed cycles (up to ${screen.amplitude.damageLimit})</th><th>Screen</th><th>Convergence of the range</th></tr></thead><tbody>
    ${screen.rows.map((r) => `<tr data-fatigue-row="${esc(r.id)}" data-status="${r.status}"><td>${esc(r.label)}${whereWords(r) ? ` <small>(${esc(whereWords(r))})</small>` : ''}</td>${classCell(r.id, settings)}<td>${f1(r.range)}</td><td>${f1(r.thickness)}</td><td>${f3(r.thicknessFactor)}</td><td>${f1(r.fatD)}</td><td>${cyclesWords(r.allowable)}</td><td>${r.damage === null ? '—' : f3(r.damage)}</td><td>${ROW_WORDS[r.status]}</td>${verdictCell(r.judged)}</tr>`).join('')}
  </tbody></table>`;
}

/** What the screen reads and does not, above its results: { title, text, read (nothing to warn of) }, or null for nothing (not-read.js). */
export const notReadHtml = (name, notRead) => (notRead ? `<div class="shoe__verdict${notRead.read ? '' : ' shoe__verdict--bad'}" role="note" data-role="${name}-fatigue-not-read"><strong>${esc(notRead.title)}</strong> ${esc(notRead.text)}</div>` : '');

/** The section's body for settings and the tab's rows (null before an FE run). withhold: no cycles, allowed load or "Fits" (not-read.js). Pure: HTML. */
export function fatigueBodyHtml(name, settings, data, { withhold = false } = {}) {
  if (!data) return '<p class="wrc__help">Run the shell FE above: the screen uses its hot spots.</p>';
  if (data.problem) return `<p class="wrc__help" data-role="${name}-fatigue-none"><strong>${esc(data.problem)}</strong></p>`;
  const parts = [];
  for (const group of data.groups) {
    const screen = screenFatigue(group.rows, settings, { withhold: withhold || Boolean(group.held) });
    if (!screen.ok) return `<p class="wrc__help" data-role="${name}-fatigue-problems">${screen.problems.map(esc).join(' ')}</p>`;
    if (!screen.rows.length) continue;
    const g = screen.governing;
    parts.push(`${group.title ? `<h4 class="wrc__h3">${esc(group.title)}</h4>` : ''}
      <div class="shoe__verdict ${STATUS_CLASS[screen.status]}" data-role="${name}-fatigue-verdict" data-status="${screen.status}"><strong>${esc(group.held && screen.status === 'NOT_ALL_READ' ? `No fatigue verdict: ${group.held}` : FATIGUE_STATUS_WORDS[screen.status])}</strong>${g ? ` Governing${screen.rows.some((r) => r.status === 'NO_VERDICT') ? ' of the converged ones' : ''}: ${esc(g.label)}, ${f1(g.range)} MPa, ${cyclesWords(g.allowable)} cycles${screen.cycles === null ? '' : `, damage ${f3(g.damage)}`}.` : ''}${group.held && screen.status === 'FAILS' ? ` For the others: ${esc(group.held)}` : ''}</div>
      ${fatigueTableHtml(name, screen, settings)}`);
  }
  if (data.perUnit?.length) {
    // Each moment's own hot spot, screened as a row of its place (so with that place's class).
    const screen = screenFatigue(data.perUnit.map((u) => ({ ...u, unitId: u.id, id: u.spot ?? u.id })), settings);
    if (!screen.ok) return `<p class="wrc__help" data-role="${name}-fatigue-problems">${screen.problems.map(esc).join(' ')}</p>`;
    parts.push(`<table class="wrc__table" data-role="${name}-fatigue-per-unit"><thead><tr><th>Load</th><th>Class of that hot spot</th><th>Hot-spot range per unit, MPa</th><th>Wall, mm</th><th>f(t)</th><th>Range of this load alone that the typed cycles allow</th><th>Convergence of the range</th></tr></thead><tbody>
      ${screen.rows.map((u) => {
        const allowed = u.allowedRange === null ? null : u.allowedRange / u.range;
        return `<tr data-fatigue-unit="${esc(u.unitId)}"><td>${esc(u.name)}${whereWords(u) ? ` <small>(${esc(whereWords(u))})</small>` : ''}</td>${classCell(u.id, settings)}<td>${f3(u.range)} per ${esc(u.unit)}</td><td>${f1(u.thickness)}</td><td>${f3(u.thicknessFactor)}</td><td>${withhold || u.held || u.status === 'NO_VERDICT' ? `No verdict${u.held ? `: ${esc(u.held)}` : ''}` : allowed === null || !Number.isFinite(allowed) ? '—' : `${f3(allowed)} ${esc(u.unit)}`}</td>${verdictCell(u.judged)}</tr>`;
      }).join('')}
    </tbody></table>`);
  }
  if (!parts.length) return '<p class="wrc__help">No load is typed, so there is no stress range to screen.</p>';
  return parts.join('');
}

/** The whole section. */
export function fatigueSectionHtml(name, { intro, limits = [] }) {
  return `<h3 class="wrc__h3">Fatigue screen (IIW hot spot)</h3>
    <p class="wrc__help">${esc(intro)} Method: ${esc(IIW_SOURCE)}; S-N curve 2·10⁶ cycles at FAT, slope 3 to 10⁷ cycles, then slope 22 (5 for cycles of mixed size); f(t) = (25/t)^0.3 above 25 mm. ${esc(IIW_CURVE_BASIS)} A hot spot that has not converged gets no verdict. A screen beside the FE: no hand number or verdict above changes.</p>
    <div data-slot="fatigue-not-read"></div>
    <div data-slot="fatigue-inputs"></div>
    <div data-slot="fatigue-states"></div>
    <div data-slot="fatigue-body"></div>
    <details class="wrc__limits"><summary>Limits of the fatigue screen</summary><ol>${[...FATIGUE_LIMITS, ...limits].map((l) => `<li>${esc(l)}</li>`).join('')}</ol></details>`;
}

/** Keeps the section's inputs and draws it. Returns { refresh, use, settings, destroy }. */
export function mountFatigue(host, { name, intro, rowsOf, statesHtml = null, notRead = () => null, zeroWords = 'From zero to the loads typed, each load cycling on its own', limits = [], storage = globalThis.localStorage }) {
  const key = `lafea.fatigue.${name}`;
  let settings = { ...DEFAULT_FATIGUE_SETTINGS };
  try { settings = { ...settings, ...JSON.parse(storage?.getItem(key) ?? '{}') }; } catch { /* a bad saved value: defaults */ }
  host.innerHTML = fatigueSectionHtml(name, { intro, limits });
  const $ = (sel) => host.querySelector(sel);
  $('[data-slot="fatigue-inputs"]').innerHTML = inputsHtml(name, settings, { states: statesHtml ? zeroWords : '' });
  // Only what changed is drawn again, so a tab that refreshes every second while it solves does not close an open list.
  const drawn = {};
  const put = (slot, html) => { if (drawn[slot] !== html) { drawn[slot] = html; $(`[data-slot="${slot}"]`).innerHTML = html; } };
  // The two states' fields hold what is typed in them, so they are drawn again only when the fields themselves change (the
  // choice above, or the tab's own list), never for a new value: that would take the field away while it is being typed in.
  let fields = '';
  const drawStates = () => {
    const now = statesHtml && settings.mode === 'STATES' ? statesHtml({ mode: 'STATES' }) : '';
    if (now === fields) return;
    fields = now;
    $('[data-slot="fatigue-states"]').innerHTML = now && statesHtml(settings);
  };
  const draw = () => {
    drawStates();
    const missed = notRead();
    put('fatigue-not-read', notReadHtml(name, missed));
    put('fatigue-body', fatigueBodyHtml(name, settings, rowsOf(settings), { withhold: Boolean(missed?.withhold) }));
  };
  const save = () => { try { storage?.setItem(key, JSON.stringify(settings)); } catch { /* storage full or blocked: keep it for this page */ } };
  const onInput = (event) => {
    const el = event.target.closest('[data-fatigue]');
    if (!el) return;
    settings = { ...settings, [el.dataset.fatigue]: el.value };
    save();
    draw();
  };
  // Settings from elsewhere on the tab (the branch's displacement range): kept, put in their fields and screened.
  const use = (changes) => {
    settings = { ...settings, ...changes };
    save();
    fields = null;
    draw();
    for (const el of host.querySelectorAll('[data-fatigue]')) if (Object.hasOwn(changes, el.dataset.fatigue)) el.value = changes[el.dataset.fatigue];
  };
  host.addEventListener('input', onInput);
  host.addEventListener('change', onInput);
  draw();
  return { refresh: draw, use, settings: () => ({ ...settings }), destroy() { host.removeEventListener('input', onInput); host.removeEventListener('change', onInput); host.replaceChildren(); } };
}
