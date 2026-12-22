/**
 * The External pressure tab's buckling pressure over its meshes, judged (roadmap 1.1). The pressure is the eigenvalue
 * of a linear buckling analysis, a ratio of strain energy to the work of the load (its Rayleigh quotient), so it has
 * the strain-energy limit.
 *
 * A mesh may find its lowest pressure at another number of lobes than the next (the tab's own example: 3 on the first
 * mesh, 2 on the others). Those are two different modes, and a trend through both means nothing, so every mesh is read
 * at the lobes of the number shown: each search also solves the neighbours of its lowest (`tried`). A mesh that did not
 * solve it leaves the number not judged. Pure.
 */
import { judgedItem, meshesOf } from './series.js';

export function extPressureConvergence(results) {
  const lobes = results[Math.min(1, results.length - 1)].lobes; // the shown mesh, the second
  const at = (r) => r.tried.find((x) => x.lobes === lobes)?.pressure ?? null;
  const { sizes, ...run } = meshesOf(results.map((r) => r.mesh.unknowns), 'unknowns');
  return { ...run, items: [judgedItem(sizes, { id: 'pressure', name: `Elastic buckling pressure, ${lobes} lobes`, digits: 3, values: results.map(at), quantity: 'STRAIN_ENERGY' })] };
}
