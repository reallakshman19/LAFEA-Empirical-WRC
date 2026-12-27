/**
 * Falsifiers for scripts/wrc-branch-joint-check.mjs (roadmap 1.3): each breaks one thing the comparison of the two joints
 * says on the Branch tab or in its record. Run the quick part (no solves) once each.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const JOINT = 'src/app/branch/branch-joint.js';
const JOINTS = 'src/app/joint/joints.js';
const VIEW = 'src/app/joint/joint-view.js';
const RECORD = 'src/app/branch/branch-record.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-branch-joint-check.mjs';
export const FALSIFIERS = [
  one('the throat taken as the leg', JOINT, 'reinforcement.tc * Math.SQRT2 : null', 'reinforcement.tc : null'),
  one('a leg without a finished hand check', JOINT, 'reinforcement?.ok ?', 'reinforcement ?'),
  one('both joints the same', JOINTS, "link: 'RIGID'", "link: 'LINE'"),
  one('the pad edge read as the weld toe', JOINT, "p.place === 'WELD'", 'p.place'),
  one('the smallest hot spot, not the largest', JOINT, 'b.stressIntensity > a.stressIntensity ? b : a', 'b.stressIntensity > a.stressIntensity ? a : b'),
  one('a hot spot read past a narrow pad', JOINTS, '!(g.Tpad > g.T) || g.toeWeld + g.Tpad <= g.toePad', 'true'),
  one('inside and outside swapped', JOINT, "=== 'u' ? 'outside' : 'inside'", "=== 'u' ? 'inside' : 'outside'"),
  one('the rigid joint\'s corner allowed to pass', JOINT, "q.id === 'C' && id === 'rigid' ? 'CORNER' : 'SMOOTH'", "'SMOOTH'"),
  one('k judged as a stress', JOINT, "q.id === 'k' ? 'SELECTED_DISPLACEMENT'", "q.id === 'z' ? 'SELECTED_DISPLACEMENT'"),
  one('the change the wrong way round', JOINTS, 'rigid / line - 1', 'line / rigid - 1'),
  one('the summary\'s range one-sided', VIEW, 'changeText(moves.at(-1))', 'changeText(moves[0])'),
  one('the pad left off the sketch', VIEW, 'label: padThickness ?', 'label: false ?'),
  one('the comparison left out of the record\'s steps', RECORD, ', ...jointSteps(r.ok ? joint : null)]', ']'),
  one('a refused case still shows a comparison', RECORD, "r.ok && joint ? jointRecordHtml", 'joint ? jointRecordHtml'),
];

if (isMain(import.meta.url)) {
  process.env.BRANCH_JOINT_QUICK = '1';
  runFalsifiers(CHECK, FALSIFIERS);
}
