/**
 * Decision 25, batch 6b: one shoe over a list of pipe sizes, as a size table does. Each size is the shoe on screen
 * with that row's dimensions put in (a blank cell keeps the shoe's own), checked with the shoe's load cases exactly as
 * the calculator checks them (SHOE-B6-AC1: the same as setting each size by hand).
 *
 * The table, with a header row (columns in any order, case ignored; lengths in mm, or "(in)" in the header):
 *  - Size (or NPS, Name, Label): the row's name;
 *  - OD and Wall: the pipe;
 *  - optional: Pad width, Pad length, Pad thickness; L1 (web length), L2 (gusset length), Plate thickness (an
 *    arrangement only; own plates keep their sizes); Height; Weld leg;
 *  - optional: W, WL, WC: the size's own loads (kN, or "(N)" in the header), put into every load case.
 * A size filled from the database (shoe-standard.js) may also set its arrangement or plates, mill tolerance and shoe
 * allowable (shoe-case.js normalizeSize).
 * WRC 537 is left out here, as it is from the verdict. Pure: no DOM.
 */
import { MAX_SIZES, SIZE_KEYS, isCustomShoe, normalizeShoeCase } from './shoe-case.js';
import { shoeVerdict, tally } from './shoe-supports.js';
import { shoeLimits } from './shoe-limits.js';

/** The dimensions a size row can set: key → [where in the case, label]. */
export const SIZE_FIELDS = Object.freeze({
  outsideDiameter: Object.freeze(['pipe.outsideDiameter', 'OD']),
  wall: Object.freeze(['pipe.wall', 'Wall']),
  padWidth: Object.freeze(['pad.width', 'Pad width']),
  padLength: Object.freeze(['pad.length', 'Pad length']),
  padThickness: Object.freeze(['pad.thickness', 'Pad thickness']),
  webLength: Object.freeze(['shoe.webLength', 'L1']),
  gussetLength: Object.freeze(['shoe.gussetLength', 'L2']),
  plateThickness: Object.freeze(['shoe.plateThickness', 'Plate thickness']),
  height: Object.freeze(['shoe.height', 'Height']),
  weldLeg: Object.freeze(['shoe.weldLeg', 'Weld leg']),
});
const ARRANGEMENT_ONLY = ['webLength', 'gussetLength', 'plateThickness'];
/** The size's own loads: key → label (kN). */
export const SIZE_LOADS = Object.freeze({ W: 'W', WL: 'WL', WC: 'WC' });
const HEADERS = Object.freeze({
  size: 'label', nps: 'label', name: 'label', label: 'label', 'pipe size': 'label', dn: 'label',
  od: 'outsideDiameter', 'outside diameter': 'outsideDiameter', 'pipe od': 'outsideDiameter',
  wall: 'wall', 'wall thickness': 'wall', thk: 'wall', 'pipe wall': 'wall',
  'pad width': 'padWidth', 'pad w': 'padWidth',
  'pad length': 'padLength', 'pad l': 'padLength',
  'pad thickness': 'padThickness', 'pad t': 'padThickness', 'pad thk': 'padThickness',
  l1: 'webLength', 'web length': 'webLength',
  l2: 'gussetLength', 'gusset length': 'gussetLength',
  'plate thickness': 'plateThickness', 'plate t': 'plateThickness', 'plate thk': 'plateThickness',
  height: 'height', h: 'height', 'shoe height': 'height',
  'weld leg': 'weldLeg', weld: 'weldLeg', leg: 'weldLeg',
  w: 'W', wl: 'WL', wc: 'WC',
});
const LENGTH_UNITS = Object.freeze({ mm: 1, in: 25.4, inch: 25.4, inches: 25.4, '"': 25.4 });
const FORCE_UNITS = Object.freeze({ kn: 1, n: 0.001 });
const isLoad = (key) => Object.hasOwn(SIZE_LOADS, key);
const columnName = (key) => (key === 'label' ? 'Size' : (SIZE_FIELDS[key]?.[1] ?? SIZE_LOADS[key]));

const splitter = (header) => {
  if (header.includes('\t')) return (line) => line.split('\t');
  if (header.includes(';')) return (line) => line.split(';');
  if (header.includes(',')) return (line) => line.split(',');
  return (line) => line.trim().split(/\s+/u);
};
const cleanCell = (cell) => String(cell ?? '').trim().replace(/^"(.*)"$/su, '$1').trim();

