/**
 * The Pipe trunnion tab (Empirical view): one trunnion on a pipe, one load case.
 *
 *  - Inputs, each with where its value came from: the engineering database (src/data) for the pipe, trunnion and
 *    material chosen, the CRF workbook's example, or typed; an override and a blank are marked. The header, the input
 *    card and the sketch panel are the shared page kit (src/app/ui-kit).
 *  - Hand checks: Kellogg at the trunnion weld and at the pad's edge, and the trunnion's own stress
 *    (trunnion-kellogg.js); WRC 537 for the same trunnion where it applies (β up to 0.5, γ 5 to 300), with its reason
 *    where it does not.
 *  - The limits of each method, numbered, on the page; the verdict says which checks it rests on.
 *  - The shell FE (trunnion-fe.js), run on request in a Web Worker, three meshes (the second shown, the third to
 *    judge convergence, roadmap 1.1), beside Kellogg (no
 *    pressure) and beside WRC 537. A cross-check: no hand number changes. Past β 0.5 it is the only shell-stress check.
 *  - How much the weld matters (trunnion-joint-panel.js), on request: the FE with two joints, side by side.
 *  - Roadmap R5.1 (docs/TRUNNION-RECORD.md): a blank required input says "Input required" and names it; the weld at
 *    the pipe (trunnion-weld.js) when a leg is typed; the sketch (trunnion-sketch.js); the validation record, every
 *    step with its source and the benchmark cases, to print or download (trunnion-record.js, loaded on first use).
 * The case is kept in this browser and saved in the project file. Lengths mm, forces N, moments N·m, pressure and
 * stresses MPa.
 */
import '../shoe/shoe.css';
import '../convergence/convergence.css';
import '../stress-categories/stress-categories.css';
import { TRUNNION_CASE_KEY } from './trunnion-lazy.js';
import { DEFAULT_TRUNNION_CASE, TRUNNION_FIELDS, normalizeTrunnionCase, runTrunnionCase, trunnionScheduleOptions, withTrunnionInput } from './trunnion-case.js';
import { MODELLER_URL, takeArrival } from '../modeller/tab-arrival.js';
import { KELLOGG_ALLOWABLE_CAP, TRUNNION_HAND_LIMITS } from './trunnion-kellogg.js';
import { esc } from '../ui-kit/fields.js';
import { fillControls, groupHtml, inputStatus, readControl, runNeedsHtml, setOptions, showFieldStates, showRunNeeds } from '../ui-kit/field-view.js';
import { headerHtml, inputCardHtml, openRecord, recordFileName, showInputStatus, showHtml, sketchPanelHtml } from '../ui-kit/page.js';
import { UNDO_ACTIONS, mountUndo, typedIn } from '../ui-kit/undo.js';
import { TRUNNION_FE_LIMITS, TRUNNION_FE_MAX_RATIO } from './trunnion-fe.js';
import { feTrunnionInput, feWaitsFor, noGoverningWords, trunnionFeComparison } from './trunnion-compare.js';
import { mountTrunnionJoint } from './trunnion-joint-panel.js';
import { trunnionSketchSvg } from './trunnion-sketch.js';
import { FE_LEVELS, SHOWN_MESHES, convergenceHtml, judgedOf, shownResults } from '../convergence/convergence-view.js';
import { verdictCell } from '../convergence/verdict-chip.js';
import { categoriesOver, feOverLimitHtml } from '../convergence/fe-over-limit.js';
import { trunnionConvergence } from '../convergence/trunnion-series.js';
import { toeVerdictId } from '../convergence/series.js';
import { categoriesHtml } from '../stress-categories/category-view.js';
import { trunnionCategories } from '../stress-categories/trunnion-categories.js';
import { loadStateHtml, mountFatigue } from '../fatigue/fatigue-card.js';
import { trunnionNotRead } from '../fatigue/not-read.js';
import { TRUNNION_STATE_LOADS, trunnionFatigueData } from './trunnion-fatigue.js';

