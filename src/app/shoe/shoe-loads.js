/**
 * Decision 25, batch 3c: paste a table of loads into a shoe's load cases.
 *
 * The table, with a header row (columns in any order, case ignored):
 *  - Case (or Load case, Name): the load case's name;
 *  - Type (or Kind, optional): Sustained, Thermal / expansion / operating, Occasional, Hydrotest, Other, or the short
 *    forms SUS, EXP, OPE, OCC, HYD; with no Type column a CAESAR II tag in the name, e.g. "L3 (SUS)", sets it;
 *  - the loads, in one set of axes:
 *    - the shoe's own: W (vertical), WL (along the pipe), WC (across it);
 *    - global: Fx Fy Fz, from a piping program's restraint report. Which axis is vertical and which runs along the
 *      pipe is chosen with the paste; W, WL and WC are the sizes of those forces (Kellogg and the weld check use
 *      sizes only, and the shoe's load always bears on the pipe);
 *  - P (or Pressure, optional): the case's own pressure in bar (blank: the design pressure).
 * A unit in brackets in a force header, e.g. "Fy (N)" or "W [kip]", is that column's unit; otherwise the force unit
 * chosen with the paste. Loads are stored in kN. Cells are split by tabs, else semicolons, else commas, else spaces.
 * Nothing is applied while there is a problem. Pure: no DOM.
 *
 * Batch 6a: with { supports: true }, a Support column (or Tag, Node, Restraint) names the support each row belongs to;
 * a blank Support cell is the row above's support, as a restraint report prints a node once over its cases. A case
 * name then repeats across supports but not within one.
 */
import { CASE_KINDS, MAX_CASES, MAX_SUPPORTS } from './shoe-case.js';

export const PASTE_FORCE_UNITS = Object.freeze({ N: 0.001, kN: 1, lbf: 0.00444822161526, kip: 4.44822161526 });
export const AXES = Object.freeze(['X', 'Y', 'Z']);

const HEADERS = Object.freeze({
  case: 'case', 'load case': 'case', loadcase: 'case', name: 'case', 'case name': 'case',
  type: 'kind', kind: 'kind', 'load type': 'kind',
  w: 'W', wl: 'WL', wc: 'WC',
  fx: 'Fx', fy: 'Fy', fz: 'Fz',
  p: 'pressure', pressure: 'pressure',
  support: 'support', tag: 'support', 'support tag': 'support', node: 'support', restraint: 'support', 'support no': 'support',
});
const FORCE_SPELLINGS = Object.freeze({ n: 'N', kn: 'kN', lb: 'lbf', lbf: 'lbf', lbs: 'lbf', kip: 'kip', kips: 'kip' });
const KIND_SPELLINGS = Object.freeze({
  sus: 'SUSTAINED', sust: 'SUSTAINED', sustained: 'SUSTAINED',
  exp: 'THERMAL', expansion: 'THERMAL', thermal: 'THERMAL', ope: 'THERMAL', oper: 'THERMAL', operating: 'THERMAL', 'thermal (expansion)': 'THERMAL',
  occ: 'OCCASIONAL', occasional: 'OCCASIONAL',
  hyd: 'HYDROTEST', hydro: 'HYDROTEST', hydrotest: 'HYDROTEST', test: 'HYDROTEST', hyd_test: 'HYDROTEST',
  other: 'OTHER',
});
const CAESAR_TAG = /\((SUS|OCC|OPE|EXP|HYD)\)/iu;
const SHOE_KEYS = ['W', 'WL', 'WC'];
const GLOBAL_KEYS = ['Fx', 'Fy', 'Fz'];

const splitter = (header) => {
  if (header.includes('\t')) return (line) => line.split('\t');
  if (header.includes(';')) return (line) => line.split(';');
  if (header.includes(',')) return (line) => line.split(',');
  return (line) => line.trim().split(/\s+/u);
};
const cleanCell = (cell) => String(cell ?? '').trim().replace(/^"(.*)"$/su, '$1').trim();

/** The kind a word names, or undefined. */
export function kindOf(word) {
  const w = String(word ?? '').trim().toLowerCase();
  if (Object.hasOwn(KIND_SPELLINGS, w)) return KIND_SPELLINGS[w];
  return Object.entries(CASE_KINDS).find(([, label]) => label.toLowerCase() === w)?.[0];
}

/**
 * Reads the pasted text. Options: forceUnit for headers with no unit; vertical and pipeAxis (X, Y or Z) for global
 * loads. Returns { rows: [{ line, name, kind?, W, WL, WC, pressure? }] in kN and bar, axes: 'SHOE' | 'GLOBAL', problems }.
 */
