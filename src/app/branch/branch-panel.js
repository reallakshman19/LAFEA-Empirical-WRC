/**
 * The Branch connection tab (Empirical view): one welded-on branch on a run pipe.
 *
 *  - Inputs, each with where its value came from: the engineering database (src/data) for the pipe and allowable
 *    chosen, the CRF workbook's example, or typed; an override and a blank are marked. The header, the input card, the sketch panel and the record are the shared page kit (src/app/ui-kit).
 *  - Hand check: B31.3 304.3.3 reinforcement for internal pressure, every intermediate shown (branch-reinforcement.js),
 *    with B31.3 304.3.1's limits; the verdict rests on it alone.
 *  - Stress intensification and flexibility factors by published equations (branch-sif.js): B31.3 Table D300 and
 *    EPRI TR-110996.
 *  - Moments on the connection, once any is typed (branch-moments.js): B31.3's sustained, occasional and displacement stresses, with a
 *    verdict of their own. The pressure verdict does not change, and with every moment blank nothing of it shows but its inputs.
 *  - The shell FE (branch-fe.js), on request in a Web Worker, a coarse mesh then a finer one: the branch's local
 *    flexibility k and stress index C, beside the equations. A cross-check: no hand number changes.
 *  - How much the weld matters (branch-joint-panel.js), on request: the FE with two joints, side by side.
 * The case is kept in this browser. Lengths mm, pressure and stresses MPa.
 */
import '../shoe/shoe.css';
import '../convergence/convergence.css';
import './branch.css';
import { FE_LEVELS, SHOWN_MESHES, convergenceHtml, judgedOf, shownResults } from '../convergence/convergence-view.js';
import { verdictCell } from '../convergence/verdict-chip.js';
import { branchConvergence } from '../convergence/branch-series.js';
import { BRANCH_CASE_KEY } from './branch-lazy.js';
import { BRANCH_FIELDS, DEFAULT_BRANCH_CASE, branchScheduleOptions, normalizeBranchCase, runBranchCase, withBranchInput } from './branch-case.js';
import { BRANCH_HAND_LIMITS } from './branch-reinforcement.js';
import { BRANCH_SIF_LIMITS } from './branch-sif.js';
import { BRANCH_FE_LIMITS, BRANCH_FE_MAX_RATIO, branchFeSpec, branchFeProblems } from './branch-fe-spec.js';
import { branchSketchSvg } from './branch-sketch.js';
import { mountBranchJoint } from './branch-joint-panel.js';
import { momentInputsHtml, momentSectionHtml, momentVerdictHtml, momentsMissing } from './branch-moment-view.js';
import { FIELD_STATES, esc } from '../ui-kit/fields.js';
import { fillControls, groupHtml, inputStatus, readControl, setOptions, showFieldStates } from '../ui-kit/field-view.js';
import { MODELLER_URL, takeArrival } from '../modeller/tab-arrival.js';
import { headerHtml, inputCardHtml, openRecord, recordFileName, showHtml, showInputStatus, sketchPanelHtml } from '../ui-kit/page.js';
import { UNDO_ACTIONS, mountUndo, typedIn } from '../ui-kit/undo.js';

import { loadStateHtml, mountFatigue } from '../fatigue/fatigue-card.js';
import { NOT_READ } from '../fatigue/not-read.js';
import { BRANCH_STATE_LOADS, branchFatigueData } from './branch-fatigue.js';

