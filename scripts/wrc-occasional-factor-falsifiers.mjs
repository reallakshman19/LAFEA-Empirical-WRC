/** Falsifiers for scripts/wrc-occasional-factor-check.mjs: each breaks one thing in memory (scripts/lib/falsify.mjs); the check must fail. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const TYPES = 'src/app/wrc/wrc-load-types.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-occasional-factor-check.mjs';
export const FALSIFIERS = [
  one('blank takes 1.2 again', TYPES, 'DEFAULT_OCCASIONAL_FACTOR = 1;', 'DEFAULT_OCCASIONAL_FACTOR = 1.2;'),
  one('the starting case holds 1.2 again', 'src/app/wrc/wrc-calc.js', '  occasionalFactor: 1,', '  occasionalFactor: 1.2,'),
  one('a typed k is dropped', TYPES, '  const n = Number(v);\n  return Number.isFinite(n) ? n : NaN;', '  return DEFAULT_OCCASIONAL_FACTOR;'),
  one('k raises S_PS at a pad\'s edge', TYPES, 'governing.stressIntensity, governing.location, Sps, spsText)\n        :', 'governing.stressIntensity, governing.location, f * Sps, spsText)\n        :'),
  one('the own wall keeps 1.2', 'src/app/wrc/wrc-nozzle-wall.js', 'const k = occasional ? occasionalFactor(input) : 1;', 'const k = occasional ? 1.2 : 1;'),
  one('a sphere keeps 1.2', 'src/app/wrc/wrc-sphere-calc.js', 'const k = occasionalFactor(input);', 'const k = 1.2;'),
  one('the FE\'s categories keep 1.2', 'src/app/stress-categories/nozzle-categories.js', 'k: occasionalFactor(input),', 'k: 1.2,'),
  one('a saved 1.2 reads as typed', 'src/app/wrc/wrc-inputs.js', "f.key === 'occasionalFactor' ? formerDefault(state, c) : state", 'state'),
  one('the note stands at k = 1 too', TYPES, "type !== 'OCCASIONAL' || !(k > 1)", "type !== 'OCCASIONAL'"),
  one('the note stands on every load type', TYPES, "type !== 'OCCASIONAL' || !(k > 1)", '!(k > 1)'),
  one('the record does not say it', 'src/app/wrc/wrc-report.js', 'esc(occasionalFactorNote(cc.loadType, cc.k))', "''"),
  one('the printed table is said to be compared', TYPES, 'Table 5.3 is not yet compared with print. ', ''),
  one('the shoe tab moves too', 'src/app/shoe/shoe-wrc.js', 'SHOE_OCCASIONAL_FACTOR = 1.2;', 'SHOE_OCCASIONAL_FACTOR = 1;'),
];

if (isMain(import.meta.url)) await runFalsifiers(CHECK, FALSIFIERS);
