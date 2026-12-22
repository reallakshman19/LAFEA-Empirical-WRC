/** The Pipe shoe tab's FE numbers over its meshes, judged (roadmap 1.1): each hot spot, and the corner peak. Pure. */
import { shoeFeComparison } from '../shoe/shoe-fe-compare.js';
import { judgedItem, meshesOf } from './series.js';

export function shoeConvergence(state, results) {
  const { sizes, ...run } = meshesOf(results.map((r) => r.mesh.unknowns));
  const each = results.map((r) => shoeFeComparison(state, [r]));
  const quantity = 'WELD_STRUCTURAL_STRESS';
  return {
    ...run,
    items: each[0].flatMap((lc, k) => [
      ...lc.rows.map((row, i) => judgedItem(sizes, { id: `${k}-${i}`, name: `${lc.name}: ${row.label}`, values: each.map((c) => c[k].rows[i]?.fe), quantity })),
      ...(lc.problems.length ? [] : [judgedItem(sizes, { id: `${k}-corner`, name: `${lc.name}: corner peak`, values: each.map((c) => c[k].cornerPeak), quantity, kind: 'CORNER' })]),
    ]),
  };
}
