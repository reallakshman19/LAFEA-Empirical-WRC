/**
 * The Vessel skirt tab (Empirical view): the skirt's temperature, its growth, and the thermal stress where it meets
 * the vessel.
 *
 *  - Inputs, each with where its value came from (the CRF workbook's sample, the workbook's K, a placeholder, an
 *    example value the workbook does not give, or typed).
 *  - The hand checks (skirt-hand.js): the workbook's chart method (exact), fin theory (what the chart is), and the
 *    shell-theory estimate of the bending at the skirt's top with a rigid vessel.
 *  - The axisymmetric FE (skirt-fe.js), on request in a Web Worker, a coarse mesh then a finer one: heat conduction,
 *    then the thermal stress of the skirt, the shell's bottom and the 2:1 head. A cross-check: no hand number changes.
 * The case is kept in this browser. Lengths mm, temperatures °C, stresses MPa.
 */
import '../shoe/shoe.css';
import { SKIRT_CASE_KEY } from './skirt-lazy.js';
import { DEFAULT_SKIRT_CASE, SKIRT_FIELDS, SOURCE_WORDS, feSkirtInput, normalizeSkirtCase, runSkirtCase, withInsulation } from './skirt-case.js';
import { INSULATION_WORDS, SKIRT_HAND_LIMITS } from './skirt-hand.js';
import { SHELL_ESTIMATE_LIMITS, SKIRT_BASIS, buildSkirtReportHtml, profileSvg, skirtFeHtml, skirtHandHtml, skirtShellHtml, skirtVerdictHtml } from './skirt-report.js';
import { REPORT_BUTTONS_HTML, appVersion, reportAction, slug } from '../report-parts/report-buttons.js';

