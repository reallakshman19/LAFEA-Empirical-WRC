/** Falsifiers for scripts/wrc-loads-scale-check.mjs: each breaks the multiplying in memory (scripts/lib/falsify.mjs); the check must fail. */
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';
import { isMain } from './lib/falsify.mjs';

const MODULE = 'src/app/wrc/loads-scale.js';
const one = (name, find, replace) => ({ name, mutations: [{ file: MODULE, find, replace }] });

export const CHECK = 'scripts/wrc-loads-scale-check.mjs';
export const FALSIFIERS = [
  one('added, not multiplied', 'Number(value) * k', 'Number(value) + k'),
  one('the long tail of 1.2 × 18 kept', 'roundSig(Number(value) * k, 12)', 'Number(value) * k'),
  one('rounded to what a box shows', 'roundSig(Number(value) * k, 12)', 'roundSig(Number(value) * k, 2)'),
  one('a blank load becomes 0', "if (value === '') { blank += 1; continue; }", ''),
  one('blanks not told', "blank += 1; continue;", 'continue;'),
  one('0 wipes the loads', 'if (k === 0) return', 'if (false) return'),
  one('an empty box multiplies by 0', "text === '' || !Number.isFinite(k)", '!Number.isFinite(k) && text !== \'\''),
  one('the selected case only, whatever is chosen', "if (scope === 'ATTACHMENT') return all(vessel.active);", ''),
  one('every attachment left out', "if (scope === 'VESSEL') return vessel.attachments.flatMap((_, i) => all(i));", "if (scope === 'VESSEL') return all(vessel.active);"),
  one('the first case, not the selected one', 'vessel.attachments[vessel.active].activeCase]', '0]'),
  one('the WRC loads multiplied, not the global ones', 'const own = lc.global ?? lc.loads;', 'const own = lc.loads;'),
  one('the WRC loads of global ones left behind', 'withGlobalLoads({ ...next.shell, ...a }).loadCases', 'a.loadCases'),
  one('the vessel passed in is changed', 'const next = JSON.parse(JSON.stringify(vessel));', 'const next = vessel;'),
  one('nothing to multiply passes for done', 'if (!changed) return', 'if (false) return'),
  one('a turned sign not told', 'k < 0 ?', 'k < -9 ?'),
];

if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
