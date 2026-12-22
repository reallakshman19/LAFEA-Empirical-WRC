/**
 * The engineering database's lookups (docs/ENGINEERING-DATABASE.md). Every answer is { ok: true, value, source } with
 * the source as { standard, edition, table, note }, or { ok: false, problem }. A value that is not in a table is
 * refused with its reason: no nearest size, no nearest grade, nothing past a table's ends. Pure: no DOM.
 */
import { KSI_TO_MPA, SHOE_DB } from '../app/shoe/shoe-db.js';
import { isBlank } from '../app/ui-kit/fields.js';
import { PIPE_DIMENSIONS } from './pipe-dimensions.js';

const STANDARDS = Object.keys(PIPE_DIMENSIONS);
const sizeRow = (standard, nps) => PIPE_DIMENSIONS[standard]?.sizes.find((s) => s[0] === nps);
const cite = ({ standard, edition, table }, note) => ({ standard, edition, table, note });
const scheduleName = (name) => name.split('/').map((n) => (/^\d/u.test(n) ? `Sch ${n}` : n)).join(' / ');

/** The size dropdown: [{ value: NPS, label }]. */
export const pipeSizeOptions = () => PIPE_DIMENSIONS['B36.10M'].sizes.map(([nps, dn]) => ({ value: nps, label: `NPS ${nps} (DN ${dn})` }));

/** A size as a number of inches ('1 1/2' is 1.5), and the size of a number; null when the tables have none. */
export const npsNumber = (nps) => (isBlank(nps) ? null : String(nps).split(' ').reduce((sum, x) => sum + (x.includes('/') ? x.split('/')[0] / x.split('/')[1] : Number(x)), 0));
export const npsOfNumber = (inches) => PIPE_DIMENSIONS['B36.10M'].sizes.find(([nps]) => npsNumber(nps) === inches)?.[0] ?? null;

/** The schedule dropdown for a size, by standard; its value is 'B36.10M:7.11' (the standard and the wall). */
export function pipeWallOptions(nps) {
  const group = (label, standard, keep) => ({
    label,
    options: (sizeRow(standard, nps)?.[3] ?? []).filter(([name]) => keep(name)).map(([name, wall]) => ({ value: `${standard}:${wall}`, label: name ? `${scheduleName(name)}, ${wall} mm` : `${wall} mm` })),
  });
  return [
    group('ASME B36.10M schedules', 'B36.10M', (n) => n !== ''),
    group('ASME B36.19M schedules (stainless)', 'B36.19M', () => true),
    group('ASME B36.10M walls without a schedule', 'B36.10M', (n) => n === ''),
  ].filter((g) => g.options.length);
}

/** A size's outside diameter (mm). NPS 10 and 12 differ by 0.1 mm between the two standards, so the standard counts. */
export function pipeOutsideDiameter(nps, standard = 'B36.10M') {
  const row = sizeRow(standard, nps);
  if (!row) return { ok: false, problem: `${PIPE_DIMENSIONS[standard]?.standard ?? standard} has no NPS ${nps}.` };
  return { ok: true, value: row[2], source: cite(PIPE_DIMENSIONS[standard], `NPS ${nps}`) };
}

/** The standard a schedule's value names, or null. */
export const scheduleStandard = (id) => STANDARDS.find((s) => String(id).startsWith(`${s}:`)) ?? null;

/** The nominal wall (mm) of a schedule dropdown's value at a size. */
export function pipeWall(nps, id) {
  const standard = scheduleStandard(id);
  const wall = standard && sizeRow(standard, nps)?.[3].find(([, w]) => `${standard}:${w}` === id);
  if (!wall) return { ok: false, problem: `NPS ${nps} has no such wall in the database.` };
  return { ok: true, value: wall[1], source: cite(PIPE_DIMENSIONS[standard], `NPS ${nps}, ${wall[0] ? scheduleName(wall[0]) : 'no schedule'}`) };
}

