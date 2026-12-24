/** Falsifiers for the Branch tab's fatigue warning (docs/BRANCH.md section 6): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

export const CHECK = 'scripts/wrc-branch-fatigue-warning-check.mjs';
const BASIS = 'src/app/branch/branch-fatigue-basis.js';
const one = (name, file, find, replace) => ({ name, covers: ['BRANCH-FATIGUE-WARNING'], mutations: [{ file, find, replace }] });
export const FALSIFIERS = [
  one('the lowest reading is understated', BASIS, 'mostLow: 21', 'mostLow: 15'),
  one('fewer branches are said to read low', BASIS, 'low: 7', 'low: 5'),
  one('the effect on the allowed range is understated', BASIS, 'allowedRangeOver: 26', 'allowedRangeOver: 13'),
  one('the words leave out what was not compared', BASIS, ' Torsion, and a branch with a pad, were not compared.', ''),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