export function parseShoeLoads(text, { forceUnit = 'kN', vertical = 'Y', pipeAxis = 'X', supports = false } = {}) {
  const lines = String(text ?? '').replace(/\r\n?/gu, '\n').split('\n');
  const first = lines.findIndex((l) => l.trim() !== '');
  if (first < 0) return { rows: [], problems: [], axes: null };
  const split = splitter(lines[first]);
  const problems = [];
  if (!PASTE_FORCE_UNITS[forceUnit]) problems.push(`"${forceUnit}" is not a force unit this app knows: use N, kN, lbf or kip.`);
  const columns = split(lines[first]).map((raw) => {
    const cell = cleanCell(raw);
    const unitText = /[([]([^)\]]*)[)\]]\s*$/u.exec(cell)?.[1]?.trim() ?? '';
    const word = cell.replace(/[([][^)\]]*[)\]]\s*$/u, '').trim().toLowerCase().replace(/\s+/gu, ' ').replace(/\.$/u, '');
    const key = HEADERS[word] ?? null;
    const column = { key, word, header: cell, factor: PASTE_FORCE_UNITS[forceUnit] ?? 1 };
    if (key && unitText && [...SHOE_KEYS, ...GLOBAL_KEYS].includes(key)) {
      const unit = FORCE_SPELLINGS[unitText.toLowerCase().replace(/[\s.]/gu, '')];
      if (unit) column.factor = PASTE_FORCE_UNITS[unit];
      else problems.push(`Line ${first + 1}: "${cell}": the unit "${unitText}" is not a force unit this app knows (N, kN, lbf, kip).`);
    }
    if (key === 'pressure' && unitText && !/^bar\s*g?$/iu.test(unitText)) problems.push(`Line ${first + 1}: "${cell}": give the pressure in bar.`);
    return column;
  });
  const keys = columns.map((c) => c.key).filter(Boolean);
  for (const key of new Set(keys)) if (keys.filter((k) => k === key).length > 1) problems.push(`Line ${first + 1}: two columns are read as ${key}. Keep one.`);
  const unknown = columns.filter((c) => !c.key && c.word !== '');
  if (unknown.length) problems.push(`Line ${first + 1}: ${unknown.map((c) => `"${c.header}"`).join(', ')} ${unknown.length > 1 ? 'are not columns' : 'is not a column'} this app reads. The header row names Case, Type (optional), the loads W WL WC (or Fx Fy Fz) and P (optional).`);
  if (!keys.includes('case')) problems.push(`Line ${first + 1}: the header row has no Case column.`);
  if (supports && !keys.includes('support')) problems.push(`Line ${first + 1}: the header row has no Support column: name the support (tag or node) each row belongs to.`);
  if (!supports && keys.includes('support')) problems.push(`Line ${first + 1}: this table names supports. Paste it under "Many supports" to check each support; here it fills one shoe's load cases.`);
  const shoe = SHOE_KEYS.filter((k) => keys.includes(k));
  const global = GLOBAL_KEYS.filter((k) => keys.includes(k));
  let axes = null;
  if (shoe.length && global.length) problems.push(`Line ${first + 1}: the table mixes the shoe's loads (${shoe.join(', ')}) and global loads (${global.join(', ')}). Use one set.`);
  else if (!shoe.length && !global.length) problems.push(`Line ${first + 1}: the header row has no load columns: W WL WC (the shoe's own), or Fx Fy Fz (global).`);
  else {
    axes = shoe.length ? 'SHOE' : 'GLOBAL';
    const set = axes === 'SHOE' ? SHOE_KEYS : GLOBAL_KEYS;
    const missing = set.filter((k) => !keys.includes(k));
    if (missing.length) problems.push(`Line ${first + 1}: the header row has no ${missing.join(', ')} column${missing.length > 1 ? 's' : ''}. Add ${missing.length > 1 ? 'them' : 'it'}, with 0 for a load you don't have.`);
  }
  if (axes === 'GLOBAL' && (!AXES.includes(vertical) || !AXES.includes(pipeAxis) || vertical === pipeAxis)) {
    problems.push('Choose which global axis is vertical and which runs along the pipe: two different axes.');
  }
  const hasKind = keys.includes('kind');
  const rows = [];
  const names = new Map();
  lines.forEach((raw, index) => {
    if (index <= first || raw.trim() === '') return;
    const line = index + 1;
    const cells = split(raw).map(cleanCell);
    while (cells.length > columns.length && cells[cells.length - 1] === '') cells.pop();
    if (cells.length > columns.length) { problems.push(`Line ${line}: ${cells.length} cells, but the header row has ${columns.length}.`); return; }
    const row = { line, name: '' };
    const values = {};
    columns.forEach((column, i) => {
      const cell = cells[i] ?? '';
      if (column.key === 'support') row.support = cell || (rows.at(-1)?.support ?? '');
      else if (column.key === 'case') row.name = cell;
      else if (column.key === 'kind') {
        if (cell !== '') {
          const kind = kindOf(cell);
          if (kind) row.kind = kind;
          else problems.push(`Line ${line}: "${cell}" is not a kind of load case: use Sustained, Thermal, Occasional, Hydrotest or Other (or SUS, EXP, OPE, OCC, HYD).`);
        }
      } else if (column.key === 'pressure') {
        if (cell !== '') {
          const v = Number(cell.replace(/[−–]/gu, '-'));
          if (Number.isFinite(v) && v >= 0) row.pressure = v;
          else problems.push(`Line ${line}: ${column.header} is "${cell}"; enter a pressure in bar, 0 or more, or leave it blank.`);
        }
      } else if (column.key) {
        const v = Number(cell.replace(/[−–]/gu, '-'));
        if (cell === '' || !Number.isFinite(v)) problems.push(`Line ${line}: ${column.header} is ${cell === '' ? 'blank' : `"${cell}"`}; enter a number (0 for none).`);
        else values[column.key] = v * column.factor;
      }
    });
    const id = `${supports ? `${String(row.support).toLowerCase()}\u0000` : ''}${row.name.toLowerCase()}`;
    if (supports && !row.support) problems.push(`Line ${line}: no support tag (a blank takes the row above's, so the first row needs one).`);
    if (!row.name) problems.push(`Line ${line}: no load case name.`);
    else if (names.has(id)) problems.push(`Line ${line}: the case "${row.name}"${supports ? ` of support "${row.support}"` : ''} is also on line ${names.get(id)}.`);
    else names.set(id, line);
    if (!hasKind && row.name) {
      const tag = CAESAR_TAG.exec(row.name)?.[1];
      if (tag) row.kind = kindOf(tag);
    }
    if (axes === 'SHOE') {
      row.W = values.W; row.WL = values.WL; row.WC = values.WC;
    } else if (axes === 'GLOBAL') {
      const lateral = AXES.find((a) => a !== vertical && a !== pipeAxis);
      const f = (axis) => Math.abs(values[`F${axis.toLowerCase()}`] ?? NaN);
      row.W = f(vertical); row.WL = f(pipeAxis); row.WC = f(lateral);
    }
    rows.push(row);
  });
  if (!supports && rows.length > MAX_CASES) problems.push(`The table has ${rows.length} load cases; a shoe takes at most ${MAX_CASES}.`);
  if (supports) {
    const count = new Map();
    for (const r of rows) count.set(r.support, (count.get(r.support) ?? 0) + 1);
    if (count.size > MAX_SUPPORTS) problems.push(`The table has ${count.size} supports; one paste takes at most ${MAX_SUPPORTS}.`);
    for (const [tag, n] of count) if (n > MAX_CASES) problems.push(`Support "${tag}" has ${n} load cases; a shoe takes at most ${MAX_CASES}.`);
  }
  return { rows, problems, axes };
}