const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');
const store = {
  get() { try { const v = globalThis.localStorage?.getItem(TRUNNION_CASE_KEY); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(value) { try { globalThis.localStorage?.setItem(TRUNNION_CASE_KEY, JSON.stringify(value)); } catch { /* storage optional */ } },
};

const CONTROLS = Object.freeze({ prefix: 'trunnion', attr: 'data-tk' });

/** The weld check's result on the tab. */
function weldHtml(w) {
  if (w.legOnly) return '<p class="wrc__help" data-role="trunnion-weld">Not checked: the leg is typed, and none of the three limits. Type them to check the ring of weld at the pipe. The two-joint comparison and the fatigue screen need only the leg.</p>';
  if (!w.asked) return '<p class="wrc__help" data-role="trunnion-weld">Not checked: type a fillet weld leg (and its three limits) to check the ring of weld at the pipe.</p>';
  if (!w.ok) return `<p class="wrc__help" data-role="trunnion-weld"><strong>${w.missing.length ? 'Input required:' : 'Not checked:'}</strong> ${esc(w.missing.length ? w.missing.join(', ') : (w.reasons ?? []).join(' '))}.</p>`;
  const r = w.ring;
  return `<table class="wrc__table" data-role="trunnion-weld"><thead><tr><th>Stress</th><th>Value</th><th>Limit</th><th>Ratio</th></tr></thead><tbody>
    <tr><td>Normal σ = M/Z + |FA|/A</td><td>${f1(w.stresses.normal)}</td><td>${f1(w.stresses.normal / w.ratios.normal)}</td><td>${f2(w.ratios.normal)}</td></tr>
    <tr><td>Shear τ = V/A + |MT| r/J</td><td>${f1(w.stresses.shear)}</td><td>${f1(w.stresses.shear / w.ratios.shear)}</td><td>${f2(w.ratios.shear)}</td></tr>
    <tr><td>Combined √(σ² + 3τ²)</td><td>${f1(w.stresses.equivalent)}</td><td>${f1(w.stresses.equivalent / w.ratios.equivalent)}</td><td>${f2(w.ratios.equivalent)}</td></tr>
    </tbody></table>
    <p class="wrc__help">A ring of fillet weld on the trunnion's outside diameter (${f1(r.Dw)} mm), throat a = s/√2 = ${f2(r.a)} mm: A ${f1(r.A)} mm², Z ${f1(r.Z)} mm³ (the owner's TRN-001 hand calcs). M ${f1(w.M / 1000)} N·m, V ${f1(w.V)} N. ${w.pass ? 'Passes' : '<strong>Fails</strong>'} against the limits typed. MPa.</p>`;
}

/** Mounts the tab in `host`. Returns { getCase, setCase, getResult, destroy }. */
export function mountTrunnionCalculator(host, { worker: makeWorker } = {}) {
  const startWorker = makeWorker ?? (() => new Worker(new URL('./trunnion-worker.js', import.meta.url), { type: 'module' }));
  host.classList.add('wrc', 'kit', 'trunnion');
  host.innerHTML = `
    ${headerHtml({
    title: 'Pipe trunnion (dummy leg)',
    basis: 'Local stress in the pipe by Kellogg 3810, WRC 537 where it applies, weld ring, shell FE. Lengths mm, forces N, stresses MPa.',
    actions: [...UNDO_ACTIONS, { act: 'printRecord', label: 'Print record' }, { act: 'downloadRecord', label: 'Download record' }, { act: 'openModeller', label: 'Open in modeller', title: 'Build this trunnion in 3D on its pipe in the Local modeller. It replaces the model there; Undo there brings that model back.' }, { act: 'reset', label: 'Start again from the example' }],
  })}
    <div class="wrc__body">
      ${inputCardHtml({ label: 'Trunnion inputs', body: [
    groupHtml('Pipe', TRUNNION_FIELDS.pipe, CONTROLS),
    groupHtml('Trunnion', TRUNNION_FIELDS.trunnion, CONTROLS),
    groupHtml('Pad', TRUNNION_FIELDS.pad, CONTROLS, { role: 'pad-fields', before: '<label class="wrc__helptoggle"><input type="checkbox" data-tk="pad.on"> The trunnion sits on a pad</label>' }),
    groupHtml('Pressure and allowable', TRUNNION_FIELDS.design, CONTROLS, { after: `<label class="wrc__helptoggle"><input type="checkbox" data-tk="design.cap"> Hold the pipe allowable to Kellogg's 30,000 psi (${KELLOGG_ALLOWABLE_CAP} MPa)</label>
          <label class="wrc__helptoggle"><input type="checkbox" data-tk="design.thermal"> Thermal case (Kellogg drops the 1.5 on fC)</label>` }),
    groupHtml('Loads at the trunnion\'s end', TRUNNION_FIELDS.loads, CONTROLS),
    groupHtml('Weld at the pipe (optional)', TRUNNION_FIELDS.weld, CONTROLS),
  ].join('') })}
      <div class="kit__main">
      ${sketchPanelHtml({ caption: 'With the case\'s own dimensions; not to scale' })}
      <div class="wrc__results" aria-live="polite">
        <div data-slot="modellerNote" hidden></div>
        <div data-slot="verdict"></div>
        <div data-slot="fe-over"></div>
        <h2 class="wrc__h3">Hand checks</h2>
        <div data-slot="hand"></div>
        <h2 class="wrc__h3">Weld at the pipe</h2>
        <div data-slot="weld"></div>
        <h2 class="wrc__h3">WRC 537 for the same trunnion</h2>
        <div data-slot="wrc"></div>
        <details class="wrc__limits" open><summary>Limits of the hand checks</summary><ol data-role="hand-limits">${TRUNNION_HAND_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Shell FE cross-check</h2>
        <p class="wrc__help">The pipe and the trunnion tube as thin shells, joined on their true (saddle-shaped) weld line, the pipe clamped at both ends, the loads on a rigid cap at the trunnion's end. Beside Kellogg (without its pressure term, signs disregarded as Kellogg does): the IIW hot-spot stress at the weld toe and the pad's edge, along and around the pipe, the larger of outside and inside, with the pipe's own beam stress taken away. A cross-check, not a verdict: no number above changes. It runs for any trunnion up to ${TRUNNION_FE_MAX_RATIO} of the pipe's mean radius (its mid radius), so it also covers trunnions WRC 537 refuses (β above 0.5).</p>
        <div class="shoe__actions">
          <button type="button" data-act="feRun">Run the shell FE</button>
          <button type="button" data-act="feStop" hidden>Stop</button>
          <label><input type="checkbox" data-fe="finer" checked> Then two finer meshes, to judge whether each number has converged</label>
        </div>
        ${runNeedsHtml('trunnion-fe-needs')}
        <div data-role="trunnion-fe-status" aria-live="polite"></div>
        <div data-role="trunnion-fe-stale" hidden><p class="wrc__help"><strong>The inputs have changed since this run.</strong> Run it again.</p></div>
        <div data-slot="fe-results"></div>
        <details class="wrc__limits"><summary>Limits of the shell FE</summary><ol data-role="fe-limits">${TRUNNION_FE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <section data-slot="joint"></section>
        <section data-slot="fatigue" data-role="trunnion-fatigue"></section>
      </div>
      </div>
    </div>`;
  const $ = (sel) => host.querySelector(sel);
  let state = normalizeTrunnionCase(store.get() ?? DEFAULT_TRUNNION_CASE);
  let result = null;
  let undo = null;
  let run = null;
  let tick = null;
  let fatigue = null;
  const joint = mountTrunnionJoint($('[data-slot="joint"]'), { getState: () => state, startWorker, onRun: () => fatigue?.refresh() });
  // Roadmap 3.2: both sides of the rigid weld, at the loads as typed (the unit cases do not depend on them).
  fatigue = mountFatigue($('[data-slot="fatigue"]'), {
    name: 'trunnion',
    notRead: () => trunnionNotRead(state),
    intro: 'From the shell FE with the rigid weld ("How much the weld matters" above): the hot-spot stress across the weld toe on the pipe and on the trunnion, the whole way round, at the loads typed, from zero to them or between them and a second load state, with the pipe\'s beam stress kept in.',
    statesHtml: (s) => `<p class="wrc__help">State A: the loads typed under "Loads at the trunnion's end".</p>${loadStateHtml('B', 'State B', TRUNNION_STATE_LOADS, s)}`,
    rowsOf: (settings) => trunnionFatigueData(joint.runOf('rigid'), state, settings),
  });

  function fill() {
    for (const [path, options] of Object.entries(trunnionScheduleOptions(state))) setOptions(host, CONTROLS.attr, path, options);
    fillControls(host, CONTROLS.attr, state);
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
  }

  function render() {
    result = runTrunnionCase(state);
    const { kellogg: k, wrc, allowable, size, states, missing } = result;
    showFieldStates(host, states);
    showInputStatus(host, inputStatus(missing, states));
    // Verdict: Kellogg and the trunnion; WRC 537 where it applies. The FE is a cross-check and never in it.
    const thick = size.Rm / size.T < 5;
    $('[data-slot="sketch"]').innerHTML = trunnionSketchSvg(state);
    $('[data-slot="weld"]').innerHTML = weldHtml(result.weld);
    if (result.status === 'INPUT_REQUIRED' && !k.ok) {
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict shoe__verdict--bad" data-role="trunnion-verdict"><strong>Input required:</strong> ${result.missing.map(esc).join(', ')}. Nothing is filled in for you.</div>`;
    } else if (!k.ok) {
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict shoe__verdict--bad" data-role="trunnion-verdict">Not calculated: ${k.reasons.map(esc).join(' ')}</div>`;
    } else {
      const wrcGov = wrc.ok ? wrc.governing : null;
      const wrcWords = wrc.ok ? `WRC 537 governing stress intensity ${f1(wrcGov.stressIntensity)} MPa at ${esc(wrcGov.location)} (screening, see its code check)` : 'WRC 537 does not apply (see below)';
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict ${k.pass ? 'shoe__verdict--ok' : 'shoe__verdict--bad'}" data-role="trunnion-verdict"><strong>${k.pass ? 'Passes' : 'Fails'}</strong> Kellogg and the trunnion check: worst ratio ${f2(k.worst.ratio)} (${esc(k.worst.place === 'TRUNNION' ? 'the trunnion' : k.places.find((p) => p.id === k.worst.place)?.label)}, ${esc(k.worst.stress)}). ${wrcWords}. d/D ${f2(size.dOverD)}, β ${f2(size.beta)}.${thick ? ' <strong>The pipe wall is thick (Rm/T below 5):</strong> Kellogg\'s thin-wall pressure stress and the thin-shell FE are both rough here.' : ''}</div>`;
    }
    if (k.ok) {
      $('[data-slot="hand"]').innerHTML = `
        <table class="wrc__table" data-role="kellogg-table"><thead><tr><th>Where</th><th>r</th><th>t (bending)</th><th>T (pressure)</th><th>fL</th><th>fC</th><th>fA</th><th>SL</th><th>SC</th><th>Allowable</th><th>Ratio</th></tr></thead><tbody>
        ${k.places.map((p) => `<tr><td>${esc(p.label)}</td><td>${f1(p.r)}</td><td>${f2(p.t)}</td><td>${f2(p.T)}</td><td>${f1(p.lineLoads.fL)}</td><td>${f1(p.lineLoads.fC)}</td><td>${f1(p.lineLoads.fA)}</td><td>${f1(p.SL)}</td><td>${f1(p.SC)}</td><td>${f1(allowable.value)}</td><td>${f2(Math.max(p.ratioSL, p.ratioSC))}</td></tr>`).join('')}
        <tr><td>The trunnion at the pipe (bending + axial)</td><td colspan="6">ML ${f1(k.moments.ML / 1000)} N·m, MC ${f1(k.moments.MC / 1000)} N·m, FA ${f1(k.moments.FA)} N; Z ${f1(k.trunnion.Z)} mm³</td><td colspan="2">${f1(k.trunnion.S)}</td><td>${f1(k.trunnion.allowable)}</td><td>${f2(k.trunnion.ratio)}</td></tr>
        </tbody></table>
        <p class="wrc__help">Kellogg line loads (N/mm) on the round weld line: fL = ML / (π r²), fC = MC / (π r²), fA = FA / (2π r). SL = 1.17 (fL + 1.5 fA) √R / t^1.5 + P R / 2T; SC = 1.17 (√(fL² + (1.5 fC)²) + 1.5 fA) √R / t^1.5 + P R / T; R = ${f1(k.R)} mm the pipe's outside radius. Pipe allowable ${f1(allowable.raw)} MPa (factor × Sh)${allowable.capped ? `, held to ${KELLOGG_ALLOWABLE_CAP} MPa (Kellogg Table B)` : ''}; trunnion allowable Sh. MPa.</p>
        ${k.notes.map((n) => `<p class="wrc__help"><strong>Note:</strong> ${esc(n)}</p>`).join('')}`;
    } else $('[data-slot="hand"]').innerHTML = '';
    $('[data-slot="wrc"]').innerHTML = wrc.ok
      ? `<table class="wrc__table" data-role="wrc-table"><thead><tr><th>Point</th><th>Around</th><th>Along</th><th>Shear</th><th>Stress intensity</th></tr></thead><tbody>${wrc.rows.map((r) => `<tr><td>${esc(r.location)}</td><td>${f1(r.circumferential)}</td><td>${f1(r.longitudinal)}</td><td>${f1(r.shear)}</td><td>${f1(r.stressIntensity)}</td></tr>`).join('')}</tbody></table>
         <p class="wrc__help">The WRC 537 calculator on the same pipe and trunnion (wall less mill tolerance and corrosion), every direction of the loads tried, the worst shown; with pressure (thin shell), Kn = Kb = 1. At the trunnion ${state.pad.on ? '(the pad edge is checked in the WRC 537 tab)' : ''}. MPa.</p>`
      : `<p class="wrc__help" data-role="wrc-refused"><strong>WRC 537 does not cover this trunnion:</strong> ${(wrc.reasons ?? []).map((r) => esc(r.text)).join(' ')} Kellogg and the shell FE still apply.</p>`;
    renderFe();
    joint.refresh();
  }

  const runKey = () => JSON.stringify(feTrunnionInput(state));
  const setStatus = (text) => { $('[data-role="trunnion-fe-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };

  function renderFe() {
    const running = run?.status === 'running';
    $('[data-role="trunnion-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());
    showRunNeeds($('[data-act="feRun"]'), $('[data-role="trunnion-fe-needs"]'), { running, problems: feWaitsFor(state) });
    $('[data-act="feStop"]').hidden = !running;
    const out = $('[data-slot="fe-results"]');
    const showOver = (html) => showHtml($('[data-slot="fe-over"]'), html);
    if (!run) { showOver(''); setStatus(''); out.innerHTML = ''; fatigue.refresh(); return; }
    const secs = Math.round((Date.now() - run.started) / 1000);
    if (running) setStatus(`Solving mesh ${run.results.length + 1} of ${run.levels.length}… ${secs} s (the page stays usable).`);
    else if (run.status === 'error') setStatus(run.results.length ? `Mesh ${run.results.length + 1} could not be solved (${esc(run.error)}): the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : `The shell FE could not run: ${esc(run.error)}`);
    else if (run.status === 'stopped') setStatus(run.results.length ? `Stopped after mesh ${run.results.length}: the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : 'Stopped.');
    else setStatus(`Done in ${secs} s.`);
    if (!run.results.length) { showOver(''); out.innerHTML = ''; fatigue.refresh(); return; }
    // The unit cases do not depend on the loads: while the geometry is the run's, the FE follows the loads as typed.
    const now = run.key === runKey() ? state : run.state;
    const kellogg = runTrunnionCase(now).kellogg;
    const shown = shownResults(run.results);
    const cmp = trunnionFeComparison(now, kellogg, shown);
    const last = shown.at(-1);
    const study = trunnionConvergence(now, kellogg, run.results, { toes: true });
    const categories = trunnionCategories(now, last);
    const verdict = (id) => verdictCell(judgedOf(study, id), { judging: running && run.levels.length > 2 });
    // Only for the pipe and trunnion on the screen: a run of another one says nothing about this verdict.
    if (run.key === runKey()) {
      showOver(feOverLimitHtml({
        role: 'trunnion', check: 'the hand check', passes: kellogg.ok && kellogg.pass, judging: running && run.levels.length > 2,
        findings: categoriesOver(categories, (item) => judgedOf(study, toeVerdictId(item))),
      }));
    } else showOver('');
    out.innerHTML = `<p class="wrc__help" data-role="trunnion-fe-mesh">Mesh: ${run.results.map((r) => `${r.mesh.unknowns.toLocaleString('en')} unknowns`).join(', then ')}. Pipe ${f1(last.geometry.L)} mm long; d/D ${f2(last.geometry.dOverD)}, β ${f2(last.geometry.beta)}. MPa.</p>
      <table class="wrc__table" data-role="trunnion-fe-table"><thead><tr><th>Where</th><th>Kellogg, no pressure</th><th>Shell FE hot spot</th><th>FE ÷ Kellogg</th><th>Beam stress taken away</th><th>Convergence</th><th>Read at</th></tr></thead><tbody>
      ${cmp.rows.map((r, i) => `<tr><td>${esc(r.label)}</td><td>${f1(r.kellogg)}</td><td>${f1(r.fe)}</td><td>${f2(r.ratio)}</td><td>${f1(r.beam)}</td>${verdict(`row-${i}`)}<td>${esc(r.location ?? '—')}${r.alike.length ? ` <small>(${esc(r.alike.join(', '))} alike, signs dropped)</small>` : ''}</td></tr>`).join('')}
      </tbody></table>
      ${cmp.notes.map((n) => `<p class="wrc__help" data-role="trunnion-fe-note-${n.id}"><strong>${esc(n.text)}</strong></p>`).join('')}
      <p class="wrc__help" data-role="trunnion-fe-governing">With signs, at the weld (beside WRC 537's 8 points; no pressure): ${cmp.governing ? `the governing stress intensity is ${f1(cmp.governing.signed.stressIntensity)} MPa at ${esc(cmp.governing.location)}` : `no governing stress intensity, ${noGoverningWords(cmp.notes)}`}.</p>
      <table class="wrc__table" data-role="trunnion-fe-points"><thead><tr><th>Point</th><th>Around</th><th>Along (beam taken away)</th><th>Shear</th><th>Stress intensity</th><th>Convergence</th></tr></thead><tbody>
      ${cmp.points.map((p) => `<tr><td>${esc(p.location)}</td><td>${f1(p.signed.circumferential)}</td><td>${f1(p.signed.longitudinal)}</td><td>${f1(p.signed.shear)}</td><td>${f1(p.signed.stressIntensity)}</td>${verdict(`point-${p.location}`)}</tr>`).join('')}
      </tbody></table>
      ${categories.problem ? `<section class="sc" data-role="stress-categories" data-status="NOT_READ"><h3 class="wrc__h3">Stress categories at the junction, from the FE</h3><p class="sc__required">${esc(categories.problem)}</p></section>` : categoriesHtml(categories, { verdictOf: (item) => judgedOf(study, toeVerdictId(item)), judging: running && run.levels.length > 2 })}
      ${convergenceHtml(study, { judging: running && run.levels.length > 2 })}`;
    fatigue.refresh();
  }

  function stop(status = 'stopped') {
    clearInterval(tick);
    if (run?.worker) { run.worker.terminate(); run.worker = null; }
    if (run && run.status === 'running') run.status = status;
    renderFe();
  }

  function start() {
    const problems = feWaitsFor(state);
    if (problems.length) { stop(); run = null; renderFe(); setStatus(`The shell FE needs: ${problems.map(esc).join(' ')}`); return; }
    if (run?.worker) run.worker.terminate();
    let w;
    try { w = startWorker(); } catch (error) { run = null; renderFe(); setStatus(`Could not start the background solver: ${esc(error.message)}`); return; }
    const input = feTrunnionInput(state);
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

  /** Puts a case on the page and saves it. */
  function show(next) { state = next; store.set(state); fill(); render(); }
  /** The same, as a step that Undo takes back; the typing in one box (its name is the key) is one step. */
  function commit(next, key = null) { show(next); undo.record(state, key); }

  host.addEventListener('input', (event) => {
    const el = event.target.closest('[data-tk]');
    if (!el) return;
    commit(withTrunnionInput(state, el.dataset.tk, readControl(el)), typedIn(el) ? el.dataset.tk : null);
  });
  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'openModeller') { store.set(state); host.ownerDocument.defaultView.location.assign(`${MODELLER_URL}#pipe-trunnion`); }
    else if (act === 'modellerBack') { $('[data-slot="modellerNote"]').hidden = true; commit(normalizeTrunnionCase(arrival.before)); }
    else if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'printRecord' || act === 'downloadRecord') record(act === 'printRecord');
    else if (act === 'reset') commit(normalizeTrunnionCase(DEFAULT_TRUNNION_CASE));
  });
  function record(print) {
    const build = () => import('./trunnion-record.js').then((m) => m.buildTrunnionRecordHtml(state, { appVersion: typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '', joint: joint.finished() }));
    openRecord(host.ownerDocument, { print, fileName: recordFileName(state.title, 'trunnion'), build })
      .catch((error) => showInputStatus(host, { state: 'required', text: `Could not make the record: ${error?.message ?? error}` }));
  }

  // Roadmap 2.1: the trunnion sent back from the Local modeller is already the saved case; say what changed.
  const arrival = takeArrival('pipe-trunnion');
  if (arrival) {
    const box = $('[data-slot="modellerNote"]');
    box.hidden = false;
    box.innerHTML = `<p class="wrc__help" data-role="trunnion-from-modeller"><strong>${esc(arrival.note)}</strong> <button type="button" data-act="modellerBack">Put the case back as it was</button></p>`;
  }
  fill();
  render();
  undo = mountUndo(host, { attr: CONTROLS.attr, start: state, before: arrival && normalizeTrunnionCase(arrival.before), show });
  return {
    getCase: () => structuredClone(state),
    setCase(c) { commit(normalizeTrunnionCase(c)); },
    getResult: () => result,
    destroy() { stop(); joint.destroy(); fatigue.destroy(); host.replaceChildren(); },
  };
}
