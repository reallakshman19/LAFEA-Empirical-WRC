/**
 * The section "How much the weld matters" of a tab: solves both joints (joints.js) on request, each in its own Web Worker
 * so the two run side by side, and shows them beside each other. The tab's own FE is not touched. What is welded, its
 * numbers and its words come from the tab:
 *  - name: 'branch' or 'trunnion' (the data-role names); intro, limits: the words;
 *  - inputs(state): { specs: { line, rigid }, dims, leg, key }, key all that a solve depends on;
 *  - problems(state): what stops the solve, as sentences; needs(state): what the sketch waits for ('' when nothing);
 *  - message(spec, level): what the tab's worker takes;
 *  - numbers(result, state): the numbers of one mesh; study(joint, [{ mesh, joint: numbers }]): them judged;
 *  - sketch(dims), summary(line, rigid), table(line, rigid, studies, { judging }), note(leg, line, state): HTML or words;
 *  - waits: the run button is off while problems(state) has any, and says which (the trunnion tab);
 *  - follows: the numbers also depend on inputs outside the key (the loads), so they are worked out again as those change.
 */
import { FE_LEVELS, shownResults } from '../convergence/convergence-view.js';
import { esc } from '../ui-kit/fields.js';
import { runNeedsHtml, showRunNeeds } from '../ui-kit/field-view.js';
import { JOINTS } from './joints.js';
import { jointConvergenceHtml, jointDrawable } from './joint-view.js';

/** getState gives the tab's case; startWorker one of its workers; onRun is told when a run starts, moves or ends.
 * Returns { refresh, finished, runOf, destroy }. */