/** An empty size: every dimension blank (the shoe's own). */
export const blankSize = (label) => ({ label, ...Object.fromEntries(SIZE_KEYS.map((k) => [k, ''])) });

/** Reads a pasted size table. Returns { sizes: [{ label, ...dimensions in mm or '' }], problems }. */
export function parseShoeSizes(text) {
  const lines = String(text ?? '').replace(/\r\n?/gu, '\n').split('\n');
  const first = lines.findIndex((l) => l.trim() !== '');
  if (first < 0) return { sizes: [], problems: ['Paste a table with a header row and at least one size.'] };
  const split = splitter(lines[first]);
  const problems = [];
  const columns = split(lines[first]).map((raw) => {
    const cell = cleanCell(raw);
    const unitText = /[([]([^)\]]*)[)\]]\s*$/u.exec(cell)?.[1]?.trim().toLowerCase() ?? '';
    const word = cell.replace(/[([][^)\]]*[)\]]\s*$/u, '').trim().toLowerCase().replace(/\s+/gu, ' ').replace(/\.$/u, '');
    const key = HEADERS[word] ?? null;
    let factor = 1;
    if (key && key !== 'label' && unitText) {
      const units = isLoad(key) ? FORCE_UNITS : LENGTH_UNITS;
      if (units[unitText]) factor = units[unitText];
      else problems.push(`Line ${first + 1}: "${cell}": the unit "${unitText}" is not a ${isLoad(key) ? 'force unit this app knows (kN, N)' : 'length unit this app knows (mm, in)'}.`);
    }
    return { key, header: cell, word, factor };
  });
  const keys = columns.map((c) => c.key).filter(Boolean);
  for (const key of new Set(keys)) if (keys.filter((k) => k === key).length > 1) problems.push(`Line ${first + 1}: two columns are read as ${columnName(key)}. Keep one.`);
  const unknown = columns.filter((c) => !c.key && c.word !== '');
  if (unknown.length) problems.push(`Line ${first + 1}: ${unknown.map((c) => `"${c.header}"`).join(', ')} ${unknown.length > 1 ? 'are not columns' : 'is not a column'} this app reads. The header row names Size, OD, Wall, and optionally Pad width, Pad length, Pad thickness, L1, L2, Plate thickness, Height, Weld leg, W, WL, WC.`);
  if (!keys.includes('label')) problems.push(`Line ${first + 1}: the header row has no Size column.`);
  if (!keys.includes('outsideDiameter')) problems.push(`Line ${first + 1}: the header row has no OD column.`);
  const sizes = [];
  const seen = new Map();
  lines.forEach((raw, index) => {
    if (index <= first || raw.trim() === '') return;
    const line = index + 1;
    const cells = split(raw).map(cleanCell);
    while (cells.length > columns.length && cells[cells.length - 1] === '') cells.pop();
    if (cells.length > columns.length) { problems.push(`Line ${line}: ${cells.length} cells, but the header row has ${columns.length}.`); return; }
    const size = blankSize('');
    columns.forEach((column, i) => {
      const cell = cells[i] ?? '';
      if (column.key === 'label') size.label = cell;
      else if (column.key && cell !== '') {
        const v = Number(cell.replace(/[−–]/gu, '-'));
        if (isLoad(column.key) ? Number.isFinite(v) : Number.isFinite(v) && v > 0) size[column.key] = Number((v * column.factor).toPrecision(10));
        else problems.push(`Line ${line}: ${column.header} is "${cell}"; enter ${isLoad(column.key) ? 'a load in kN' : 'a length more than 0'}, or leave it blank for the shoe's own.`);
      }
    });
    if (!size.label) problems.push(`Line ${line}: no size name.`);
    else if (seen.has(size.label.toLowerCase())) problems.push(`Line ${line}: the size "${size.label}" is also on line ${seen.get(size.label.toLowerCase())}.`);
    else seen.set(size.label.toLowerCase(), line);
    if (keys.includes('outsideDiameter') && size.outsideDiameter === '') problems.push(`Line ${line}: no OD.`);
    sizes.push(size);
  });
  if (!sizes.length && !problems.length) problems.push('Paste a table with a header row and at least one size.');
  if (sizes.length > MAX_SIZES) problems.push(`The table has ${sizes.length} sizes; one paste takes at most ${MAX_SIZES}.`);
  return { sizes, problems };
}

