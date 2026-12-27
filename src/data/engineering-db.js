/**
 * The engineering database's lookups (docs/ENGINEERING-DATABASE.md). Every answer is { ok: true, value, source } with
 * the source as { standard, edition, table, note }, or { ok: false, problem }. A value that is not in a table is
 * refused with its reason: no nearest size, no nearest grade, nothing past a table's ends. Pure: no DOM.
 */
import { KSI_TO_MPA } from '../app/shoe/shoe-db.js';
import { isBlank } from '../app/ui-kit/fields.js';
import { ALLOWABLE_ROWS, ALLOWABLE_SOURCE } from './allowable-stress.js';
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

/** The STD, XS and XXS names: a wall that has one keeps it from size to size, as line classes are written. */
const WEIGHTS = Object.freeze(['STD', 'XS', 'XXS']);
const WEIGHT_TWIN = Object.freeze({ STD: '40', XS: '80' }); // the schedule number of the same wall in the small sizes

/**
 * The schedule of the same name in another size ('B36.10M:9.53' in NPS 16 is Sch 30 / STD; in NPS 12, STD), or '' when that
 * size has none, or the wall has no name. Where a wall's two names part in the new size, STD, XS or XXS is the one kept.
 */
export function scheduleInSize(id, fromNps, toNps) {
  const standard = scheduleStandard(id);
  const names = (standard && sizeRow(standard, fromNps)?.[3].find(([, w]) => `${standard}:${w}` === id)?.[0])?.split('/') ?? [];
  for (const name of [...names.filter((n) => WEIGHTS.includes(n)), ...names.filter((n) => n && !WEIGHTS.includes(n))]) {
    const wall = sizeRow(standard, toNps)?.[3].find(([all]) => all.split('/').includes(name));
    if (wall) return `${standard}:${wall[1]}`;
  }
  return '';
}

/** For STD or XS in a size where Sch 40 or Sch 80 is another wall: a sentence that says so, or ''. */
export function scheduleTwinNote(nps, id) {
  const walls = sizeRow('B36.10M', nps)?.[3] ?? [];
  const names = walls.find(([, w]) => `B36.10M:${w}` === id)?.[0].split('/') ?? [];
  const twin = names.map((n) => WEIGHT_TWIN[n]).find((n) => n && !names.includes(n));
  const other = twin && walls.find(([all]) => all.split('/').includes(twin));
  return other ? `In this size Sch ${twin} is another wall, ${other[1]} mm.` : '';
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

/** The mixed names hold TP316's row, which certified 316 and 316L may use; 316L has its own row, which is lower. */
const MIXED = /TP316\/316L$/u;
const gradeName = (g) => (MIXED.test(g) ? `${g.replace(/(?:TP)?316\/316L$/u, g.startsWith('A240') ? '316' : 'TP316')}, or certified 316 and 316L` : g);
const num = (v, digits) => String(Number(v.toFixed(digits)));
const gradeOptions = (form) => Object.entries(ALLOWABLE_ROWS).filter(([, r]) => r.form === form).map(([g]) => ({ value: g, label: gradeName(g) }));

/** The pipe grades with a Table A-1 row: [{ value, label }]. */
export const pipeGradeOptions = () => gradeOptions('pipe');

/** Every grade with a Table A-1 row, the plates first: dropdown groups. */
export const materialOptions = () => [{ label: 'Plate', options: gradeOptions('plate') }, { label: 'Pipe', options: pipeGradeOptions() }];

/** A grade's basic allowable stress (`value` in MPa to 0.01; `ksi` as read) at a temperature (°C), linear between the table's columns. */
export function allowableStress(grade, tempC) {
  const r = Object.hasOwn(ALLOWABLE_ROWS, grade ?? '') ? ALLOWABLE_ROWS[grade] : null;
  if (!r) return { ok: false, problem: `No Table A-1 row for ${grade} in the database.` };
  if (isBlank(tempC) || !Number.isFinite(Number(tempC))) return { ok: false, problem: 'Give the design temperature to fill S.' };
  const T = Number(tempC) * 1.8 + 32;
  const at = `${num(Number(tempC), 1)} °C (${num(T, 1)} °F)`;
  if (T < -20 - 1e-9) return { ok: false, problem: `${at} is below −20 °F: Table A-1's first column starts at each material's own minimum temperature.` };
  const last = r.F[r.S.length - 1];
  if (T > last + 1e-9) return { ok: false, problem: `The database has S for ${gradeName(grade)} up to ${num((last - 32) / 1.8, 0)} °C (${last} °F); ${at} was asked for.` };
  const hi = r.F.findIndex((t) => t >= T - 1e-9);
  const onColumn = hi === 0 || Math.abs(r.F[hi] - T) < 1e-9;
  const ksi = onColumn ? r.S[hi] : r.S[hi - 1] + ((T - r.F[hi - 1]) / (r.F[hi] - r.F[hi - 1])) * (r.S[hi] - r.S[hi - 1]);
  const where = hi === 0 ? 'up to 100 °F' : onColumn ? `${r.F[hi]} °F` : `between ${r.F[hi - 1]} and ${r.F[hi]} °F`;
  return { ok: true, value: Number((ksi * KSI_TO_MPA).toFixed(2)), ksi, source: { ...ALLOWABLE_SOURCE, table: `Table A-1, p. ${r.page}, line ${r.line}`, note: `${gradeName(grade)}, ${num(ksi, 2)} ksi, ${where}` } };
}
