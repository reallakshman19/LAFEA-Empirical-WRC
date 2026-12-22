/**
 * Falsifiers for scripts/wrc-stayed-plate-check.mjs: each breaks the stayed plate check in memory
 * (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const JS = 'src/app/extpressure/stayed-plate.js';
const CASE = 'src/app/extpressure/stayed-plate-case.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-stayed-plate-check.mjs';
export const FALSIFIERS = [
  one('UG-47 with C upside down', JS, 'const tRequired = p * Math.sqrt(P / (S * C));', 'const tRequired = p * Math.sqrt((P * C) / S);'),
  one('the largest pitch without C', JS, 'const pMax = t * Math.sqrt((S * C) / P);', 'const pMax = t * Math.sqrt(S / P);'),
  one('the stay load on half the area', JS, 'const load = P * h * v;', 'const load = (P * h * v) / 2;'),
  one('the stay area from the radius as diameter', JS, 'const area = (Math.PI * d * d) / 4;', 'const area = Math.PI * d * d;'),
  one('the plate verdict inverted', JS, 'plateOk: t >= tRequired,', 'plateOk: t <= tRequired,'),
  one('a missing input named by its code', CASE, ".map((k) => LABELS[`stays.${k}`]);", ';'),
];

if (isMain(import.meta.url)) {
  runFalsifiers(CHECK, FALSIFIERS, { timeout: 120000 });
}
