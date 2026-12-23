/**
 * Branch connection tab, the section "How much the weld matters": solves both joints (branch-joint.js) on request, each in
 * its own Web Worker so the two run side by side, and shows them beside each other. The tab's own FE is not touched.
 */
import { FE_LEVELS, shownResults } from '../convergence/convergence-view.js';
import { esc } from '../ui-kit/fields.js';
import { runBranchCase } from './branch-case.js';
import { branchFeProblems, branchFeSpec } from './branch-fe-spec.js';
import { JOINTS, JOINT_LIMITS, jointConvergence, jointSpecs, jointWeldLeg } from './branch-joint.js';
import { jointConvergenceHtml, jointNoteHtml, jointSketchSvg, jointSummary, jointTableHtml } from './branch-joint-view.js';

/** getState gives the tab's case; startWorker a branch worker. Returns { refresh, finished, destroy }. */
export function mountBranchJoint(host, { getState, startWorker }) {
  host.innerHTML = `
    <h2 class="wrc__h3">How much the weld matters</h2>
    <p class="wrc__help">The shell FE above joins the two pipes at one line, which is the joint that gives most. This solves the same branch twice, joined at that line and as one rigid piece over the fillet weld's leg, and puts k, C and the hot spots side by side. No number above changes.</p>
    <div data-slot="joint-sketch"></div>
    <div class="shoe__actions">
      <button type="button" data-act="jointRun">Compare the two joints</button>
      <button type="button" data-act="jointStop" hidden>Stop the comparison</button>
      <label><input type="checkbox" data-joint="finer" checked> Then two finer meshes of each joint, to judge their convergence</label>
    </div>
    <div data-role="branch-joint-status" aria-live="polite"></div>
    <div data-role="branch-joint-stale" hidden><p class="wrc__help"><strong>The inputs have changed since this comparison.</strong> Run it again.</p></div>
    <div data-slot="joint-results"></div>
    <details class="wrc__limits"><summary>Limits of the comparison</summary><ol data-role="joint-limits">${JOINT_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>`;
  const $ = (sel) => host.querySelector(sel);
  let run = null;
  let tick = null;

  const inputs = () => {
    const state = getState();
    const spec = branchFeSpec(state);
    const leg = jointWeldLeg(runBranchCase(state).reinforcement);
    return { spec, leg, dims: { runWall: spec.runWall, branchWall: spec.branchWall, padThickness: spec.pad?.thickness ?? 0, leg }, key: JSON.stringify([spec, leg]) };
  };
  const setStatus = (text) => { $('[data-role="branch-joint-status"]').innerHTML = text ? `<p class="wrc__help">${text}</p>` : ''; };
  const counts = () => JOINTS.map(({ id }) => run.results[id].length);
  const studies = () => Object.fromEntries(JOINTS.map(({ id }) => [id, run.results[id].length ? jointConvergence(id, run.results[id]) : null]));
  const shownNumbers = () => JOINTS.map(({ id }) => shownResults(run.results[id]).at(-1)?.joint ?? null);

  function status() {
    if (!run) return;
    const secs = Math.round((Date.now() - run.started) / 1000);
    const total = run.levels.length;
    const [line, rigid] = counts();
    if (run.status === 'running') setStatus(`Solving both joints: ${line} and ${rigid} of ${total} mesh${total > 1 ? 'es' : ''} done… ${secs} s (the page stays usable).`);
    else if (run.status === 'done') setStatus(`Done in ${secs} s.`);
    else setStatus(`${run.status === 'error' ? `The comparison could not finish: ${esc(run.error)}` : 'Stopped.'}${line && rigid ? ' The numbers below are from the meshes solved, and their convergence is not judged.' : ''}`);
  }

  function results() {
    const running = run?.status === 'running';
    $('[data-act="jointRun"]').disabled = running;
    $('[data-act="jointStop"]').hidden = !running;
    const out = $('[data-slot="joint-results"]');
    // Both joints on the same meshes, or nothing: a coarse number is never put beside a finer one.
    if (!run || Math.min(...counts()) === 0) { out.innerHTML = ''; return; }
    const [line, rigid] = shownNumbers();
    const same = shownResults(run.results.line).length === shownResults(run.results.rigid).length;
    if (running && !same) return;
    const judging = running && run.levels.length > 2;
    const all = studies();
    const mesh = JOINTS.map(({ id, name }) => `${name.toLowerCase()} ${shownResults(run.results[id]).at(-1).mesh.unknowns.toLocaleString('en')}`).join(', ');
    out.innerHTML = same ? `<p data-role="branch-joint-summary">${esc(jointSummary(line, rigid))}</p><p class="wrc__help">Unknowns in the numbers shown: ${mesh}.</p>${jointTableHtml(line, rigid, all, { judging })}${jointNoteHtml(run.leg, line)}${jointConvergenceHtml(all, { judging })}`
      : '<p class="wrc__help">One joint stopped a mesh behind the other, so they are not put side by side. Run the comparison again.</p>';
  }

  function stop(why = 'stopped') {
    clearInterval(tick);
    if (!run) return;
    for (const w of run.workers) w.terminate();
    run.workers = [];
    if (run.status === 'running') run.status = why;
    status();
    results();
  }

  function start() {
    stop();
    run = null;
    const { spec, leg, dims, key } = inputs();
    const problems = branchFeProblems(getState());
    if (leg === null) problems.push('the reinforcement check above complete, because the weld leg comes from it.');
    results();
    if (problems.length) { setStatus(`The comparison needs: ${problems.map(esc).join(' ')}`); return; }
    const specs = jointSpecs(spec, leg);
    const mine = { key, leg, dims, levels: $('[data-joint="finer"]').checked ? [...FE_LEVELS] : [0], results: { line: [], rigid: [] }, workers: [], started: Date.now(), status: 'running' };
    run = mine;
    const fail = (message) => { if (run !== mine || mine.status !== 'running') return; mine.error = message; stop('error'); };
    try {
      for (const { id } of JOINTS) {
        const w = startWorker();
        mine.workers.push(w);
        const next = () => w.postMessage({ spec: specs[id], level: mine.levels[mine.results[id].length] });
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
  }

  host.addEventListener('click', (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'jointRun') start();
    else if (act === 'jointStop') stop();
  });

  return {
    /** After an input changed: the sketch, and whether the numbers are out of date. */
    refresh() {
      const { dims, key } = inputs();
      const whole = dims.leg > 0 && dims.runWall > 0 && dims.branchWall > 0;
      $('[data-slot="joint-sketch"]').innerHTML = whole ? jointSketchSvg(dims) : '';
      $('[data-role="branch-joint-stale"]').hidden = !(run && Math.min(...counts()) > 0 && run.key !== key);
    },
    /** The finished comparison of the case as it stands now, for the record; null when there is none. */
    finished() {
      if (run?.status !== 'done' || run.key !== inputs().key) return null;
      const [line, rigid] = shownNumbers();
      return { leg: run.leg, dims: run.dims, line, rigid, studies: studies() };
    },
    destroy() { stop(); host.replaceChildren(); },
  };
}
