/**
 * Falsifiers for scripts/wrc-trunnion-joint-check.mjs (roadmap 1.3): each breaks one thing the comparison of the two joints
 * says on the Pipe trunnion tab or in its record.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const JOINT = 'src/app/trunnion/trunnion-joint.js';
const VIEW = 'src/app/trunnion/trunnion-joint-view.js';
const RECORD = 'src/app/trunnion/trunnion-record.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-trunnion-joint-check.mjs';
export const FALSIFIERS = [
  one('a blank leg not named', JOINT, 'return [...out, inputRequiredText([LEG[1]])];', 'return out;'),
  one('a leg of 0 let through', JOINT, 'if (!(leg > 0))', 'if (!(leg >= 0))'),
  one('a leg longer than the pad let through', JOINT, 'return out.length ? out : trunnionFeProblems(', 'return out.length ? out : ((x) => (x ? [] : []))('),
  one('k given for a solid trunnion', JOINT, 'g.solid ? null :', 'false ? null :'),
  one('a hot spot read past a narrow pad', JOINT, 'const weld = readable ?', 'const weld = true ?'),
  one('a blank load taken as nothing', JOINT, 'jointLoadsMissing(c).length ? null :', 'false ? null :'),
  one('the pad\'s edge read as the weld toe', JOINT, 'fe?.places.WELD', 'fe?.places.PAD_EDGE'),
  one('along read as around', JOINT, "read('weld-along', weld?.along)", "read('weld-along', weld?.around)"),
  one('pad rows without a pad', JOINT, "padded || !id.startsWith('pad-')", 'true'),
  one('k judged as a stress', JOINT, "quantity: 'SELECTED_DISPLACEMENT'", "quantity: 'WELD_STRUCTURAL_STRESS'"),
  one('a number that was not read judged', JOINT, 'Number.isFinite(r.joint.values[row])', 'true'),
  one('a blank load not named in the note', VIEW, 'missing.length ?', 'false ?'),
  one('the trunnion called a branch', VIEW, "tube: 'trunnion'", "tube: 'branch'"),
  one('the comparison left out of the record', RECORD, 'joint && run.kellogg.ok ?', 'false ?'),
  one('a refused case still shows a comparison', RECORD, 'joint && run.kellogg.ok ?', 'joint ?'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
