/**
 * The Vessel skirt tab (Empirical view): the skirt's temperature, its growth, and the thermal stress where it meets
 * the vessel.
 *
 *  - Inputs, each with where its value came from (the CRF workbook's sample, the workbook's K, a placeholder, an
 *    example value the workbook does not give, or typed); a blank is asked for by name. The header, the input card and
 *    the sketch panel are the shared page kit (src/app/ui-kit). The record (skirt-record.js) loads when asked for.
 *  - The hand checks (skirt-hand.js): the workbook's chart method (exact), fin theory (what the chart is), and the
 *    shell-theory estimate of the bending at the skirt's top with a rigid vessel.
 *  - The axisymmetric FE (skirt-fe.js), on request in a Web Worker, a coarse mesh then a finer one: heat conduction,
 *    then the thermal stress of the skirt, the shell's bottom and the 2:1 head. A cross-check: no hand number changes.
 * The case is kept in this browser. Lengths mm, temperatures °C, stresses MPa.
 */
import '../shoe/shoe.css';
import '../convergence/convergence.css';
import { FE_LEVELS, SHOWN_MESHES, convergenceHtml, judgedOf, shownResults } from '../convergence/convergence-view.js';
import { verdictCell } from '../convergence/verdict-chip.js';
import { feOverLimitHtml } from '../convergence/fe-over-limit.js';
import { skirtConvergence } from '../convergence/skirt-series.js';
import '../stress-categories/stress-categories.css';
import { categoriesHtml } from '../stress-categories/category-view.js';
import { skirtCategories, skirtVerdictId } from '../stress-categories/skirt-categories.js';
import { SKIRT_CASE_KEY } from './skirt-lazy.js';
import { DEFAULT_SKIRT_CASE, SKIRT_FIELDS, feSkirtInput, growthWithOwnAlpha, normalizeSkirtCase, runSkirtCase, skirtFeComparison, withSkirtInput } from './skirt-case.js';
import { SKIRT_HAND_LIMITS, finFraction } from './skirt-hand.js';
import { SKIRT_FE_LIMITS } from './skirt-fe.js';
import { skirtFeWaitsFor } from './skirt-needs.js';
import { skirtSketchSvg } from './skirt-sketch.js';
import { esc } from '../ui-kit/fields.js';
import { fillControls, groupHtml, inputStatus, readControl, runNeedsHtml, showFieldStates, showRunNeeds } from '../ui-kit/field-view.js';
import { headerHtml, inputCardHtml, openRecord, recordFileName, showInputStatus, showHtml, sketchPanelHtml } from '../ui-kit/page.js';
import { UNDO_ACTIONS, mountUndo, typedIn } from '../ui-kit/undo.js';

export const SHELL_ESTIMATE_LIMITS = Object.freeze([
  'Thin-shell theory for a long cylinder (Timoshenko), the skirt\'s temperature from the fin profile, uniform through its wall.',
  'The vessel is rigid at the skirt\'s top: no rotation, and its radial growth at the top temperature. The real shell and head rotate and give way, so the FE is lower (about half on the example).',
]);

/** Where the method, K and the 3·S screen come from, as found (2026-12-20). docs/SKIRT.md section 7. */
export const SKIRT_BASIS = Object.freeze([
  'Skirt temperature: a skirt heated at its top and losing heat from its faces is a fin (any heat-transfer text; also the approach suggested on the Eng-Tips forum, thread 199156). The workbook\'s chart is the fin\'s average to RMS 0.0065.',
  'Published profiles: a 1963 paper, "Temperature Gradients in Skirt Supports of Hot Vessels" (ASME, Journal of Engineering for Industry 85(2), p. 219), treats bare, fireproofed and insulated skirts of three thicknesses; it is behind a paywall, so no comparison was made. Its three cases match the workbook\'s three K values, which suggests it as the chart\'s origin; that is not confirmed.',
  'K = 1, 1.7, 2.7: no source found. One online calculator uses the same three insulation choices and K·h/√t, with no source; an online article gives K 1.0 (fire brick) and 1.6 (bare) with a different formula whose units are not stated. In fin terms K stands for √(h_c/k): with steel at about 45 W/m·K, K = 1, 1.7 and 2.7 mean a film of about 2.4, 7 and 18 W/m²·K over both faces, plausible for insulated, fireproofed and bare (an inference, not a source).',
  'The 3·S screen: thermal stress is secondary, never primary (ASME, Criteria of the Code for Design by Analysis in Sections III and VIII Division 2, 1969); primary plus secondary stress is held to 3·S so the junction shakes down (the same document; Moss, Pressure Vessel Design Manual, Table 1-1, 3·S below 2·Fy). ASME VIII-2 Part 5 uses S_PS, the larger of 3·S and 2·Sy, with conditions; that text was not re-read here. Add the primary stresses at the same place for a real check.',
]);

