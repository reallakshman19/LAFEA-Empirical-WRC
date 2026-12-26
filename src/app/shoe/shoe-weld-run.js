/**
 * The pipe shoe solved with its weld, for the fatigue screen (docs/FATIGUE.md section 14): the model of the tab's shoe, why there is no result yet, and the box
 * with its button. The runs themselves are the WRC 537 tab's (wrc-weld-run.js createWeldRun). Pure; no DOM.
 */
import { shoePlateRanges, shoeStationRanges } from '../fatigue/fatigue-ranges.js';
import { feShoeFromCase, shoeFeCompareProblems } from './shoe-fe-compare.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const MESHES = 3;

/** The tab's shoe as the run solves it: { input (null while something is missing), needs: sentences, key }. The loads are not in it: a new load needs no new run. */
export function shoeWeldModel(state) {
  const needs = shoeFeCompareProblems(state);
  if (needs.length) return { input: null, needs, key: null };
  const input = feShoeFromCase(state);
  return { input, needs, key: JSON.stringify(input) };
}

/** Both sides of the weld: the pipe's, then the plates'. */
export const shoeWeldRanges = (...args) => [...shoeStationRanges(...args), ...shoePlateRanges(...args)];

/** Why the screen has no result, in words, or null for a finished run. */
export function shoeWeldProblem(run) {
  const none = (problem) => `No fatigue result: ${problem}`;
  if (run.needs?.length) return none(`the shoe with its weld needs: ${run.needs.join(' ')}`);
  return run.state === 'done' ? null : none({
    none: 'it needs the shoe solved with its weld. Press "Solve with the weld" above.', stale: 'the shoe has changed since it was solved with its weld. Press "Solve with the weld" again.',
    running: 'the shoe with its weld is still solving.', stopped: 'the run with the weld was stopped. Press "Solve with the weld" again.', error: `the shoe could not be solved with its weld (${run.error}).`,
  }[run.state]);
}

/** The box above the screen: what the run is, its button, and where it stands. */
export function shoeWeldBoxHtml(run) {
  const say = (text, role = 'state') => `<p class="wrc__help" data-role="shoe-weld-${role}">${text}</p>`;
  const state = run.state === 'running' ? say(`Solving: ${run.solved} of ${MESHES} meshes done… ${run.seconds ?? 0} s (the page stays usable).`)
    : run.state === 'done' ? say('Solved. The screen below reads both sides of the weld, for every load case.')
      : run.state === 'error' ? say(`It could not be solved: ${esc(run.error)}`) : run.state === 'stopped' ? say('Stopped.')
        : run.state === 'stale' ? say('The shoe has changed since the last run with the weld. Solve it again.') : '';
  const button = run.needs?.length ? say(`<strong>${run.needs.map(esc).join(' ')}</strong>`, 'needs') : run.state === 'done' ? ''
    : `<div class="shoe__actions">${run.state === 'running' ? '<button type="button" data-act="weldStop">Stop</button>' : '<button type="button" data-act="weldRun">Solve with the weld</button>'}</div>`;
  return `<div data-role="shoe-weld-run"><h4 class="wrc__h3">Solve with the weld</h4>
    ${say('The run above joins the plates to the pipe along a line and has no weld, so it reads the stress beside the weld too low. This solves the shoe again with its fillet weld in the model, on three meshes in the background, for the fatigue screen alone. No number above changes.', 'about')}
    ${button}
    <div aria-live="polite">${state}</div></div>`;
}
