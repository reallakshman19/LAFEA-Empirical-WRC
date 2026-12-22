/** The modeller's WRC 537 comparison FE on three meshes round the one asked for, judged as on the WRC 537 tab (roadmap 2.3). Pure. */
import { nozzleConvergence } from '../convergence/nozzle-series.js';
import { NOZZLE_DIVISIONS, judgingMeshes } from './fe-meshes.js';

/** solve(options) is crossCheckWrc537 for one case; onShown gets the shown result first. A mesh that fails to judge leaves the shown result as it is, with the reason. */
export function solveAroundMesh(solve, options, onShown = () => {}) {
  const shown = solve(options);
  onShown(shown);
  const { coarse, fine, reason } = judgingMeshes(options, NOZZLE_DIVISIONS);
  if (reason) return { ...shown, convergence: null, convergenceError: reason };
  try {
    const [less, more] = [coarse, fine].map((mesh) => solve({ ...options, ...mesh, field: false }));
    return { ...shown, convergence: nozzleConvergence([less, shown, more]) };
  } catch (error) {
    return { ...shown, convergence: null, convergenceError: String(error?.message ?? error) };
  }
}
