/**
 * Decision 25, batch 5c2: the Pipe shoe tab's "Shell FE cross-check" section, loaded only when opened (it is not part
 * of the first load). It solves the tab's shoe as thin shells in a Web Worker (shoe-fe-worker.js), a coarse mesh and
 * then (by default) two finer ones (the second is shown, the third judges convergence, roadmap 1.1), and shows Kellogg without its pressure term beside the FE's weld-toe hot spots for
 * each load case (shoe-fe-compare.js), with each FE number's convergence verdict and the FE's own limits.
 * A cross-check only: the verdict is the tab's, and no number on it changes.
 */
import '../convergence/convergence.css';
import '../stress-categories/stress-categories.css';
import { FE_LEVELS, SHOWN_MESHES, convergenceHtml, judgedOf, shownResults } from '../convergence/convergence-view.js';
import { verdictCell, verdictChip } from '../convergence/verdict-chip.js';
import { categoriesOver, feOverLimitHtml } from '../convergence/fe-over-limit.js';
import { shoeConvergence } from '../convergence/shoe-series.js';
import { toeVerdictId } from '../convergence/series.js';
import { categoriesHtml } from '../stress-categories/category-view.js';
import { shoeCategories } from '../stress-categories/shoe-categories.js';
import { SHOE_FE_LIMITS } from './shoe-fe.js';
import { feShoeFromCase, shoeFeCompareProblems, shoeFeComparison } from './shoe-fe-compare.js';
import { mountFatigue } from '../fatigue/fatigue-card.js';
import { judgedRanges } from '../fatigue/fatigue-ranges.js';
import { shoeNotRead } from '../fatigue/not-read.js';
import { createWeldRun } from '../wrc/wrc-weld-run.js';
import { shoeWeldBoxHtml, shoeWeldModel, shoeWeldProblem, shoeWeldRanges } from './shoe-weld-run.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const KIND_WORDS = Object.freeze({ web: 'web', gusset: 'gusset' });

/** The fatigue screen's two load states: two of the tab's load cases, or no load. */
const NO_LOAD = 'zero';
const caseLoads = (cases, id) => (id === NO_LOAD ? { name: 'no load', loads: { W: 0, WL: 0, WC: 0 } }
  : id !== undefined && id !== '' && cases[Number(id)] ? { name: cases[Number(id)].name, loads: Object.fromEntries(['W', 'WL', 'WC'].map((k) => [k, Number(cases[Number(id)][k]) || 0])) } : null);
