/**
 * Roadmap 2.1: the Local modeller's part for the Pipe trunnion tab (trunnion-link.js does the work).
 *  - "Open the Pipe trunnion tab's trunnion": the tab's trunnion on its pipe, replacing the model as one step (Undo
 *    brings the model back). The tab's "Open in modeller" button arrives here the same way (modeller.html#pipe-trunnion).
 *  - "Send the trunnion to the Pipe trunnion tab": its sizes go into the tab's case, and the tab opens.
 *  - "Run the trunnion shell FE": the tab's own FE on this model's trunnion, with the tab's loads and allowables, beside
 *    Kellogg; and whether WRC 537 covers the trunnion, with its reason. Nothing here is a solver.
 */
import './trunnion-link.css';
import { mergeTrunnion, readTrunnion, trunnionChanges, trunnionIds } from './trunnion-link.js';
import { SUBVIEW_KEY, arrivalKey } from './tab-arrival.js';
import { TRUNNION_CASE_KEY } from '../trunnion/trunnion-lazy.js';
import { normalizeTrunnionCase } from '../trunnion/trunnion-case.js';

export const TRUNNION_TAB_URL = './index.html#EMPIRICAL';
const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');

/** The tab's saved case, or its starting example when nothing is saved: { case, saved }. */
export function storedTrunnionCase(storage = globalThis.localStorage) {
  let raw = null;
  try { raw = JSON.parse(storage?.getItem(TRUNNION_CASE_KEY) ?? 'null'); } catch { /* unreadable: the starting case */ }
  return { case: normalizeTrunnionCase(raw ?? undefined), saved: raw !== null };
}

/** Writes the trunnion in `features` into the tab's case, with what it changed and the case before. Returns the changes. */
export function sendTrunnionToTab(features, id, storage = globalThis.localStorage) {
  const before = storedTrunnionCase(storage).case;
  const after = mergeTrunnion(before, readTrunnion(features, id));
  const changes = trunnionChanges(before, after);
  storage.setItem(TRUNNION_CASE_KEY, JSON.stringify(after));
  storage.setItem(arrivalKey('pipe-trunnion'), JSON.stringify({ before, changes }));
  storage.setItem(SUBVIEW_KEY, 'TRUNNION');
  return changes;
}

