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
 *  - Roadmap R5.2 (docs/BARE-PIPE-RECORD.md): "Input required" names a blank input; the sketch (barepipe-sketch.js);
 *    the validation record with its benchmark cases, to print or download (barepipe-record.js, loaded on first use).
 * The case is kept in this browser and saved in the project file. Lengths mm, forces N, stresses MPa.
 */
import '../shoe/shoe.css';
import '../convergence/convergence.css';
import { FE_LEVELS, SHOWN_MESHES, convergenceHtml, judgedOf, shownResults } from '../convergence/convergence-view.js';
import { verdictCell } from '../convergence/verdict-chip.js';
import { barePipeConvergence } from '../convergence/barepipe-series.js';
import { BARE_PIPE_CASE_KEY } from './barepipe-lazy.js';
import { BARE_PIPE_FIELDS, DEFAULT_BARE_PIPE_CASE, SOURCE_WORDS, barePipeFeComparison, feBarePipeInput, normalizeBarePipeCase, runBarePipeCase, withTableValues } from './barepipe-case.js';
import { barePipeSketchSvg } from './barepipe-sketch.js';
import { BARE_PIPE_HAND_LIMITS, KELLOGG_RADIAL_FACTOR, WORKBOOK_ALLOWABLE_FACTOR, WORKBOOK_CONSTANT, tableRow } from './barepipe-hand.js';
import { BARE_PIPE_FE_LIMITS, BARE_PIPE_FE_SIDE_DIAMETERS, barePipeFeProblems } from './barepipe-fe.js';

