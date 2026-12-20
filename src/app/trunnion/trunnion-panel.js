/**
 * The Pipe trunnion tab (Empirical view): one trunnion on a pipe, one load case.
 *
 *  - Inputs, each with where its value came from (the CRF workbook's example, or typed).
 *  - Hand checks: Kellogg at the trunnion weld and at the pad's edge, and the trunnion's own stress
 *    (trunnion-kellogg.js); WRC 537 for the same trunnion where it applies (β up to 0.5, γ 5 to 300), with its reason
 *    where it does not.
 *  - The limits of each method, numbered, on the page; the verdict says which checks it rests on.
 *  - The shell FE (trunnion-fe.js), run on request in a Web Worker, a coarse mesh then a finer one, beside Kellogg (no
 *    pressure) and beside WRC 537. A cross-check: no hand number changes. Past β 0.5 it is the only shell-stress check.
 * The case is kept in this browser. Lengths mm, forces N, moments N·m, pressure and stresses MPa.
 */
import '../shoe/shoe.css';
import { TRUNNION_CASE_KEY } from './trunnion-lazy.js';
import { DEFAULT_TRUNNION_CASE, SOURCE_WORDS, TRUNNION_FIELDS, normalizeTrunnionCase, runTrunnionCase } from './trunnion-case.js';
import { KELLOGG_ALLOWABLE_CAP, TRUNNION_HAND_LIMITS } from './trunnion-kellogg.js';
import { TRUNNION_FE_LIMITS, TRUNNION_FE_MAX_RATIO } from './trunnion-fe.js';
import { feCompareProblems, feTrunnionInput } from './trunnion-compare.js';
import { buildTrunnionReportHtml, trunnionFeHtml, trunnionHandHtml, trunnionVerdictHtml, trunnionWrcHtml } from './trunnion-report.js';
import { REPORT_BUTTONS_HTML, appVersion, reportAction, slug } from '../report-parts/report-buttons.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
function set(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys.at(-1)] = value;
}
const store = {
  get() { try { const v = globalThis.localStorage?.getItem(TRUNNION_CASE_KEY); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(value) { try { globalThis.localStorage?.setItem(TRUNNION_CASE_KEY, JSON.stringify(value)); } catch { /* storage optional */ } },
};

function fieldHtml([path, label, unit, help]) {
  const id = `trunnion-${path.replace(/\./gu, '-')}`;
  return `<label class="wrc__row"><span>${esc(label)}</span><input id="${id}" data-tk="${path}" type="number" step="any" inputmode="decimal"${help ? ` aria-describedby="${id}-help"` : ''}><em>${esc(unit)}</em></label>
    <p class="wrc__fieldhelp trunnion__source" data-source="${path}"></p>${help ? `<p class="wrc__fieldhelp" id="${id}-help">${esc(help)}</p>` : ''}`;
}

/** Mounts the tab in `host`. Returns { getCase, setCase, getResult, destroy }. */
export function mountTrunnionCalculator(host, { worker: makeWorker } = {}) {
  const startWorker = makeWorker ?? (() => new Worker(new URL('./trunnion-worker.js', import.meta.url), { type: 'module' }));
  host.classList.add('wrc', 'trunnion');
  host.innerHTML = `
    <h1 class="ui-sr-only">Pipe trunnion: local stress, hand checks and shell FE</h1>
    <div class="wrc__bar"><strong>Pipe trunnion (dummy leg)</strong><label class="wrc__title">Title <input data-tk="title" type="text" maxlength="120"></label><span class="wrc__spacer"></span>${REPORT_BUTTONS_HTML}<button type="button" data-act="reset">Start again from the example</button></div>
    <div class="wrc__body">
      <form class="wrc__inputs" autocomplete="off" novalidate aria-label="Trunnion inputs">
        <fieldset class="wrc__group"><legend>Pipe</legend>${TRUNNION_FIELDS.pipe.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Trunnion</legend>${TRUNNION_FIELDS.trunnion.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Pad</legend>
          <label class="wrc__helptoggle"><input type="checkbox" data-tk="pad.on"> The trunnion sits on a pad</label>
          <div data-role="pad-fields">${TRUNNION_FIELDS.pad.map(fieldHtml).join('')}</div>
        </fieldset>
        <fieldset class="wrc__group"><legend>Pressure and allowable</legend>${TRUNNION_FIELDS.design.map(fieldHtml).join('')}
          <label class="wrc__helptoggle"><input type="checkbox" data-tk="design.cap"> Hold the pipe allowable to Kellogg's 30,000 psi (${KELLOGG_ALLOWABLE_CAP} MPa)</label>
          <label class="wrc__helptoggle"><input type="checkbox" data-tk="design.thermal"> Thermal case (Kellogg drops the 1.5 on fC)</label>
        </fieldset>
        <fieldset class="wrc__group"><legend>Loads at the trunnion's end</legend>${TRUNNION_FIELDS.loads.map(fieldHtml).join('')}</fieldset>
      </form>
      <div class="wrc__results" aria-live="polite">
        <div data-slot="verdict"></div>
        <h2 class="wrc__h3">Hand checks</h2>
        <div data-slot="hand"></div>
        <h2 class="wrc__h3">WRC 537 for the same trunnion</h2>
        <div data-slot="wrc"></div>
        <details class="wrc__limits" open><summary>Limits of the hand checks</summary><ol data-role="hand-limits">${TRUNNION_HAND_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Shell FE cross-check</h2>
        <p class="wrc__help">The pipe and the trunnion tube as thin shells, joined on their true (saddle-shaped) weld line, the pipe clamped at both ends, the loads on a rigid cap at the trunnion's end. Beside Kellogg (without its pressure term, signs disregarded as Kellogg does): the IIW hot-spot stress at the weld toe and the pad's edge, along and around the pipe, the larger of outside and inside, with the pipe's own beam stress taken away. A cross-check, not a verdict: no number above changes. It runs for any trunnion up to ${TRUNNION_FE_MAX_RATIO} of the pipe's mean radius (its mid radius), so it also covers trunnions WRC 537 refuses (β above 0.5).</p>
        <div class="shoe__actions">
          <button type="button" data-act="feRun">Run the shell FE</button>
          <button type="button" data-act="feStop" hidden>Stop</button>
          <label><input type="checkbox" data-fe="finer" checked> Then a finer mesh, with each number's change</label>
        </div>
        <div data-role="trunnion-fe-status" aria-live="polite"></div>
        <div data-role="trunnion-fe-stale" hidden><p class="wrc__help"><strong>The inputs have changed since this run.</strong> Run it again.</p></div>
        <div data-slot="fe-results"></div>
        <details class="wrc__limits"><summary>Limits of the shell FE</summary><ol data-role="fe-limits">${TRUNNION_FE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
      </div>
    </div>`;
  const $ = (sel) => host.querySelector(sel);
  let state = normalizeTrunnionCase(store.get() ?? DEFAULT_TRUNNION_CASE);
  let result = null;
  let run = null;
  let tick = null;

  function fill() {
    for (const input of host.querySelectorAll('[data-tk]')) {
      const v = get(state, input.dataset.tk);
      if (input.type === 'checkbox') input.checked = !!v;
      else if (host.ownerDocument.activeElement !== input) input.value = v ?? '';
    }
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
  }

  function render() {
    result = runTrunnionCase(state);
    for (const el of host.querySelectorAll('[data-source]')) el.textContent = `Source: ${SOURCE_WORDS[result.sources[el.dataset.source]] ?? '—'}`;
    // Verdict: Kellogg and the trunnion; WRC 537 where it applies. The FE is a cross-check and never in it.
    // The same pieces make the report (trunnion-report.js).
    $('[data-slot="verdict"]').innerHTML = trunnionVerdictHtml(result);
    $('[data-slot="hand"]').innerHTML = trunnionHandHtml(result);
    $('[data-slot="wrc"]').innerHTML = trunnionWrcHtml(result);
    $('[data-role="trunnion-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());
    renderFe();
  }

  const runKey = () => JSON.stringify(feTrunnionInput(state));
  const setStatus = (text) => { $('[data-role="trunnion-fe-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };

  function renderFe() {
    const running = run?.status === 'running';
    $('[data-act="feRun"]').disabled = running;
    $('[data-act="feStop"]').hidden = !running;
    const out = $('[data-slot="fe-results"]');
    if (!run) { setStatus(''); out.innerHTML = ''; return; }
    const secs = Math.round((Date.now() - run.started) / 1000);
    if (running) setStatus(`Solving mesh ${run.results.length + 1} of ${run.levels.length}… ${secs} s (the page stays usable).`);
    else if (run.status === 'error') setStatus(`The shell FE could not run: ${esc(run.error)}`);
    else if (run.status === 'stopped') setStatus(run.results.length ? `Stopped after mesh ${run.results.length}: the numbers below are from it.` : 'Stopped.');
    else setStatus(`Done in ${secs} s.`);
    if (!run.results.length) { out.innerHTML = ''; return; }
    // The unit cases do not depend on the loads: while the geometry is the run's, the FE follows the loads as typed.
    out.innerHTML = trunnionFeHtml(run.key === runKey() ? state : run.state, run.results);
  }

  function stop(status = 'stopped') {
    clearInterval(tick);
    if (run?.worker) { run.worker.terminate(); run.worker = null; }
    if (run && run.status === 'running') run.status = status;
    renderFe();
  }

  function start() {
    const problems = feCompareProblems(state);
    if (problems.length) { stop(); run = null; renderFe(); setStatus(`The shell FE needs: ${problems.map(esc).join(' ')}`); return; }
    if (run?.worker) run.worker.terminate();
    let w;
    try { w = startWorker(); } catch (error) { run = null; renderFe(); setStatus(`Could not start the background solver: ${esc(error.message)}`); return; }
    const input = feTrunnionInput(state);
    run = { key: runKey(), state: structuredClone(state), levels: $('[data-fe="finer"]').checked ? [0, 1] : [0], results: [], started: Date.now(), status: 'running', worker: w };
    const mine = run;
    const next = () => w.postMessage({ input, level: mine.levels[mine.results.length] });
    w.onmessage = (event) => {
      if (run !== mine) return;
      if (!event.data.ok) { mine.status = 'error'; mine.error = event.data.error; stop('error'); return; }
      mine.results.push(event.data.result);
      if (mine.results.length < mine.levels.length) { next(); renderFe(); return; }
      mine.status = 'done';
      stop('done');
    };
    w.onerror = (event) => { if (run !== mine) return; mine.status = 'error'; mine.error = event.message || 'the background solver failed'; stop('error'); };
    clearInterval(tick);
    tick = setInterval(() => { if (run?.status === 'running') renderFe(); }, 1000);
    next();
    renderFe();
  }

  host.addEventListener('input', (event) => {
    const el = event.target.closest('[data-tk]');
    if (!el) return;
    set(state, el.dataset.tk, el.type === 'checkbox' ? el.checked : el.type === 'text' ? el.value.slice(0, 120) : el.value === '' ? '' : Number(el.value));
    store.set(state);
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
    render();
  });
  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'printReport' || act === 'downloadReport') {
      // The FE goes in only when it was run on these inputs' geometry (the loads may change: they are combined).
      const feResults = run?.results.length && run.key === runKey() ? run.results : null;
      reportAction(host.ownerDocument, act, buildTrunnionReportHtml(state, { feResults, appVersion: appVersion() }), `${slug(state.title, 'pipe-trunnion')}-pipe-trunnion-report.html`);
    } else if (act === 'reset') { state = normalizeTrunnionCase(DEFAULT_TRUNNION_CASE); store.set(state); fill(); render(); }
  });
  fill();
  render();
  return {
    getCase: () => structuredClone(state),
    setCase(c) { state = normalizeTrunnionCase(c); store.set(state); fill(); render(); },
    getResult: () => result,
    destroy() { stop(); host.replaceChildren(); },
  };
}
