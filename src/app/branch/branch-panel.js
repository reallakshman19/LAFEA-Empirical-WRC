/**
 * The Branch connection tab (Empirical view): one welded-on branch on a run pipe.
 *
 *  - Inputs, each with where its value came from (the CRF workbook's example, or typed).
 *  - Hand check: B31.3 304.3.3 reinforcement for internal pressure, every intermediate shown (branch-reinforcement.js),
 *    with B31.3 304.3.1's limits; the verdict rests on it alone.
 *  - Stress intensification and flexibility factors by published equations (branch-sif.js): B31.3 Table D300 and
 *    EPRI TR-110996.
 *  - The shell FE (branch-fe.js), on request in a Web Worker, a coarse mesh then a finer one: the branch's local
 *    flexibility k and stress index C, beside the equations. A cross-check: no hand number changes.
 * The case is kept in this browser. Lengths mm, pressure and stresses MPa.
 */
import '../shoe/shoe.css';
import { BRANCH_CASE_KEY } from './branch-lazy.js';
import { BRANCH_FIELDS, DEFAULT_BRANCH_CASE, SOURCE_WORDS, normalizeBranchCase, runBranchCase } from './branch-case.js';
import { BRANCH_HAND_LIMITS } from './branch-reinforcement.js';
import { BRANCH_SIF_LIMITS } from './branch-sif.js';
import { BRANCH_FE_LIMITS, BRANCH_FE_MAX_RATIO, branchFeSpec, branchFeProblems } from './branch-fe-spec.js';
import { branchFeHtml, branchHandHtml, branchSifHtml, branchVerdictHtml, buildBranchReportHtml } from './branch-report.js';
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
  get() { try { const v = globalThis.localStorage?.getItem(BRANCH_CASE_KEY); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(value) { try { globalThis.localStorage?.setItem(BRANCH_CASE_KEY, JSON.stringify(value)); } catch { /* storage optional */ } },
};

function fieldHtml([path, label, unit, help]) {
  const id = `branch-${path.replace(/\./gu, '-')}`;
  return `<label class="wrc__row"><span>${esc(label)}</span><input id="${id}" data-bk="${path}" type="number" step="any" inputmode="decimal"${help ? ` aria-describedby="${id}-help"` : ''}><em>${esc(unit)}</em></label>
    <p class="wrc__fieldhelp branch__source" data-source="${path}"></p>${help ? `<p class="wrc__fieldhelp" id="${id}-help">${esc(help)}</p>` : ''}`;
}

/** Mounts the tab in `host`. Returns { getCase, setCase, getResult, destroy }. */
export function mountBranchCalculator(host, { worker: makeWorker } = {}) {
  const startWorker = makeWorker ?? (() => new Worker(new URL('./branch-worker.js', import.meta.url), { type: 'module' }));
  host.classList.add('wrc', 'branch');
  host.innerHTML = `
    <h1 class="ui-sr-only">Branch connection: reinforcement, stress intensification and shell FE</h1>
    <div class="wrc__bar"><strong>Branch connection (welded-on branch)</strong><label class="wrc__title">Title <input data-bk="title" type="text" maxlength="120"></label><span class="wrc__spacer"></span>${REPORT_BUTTONS_HTML}<button type="button" data-act="reset">Start again from the example</button></div>
    <div class="wrc__body">
      <form class="wrc__inputs" autocomplete="off" novalidate aria-label="Branch inputs">
        <fieldset class="wrc__group"><legend>Design</legend>${BRANCH_FIELDS.design.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Run pipe (header)</legend>${BRANCH_FIELDS.run.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Branch pipe</legend>${BRANCH_FIELDS.branch.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Reinforcing pad</legend>
          <label class="wrc__helptoggle"><input type="checkbox" data-bk="pad.on"> The branch has a reinforcing pad</label>
          <div data-role="pad-fields">${BRANCH_FIELDS.pad.map(fieldHtml).join('')}</div>
        </fieldset>
      </form>
      <div class="wrc__results" aria-live="polite">
        <div data-slot="verdict"></div>
        <h2 class="wrc__h3">Reinforcement for internal pressure (B31.3 304.3.3)</h2>
        <div data-slot="hand"></div>
        <details class="wrc__limits" open><summary>Limits of the reinforcement check</summary><ol data-role="hand-limits">${BRANCH_HAND_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Stress intensification (i) and flexibility (k) factors</h2>
        <div data-slot="sif"></div>
        <details class="wrc__limits"><summary>Limits of the factors</summary><ol data-role="sif-limits">${BRANCH_SIF_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Shell FE cross-check</h2>
        <p class="wrc__help">The run and the branch as thin shells joined on their true (saddle-shaped) intersection, the run's hole open, the run clamped at both ends, moments on a rigid ring at the branch's end. It gives the branch's local flexibility k and the stress index C (largest stress intensity at the junction ÷ M/Z of the branch), and i ≈ C/2, beside the equations above. A cross-check: no number above changes. It runs for a square branch whose mean radius is at most ${BRANCH_FE_MAX_RATIO} of the run's.</p>
        <div class="shoe__actions">
          <button type="button" data-act="feRun">Run the shell FE</button>
          <button type="button" data-act="feStop" hidden>Stop</button>
          <label><input type="checkbox" data-fe="finer" checked> Then a finer mesh, with each number's change</label>
        </div>
        <div data-role="branch-fe-status" aria-live="polite"></div>
        <div data-role="branch-fe-stale" hidden><p class="wrc__help"><strong>The inputs have changed since this run.</strong> Run it again.</p></div>
        <div data-slot="fe-results"></div>
        <details class="wrc__limits"><summary>Limits of the shell FE</summary><ol data-role="fe-limits">${BRANCH_FE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
      </div>
    </div>`;
  const $ = (sel) => host.querySelector(sel);
  let state = normalizeBranchCase(store.get() ?? DEFAULT_BRANCH_CASE);
  let result = null;
  let run = null;
  let tick = null;

  function fill() {
    for (const input of host.querySelectorAll('[data-bk]')) {
      const v = get(state, input.dataset.bk);
      if (input.type === 'checkbox') input.checked = !!v;
      else if (host.ownerDocument.activeElement !== input) input.value = v ?? '';
    }
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
  }

  function render() {
    result = runBranchCase(state);
    for (const el of host.querySelectorAll('[data-source]')) el.textContent = `Source: ${SOURCE_WORDS[result.sources[el.dataset.source]] ?? '—'}`;
    // The same pieces make the report (branch-report.js).
    $('[data-slot="verdict"]').innerHTML = branchVerdictHtml(result);
    $('[data-slot="hand"]').innerHTML = branchHandHtml(result);
    $('[data-slot="sif"]').innerHTML = branchSifHtml(result);
    $('[data-role="branch-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());
    renderFe();
  }

  const runKey = () => JSON.stringify(branchFeSpec(state));
  const setStatus = (text) => { $('[data-role="branch-fe-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };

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
    out.innerHTML = branchFeHtml(run.state, run.results);
  }

  function stop(status = 'stopped') {
    clearInterval(tick);
    if (run?.worker) { run.worker.terminate(); run.worker = null; }
    if (run && run.status === 'running') run.status = status;
    renderFe();
  }

  function start() {
    const problems = branchFeProblems(state);
    if (problems.length) { stop(); run = null; renderFe(); setStatus(`The shell FE needs: ${problems.map(esc).join(' ')}`); return; }
    if (run?.worker) run.worker.terminate();
    let w;
    try { w = startWorker(); } catch (error) { run = null; renderFe(); setStatus(`Could not start the background solver: ${esc(error.message)}`); return; }
    const spec = branchFeSpec(state);
    run = { key: runKey(), state: structuredClone(state), levels: $('[data-fe="finer"]').checked ? [0, 1] : [0], results: [], started: Date.now(), status: 'running', worker: w };
    const mine = run;
    const next = () => w.postMessage({ spec, level: mine.levels[mine.results.length] });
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
    const el = event.target.closest('[data-bk]');
    if (!el) return;
    set(state, el.dataset.bk, el.type === 'checkbox' ? el.checked : el.type === 'text' ? el.value.slice(0, 120) : el.value === '' ? '' : Number(el.value));
    store.set(state);
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
    render();
  });
  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'printReport' || act === 'downloadReport') {
      // The FE goes in only when it was run on these inputs.
      const feResults = run?.results.length && run.key === runKey() ? run.results : null;
      reportAction(host.ownerDocument, act, buildBranchReportHtml(state, { feResults, appVersion: appVersion() }), `${slug(state.title, 'branch')}-branch-connection-report.html`);
    } else if (act === 'reset') { state = normalizeBranchCase(DEFAULT_BRANCH_CASE); store.set(state); fill(); render(); }
  });
  fill();
  render();
  return {
    getCase: () => structuredClone(state),
    setCase(c) { state = normalizeBranchCase(c); store.set(state); fill(); render(); },
    getResult: () => result,
    destroy() { stop(); host.replaceChildren(); },
  };
}
