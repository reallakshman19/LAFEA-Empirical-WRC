/** Falsifiers for wrc-branch-fatigue-weld-check.mjs (docs/BRANCH.md section 6): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const DATA = 'src/app/fatigue/rigid-run.js';
const PANEL = 'src/app/branch/branch-panel.js';
const one = (name, file, find, replace) => ({ name, covers: ['BRANCH-FATIGUE-WELD'], mutations: [{ file, find, replace }] });
export const CHECK = 'scripts/wrc-branch-fatigue-weld-check.mjs';
export const FALSIFIERS = [
  one('the screen goes back to a run without a weld', DATA, "run.results.some((r) => r.geometry.weld?.link !== 'RIGID')", 'false'),
  one('the weld-line joint is taken for the rigid one', DATA, "r.geometry.weld?.link !== 'RIGID'", '!r.geometry.weld'),
  one('the tab hands it the other joint', PANEL, "joint.runOf('rigid')", "joint.runOf('line')"),
  one('a failed run still gives numbers', DATA, "run.state === 'error'", "run.state === 'never'"),
  one('a stopped run still gives numbers', DATA, "run.state === 'stopped'", "run.state === 'never'"),
  one('a pad too narrow to read is read', DATA, '!run.results.every((r) => hotSpotReadable(r.geometry))', 'false'),
  one('the worker reads the weld-line joint too, which has no toe to read', 'src/app/branch/branch-worker.js', 'r.cases.MC.round ?', 'spec.weldLeg ?'),
  one('the worker sends no fatigue numbers', 'src/app/branch/branch-worker.js', 'r.cases.MC.round ?', 'false ?'),
  one('a blank moment is taken as none', 'src/app/fatigue/fatigue-card.js', "value(key) === undefined || value(key) === '' || ", ''),
];
if (isMain(import.meta.url)) {
  process.env.BRANCH_FATIGUE_QUICK = '1';
  runFalsifiers(CHECK, FALSIFIERS);
}
