/**
 * The Trunnion tab's fatigue screen reads the run with the rigid weld, on both sides of the weld and the whole way round it (docs/FATIGUE.md section 9).
 * Until 2026-12-24 it read the tab's main run, which has no weld and so no toe on the trunnion's side: against CalculiX solids the
 * trunnion's side had up to 2.0 times that stress under a pull or bending and up to 5.4 times under torsion. Pure; no DOM.
 */
import { SHOWN_MESHES } from '../convergence/convergence-view.js';
import { readLoadState } from '../fatigue/fatigue-card.js';
import { judgedRanges, roundToeRanges } from '../fatigue/fatigue-ranges.js';
import { TRUNNION_TORSION_HELD } from '../fatigue/not-read.js';
import { rigidRunProblem } from '../fatigue/rigid-run.js';
import { inputRequiredText } from '../ui-kit/fields.js';
import { TRUNNION_FIELDS } from './trunnion-case.js';
import { unitFactors } from './trunnion-compare.js';
import { jointLoadsMissing } from './trunnion-joint.js';

/** The second load state: the tab's own loads, by the same names. */
export const TRUNNION_STATE_LOADS = Object.freeze(TRUNNION_FIELDS.loads.map(([path, label, unit]) => [path.split('.')[1], label, unit]));

/** Torsion reads low on some trunnions, so a range with torsion in it gets no pass; torsion that is the same in both states has no range and holds nothing. */
const held = (factors) => (factors.MT === 0 ? {} : { held: TRUNNION_TORSION_HELD });

/** The screen's data at the loads of state, the tab's case: { groups } or { problem }. run: joint-panel.js runOf('rigid'). */
export function trunnionFatigueData(run, state, settings = {}) {
  const problem = rigidRunProblem(run);
  if (problem) return { problem };
  const blank = jointLoadsMissing(state);
  if (blank.length) return { problem: `${inputRequiredText(blank)} The stress range waits for it.` };
  const { results } = run;
  const shown = Math.min(results.length, SHOWN_MESHES) - 1;
  const factors = unitFactors(state);
  if (settings.mode !== 'STATES') return { groups: [{ ...held(factors), rows: judgedRanges(results, (r) => roundToeRanges(r, factors), shown) }] };
  const b = readLoadState('B', TRUNNION_STATE_LOADS, settings);
  if (b.missing) return { problem: `${inputRequiredText(b.missing)} The range needs every load of state B; type 0 for none.` };
  const other = unitFactors({ ...state, loads: b.loads });
  const change = Object.fromEntries(Object.keys(factors).map((k) => [k, factors[k] - other[k]]));
  return { groups: [{ title: 'Between state A and state B', ...held(change), rows: judgedRanges(results, (r) => roundToeRanges(r, change, { signed: true }), shown) }] };
}
