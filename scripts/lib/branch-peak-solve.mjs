/** One model of EPRI TR-110996 (src/app/branch/branch-benchmarks.js), solved as wrc-branch-peak-check.mjs reads it. */
import { solveBranchFe } from '../../src/app/branch/branch-fe.js';
import { EPRI_TR110996_MODELS } from '../../src/app/branch/branch-benchmarks.js';

export const IN = 25.4;
export const model = (id) => EPRI_TR110996_MODELS.find((m) => m[0] === id);
export const solve = (id, level, normalRotation = undefined, extra = {}) => {
  const [, Do, T, dO, t] = model(id);
  return solveBranchFe({ runOutsideDiameter: Do * IN, runWall: T * IN, branchOutsideDiameter: dO * IN, branchWall: t * IN, branchLength: 14.5 * IN, runLength: 39 * IN, runEnds: 'one', ...extra }, { level, poissonRatio: 0.28, normalRotation });
};
