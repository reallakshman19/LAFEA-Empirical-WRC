/**
 * Whether the branch's stress index C may be quoted, from the same model on three meshes (roadmap 1.3: a flag on corner
 * peaks). Two readings of one run, judged by the shared convergence module (core/mesh-convergence, roadmap 1.1):
 *  - weldLine: C at the intersection of the two mid-surfaces. That is a sharp corner inside the metal the two walls
 *    share; EPRI TR-110996 section 2.6 leaves the stress there out as unreliable. Kind CORNER: never PASS, and SINGULAR
 *    when it grows on every finer mesh;
 *  - beside: C at TR-110996's own points, t/2 along the run and T/2 up the branch (its Figure 2-5). Kind SMOOTH: PASS
 *    when it has settled within the module's structural stress limit. Null with a pad (the report gives no point).
 * quotable names the reading that may be used, or null. Nothing on the page uses this yet. Pure.
 */
import { judgeConvergence, meshSizesFromCounts } from '../../core/mesh-convergence/index.js';

const QUANTITY = 'WELD_STRUCTURAL_STRESS';

/** results: solveBranchFe's, coarsest mesh first; moment: 'inPlane', 'outOfPlane' or 'torsion'. */
export function judgeBranchPeak(results, moment) {
  const meshSizes = meshSizesFromCounts(results.map((r) => r.mesh.unknowns));
  const judge = (read, kind) => judgeConvergence({ values: results.map(read), meshSizes, quantity: QUANTITY, kind });
  const weldLine = judge((r) => r.branch.C[moment], 'CORNER');
  const beside = results.every((r) => r.branch.CBeside) ? judge((r) => r.branch.CBeside[moment], 'SMOOTH') : null;
  return Object.freeze({ weldLine, beside, quotable: beside?.verdict === 'PASS' ? 'beside' : null });
}
