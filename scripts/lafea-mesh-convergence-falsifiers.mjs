/**
 * Falsifiers for scripts/lafea-mesh-convergence-check.mjs (roadmap 1.1): each breaks the convergence judgement in
 * memory (scripts/lib/falsify.mjs); the check must fail. The first are the roadmap's: an oscillating series that is
 * not flagged, or that passes though it swings by more than the 2 % the owner allowed on 2026-12-25.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const SEQUENCE = 'src/core/mesh-convergence/sequence.js';
const VERDICT = 'src/core/mesh-convergence/verdict.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/lafea-mesh-convergence-check.mjs';
export const FALSIFIERS = [
  one('an oscillating series is not seen as one', SEQUENCE, "if (differences.some((value, index) => index > 0 && value * differences[index - 1] < 0)) return emptySequence('OSCILLATORY');", ''),
  one('an oscillating series counts as a trend', VERDICT, "export const PUBLISHABLE_TRENDS = Object.freeze(['ASYMPTOTIC',", "export const PUBLISHABLE_TRENDS = Object.freeze(['OSCILLATORY', 'ASYMPTOTIC',"),
  one('any swing passes', VERDICT, 'swing !== null && swing <= allowed', 'swing !== null'),
  one('no swing passes', VERDICT, 'swing !== null && swing <= allowed', 'false'),
  one('a swing of 3 %', VERDICT, 'export const SWING_LIMIT = 0.02;', 'export const SWING_LIMIT = 0.03;'),
  one('a displacement may swing by 2 %', VERDICT, 'const allowed = Math.min(SWING_LIMIT, core.limit);', 'const allowed = SWING_LIMIT;'),
  one('the last change counts, not the whole swing', VERDICT, 'swing !== null && swing <= allowed', 'Math.abs(change) <= allowed'),
  one('a slow drift one way passes as a swing', VERDICT, "if (sequence.classification === 'OSCILLATORY') {", "if (['OSCILLATORY', 'DIVERGENT'].includes(sequence.classification)) {"),
  one('a swing at a sharp corner passes', VERDICT, "if (kind === 'CORNER') return done('NOT_CONVERGED',", "if (kind === 'CORNER' && sequence.classification !== 'OSCILLATORY') return done('NOT_CONVERGED',"),
  one('unequal meshes judged as if equal', SEQUENCE, 'if (!(changeRatio > Math.log(coarseRatio) / Math.log(fineRatio))) return NaN;', 'if (!(changeRatio > 1)) return NaN;'),
  one('the order equation with the ratios swapped', SEQUENCE, '(coarseRatio ** p - 1) / (1 - fineRatio ** -p)', '(fineRatio ** p - 1) / (1 - coarseRatio ** -p)'),
  one('Richardson on the wrong side', SEQUENCE, 'const correction = (fine - medium) / denominator;', 'const correction = (medium - fine) / denominator;'),
  one('a GCI factor of 1', VERDICT, 'gciSafetyFactor: 1.25', 'gciSafetyFactor: 1'),
  one('the estimated error left is not looked at', VERDICT, 'if (gci !== null && gci > core.limit)', 'if (gci !== null && gci > 1)'),
  one('the last change is not held to the limit', VERDICT, 'if (Math.abs(change) > core.limit || !core.accepted)', 'if (!sequence.classification)'),
  one('a growing smooth number is called singular', VERDICT, "(kind === 'PEAK' && sequence.classification === 'DIVERGENT')", "(sequence.classification === 'DIVERGENT')"),
  one('a growing peak is not singular', VERDICT, "(kind === 'PEAK' && sequence.classification === 'DIVERGENT')", 'false'),
  one('a sharp corner may pass', VERDICT, "if (kind === 'CORNER') return done('NOT_CONVERGED',", "if (kind === 'NONE') return done('NOT_CONVERGED',"),
  one('two meshes are judged', VERDICT, 'if (list.length < 3)', 'if (list.length < 2)'),
  one('mesh size from the count to the first power', VERDICT, '1 / Math.sqrt(count)', '1 / count'),
  one('the swing over the last two meshes only', VERDICT, '(Math.max(...list) - Math.min(...list)) / scale', 'Math.abs(fine - medium) / scale'),
  one('the summary calls a table with a failing number a pass', VERDICT, "const verdict = usable > 0 && count.PASS === usable ? 'PASS'", "const verdict = count.PASS > 0 ? 'PASS'"),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
