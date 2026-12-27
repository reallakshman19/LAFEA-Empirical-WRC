/**
 * Step L1 (decision 24): paste a table of loads for every attachment and load case at once.
 *
 * The owner copies rows from a spreadsheet or a piping program's report, with a header row, and pastes them.
 * Nothing is written until the whole table reads cleanly: parseLoadsTable reads the text, planLoadsPaste
 * matches each row to an attachment and a load case and says what will change, and the panel applies the
 * planned vessel as one step (one undo).
 *
 * The table:
 * - columns are found by their header, in any order, case ignored:
 *   - Attachment (or Nozzle, Node, Tag): matched to an attachment's name;
 *   - Case (or Load case): a case with that name is replaced, a new name adds a case;
 *   - Type (optional): Sustained, Occasional, Operating / expansion (SUS, OCC, OPE, EXP), or blank;
 *   - the loads, in one set of axes:
 *     - global axes: Fx Fy Fz Mx My Mz (cylinders only, converted as typing them in the form does);
 *     - WRC 537 axes on a cylinder: P Vc Vl Mc Ml Mt;
 *     - on a sphere or head: P V2 V1 M1 M2 MT (WRC 537 Table 1; the form's boxes).
 * - a unit in brackets in a header, e.g. "Fx (kN)" or "Mx [ft·lb]", is that column's unit. A column with no
 *   unit takes the force or moment unit chosen with the paste.
 * - an attachment's starting case that nobody has changed (vessel-model.js isUntouchedCase) makes way for the pasted ones;
 *   any case a user has changed is kept, and so is one the table itself names.
 * - cells are split by tabs (a spreadsheet copy), else by semicolons, else commas, else spaces.
 * - with no Type column, a CAESAR II tag in the case name, e.g. "L3 (SUS) W+P1", sets the type (EXP counts as
 *   operating / expansion, as step E4 does); otherwise an updated case keeps its type and a new one has none.
 *
 * Every load is stored in the attachment's own force and moment units, as if typed there.
 * Pure: no DOM.
 */
import { FORCE_UNITS, MOMENT_UNITS, roundSig } from './wrc-units.js';
import { FORCE_KEYS, GLOBAL_KEYS, frameAt, toWrcLoads } from './vessel-axes.js';
import { MAX_CASES, NEW_CASE_NAME, isUntouchedCase } from './vessel-model.js';
import { WRC_LOAD_TYPES } from './wrc-load-types.js';
import { isSphereShell } from './wrc-sphere-calc.js';

export const WRC_KEYS = Object.freeze(['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt']);
const FORCE_LOADS = new Set([...FORCE_KEYS, 'P', 'Vc', 'Vl']);

/** Header words, after lower-casing and dropping a bracketed unit, and the column each one names. */
const HEADERS = Object.freeze({
  attachment: 'attachment', nozzle: 'attachment', node: 'attachment', tag: 'attachment', 'attachment name': 'attachment',
  case: 'case', 'load case': 'case', loadcase: 'case', 'case name': 'case',
  type: 'type', 'load type': 'type',
  fx: 'Fx', fy: 'Fy', fz: 'Fz', mx: 'Mx', my: 'My', mz: 'Mz',
  p: 'P', vc: 'Vc', vl: 'Vl', mc: 'Mc', ml: 'Ml', mt: 'Mt',
  // A sphere or head: the same boxes, with WRC 537 Table 1's names (the form shows these on a sphere).
  v2: 'Vc', v1: 'Vl', m1: 'Mc', m2: 'Ml',
});
const SPHERE_WORDS = new Set(['v1', 'v2', 'm1', 'm2']);
const CYLINDER_WORDS = new Set(['vc', 'vl', 'mc', 'ml']);

/** Unit spellings, with spaces and the joining marks · . - * removed, lower case. */
const FORCE_SPELLINGS = Object.freeze({ n: 'N', kn: 'kN', lb: 'lbf', lbf: 'lbf', lbs: 'lbf', kip: 'kip', kips: 'kip' });
const MOMENT_SPELLINGS = Object.freeze({
  nm: 'N·m', knm: 'kN·m', nmm: 'N·mm',
  inlb: 'in·lbf', inlbf: 'in·lbf', lbin: 'in·lbf', lbfin: 'in·lbf',
  ftlb: 'ft·lbf', ftlbf: 'ft·lbf', lbft: 'ft·lbf', lbfft: 'ft·lbf',
  inkip: 'in·kip', kipin: 'in·kip', ftkip: 'ft·kip', kipft: 'ft·kip',
});
const unitWord = (text) => text.toLowerCase().replace(/[\s·.\-*]/gu, '');

