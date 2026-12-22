/**
 * Falsifiers for scripts/wrc-ug28-check.mjs: each breaks the UG-28 chart method or its tables in memory
 * (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const UG = 'src/app/extpressure/ug28.js';
const TAB = 'src/app/extpressure/ug28-tables.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-ug28-check.mjs';
export const FALSIFIERS = [
  one('a Table G cell typed with the wrong exponent', TAB, '[6.6, 0.000241]', '[6.6, 0.00241]'),
  one('a Table G cell mistyped by one digit', TAB, '[8.0, 0.000142]', '[8.0, 0.000152]'),
  one('an HA-5 cell mistyped', TAB, '[0.0015, 133]', '[0.0015, 138]'),
  one('Table G interpolated linearly, not on logarithms', UG, 'return Math.exp(ln(y1) + f * (ln(y2) - ln(y1)));', 'const g = (x - x1) / (x2 - x1); return y1 + g * (y2 - y1);'),
  one('rows of Do/t interpolated linearly in Do/t', UG, 'const f = (ln(doT) - ln(lo.doT)) / (ln(hi.doT) - ln(lo.doT));', 'const f = (doT - lo.doT) / (hi.doT - lo.doT) * 0.5;'),
  one('the shell formula without 4/3', UG, ': (4 * B) / (3 * doT);', ': B / doT;'),
  one('the head A with 0.25 for 0.125', UG, 'const A = 0.125 / roT;', 'const A = 0.25 / roT;'),
  one('the elastic shell formula with 4 for 2', UG, '? (2 * fa.A * E) / (3 * doT)', '? (4 * fa.A * E) / (3 * doT)'),
  one('B not interpolated in temperature (the lower one used)', UG, "return { B: bl.B + f * (bh.B - bl.B), elastic: false, E, Etable };", "return { B: bl.B, elastic: false, E, Etable };"),
  one('the L/Do cap at 50 removed', UG, 'if (L > UG28_LIMITS.maxLOverDo) {', 'if (false) {'),
  one('the A cap at 0.1 removed', UG, 'if (A > UG28_LIMITS.maxA) {', 'if (false) {'),
  one('a Table G row read without its first point', UG, 'export function rowFactorA(row, lOverDo) {\n  const pts = row.rows;', 'export function rowFactorA(row, lOverDo) {\n  const pts = row.rows.slice(1);'),
  one('Do/t below 10 let through', UG, 'if (doT < UG28_LIMITS.minDoT) {', 'if (false) {'),
  one('beyond Table G allowed by default', UG, '{ allowTheory = false } = {}', '{ allowTheory = true } = {}'),
  one('the warning left off the anchored recomputed Figure G', UG, '    notes.push(UG28_FILLED_WARNING);\n', ''),
  one('the tab not using the recomputed Figure G in a Table G gap', 'src/app/extpressure/ug28-case.js', 'factorAShell(Do / t, L / Do, { allowTheory: true })', 'factorAShell(Do / t, L / Do)'),
  one('the recomputed Figure G with whole numbers of lobes', UG, 'for (let n = 2; n <= 400; n += 0.01) {', 'for (let n = 2; n <= 400; n += 1) {'),
  one('the recomputed Figure G with R the mean radius', UG, 'const tR = 2 / doT; // t / R with R = Do/2', 'const tR = 2 / (doT - 1);'),
];

if (isMain(import.meta.url)) {
  runFalsifiers(CHECK, FALSIFIERS, { timeout: 120000 });
}
