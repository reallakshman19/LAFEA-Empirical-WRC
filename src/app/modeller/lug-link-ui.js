/**
 * Roadmap 2.1: the Local modeller's part for a lug on the WRC 537 tab (lug-link.js does the work).
 *  - "Open the WRC 537 tab's lug": the lug selected there on its shell, replacing the model as one step (Undo brings the
 *    model back). The tab's "Open in modeller" button arrives here the same way (modeller.html#wrc-lug).
 *  - "Send the lug to the WRC 537 tab": its sizes and place go into the tab's vessel, and the tab opens.
 *  - "Run the lug shell FE": the tab's own FE on this model's lug, with the loads of the load case selected on the tab.
 */
import './trunnion-link.css';
import { lugChanges, lugIds, mergeLug, readLug } from './lug-link.js';
import { SUBVIEW_KEY, arrivalKey } from './tab-arrival.js';
import { normalizeVessel, vesselFromCase } from '../wrc/vessel-model.js';
import { DEFAULT_CASE } from '../wrc/wrc-calc.js';

export const WRC_TAB_URL = './index.html#EMPIRICAL';
/** Where the WRC 537 tab keeps its vessel (wrc-panel.js). */
export const VESSEL_KEY = 'lafea-emp-app/wrc-vessel';

/** The tab's saved vessel, or its starting example when nothing is saved: { vessel, saved }. */
export function storedVessel(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(VESSEL_KEY);
    if (raw) return { vessel: normalizeVessel(JSON.parse(raw)), saved: true };
  } catch { /* unreadable: the starting vessel, as on the tab */ }
  return { vessel: vesselFromCase(DEFAULT_CASE), saved: false };
}

/** Writes the lug in `features` into the tab's vessel, with what it changed and the vessel before. Returns the changes. */
export function sendLugToTab(features, id, storage = globalThis.localStorage) {
  const read = readLug(features, id);
  const { vessel: before, saved } = storedVessel(storage);
  if (!saved) throw new Error('The WRC 537 tab has nothing saved yet. Open it and enter a lug first: its loads and allowables are not in this model.');
  const after = mergeLug(before, read);
  const changes = lugChanges(before, after);
  storage.setItem(VESSEL_KEY, JSON.stringify(after));
  storage.setItem(arrivalKey('wrc-lug'), JSON.stringify({ before, changes }));
  storage.setItem(SUBVIEW_KEY, 'WRC');
  return changes;
}

/** `after`: the element the buttons go after; `resultsBefore`: the element the FE's results go before. */
export function mountLugLink(after, { resultsBefore, getDocument, openFromTab, go = (url) => globalThis.location.assign(url), worker = () => new Worker(new URL('../lafea/nozzle-worker.js', import.meta.url), { type: 'module' }) }) {
  const doc = after.ownerDocument;
  const host = doc.createElement('div');
  host.id = 'lug-link';
  host.className = 'trunnion-link';
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', 'WRC 537 tab\'s lug');
  host.innerHTML = `<button type="button" data-act="open" title="The lug selected on the WRC 537 tab, on its shell. It replaces this model; Undo brings it back.">Open the WRC 537 tab's lug</button>
    <select aria-label="Lug to use" hidden></select>
    <button type="button" data-act="send" title="The shell and lug sizes and the lug's place go to the WRC 537 tab; the loads, corrosion, pressure, allowables and pad there stay. The tab can put its vessel back.">Send the lug to the WRC 537 tab</button>
    <button type="button" data-act="run" title="The WRC 537 tab's own shell FE on this lug, three meshes, with the load case selected on that tab.">Run the lug shell FE</button>
    <button type="button" data-act="stop" hidden>Stop</button>
    <p role="status" data-role="lug-link-status"></p>`;
  after.after(host);
  const results = doc.createElement('div');
  results.className = 'trunnion-fe';
  results.dataset.role = 'lug-link-results';
  resultsBefore.before(results);
  const $ = (sel) => host.querySelector(sel);
  const which = $('select');
  const say = (text) => { $('[data-role="lug-link-status"]').textContent = text; };
  let run = null; // { worker, shown: the shown mesh's result, show(result, judging) }

  function end(text) {
    run?.worker.terminate();
    run = null;
    $('[data-act="stop"]').hidden = true;
    say(text);
    refreshButtons();
  }
  function refreshButtons() {
    const none = !which.options.length;
    $('[data-act="send"]').disabled = none;
    $('[data-act="run"]').disabled = none || run !== null;
  }
  function refresh() {
    const ids = lugIds(getDocument().features);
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
  /** Ends a run that will not be judged: what is shown stays, and says so. */
  function endUnjudged(text, why) {
    const { shown, show } = run;
    if (shown) show({ ...shown, convergence: null, convergenceError: why }, false);
    end(shown ? `${text} The numbers below are from the shown mesh, and their convergence is not judged.` : text);
  }

  async function start() {
    const { features } = getDocument();
    readLug(features, which.value); // its reasons, before anything loads
    const stored = storedVessel();
    if (!stored.saved) { say('Input required: the loads are the WRC 537 tab\'s, and nothing is saved there yet. Enter the lug on that tab first.'); return; }
    const mine = { worker: worker(), shown: null };
    run = mine;
    results.replaceChildren();
    $('[data-act="stop"]').hidden = false;
    refreshButtons();
    say('Starting the shell FE…');
    const [fe, { feErrorText, lugFeHtml }] = await Promise.all([import('./lug-link-fe.js'), import('./lug-link-results.js')]);
    if (run !== mine) return;
    const plan = fe.lugFePlan(features, which.value, stored.vessel);
    if (plan.state === 'INPUT_REQUIRED') { end(`Input required on the WRC 537 tab: ${plan.reasons.join(', ')}.`); return; }
    if (plan.state !== 'READY') { end(`The shell FE needs a case WRC 537 can read: ${plan.reasons.join(' ')}`); return; }
    mine.show = (result, judging) => { results.innerHTML = lugFeHtml(fe.lugFeView(plan, result), { plan, result, judging }); };
    const failed = (why) => { if (run === mine) endUnjudged(`${mine.shown ? 'A judging mesh' : 'The shell FE'} could not be solved: ${feErrorText(why)}`, feErrorText(why)); };
    mine.worker.onerror = (event) => failed(event.message || 'the background solver failed');
    mine.worker.onmessage = ({ data }) => {
      if (run !== mine) return;
      if (!data.ok) { failed(data.error); return; }
      const first = !mine.shown;
      mine.shown = data.result;
      mine.show(data.result, Boolean(data.partial));
      if (first) results.scrollIntoView({ block: 'nearest' });
      if (data.partial) say('Solved. A coarser and a finer mesh now judge the numbers: about three times as long again. The page stays usable.');
      else end('Shell FE done.');
    };
    say('Solving the shell FE… it takes about 1 to 2 minutes; the page stays usable.');
    mine.worker.postMessage(plan.message);
  }

  host.addEventListener('click', async (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    try {
      if (act === 'open') openFromTab();
      else if (act === 'send') { sendLugToTab(getDocument().features, which.value); go(WRC_TAB_URL); }
      else if (act === 'run') await start();
      else if (act === 'stop') endUnjudged('Stopped.', 'stopped before it was judged');
    } catch (error) { if (run) end(error.message); else say(error.message); }
  });
  refresh();
  return { refresh };
}
