/**
 * Falsifiers for scripts/shoe-standard-check.mjs (SHOE-STD-AC1, SHOE-STD-AC3). Each breaks "From the database" in
 * memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const STD = 'src/app/shoe/shoe-standard.js';
const CASE = 'src/app/shoe/shoe-case.js';
const LOOKUP = 'src/app/shoe/shoe-lookup.js';

export const CHECK = 'scripts/shoe-standard-check.mjs';
export const FALSIFIERS = [
  { name: "the workbook's rules without Kellogg's limit (K2)", covers: ['SHOE-STD-AC1'],
    mutations: [{ file: LOOKUP, find: '  cap: KELLOGG_TOTAL_LIMIT_MPA,\n', replace: "  cap: '',\n" }] },
  { name: 'the fill loses the title, supports and sizes', covers: ['SHOE-STD-AC1'],
    mutations: [{ file: STD, find: '  const next = clone(state);\n  Object.assign(next,', replace: '  const next = clone({});\n  Object.assign(next,' }] },
  { name: 'the weld table keeps an arrangement', covers: ['SHOE-STD-AC1'],
    mutations: [{ file: STD, find: 'plates: std.weldSection ? weldTablePlates(std.weldSection) : null', replace: 'plates: null' }] },
  { name: 'a lone web on one line', covers: ['SHOE-STD-AC1'],
    mutations: [{ file: STD, find: "faces: type === 'A' ? 'both' : 'line'", replace: "faces: 'line'" }] },
  { name: 'Blast dropped as a kind', covers: ['SHOE-STD-AC1'],
    mutations: [{ file: CASE, find: "  BLAST: 'Blast',\n", replace: '' }] },
  { name: 'the source not remembered', covers: ['SHOE-STD-AC3'],
    mutations: [{ file: CASE, find: '    source: normalizeSource(r.source),\n', replace: '    source: null,\n' }] },
  { name: 'a change not shown', covers: ['SHOE-STD-AC3'],
    mutations: [{ file: CASE, find: '    .filter(([path, was]) => !sameValue(was,', replace: '    .filter(([path, was]) => false && !sameValue(was,' }] },
  { name: 'numbers compared as text', covers: ['SHOE-STD-AC3'],
    mutations: [{ file: CASE, find: 'const sameValue = (a, b) => (a === b ||', replace: 'const sameValue = (a, b) => (String(a) === String(b) || false &&' }] },
  { name: 'the case count not watched', covers: ['SHOE-STD-AC3'],
    mutations: [{ file: CASE, find: '  out.cases = (c.cases ?? []).length;\n', replace: '' }] },
  { name: 'allowables only ignore the shoe temperature', covers: ['SHOE-STD-AC1'],
    mutations: [{ file: STD, find: 'const s = allowableAt(shoeGrade, ownShoe ? Number(shoeTempC) : T, stainless);', replace: 'const s = allowableAt(shoeGrade, T, stainless);' }] },
  { name: 'allowables only ignore the stainless choice for Sc', covers: ['SHOE-STD-AC1'],
    mutations: [{ file: STD, find: 'const sc = coldAllowable(grade, stainless);', replace: 'const sc = coldAllowable(grade);' }] },
  { name: 'the stainless choice not in the source line', covers: ['SHOE-STD-AC1'],
    mutations: [{ file: STD, find: "${choice.stainless ? `, ${choice.stainless} values` : ''}", replace: '' }] },
  { name: 'the plate not in the source line', covers: ['SHOE-STD-AC1'],
    mutations: [{ file: STD, find: "${choice.plate === 'CARBON' ? 'carbon steel' : 'stainless'} plate", replace: '' }] },
  { name: 'an old stainless note left behind', covers: ['SHOE-STD-AC1'],
    mutations: [{ file: STD, find: '|^Stainless: /u', replace: '/u' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
