/**
 * The run with the rigid weld, as a fatigue screen may use it (branch-fatigue.js, trunnion-fatigue.js). Its rigid piece ends at the weld's toes, so the
 * stress can be read on both sides of the weld; a run without a weld, or joined at one line, has no toe on the attachment's side and is never used.
 * run: joint-panel.js runOf('rigid'): { state: 'none' | 'stale' | 'running' | 'stopped' | 'error' | 'done', needs, error, results }. Pure; no DOM.
 */
import { hotSpotReadable } from '../joint/joints.js';

const PRESS = 'Press "Compare the two joints" above';

/** Why there is no result, in words, or null for a finished rigid run whose toe can be read. */
export function rigidRunProblem(run) {
  const none = (problem) => `No fatigue result: ${problem}`;
  if (run.state === 'none') return none(run.needs?.length ? `the run with the rigid weld needs: ${run.needs.join(' ')}` : `it needs the run with the rigid weld. ${PRESS}.`);
  if (run.state === 'stale') return none(`the inputs have changed since the run with the rigid weld. ${PRESS} again.`);
  if (run.state === 'running') return none('the run with the rigid weld is still solving.');
  if (run.state === 'stopped') return none(`the run with the rigid weld was stopped. ${PRESS} again.`);
  if (run.state === 'error') return none(`the comparison with the rigid weld failed (${run.error}).`);
  if (!run.results.length || run.results.some((r) => r.geometry.weld?.link !== 'RIGID')) return none('the run solved has no rigid weld in it.');
  if (!run.results.every((r) => hotSpotReadable(r.geometry))) return none('the pad is too narrow, so the outer reading point at the weld\'s toe falls past its edge.');
  return null;
}
