/**
 * "Solve the whole shell" on the WRC 537 tab (roadmap 3.4b): the button, the progress and the table. Loaded the first time its
 * box is opened. The model and what the numbers mean: whole-shell.js. It writes nothing back: no WRC 537 number, other FE result,
 * verdict or report reads it.
 */
import { verdictCell } from '../convergence/verdict-chip.js';
import { wholeShellJobs, wholeShellKey, wholeShellModel, wholeShellRows } from './whole-shell.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
/** The change the other attachments make, in words: under half a per cent there is none to speak of. */
export const changeText = (change) => (change === null ? '—' : Math.abs(change) < 0.005 ? 'none' : `${change > 0 ? '+' : '−'}${Math.abs(100 * change).toFixed(0)} %`);

/** host: the box's body. getVessel(): the vessel on the form. stress(MPa): in the form's unit; unit(): its name. */
export function mountWholeShell(host, { getVessel, stress, unit, announce = () => {} }) {
  host.innerHTML = `<div class="wrc__vfe-actions"><button type="button" data-act="runWholeShell">Solve the whole shell</button><button type="button" data-act="cancelWholeShell" hidden>Cancel</button></div>
    <p class="wrc__help" data-slot="wholeStatus"></p><div data-slot="wholeTable"></div>`;
  const $ = (sel) => host.querySelector(sel);
  const kept = new Map(); // key -> { done, errors }: this visit's answers
  let run = null; // { key, worker, jobs, at, started, tick }
  let note = '';

  const stop = (words) => { if (!run) return; clearInterval(run.tick); run.worker.terminate(); run = null; note = words; };

  function status(model, key) {
    if (run) {
      const s = Math.round((Date.now() - run.started) / 1000);
      return `Solving ${run.at + 1} of ${run.jobs.length}: ${run.jobs[run.at].label}… ${s} s in all.`;
    }
    if (!model.ok) return `The whole shell cannot be solved: ${model.problems.join(' ')}`;
    const at = kept.get(key); const jobs = wholeShellJobs(model);
    if (at && jobs.every((j) => at.done[j.id])) return 'Solved on the current inputs.';
    if (at?.errors.length) return `${note} Not all of it could be solved: ${at.errors.join(' ')}`.trim();
    return `${note} ${jobs.length} solves, one after another in the background: a few minutes.`.trim();
  }

  function render() {
    const model = wholeShellModel(getVessel()); const key = wholeShellKey(model);
    if (run && run.key !== key) stop('Stopped, because the inputs changed.');
    $('[data-act="runWholeShell"]').hidden = Boolean(run); $('[data-act="cancelWholeShell"]').hidden = !run;
    $('[data-act="runWholeShell"]').disabled = !model.ok;
    $('[data-slot="wholeStatus"]').textContent = status(model, key);
    const at = kept.get(key);
    if (!at || !Object.keys(at.done).length) { $('[data-slot="wholeTable"]').innerHTML = ''; return; }
    const value = (v) => (v ? `${stress(v.value)} <small>${v.location}</small>` : '…');
    const rows = wholeShellRows(model, at.done).map((r) => `<tr data-whole-row="${r.key}" data-whole-state="${r.judged ? 'judged' : r.whole && (r.alone || !r.loaded) ? 'done' : 'solving'}"><td>${esc(r.name)}</td><td>${esc(r.caseName)}</td>
      <td>${r.loaded ? value(r.alone) : '<small>no such load case: not loaded</small>'}</td><td><b>${value(r.whole)}</b></td><td>${r.loaded ? changeText(r.change) : '—'}</td>${verdictCell(r.judged, { judging: Boolean(run) })}</tr>`).join('');
    $('[data-slot="wholeTable"]').innerHTML = `<div class="wrc__vessel-wrap"><table class="wrc__table wrc__vfetable" data-role="whole-shell-table">
      <thead><tr><th>Attachment</th><th>Load case</th><th>Alone, SI (${esc(unit())})</th><th>In the whole shell, SI (${esc(unit())})</th><th>Change</th><th>Convergence</th></tr></thead><tbody>${rows}</tbody>
      <caption>Highest stress intensity of the 8 WRC points, without pressure or Kn/Kb, at the pad edge where there is a pad. Alone: this attachment by itself on the same shell. In the whole shell: every attachment in one model, each with its load case of that name. A change is what the other attachments do; it is a reason to look closer, not a pass or fail.</caption></table></div>`;
  }

  function start() {
    const model = wholeShellModel(getVessel()); const key = wholeShellKey(model);
    if (run || !model.ok) { render(); return; }
    const at = { done: {}, errors: [] }; const jobs = wholeShellJobs(model);
    kept.set(key, at); note = '';
    let worker;
    try { worker = new Worker(new URL('./whole-shell-worker.js', import.meta.url), { type: 'module' }); } catch (error) { note = `Could not start the background solver: ${error.message}`; render(); return; }
    run = { key, worker, jobs, at: 0, started: Date.now(), tick: setInterval(() => { $('[data-slot="wholeStatus"]').textContent = status(model, key); }, 1000) };
    const end = (words) => { stop(''); render(); announce(words); };
    worker.onmessage = ({ data }) => {
      if (data.start) { run.at = jobs.findIndex((j) => j.id === data.start); render(); return; }
      if (data.failed) at.errors.push(`${jobs.find((j) => j.id === data.failed).label}: ${data.error}`);
      if (data.done) { at.done[data.done] = data.result; render(); }
      if (data.finished) end(at.errors.length ? 'The whole shell: not all of it could be solved.' : 'The whole shell is solved.');
    };
    worker.onerror = (event) => { at.errors.push(event.message || 'the background solver failed.'); end('The whole shell could not be solved.'); };
    worker.postMessage({ jobs: jobs.map(({ id, input, level }) => ({ id, input, level })) });
    announce('Solving the whole shell started.');
    render();
  }

  host.addEventListener('click', (event) => {
    const act = event.target.closest?.('[data-act]')?.dataset.act;
    if (act === 'runWholeShell') start();
    if (act === 'cancelWholeShell') { stop('Cancelled.'); render(); announce('Solving the whole shell cancelled.'); }
  });
  render();
  return { refresh: render, get running() { return run !== null; }, destroy: () => stop('') };
}
