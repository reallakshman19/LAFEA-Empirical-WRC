/**
 * Web Worker: the WRC 537 tab's nozzle FE (lafea/nozzle-shell.js, unchanged) on the mesh the feature asks for, posted at
 * once as { ok, partial: true, result }, then on a coarser and a finer mesh that judge it by the tab's own rules
 * (convergence/nozzle-series.js): { ok, result } with result.convergence. The tab's own worker judges against fixed
 * meshes, which need not lie on either side of a mesh chosen here.
 */
import { crossCheckWrc537 } from '../lafea/nozzle-shell.js';
import { solveAroundMesh } from './legacy-fe-study.js';

self.onmessage = ({ data }) => {
  try {
    const { wrcResult, options } = data;
    const result = solveAroundMesh((o) => crossCheckWrc537(wrcResult, o), options, (shown) => self.postMessage({ ok: true, partial: true, result: shown }));
    self.postMessage({ ok: true, result });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