/** Type spellings (lower case) and the load type each one means. */
const TYPE_SPELLINGS = Object.freeze({
  '': '', '-': '', none: '', 'not set': '',
  sus: 'SUSTAINED', sust: 'SUSTAINED', sustained: 'SUSTAINED',
  occ: 'OCCASIONAL', occasional: 'OCCASIONAL',
  ope: 'OPERATING', oper: 'OPERATING', operating: 'OPERATING', exp: 'OPERATING', expansion: 'OPERATING',
  'operating / expansion': 'OPERATING', 'operating/expansion': 'OPERATING',
});
/** A CAESAR II load case tag in a case name: "(SUS)", "(OCC)", "(OPE)", "(EXP)". */
const CAESAR_TAG = /\((SUS|OCC|OPE|EXP)\)/iu;

const splitter = (header) => {
  if (header.includes('\t')) return (line) => line.split('\t');
  if (header.includes(';')) return (line) => line.split(';');
  if (header.includes(',')) return (line) => line.split(',');
  return (line) => line.trim().split(/\s+/u);
};
const cleanCell = (cell) => String(cell ?? '').trim().replace(/^"(.*)"$/su, '$1').trim();
const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/**
 * Reads the pasted text. Returns { columns, rows, problems }:
 * - columns: [{ key, word, unit }] in table order (`unit` only when the header names one);
 * - rows: [{ line, attachment, caseName, type?, values: { key: number } }], `line` counted from 1 with the header;
 * - problems: sentences; the table is not used while there is any.
 */
export function parseLoadsTable(text) {
  const lines = String(text ?? '').replace(/\r\n?/gu, '\n').split('\n');
  const first = lines.findIndex((l) => l.trim() !== '');
  if (first < 0) return { columns: [], rows: [], problems: [] };
  const split = splitter(lines[first]);
  const problems = [];
  const columns = split(lines[first]).map((raw) => {
    const cell = cleanCell(raw);
    const unitText = /[([]([^)\]]*)[)\]]\s*$/u.exec(cell)?.[1]?.trim() ?? '';
    const word = cell.replace(/[([][^)\]]*[)\]]\s*$/u, '').trim().toLowerCase().replace(/\s+/gu, ' ').replace(/\.$/u, '');
    const key = HEADERS[word] ?? null;
    const column = { key, word, header: cell };
    if (key && unitText && !['attachment', 'case', 'type'].includes(key)) {
      const unit = (FORCE_LOADS.has(key) ? FORCE_SPELLINGS : MOMENT_SPELLINGS)[unitWord(unitText)];
      if (unit) column.unit = unit;
      else problems.push(`Line ${first + 1}: "${cell}": the unit "${unitText}" is not one this app knows for a ${FORCE_LOADS.has(key) ? 'force' : 'moment'}.`);
    }
    return column;
  });
  const keys = columns.map((c) => c.key).filter(Boolean);
  for (const key of new Set(keys)) {
    if (keys.filter((k) => k === key).length > 1) problems.push(`Line ${first + 1}: two columns are read as ${key}. Keep one.`);
  }
  const unknown = columns.filter((c) => !c.key && c.word !== '');
  if (unknown.length) {
    problems.push(`Line ${first + 1}: ${unknown.map((c) => `"${c.header}"`).join(', ')} ${unknown.length > 1 ? 'are not columns' : 'is not a column'} this app reads. The header row names Attachment, Case, Type (optional) and the loads: Fx Fy Fz Mx My Mz, or P Vc Vl Mc Ml Mt.`);
  }
  for (const need of ['attachment', 'case']) {
    if (!keys.includes(need)) problems.push(`Line ${first + 1}: the header row has no ${need === 'attachment' ? 'Attachment' : 'Case'} column.`);
  }
  const global = GLOBAL_KEYS.filter((k) => keys.includes(k));
  const wrc = WRC_KEYS.filter((k) => keys.includes(k));
  if (global.length && wrc.length) {
    problems.push(`Line ${first + 1}: the table mixes global loads (${global.join(', ')}) and WRC 537 loads (${wrc.join(', ')}). Use one set of axes.`);
  } else if (!global.length && !wrc.length) {
    problems.push(`Line ${first + 1}: the header row has no load columns: Fx Fy Fz Mx My Mz (global axes), or P Vc Vl Mc Ml Mt (WRC 537 axes).`);
  } else {
    const set = global.length ? GLOBAL_KEYS : WRC_KEYS;
    const missing = set.filter((k) => !keys.includes(k));
    if (missing.length) problems.push(`Line ${first + 1}: the header row has no ${missing.join(', ')} column${missing.length > 1 ? 's' : ''}. Add ${missing.length > 1 ? 'them' : 'it'}, with 0 for a load you don't have.`);
  }
  const words = new Set(columns.map((c) => c.word));
  const naming = [...words].some((w) => SPHERE_WORDS.has(w)) ? 'SPHERE' : [...words].some((w) => CYLINDER_WORDS.has(w)) ? 'CYLINDER' : null;

  const rows = [];
  lines.forEach((raw, index) => {
    if (index <= first || raw.trim() === '') return;
    const line = index + 1;
    const cells = split(raw).map(cleanCell);
    while (cells.length > columns.length && cells[cells.length - 1] === '') cells.pop();
    if (cells.length > columns.length) { problems.push(`Line ${line}: ${cells.length} cells, but the header row has ${columns.length}.`); return; }
    const row = { line, attachment: '', caseName: '', values: {} };
    columns.forEach((column, i) => {
      const cell = cells[i] ?? '';
      if (column.key === 'attachment') row.attachment = cell;
      else if (column.key === 'case') row.caseName = cell;
      else if (column.key === 'type') row.type = cell;
      else if (column.key) {
        const value = Number(cell.replace(/[−–]/gu, '-'));
        if (cell === '' || !Number.isFinite(value)) problems.push(`Line ${line}: ${column.header} is ${cell === '' ? 'blank' : `"${cell}"`}; enter a number (0 for none).`);
        else row.values[column.key] = value;
      }
    });
    if (!row.attachment) problems.push(`Line ${line}: no attachment name.`);
    if (!row.caseName) problems.push(`Line ${line}: no load case name.`);
    rows.push(row);
  });
  return { columns, rows, problems, axes: global.length ? 'GLOBAL' : 'WRC', naming };
}

