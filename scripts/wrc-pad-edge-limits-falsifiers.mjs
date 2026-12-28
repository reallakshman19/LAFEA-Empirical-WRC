/**
 * Falsifiers for scripts/wrc-pad-edge-limits-check.mjs: each breaks a limit, where it applies, or what the report says of it, in memory
 * (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const TYPES = 'src/app/wrc/wrc-load-types.js';
const CALC = 'src/app/wrc/wrc-calc.js';
const SPHERE = 'src/app/wrc/wrc-sphere-calc.js';
const CORE = 'src/core/stress-categories/categories.js';
const NOZZLE = 'src/app/stress-categories/nozzle-categories.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-pad-edge-limits-check.mjs';
export const FALSIFIERS = [
  one('the total at a pad\'s edge still held to 1.5 S', TYPES, '      byTable\n', '      false\n'),
  one('the total held to the table\'s limit everywhere', TYPES, '      byTable\n', '      true\n'),
  one('k raises S_PS', TYPES, 'governing.stressIntensity, governing.location, Sps, spsText)\n        :', 'governing.stressIntensity, governing.location, f * Sps, spsText)\n        :'),
  one('the pad\'s edge is not marked', CALC, '        atPadEdge: true,', '        atPadEdge: false,'),
  one('load bending set primary is ignored', TYPES, " && input?.bendingClass !== 'PB'", ''),
  one('the shoe tab and the modeller follow it too', TYPES, "input?.padEdgeLimits !== 'APP' && ", ''),
  one('only a sustained case follows it', CALC, "(loadType === 'SUSTAINED' || loadType === 'OCCASIONAL')", "(loadType === 'SUSTAINED')"),
  one('a sphere\'s pad does not follow it', SPHERE, 'k, byTable,', 'k,'),
  one('the FE\'s categories do not follow it', NOZZLE, "bendingByRow: junction === 'PAD_EDGE' && padEdgeByTable(input)", 'bendingByRow: false'),
  one('the FE\'s categories follow it at a nozzle too', NOZZLE, "bendingByRow: junction === 'PAD_EDGE' && padEdgeByTable(input)", 'bendingByRow: padEdgeByTable(input)'),
  one('the FE\'s membrane is left out', CORE, 'items = [...pm(), pl(), range()];\n    rule = `Bending', 'items = [...pm(), range()];\n    rule = `Bending'),
  one('the report does not say it', 'src/app/wrc/wrc-report.js', 'l.result.codeCheck?.byTable', 'false'),
  one('the printed table is said to be compared', 'src/core/stress-categories/table-5-6.js', 'by analogy; not yet compared with the printed table', 'by analogy'),
];

if (isMain(import.meta.url)) await runFalsifiers(CHECK, FALSIFIERS);
