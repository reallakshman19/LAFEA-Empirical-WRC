/**
 * Roadmap 2.1: the Local modeller's part for the Pipe trunnion tab (trunnion-link.js does the work).
 *  - "Open the Pipe trunnion tab's trunnion": the tab's trunnion on its pipe, replacing the model as one step (Undo
 *    brings the model back). The tab's "Open in modeller" button arrives here the same way (modeller.html#pipe-trunnion).
 *  - "Send the trunnion to the Pipe trunnion tab": its sizes go into the tab's case, and the tab opens.
 *  - "Run the trunnion shell FE": the tab's own FE on this model's trunnion, with the tab's loads and allowables, beside
 *    Kellogg; and whether WRC 537 covers the trunnion, with its reason. Nothing here is a solver.
 */
import './trunnion-link.css';
import { mergeTrunnion, readTrunnion, trunnionChanges, trunnionIds } from './trunnion-link.js';
import { SUBVIEW_KEY, arrivalKey } from './tab-arrival.js';
import { TRUNNION_CASE_KEY } from '../trunnion/trunnion-lazy.js';
import { normalizeTrunnionCase } from '../trunnion/trunnion-case.js';

export const TRUNNION_TAB_URL = './index.html#EMPIRICAL';

/** The tab's saved case, or its starting example when nothing is saved: { case, saved }. */
export function storedTrunnionCase(storage = globalThis.localStorage) {
  let raw = null;
  try { raw = JSON.parse(storage?.getItem(TRUNNION_CASE_KEY) ?? 'null'); } catch { /* unreadable: the starting case */ }
  return { case: normalizeTrunnionCase(raw ?? undefined), saved: raw !== null };
}

/** Writes the trunnion in `features` into the tab's case, with what it changed and the case before. Returns the changes. */
export function sendTrunnionToTab(features, id, storage = globalThis.localStorage) {
  const before = storedTrunnionCase(storage).case;
  const after = mergeTrunnion(before, readTrunnion(features, id));
  const changes = trunnionChanges(before, after);
  storage.setItem(TRUNNION_CASE_KEY, JSON.stringify(after));
  storage.setItem(arrivalKey('pipe-trunnion'), JSON.stringify({ before, changes }));
  storage.setItem(SUBVIEW_KEY, 'TRUNNION');
  return changes;
}

