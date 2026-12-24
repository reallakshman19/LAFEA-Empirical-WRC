/** The Pipe trunnion tab's FE numbers over its meshes, judged (roadmap 1.1). Pure. */
import { trunnionFeComparison } from '../trunnion/trunnion-compare.js';
import { weldToeRead } from '../trunnion/trunnion-fe.js';
import { trunnionCategories } from '../stress-categories/trunnion-categories.js';
import { judgedItem, meshesOf, toeItems } from './series.js';

/** toes: also judge the two numbers behind the stress categories (roadmap 1.2), where they are shown. */
export function trunnionConvergence(state, kellogg, results, { toes = false } = {}) {
  const { sizes, ...run } = meshesOf(results.map((r) => r.mesh.unknowns));
  const each = results.map((r) => trunnionFeComparison(state, kellogg, [r]));
  const quantity = 'WELD_STRUCTURAL_STRESS';
  return {
    ...run,
    items: [
      ...each[0].rows.map((row, i) => judgedItem(sizes, { id: `row-${i}`, name: row.label, values: each.map((c) => c.rows[i]?.fe), quantity })),
      ...each[0].points.map((p, i) => judgedItem(sizes, { id: `point-${p.location}`, name: `Stress intensity at ${p.location}`, values: each.map((c) => c.points[i].signed.stressIntensity), quantity })),
      ...(toes && results.every(weldToeRead) ? toeItems(sizes, results.map((r) => trunnionCategories(state, r).sections)) : []),
    ],
  };
}
