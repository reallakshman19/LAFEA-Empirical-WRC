/**
 * The Bare pipe tab (Empirical view): a bare pipe resting on a bearing (shell indentation), one load.
 *
 *  - Inputs, each with where its value came from (the CRF workbook's example, its table by pipe size, or typed).
 *  - The hand check: the workbook's S = 1.17·f·√R / t^1.5 ≤ 0.67·Sh (barepipe-hand.js), with Kellogg's 1.5 on a
 *    radial line load shown beside it for comparison only.
 *  - Shell theory: Bijlaard's double series (barepipe-series.js) for the same pipe and bearing, at the bearing's centre
 *    and end, analytic and quick, shown beside the hand check; it never changes the verdict.
 *  - The limits of each method, numbered, on the page.
 *  - The shell FE (barepipe-fe.js), run on request in a Web Worker, a coarse mesh then a finer one. A cross-check: no
 *    hand number changes. It is the only answer with a pad.
 * The case is kept in this browser. Lengths mm, forces N, stresses MPa.
 */
import '../shoe/shoe.css';
import { BARE_PIPE_CASE_KEY } from './barepipe-lazy.js';
import { BARE_PIPE_FIELDS, DEFAULT_BARE_PIPE_CASE, SOURCE_WORDS, feBarePipeInput, normalizeBarePipeCase, runBarePipeCase, withTableValues } from './barepipe-case.js';
import { BARE_PIPE_HAND_LIMITS, tableRow } from './barepipe-hand.js';
import { BARE_PIPE_FE_LIMITS, BARE_PIPE_FE_SIDE_DIAMETERS, barePipeFeProblems } from './barepipe-fe.js';
import { SHELL_THEORY_LIMITS, barePipeFeHtml, barePipeHandHtml, barePipeShellHtml, barePipeVerdictHtml, buildBarePipeReportHtml } from './barepipe-report.js';
import { REPORT_BUTTONS_HTML, appVersion, reportAction, slug } from '../report-parts/report-buttons.js';

