/**
 * Roadmap 2.1: the Local modeller's group of buttons for a calculator tab's attachment (the Pipe trunnion and Branch
 * connection tabs), in the Assembly card: open the tab's attachment here, send the model's back, and run the tab's own
 * shell FE on it, mesh by mesh, with the results in the Results card. What each does is the tab's `link`; nothing here
 * is a solver.
 */
import './trunnion-link.css';

/**
 * `after`: the element the buttons go after; `resultsBefore`: the element the FE's results go before. `link`:
 *  - id, group, select: the element's id and the names of the group and its list; tab: the tab's name in a sentence;
 *  - open, send, run: each button's [words, title]; needs: what must be saved on the tab before a run;
 *  - ids(features), read(features, id) (throws its reasons), stored() → { case, saved }, sendToTab(features, id), url;
 *  - fe() → { plan(features, id, case) → { state, reasons, case, message, padFromTab }, view(case, results), html(view,
 *    options), LIMITS, FE_LEVELS, shownResults }, loaded on the first run; worker().
 */
export function mountTabLink(after, link, { resultsBefore, getDocument, openFromTab, go = (url) => globalThis.location.assign(url) }) {
  const doc = after.ownerDocument;
  const host = doc.createElement('div');
  host.id = link.id;
  host.className = 'trunnion-link';
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', link.group);
  const button = (act) => `<button type="button" data-act="${act}" title="${link[act][1]}">${link[act][0]}</button>`;
  host.innerHTML = `${button('open')}
    <select aria-label="${link.select}" hidden></select>
    ${button('send')}
    ${button('run')}
    <button type="button" data-act="stop" hidden>Stop</button>
    <p role="status" data-role="${link.id}-status"></p>`;
  after.after(host);
  const results = doc.createElement('div');
  results.className = 'trunnion-fe';
  results.dataset.role = `${link.id}-results`;
  resultsBefore.before(results);
  const $ = (sel) => host.querySelector(sel);
  const which = $('select');
  const say = (text) => { $(`[data-role="${link.id}-status"]`).textContent = text; };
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
    const ids = link.ids(getDocument().features);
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
    const stored = link.stored();
    link.read(features, which.value); // its reasons, before anything loads
    if (!stored.saved) { say(`Input required: ${link.needs}, and nothing is saved there yet. Enter them on that tab first.`); return; }
    const mine = { worker: link.worker(), results: [] };
    run = mine;
    results.replaceChildren();
    $('[data-act="stop"]').hidden = false;
    refreshButtons();
    say('Starting the shell FE…');
    const fe = await link.fe();
    if (run !== mine) return;
    const plan = fe.plan(features, which.value, stored.case);
    if (plan.state === 'INPUT_REQUIRED') { end(`Input required on the ${link.tab}: ${plan.reasons.join(', ')}.`); return; }
    if (plan.state !== 'READY') { end(`The shell FE needs: ${plan.reasons.join(' ')}`); return; }
    const next = () => {
      say(`Solving mesh ${mine.results.length + 1} of ${fe.FE_LEVELS.length}… the page stays usable.`);
      mine.worker.postMessage({ ...plan.message, level: fe.FE_LEVELS[mine.results.length] });
    };
    const show = () => {
      results.innerHTML = fe.html(fe.view(plan.case, mine.results), { limits: fe.LIMITS, padFromTab: plan.padFromTab, judging: run === mine && mine.results.length < fe.FE_LEVELS.length });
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
      else if (act === 'send') { link.sendToTab(getDocument().features, which.value); go(link.url); }
      else if (act === 'run') await start();
      else if (act === 'stop') stopRun();
    } catch (error) { if (run) end(error.message); else say(error.message); }
  });
  refresh();
  return { refresh };
}
