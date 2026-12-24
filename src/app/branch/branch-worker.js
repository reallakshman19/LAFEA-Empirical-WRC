/**
 * Web Worker: solves the branch connection's shell FE (branch-fe.js) off the main thread, one mesh level a message.
 * In: { spec, level }. Out: { ok: true, result } or { ok: false, error } (a plain sentence). A spec with a weld leg also
 * gives result.joint, the numbers of the joint comparison (branch-joint.js). result.fatigueUnit: the hot-spot range per
 * unit moment for the fatigue screen (roadmap 3.2, fatigue-ranges.js).
 */
import { solveBranchFe } from './branch-fe.js';
import { jointNumbers } from './branch-joint.js';
import { branchUnitRanges } from '../fatigue/fatigue-ranges.js';

self.onmessage = (event) => {
  try {
    const { spec, level } = event.data;
    const r = solveBranchFe(spec, { level });
    self.postMessage({ ok: true, result: { level: r.level, mesh: r.mesh, geometry: r.geometry, branch: r.branch, fatigueUnit: branchUnitRanges(r), ...(spec.weldLeg ? { joint: jointNumbers(r) } : {}) } });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