/** The load type a row asks for, and where it came from: 'column', 'name' (a CAESAR II tag) or null. */
function typeOf(row, hasTypeColumn) {
  if (hasTypeColumn) {
    const word = String(row.type ?? '').trim().toLowerCase();
    if (Object.hasOwn(TYPE_SPELLINGS, word)) return { type: TYPE_SPELLINGS[word], from: 'column' };
    const label = Object.entries(WRC_LOAD_TYPES).find(([, v]) => v.toLowerCase() === word);
    if (label) return { type: label[0], from: 'column' };
    return { problem: `"${row.type}" is not a load type: use Sustained, Occasional, Operating / expansion (or SUS, OCC, OPE, EXP), or leave it blank.` };
  }
  const tag = CAESAR_TAG.exec(row.caseName)?.[1]?.toLowerCase();
  return tag ? { type: TYPE_SPELLINGS[tag], from: 'name' } : { type: null, from: null };
}

/**
 * What the paste will do to `vessel` (the panel's vessel, with the form's edits in it). `units` is the force and
 * moment unit for columns whose header names none. Returns:
 * - problems: sentences; nothing may be applied while there is any;
 * - changes: one per row, [{ line, attachment, caseName, action: 'update' | 'add', axes, type, typeFrom, stored, forceUnit, momentUnit }],
 *   `stored` being the loads as the attachment will hold them (its own units);
 * - dropped: the attachments whose untouched starting case the pasted cases replace;
 * - vessel: the vessel after the paste (only when there is no problem and at least one row).
 * The input vessel is never changed.
 */