/** Table A-1 of ASME B31.3-2014, as the owner's retired shoe workbook states it (docs/PIPE-SHOE-DATABASE.md). */
const A1 = Object.freeze({ standard: 'ASME B31.3', edition: '2014', table: 'Table A-1' });
const PIPE_GRADE = /^(?:A106|A333|A312|A790|B444|B466|B861|B622) /u;
/** The mixed 316/316L row holds 316's values and is not consistent above 800 °F (the owner's ruling D3, 2026-12-19). */
const MIXED = /TP316\/316L$/u;
const MIXED_TO_F = 800;
const gradeName = (g) => (MIXED.test(g) ? `${g.replace('TP316/316L', 'TP316')}, or certified 316 and 316L` : g);
const num = (v, digits) => String(Number(v.toFixed(digits)));

/** The pipe grades with a Table A-1 row: [{ value, label }]. */
export const pipeGradeOptions = () => Object.keys(SHOE_DB.allowables.grades).filter((g) => PIPE_GRADE.test(g)).map((g) => ({ value: g, label: gradeName(g) }));

/** Every grade with a Table A-1 row, the plates first: dropdown groups. */
export const materialOptions = () => [
  { label: 'Plate', options: Object.keys(SHOE_DB.allowables.grades).filter((g) => !PIPE_GRADE.test(g)).map((g) => ({ value: g, label: gradeName(g) })) },
  { label: 'Pipe', options: pipeGradeOptions() },
];

/** A grade's basic allowable stress (MPa, to 0.01) at a temperature (°C), linear between the table's columns. */
export function allowableStress(grade, tempC) {
  const { temperaturesF: T, grades } = SHOE_DB.allowables;
  const row = grades[grade]?.S;
  if (!row) return { ok: false, problem: `No Table A-1 row for ${grade} in the database.` };
  if (isBlank(tempC) || !Number.isFinite(Number(tempC))) return { ok: false, problem: 'Give the design temperature to fill S.' };
  const F = Number(tempC) * 1.8 + 32;
  const at = `${num(Number(tempC), 1)} °C (${num(F, 1)} °F)`;
  if (F < -20 - 1e-9) return { ok: false, problem: `${at} is below the table's first column, −20 to 100 °F.` };
  if (MIXED.test(grade) && F > MIXED_TO_F + 1e-9) return { ok: false, problem: `No 316 value is used above 427 °C: the row on file is not consistent there. ${at} was asked for.` };
  const hi = F <= T[0] ? 0 : T.findIndex((t) => t >= F - 1e-9);
  if (hi < 0) return { ok: false, problem: `${at} is above the table's last column, ${T.at(-1)} °F.` };
  const onColumn = hi === 0 || Math.abs(T[hi] - F) < 1e-9;
  const [a, b] = onColumn ? [row[hi], row[hi]] : [row[hi - 1], row[hi]];
  if (a === null || b === null) return { ok: false, problem: `The table has no allowable for ${grade} at ${at}.` };
  const ksi = onColumn ? b : a + ((F - T[hi - 1]) / (T[hi] - T[hi - 1])) * (b - a);
  const where = hi === 0 ? '−20 to 100 °F' : onColumn ? `${T[hi]} °F` : `between ${T[hi - 1]} and ${T[hi]} °F`;
  // The workbook marks some 50 °F columns as its own interpolation, not the standard's print: say so where one is used.
  const own = (onColumn ? [T[hi]] : [T[hi - 1], T[hi]]).filter((t) => grades[grade].interpolated.includes(t));
  const marked = own.length ? `; ${own.join(' and ')} °F is interpolated in the source workbook` : '';
  return { ok: true, value: Number((ksi * KSI_TO_MPA).toFixed(2)), source: { ...A1, note: `${gradeName(grade)}, ${num(ksi, 2)} ksi, ${where}${marked}` } };
}
