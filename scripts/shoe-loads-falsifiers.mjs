/**
 * Decision 25, batch 3c: falsifiers for scripts/shoe-loads-check.mjs (SHOE-B3-AC5, SHOE-B3-AC6). Each breaks the
 * shoe loads paste, the limits search or the weld's use of load sizes in memory (scripts/lib/falsify.mjs); the check
 * must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const LOADS = 'src/app/shoe/shoe-loads.js';
const LIMITS = 'src/app/shoe/shoe-limits.js';
const WELD = 'src/app/shoe/shoe-weld.js';

export const CHECK = 'scripts/shoe-loads-check.mjs';
export const FALSIFIERS = [
  { name: 'a header unit ignored', covers: ['SHOE-B3-AC5'],
    mutations: [{ file: LOADS, find: 'if (unit) column.factor = PASTE_FORCE_UNITS[unit];', replace: 'if (unit) void 0;' }] },
  { name: 'global loads keep their sign', covers: ['SHOE-B3-AC5'],
    mutations: [{ file: LOADS, find: "const f = (axis) => Math.abs(values[`F${axis.toLowerCase()}`] ?? NaN);", replace: "const f = (axis) => values[`F${axis.toLowerCase()}`] ?? NaN;" }] },
  { name: 'the vertical and pipe axes swapped', covers: ['SHOE-B3-AC5'],
    mutations: [{ file: LOADS, find: 'row.W = f(vertical); row.WL = f(pipeAxis);', replace: 'row.W = f(pipeAxis); row.WL = f(vertical);' }] },
  { name: 'a CAESAR II tag not read', covers: ['SHOE-B3-AC5'],
    mutations: [{ file: LOADS, find: 'if (tag) row.kind = kindOf(tag);', replace: '' }] },
  { name: 'a repeated case name allowed', covers: ['SHOE-B3-AC5'],
    mutations: [{ file: LOADS, find: "else if (names.has(row.name.toLowerCase())) problems.push(", replace: "else if (false) problems.push(" }] },
  { name: 'merge drops the kept pressure', covers: ['SHOE-B3-AC5'],
    mutations: [{ file: LOADS, find: "pressure: row.pressure ?? old?.pressure ?? '',", replace: "pressure: row.pressure ?? ''," }] },
  { name: 'merge matches names with case', covers: ['SHOE-B3-AC5'],
    mutations: [{ file: LOADS, find: "const at = out.findIndex((c) => String(c.name).trim().toLowerCase() === row.name.trim().toLowerCase());", replace: 'const at = out.findIndex((c) => c.name === row.name);' }] },
  { name: 'the search stops early', covers: ['SHOE-B3-AC6'],
    mutations: [{ file: LIMITS, find: 'export const LIMIT_TOLERANCE = 1e-10;', replace: 'export const LIMIT_TOLERANCE = 1e-3;' }] },
  { name: 'the limit reported from the failing side', covers: ['SHOE-B3-AC6'],
    mutations: [{ file: LIMITS, find: "  return { status: 'OK', value: lo };", replace: "  return { status: 'OK', value: hi };" }] },
  { name: 'the weld takes the sign of WL', covers: ['SHOE-B3-AC6'],
    mutations: [{ file: WELD, find: 'const ML = Math.abs(Number(loads.WL) || 0) * Number(height);', replace: 'const ML = (Number(loads.WL) || 0) * Number(height);' }] },
  { name: 'the pressure failing alone not reported', covers: ['SHOE-B3-AC6'],
    mutations: [{ file: LIMITS, find: "if (atZero.ratio > 1) return { name: lc.name, status: 'PRESSURE_FAILS'", replace: "if (false) return { name: lc.name, status: 'PRESSURE_FAILS'" }] },
  { name: 'the weld takes the sign of W', covers: ['SHOE-B3-AC6'],
    mutations: [{ file: WELD, find: 'const W = Math.abs(Number(loads.W) || 0);', replace: 'const W = Number(loads.W) || 0;' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
