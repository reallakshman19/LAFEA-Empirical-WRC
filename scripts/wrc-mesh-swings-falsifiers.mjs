/** Falsifiers for scripts/wrc-mesh-swings-check.mjs: the 2 % swing made wider, narrower or something else, and a joint that reads otherwise. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const VERDICT = 'src/core/mesh-convergence/verdict.js';
const one = (name, find, replace, file = VERDICT) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-mesh-swings-check.mjs';
export const FALSIFIERS = [
  one('a swing of 5 %', 'export const SWING_LIMIT = 0.02;', 'export const SWING_LIMIT = 0.05;'),
  one('a swing of 1 %', 'export const SWING_LIMIT = 0.02;', 'export const SWING_LIMIT = 0.01;'),
  one('no swing passes', 'swing !== null && swing <= allowed', 'false'),
  one('a slow drift one way passes as a swing', "if (sequence.classification === 'OSCILLATORY') {", "if (['OSCILLATORY', 'DIVERGENT'].includes(sequence.classification)) {"),
  one('the smallest range is kept', 'r.range <= best.range', 'r.range >= best.range', 'src/app/fatigue/fatigue-ranges.js'),
  one('the hot spot read with other factors', '0.67', '0.57', 'src/app/trunnion/toe-round.js'),
];

if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
