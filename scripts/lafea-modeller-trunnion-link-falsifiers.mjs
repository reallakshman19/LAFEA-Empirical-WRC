/**
 * Falsifiers for scripts/lafea-modeller-trunnion-link-check.mjs (roadmap 2.1). Each breaks the trunnion's "Open in
 * modeller" in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const LINK = 'src/app/modeller/trunnion-link.js';
const FE = 'src/app/modeller/trunnion-link-fe.js';
const covers = ['ADV-MOD-2.1'];
const one = (name, file, find, replace) => ({ name, covers, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/lafea-modeller-trunnion-link-check.mjs';
export const FALSIFIERS = [
  one('the overlap left in the length', LINK, 'const arm = clean(length + num(placement.params.offset));', 'const arm = clean(length);'),
  one('a value read through a sum written over the tab\'s own', LINK, '<= 1e-9)) obj[key] = value;', '< 0)) obj[key] = value;'),
  one('the foot not sunk below the pipe\'s curve', LINK, 'Math.ceil(R - Math.sqrt(R * R - r * r) + 1)', '1'),
  one('a pad that is not drawn turned off on the tab', LINK, "l.trim.params.tabPad === 'not-drawn' ? undefined : null", 'null'),
  one('the pad\'s width taken from the centre line', LINK, 'width: clean(num(padSection.params.outerRadius) - radius)', 'width: clean(num(padSection.params.outerRadius))'),
  one('a pad taken away in the modeller left on', LINK, 'else if (read.pad === null) next.pad.on = false;', ''),
  one('a pad with no clear owner dropped without a word', LINK, "const problems = l.warnings.filter((w) => !(deleted && w.startsWith('Stored pad')));", 'const problems = [];'),
  one('an inclined trunnion taken as square', LINK, 'if (num(placement.params.inclination) !== 0)', 'if (false)'),
  one('the FE run on the tab\'s sizes, not the model\'s', FE, 'const c = mergeTrunnion(tabCase, read);', 'const c = mergeTrunnion(tabCase, readTrunnion(features, id)) && tabCase;'),
  one('a blank load run as if it were filled in', FE, 'if (missing.length) return', 'if (false) return'),
  one('the finest mesh shown, not the tab\'s', FE, 'trunnionFeComparison(c, kellogg, shownResults(results))', 'trunnionFeComparison(c, kellogg, results)'),
  one('the verdicts judged on the shown meshes only', FE, 'trunnionConvergence(c, kellogg, results)', 'trunnionConvergence(c, kellogg, shownResults(results))'),
  one('the FE\'s own limit ignored', FE, 'if (problems.length) return', 'if (false) return'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
