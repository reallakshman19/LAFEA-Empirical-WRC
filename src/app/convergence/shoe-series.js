/** The Pipe shoe tab's FE numbers over its meshes, judged (roadmap 1.1): each hot spot, the corner peak, and the toe sections (1.2). Pure. */
import { shoeFeComparison } from '../shoe/shoe-fe-compare.js';
import { shoeCategories } from '../stress-categories/shoe-categories.js';
import { judgedItem, meshesOf, toeItems } from './series.js';

export function shoeConvergence(state, results) {
  const { sizes, ...run } = meshesOf(results.map((r) => r.mesh.unknowns));
  const each = results.map((r) => shoeFeComparison(state, [r]));
  const sections = results.map((r) => shoeCategories(state, r).map((c) => c.sections));
  const quantity = 'WELD_STRUCTURAL_STRESS';
  return {
    ...run,
    items: each[0].flatMap((lc, k) => [
      ...lc.rows.map((row, i) => judgedItem(sizes, { id: `${k}-${i}`, name: `${lc.name}: ${row.label}`, values: each.map((c) => c[k].rows[i]?.fe), quantity })),
      ...(lc.problems.length ? [] : [...toeItems(sizes, sections.map((s) => s[k]), { id: `${k}-`, name: `${lc.name}: ` }), judgedItem(sizes, { id: `${k}-corner`, name: `${lc.name}: corner peak`, values: each.map((c) => c[k].cornerPeak), quantity, kind: 'CORNER' })]),
    ]),
  };
}