const COLOURS = ['#6ea8fe', '#f0b35a', '#4ade80', '#c4a1ff'];
const DASHES = ['', '7 3', '2 3', '9 3 2 3'];
/** Each FE number on every mesh, as a share of the finest mesh's: a flat right-hand end is what to look for. */
export function meshPlotSvg(rows, unknowns) {
  const [W, H, l, r, t, b] = [560, 210, 48, 12, 12, 40];
  const series = rows.map((row) => row.byMesh.map((v) => (100 * v) / row.byMesh.at(-1)));
  const all = series.flat().filter(Number.isFinite);
  const lo = Math.min(95, Math.floor(Math.min(...all) / 5) * 5);
  const hi = Math.max(105, Math.ceil(Math.max(...all) / 5) * 5);
  const max = unknowns.at(-1) * 1.05;
  const x = (u) => l + ((W - l - r) * u) / max;
  const y = (v) => t + ((H - t - b) * (hi - v)) / (hi - lo);
  const ticks = [lo, 100, hi];
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Each stress on each mesh, as a percentage of its value on the finest mesh">
    ${ticks.map((v) => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" class="trunnion-fe__grid"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v} %</text>`).join('')}
    ${unknowns.map((u) => `<text x="${x(u)}" y="${H - b + 16}" text-anchor="${u === unknowns.at(-1) ? 'end' : 'middle'}">${u.toLocaleString('en')}</text>`).join('')}
    <text x="${(l + W - r) / 2}" y="${H - 6}" text-anchor="middle">Unknowns in the mesh</text>
    ${series.map((s, i) => `<g stroke="${COLOURS[i]}" fill="${COLOURS[i]}"><polyline fill="none" stroke-width="2" stroke-dasharray="${DASHES[i]}" points="${s.map((v, k) => `${x(unknowns[k])},${y(v)}`).join(' ')}"/>${s.map((v, k) => `<circle cx="${x(unknowns[k])}" cy="${y(v)}" r="3"/>`).join('')}</g>`).join('')}
  </svg><ul class="trunnion-fe__legend">${rows.map((row, i) => `<li><svg viewBox="0 0 26 8" aria-hidden="true"><line x1="0" x2="26" y1="4" y2="4" stroke="${COLOURS[i]}" stroke-width="2" stroke-dasharray="${DASHES[i]}"/></svg>${esc(row.label)}</li>`).join('')}</ul>`;
}

/** The results of a run (trunnionFeView) as HTML. `limits`: the FE's own limits. */
export function trunnionFeHtml(view, { limits, padFromTab }) {
  const bar = (u) => `<span class="trunnion-fe__bar ${u > 1 ? 'is-over' : ''}"><span style="width:${Math.min(100, 100 * u).toFixed(1)}%"></span></span> ${f2(u)}`;
  const n = view.unknowns.length;
  const wrc = view.wrc.ok
    ? `WRC 537 covers this trunnion: governing stress intensity ${f1(view.wrc.governing.stressIntensity)} MPa at ${esc(view.wrc.governing.location)}, with pressure, every load direction tried.`
    : `WRC 537 does not cover this trunnion: ${(view.wrc.reasons ?? []).map((r) => esc(r.text)).join(' ')}`;
  return `<h3>Trunnion shell FE (the Pipe trunnion tab's own)</h3><p data-role="trunnion-link-wrc"><strong>${wrc}</strong></p>
    <p>Loads, allowables, mill tolerance and corrosion: the Pipe trunnion tab's case, not a load typed in this model. The stresses are MPa.${padFromTab ? ' The pad is the tab\'s: it reaches the side of the pipe, so it is not drawn here.' : ''}</p>
    <div class="trunnion-fe__scroll"><table data-role="trunnion-link-table"><thead><tr><th>Where</th><th>Shell FE, no pressure</th><th>Change from the mesh before</th><th>Kellogg, no pressure</th><th>FE ÷ Kellogg</th><th>Kellogg with pressure ÷ allowable ${f1(view.allowable.value)}</th></tr></thead><tbody>
    ${view.rows.map((r) => `<tr><td>${esc(r.label)}</td><td data-fe>${f1(r.fe)}</td><td>${Number.isFinite(r.change) ? `${(100 * r.change).toFixed(1)} %` : '—'}</td><td>${f1(r.kellogg)}</td><td>${f2(r.ratio)}</td><td>${bar(r.utilisation)}</td></tr>`).join('')}
    </tbody></table></div>
    <p>With signs, at the weld, no pressure: the largest FE stress intensity is ${f1(view.governing.signed.stressIntensity)} MPa at ${esc(view.governing.location)}.</p>
    ${n > 1 ? `<h3>Mesh study: each FE stress as a share of the finest mesh's</h3>${meshPlotSvg(view.rows, view.unknowns)}` : ''}
    <p>${n} mesh${n > 1 ? 'es' : ''} solved; the numbers are the last one's. The FE is a cross-check: it does not pass or fail the trunnion.</p>
    <details><summary>Limits of the shell FE</summary><ol>${limits.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>`;
}

/** `after`: the element the buttons go after; `resultsBefore`: the element the FE's results go before. */
export function mountTrunnionLink(after, { resultsBefore, getDocument, openFromTab, go = (url) => globalThis.location.assign(url), worker = () => new Worker(new URL('../trunnion/trunnion-worker.js', import.meta.url), { type: 'module' }) }) {
  const doc = after.ownerDocument;
  const host = doc.createElement('div');
  host.id = 'trunnion-link';
  host.className = 'trunnion-link';
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', 'Pipe trunnion tab');
  host.innerHTML = `<button type="button" data-act="open" title="The Pipe trunnion tab's trunnion on its pipe, half way along it. It replaces this model; Undo brings it back.">Open the Pipe trunnion tab's trunnion</button>
    <select aria-label="Pipe trunnion to use" hidden></select>
    <button type="button" data-act="send" title="The pipe, trunnion and pad sizes go to the Pipe trunnion tab; the loads, allowables, tolerances and weld there stay. The tab can put its case back.">Send the trunnion to the Pipe trunnion tab</button>
    <button type="button" data-act="run" title="The Pipe trunnion tab's own shell FE on this trunnion, three meshes, with the loads typed on that tab.">Run the trunnion shell FE</button>
    <button type="button" data-act="stop" hidden>Stop</button>
    <p role="status" data-role="trunnion-link-status"></p>`;
  after.after(host);
  const results = doc.createElement('div');
  results.className = 'trunnion-fe';
  results.dataset.role = 'trunnion-link-results';
  resultsBefore.before(results);
  const $ = (sel) => host.querySelector(sel);
  const which = $('select');
  const say = (text) => { $('[data-role="trunnion-link-status"]').textContent = text; };
  let run = null;

  function end(text) {
    run?.worker.terminate();
    run = null;
    $('[data-act="stop"]').hidden = true;
    say(text);
    refreshButtons();
  }
  function refreshButtons() {
    const none = !which.options.length;
    $('[data-act="send"]').disabled = none;
    $('[data-act="run"]').disabled = none || run !== null;
  }
  function refresh() {
    const { features } = getDocument();
    const ids = trunnionIds(features);
    const prior = which.value;
    which.replaceChildren(...ids.map((p) => new Option(p, p)));
    if (ids.includes(prior)) which.value = prior;
    which.hidden = ids.length < 2;
    // A result belongs to the model it was run on.
    if (run) end('Stopped: the model changed.');
    else if (results.childElementCount) say('The model changed since the shell FE ran, so its results were cleared. Run it again.');
    else say('');
    results.replaceChildren();
    refreshButtons();
  }

  async function start() {
    const { features } = getDocument();
    const stored = storedTrunnionCase();
    readTrunnion(features, which.value); // its reasons, before anything loads
    if (!stored.saved) { say('Input required: the loads, allowables and tolerances are the Pipe trunnion tab\'s, and nothing is saved there yet. Enter them on that tab first.'); return; }
    const mine = { worker: worker(), results: [] };
    run = mine;
    results.replaceChildren();
    $('[data-act="stop"]').hidden = false;
    refreshButtons();
    say('Starting the shell FE…');
    const fe = await import('./trunnion-link-fe.js');
    if (run !== mine) return;
    const plan = fe.trunnionFePlan(features, which.value, stored.case);
    if (plan.state === 'INPUT_REQUIRED') { end(`Input required on the Pipe trunnion tab: ${plan.reasons.join(', ')}.`); return; }
    if (plan.state !== 'READY') { end(`The shell FE needs: ${plan.reasons.join(' ')}`); return; }
    const next = () => {
      say(`Solving mesh ${mine.results.length + 1} of ${fe.MODEL_FE_LEVELS.length}… the page stays usable.`);
      mine.worker.postMessage({ input: plan.input, level: fe.MODEL_FE_LEVELS[mine.results.length] });
    };
    mine.worker.onerror = (event) => { if (run === mine) end(`The shell FE could not run: ${event.message || 'the background solver failed'}`); };
    mine.worker.onmessage = ({ data }) => {
      if (run !== mine) return;
      if (!data.ok) { end(`The shell FE could not run: ${data.error}`); return; }
      mine.results.push(data.result);
      results.innerHTML = trunnionFeHtml(fe.trunnionFeView(plan.case, mine.results), { limits: fe.TRUNNION_FE_LIMITS, padFromTab: plan.padFromTab });
      if (mine.results.length === 1) results.scrollIntoView({ block: 'nearest' });
      if (mine.results.length < fe.MODEL_FE_LEVELS.length) next();
      else end('Shell FE done.');
    };
    next();
  }

  host.addEventListener('click', async (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    try {
      if (act === 'open') openFromTab();
      else if (act === 'send') { sendTrunnionToTab(getDocument().features, which.value); go(TRUNNION_TAB_URL); }
      else if (act === 'run') await start();
      else if (act === 'stop') end(run?.results.length ? `Stopped after mesh ${run.results.length}: the numbers below are from it.` : 'Stopped.');
    } catch (error) { if (run) end(error.message); else say(error.message); }
  });
  refresh();
  return { refresh };
}