export { SHELL_ESTIMATE_LIMITS, SKIRT_BASIS };
import { SKIRT_FE_LIMITS, skirtFeSpec } from './skirt-fe.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
function set(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys.at(-1)] = value;
}
const store = {
  get() { try { const v = globalThis.localStorage?.getItem(SKIRT_CASE_KEY); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(value) { try { globalThis.localStorage?.setItem(SKIRT_CASE_KEY, JSON.stringify(value)); } catch { /* storage optional */ } },
};

function fieldHtml([path, label, unit, help]) {
  const id = `skirt-${path.replace(/\./gu, '-')}`;
  return `<label class="wrc__row"><span>${esc(label)}</span><input id="${id}" data-sk="${path}" type="number" step="any" inputmode="decimal"${help ? ` aria-describedby="${id}-help"` : ''}><em>${esc(unit)}</em></label>
    <p class="wrc__fieldhelp skirt__source" data-source="${path}"></p>${help ? `<p class="wrc__fieldhelp" id="${id}-help">${esc(help)}</p>` : ''}`;
}

/** Mounts the tab in `host`. Returns { getCase, setCase, getResult, destroy }. */
export function mountSkirtCalculator(host, { worker: makeWorker } = {}) {
  const startWorker = makeWorker ?? (() => new Worker(new URL('./skirt-worker.js', import.meta.url), { type: 'module' }));
  host.classList.add('wrc', 'skirt');
  host.innerHTML = `
    <h1 class="ui-sr-only">Vessel skirt: temperature, growth and junction stress, hand checks and axisymmetric FE</h1>
    <div class="wrc__bar"><strong>Vessel skirt temperature and junction stress</strong><label class="wrc__title">Title <input data-sk="title" type="text" maxlength="120"></label><span class="wrc__spacer"></span>${REPORT_BUTTONS_HTML}<button type="button" data-act="reset">Start again from the example</button></div>
    <div class="wrc__body">
      <form class="wrc__inputs" autocomplete="off" novalidate aria-label="Vessel skirt inputs">
        <fieldset class="wrc__group"><legend>Temperatures</legend>${SKIRT_FIELDS.design.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Skirt</legend>
          <label class="wrc__row"><span>Insulation</span><select data-sk-insulation aria-label="Insulation">${Object.entries(INSULATION_WORDS).map(([k, w]) => `<option value="${k}">${esc(w)}</option>`).join('')}<option value="TYPED">K typed below</option></select><em></em></label>
          ${SKIRT_FIELDS.skirt.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Material</legend>${SKIRT_FIELDS.material.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Vessel and attachment (FE)</legend>${SKIRT_FIELDS.vessel.map(fieldHtml).join('')}</fieldset>
      </form>
      <div class="wrc__results" aria-live="polite">
        <div data-slot="verdict"></div>
        <h2 class="wrc__h3">Hand check (CRF workbook) and fin theory</h2>
        <div data-slot="hand"></div>
        <div data-slot="profile"></div>
        <details class="wrc__limits" open><summary>Limits of the hand check</summary><ol data-role="hand-limits">${SKIRT_HAND_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Shell theory at the skirt's top</h2>
        <div data-slot="shell"></div>
        <details class="wrc__limits"><summary>Limits of the shell estimate</summary><ol data-role="shell-limits">${SHELL_ESTIMATE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Axisymmetric FE: temperature and thermal stress</h2>
        <p class="wrc__help">The skirt, the bottom of the shell and the 2:1 head as solids of revolution. Heat first (the vessel's inside at T, the skirt's faces losing heat to the air with the film from K), then the thermal stress from that temperature, the base held vertically. A cross-check, not a verdict: no number above changes.</p>
        <div class="shoe__actions">
          <button type="button" data-act="feRun">Run the FE</button>
          <button type="button" data-act="feStop" hidden>Stop</button>
          <label><input type="checkbox" data-fe="finer" checked> Then a finer mesh, with the change</label>
        </div>
        <div data-role="skirt-fe-status" aria-live="polite"></div>
        <div data-role="skirt-fe-stale" hidden><p class="wrc__help"><strong>The inputs have changed since this run.</strong> Run it again.</p></div>
        <div data-slot="fe-results"></div>
        <details class="wrc__limits"><summary>Limits of the FE</summary><ol data-role="fe-limits">${SKIRT_FE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <details class="wrc__limits"><summary>Where the method, K and the 3·S screen come from</summary><ol data-role="skirt-basis">${SKIRT_BASIS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
      </div>
    </div>`;
  const $ = (sel) => host.querySelector(sel);
  let state = normalizeSkirtCase(store.get() ?? DEFAULT_SKIRT_CASE);
  let result = null;
  let run = null;
  let tick = null;

  function fill() {
    for (const input of host.querySelectorAll('[data-sk]')) {
      const v = get(state, input.dataset.sk);
      if (host.ownerDocument.activeElement !== input) input.value = v ?? '';
    }
    $('[data-sk-insulation]').value = state.skirt.insulation;
  }

  function render() {
    result = runSkirtCase(state);
    for (const el of host.querySelectorAll('[data-source]')) el.textContent = `Source: ${SOURCE_WORDS[result.sources[el.dataset.source]] ?? '—'}`;
    // The same pieces make the report (skirt-report.js); the plot here also shows the last FE run.
    $('[data-slot="verdict"]').innerHTML = skirtVerdictHtml(result);
    $('[data-slot="hand"]').innerHTML = skirtHandHtml(result);
    $('[data-slot="profile"]').innerHTML = result.ok ? profileSvg(result, run?.results.at(-1) ?? null) : '';
    $('[data-slot="shell"]').innerHTML = skirtShellHtml(result);
    $('[data-role="skirt-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());
    renderFe();
  }

  const runKey = () => JSON.stringify(feSkirtInput(state));
  const setStatus = (text) => { $('[data-role="skirt-fe-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };

  function renderFe() {
    const running = run?.status === 'running';
    $('[data-act="feRun"]').disabled = running;
    $('[data-act="feStop"]').hidden = !running;
    const out = $('[data-slot="fe-results"]');
    if (!run) { setStatus(''); out.innerHTML = ''; return; }
    const secs = Math.round((Date.now() - run.started) / 1000);
    if (running) setStatus(`Solving mesh ${run.results.length + 1} of ${run.levels.length}… ${secs} s (the page stays usable).`);
    else if (run.status === 'error') setStatus(`The FE could not run: ${esc(run.error)}`);
    else if (run.status === 'stopped') setStatus(run.results.length ? `Stopped after mesh ${run.results.length}: the numbers below are from it.` : 'Stopped.');
    else setStatus(`Done in ${secs} s.`);
    if (!run.results.length) { out.innerHTML = ''; return; }
    out.innerHTML = skirtFeHtml(run.state, run.results);
  }

  function stop(status = 'stopped') {
    clearInterval(tick);
    if (run?.worker) { run.worker.terminate(); run.worker = null; }
    if (run && run.status === 'running') run.status = status;
    renderFe();
  }

  function start() {
    const input = feSkirtInput(state);
    try { skirtFeSpec(input); } catch (error) { stop(); run = null; renderFe(); setStatus(`The FE needs: ${esc(error.message)}`); return; }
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
      render();
    };
    w.onerror = (event) => { if (run !== mine) return; mine.status = 'error'; mine.error = event.message || 'the background solver failed'; stop('error'); };
    clearInterval(tick);
    tick = setInterval(() => { if (run?.status === 'running') renderFe(); }, 1000);
    next();
    renderFe();
  }

  host.addEventListener('input', (event) => {
    const sel = event.target.closest('[data-sk-insulation]');
    if (sel) { state = withInsulation(state, sel.value); store.set(state); fill(); render(); return; }
    const el = event.target.closest('[data-sk]');
    if (!el) return;
    set(state, el.dataset.sk, el.type === 'text' ? el.value.slice(0, 120) : el.value === '' ? '' : Number(el.value));
    if (el.dataset.sk === 'skirt.K') { state.skirt.insulation = 'TYPED'; $('[data-sk-insulation]').value = 'TYPED'; }
    store.set(state);
    render();
  });
  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'printReport' || act === 'downloadReport') {
      // The FE goes in only when it was run on these inputs.
      const feResults = run?.results.length && run.key === runKey() ? run.results : null;
      reportAction(host.ownerDocument, act, buildSkirtReportHtml(state, { feResults, appVersion: appVersion() }), `${slug(state.title, 'vessel-skirt')}-vessel-skirt-report.html`);
    } else if (act === 'reset') { state = normalizeSkirtCase(DEFAULT_SKIRT_CASE); store.set(state); fill(); render(); }
  });
  fill();
  render();
  return {
    getCase: () => structuredClone(state),
    setCase(c) { state = normalizeSkirtCase(c); store.set(state); fill(); render(); },
    getResult: () => result,
    destroy() { stop(); host.replaceChildren(); },
  };
}