/**
 * The shoe's load cases after the paste. mode 'REPLACE': the table becomes the list; 'MERGE': a case with the same
 * name (case ignored) is updated, a new name is added. A kind or pressure the table leaves out keeps the case's own
 * (a new case: Sustained, the design pressure). Returns { cases, changes: [{ line, name, action: 'update' | 'add' }],
 * problems }. The input is never changed.
 */
export function planShoePaste(cases, parsed, { mode = 'MERGE' } = {}) {
  const problems = [...(parsed?.problems ?? [])];
  if (!problems.length && !parsed?.rows?.length) problems.push('Paste a table with a header row and at least one load case.');
  if (problems.length) return { cases: null, changes: [], problems };
  const out = mode === 'REPLACE' ? [] : cases.map((c) => ({ ...c }));
  const changes = [];
  for (const row of parsed.rows) {
    const at = out.findIndex((c) => String(c.name).trim().toLowerCase() === row.name.trim().toLowerCase());
    const old = at >= 0 ? out[at] : null;
    const next = {
      name: row.name,
      kind: row.kind ?? old?.kind ?? 'SUSTAINED',
      W: round(row.W), WL: round(row.WL), WC: round(row.WC),
      pressure: row.pressure ?? old?.pressure ?? '',
    };
    if (old) out[at] = next; else out.push(next);
    changes.push({ line: row.line, name: row.name, action: old ? 'update' : 'add' });
  }
  if (out.length > MAX_CASES) return { cases: null, changes: [], problems: [`That makes ${out.length} load cases; a shoe takes at most ${MAX_CASES}. Replace the list instead, or paste fewer.`] };
  return { cases: out, changes, problems: [] };
}

/** 6 significant figures, so a converted unit does not show a long tail. */
const round = (v) => (v === 0 ? 0 : Number(v.toPrecision(6)));

/** One line saying what a paste will do or did. */
export function shoePasteSummary(changes, mode) {
  const added = changes.filter((c) => c.action === 'add').length;
  const updated = changes.length - added;
  if (mode === 'REPLACE') return `${changes.length} load case${changes.length === 1 ? '' : 's'} from the table, in place of the list.`;
  return [updated && `${updated} load case${updated === 1 ? '' : 's'} updated`, added && `${added} added`].filter(Boolean).join(', ') + '.';
}
