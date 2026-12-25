/**
 * Branch connection tab, the section "How much the weld matters": the shared section (src/app/joint/joint-panel.js) with
 * the branch's model, numbers and words.
 */
import { mountJointPanel } from '../joint/joint-panel.js';
import { jointSpecs } from '../joint/joints.js';
import { runBranchCase } from './branch-case.js';
import { branchFeProblems, branchFeSpec } from './branch-fe-spec.js';
import { JOINT_LIMITS, jointConvergence, jointWeldLeg } from './branch-joint.js';
import { branchJointSketch, jointNoteHtml, jointSummary, jointTableHtml } from './branch-joint-view.js';

const legOf = (state) => jointWeldLeg(runBranchCase(state).reinforcement);
const TAB = Object.freeze({
  name: 'branch',
  intro: 'The shell FE above joins the two pipes at one line, which is the joint that gives most. This solves the same branch twice, joined at that line and as one rigid piece over the fillet weld\'s leg, and puts k, C and the hot spots side by side. The fatigue screen below reads the rigid run. No number above changes.',
  limits: JOINT_LIMITS,
  inputs(state) {
    const spec = branchFeSpec(state);
    const leg = legOf(state);
    return { specs: jointSpecs(spec, leg), leg, dims: { runWall: spec.runWall, branchWall: spec.branchWall, padThickness: spec.pad?.thickness ?? 0, leg }, key: JSON.stringify([spec, leg]) };
  },
  problems: (state) => [...branchFeProblems(state), ...(legOf(state) === null ? ['the reinforcement check above complete, because the weld leg comes from it.'] : [])],
  message: (spec, level) => ({ spec, level }),
  numbers: (result) => result.joint,
  study: jointConvergence,
  sketch: branchJointSketch,
  summary: jointSummary,
  table: jointTableHtml,
  note: jointNoteHtml,
});

/** getState gives the tab's case; startWorker a branch worker; onRun hears of each run. Returns { refresh, finished, runOf, destroy }. */
export const mountBranchJoint = (host, options) => mountJointPanel(host, { ...options, tab: TAB });
