/**
 * The nozzle and lug FE (WRC 537 tab) on three meshes, judged (roadmap 1.1). Runs in the Web Worker
 * (lafea/nozzle-worker.js), which puts the outcome on the result as `convergence`. The middle mesh is the one the tab
 * has always used and still shows (nozzle-shell.js and lug-shell.js defaults); the other two only judge it. Pure.
 */
import { nozzleSections } from '../stress-categories/nozzle-categories.js';
import { judgedItem, meshesOf } from './series.js';

/** Grid intervals along the patch side (even) and element rings out from the attachment, coarsest first. */
export const NOZZLE_FE_MESHES = Object.freeze([
  Object.freeze({ patchDivisions: 12, rings: 8 }),
  Object.freeze({ patchDivisions: 16, rings: 10 }),
  Object.freeze({ patchDivisions: 24, rings: 15 }),
]);
export const NOZZLE_SHOWN = 1;

export function nozzleConvergence(results) {
  const { sizes, ...run } = meshesOf(results.map((r) => r.mesh.dofs));
  const quantity = 'WELD_STRUCTURAL_STRESS';
  const sections = results.map(nozzleSections);
  return {
    ...run,
    items: [
      judgedItem(sizes, { id: 'governing', name: 'Highest of the 8 points', digits: 2, values: results.map((r) => r.feGoverning.fe), quantity }),
      ...results[0].rows.map((row, i) => judgedItem(sizes, { id: `point-${row.location}`, name: `Stress intensity at ${row.location}`, digits: 2, values: results.map((r) => r.rows[i].fe), quantity })),
      ...sections[0].map(({ id }, i) => judgedItem(sizes, { id: `membrane-${id}`, name: `Membrane stress intensity at ${id}`, digits: 2, values: sections.map((s) => s[i].section.membraneIntensity), quantity: 'SCL_MEMBRANE_STRESS' })),
      ...(results[0].edgePeak ? [judgedItem(sizes, { id: 'edge-peak', name: 'Highest element beside the footprint', digits: 2, values: results.map((r) => r.edgePeak?.value), quantity, kind: 'CORNER' })] : []),
    ],
  };
}

/**
 * Solves the attachment on the three meshes: the shown one first, then the other two to judge it. solve(options) is a
 * cross-check (nozzle-shell.js or lug-shell.js); onShown gets the shown result as soon as it is there. A judging mesh
 * that cannot be solved leaves the shown result as it is, with the reason.
 */
export function solveOnThreeMeshes(solve, options, onShown = () => {}) {
  const shown = solve(options);
  onShown(shown);
  try {
    const [coarse, fine] = [0, 2].map((i) => solve({ ...options, ...NOZZLE_FE_MESHES[i], field: false }));
    const hotSpotStudy = coarse?.hotSpots && shown?.hotSpots && fine?.hotSpots
      ? {
        thickness: shown.geometry.thickness,
        dofs: [coarse.mesh.dofs, shown.mesh.dofs, fine.mesh.dofs],
        meshes: [coarse.hotSpots, shown.hotSpots, fine.hotSpots],
      }
      : undefined;
    return { ...shown, convergence: nozzleConvergence([coarse, shown, fine]), ...(hotSpotStudy ? { hotSpotStudy } : {}) };
  } catch (error) {
    return { ...shown, convergence: null, convergenceError: String(error?.message ?? error) };
  }
}