/**
 * The shoe case with a size's dimensions put in (a blank keeps the shoe's own). A size's arrangement replaces the
 * shoe's own plates, and its own plates replace the shoe's; its mill tolerance is the pipe's and the pad's, its
 * shoe allowable the shoe's, and its loads go into every load case. The input is never changed.
 */
export function caseForSize(raw, size) {
  const c = JSON.parse(JSON.stringify(normalizeShoeCase(raw)));
  if (size.type) { c.shoe.type = size.type; c.shoe.plates = null; }
  if (Array.isArray(size.plates)) c.shoe.plates = JSON.parse(JSON.stringify(size.plates));
  if (size.millTolerance) { c.pipe.millTolerance = { ...size.millTolerance }; c.pad.millTolerance = { ...size.millTolerance }; }
  if (size.shoeS !== undefined && size.shoeS !== '') c.materials.shoeS = size.shoeS;
  if (size.shoeS) c.chosen.shoeGrade = ''; // the row's allowable, not the material's chosen
  for (const k of Object.keys(SIZE_LOADS)) if (size[k] !== undefined && size[k] !== '') for (const lc of c.cases) lc[k] = size[k];
  for (const [key, [path]] of Object.entries(SIZE_FIELDS)) {
    if (size[key] === '' || size[key] === undefined) continue;
    if (ARRANGEMENT_ONLY.includes(key) && isCustomShoe(c.shoe)) continue;
    const [group, field] = path.split('.');
    c[group][field] = size[key];
    if (group === 'pipe') Object.assign(c.chosen, { nps: '', schedule: '' }); // the row's pipe, not the size chosen
  }
  return c;
}

/** What a size sets, as [label, value] pairs: its dimensions, then its arrangement or plates, mill tolerance, shoe allowable and loads. */
export function sizeSettings(size) {
  const set = (v) => v !== undefined && v !== '';
  const out = Object.entries(SIZE_FIELDS).filter(([k]) => set(size[k])).map(([k, [, label]]) => [label, String(size[k])]);
  if (size.type) out.push(['Arrangement', size.type]);
  if (Array.isArray(size.plates)) out.push(['Plates', `${size.plates.length} of its own`]);
  if (size.millTolerance) out.push(['Mill tolerance', `${size.millTolerance.value} ${size.millTolerance.unit}`]);
  if (set(size.shoeS)) out.push(['Shoe allowable', String(size.shoeS)]);
  for (const k of Object.keys(SIZE_LOADS)) if (set(size[k])) out.push([k, String(size[k])]);
  return out;
}

/** A size's own loads as "W / WL / WC" in kN ('' when it has none; a blank one is the shoe's own, shown as —). */
export function sizeLoads(size) {
  const keys = Object.keys(SIZE_LOADS);
  if (!keys.some((k) => size[k] !== undefined && size[k] !== '')) return '';
  return keys.map((k) => (size[k] === undefined || size[k] === '' ? '—' : String(Number(Number(size[k]).toFixed(3))))).join(' / ');
}

/** Which of a size's dimensions do nothing because the shoe is its own plates. */
export const ignoredForSize = (shoe, size) => (isCustomShoe(shoe) ? ARRANGEMENT_ONLY.filter((k) => size[k] !== '' && size[k] !== undefined).map((k) => SIZE_FIELDS[k][1]) : []);

/** Every size of a shoe case: { sizes: [{ label, size, ...shoeVerdict }], count, passing, failing, blocked, worst }. */
export function runSizes(raw) {
  const c = normalizeShoeCase(raw);
  const sizes = c.sizes.map((s) => ({ label: s.label, size: s, ...shoeVerdict(caseForSize(c, s)) }));
  return { sizes, ...tally(sizes) };
}

/**
 * How many times the shoe's load cases can be multiplied at this size before one fails: the smallest factor over its
 * load cases (shoe-limits.js; 0 when the pressure alone fails, Infinity when none limits). null when not checked or
 * no case has loads. Returns { factor, caseName }.
 */
export function sizeFactor(raw, size) {
  const limits = shoeLimits(caseForSize(raw, size));
  if (!limits.ok) return { factor: null, caseName: '' };
  const value = (x) => ({ OK: x.factor, NO_LIMIT: Infinity, PRESSURE_FAILS: 0 }[x.status]);
  const counted = limits.cases.filter((x) => value(x) !== undefined);
  if (!counted.length) return { factor: null, caseName: '' };
  const least = counted.reduce((a, b) => (value(b) < value(a) ? b : a));
  return { factor: value(least), caseName: least.name };
}
