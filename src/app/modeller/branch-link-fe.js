/**
 * Roadmap 2.1: the Branch connection tab's own shell FE for the branch in a model. The model's sizes go into the tab's
 * case, and from there on everything is the tab's: its FE input (walls less corrosion, its own lengths), its solver
 * (branch-fe.js, in branch-worker.js), the published equations beside it, B31.3's reinforcement check, the mesh it shows
 * and its convergence verdicts (roadmap 1.1). No solver, mesh, number or verdict of the modeller's own. Loaded on the
 * first run. Pure; no DOM.
 */
import { mergeBranch, readBranch } from './branch-link.js';
import { activeBranchFields, runBranchCase } from '../branch/branch-case.js';
import { BRANCH_FE_LIMITS, branchFeProblems, branchFeSpec } from '../branch/branch-fe-spec.js';
import { missingInputs } from '../ui-kit/fields.js';
import { FE_LEVELS, shownResults } from '../convergence/convergence-view.js';
import { BRANCH_MOMENTS, branchConvergence } from '../convergence/branch-series.js';

export { FE_LEVELS, shownResults };
export const LIMITS = BRANCH_FE_LIMITS;

/** The tab's inputs its FE reads: the sizes, the angle, the pad and the corrosion taken off the walls. */
const FE_INPUT = /^(design\.angle|(run|branch)\.(outsideDiameter|wall|corrosionAllowance)|pad\..+)$/u;

/** What to run: { state: 'INPUT_REQUIRED' | 'NOT_AVAILABLE' | 'READY', reasons, case, message (to the worker, less its level) }. Throws as readBranch does. */
export function plan(features, id, tabCase) {
  const read = readBranch(features, id);
  const c = mergeBranch(tabCase, read);
  const missing = missingInputs(activeBranchFields(c).filter(([path]) => FE_INPUT.test(path)), c);
  if (missing.length) return { state: 'INPUT_REQUIRED', reasons: missing, case: c, message: null };
  const problems = branchFeProblems(c);
  if (problems.length) return { state: 'NOT_AVAILABLE', reasons: problems, case: c, message: null };
  return { state: 'READY', reasons: [], case: c, message: { spec: branchFeSpec(c) }, padFromTab: read.pad === undefined };
}

/** The numbers shown, as on the tab: its shown mesh's k, C and i beside the published equations, its study, and B31.3's areas. */
export function view(c, results) {
  const { reinforcement, d300, epri } = runBranchCase(c);
  const { branch } = shownResults(results).at(-1);
  const rows = BRANCH_MOMENTS.map(([key, label]) => ({
    key, label, k: branch.k[key], C: branch.C[key], i: branch.i[key], where: branch.where[key],
    epriK: epri?.k[key], epriI: epri?.i.branch[key], d300I: d300?.[key],
  }));
  return { reinforcement, epri, rows, study: branchConvergence(results) };
}
