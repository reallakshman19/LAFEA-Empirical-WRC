/**
 * Decision 25, batch 1: falsifiers for scripts/shoe-private-benchmarks-harness-check.mjs (SHOE-B1-AC3). Each breaks
 * the harness in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const LIB = 'scripts/lib/private-benchmarks.mjs';
const RUNNER = 'scripts/run-all-checks.mjs';

export const CHECK = 'scripts/shoe-private-benchmarks-harness-check.mjs';
export const FALSIFIERS = [
  { name: 'a missing oracle exits 0, so it would count as a pass', covers: ['SHOE-B1-AC3'],
    mutations: [{ file: LIB, find: 'export const SKIP_EXIT_CODE = 78;', replace: 'export const SKIP_EXIT_CODE = 0;' }] },
  { name: 'the runner does not turn exit 78 into SKIPPED', covers: ['SHOE-B1-AC3'],
    mutations: [{ file: RUNNER, find: 'if (run.status === 78 && !run.error) {', replace: 'if (run.status === 79 && !run.error) {' }] },
  { name: 'a repeated case not noticed', covers: ['SHOE-B1-AC2'],
    mutations: [{ file: LIB, find: 'if (seen.has(key)) problems.push', replace: 'if (false) problems.push' }] },
  { name: 'a missing case not noticed', covers: ['SHOE-B1-AC2'],
    mutations: [{ file: LIB, find: "if (!seen.has(`${material} ${nps} ${pad} ${loadCase}`)) problems.push", replace: 'if (false) problems.push' }] },
  { name: 'a case whose cells do not hold its pipe size accepted', covers: ['SHOE-B1-AC2'],
    mutations: [{ file: LIB, find: '|| !sameNumber(c?.N16, x?.nps) ||', replace: '||' }] },
  { name: 'a weld case with the wrong material accepted', covers: ['SHOE-B1-AC2'],
    mutations: [{ file: LIB, find: '|| c?.K22 !== x?.material ||', replace: '||' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
