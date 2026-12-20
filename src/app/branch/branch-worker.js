/**
 * Web Worker: solves the branch connection's shell FE (branch-fe.js) off the main thread, one mesh level a message.
 * In: { spec, level }. Out: { ok: true, result } or { ok: false, error } (a plain sentence).
 */
import { solveBranchFe } from './branch-fe.js';

self.onmessage = (event) => {
  try {
    const { spec, level } = event.data;
    const r = solveBranchFe(spec, { level });
    self.postMessage({ ok: true, result: { level: r.level, mesh: r.mesh, geometry: r.geometry, branch: r.branch } });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