/** `after`: the element the buttons go after; `resultsBefore`: the element the FE's results go before. */
export function mountTrunnionLink(after, { resultsBefore, getDocument, openFromTab, go = (url) => globalThis.location.assign(url), worker = () => new Worker(new URL('../trunnion/trunnion-worker.js', import.meta.url), { type: 'module' }) }) {
  const doc = after.ownerDocument;
  const host = doc.createElement('div');
  host.id = 'trunnion-link';
  host.className = 'trunnion-link';
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', 'Pipe trunnion tab');
  host.innerHTML = `<button type="button" data-act="open" title="The Pipe trunnion tab's trunnion on its pipe, half way along it. It replaces this model; Undo brings it back.">Open the Pipe trunnion tab's trunnion</button>
    <select aria-label="Pipe trunnion to use" hidden></select>
    <button type="button" data-act="send" title="The pipe, trunnion and pad sizes go to the Pipe trunnion tab; the loads, allowables, tolerances and weld there stay. The tab can put its case back.">Send the trunnion to the Pipe trunnion tab</button>
    <button type="button" data-act="run" title="The Pipe trunnion tab's own shell FE on this trunnion, three meshes, with the loads typed on that tab.">Run the trunnion shell FE</button>
    <button type="button" data-act="stop" hidden>Stop</button>
    <p role="status" data-role="trunnion-link-status"></p>`;
  after.after(host);
  const results = doc.createElement('div');
  results.className = 'trunnion-fe';
  results.dataset.role = 'trunnion-link-results';
  resultsBefore.before(results);
  const $ = (sel) => host.querySelector(sel);
  const which = $('select');
  const say = (text) => { $('[data-role="trunnion-link-status"]').textContent = text; };
  let run = null;

  function end(text) {
    run?.worker.terminate();
    run = null;
    $('[data-act="stop"]').hidden = true;
    say(text);
    refreshButtons();
  }
  function stopRun() {
    const stopped = run;
    const solved = stopped?.results.length;
    end(solved ? `Stopped after mesh ${solved}: ${stopped.numbersFrom()}.` : 'Stopped.');
    if (solved) stopped.show();
  }
  function refreshButtons() {
    const none = !which.options.length;
    $('[data-act="send"]').disabled = none;
    $('[data-act="run"]').disabled = none || run !== null;
  }
  function refresh() {
    const { features } = getDocument();
    const ids = trunnionIds(features);
    const prior = which.value;
    which.replaceChildren(...ids.map((p) => new Option(p, p)));
    if (ids.includes(prior)) which.value = prior;
    which.hidden = ids.length < 2;
    // A result belongs to the model it was run on.
    if (run) end('Stopped: the model changed.');
    else if (results.childElementCount) say('The model changed since the shell FE ran, so its results were cleared. Run it again.');
    else say('');
    results.replaceChildren();
    refreshButtons();
  }

  async function start() {
    const { features } = getDocument();
    const stored = storedTrunnionCase();
    readTrunnion(features, which.value); // its reasons, before anything loads
    if (!stored.saved) { say('Input required: the loads, allowables and tolerances are the Pipe trunnion tab\'s, and nothing is saved there yet. Enter them on that tab first.'); return; }
    const mine = { worker: worker(), results: [] };
    run = mine;
    results.replaceChildren();
    $('[data-act="stop"]').hidden = false;
    refreshButtons();
    say('Starting the shell FE…');
    const [fe, { trunnionFeHtml }] = await Promise.all([import('./trunnion-link-fe.js'), import('./trunnion-link-results.js')]);
    if (run !== mine) return;
    const plan = fe.trunnionFePlan(features, which.value, stored.case);
    if (plan.state === 'INPUT_REQUIRED') { end(`Input required on the Pipe trunnion tab: ${plan.reasons.join(', ')}.`); return; }
    if (plan.state !== 'READY') { end(`The shell FE needs: ${plan.reasons.join(' ')}`); return; }
    const next = () => {
      say(`Solving mesh ${mine.results.length + 1} of ${fe.FE_LEVELS.length}… the page stays usable.`);
      mine.worker.postMessage({ input: plan.input, level: fe.FE_LEVELS[mine.results.length] });
    };
    const show = () => {
      results.innerHTML = trunnionFeHtml(fe.trunnionFeView(plan.case, mine.results), { limits: fe.TRUNNION_FE_LIMITS, padFromTab: plan.padFromTab, judging: run === mine && mine.results.length < fe.FE_LEVELS.length });
    };
    const numbersFrom = () => `the numbers below are from mesh ${fe.shownResults(mine.results).length}, and their convergence is not judged`;
    Object.assign(mine, { show, numbersFrom });
    const failed = (why) => {
      if (run !== mine) return;
      if (!mine.results.length) { end(`The shell FE could not run: ${why}`); return; }
      const at = mine.results.length;
      end(`Mesh ${at + 1} could not be solved (${why}): ${numbersFrom()}.`);
      show();
    };
    mine.worker.onerror = (event) => failed(event.message || 'the background solver failed');
    mine.worker.onmessage = ({ data }) => {
      if (run !== mine) return;
      if (!data.ok) { failed(data.error); return; }
      mine.results.push(data.result);
      show();
      if (mine.results.length === 1) results.scrollIntoView({ block: 'nearest' });
      if (mine.results.length < fe.FE_LEVELS.length) next();
      else end('Shell FE done.');
    };
    next();
  }

  host.addEventListener('click', async (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    try {
      if (act === 'open') openFromTab();
      else if (act === 'send') { sendTrunnionToTab(getDocument().features, which.value); go(TRUNNION_TAB_URL); }
      else if (act === 'run') await start();
      else if (act === 'stop') stopRun();
    } catch (error) { if (run) end(error.message); else say(error.message); }
  });
  refresh();
  return { refresh };
}