const caseChoiceHtml = (cases, s) => ['A', 'B'].map((k) => `<label class="wrc__row"><span>Load state ${k}</span><select data-fatigue="${k}.case"><option value="">Choose…</option><option value="${NO_LOAD}"${s[`${k}.case`] === NO_LOAD ? ' selected' : ''}>No load</option>${cases.map((c, i) => `<option value="${i}"${s[`${k}.case`] === String(i) ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`).join('');

/** What the numbers shown depend on: the FE's shoe and the load cases; for the stress categories also the pressures and allowables. */
const runKey = (c) => JSON.stringify({ shoe: feShoeFromCase(c), cases: c.cases.map(({ name, kind, W, WL, WC, pressure }) => ({ name, kind, W, WL, WC, pressure })), pressure: c.pressure, Sc: c.materials?.Sc, Sh: c.materials?.Sh, rules: c.criteria?.rules, cap: c.criteria?.cap });

/** Where a hot spot was read, in words: the plate (or the pad), the side or end, the surface, and the toe position. */
export function whereWords(row, shoe, L) {
  if (!row.where) return '—';
  const { plate, edge, toe } = row.where;
  const what = plate === null || plate === undefined ? 'the pad' : `${KIND_WORDS[shoe.plates[plate]?.kind] ?? 'plate'} ${plate + 1}`;
  const along = toe[0] - L / 2;
  return `${what}, ${edge === 'end' ? 'beyond its end' : 'beside its side'}, ${row.surface}; ${along.toFixed(0)} mm along, ${toe[1].toFixed(0)} mm around from the middle`;
}

/**
 * Mounts the section in `slot`. options: { getState () → the tab's case, onOver (passes → HTML) → told how to word the
 * warning beside the tab's verdict (fe-over-limit.js; '' while there is none), worker () → a Worker (for tests) }.
 * Returns { refresh } (the tab calls it after every edit, so a run of a changed shoe says so).
 */
export function mountShoeFePanel(slot, { getState, onOver = () => {}, worker: makeWorker, weldWorker } = {}) {
  const startWorker = makeWorker ?? (() => new Worker(new URL('./shoe-fe-worker.js', import.meta.url), { type: 'module' }));
  slot.innerHTML = `
    <p class="wrc__help">The tab's shoe as a shell model: the pipe clamped at both ends (the shoe or pad length plus twice the outside diameter long), each plate a flat shell, the pad added to the pipe's wall, the loads at the shoe's base. Beside each of Kellogg's stresses (without its pressure term, as the model has no pressure): the structural hot-spot stress at the weld toe (IIW, from 0.4 and 1.0 wall thicknesses out), along the pipe beside SL and around it beside SC, the larger of the outside and inside surfaces, with the pipe's own beam stress taken away. Both with the same walls (less mill tolerance and corrosion) and signs disregarded. A cross-check, not a verdict: no number above changes.</p>
    <div class="shoe__actions">
      <button type="button" data-act="feRun">Run the shell FE</button>
      <button type="button" data-act="feStop" hidden>Stop</button>
      <label><input type="checkbox" data-fe="finer" checked> Then two finer meshes, to judge whether each number has converged (about seven times as long)</label>
    </div>
    <div data-role="shoe-fe-status" aria-live="polite"></div>
    <div data-role="shoe-fe-stale" hidden><p class="wrc__help"><strong>The shoe, its loads, pressure or allowables have changed since this run.</strong> Run it again to compare the shoe as it is now.</p></div>
    <div data-slot="fe-results"></div>
    <details class="wrc__limits"><summary>The shell model's limits</summary><ul>${SHOE_FE_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}<li>The highest stress right beside a plate corner (the corner peak) is shown but not used: it grows as the mesh is refined.</li><li>Plate-end toes and the pad's end edge opposite a gusset settle slowest as the mesh is refined: read the convergence column.</li></ul></details>
    <section data-role="shoe-fatigue"><div data-slot="weld-box"></div><div data-slot="fatigue-screen"></div></section>`;
  const $ = (sel) => slot.querySelector(sel);
  let run = null; // { key, shoe, results: [], started, status: 'running' | 'done' | 'stopped' | 'error', error, worker }
  let tick = null;

  // Roadmap 3.2: each load case's hot spots beside the weld, from a run of its own with the weld in the model; the case's loads taken as the range from zero to them.
  const weldRun = createWeldRun({ startWorker: weldWorker ?? (() => new Worker(new URL('./shoe-weld-worker.js', import.meta.url), { type: 'module' })), modelOf: shoeWeldModel, wordsOf: (text) => text, onChange: () => refreshFatigue() });
  const fatigue = mountFatigue($('[data-slot="fatigue-screen"]'), {
    name: 'shoe',
    notRead: () => { const { input } = shoeWeldModel(getState()); return input && shoeNotRead(input); },
    intro: 'From the run with the weld above, for each load case: the hot-spot stress across the weld toe at the case\'s loads, from zero to them, or between two of the load cases, with the pipe\'s beam stress kept in. A thermal case is usually the one that cycles.',
    zeroWords: 'From zero to each load case, each load cycling on its own',
    statesHtml: (s) => caseChoiceHtml(getState().cases, s),
    rowsOf(settings) {
      const run = weldRun.runOf(getState()); const problem = shoeWeldProblem(run);
      if (problem) return { problem };
      const { cases } = getState(); const shown = SHOWN_MESHES - 1; const judged = (loads, options) => judgedRanges(run.results, (r) => shoeWeldRanges(r, loads, options), shown);
      if (settings.mode === 'STATES') {
        const [a, b] = ['A', 'B'].map((k) => caseLoads(cases, settings[`${k}.case`]));
        if (!a || !b) return { problem: 'Input required: choose load state A and load state B.' };
        const change = Object.fromEntries(['W', 'WL', 'WC'].map((k) => [k, a.loads[k] - b.loads[k]]));
        return { groups: [{ title: `Between ${a.name} and ${b.name}`, rows: judged(change, { signed: true }) }] };
      }
      return { groups: cases.map((lc) => ({ title: `${lc.name}: W ${lc.W}, WL ${lc.WL}, WC ${lc.WC} kN`, rows: judged(lc) })) };
    },
  });
  let boxDrawn = null;
  const drawWeldBox = () => { const html = shoeWeldBoxHtml(weldRun.runOf(getState())); if (html !== boxDrawn) { boxDrawn = html; $('[data-slot="weld-box"]').innerHTML = html; } };
  const refreshFatigue = () => { drawWeldBox(); fatigue.refresh(); };
  drawWeldBox();
  setInterval(() => { if (weldRun.running()) drawWeldBox(); }, 1000);

  const setStatus = (text) => { $('[data-role="shoe-fe-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };

  function render() {
    const running = run?.status === 'running';
    $('[data-act="feRun"]').disabled = running;
    $('[data-act="feStop"]').hidden = !running;
    $('[data-role="shoe-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey(getState()));
    if (!run) { setStatus(''); $('[data-slot="fe-results"]').innerHTML = ''; tellOver(); return; }
    const secs = Math.round((Date.now() - run.started) / 1000);
    if (run.status === 'running') setStatus(`Solving mesh ${run.results.length + 1} of ${run.levels.length}… ${secs} s (about a minute a mesh; the page stays usable).`);
    else if (run.status === 'error') setStatus(run.results.length ? `Mesh ${run.results.length + 1} could not be solved (${esc(run.error)}): the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : `The shell FE could not run: ${esc(run.error)}`);
    else if (run.status === 'stopped') setStatus(run.results.length ? `Stopped after mesh ${run.results.length}: the numbers below are from mesh ${Math.min(run.results.length, SHOWN_MESHES)}, and their convergence is not judged.` : 'Stopped.');
    else setStatus(`Done in ${secs} s.`);
    renderResults();
    tellOver();
  }

  /** For the tab's verdict: the load cases that pass by hand and are over in the FE, while the run is of the shoe as it is now. */
  function tellOver() {
    if (!run?.results.length || run.key !== runKey(getState())) { onOver(() => ''); return; }
    const study = shoeConvergence(run.state, run.results);
    const categories = shoeCategories(run.state, shownResults(run.results).at(-1));
    const judging = run.status === 'running' && run.levels.length > 2;
    onOver((passes) => feOverLimitHtml({
      role: 'shoe', check: 'the hand check', passes: true, judging,
      findings: categories.flatMap((c, k) => (passes[k] ? categoriesOver(c, (item) => judgedOf(study, toeVerdictId(item, `${k}-`)), `Case "${run.state.cases[k].name}", `) : [])),
    }));
  }

  function renderResults() {
    const out = $('[data-slot="fe-results"]');
    if (!run?.results.length) { out.innerHTML = ''; return; }
    const shown = shownResults(run.results);
    const last = shown.at(-1);
    const cmp = shoeFeComparison(run.state, shown);
    const categories = shoeCategories(run.state, last);
    const judging = run.status === 'running' && run.levels.length > 2;
    const study = shoeConvergence(run.state, run.results);
    const verdict = (id) => verdictCell(judgedOf(study, id), { judging });
    const meshes = run.results.map((r) => `${r.mesh.unknowns.toLocaleString('en')} unknowns`).join(', then ');
    out.innerHTML = `<p class="wrc__help" data-role="shoe-fe-mesh">Mesh: ${meshes}${run.results.length > 1 ? '; the numbers are mesh 2\'s' : ''}${run.results.length > 2 ? ', and mesh 3 judges them' : ''}. Pipe ${f1(last.geometry.L)} mm long; MPa.</p>
      ${cmp.map((lc, k) => `
      <h3 class="wrc__h3">${esc(lc.name)}: W ${lc.loads.W}, WL ${lc.loads.WL}, WC ${lc.loads.WC} kN</h3>
      ${lc.problems.length ? `<p class="wrc__help">${lc.problems.map(esc).join(' ')}</p>` : `
      <table class="wrc__table" data-role="shoe-fe-table"><thead><tr><th>Where</th><th>Kellogg, no pressure</th><th>Shell FE hot spot</th><th>FE ÷ Kellogg</th><th>Beam stress taken away</th><th>Convergence</th><th>Read at</th></tr></thead><tbody>
      ${lc.rows.map((r, i) => `<tr><td>${esc(r.label)}</td><td>${f1(r.kellogg)}</td><td>${f1(r.fe)}</td><td>${Number.isFinite(r.ratio) ? r.ratio.toFixed(2) : '—'}</td><td>${f1(r.beam)}</td>${verdict(`${k}-${i}`)}<td>${esc(whereWords(r, run.shoe, last.geometry.L))}</td></tr>`).join('')}
      </tbody></table>
      <p class="wrc__help">Corner peak (not used): ${f1(lc.cornerPeak)} MPa. ${verdictChip(judgedOf(study, `${k}-corner`))}</p>
      ${categoriesHtml(categories[k], { verdictOf: (item) => judgedOf(study, toeVerdictId(item, `${k}-`)), judging })}`}`).join('')}
      ${convergenceHtml(study, { judging })}`;
  }

  function stop(status = 'stopped') {
    clearInterval(tick);
    if (run?.worker) { run.worker.terminate(); run.worker = null; }
    if (run && run.status === 'running') run.status = status;
    render();
  }

  function start() {
    const state = structuredClone(getState());
    const problems = shoeFeCompareProblems(state);
    if (problems.length) { stop(); run = null; render(); setStatus(`The shell FE needs: ${problems.map(esc).join(' ')}`); return; }
    if (run?.worker) run.worker.terminate();
    let w;
    try { w = startWorker(); } catch (error) { run = null; render(); setStatus(`Could not start the background solver: ${esc(error.message)}`); return; }
    const shoe = feShoeFromCase(state);
    run = { key: runKey(state), state, shoe, levels: $('[data-fe="finer"]').checked ? [...FE_LEVELS] : [0], results: [], started: Date.now(), status: 'running', worker: w };
    const mine = run;
    const next = () => w.postMessage({ shoe, level: mine.levels[mine.results.length] });
    w.onmessage = (event) => {
      if (run !== mine) return;
      if (!event.data.ok) { mine.status = 'error'; mine.error = event.data.error; stop('error'); return; }
      mine.results.push(event.data.result);
      if (mine.results.length < mine.levels.length) { next(); render(); return; }
      mine.status = 'done';
      stop('done');
    };
    w.onerror = (event) => { if (run !== mine) return; mine.status = 'error'; mine.error = event.message || 'the background solver failed'; stop('error'); };
    clearInterval(tick);
    tick = setInterval(() => { if (run?.status === 'running') render(); }, 1000);
    next();
    render();
  }

  slot.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'feRun') start();
    else if (act === 'feStop') stop();
    else if (act === 'weldRun') weldRun.start(getState());
    else if (act === 'weldStop') weldRun.stop();
  });
  render();
  return { refresh: () => { refreshFatigue(); if (run) $('[data-role="shoe-fe-stale"]').hidden = !(run.results.length && run.key !== runKey(getState())); tellOver(); } };
}