export { SHELL_THEORY_LIMITS };

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
function set(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys.at(-1)] = value;
}
const store = {
  get() { try { const v = globalThis.localStorage?.getItem(BARE_PIPE_CASE_KEY); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(value) { try { globalThis.localStorage?.setItem(BARE_PIPE_CASE_KEY, JSON.stringify(value)); } catch { /* storage optional */ } },
};

function fieldHtml([path, label, unit, help]) {
  const id = `barepipe-${path.replace(/\./gu, '-')}`;
  return `<label class="wrc__row"><span>${esc(label)}</span><input id="${id}" data-bp="${path}" type="number" step="any" inputmode="decimal"${help ? ` aria-describedby="${id}-help"` : ''}><em>${esc(unit)}</em></label>
    <p class="wrc__fieldhelp barepipe__source" data-source="${path}"></p>${help ? `<p class="wrc__fieldhelp" id="${id}-help">${esc(help)}</p>` : ''}`;
}

/** Mounts the tab in `host`. Returns { getCase, setCase, getResult, destroy }. */
export function mountBarePipeCalculator(host, { worker: makeWorker } = {}) {
  const startWorker = makeWorker ?? (() => new Worker(new URL('./barepipe-worker.js', import.meta.url), { type: 'module' }));
  host.classList.add('wrc', 'barepipe');
  host.innerHTML = `
    <h1 class="ui-sr-only">Bare pipe on a bearing: local stress, hand check, shell theory and shell FE</h1>
    <div class="wrc__bar"><strong>Bare pipe on a bearing (shell indentation)</strong><label class="wrc__title">Title <input data-bp="title" type="text" maxlength="120"></label><span class="wrc__spacer"></span>${REPORT_BUTTONS_HTML}<button type="button" data-act="table">Fill R and W from the table for this size</button><button type="button" data-act="reset">Start again from the example</button></div>
    <div class="wrc__body">
      <form class="wrc__inputs" autocomplete="off" novalidate aria-label="Bare pipe inputs">
        <fieldset class="wrc__group"><legend>Pipe</legend>${BARE_PIPE_FIELDS.pipe.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Pad</legend>
          <label class="wrc__helptoggle"><input type="checkbox" data-bp="pad.on"> The pipe has a pad at the bearing</label>
          <div data-role="pad-fields">${BARE_PIPE_FIELDS.pad.map(fieldHtml).join('')}</div>
        </fieldset>
        <fieldset class="wrc__group"><legend>Bearing</legend>${BARE_PIPE_FIELDS.bearing.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Load and allowable</legend>${BARE_PIPE_FIELDS.load.map(fieldHtml).join('')}${BARE_PIPE_FIELDS.design.map(fieldHtml).join('')}</fieldset>
      </form>
      <div class="wrc__results" aria-live="polite">
        <div data-slot="verdict"></div>
        <h2 class="wrc__h3">Hand check (CRF workbook)</h2>
        <div data-slot="hand"></div>
        <details class="wrc__limits" open><summary>Limits of the hand check</summary><ol data-role="hand-limits">${BARE_PIPE_HAND_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Shell theory for the same bearing</h2>
        <div data-slot="shell"></div>
        <details class="wrc__limits"><summary>Limits of the shell theory</summary><ol data-role="shell-limits">${SHELL_THEORY_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Shell FE cross-check</h2>
        <p class="wrc__help">The pipe as thin shells, the bearing's load an even pressure on its footprint, the ends held round ${BARE_PIPE_FE_SIDE_DIAMETERS} outside diameters away, the pipe's own beam bending taken away. A cross-check, not a verdict: no number above changes. With a pad it is the only shell answer. The highest stress intensity anywhere on the pipe, outside or inside.</p>
        <div class="shoe__actions">
          <button type="button" data-act="feRun">Run the shell FE</button>
          <button type="button" data-act="feStop" hidden>Stop</button>
          <label><input type="checkbox" data-fe="finer" checked> Then a finer mesh, with the change</label>
        </div>
        <div data-role="barepipe-fe-status" aria-live="polite"></div>
        <div data-role="barepipe-fe-stale" hidden><p class="wrc__help"><strong>The inputs have changed since this run.</strong> Run it again.</p></div>
        <div data-slot="fe-results"></div>
        <details class="wrc__limits"><summary>Limits of the shell FE</summary><ol data-role="fe-limits">${BARE_PIPE_FE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
      </div>
    </div>`;
  const $ = (sel) => host.querySelector(sel);
  let state = normalizeBarePipeCase(store.get() ?? DEFAULT_BARE_PIPE_CASE);
  let result = null;
  let run = null;
  let tick = null;

  function fill() {
    for (const input of host.querySelectorAll('[data-bp]')) {
      const v = get(state, input.dataset.bp);
      if (input.type === 'checkbox') input.checked = !!v;
      else if (host.ownerDocument.activeElement !== input) input.value = v ?? '';
    }
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
    $('[data-act="table"]').disabled = !tableRow(state.pipe.nps);
  }

  function render() {
    result = runBarePipeCase(state);
    for (const el of host.querySelectorAll('[data-source]')) el.textContent = `Source: ${SOURCE_WORDS[result.sources[el.dataset.source]] ?? '—'}`;
    // The same pieces make the report (barepipe-report.js).
    $('[data-slot="verdict"]').innerHTML = barePipeVerdictHtml(result);
    $('[data-slot="hand"]').innerHTML = barePipeHandHtml(result);
    $('[data-slot="shell"]').innerHTML = barePipeShellHtml(result);
    $('[data-role="barepipe-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());
    renderFe();
  }

  const runKey = () => JSON.stringify(feBarePipeInput(state));
  const setStatus = (text) => { $('[data-role="barepipe-fe-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };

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
    out.innerHTML = barePipeFeHtml(run.state, run.results);
  }

  function stop(status = 'stopped') {
    clearInterval(tick);
    if (run?.worker) { run.worker.terminate(); run.worker = null; }
    if (run && run.status === 'running') run.status = status;
    renderFe();
  }

  function start() {
    const input = feBarePipeInput(state);
    const problems = barePipeFeProblems(input);
    if (problems.length) { stop(); run = null; renderFe(); setStatus(`The shell FE needs: ${problems.map(esc).join(' ')}`); return; }
    if (run?.worker) run.worker.terminate();
    let w;
    try { w = startWorker(); } catch (error) { run = null; renderFe(); setStatus(`Could not start the background solver: ${esc(error.message)}`); return; }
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
    const el = event.target.closest('[data-bp]');
    if (!el) return;
    set(state, el.dataset.bp, el.type === 'checkbox' ? el.checked : el.type === 'text' ? el.value.slice(0, 120) : el.value === '' ? '' : Number(el.value));
    store.set(state);
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
    $('[data-act="table"]').disabled = !tableRow(state.pipe.nps);
    render();
  });
  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'printReport' || act === 'downloadReport') {
      // The FE goes in only when it was run on these inputs.
      const feResults = run?.results.length && run.key === runKey() ? run.results : null;
      reportAction(host.ownerDocument, act, buildBarePipeReportHtml(state, { feResults, appVersion: appVersion() }), `${slug(state.title, 'bare-pipe')}-bare-pipe-report.html`);
    } else if (act === 'table') { state = withTableValues(state); store.set(state); fill(); render(); }
    else if (act === 'reset') { state = normalizeBarePipeCase(DEFAULT_BARE_PIPE_CASE); store.set(state); fill(); render(); }
  });
  fill();
  render();
  return {
    getCase: () => structuredClone(state),
    setCase(c) { state = normalizeBarePipeCase(c); store.set(state); fill(); render(); },
    getResult: () => result,
    destroy() { stop(); host.replaceChildren(); },
  };
}