export function mountJointPanel(host, { getState, startWorker, tab, onRun = () => {} }) {
  const role = (what) => `${tab.name}-joint-${what}`;
  host.innerHTML = `
    <h2 class="wrc__h3">How much the weld matters</h2>
    <p class="wrc__help">${esc(tab.intro)}</p>
    <div data-slot="joint-sketch"></div>
    <div class="shoe__actions">
      <button type="button" data-act="jointRun">Compare the two joints</button>
      <button type="button" data-act="jointStop" hidden>Stop the comparison</button>
      <label><input type="checkbox" data-joint="finer" checked> Then two finer meshes of each joint, to judge their convergence</label>
    </div>
    ${runNeedsHtml(role('waits'))}
    <div data-role="${role('status')}" aria-live="polite"></div>
    <div data-role="${role('stale')}" hidden><p class="wrc__help"><strong>The inputs have changed since this comparison.</strong> Run it again.</p></div>
    <div data-slot="joint-results"></div>
    <details class="wrc__limits"><summary>Limits of the comparison</summary><ol data-role="joint-limits">${tab.limits.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>`;
  const $ = (sel) => host.querySelector(sel);
  let run = null;
  let tick = null;

  const setStatus = (text) => { $(`[data-role="${role('status')}"]`).innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };
  const counts = () => JOINTS.map(({ id }) => run.results[id].length);
  // The case the numbers are for: as it stands now while it has the run's key, else as it was at the run.
  const caseOf = () => (tab.inputs(getState()).key === run.key ? getState() : run.state);
  const studies = (state) => Object.fromEntries(JOINTS.map(({ id }) => [id, run.results[id].length ? tab.study(id, run.results[id].map((r) => ({ mesh: r.mesh, joint: tab.numbers(r, state) }))) : null]));
  const shownNumbers = (state) => JOINTS.map(({ id }) => { const r = shownResults(run.results[id]).at(-1); return r ? tab.numbers(r, state) : null; });

  function status() {
    if (!run) return;
    const secs = Math.round(((run.ended ?? Date.now()) - run.started) / 1000);
    const total = run.levels.length;
    const [line, rigid] = counts();
    if (run.status === 'running') setStatus(`Solving both joints: ${line} and ${rigid} of ${total} mesh${total > 1 ? 'es' : ''} done… ${secs} s (the page stays usable).`);
    else if (run.status === 'done') setStatus(`Done in ${secs} s.`);
    else setStatus(`${run.status === 'error' ? `The comparison could not finish: ${esc(run.error)}` : 'Stopped.'}${line && rigid ? ' The numbers below are from the meshes solved, and their convergence is not judged.' : ''}`);
  }

  /** The run button; what the note above it already asks for (the weld leg) is not said twice. */
  function showButton() {
    const state = getState();
    const problems = tab.waits ? tab.problems(state) : [];
    const said = tab.needs?.(state) ?? '';
    showRunNeeds($('[data-act="jointRun"]'), $(`[data-role="${role('waits')}"]`), { running: run?.status === 'running' || problems.length > 0, problems: problems.filter((p) => !said.startsWith(p)) });
  }

  function results() {
    const running = run?.status === 'running';
    showButton();
    $('[data-act="jointStop"]').hidden = !running;
    const out = $('[data-slot="joint-results"]');
    // Both joints on the same meshes, or nothing: a coarse number is never put beside a finer one.
    if (!run || Math.min(...counts()) === 0) { out.innerHTML = ''; return; }
    const same = shownResults(run.results.line).length === shownResults(run.results.rigid).length;
    if (running && !same) return;
    if (!same) { out.innerHTML = '<p class="wrc__help">One joint stopped a mesh behind the other, so they are not put side by side. Run the comparison again.</p>'; return; }
    const judging = running && run.levels.length > 2;
    const state = caseOf();
    const [line, rigid] = shownNumbers(state);
    const all = studies(state);
    const mesh = JOINTS.map(({ id, name }) => `${name.toLowerCase()} ${shownResults(run.results[id]).at(-1).mesh.unknowns.toLocaleString('en')}`).join(', ');
    out.innerHTML = `<p data-role="${role('summary')}">${esc(tab.summary(line, rigid))}</p><p class="wrc__help">Unknowns in the numbers shown: ${mesh}.</p>${tab.table(line, rigid, all, { judging })}${tab.note(run.leg, line, state)}${jointConvergenceHtml(all, { judging })}`;
  }

  function stop(why = 'stopped') {
    clearInterval(tick);
    if (!run) return;
    for (const w of run.workers) w.terminate();
    run.workers = [];
    if (run.status === 'running') { run.status = why; run.ended = Date.now(); }
    status();
    results();
    onRun();
  }

  function start() {
    stop();
    run = null;
    results();
    const state = structuredClone(getState());
    const problems = tab.problems(state);
    if (problems.length) { setStatus(`The comparison needs: ${problems.map(esc).join(' ')}`); onRun(); return; }
    const { specs, leg, dims, key } = tab.inputs(state);
    const mine = { key, leg, dims, state, levels: $('[data-joint="finer"]').checked ? [...FE_LEVELS] : [0], results: { line: [], rigid: [] }, workers: [], started: Date.now(), status: 'running' };
    run = mine;
    const fail = (message) => { if (run !== mine || mine.status !== 'running') return; mine.error = message; stop('error'); };
    try {
      for (const { id } of JOINTS) {
        const w = startWorker();
        mine.workers.push(w);
        const next = () => w.postMessage(tab.message(specs[id], mine.levels[mine.results[id].length]));
        w.onmessage = (event) => {
          if (run !== mine || mine.status !== 'running') return;
          if (!event.data.ok) { fail(event.data.error); return; }
          mine.results[id].push(event.data.result);
          if (mine.results[id].length < mine.levels.length) next();
          if (counts().every((n) => n === mine.levels.length)) { stop('done'); return; }
          status();
          results();
        };
        w.onerror = (event) => fail(event.message || 'the background solver failed');
        next();
      }
    } catch (error) { fail(error.message); return; }
    tick = setInterval(status, 1000);
    status();
    results();
    refresh();
    onRun();
  }

  /** After an input changed: the sketch, and whether the numbers are out of date. */
  function refresh() {
    const state = getState();
    const { dims, key } = tab.inputs(state);
    const needs = tab.needs?.(state) ?? '';
    const whole = !needs && jointDrawable(dims);
    $('[data-slot="joint-sketch"]').innerHTML = whole ? tab.sketch(dims) : needs ? `<p class="wrc__help" data-role="${role('needs')}">${esc(needs)}</p>` : '';
    $(`[data-role="${role('stale')}"]`).hidden = !(run && Math.min(...counts()) > 0 && run.key !== key);
    if (tab.follows) results(); else showButton();
  }

  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'jointRun') start();
    else if (act === 'jointStop') stop();
  });

  return {
    refresh,
    /** The finished comparison of the case as it stands now, for the record; null when there is none. */
    finished() {
      const state = getState();
      if (run?.status !== 'done' || run.key !== tab.inputs(state).key) return null;
      const [line, rigid] = shownNumbers(state);
      return { leg: run.leg, dims: run.dims, line, rigid, studies: studies(state) };
    },
    /**
     * One joint's run for the case as it stands now, for a reader that must not use anything else: { state, needs,
     * error, results }. state: 'none', 'stale' (the inputs changed since), 'running', 'stopped', 'error' or 'done'.
     */
    runOf(id) {
      const state = getState();
      if (!run) return { state: 'none', needs: tab.problems(state), results: [] };
      if (run.key !== tab.inputs(state).key) return { state: 'stale', results: [] };
      return { state: run.status, error: run.error, results: run.status === 'done' ? [...run.results[id]] : [] };
    },
    destroy() { stop(); host.replaceChildren(); },
  };
}
