/**
 * Falsifiers for scripts/lafea-modeller-branch-link-check.mjs (roadmap 2.1). Each breaks the branch's "Open in
 * modeller" in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const LINK = 'src/app/modeller/branch-link.js';
const FE = 'src/app/modeller/branch-link-fe.js';
const ROUTER = 'src/app/modeller/method-router.js';
const covers = ['ADV-MOD-2.1'];
const one = (name, file, find, replace) => ({ name, covers, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/lafea-modeller-branch-link-check.mjs';
export const FALSIFIERS = [
  one('a value read through a sum written over the tab\'s own', LINK, 'if (!near(num(obj[key]), value)) obj[key] = value;', 'if (num(obj[key]) !== value) obj[key] = value;'),
  one('the branch started just under the run\'s top', LINK, 'offset: -R,', 'offset: -1,'),
  one('the branch started at the far wall', LINK, 'offset: -R,', 'offset: -2 * R,'),
  one('the branch slanting half as much as the tab\'s', LINK, 'inclination: 90 - angle,', 'inclination: (90 - angle) / 2,'),
  one('the pad\'s ring as wide as the tab\'s along the run', LINK, 'const ring = (padDiameter * s) / 2;', 'const ring = padDiameter / 2;'),
  one('a slanting pad read back across the branch', LINK, 'clean((2 * num(padSection.params.outerRadius)) / sine(angle))', 'clean(2 * num(padSection.params.outerRadius))'),
  one('a run too short for a slanting branch', LINK, 'Math.max(4 * od, 2 * halfRun)', '1.2 * od'),
  one('a pad that is not drawn turned off on the tab', LINK, "l.trim.params.tabPad === 'not-drawn' ? undefined : null", 'null'),
  one('a pad taken away in the modeller left on', LINK, 'else if (read.pad === null) next.pad.on = false;', ''),
  one('a pad with no clear owner dropped without a word', LINK, "const problems = l.warnings.filter((w) => !(deleted && w.startsWith('Stored pad')));", 'const problems = [];'),
  one('a hole that is not the branch\'s bore taken as it', LINK, 'if (!near(num(l.boreTool.params.radius), radius - wall))', 'if (false)'),
  one('a hole beside the branch taken as its own', LINK, 'if (!sameAxis(l.bore))', 'if (false)'),
  one('a hole that stops in the wall taken as through', LINK, "if (!(-num(l.bore.params.offset) >= num(l.hostSection.params.thickness)))", 'if (false)'),
  one('an equal-size tee drawn', LINK, 'if (d >= od)', 'if (d > od)'),
  one('the FE run on the tab\'s sizes, not the model\'s', FE, 'const c = mergeBranch(tabCase, read);', 'const c = tabCase;'),
  one('a blank corrosion allowance run as if it were filled in', FE, 'if (missing.length) return', 'if (false) return'),
  one('the FE\'s own limits ignored', FE, 'if (problems.length) return', 'if (false) return'),
  one('the finest mesh shown, not the tab\'s', FE, 'shownResults(results).at(-1)', 'results.at(-1)'),
  one('the verdicts judged on the shown meshes only', FE, 'branchConvergence(results)', 'branchConvergence(shownResults(results))'),
  one('the equation\'s i for the run\'s end shown for the branch', FE, 'epri?.i.branch[key]', 'epri?.i.run[key]'),
  one('the branch FE offered for a slanting branch', ROUTER, 'readBranch(features, id).angle === 90', 'readBranch(features, id).angle > 0'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