const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');
const f3 = (v) => (Number.isFinite(v) ? v.toFixed(3) : '—');
const store = {
  get() { try { const v = globalThis.localStorage?.getItem(BRANCH_CASE_KEY); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(value) { try { globalThis.localStorage?.setItem(BRANCH_CASE_KEY, JSON.stringify(value)); } catch { /* storage optional */ } },
};

const CONTROLS = Object.freeze({ prefix: 'branch', attr: 'data-bk' });
/** Mounts the tab in `host`. Returns { getCase, setCase, getResult, destroy }. */
export function mountBranchCalculator(host, { worker: makeWorker } = {}) {
  const startWorker = makeWorker ?? (() => new Worker(new URL('./branch-worker.js', import.meta.url), { type: 'module' }));
  host.classList.add('wrc', 'kit', 'branch');
  host.innerHTML = `
    ${headerHtml({
    title: 'Branch connection (welded-on branch)',
    basis: 'Reinforcement for internal pressure, ASME B31.3 304.3.3; stress intensification; moments to B31.3; shell FE. Lengths mm, stresses MPa.',
    actions: [...UNDO_ACTIONS, { act: 'openModeller', label: 'Open in modeller' }, { act: 'printRecord', label: 'Print record' }, { act: 'downloadRecord', label: 'Download record' }, { act: 'reset', label: 'Start again from the example' }],
  })}
    <div data-slot="modellerNote" hidden></div>
    <div class="wrc__body">
      ${inputCardHtml({ label: 'Branch inputs', body: [
    groupHtml('Design', BRANCH_FIELDS.design, CONTROLS),
    groupHtml('Run pipe (header)', BRANCH_FIELDS.run, CONTROLS),
    groupHtml('Branch pipe', BRANCH_FIELDS.branch, CONTROLS),
    groupHtml('Reinforcing pad', BRANCH_FIELDS.pad, CONTROLS, { role: 'pad-fields', before: '<label class="wrc__helptoggle"><input type="checkbox" data-bk="pad.on"> The branch has a reinforcing pad</label>' }),
    momentInputsHtml(CONTROLS),
  ].join('') })}
      <div class="kit__main">
      ${sketchPanelHtml({ caption: 'With the case\'s own dimensions' })}
      <div class="wrc__results" aria-live="polite">
        <div data-slot="verdict"></div>
        <div data-slot="moment-verdict"></div>
        <h2 class="wrc__h3">Reinforcement for internal pressure (B31.3 304.3.3)</h2>
        <div data-slot="hand"></div>
        <details class="wrc__limits" open><summary>Limits of the reinforcement check</summary><ol data-role="hand-limits">${BRANCH_HAND_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <h2 class="wrc__h3">Stress intensification (i) and flexibility (k) factors</h2>
        <div data-slot="sif"></div>
        <details class="wrc__limits"><summary>Limits of the factors</summary><ol data-role="sif-limits">${BRANCH_SIF_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <section data-slot="moments"></section>
        <h2 class="wrc__h3">Shell FE cross-check</h2>
        <p class="wrc__help">The run and the branch as thin shells joined on their true (saddle-shaped) intersection, the run's hole open, the run clamped at both ends, moments on a rigid ring at the branch's end. It gives the branch's local flexibility k and the stress index C (largest stress intensity at the junction ÷ M/Z of the branch), and i ≈ C/2, beside the equations above. A cross-check: no number above changes. It runs for a square branch whose mean radius is at most ${BRANCH_FE_MAX_RATIO} of the run's.</p>
        <div class="shoe__actions">
          <button type="button" data-act="feRun">Run the shell FE</button>
          <button type="button" data-act="feStop" hidden>Stop</button>
          <label><input type="checkbox" data-fe="finer" checked> Then two finer meshes, to judge whether each number has converged</label>
        </div>
        <div data-role="branch-fe-status" aria-live="polite"></div>
        <div data-role="branch-fe-stale" hidden><p class="wrc__help"><strong>The inputs have changed since this run.</strong> Run it again.</p></div>
        <div data-slot="fe-results"></div>
        <details class="wrc__limits"><summary>Limits of the shell FE</summary><ol data-role="fe-limits">${BRANCH_FE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        <section data-slot="joint"></section>
        <section data-slot="fatigue" data-role="branch-fatigue"></section>
      </div>
      </div>
    </div>`;
  const $ = (sel) => host.querySelector(sel);
  let state = normalizeBranchCase(store.get() ?? DEFAULT_BRANCH_CASE);
  let result = null;
  let undo = null;
  let run = null;
  let tick = null;
  let fatigue = null;
  const joint = mountBranchJoint($('[data-slot="joint"]'), { getState: () => state, startWorker, onRun: () => fatigue?.refresh() });
  // Roadmap 3.2: the tab has no loads, so the screen gives, for each moment alone, the range the typed cycles allow.
  // Read from the run with the rigid weld only (branch-fatigue.js says why).
  fatigue = mountFatigue($('[data-slot="fatigue"]'), {
    name: 'branch',
    notRead: () => NOT_READ.branch,
    intro: 'From the shell FE with the rigid weld ("How much the weld matters" above): the highest hot-spot stress across the weld toe, on the run or on the branch, for 1 kN·m of each moment on the branch, with the run\'s beam stress kept in, and the range of that moment alone that the typed cycles allow. Moments that cycle together add their stresses; this table does not combine them. Torsion gets no allowed range, because it can read low; to see whether a torsion already fails, type it between two load states. Torsion that is the same in both states has no range.',
    zeroWords: 'For 1 kN·m of each moment alone',
    statesHtml: (s) => ['A', 'B'].map((k) => loadStateHtml(k, `State ${k}, moments on the branch's end`, BRANCH_STATE_LOADS, s)).join(''),
    rowsOf: (settings) => branchFatigueData(joint.runOf('rigid'), settings),
  });

  function fill() {
    for (const [path, options] of Object.entries(branchScheduleOptions(state))) setOptions(host, CONTROLS.attr, path, options);
    fillControls(host, CONTROLS.attr, state);
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
  }

  function render() {
    result = runBranchCase(state);
    const { reinforcement: r, d300, epri, states, missing, moments, momentStates } = result;
    const all = { ...states, ...momentStates };
    showFieldStates(host, all);
    for (const el of host.querySelectorAll('.branch__moments input')) el.setAttribute('aria-invalid', String(all[el.dataset.bk]?.state === FIELD_STATES.REQUIRED));
    showInputStatus(host, inputStatus([...missing, ...momentsMissing(moments)], all));
    showHtml($('[data-slot="moment-verdict"]'), momentVerdictHtml(moments));
    showHtml($('[data-slot="moments"]'), momentSectionHtml(moments));
    $('[data-slot="sketch"]').innerHTML = branchSketchSvg(state);
    if (!r.ok) {
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict shoe__verdict--bad" data-role="branch-verdict">Not calculated: ${r.reasons.map(esc).join(' ')}</div>`;
      $('[data-slot="hand"]').innerHTML = '';
    } else {
      const range = r.inRange ? '' : ` <strong>Outside B31.3 304.3.1:</strong> ${r.applicability.map(esc).join(' ')}`;
      $('[data-slot="verdict"]').innerHTML = `<div class="shoe__verdict ${r.adequate ? 'shoe__verdict--ok' : 'shoe__verdict--bad'}" data-role="branch-verdict"><strong>${r.adequate ? 'Adequate' : 'Not adequate'}</strong> for internal pressure: reinforcement available ${f1(r.available)} mm² against ${f1(r.required)} mm² required (ratio ${f3(r.ratio)}).${range}</div>`;
      const a = r.areas;
      $('[data-slot="hand"]').innerHTML = `
        <table class="wrc__table" data-role="branch-steps"><thead><tr><th>Step</th><th>Value</th><th>How</th></tr></thead><tbody>
        <tr><td>th, run pressure thickness</td><td>${f3(r.th)} mm</td><td>P·Dh / 2(Sh·Eh·Wh + P·Yh)</td></tr>
        <tr><td>tb, branch pressure thickness</td><td>${f3(r.tb)} mm</td><td>P·Db / 2(Sb·Eb·Wb + P·Yb)</td></tr>
        <tr><td>Th, Tb, Tr, minimum walls</td><td>${f3(r.Th)}, ${f3(r.Tb)}, ${f3(r.Tr)} mm</td><td>nominal × (1 − mill tolerance); the pad with the run's</td></tr>
        <tr><td>L4, zone height</td><td>${f3(r.L4)} mm</td><td>min(2.5(Th − c), 2.5(Tb − c) + Tr)</td></tr>
        <tr><td>d1, hole length in the run</td><td>${f2(r.d1)} mm</td><td>(Db − 2(Tb − c)) / sin β</td></tr>
        <tr><td>d2, zone half-width</td><td>${f2(r.d2)} mm</td><td>max(d1, (Tb − c) + (Th − c) + d1/2), at most Dh</td></tr>
        <tr><td>A1, required</td><td>${f2(a.A1)} mm²</td><td>th·d1·(2 − sin β)</td></tr>
        <tr><td>A2, run's spare wall</td><td>${f2(a.A2)} mm²</td><td>(2d2 − d1)(Th − th − c)</td></tr>
        <tr><td>A3, branch's spare wall</td><td>${f2(a.A3)} mm²</td><td>2·L4·(Tb − tb − c) / sin β${a.A3 < a.A3full ? ', × Sb/Sh' : ''}</td></tr>
        <tr><td>A4, pad and welds</td><td>${f2(a.A4)} mm²</td><td>pad ${f2(a.padArea)} + branch fillet ${f2(a.branchWeld)} + pad fillet ${f2(a.padWeld)} (throats ${f2(r.tc)} and ${f2(r.tr)} mm)</td></tr>
        <tr><td>A2 + A3 + A4, available</td><td>${f2(r.available)} mm²</td><td>adequate when at least A1</td></tr>
        </tbody></table>
        ${r.notes.map((n) => `<p class="wrc__help"><strong>Note:</strong> ${esc(n)}</p>`).join('')}`;
    }
    $('[data-slot="sif"]').innerHTML = d300 && epri ? `
      <table class="wrc__table" data-role="branch-sif"><thead><tr><th>Source</th><th>i in-plane</th><th>i out-of-plane</th><th>i torsion</th><th>k in-plane</th><th>k out-of-plane</th><th>k torsion</th></tr></thead><tbody>
      <tr><td>B31.3 Table D300, fabricated tee (${esc(d300.form)}, h ${f3(d300.h)})</td><td>${f2(d300.inPlane)}</td><td>${f2(d300.outOfPlane)}</td><td>—</td><td>1</td><td>1</td><td>1</td></tr>
      <tr><td>EPRI TR-110996, branch end${state.pad.on ? ' (for an unreinforced branch: the pad is not in it)' : ''}</td><td>${f2(epri.i.branch.inPlane)}</td><td>${f2(epri.i.branch.outOfPlane)}</td><td>${f2(epri.i.branch.torsion)}</td><td>${f2(epri.k.inPlane)}</td><td>${f2(epri.k.outOfPlane)}</td><td>${f2(epri.k.torsion)}</td></tr>
      <tr><td>EPRI TR-110996, run ends</td><td>${f2(epri.i.run.inPlane)}</td><td>${f2(epri.i.run.outOfPlane)}</td><td>${f2(epri.i.run.torsion)}</td><td colspan="3">small below d/D 0.5</td></tr>
      </tbody></table>
      <p class="wrc__help">k is the number of branch outside diameters of extra branch length that gives the junction's own rotation, at the run's outside surface. R/T ${f1(epri.ratios.RT)}, r/t ${f1(epri.ratios.rt)}, r/R ${f2(epri.ratios.rR)}, t/T ${f2(epri.ratios.tT)} (mean radii, walls less corrosion).${epri.inRange ? '' : ` <strong>Outside the EPRI equations' FE range:</strong> ${epri.outside.map(esc).join('; ')}.`}</p>` : '<p class="wrc__help">Enter both pipes\' diameters and walls.</p>';
    renderFe();
    joint.refresh();
    fatigue.refresh();
  }

  const runKey = () => JSON.stringify(branchFeSpec(state));
  const setStatus = (text) => { $('[data-role="branch-fe-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };

  function renderFe() {
    const running = run?.status === 'running';
    $('[data-role="branch-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());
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
    const last = shownResults(run.results).at(-1);
    const judging = running && run.levels.length > 2;
    const study = branchConvergence(run.results);
    const verdict = (id) => verdictCell(judgedOf(study, id), { judging });
    const epri = runBranchCase(run.state).epri;
    const keys = [['inPlane', 'In-plane'], ['outOfPlane', 'Out-of-plane'], ['torsion', 'Torsion']];
    out.innerHTML = `<p class="wrc__help" data-role="branch-fe-mesh">Mesh: ${run.results.map((r) => `${r.mesh.unknowns.toLocaleString('en')} unknowns`).join(', then ')}. Run ${f1(last.geometry.L)} mm long, branch ${f1(last.geometry.H)} mm from the run's surface to its end.</p>
      <table class="wrc__table" data-role="branch-fe-table"><thead><tr><th>Moment on the branch</th><th>k, shell FE</th><th>k convergence</th><th>k, EPRI eq.</th><th>C, shell FE</th><th>C convergence</th><th>i ≈ C/2</th><th>i, EPRI eq.</th><th>Peak at</th></tr></thead><tbody>
      ${keys.map(([k, label]) => `<tr><td>${label}</td><td>${f2(last.branch.k[k])}</td>${verdict(`k-${k}`)}<td>${f2(epri?.k[k])}</td><td>${f2(last.branch.C[k])}</td>${verdict(`C-${k}`)}<td>${f2(last.branch.i[k])}</td><td>${f2(epri?.i.branch[k])}</td><td>${esc(last.branch.where[k].side)} side, ${esc(last.branch.where[k].surface)}</td></tr>`).join('')}
      </tbody></table>
      <p class="wrc__help" data-role="branch-fe-note">Nominal walls less corrosion; the branch at 90 degrees. Against EPRI TR-110996's own 26 FE models (r/R up to 0.9) this model's in-plane and out-of-plane k are within 15 % in 50 of 52 comparisons each; its torsion k is low for small branches. ${last.branch.readAt === 'EPRI' ? 'C is read where that report reads its own, half a wall away from where the two mid-surfaces cross: within 25 % (torsion 30 %) on all 26, on most of them a little low' : 'C is read at the weld line, because that report gives no point for a pad: that is a sharp corner, so it depends on the mesh, never passes the convergence check and is not compared with the report'}; see the Status page's benchmarks and docs/BRANCH.md.</p>
      ${convergenceHtml(study, { judging })}`;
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
    run = { key: runKey(), state: structuredClone(state), levels: $('[data-fe="finer"]').checked ? [...FE_LEVELS] : [0], results: [], started: Date.now(), status: 'running', worker: w };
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

  /** Puts a case on the page and saves it. */
  function show(next) { state = next; store.set(state); fill(); render(); }
  /** The same, as a step that Undo takes back; the typing in one box (its name is the key) is one step. */
  function commit(next, key = null) { show(next); undo.record(state, key); }

  host.addEventListener('input', (event) => {
    const el = event.target.closest('[data-bk]');
    if (!el) return;
    commit(withBranchInput(state, el.dataset.bk, readControl(el)), typedIn(el) ? el.dataset.bk : null);
  });
  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'openModeller') { store.set(state); host.ownerDocument.defaultView.location.assign(`${MODELLER_URL}#branch`); }
    else if (act === 'modellerBack') { $('[data-slot="modellerNote"]').hidden = true; commit(normalizeBranchCase(arrival.before)); }
    else if (act === 'momentsToFatigue') {
      // The range typed once: from zero to it. The screen's moments go by their own names (ML in-plane, MC out-of-plane, MT torsion).
      const { Mi, Mo, Mt } = state.moments.branch.displacement;
      fatigue.use({ mode: 'STATES', 'A.ML': String(Mi), 'A.MC': String(Mo), 'A.MT': String(Mt), 'B.ML': '0', 'B.MC': '0', 'B.MT': '0' });
      $('[data-slot="fatigue"]').scrollIntoView({ block: 'start' });
    } else if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'printRecord' || act === 'downloadRecord') record(act === 'printRecord');
    else if (act === 'reset') commit(normalizeBranchCase(DEFAULT_BRANCH_CASE));
  });
  function record(print) {
    const build = () => import('./branch-record.js').then((m) => m.buildBranchRecordHtml(state, { appVersion: typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '', joint: joint.finished() }));
    openRecord(host.ownerDocument, { print, fileName: recordFileName(state.title, 'branch'), build })
      .catch((error) => showInputStatus(host, { state: 'required', text: `Could not make the record: ${error?.message ?? error}` }));
  }

  // Roadmap 2.1: the branch sent back from the Local modeller is already the saved case; say what changed.
  const arrival = takeArrival('branch-connection');
  if (arrival) {
    const box = $('[data-slot="modellerNote"]');
    box.hidden = false;
    box.innerHTML = `<p class="wrc__help" data-role="branch-from-modeller"><strong>${esc(arrival.note)}</strong> <button type="button" data-act="modellerBack">Put the case back as it was</button></p>`;
  }
  fill();
  render();
  undo = mountUndo(host, { attr: CONTROLS.attr, start: state, before: arrival && normalizeBranchCase(arrival.before), show });
  return {
    getCase: () => structuredClone(state),
    setCase(c) { commit(normalizeBranchCase(c)); },
    getResult: () => result,
    destroy() { stop(); joint.destroy(); fatigue.destroy(); host.replaceChildren(); },
  };
}
