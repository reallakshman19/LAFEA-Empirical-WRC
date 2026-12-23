/** Falsifiers for scripts/lafea-check-pool-check.mjs: each breaks the check runner in memory; the check must fail. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const POOL = 'scripts/lib/check-pool.mjs';
const breaks = (name, find, replace) => ({ name, covers: ['CHECK-POOL'], mutations: [{ file: POOL, find, replace }] });

export const CHECK = 'scripts/lafea-check-pool-check.mjs';
export const FALSIFIERS = [
  breaks('one check at a time whatever is asked', 'length: workers }', 'length: 1 }'),
  breaks('more at once than asked', 'length: workers }', 'length: workers + 1 }'),
  breaks('the last check of the list dropped', 'while (left.length) {', 'while (left.length > 1) {'),
  breaks('the long checks not started first', '[...together.filter((n) => first.has(n)), ...together.filter((n) => !first.has(n))]', 'together'),
  breaks('the timed checks run beside each other', 'await drain(names.filter((n) => alone.has(n)), 1);', 'await drain(names.filter((n) => alone.has(n)), 2);'),
  breaks('the timed checks run among the others', 'const together = names.filter((n) => !alone.has(n));', 'const together = names;'),
  breaks('results in another order than the names', 'return names.map((n) => done.get(n));', 'return [...done.values()];'),
  breaks('a speed check missing from ALONE', "'lafea-canvas-performance-check.mjs', ", ''),
  breaks('every exit code read as a pass', 'child.on(\'close\', (code) => finish(code));', "child.on('close', () => finish(0));"),
  breaks('a timeout not reported', "{ code: 'ETIMEDOUT' }", '{}'),
  breaks('a timeout that waits for what the check left running', 'child[key].destroy();', 'child[key].resume();'),
  breaks('all cores used', 'Math.min(3, cores - 1)', 'Math.min(4, cores)'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
