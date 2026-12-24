/** Falsifiers for scripts/wrc-trunnion-toe-check.mjs: each breaks one thing about the weld toe beside a trunnion. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const FE = 'src/app/trunnion/trunnion-fe.js';
const COMPARE = 'src/app/trunnion/trunnion-compare.js';
const JOINT = 'src/app/trunnion/trunnion-joint.js';
const RANGES = 'src/app/fatigue/fatigue-ranges.js';
const IIW = 'src/app/fatigue/iiw-fatigue.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-trunnion-toe-check.mjs';
export const FALSIFIERS = [
  one('the toe on the pipe under the pad', FE, 'const Rs = g.OD / 2 + (g.Tpad - g.T);', 'const Rs = g.OD / 2;'),
  one('the toe on the mid-wall', FE, 'Math.asin(g.ro / Rs)', 'Math.asin(g.ro / g.Rm)'),
  one('the weld leg left out', FE, '(g.weld ? g.weld.leg : 0) / Rs', '0'),
  one('the rigid weld moved too', FE, 'if (g.open || g.weld?.link === WELD_LINK.RIGID) return null;', 'if (g.open) return null;'),
  one('the branch moved too', FE, 'if (g.open || g.weld?.link === WELD_LINK.RIGID) return null;', 'if (g.weld?.link === WELD_LINK.RIGID) return null;'),
  one('the toe found and not used', FE, "(label === 'C' || label === 'D') ? beside : null", "(label === 'C' || label === 'D') ? null : null"),
  one('a toe inside the weld line read all the same', FE, 'if (moved && !moved.readable)', 'if (false)'),
  one('a point that is not read left at 0', FE, 'place, location, longitudinal: NaN, circumferential: NaN, shear: NaN,', 'place, location, longitudinal: 0, circumferential: 0, shear: 0,'),
  one('the governing stress named from what is left', COMPARE, "const governing = unread.has('WELD') ? null : ", 'const governing = '),
  one('the largest at the weld taken from what is left', COMPARE, 'for (const place of unread) places[place] =', 'for (const place of []) places[place] ='),
  one('no word on the tab', COMPARE, '...(weldToeRead(result) ? [] :', '...(true ? [] :'),
  one('no word on a pad', COMPARE, '...(c.pad.on ? [{', '...(false ? [{'),
  one('stress categories from what is left', 'src/app/stress-categories/trunnion-categories.js', 'if (!weldToeRead(result)) return {', 'if (false) return {'),
  one('fatigue reads past the gap', RANGES, 'const read = Object.values(result.cases)', 'const read = true || Object.values(result.cases)'),
  one('the unread toe dropped from the fatigue screen', IIW, 'r.unread || finite(r.range)', 'finite(r.range)'),
  one('the fatigue screen names the pad\'s edge as governing', IIW, 'const governing = unread ? null :', 'const governing ='),
  one('the weld-line joint read all the same', JOINT, 'const readable = wide && weldToeRead(result);', 'const readable = wide;'),
];

if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
