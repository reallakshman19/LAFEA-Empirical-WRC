/**
 * The branch tab's FE input from a case, and what stops it. Kept apart from branch-fe.js so the tab's first load does
 * not pull in the shell core (the worker does). Pure; no DOM.
 */
import { BRANCH_FIELDS, factorDimensions, normalizeBranchCase } from './branch-case.js';
import { missingInputs } from '../ui-kit/fields.js';

export const BRANCH_FE_MAX_RATIO = 0.95; // the trunnion model's limit (trunnion-fe.js TRUNNION_FE_MAX_RATIO)
export const BRANCH_FE_LIMITS = Object.freeze([
  'Linear elastic thin shells (CST + DKT triangles) on the mid-surfaces; no weld bead and no inside corner radius.',
  `The branch's mean radius must be at most ${BRANCH_FE_MAX_RATIO} of the run's mean radius: an equal-size tee is not modelled.`,
  'Moments on the branch only (in-plane, out-of-plane, torsion); no pressure and no run-end loads in the FE.',
  'The stress index C is the largest stress intensity, run or branch side, outside or inside surface, where EPRI TR-110996 reads its own (section 2.6, Figure 2-5): half the branch\'s wall along the run and half the run\'s wall up the branch from where the two mid-surfaces cross. With a pad the report gives no point: C is then read in the elements that touch the weld line, and depends on the mesh there.',
  'A pad is one shell with the run (their thicknesses added) out to its edge.',
  'The branch is at 90 degrees to the run and its axis crosses the run\'s axis.',
  'Run 4 run diameters long and clamped at both ends; the branch 1.5 run diameters from the run\'s surface to the loaded end (EPRI TR-110996\'s proportions).',
]);

/** The FE spec (mm) from a case: walls less corrosion, the EPRI proportions for the lengths. */
export function branchFeSpec(raw) {
  const c = normalizeBranchCase(raw);
  const d = factorDimensions(c);
  const pad = c.pad.on && Number(c.pad.outsideDiameter) > d.branchOutsideDiameter && Number(c.pad.thickness) > 0
    ? { width: (Number(c.pad.outsideDiameter) - d.branchOutsideDiameter) / 2, thickness: Number(c.pad.thickness) } : null;
  return { ...d, branchLength: 1.5 * d.runOutsideDiameter, runLength: 4 * d.runOutsideDiameter, runEnds: 'both', pad };
}

/** Problems that stop the FE, as sentences. */
export function branchFeProblems(raw) {
  const c = normalizeBranchCase(raw);
  const s = branchFeSpec(c);
  const out = [];
  if (!(s.runOutsideDiameter > 0 && s.runWall > 0 && s.branchOutsideDiameter > 0 && s.branchWall > 0)) out.push('both pipes\' outside diameters and walls (less corrosion) more than 0.');
  else {
    const R = (s.runOutsideDiameter - s.runWall) / 2;
    const r = (s.branchOutsideDiameter - s.branchWall) / 2;
    if (!(r <= BRANCH_FE_MAX_RATIO * R)) out.push(`a smaller branch: its mean radius ${r.toFixed(1)} mm is more than ${BRANCH_FE_MAX_RATIO} of the run's ${R.toFixed(1)} mm (an equal-size tee is not modelled).`);
  }
  const padMissing = c.pad.on ? missingInputs(BRANCH_FIELDS.pad, c) : [];
  if (padMissing.length) out.push(`the pad's size, or no pad (blank: ${padMissing.join(', ')}).`);
  if (Math.abs(Number(c.design.angle) - 90) > 1e-9) out.push('a branch at 90 degrees (the model is a square branch).');
  return out;
}
