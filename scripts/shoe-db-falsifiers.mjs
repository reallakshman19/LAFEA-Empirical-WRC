/**
 * Falsifiers for scripts/shoe-db-check.mjs (SHOE-DB-AC2, SHOE-DB-AC3). Each breaks the pipe-shoe database or its
 * lookups in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const DB = 'src/app/shoe/shoe-db.js';
const LOOKUP = 'src/app/shoe/shoe-lookup.js';

export const CHECK = 'scripts/shoe-db-check.mjs';
export const FALSIFIERS = [
  { name: 'an OD mistyped', covers: ['SHOE-DB-AC2'],
    mutations: [{ file: DB, find: '[10, 273.05]', replace: '[10, 273]' }] },
  { name: 'the °F conversion off', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'export const cToF = (c) => c * 1.8 + 32;', replace: 'export const cToF = (c) => c * 1.8;' }] },
  { name: 'interpolation from the wrong side', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'else ksi = lo + ((F - temps[i - 1]) / (temps[i] - temps[i - 1])) * (hi - lo);', replace: 'else ksi = hi + ((F - temps[i - 1]) / (temps[i] - temps[i - 1])) * (hi - lo);' }] },
  { name: 'a blank column read as a value', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'if (lo === null || hi === null) ksi = null;', replace: 'if (false) ksi = null;' }] },
  { name: 'CRA gets its row (D3 ignored)', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: '  if (!classAgreesWithRow(cls)) {', replace: '  if (false) {' }] },
  { name: 'the mill tolerance threshold moved', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: DB, find: 'millTolerance: { npsAbove: 24,', replace: 'millTolerance: { npsAbove: 26,' }] },
  { name: 'the hydrotest rule changed', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: DB, find: 'HYDROTEST: { a: 2.4, b: 0 },', replace: 'HYDROTEST: { a: 2, b: 0 },' }] },
  { name: 'the "axial" force read as the longitudinal one', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: "const W = blank(col('axial'),", replace: "const W = blank(col('longitudinal')," }] },
  { name: 'loads left in N', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: "const WC = blank(col('circumferential'), 'circumferential force') / 1000;", replace: "const WC = blank(col('circumferential'), 'circumferential force');" }] },
  { name: 'the weld section rule off by one size', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: DB, find: "weldSection: [{ upTo: 4, type: 'A' }", replace: "weldSection: [{ upTo: 3, type: 'A' }" }] },
  { name: 'small SS shoes not of the material table', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'if (rule.smallUpToNps !== undefined && nps <= rule.smallUpToNps) {', replace: 'if (false) {' }] },
  { name: 'the shoe back at the workbook\'s fixed temperature', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'const support = supportMaterial(cls, n, ownShoeT ? Number(shoeTempC) : T, plate);', replace: 'const support = supportMaterial(cls, n, undefined, plate);' }] },
  { name: 'SS given a corrosion allowance', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: DB, find: 'corrosionAllowance: { CS: 1, other: 0 },', replace: 'corrosionAllowance: { CS: 1, other: 1 },' }] },
  { name: 'the older table is the default again', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'standardShoe({ table = STANDARD_TABLE,', replace: "standardShoe({ table = 'localStress'," }] },
  { name: 'the older table not called older', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: '.label} (older)`', replace: '.label}`' }] },
  { name: 'a shoe from the older table does not say so', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: '  if (older) notes.push(older);\n', replace: '' }] },
  { name: 'a size the standard does not have is called a difference', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'tableClasses(STANDARD_TABLE).includes(cls) && tableSizes(STANDARD_TABLE, cls).includes(Number(nps))', replace: 'true' }] },
  { name: 'a lower shoe not said', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: "if (col('L') !== db.rules.weldLeverArm) notes.push(", replace: "if (false) notes.push(" }] },
  { name: '316 the default', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: "export const DEFAULT_STAINLESS = '316L';", replace: "export const DEFAULT_STAINLESS = '316';" }] },
  { name: '316L read at the colder value, the unsafe side', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'const i = temperaturesC.findIndex((T) => T >= tempC);', replace: 'const i = temperaturesC.findIndex((T, k) => T >= tempC || (temperaturesC[k + 1] ?? Infinity) > tempC);' }] },
  { name: '316L held past its hottest value', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'const i = temperaturesC.findIndex((T) => T >= tempC);', replace: 'const i = temperaturesC.findIndex((T, k) => T >= tempC || k === temperaturesC.length - 1);' }] },
  { name: 'the workbook\'s mixture back: Sc from the 316 row', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'const Sc = coldAllowable(grade, stainless);', replace: 'const Sc = coldAllowable(grade, WORKBOOK_STAINLESS);' }] },
  { name: 'the plate left on the 316 row', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'const shoeS = allowableAt(support.grade, support.temperatureC, stainless);', replace: 'const shoeS = valueAt(support.grade, support.temperatureC);' }] },
  { name: 'the 316 row read past 800 °F', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'const ROW_316_TO_F = 800;', replace: 'const ROW_316_TO_F = 900;' }] },
  { name: 'the stainless values not said', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'if (usesStainless && stainlessNote(stainless))', replace: 'if (false)' }] },
  { name: 'carbon steel plate the default', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: "export const DEFAULT_PLATE = 'STAINLESS';", replace: "export const DEFAULT_PLATE = 'CARBON';" }] },
  { name: 'the plate choice ignored', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: "if (hasPlateChoice(cls) && plate === 'STAINLESS')", replace: 'if (hasPlateChoice(cls))' }] },
  { name: 'every class but CS given the choice', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: "export const hasPlateChoice = (cls) => cls === 'SS';", replace: "export const hasPlateChoice = (cls) => cls === 'SS' || cls === 'DSS';" }, { file: LOOKUP, find: 'SHOE_DB.classes.find((c) => c.code === cls).shoe', replace: "SHOE_DB.classes.find((c) => c.code === 'SS').shoe" }] },
  { name: 'carbon steel on stainless not said', covers: ['SHOE-DB-AC3'],
    mutations: [{ file: LOOKUP, find: 'if (hasPlateChoice(cls) && !isStainless(support.grade)) notes.push(', replace: 'if (false) notes.push(' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
