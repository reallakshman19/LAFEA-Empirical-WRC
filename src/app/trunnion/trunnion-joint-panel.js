/**
 * Pipe trunnion tab, the section "How much the weld matters": the shared section (src/app/joint/joint-panel.js) with the
 * trunnion's model, numbers and words.
 */
import { mountJointPanel } from '../joint/joint-panel.js';
import { jointSpecs } from '../joint/joints.js';
import { inputRequiredText, isBlank } from '../ui-kit/fields.js';
import { feTrunnionInput } from './trunnion-compare.js';
import { TRUNNION_JOINT_LIMITS, trunnionJointConvergence, trunnionJointLeg, trunnionJointNumbers, trunnionJointProblems } from './trunnion-joint.js';
import { trunnionJointNote, trunnionJointSketch, trunnionJointSummary, trunnionJointTable } from './trunnion-joint-view.js';

function needs(state) {
  if (isBlank(state.weld.leg)) return `${inputRequiredText(['Fillet weld leg'])} Type it under "Weld at the pipe": the app holds no leg for a trunnion. The comparison needs the leg only, not the weld's limits.`;
  return state.trunnion.wall !== '' && Number(state.trunnion.wall) === 0 ? 'No section is drawn for a solid trunnion: the model joins it at its outside surface.' : '';
}

const TAB = Object.freeze({
  name: 'trunnion',
  follows: true, // new loads, no new solve
  waits: true,
  intro: 'The shell FE above joins the pipe and the trunnion at one line, with no weld. This solves the same trunnion twice with its fillet weld\'s toes on the mesh, joined at that line and as one rigid piece over the weld\'s leg, and puts the local flexibility k and the hot spots side by side. No number above changes.',
  limits: TRUNNION_JOINT_LIMITS,
  inputs(state) {
    const input = feTrunnionInput(state);
    const leg = trunnionJointLeg(state);
    return { specs: jointSpecs(input, leg), leg, dims: { runWall: input.pipeWall, branchWall: input.trunnionWall, padThickness: input.pad?.thickness ?? 0, leg }, key: JSON.stringify([input, leg]) };
  },
  problems: trunnionJointProblems,
  needs,
  message: (input, level) => ({ input, level }),
  numbers: trunnionJointNumbers,
  study: trunnionJointConvergence,
  sketch: trunnionJointSketch,
  summary: trunnionJointSummary,
  table: trunnionJointTable,
  note: trunnionJointNote,
});

/** getState gives the tab's case; startWorker a trunnion worker. Returns { refresh, finished, destroy }. */
export const mountTrunnionJoint = (host, options) => mountJointPanel(host, { ...options, tab: TAB });
