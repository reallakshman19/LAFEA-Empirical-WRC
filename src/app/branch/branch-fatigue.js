/**
 * The Branch tab's fatigue screen reads the run with the rigid weld, and no other (roadmap 3.2, docs/BRANCH.md section 6), on both sides of the weld
 * and the whole way round it (docs/FATIGUE.md section 9). The tab's main shell FE has no weld: against CalculiX solids that have one, its stress
 * across the weld's toe on the run read 12 to 21 % low under an out-of-plane moment, and it has no toe on the branch's side, the higher one.
 * The run with the rigid weld is one of the two that "How much the weld matters" solves (src/app/joint/joints.js). Where that run is
 * missing, unfinished, failed or of another case, there is no result, and the reason is given. Pure; no DOM.
 */
import { SHOWN_MESHES } from '../convergence/convergence-view.js';
import { BRANCH_PARTS, BRANCH_UNIT_MOMENTS, judgedRanges, judgedUnitRanges, roundToeRanges } from '../fatigue/fatigue-ranges.js';
import { BRANCH_TORSION_HELD } from '../fatigue/not-read.js';
import { rigidRunProblem } from '../fatigue/rigid-run.js';
import { readLoadState } from '../fatigue/fatigue-card.js';
import { inputRequiredText } from '../ui-kit/fields.js';

/** The two load states' moments, kN·m. */
export const BRANCH_STATE_LOADS = Object.freeze(BRANCH_UNIT_MOMENTS.map(({ id, name }) => [id, name, 'kN·m']));

/**
 * The screen's data from the rigid joint's run (joint-panel.js runOf('rigid')): { groups, perUnit }, or { problem } in
 * words. With settings.mode 'STATES' the groups hold the range between the two moment states typed, signs kept; else
 * perUnit holds each moment alone. Torsion reads low on some branches, so what has torsion in its range carries `held`, the reason it gets no
 * pass: torsion alone, and two states whose torsion differs, by however little. Torsion that is the same in both has no range and holds nothing. run: { state: 'none' | 'stale' | 'running' | 'stopped' | 'error' | 'done', needs, error, results }.
 */
export function branchFatigueData(run, settings = {}) {
  const problem = rigidRunProblem(run);
  if (problem) return { problem };
  const { results } = run;
  const shown = Math.min(results.length, SHOWN_MESHES) - 1;
  if (settings.mode === 'STATES') {
    const [a, b] = ['A', 'B'].map((k) => readLoadState(k, BRANCH_STATE_LOADS, settings));
    const missing = [['A', a], ['B', b]].flatMap(([k, s]) => (s.missing ?? []).map((m) => `${m}, state ${k}`));
    if (missing.length) return { problem: `${inputRequiredText(missing)} Type 0 for none.` };
    const change = Object.fromEntries(Object.keys(a.loads).map((k) => [k, a.loads[k] - b.loads[k]]));
    return { groups: [{ title: 'Between state A and state B', ...(change.MT === 0 ? {} : { held: BRANCH_TORSION_HELD }), rows: judgedRanges(results, (r) => roundToeRanges({ geometry: r.geometry, cases: r.fatigueCases }, change, { signed: true, parts: BRANCH_PARTS }), shown) }] };
  }
  return { groups: [], perUnit: judgedUnitRanges(results, shown).map((u) => (u.id === 'unit-MT' ? { ...u, held: BRANCH_TORSION_HELD } : u)) };
}
