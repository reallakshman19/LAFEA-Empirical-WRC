/**
 * Falsifiers for scripts/wrc-jacket-stays-check.mjs: each breaks the half-pipe jacket or stayed plate check in memory
 * (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const JS = 'src/app/extpressure/jacket-stays.js';
const CASE = 'src/app/extpressure/jacket-stays-case.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-jacket-stays-check.mjs';
export const FALSIFIERS = [
  one('the shell radius taken as the outside radius', JS, 'const R = Do / 2 - tv;', 'const R = Do / 2;'),
  one('S′ as the hoop stress, not the longitudinal', JS, 'const Slong = (P * R) / (2 * tv) + (Sextra || 0);', 'const Slong = (P * R) / tv + (Sextra || 0);'),
  one('a compressive S′ raising F', JS, 'const Sprime = Math.max(Slong, 0);', 'const Sprime = Slong;'),
  one('F with 1.5·S taken as S', JS, 'const F = Math.min(1.5 * Sv, 1.5 * Sv - Sprime);', 'const F = Math.min(Sv, Sv - Sprime);'),
  one('P′ as F·K', JS, 'const Pallow = K > 0 ? F / K : NaN;', 'const Pallow = K > 0 ? F * K / 11025 : NaN;'),
  one('the half-pipe wall without 0.85', JS, 'const pipeT = (P1 * r) / (0.85 * Sp - 0.6 * P1);', 'const pipeT = (P1 * r) / (Sp - 0.6 * P1);'),
  one('the half-pipe radius taken as the outside one', JS, 'const r = Dp / 2 - tp;', 'const r = Dp / 2 + 0.6;'),
  one('the shell wall without E', JS, 'const shellT = P > 0 ? (P * R) / (Sv * E - 0.6 * P) : 0;', 'const shellT = P > 0 ? (P * R) / (Sv - 0.6 * P) : 0;'),
  one('the weld rule on the thicker wall', JS, 'const wsMin = 1.414 * Math.min(tv, tp);', 'const wsMin = 1.414 * Math.max(tv, tp) + 0.01;'),
  one('UG-47 with C upside down', JS, 'const tRequired = p * Math.sqrt(P / (S * C));', 'const tRequired = p * Math.sqrt((P * C) / S);'),
  one('the largest pitch without C', JS, 'const pMax = t * Math.sqrt((S * C) / P);', 'const pMax = t * Math.sqrt(S / P);'),
  one('the stay load on half the area', JS, 'const load = P * h * v;', 'const load = (P * h * v) / 2;'),
  one('the stay area from the radius as diameter', JS, 'const area = (Math.PI * d * d) / 4;', 'const area = Math.PI * d * d;'),
  one('K not asked for when blank', CASE, "needsK: !(v.K > 0),", "needsK: false,"),
  one('a missing input named by its code', CASE, "problems.push(LABELS[`jacket.${k}`]);", 'problems.push(k);'),
];

if (isMain(import.meta.url)) {
  runFalsifiers(CHECK, FALSIFIERS, { timeout: 120000 });
}