/** A typed limit of the case, or null when it is blank. */
const limitOf = (hand, key) => (hand.case.design[key] === '' ? null : Number(hand.case.design[key]));
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');
const f3 = (v) => (Number.isFinite(v) ? v.toFixed(3) : '—');
const f4 = (v) => (Number.isFinite(v) ? v.toFixed(4) : '—');
const store = {
  get() { try { const v = globalThis.localStorage?.getItem(SKIRT_CASE_KEY); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(value) { try { globalThis.localStorage?.setItem(SKIRT_CASE_KEY, JSON.stringify(value)); } catch { /* storage optional */ } },
};

const CONTROLS = Object.freeze({ prefix: 'skirt', attr: 'data-sk' });

/** The temperature down the skirt: fin theory, the workbook's average, and the FE when it has run. SVG. */
function profileSvg(hand, fe) {
  const W = 420; const H = 220; const L = 48; const R = 12; const T = 12; const B = 34;
  const h = hand.case.skirt.height;
  const Ta = hand.case.design.ambientC;
  const T0 = hand.case.design.topC;
  const x = (d) => L + ((W - L - R) * d) / h;
  const y = (t) => T + ((H - T - B) * (T0 - t)) / (T0 - Ta);
  const fin = Array.from({ length: 51 }, (_, i) => { const d = (h * i) / 50; return `${x(d).toFixed(1)},${y(Ta + finFraction(hand.fin.m, h, d) * (T0 - Ta)).toFixed(1)}`; }).join(' ');
  const feLine = fe ? fe.profile.filter((_, i) => i % 4 === 0).map((p) => `${x(p.x).toFixed(1)},${y(p.tempC).toFixed(1)}`).join(' ') : '';
  const wbY = y(hand.workbook.meanC);
  return `<svg class="skirt__profile" data-role="skirt-profile" viewBox="0 0 ${W} ${H}" role="img" aria-label="Temperature down the skirt" width="100%" style="max-width:${W}px">
    <rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="none" stroke="currentColor" stroke-opacity="0.3"/>
    <text x="${L - 6}" y="${T + 4}" text-anchor="end" font-size="10" fill="currentColor">${f1(T0)}</text>
    <text x="${L - 6}" y="${H - B}" text-anchor="end" font-size="10" fill="currentColor">${f1(Ta)}</text>
    <text x="${L}" y="${H - B + 14}" font-size="10" fill="currentColor">top</text>
    <text x="${W - R}" y="${H - B + 14}" text-anchor="end" font-size="10" fill="currentColor">base, ${f1(h)} mm</text>
    <text x="${(W + L) / 2}" y="${H - 6}" text-anchor="middle" font-size="10" fill="currentColor">depth below the skirt's top · °C</text>
    <line x1="${L}" x2="${W - R}" y1="${wbY.toFixed(1)}" y2="${wbY.toFixed(1)}" stroke="#b26b00" stroke-dasharray="5 3"/>
    <polyline points="${fin}" fill="none" stroke="#2563eb" stroke-width="2"/>
    ${feLine ? `<polyline points="${feLine}" fill="none" stroke="#c2410c" stroke-width="1.5" stroke-dasharray="2 2"/>` : ''}
    </svg>
    <p class="wrc__help">Blue: fin theory. Dashed orange line: the workbook's average T' (${f1(hand.workbook.meanC)} °C).${fe ? ' Red dots: the FE at mid-wall.' : ''}</p>`;
}

/** The junction region coloured by temperature (FE). SVG. */
function junctionSvg(fe) {
  const d = fe.drawing;
  const g = fe.geometry;
  const span = Math.max(8 * Math.max(g.Rso - g.Ri, g.w), 120);
  const r0 = g.Ri - span * 0.4; const r1 = g.Rso + span * 0.25; const z0 = -g.w - span * 0.9; const z1 = span * 0.5;
  const W = 300; const H = (W * (z1 - z0)) / (r1 - r0);
  const px = (r) => ((r - r0) / (r1 - r0)) * W;
  const py = (z) => ((z1 - z) / (z1 - z0)) * H;
  const tMin = Math.min(...d.T); const tMax = Math.max(...d.T);
  const colour = (t) => { const s = (t - tMin) / Math.max(tMax - tMin, 1e-9); return `hsl(${(240 - 240 * s).toFixed(0)} 80% 50%)`; };
  const polys = d.elements.map((ids) => {
    const xs = ids.map((i) => d.r[i]); const zs = ids.map((i) => d.z[i]);
    if (Math.max(...xs) < r0 || Math.min(...xs) > r1 || Math.max(...zs) < z0 || Math.min(...zs) > z1) return '';
    const t = ids.reduce((a, i) => a + d.T[i], 0) / 4;
    return `<polygon points="${ids.map((i) => `${px(d.r[i]).toFixed(1)},${py(d.z[i]).toFixed(1)}`).join(' ')}" fill="${colour(t)}" stroke="#0003" stroke-width="0.3"/>`;
  }).join('');
  return `<svg data-role="skirt-junction" viewBox="0 0 ${W} ${H.toFixed(0)}" width="100%" style="max-width:${W}px" role="img" aria-label="Temperature at the junction, FE"><defs><clipPath id="skirt-clip"><rect width="${W}" height="${H.toFixed(0)}"/></clipPath></defs><g clip-path="url(#skirt-clip)">${polys}</g></svg>
    <p class="wrc__help">The junction in section (vessel axis to the left), coloured from ${f1(tMin)} °C (blue) to ${f1(tMax)} °C (red). Shell above, 2:1 head curving away to the left, skirt below.</p>`;
}

/** Mounts the tab in `host`. Returns { getCase, setCase, getResult, destroy }. */
export function mountSkirtCalculator(host, { worker: makeWorker } = {}) {
  const startWorker = makeWorker ?? (() => new Worker(new URL('./skirt-worker.js', import.meta.url), { type: 'module' }));
  host.classList.add('wrc', 'kit', 'skirt');
  host.innerHTML = `
    ${headerHtml({
    title: 'Vessel skirt temperature and junction stress',
    basis: 'The CRF workbook\'s check, fin and shell theory, axisymmetric FE. Lengths mm, temperatures °C, stresses MPa.',
    actions: [...UNDO_ACTIONS, { act: 'printRecord', label: 'Print record' }, { act: 'downloadRecord', label: 'Download record' }, { act: 'reset', label: 'Start again from the example' }],
  })}
    <div class="wrc__body">
      ${inputCardHtml({ label: 'Vessel skirt inputs', body: [
    groupHtml('Temperatures', SKIRT_FIELDS.design, CONTROLS),
    groupHtml('Skirt', SKIRT_FIELDS.skirt, CONTROLS),
    groupHtml('Material', SKIRT_FIELDS.material, CONTROLS),
    groupHtml('Vessel and attachment (FE)', SKIRT_FIELDS.vessel, CONTROLS),
  ].join('') })}
      <div class="kit__main">
      ${sketchPanelHtml({ caption: 'With the case\'s own dimensions; not to scale' })}
      <div class="wrc__results" aria-live="polite">
        <div data-slot="verdict"></div>
        <div data-slot="fe-over"></div>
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
          <label><input type="checkbox" data-fe="finer" checked> Then two finer meshes, to judge whether each number has converged</label>
        </div>
        ${runNeedsHtml('skirt-fe-needs')}
        <div data-role="skirt-fe-status" aria-live="polite"></div>
        <div data-role="skirt-fe-stale" hidden><p class="wrc__help"><strong>The inputs have changed since this run.</strong> Run it again.</p></div>
        <div data-slot="fe-results"></div>
        <details class="wrc__limits"><summary>Limits of the FE</summary><ol data-role="fe-limits">${SKIRT_FE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <details class="wrc__limits"><summary>Where the method, K and the 3·S screen come from</summary><ol data-role="skirt-basis">${SKIRT_BASIS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
      </div>
      </div>
    </div>`;
  const $ = (sel) => host.querySelector(sel);
  let state = normalizeSkirtCase(store.get() ?? DEFAULT_SKIRT_CASE);
  let result = null;
  let undo = null;
  let run = null;
  let tick = null;

  const fill = () => fillControls(host, CONTROLS.attr, state);

  function render() {
    result = runSkirtCase(state);
    showFieldStates(host, result.states);
    showInputStatus(host, inputStatus(result.missing, result.states));
    $('[data-slot="sketch"]').innerHTML = skirtSketchSvg(state);
    if (!result.ok) {
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict shoe__verdict--bad" data-role="skirt-verdict">Not calculated: ${result.reasons.map(esc).join(' ')}</div>`;
      $('[data-slot="hand"]').innerHTML = '';
      $('[data-slot="profile"]').innerHTML = '';
      $('[data-slot="shell"]').innerHTML = '';
    } else {
      const { workbook: w, fin, shell } = result;
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict shoe__verdict--ok" data-role="skirt-verdict">The skirt's average temperature is <strong>${f1(w.meanC)} °C</strong> by the workbook (fin theory ${f1(fin.meanC)} °C), so it grows <strong>${f3(w.growthMm)} mm</strong> over its ${f1(result.case.skirt.height)} mm.${shell ? ` With a rigid vessel, shell theory puts the axial bending at its top at up to ${f1(shell.topBending)} MPa${shell.screen ? `, ${f2(shell.screen.ratio)} × 3·S (thermal range only)` : ''}.` : ''}${w.beyondChart ? ' K·h/√t is past the end of the workbook\'s chart, so F is held at its last value.' : ''}</div>`;
      $('[data-slot="hand"]').innerHTML = `
        <table class="wrc__table" data-role="skirt-hand-table"><thead><tr><th>Method</th><th>K·h/√t</th><th>F</th><th>Average T'</th><th>Growth</th></tr></thead><tbody>
        <tr><td>The workbook (its chart, F rounded to 3 decimals)</td><td>${f2(w.chartParameter)}</td><td>${f4(w.F)}</td><td>${f2(w.meanC)} °C</td><td>${f3(w.growthMm)} mm</td></tr>
        <tr><td>Fin theory: F = tanh(mh)/mh, mh = 0.444·K·h/√t</td><td>${f2(w.chartParameter)}</td><td>${f4(fin.F)}</td><td>${f2(fin.meanC)} °C</td><td>${f3(fin.growthMm)} mm</td></tr>
        </tbody></table>
        <p class="wrc__help">K·h/√t with h in ft and t in in, as the workbook's chart. T' = Ta + F·(T − Ta); growth = h·α·(T' − Ta). Fin: θ(x)/θ0 = cosh(m(h − x))/cosh(mh), m = ${f4(fin.m * 1000)} per metre; it is the chart to within 0.03 in F (RMS 0.0065). ΔT = ${f1(w.deltaF)} °F, ΔT' = ${f2(w.deltaPrimeF)} °F.</p>`;
      $('[data-slot="profile"]').innerHTML = profileSvg(result, run?.results.at(-1) ?? null);
      $('[data-slot="shell"]').innerHTML = shell
        ? `<table class="wrc__table" data-role="skirt-shell-table"><thead><tr><th>At the skirt's top</th><th>MPa</th></tr></thead><tbody>
          <tr><td>Axial bending, outside surface (rigid vessel)</td><td>${f1(shell.topBending)}</td></tr>
          <tr><td>Hoop (Poisson part of the bending)</td><td>${f1(shell.topHoop)}</td></tr>
          ${shell.screen ? `<tr data-role="skirt-shell-screen"><td>Against ${esc(result.rangeWords)} = ${f1(shell.screen.limit)} (thermal range only)</td><td>${f2(shell.screen.ratio)} × ${esc(result.rangeWords)}: ${shell.screen.pass ? 'within' : 'over'}</td></tr>` : ''}</tbody></table>
          <p class="wrc__help">Mean radius ${f1(shell.radius)} mm; β = ${f4(shell.beta)} /mm, so the bending dies out within about ${f1(Math.PI / shell.beta)} mm.${shell.semiInfinite ? '' : ' The skirt is short (β·h below 3): the long-cylinder formula is rough.'}</p>`
        : `<p class="wrc__help" data-role="skirt-shell-refused">${result.shellReasons.map(esc).join(' ')}</p>`;
    }
    renderFe();
  }

  const runKey = () => JSON.stringify([feSkirtInput(state), state.material.alpha]);
  const setStatus = (text) => { $('[data-role="skirt-fe-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };

  function renderFe() {
    const running = run?.status === 'running';
    $('[data-role="skirt-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());
    showRunNeeds($('[data-act="feRun"]'), $('[data-role="skirt-fe-needs"]'), { running, problems: skirtFeWaitsFor(state, result) });
    $('[data-act="feStop"]').hidden = !running;
    const out = $('[data-slot="fe-results"]');
    const showOver = (html) => showHtml($('[data-slot="fe-over"]'), html);
    if (!run) { showOver(''); setStatus(''); out.innerHTML = ''; return; }
    const secs = Math.round((Date.now() - run.started) / 1000);
    if (running) setStatus(`Solving mesh ${run.results.length + 1} of ${run.levels.length}… ${secs} s (the page stays usable).`);
    else if (run.status === 'error') setStatus(run.results.length ? `Mesh ${run.results.length + 1} could not be solved (${esc(run.error)}): the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : `The FE could not run: ${esc(run.error)}`);
    else if (run.status === 'stopped') setStatus(run.results.length ? `Stopped after mesh ${run.results.length}: the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : 'Stopped.');
    else setStatus(`Done in ${secs} s.`);
    if (!run.results.length) { showOver(''); out.innerHTML = ''; return; }
    const hand = runSkirtCase(run.state);
    if (!hand.ok) { out.innerHTML = ''; return; }
    const c = skirtFeComparison(shownResults(run.results), hand);
    const judging = running && run.levels.length > 2;
    const study = skirtConvergence(run.results);
    const verdict = (id) => verdictCell(judgedOf(study, id), { judging });
    if (run.key === runKey()) {
      // The limit is the case's own as it stands now: the FE does not depend on it.
      const now = skirtFeComparison(shownResults(run.results), result?.ok ? result : hand);
      showOver(feOverLimitHtml({
        role: 'skirt', check: 'the shell estimate', passes: Boolean(result?.shell?.screen?.pass), judging,
        findings: now.screen && !now.screen.pass ? [{ what: 'Thermal range, linearised membrane + bending', ...now.screen, judged: judgedOf(study, 'screen') }] : [],
      }));
    } else showOver('');
    out.innerHTML = `<p class="wrc__help" data-role="skirt-fe-mesh">Mesh: ${run.results.map((x) => `${x.elements.toLocaleString('en')} elements (${x.geometry.nT} through each wall)`).join(', then ')}. Heat balance ${c.last.heat.balance.toExponential(1)}. MPa, °C, mm.</p>
      <table class="wrc__table" data-role="skirt-fe-table"><thead><tr><th>Result</th><th>FE</th><th>Workbook</th><th>Fin theory</th><th>Convergence</th></tr></thead><tbody>
      <tr><td>Skirt's top, mid-wall</td><td>${f1(c.skirtTopC)} °C</td><td>${f1(hand.case.design.topC)} °C (assumed)</td><td>${f1(hand.case.design.topC)} °C (assumed)</td>${verdict('top-c')}</tr>
      <tr><td>F (average fraction of T − Ta)</td><td>${f4(c.F.fe)}</td><td>${f4(c.F.workbook)}</td><td>${f4(c.F.fin)}</td>${verdict('F')}</tr>
      <tr><td>Average temperature T'</td><td>${f2(c.meanC.fe)} °C</td><td>${f2(c.meanC.workbook)} °C</td><td>${f2(c.meanC.fin)} °C</td>${verdict('mean-c')}</tr>
      <tr><td>Growth of the skirt</td><td>${f3(c.growth.fe)} mm</td><td>${f3(c.growth.workbook)} mm</td><td>${f3(c.growth.fin)} mm</td>${verdict('growth')}</tr>
      </tbody></table>
      <table class="wrc__table" data-role="skirt-fe-stress"><thead><tr><th>Thermal stress in the skirt</th><th>FE</th><th>Shell estimate (rigid vessel)</th><th>Convergence</th></tr></thead><tbody>
      <tr><td>Axial bending, linearised across the wall at the skirt's top</td><td>${f1(c.top.axialBending)}</td><td>${f1(c.shellTopBending)}</td>${verdict('top-bending')}</tr>
      <tr><td>Membrane + bending stress intensity, half a wall below the top</td><td>${f1(c.half.mb)}</td><td>—</td>${verdict('half')}</tr>
      <tr><td>Highest stress intensity in the skirt (at a sharp corner: grows with the mesh)</td><td>${f1(c.peak.skirt)}</td><td>—</td>${verdict('peak-skirt')}</tr>
      ${c.screen ? `<tr data-role="skirt-fe-screen"><td>Thermal range screen: the larger of the two linearised intensities ÷ ${esc(hand.rangeWords)} (${f1(c.screen.limit)})</td><td>${f2(c.screen.ratio)}: ${c.screen.pass ? 'within' : 'over'}</td><td>${hand.shell?.screen ? f2(hand.shell.screen.ratio) : '—'}</td>${verdict('screen')}</tr>` : ''}
      ${[['shell', c.peak.shell], ['ring', c.peak.ring], ['head', c.peak.head]].map(([part, v]) => `<tr><td>Highest in the ${part}</td><td>${f1(v)}</td><td>—</td>${verdict(`peak-${part}`)}</tr>`).join('')}
      </tbody></table>
      <p class="wrc__help">Thermal (secondary) stress only. The linearised numbers are the ones to compare with a range limit; the corner peak is not converged by nature. FE ÷ shell estimate at the top: ${f2(c.top.axialBending / c.shellTopBending)}.</p>
      ${categoriesHtml(skirtCategories(c.last, limitOf(hand, 'S'), limitOf(hand, 'Sps')), { verdictOf: () => judgedOf(study, skirtVerdictId()), judging })}
      ${convergenceHtml(study, { judging })}
      ${junctionSvg(c.last)}`;
  }

  function stop(status = 'stopped') {
    clearInterval(tick);
    if (run?.worker) { run.worker.terminate(); run.worker = null; }
    if (run && run.status === 'running') run.status = status;
    renderFe();
  }

  function start() {
    const input = feSkirtInput(state);
    const problems = skirtFeWaitsFor(state, result);
    if (problems.length) { stop(); run = null; renderFe(); setStatus(`The FE needs: ${problems.map(esc).join(' ')}`); return; }
    if (run?.worker) run.worker.terminate();
    let w;
    try { w = startWorker(); } catch (error) { run = null; renderFe(); setStatus(`Could not start the background solver: ${esc(error.message)}`); return; }
    run = { key: runKey(), state: structuredClone(state), levels: $('[data-fe="finer"]').checked ? [...FE_LEVELS] : [0], results: [], started: Date.now(), status: 'running', worker: w };
    const mine = run;
    const next = () => w.postMessage({ input, level: mine.levels[mine.results.length] });
    w.onmessage = (event) => {
      if (run !== mine) return;
      if (!event.data.ok) { mine.status = 'error'; mine.error = event.data.error; stop('error'); return; }
      mine.results.push(growthWithOwnAlpha(event.data.result, mine.state));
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

  /** Puts a case on the page and saves it. */
  function show(next) { state = next; store.set(state); fill(); render(); }
  /** The same, as a step that Undo takes back; the typing in one box (its name is the key) is one step. */
  function commit(next, key = null) { show(next); undo.record(state, key); }

  host.addEventListener('input', (event) => {
    const el = event.target.closest('[data-sk]');
    if (!el) return;
    commit(withSkirtInput(state, el.dataset.sk, readControl(el)), typedIn(el) ? el.dataset.sk : null);
  });
  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'printRecord' || act === 'downloadRecord') record(act === 'printRecord');
    else if (act === 'reset') commit(normalizeSkirtCase(DEFAULT_SKIRT_CASE));
  });
  function record(print) {
    const build = () => import('./skirt-record.js').then((m) => m.buildSkirtRecordHtml(state, { shellLimits: SHELL_ESTIMATE_LIMITS, basis: SKIRT_BASIS, appVersion: typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '' }));
    openRecord(host.ownerDocument, { print, fileName: recordFileName(state.title, 'skirt'), build })
      .catch((error) => showInputStatus(host, { state: 'required', text: `Could not make the record: ${error?.message ?? error}` }));
  }

  fill();
  render();
  undo = mountUndo(host, { attr: CONTROLS.attr, start: state, show });
  return {
    getCase: () => structuredClone(state),
    setCase(c) { commit(normalizeSkirtCase(c)); },
    getResult: () => result,
    destroy() { stop(); host.replaceChildren(); },
  };
}
