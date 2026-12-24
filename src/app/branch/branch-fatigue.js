/**
 * The Branch tab's fatigue screen reads its hot spots from the run with the rigid weld, and from no other (roadmap 3.2,
 * docs/BRANCH.md section 6). The tab's main shell FE has no weld: against CalculiX solids that have one, its stress across
 * the weld's toe read 12 to 21 % low under an out-of-plane moment on 7 of 8 branches, the unsafe side. The run with the
 * rigid weld is one of the two that "How much the weld matters" solves (src/app/joint/joints.js). Where that run is
 * missing, unfinished, failed or of another case, there is no result, and the reason is given.
 *
 * RIGID_AGAINST_SOLID: how that run reads against the same solids, said on the tab. The figures are worked out again from
 * public/calculix/sizes.json by scripts/wrc-branch-fatigue-weld-check.mjs. Pure; no DOM.
 */
import { SHOWN_MESHES } from '../convergence/convergence-view.js';
import { hotSpotReadable } from '../joint/joints.js';
import { BRANCH_UNIT_MOMENTS, axisPointRanges, judgedRanges, judgedUnitRanges } from '../fatigue/fatigue-ranges.js';
import { readLoadState } from '../fatigue/fatigue-card.js';
import { inputRequiredText } from '../ui-kit/fields.js';

export const RIGID_AGAINST_SOLID = Object.freeze({
  branches: 8,
  /** How many read low, the most low and the highest reading (%). */
  outOfPlane: Object.freeze({ low: 2, mostLow: 7, highest: 21 }),
  inPlane: Object.freeze({ least: 13, highest: 32 }),
  /** The allowed range too large by, where the stress reads most low (%). */
  allowedRangeOver: 7,
});

/** What the reader must know before using the ranges: heading and sentences. */
export function branchFatigueNote(f = RIGID_AGAINST_SOLID) {
  const { outOfPlane: o, inPlane: i } = f;
  return {
    title: 'On the run\'s side too, the out-of-plane stress can read a little low.',
    text: `This screen reads the shell FE with the rigid weld, not the main run, which has no weld and read 12 to 21 % low. Against solid FE models with the weld, on ${f.branches} branches without a pad, the rigid weld's out-of-plane hot-spot stress read low on ${o.low}, both with a branch three quarters of the run's diameter, by up to ${o.mostLow} %, and up to ${o.highest} % high on the others. So an allowed moment range would be up to ${f.allowedRangeOver} % too large there, on that side alone. In-plane read ${i.least} to ${i.highest} % high. Torsion, a branch with a pad and the branch's own side are in the warning above. The rigid weld's stress often keeps rising with each finer mesh; then no range is given.`,
  };
}

/** The two load states' moments, kN·m. */
export const BRANCH_STATE_LOADS = Object.freeze(BRANCH_UNIT_MOMENTS.map(({ id, name }) => [id, name, 'kN·m']));

const PRESS = 'Press "Compare the two joints" above';
/**
 * The screen's data from the rigid joint's run (joint-panel.js runOf('rigid')): { groups, perUnit }, or { problem } in
 * words. With settings.mode 'STATES' the groups hold the range between the two moment states typed, signs kept; else
 * perUnit holds each moment alone. run: { state: 'none' | 'stale' | 'running' | 'stopped' | 'error' | 'done', needs, error, results }.
 */
export function branchFatigueData(run, settings = {}) {
  const none = (problem) => ({ problem: `No fatigue result: ${problem}` });
  if (run.state === 'none') return none(run.needs?.length ? `the run with the rigid weld needs: ${run.needs.join(' ')}` : `it needs the run with the rigid weld. ${PRESS}.`);
  if (run.state === 'stale') return none(`the inputs have changed since the run with the rigid weld. ${PRESS} again.`);
  if (run.state === 'running') return none('the run with the rigid weld is still solving.');
  if (run.state === 'stopped') return none(`the run with the rigid weld was stopped. ${PRESS} again.`);
  if (run.state === 'error') return none(`the comparison with the rigid weld failed (${run.error}).`);
  const { results } = run;
  if (!results.length || results.some((r) => r.geometry.weld?.link !== 'RIGID')) return none('the run solved has no rigid weld in it.');
  if (!results.every((r) => hotSpotReadable(r.geometry))) return none('the pad is too narrow, so the outer reading point at the weld\'s toe falls past its edge.');
  const shown = Math.min(results.length, SHOWN_MESHES) - 1;
  if (settings.mode === 'STATES') {
    const [a, b] = ['A', 'B'].map((k) => readLoadState(k, BRANCH_STATE_LOADS, settings));
    const missing = [['A', a], ['B', b]].flatMap(([k, s]) => (s.missing ?? []).map((m) => `${m}, state ${k}`));
    if (missing.length) return { problem: `${inputRequiredText(missing)} Type 0 for none.` };
    const change = Object.fromEntries(Object.keys(a.loads).map((k) => [k, a.loads[k] - b.loads[k]]));
    return { groups: [{ title: 'Between state A and state B', rows: judgedRanges(results, (r) => axisPointRanges({ geometry: r.geometry, cases: r.fatigueCases }, change, { signed: true }), shown) }] };
  }
  return { groups: [], perUnit: judgedUnitRanges(results, shown) };
}
