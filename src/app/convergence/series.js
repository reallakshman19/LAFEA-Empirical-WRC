/** What every tab's series module shares: the meshes of a run and one judged number. Pure. */
import { judgeConvergence, meshSizesFromCounts } from '../../core/mesh-convergence/index.js';

/** The run's meshes from their equation (or element) counts, coarsest first. */
export function meshesOf(counts, words = 'unknowns') {
  return { meshes: counts.map((count) => ({ count, label: `${Math.round(count).toLocaleString('en')} ${words}` })), countWords: words, sizes: meshSizesFromCounts(counts) };
}

/** The stress categories' two FE numbers (roadmap 1.2): the highest membrane and membrane + bending intensity at the toes. sections: each mesh's. */
export function toeItems(sizes, sections, { id = '', name = '' } = {}) {
  return [['PL', 'membraneIntensity', 'SCL_MEMBRANE_STRESS', 'Highest membrane at a toe'], ['TOTAL', 'surfaceIntensity', 'SCL_MEMBRANE_PLUS_BENDING_STRESS', 'Highest membrane + bending at a toe']]
    .map(([key, of, quantity, words]) => ({ category: true, ...judgedItem(sizes, { id: `${id}category-${key}`, name: `${name}${words}`, values: sections.map((list) => Math.max(...list.map((s) => s.section[of]))), quantity }) }));
}
/** The item of those two that judges a category; Pm is by formula. */
export const toeVerdictId = (item, id = '') => (item.id === 'PM' ? null : `${id}category-${item.id === 'PL' ? 'PL' : 'TOTAL'}`);

/** One number over the run's meshes: values, with the core quantity it is and what the model allows (kind). */
export function judgedItem(sizes, { id, name, values, quantity, kind = 'SMOOTH', unit = 'MPa', digits = 1, factor = 1 }) {
  return { id, name, unit, digits, factor, judged: judgeConvergence({ values, meshSizes: sizes, quantity, kind }) };
}
