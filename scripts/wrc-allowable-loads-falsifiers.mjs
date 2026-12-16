/**
 * Step L2 (decision 24): falsifiers for scripts/wrc-allowable-loads-check.mjs. Each breaks the search in memory
 * (scripts/lib/falsify.mjs); the check must fail. The criteria (HANDOVER §3.3zn):
 *  L2-AC1 the factor on a load case is the largest that passes; L2-AC2 each load on its own, both signs, in WRC
 *  and global axes; L2-AC3 the thickness found is the first that passes every case of every attachment given; L2-AC4 every other answer
 *  is said, not guessed.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const LIMITS = 'src/app/wrc/allowable-loads.js';

export const CHECK = 'scripts/wrc-allowable-loads-check.mjs';
export const FALSIFIERS = [
  {
    name: 'the factor returned is the first one that fails', covers: ['L2-AC1'],
    mutations: [{ file: LIMITS, find: "return { status: 'OK', factor: lo,", replace: "return { status: 'OK', factor: hi," }],
  },
  {
    name: 'the bisection stops at a coarse tolerance', covers: ['L2-AC1'],
    mutations: [{ file: LIMITS, find: 'export const LIMIT_TOLERANCE = 1e-4;', replace: 'export const LIMIT_TOLERANCE = 1e-2;' }],
  },
  {
    name: 'the bisection keeps the wrong half', covers: ['L2-AC1'],
    mutations: [{ file: LIMITS, find: '.ratio <= 1) lo = mid; else hi = mid;', replace: '.ratio <= 1) hi = mid; else lo = mid;' }],
  },
  {
    name: 'a ratio of exactly 1 counted as failing while growing', covers: ['L2-AC1'],
    mutations: [{ file: LIMITS, find: 'while (at.ratio <= 1) {', replace: 'while (at.ratio < 0.5) {' }],
  },
  {
    name: 'only the plus side of each load', covers: ['L2-AC2'],
    mutations: [{ file: LIMITS, find: "return { key, plus: side(1), minus: side(-1) };", replace: "return { key, plus: side(1), minus: side(1) };" }],
  },
  {
    name: 'global loads not turned into WRC loads', covers: ['L2-AC2'],
    mutations: [{ file: LIMITS, find: 'loads: toWrcLoads({ [key]: 1 }, frame)', replace: 'loads: { P: 1 }' }],
  },
  {
    name: 'the global frame taken at angle 0', covers: ['L2-AC2'],
    mutations: [{ file: LIMITS, find: 'frameAt(input.axes, input.attachmentAngle)', replace: 'frameAt(input.axes, 0)' }],
  },
  {
    name: 'the thickness one step past the first that passes', covers: ['L2-AC3'],
    mutations: [{ file: LIMITS, find: "if (v === 'PASS') return { status: 'FOUND', value };", replace: "if (v === 'PASS') return { status: 'FOUND', value: value + grid };" }],
  },
  {
    name: 'one load case enough to pass', covers: ['L2-AC3'],
    mutations: [{ file: LIMITS, find: 'pass &&= batch.codeCheck.pass;', replace: 'pass &&= batch.cases[0].result.codeCheck.pass;' }],
  },
  {
    name: 'the shell thickness checked on the first attachment only', covers: ['L2-AC3'],
    mutations: [{ file: LIMITS, find: 'for (const input of list) {', replace: 'for (const input of list.slice(0, 1)) {' }],
  },
  {
    name: 'the US step taken as 0.0625 mm, not 1/16 in', covers: ['L2-AC3'],
    mutations: [{ file: LIMITS, find: "unitSystem(input).id === 'US' ? 25.4 / 16 : 0.5", replace: "unitSystem(input).id === 'US' ? 0.0625 : 0.5" }],
  },
  {
    name: 'a failing pressure not reported', covers: ['L2-AC4'],
    mutations: [{ file: LIMITS, find: "if (zero.ratio > 1) return { status: 'PRESSURE_FAILS', worst: zero.worst };", replace: '' }],
  },
  {
    name: 'an attachment outside WRC 537 given a limit', covers: ['L2-AC4'],
    mutations: [{ file: LIMITS, find: "if (zero.blocked) return { status: 'BLOCKED', reasons: zero.reasons };", replace: "if (zero.blocked) return { status: 'OK', factor: 1, reasons: zero.reasons };" }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
