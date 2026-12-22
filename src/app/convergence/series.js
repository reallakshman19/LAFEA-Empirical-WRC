/** What every tab's series module shares: the meshes of a run and one judged number. Pure. */
import { judgeConvergence, meshSizesFromCounts } from '../../core/mesh-convergence/index.js';

/** The run's meshes from their equation (or element) counts, coarsest first. */
export function meshesOf(counts, words = 'unknowns') {
  return { meshes: counts.map((count) => ({ count, label: `${Math.round(count).toLocaleString('en')} ${words}` })), countWords: words, sizes: meshSizesFromCounts(counts) };
}

/** One number over the run's meshes: values, with the core quantity it is and what the model allows (kind). */
export function judgedItem(sizes, { id, name, values, quantity, kind = 'SMOOTH', unit = 'MPa', digits = 1, factor = 1 }) {
  return { id, name, unit, digits, factor, judged: judgeConvergence({ values, meshSizes: sizes, quantity, kind }) };
}
