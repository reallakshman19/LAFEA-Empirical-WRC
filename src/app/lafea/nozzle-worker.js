/**
 * Web Worker: runs the shell-FE cross-check off the main thread. A round attachment uses the nozzle
 * model (nozzle-shell.js), a rectangular one the lug model (lug-shell.js).
 * Three meshes a run (roadmap 1.1): the shown one first, posted at once as { ok, partial: true, result }, then a coarser
 * and a finer one that judge it, posted as { ok, result } with result.convergence (convergence/nozzle-series.js).
 */
import { crossCheckWrc537 } from './nozzle-shell.js';
import { crossCheckWrc537Rectangular } from './lug-shell.js';
import { solveOnThreeMeshes } from '../convergence/nozzle-series.js';

self.onmessage = (event) => {
  try {
    const { wrcResult, options = {} } = event.data;
    const solve = (o) => (wrcResult?.geometry?.rectangular ? crossCheckWrc537Rectangular(wrcResult, o) : crossCheckWrc537(wrcResult, o));
    const result = solveOnThreeMeshes(solve, options, (shown) => self.postMessage({ ok: true, partial: true, result: shown }));
    self.postMessage({ ok: true, result });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
