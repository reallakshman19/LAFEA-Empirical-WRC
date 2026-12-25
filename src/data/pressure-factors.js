/**
 * The factors on the allowable stress in the pressure thickness of a pipe, ASME B31.3-2022 304.1.2: the weld joint
 * quality factor E (Table A-1B), the weld joint strength reduction factor W (Table 302.3.5) and the coefficient Y
 * (Table 304.1.1), for the pipe grades of allowable-stress.js. From the owner's copy, page by page; the pages are not
 * in the repository. docs/ENGINEERING-DATABASE.md says how they are read. Pure: no DOM.
 *
 * A lookup answers { ok: true, value, source } or { ok: false, problem }: never a nearest row, nothing past the table.
 */
import { isBlank } from '../app/ui-kit/fields.js';
import { ALLOWABLE_ROWS, ALLOWABLE_SOURCE } from './allowable-stress.js';

const SEAMLESS = 'SEAMLESS';
/** How a pipe is made: Table A-1B's words, in the source line. */
export const SEAM_NAMES = Object.freeze({
  [SEAMLESS]: 'Seamless',
  ERW: 'Electric resistance welded',
  'EFW-RT': 'Electric fusion welded, 100% radiographed',
  'EFW-DOUBLE': 'Electric fusion welded, double butt seam',
  'EFW-SINGLE': 'Electric fusion welded, single butt seam',
});
/** The dropdown's words, the telling one first: a narrow box cuts the end off. */
const SEAM_LABELS = Object.freeze({
  [SEAMLESS]: 'Seamless',
  ERW: 'Resistance welded (ERW)',
  'EFW-RT': '100% radiographed, fusion welded',
  'EFW-DOUBLE': 'Double butt seam, fusion welded',
  'EFW-SINGLE': 'Single butt seam, fusion welded',
});

/** E by specification: { page, E: { how it is made: E } }. A333 is its carbon steel row (Gr.6). */
export const QUALITY_ROWS = Object.freeze({
  A106: { page: 362, E: { SEAMLESS: 1 } },
  A333: { page: 362, E: { SEAMLESS: 1, ERW: 0.85 } },
  A312: { page: 363, E: { SEAMLESS: 1, 'EFW-RT': 1, 'EFW-DOUBLE': 0.85, 'EFW-SINGLE': 0.8 } },
  A790: { page: 363, E: { SEAMLESS: 1, 'EFW-RT': 1, 'EFW-DOUBLE': 0.85, 'EFW-SINGLE': 0.8 } },
  B466: { page: 364, E: { SEAMLESS: 1 } },
  B444: { page: 364, E: { SEAMLESS: 1 } },
  B622: { page: 364, E: { SEAMLESS: 1 } },
  B861: { page: 365, E: { SEAMLESS: 1 } },
});
/** Specifications Table A-1B leaves out, whose title in the Specification Index for Appendix A says how they are made. */
const NOT_IN_A1B = Object.freeze({ B423: { page: 165, seam: SEAMLESS } });

/** Y by material: the table's columns (°F), the first being "900 and below". A shorter row stops where the app does. */
export const Y_COLUMNS = Object.freeze([900, 950, 1000, 1050, 1100, 1150, 1200, 1250]);
export const Y_ROWS = Object.freeze({
  'ferritic steels': [0.4, 0.5, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7],
  'austenitic steels': [0.4, 0.4, 0.4, 0.4, 0.5, 0.7, 0.7, 0.7],
  'nickel alloy N08825': [0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.5, 0.7],
  'other ductile metals': [0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4],
  // Duplex and S31254 have no row of their own. Up to 900 °F every ductile row is 0.4.
  'every ductile metal': [0.4],
});
const Y_ROW_OF = Object.freeze({
  'A106 Gr.B': 'ferritic steels', 'A333 Gr.6': 'ferritic steels',
  'A312 TP304': 'austenitic steels', 'A312 TP304L': 'austenitic steels', 'A312 TP316/316L': 'austenitic steels', 'A312 TP316L': 'austenitic steels',
  'A312 S31254': 'every ductile metal', 'A790 S31803': 'every ductile metal', 'A790 S32760': 'every ductile metal',
  'B423 N08825': 'nickel alloy N08825',
  'B444 N06625': 'other ductile metals', 'B466 C70600': 'other ductile metals', 'B861 Gr.2': 'other ductile metals', 'B622 N10276': 'other ductile metals',
});