export const SHELL_THEORY_LIMITS = Object.freeze([
  'Thin-shell theory (Morley\'s form of Donnell\'s equation), linear elastic, steel E 200,000 MPa and Poisson\'s ratio 0.3: the method behind WRC 107\'s radial-load curves (Bijlaard), here summed directly for the bearing\'s own size.',
  `The same pipe as the FE: the wall less tolerance and corrosion, mean radius, ends held round ${BARE_PIPE_FE_SIDE_DIAMETERS} outside diameters from the bearing; the pipe's beam bending between them taken away.`,
  'An even pressure on the footprint; one wall all round, so not used with a pad.',
  'Checked against published values: the pinched cylinder (within 0.1 %), a load all round a long pipe (0.2 %), and WRC 537\'s curves for a square patch (1 to 3 % round the pipe, 4 to 5 % along it, on a pipe 8 radii long). docs/BARE-PIPE.md.',
]);

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');
const f3 = (v) => (Number.isFinite(v) ? v.toFixed(3) : '—');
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
    <div class="wrc__bar"><strong>Bare pipe on a bearing (shell indentation)</strong><span class="wrc__spacer"></span><button type="button" data-act="printRecord">Print record</button><button type="button" data-act="downloadRecord">Download record</button><button type="button" data-act="table">Fill R and W from the table for this size</button><button type="button" data-act="reset">Start again from the example</button></div>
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
        <details class="wrc__limits" open><summary>Sketch (not to scale)</summary><div data-slot="sketch"></div></details>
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
          <label><input type="checkbox" data-fe="finer" checked> Then two finer meshes, to judge whether each number has converged</label>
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
    const { hand: h, shell, sources } = result;
    for (const el of host.querySelectorAll('[data-source]')) el.textContent = `Source: ${SOURCE_WORDS[sources[el.dataset.source]] ?? '—'}`;
    $('[data-slot="sketch"]').innerHTML = barePipeSketchSvg(state);
    if (result.status === 'INPUT_REQUIRED') {
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict shoe__verdict--bad" data-role="barepipe-verdict"><strong>Input required:</strong> ${result.missing.map(esc).join(', ')}. Nothing is filled in for you.</div>`;
      $('[data-slot="hand"]').innerHTML = '';
    } else if (!h.ok) {
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict shoe__verdict--bad" data-role="barepipe-verdict">Not calculated: ${h.reasons.map(esc).join(' ')}</div>`;
      $('[data-slot="hand"]').innerHTML = '';
    } else {
      const shellWords = shell.ok
        ? ` Shell theory gives ${f1(shell.governing.intensity)} MPa at the ${shell.governing.id === 'CENTRE' ? 'bearing\'s centre' : 'bearing\'s end'} (${f1(shell.governing.intensity / h.S)} times S), mostly bending round the pipe, which the workbook's formula does not include.`
        : '';
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict ${h.pass ? 'shoe__verdict--ok' : 'shoe__verdict--bad'}" data-role="barepipe-verdict"><strong>${h.pass ? 'Passes' : 'Fails'}</strong> the workbook check: S ${f2(h.S)} MPa against ${WORKBOOK_ALLOWABLE_FACTOR} × Sh = ${f2(h.allowable)} MPa (ratio ${f2(h.ratio)}).${shellWords}</div>`;
      $('[data-slot="hand"]').innerHTML = `
        <table class="wrc__table" data-role="hand-table"><thead><tr><th>Line</th><th>t</th><th>f</th><th>S</th><th>Allowable</th><th>Ratio</th></tr></thead><tbody>
        <tr><td>The workbook: S = ${WORKBOOK_CONSTANT} f √R / t^1.5</td><td>${f2(h.t)}</td><td>${f3(h.f)}</td><td>${f2(h.S)}</td><td>${f2(h.allowable)}</td><td>${f2(h.ratio)}</td></tr>
        <tr><td>With Kellogg's ${KELLOGG_RADIAL_FACTOR} on a radial line load (comparison only)</td><td>${f2(h.t)}</td><td>${f3(h.f)}</td><td>${f2(h.kellogg.S)}</td><td>${f2(h.allowable)}</td><td>${f2(h.kellogg.ratio)}</td></tr>
        </tbody></table>
        <p class="wrc__help">f = F / 2(L + W), N/mm; t = wall less tolerance and corrosion, plus the pad less its tolerance (mm); R = ${f2(h.R)} mm the outside radius. ${WORKBOOK_CONSTANT} is the long-cylinder ring-load constant 1.5 / [3(1 − ν²)]^¼ = ${f3(h.ringConstant)} at ν 0.3 (Kellogg 3810 p. 1). MPa.</p>`;
    }
    $('[data-slot="shell"]').innerHTML = shell.ok
      ? `<table class="wrc__table" data-role="shell-table"><thead><tr><th>Where</th><th>Round, outside</th><th>Along, outside</th><th>Round, inside</th><th>Along, inside</th><th>Stress intensity</th><th>Deflection</th></tr></thead><tbody>
        ${shell.rows.map((r) => `<tr><td>${esc(r.label)}</td><td>${f1(r.out.h)}</td><td>${f1(r.out.x)}</td><td>${f1(r.in.h)}</td><td>${f1(r.in.x)}</td><td>${f1(r.intensity)}</td><td>${f3(r.deflection)} mm</td></tr>`).join('')}
        </tbody></table>
        <p class="wrc__help">Bijlaard's double series, ${shell.terms.m} × ${shell.terms.n} terms, on the pipe the FE uses (mean radius ${f1(shell.spec.Rm)} mm, wall ${f2(shell.spec.T)} mm, ${f1(shell.spec.Lp)} mm long). Signs: + tension. Not a code check: the workbook's limit is for its own S.${h.ok ? ` Stress intensity ÷ workbook S: ${f2(shell.governing.intensity / h.S)}.` : ''} MPa.</p>`
      : `<p class="wrc__help" data-role="shell-refused">${(shell.reasons ?? []).map(esc).join(' ')}</p>`;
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
    else if (run.status === 'error') setStatus(run.results.length ? `Mesh ${run.results.length + 1} could not be solved (${esc(run.error)}): the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : `The shell FE could not run: ${esc(run.error)}`);
    else if (run.status === 'stopped') setStatus(run.results.length ? `Stopped after mesh ${run.results.length}: the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : 'Stopped.');
    else setStatus(`Done in ${secs} s.`);
    if (!run.results.length) { out.innerHTML = ''; return; }
    const r = runBarePipeCase(run.state);
    const shown = shownResults(run.results);
    const cmp = barePipeFeComparison(shown, r.hand, r.shell);
    const last = shown.at(-1);
    const judging = running && run.levels.length > 2;
    const study = barePipeConvergence(run.results);
    const verdict = (id) => verdictCell(judgedOf(study, id), { judging });
    const p = cmp.peak;
    const where = `${f1(p.along)} mm along and ${f1(p.around)} mm round the pipe from the bearing's centre, ${p.surface}${p.onPad ? ', on the pad' : ''}`;
    const pb = cmp.peakBeyondPad;
    out.innerHTML = `<p class="wrc__help" data-role="barepipe-fe-mesh">Mesh: ${run.results.map((x) => `${x.mesh.unknowns.toLocaleString('en')} unknowns`).join(', then ')}. Pipe ${f1(last.geometry.Lp)} mm long, mean radius ${f1(last.geometry.Rm)} mm, wall ${f2(last.geometry.T)} mm. MPa.</p>
      <table class="wrc__table" data-role="barepipe-fe-table"><thead><tr><th>Result</th><th>Shell FE</th><th>÷ workbook S</th><th>÷ shell theory</th><th>Convergence</th></tr></thead><tbody>
      <tr><td>Highest stress intensity (${esc(where)})</td><td>${f1(p.intensity)}</td><td>${f2(cmp.overWorkbook)}</td><td>${f2(cmp.overSeries)}</td>${verdict('peak')}</tr>
      ${pb ? `<tr><td>Highest beyond the pad (${f1(pb.along)} mm along, ${f1(pb.around)} mm round, ${pb.surface})</td><td>${f1(pb.intensity)}</td><td>—</td><td>—</td>${verdict('beyond-pad')}</tr>` : ''}
      </tbody></table>
      <table class="wrc__table" data-role="barepipe-fe-centre"><thead><tr><th>At the bearing's centre</th><th>Round</th><th>Convergence</th><th>Along (beam taken away)</th><th>Convergence</th></tr></thead><tbody>
      <tr><td>Outside</td><td>${f1(cmp.centre.out.h)}</td>${verdict('out-h')}<td>${f1(cmp.centre.out.x)}</td>${verdict('out-x')}</tr>
      <tr><td>Inside</td><td>${f1(cmp.centre.in.h)}</td>${verdict('in-h')}<td>${f1(cmp.centre.in.x)}</td>${verdict('in-x')}</tr>
      </tbody></table>
      <p class="wrc__help">At the highest point: membrane round ${f1(p.membrane.h)}, along ${f1(p.membrane.x)}; bending round ${f1(p.bending.h)}, along ${f1(p.bending.x)}. Deflection under the bearing ${f3(cmp.centre.inwardDeflection)} mm. On the benchmarks this FE reads 2 to 16 % below shell theory (docs/BARE-PIPE.md); the workbook's limit, ${f2(cmp.allowable)} MPa, is for its own S.</p>
      ${convergenceHtml(study, { judging })}`;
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
    run = { key: runKey(), state: structuredClone(state), levels: $('[data-fe="finer"]').checked ? [...FE_LEVELS] : [0], results: [], started: Date.now(), status: 'running', worker: w };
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
    set(state, el.dataset.bp, el.type === 'checkbox' ? el.checked : el.value === '' ? '' : Number(el.value));
    store.set(state);
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
    $('[data-act="table"]').disabled = !tableRow(state.pipe.nps);
    render();
  });
  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'table') { state = withTableValues(state); store.set(state); fill(); render(); }
    else if (act === 'printRecord' || act === 'downloadRecord') openRecord(act === 'printRecord');
    else if (act === 'reset') { state = normalizeBarePipeCase(DEFAULT_BARE_PIPE_CASE); store.set(state); fill(); render(); }
  });
  /** The record: the code loads on first use; a print window opens inside the click so a popup blocker allows it. */
  function openRecord(print) {
    const doc = host.ownerDocument;
    const win = print ? doc.defaultView.open('', '_blank') : null;
    const name = `${(state.title || 'bare-pipe').toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '') || 'bare-pipe'}-bare-pipe-record.html`;
    import('./barepipe-record.js').then(({ buildBarePipeRecordHtml }) => {
      const html = buildBarePipeRecordHtml(state, { appVersion: typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '' });
      if (win) { win.document.open(); win.document.write(html); win.document.close(); win.focus(); setTimeout(() => win.print(), 250); return; }
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      const a = doc.createElement('a');
      a.href = url; a.download = name;
      doc.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  fill();
  render();
  return {
    getCase: () => structuredClone(state),
    setCase(c) { state = normalizeBarePipeCase(c); store.set(state); fill(); render(); },
    getResult: () => result,
    destroy() { stop(); host.replaceChildren(); },
  };
}
