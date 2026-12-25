/**
 * Web Worker: solves the branch connection's shell FE (branch-fe.js) off the main thread, one mesh level a message.
 * In: { spec, level }. Out: { ok: true, result } or { ok: false, error } (a plain sentence). A spec with a weld leg also
 * gives result.joint, the numbers of the joint comparison (branch-joint.js), and for the fatigue screen result.fatigueUnit, the
 * hot-spot range per unit moment, and result.fatigueCases, the point stresses under each unit moment, for a range between
 * two load states (fatigue-ranges.js). The screen reads the rigid weld's and no other (roadmap 3.2, branch-fatigue.js), so a run without a
 * weld, or joined at one line, gives none.
 */
import { solveBranchFe } from './branch-fe.js';
import { jointNumbers } from './branch-joint.js';
import { branchCases, branchUnitRanges } from '../fatigue/fatigue-ranges.js';

self.onmessage = (event) => {
  try {
    const { spec, level } = event.data;
    const r = solveBranchFe(spec, { level });
    self.postMessage({ ok: true, result: { level: r.level, mesh: r.mesh, geometry: r.geometry, branch: r.branch, ...(spec.weldLeg ? { joint: jointNumbers(r) } : {}), ...(r.cases.MC.round ? { fatigueUnit: branchUnitRanges(r), fatigueCases: branchCases(r) } : {}) } });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