/** The welded grades whose W is 1 up to 900 °F, where their S stops: carbon steel's row, and the 3xx row, which starts above it. */
const W_ONE = Object.freeze({
  'A333 Gr.6': 'carbon steel, 1 up to 1100 °F',
  ...Object.fromEntries(['A312 TP304', 'A312 TP304L', 'A312 TP316/316L', 'A312 TP316L'].map((g) => [g, 'austenitic stainless grade 3xx, 1 below its first column (General Note a)'])),
});
const S_ENDS_F = 900;

/** A grade's specification: A312 for A312 TP316L. */
export const specificationOf = (grade) => String(grade ?? '').split(' ')[0];
const isPipeGrade = (grade) => Object.hasOwn(ALLOWABLE_ROWS, grade ?? '') && ALLOWABLE_ROWS[grade].form === 'pipe';
const refuse = (problem) => ({ ok: false, problem });
const give = (value, table, note) => ({ ok: true, value, source: { ...ALLOWABLE_SOURCE, table, note } });
const fahrenheit = (tempC) => (isBlank(tempC) ? NaN : Number(tempC) * 1.8 + 32);

/** The ways a grade's pipe is made: [{ value, label }], as a dropdown's options. */
export function seamOptions(grade) {
  if (!isPipeGrade(grade)) return [];
  const spec = specificationOf(grade);
  const seams = QUALITY_ROWS[spec] ? Object.keys(QUALITY_ROWS[spec].E) : [NOT_IN_A1B[spec]?.seam].filter(Boolean);
  return seams.map((value) => ({ value, label: SEAM_LABELS[value] }));
}
const made = (grade, seam) => seamOptions(grade).some((o) => o.value === seam);

/** The basic quality factor E of a grade's pipe, by how it is made. */
export function qualityFactor(grade, seam) {
  if (!made(grade, seam)) return refuse(`Choose how the ${grade} pipe is made to fill E.`);
  const spec = specificationOf(grade);
  const row = QUALITY_ROWS[spec];
  if (!row) return refuse(`Table A-1B has no row for ${spec}: type E.`);
  return give(row.E[seam], `Table A-1B, p. ${row.page}`, `${spec}, ${SEAM_NAMES[seam].toLowerCase()}`);
}

/** The weld joint strength reduction factor W of a grade's pipe, by how it is made and the temperature (°C). */
export function weldFactor(grade, seam, tempC) {
  if (!made(grade, seam)) return refuse(`Choose how the ${grade} pipe is made to fill W.`);
  if (seam === SEAMLESS) return give(1, 'para. 302.3.5(e), p. 18', 'seamless: no longitudinal or spiral weld');
  if (!W_ONE[grade]) return refuse(`W of welded ${grade} depends on where its creep range starts (Table 302.3.5, Note 9), from Section II Part D, which is not on file: type W.`);
  const T = fahrenheit(tempC);
  if (!Number.isFinite(T)) return refuse('Give the design temperature to fill W.');
  if (T > S_ENDS_F + 1e-9) return refuse(`The database has W up to 482 °C (${S_ENDS_F} °F), as S: type W.`);
  return give(1, 'Table 302.3.5, p. 20', W_ONE[grade]);
}

/** The coefficient Y of a grade at a temperature (°C), linear between the table's columns; for t < D/6. */
export function coefficientY(grade, tempC) {
  const name = isPipeGrade(grade) ? Y_ROW_OF[grade] : null;
  if (!name) return refuse(`No Table 304.1.1 row for ${grade} in the database.`);
  const T = fahrenheit(tempC);
  if (!Number.isFinite(T)) return refuse('Give the design temperature to fill Y.');
  const Y = Y_ROWS[name];
  const from = (note) => [`Table 304.1.1, p. 23`, `${name}, ${note}`];
  if (T <= Y_COLUMNS[0] + 1e-9) return give(Y[0], ...from('900 °F and below'));
  if (Y.length === 1) return refuse(`Table 304.1.1 has no row for ${grade} above 482 °C (900 °F): type Y.`);
  const hi = Y_COLUMNS.findIndex((t) => t >= T - 1e-9);
  if (hi < 0) return give(Y.at(-1), ...from('1250 °F and above'));
  const [a, b] = [Y_COLUMNS[hi - 1], Y_COLUMNS[hi]];
  const value = Number((Y[hi - 1] + ((T - a) / (b - a)) * (Y[hi] - Y[hi - 1])).toFixed(4));
  return give(value, ...from(Math.abs(T - b) < 1e-9 ? `${b} °F` : `between ${a} and ${b} °F`));
}