export function planLoadsPaste(vessel, parsed, { forceUnit = 'N', momentUnit = 'N·m' } = {}) {
  const problems = [...(parsed?.problems ?? [])];
  const rows = parsed?.rows ?? [];
  const changes = [];
  if (!FORCE_UNITS[forceUnit]) problems.push(`Choose a force unit (not "${forceUnit}").`);
  if (!MOMENT_UNITS[momentUnit]) problems.push(`Choose a moment unit (not "${momentUnit}").`);
  const next = JSON.parse(JSON.stringify(vessel));
  const sphere = isSphereShell(next.shell);
  if (rows.length && parsed.axes === 'GLOBAL' && sphere) {
    problems.push('Loads in global axes are for a cylinder. For a sphere or head, paste the WRC 537 loads: P V2 V1 M1 M2 MT.');
  }
  if (rows.length && parsed.axes === 'WRC' && sphere && parsed.naming === 'CYLINDER') {
    problems.push('This shell is a sphere or head: name the load columns P V2 V1 M1 M2 MT, as the form does, so no load lands in the wrong box.');
  }
  if (rows.length && parsed.axes === 'WRC' && !sphere && parsed.naming === 'SPHERE') {
    problems.push('V1, V2, M1 and M2 are the names for a sphere or head. For a cylinder, name the load columns P Vc Vl Mc Ml Mt.');
  }
  const hasTypeColumn = (parsed?.columns ?? []).some((c) => c.key === 'type');
  const unitOf = new Map((parsed?.columns ?? []).filter((c) => c.unit).map((c) => [c.key, c.unit]));
  const seen = new Map();
  // An attachment's untouched starting case makes way when the table brings it cases of its own and does not name that one.
  const dropped = [];
  for (const attachment of next.attachments) {
    const own = rows.filter((row) => sameName(row.attachment, attachment.attachmentName));
    const [first, ...others] = attachment.loadCases;
    if (!own.length || others.length || !isUntouchedCase(first, attachment) || own.some((row) => sameName(row.caseName, first.name))) continue;
    attachment.loadCases = [];
    attachment.activeCase = 0;
    dropped.push(attachment.attachmentName);
  }
  for (const row of rows) {
    const index = next.attachments.findIndex((a) => sameName(a.attachmentName, row.attachment));
    if (index < 0) {
      problems.push(`Line ${row.line}: there is no attachment named "${row.attachment}". The attachments are ${next.attachments.map((a) => a.attachmentName).join(', ')}.`);
      continue;
    }
    const attachment = next.attachments[index];
    const key = `${index} ${row.caseName.trim().toLowerCase()}`;
    if (seen.has(key)) { problems.push(`Line ${row.line}: ${attachment.attachmentName} "${row.caseName}" is also on line ${seen.get(key)}. Keep one.`); continue; }
    seen.set(key, row.line);
    const t = typeOf(row, hasTypeColumn);
    if (t.problem) { problems.push(`Line ${row.line}: ${t.problem}`); continue; }
    // Into the attachment's own units, as if typed in its boxes.
    const stored = {};
    for (const [k, value] of Object.entries(row.values)) {
      const force = FORCE_LOADS.has(k);
      const from = (force ? FORCE_UNITS : MOMENT_UNITS)[unitOf.get(k) ?? (force ? forceUnit : momentUnit)];
      const to = (force ? FORCE_UNITS : MOMENT_UNITS)[force ? attachment.forceUnit : attachment.momentUnit];
      stored[k] = from === to ? value : roundSig(value * from / to, 12);
    }
    const at = attachment.loadCases.findIndex((lc) => sameName(lc.name, row.caseName));
    const action = at >= 0 ? 'update' : 'add';
    if (action === 'add' && attachment.loadCases.length >= MAX_CASES) {
      problems.push(`Line ${row.line}: ${attachment.attachmentName} has ${MAX_CASES} load cases already, the most one attachment takes; "${row.caseName}" would be one more.`);
      continue;
    }
    const lc = action === 'update' ? attachment.loadCases[at] : { name: row.caseName.trim().slice(0, 60), loads: Object.fromEntries(WRC_KEYS.map((k) => [k, 0])) };
    if (parsed.axes === 'GLOBAL') {
      lc.global = Object.fromEntries(GLOBAL_KEYS.map((k) => [k, stored[k]]));
      lc.loads = toWrcLoads(lc.global, frameAt(next.shell.axes, attachment.attachmentAngle));
    } else {
      delete lc.global;
      lc.loads = Object.fromEntries(WRC_KEYS.map((k) => [k, stored[k]]));
    }
    if (t.type) lc.loadType = t.type;
    else if (t.from === 'column') delete lc.loadType;
    if (action === 'add') attachment.loadCases.push(lc);
    changes.push({
      line: row.line, attachment: attachment.attachmentName, caseName: lc.name, action, axes: parsed.axes,
      type: lc.loadType ?? '', typeFrom: t.from ?? (action === 'update' && lc.loadType ? 'kept' : null),
      stored, forceUnit: attachment.forceUnit, momentUnit: attachment.momentUnit,
    });
  }
  return { problems, changes, dropped, ...(problems.length || !changes.length ? {} : { vessel: next }) };
}

/** One sentence for the preview: how many cases are updated and added, on which attachments. */
export function pasteSummary(changes, dropped = []) {
  if (!changes.length) return '';
  const updated = changes.filter((c) => c.action === 'update').length;
  const added = changes.length - updated;
  const names = [...new Set(changes.map((c) => c.attachment))];
  const parts = [updated ? `${updated} updated` : '', added ? `${added} added` : ''].filter(Boolean).join(', ');
  return `${changes.length} load case${changes.length > 1 ? 's' : ''} (${parts}) on ${names.join(', ')}.${dropped.length ? ` The starting ${NEW_CASE_NAME} of ${dropped.join(', ')}, never changed, is replaced.` : ''}`;
}
