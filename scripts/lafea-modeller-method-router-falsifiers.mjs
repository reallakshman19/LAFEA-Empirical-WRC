/**
 * Falsifiers for scripts/lafea-modeller-method-router-check.mjs (roadmap 2.2). Each breaks the choice of method in
 * memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const ROUTER = 'src/app/modeller/method-router.js';
const SCREEN = 'src/app/modeller/wrc-screen.js';
const covers = ['ADV-MOD-2.2'];
const one = (name, file, find, replace) => ({ name, covers, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/lafea-modeller-method-router-check.mjs';
export const FALSIFIERS = [
  one('a lug with torsion sent to WRC 537', ROUTER, "if (method.kind === 'FE_ONLY')", 'if (false)'),
  one('a trunnion the Pipe trunnion tab can take left to the native FE', ROUTER, 'taken = true;', ''),
  one('an input error taken as a reason to change method', ROUTER, 'if (typed.length)', 'if (false)'),
  one('the modeller\'s reason put in place of the vessel tab\'s', ROUTER, "row(plan.id, 'TRUNNION_TAB', method.reason", "row(plan.id, 'TRUNNION_TAB', 'Too large'"),
  one('an inclined attachment sent to the local shell FE', ROUTER, 'placement.params.inclination === 0 && host', 'host'),
  one('a pipe shoe treated as any attachment', ROUTER, 'if (shoes.has(trim.id))', 'if (false)'),
  one('only the last screen of an attachment shown', ROUTER, '[...(screens.get(plan.attachment) ?? []), plan]', '[plan]'),
  one('the attachment\'s radius given to WRC 537 for its diameter', SCREEN, "attachmentOutsideDiameter:rectangle?'':2*outer", "attachmentOutsideDiameter:rectangle?'':outer"),
  one('the shell\'s inside diameter given for its outside', SCREEN, 'shellOutsideDiameter:2*host.section.outer', 'shellOutsideDiameter:2*host.section.inner'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
