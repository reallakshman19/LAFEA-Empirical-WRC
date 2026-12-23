/**
 * The Branch connection tab's FE numbers over its meshes, judged (roadmap 1.1): the flexibility k is a rotation, so it
 * has the displacement limit; the stress index C (and i = C/2 with it) the structural stress limit. C at EPRI's points can
 * settle; anywhere else (with a pad: the weld line) it is read at a sharp corner, which never passes. Pure.
 */
import { judgedItem, meshesOf } from './series.js';

export const BRANCH_MOMENTS = Object.freeze([['inPlane', 'In-plane'], ['outOfPlane', 'Out-of-plane'], ['torsion', 'Torsion']]);

export function branchConvergence(results) {
  const { sizes, ...run } = meshesOf(results.map((r) => r.mesh.unknowns));
  const kind = results.every((r) => r.branch.readAt === 'EPRI') ? 'SMOOTH' : 'CORNER';
  return {
    ...run,
    items: BRANCH_MOMENTS.flatMap(([key, label]) => [
      judgedItem(sizes, { id: `k-${key}`, name: `${label}: k`, unit: '', digits: 2, values: results.map((r) => r.branch.k[key]), quantity: 'SELECTED_DISPLACEMENT' }),
      judgedItem(sizes, { id: `C-${key}`, name: `${label}: C`, unit: '', digits: 2, values: results.map((r) => r.branch.C[key]), quantity: 'WELD_STRUCTURAL_STRESS', kind }),
    ]),
  };
}
