/**
 * Decision 25, batch 6b: falsifiers for scripts/shoe-sizes-check.mjs (SHOE-B6-AC1, SHOE-B6-AC4). Each breaks the
 * size table, putting a size into the shoe, or its load factor in memory (scripts/lib/falsify.mjs); the check must
 * fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const SIZES = 'src/app/shoe/shoe-sizes.js';
const CASE = 'src/app/shoe/shoe-case.js';
const SUPPORTS = 'src/app/shoe/shoe-supports.js';

export const CHECK = 'scripts/shoe-sizes-check.mjs';
export const FALSIFIERS = [
  { name: 'inches read as mm', covers: ['SHOE-B6-AC4'],
    mutations: [{ file: SIZES, find: "const LENGTH_UNITS = Object.freeze({ mm: 1, in: 25.4,", replace: "const LENGTH_UNITS = Object.freeze({ mm: 1, in: 1," }] },
  { name: 'a blank cell taken as 0', covers: ['SHOE-B6-AC4'],
    mutations: [{ file: SIZES, find: "    if (size[key] === '' || size[key] === undefined) continue;", replace: "    if (size[key] === undefined) continue;" }] },
  { name: 'own plates resized by L1', covers: ['SHOE-B6-AC4'],
    mutations: [{ file: SIZES, find: '    if (ARRANGEMENT_ONLY.includes(key) && isCustomShoe(c.shoe)) continue;', replace: '' }] },
  { name: 'a repeated size allowed', covers: ['SHOE-B6-AC4'],
    mutations: [{ file: SIZES, find: "    else if (seen.has(size.label.toLowerCase())) problems.push(", replace: '    else if (false) problems.push(' }] },
  { name: 'a size with no OD allowed', covers: ['SHOE-B6-AC4'],
    mutations: [{ file: SIZES, find: "if (keys.includes('outsideDiameter') && size.outsideDiameter === '') problems.push(", replace: 'if (false) problems.push(' }] },
  { name: 'a size changes the shoe it came from', covers: ['SHOE-B6-AC4'],
    mutations: [{ file: SIZES, find: 'const c = JSON.parse(JSON.stringify(normalizeShoeCase(raw)));', replace: 'const c = raw;' }] },
  { name: 'the load factor is the first case\'s', covers: ['SHOE-B6-AC4'],
    mutations: [{ file: SIZES, find: 'const least = counted.reduce((a, b) => (value(b) < value(a) ? b : a));', replace: 'const least = counted[0];' }] },
  { name: 'the pressure failing alone gives no factor', covers: ['SHOE-B6-AC4'],
    mutations: [{ file: SIZES, find: 'const value = (x) => ({ OK: x.factor, NO_LIMIT: Infinity, PRESSURE_FAILS: 0 }[x.status]);', replace: 'const value = (x) => ({ OK: x.factor, NO_LIMIT: Infinity }[x.status]);' }] },
  { name: 'sizes not kept in the case', covers: ['SHOE-B6-AC4'],
    mutations: [{ file: CASE, find: 'sizes: (Array.isArray(r.sizes) ? r.sizes : []).slice(0, MAX_SIZES).map(normalizeSize),', replace: 'sizes: [],' }] },
  { name: 'a failing size counted as passing', covers: ['SHOE-B6-AC1'],
    mutations: [{ file: SUPPORTS, find: '    failing: ran.filter((s) => !s.pass).length,', replace: '    failing: 0,' }] },
  { name: 'the verdict skips the weld', covers: ['SHOE-B6-AC1'],
    mutations: [{ file: SUPPORTS, find: "  return { ok: true, pass: checked.every((x) => x.pass), worst: worstOf(all), byCheck };", replace: "  return { ok: true, pass: checked.every((x) => x.pass), worst: worstOf(all.filter((i) => i.check !== 'Weld')), byCheck };" }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
