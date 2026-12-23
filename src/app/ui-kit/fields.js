/**
 * Shared page kit, the inputs (docs/UI-KIT.md): what each input is, where its value came from, and which required ones
 * are blank. Pure: no DOM.
 *
 * A field is { path, label, unit, help, group, required, kind, options }, or the tuple the tabs already use,
 * [path, label, unit, help, { group, required, kind, options }]. An input is required unless it says it is not, so a
 * forgotten flag asks for the value instead of running without it.
 *
 * A database value is { value, source: { standard, edition, table, note } }. One without a standard, an edition and a
 * table is refused: no value reaches a tab without its source.
 */
export const INPUT_REQUIRED = 'INPUT_REQUIRED';
export const FIELD_STATES = Object.freeze({
  DATABASE: 'database', OVERRIDE: 'override', EXAMPLE: 'example', TYPED: 'typed', REQUIRED: 'required', EMPTY: 'empty', CHOICE: 'choice',
});

export const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const fixed = (v, digits = 2) => (Number.isFinite(v) ? v.toFixed(digits) : '—');
export const isBlank = (v) => v === '' || v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || Number.isNaN(v);
export const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
export function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys.at(-1)] = value;
}

/** A field from an object or from a tab's tuple, with its defaults. */
export function asField(raw) {
  const f = Array.isArray(raw) ? { path: raw[0], label: raw[1], unit: raw[2], help: raw[3], ...(raw[4] ?? {}) } : raw;
  return { unit: '', help: '', group: '', required: true, kind: 'number', options: [], ...f };
}

/** 'ASME B36.10M, 2004, Table 1': throws when the standard, the edition or the table is missing. */
export function citation(source) {
  for (const key of ['standard', 'edition', 'table']) {
    if (isBlank(source?.[key])) throw new TypeError(`A database value needs its source's ${key}.`);
  }
  return `${source.standard}, ${source.edition}, ${source.table}${isBlank(source.note) ? '' : ` (${source.note})`}`;
}

const same = (a, b) => (isBlank(a) || isBlank(b) ? false : typeof a === 'number' || typeof b === 'number' ? Number(a) === Number(b) : a === b);

/**
 * Where a field's value came from: { state, text }. `database` as above; `example` the starting case's value; `note`
 * replaces the words of a field that holds a choice, not a value (a size, a grade).
 */
export function fieldState(raw, { value, database = null, example, exampleName = '', note = '' } = {}) {
  const f = asField(raw);
  const cited = database ? citation(database.source) : '';
  if (isBlank(value)) return f.required ? { state: FIELD_STATES.REQUIRED, text: INPUT_REQUIRED } : { state: FIELD_STATES.EMPTY, text: note || 'Blank (optional)' };
  if (note) return { state: FIELD_STATES.CHOICE, text: note };
  if (database && same(value, database.value)) return { state: FIELD_STATES.DATABASE, text: `Source: ${cited}` };
  if (database) return { state: FIELD_STATES.OVERRIDE, text: `Override: ${cited} gives ${database.value}${f.unit ? ` ${f.unit}` : ''}` };
  if (same(value, example)) return { state: FIELD_STATES.EXAMPLE, text: `Source: Example${exampleName ? ` (${exampleName})` : ''}` };
  return { state: FIELD_STATES.TYPED, text: 'Source: Typed' };
}

/** Every field's state, by path. `database`, `example` and `note` are functions of the path (or left out). */
export function fieldStates(fields, values, { database = () => null, example = () => undefined, exampleName = '', note = () => '' } = {}) {
  return Object.fromEntries(fields.map(asField).map((f) => [f.path, fieldState(f, { value: getPath(values, f.path), database: database(f.path), example: example(f.path), exampleName, note: note(f.path) })]));
}

/** What a field shows for a value: a dropdown's words for it, otherwise the value itself. */
export function shownValue(raw, value) {
  const all = asField(raw).options.flatMap((o) => o.options ?? [o]);
  const option = all.find((o) => String(o.value) === String(value));
  return option ? option.label ?? option.value : value;
}

/** The names of the required fields left blank, with the group in front ('Run pipe: mill tolerance'). */
export function missingInputs(fields, values) {
  return fields.map(asField).filter((f) => f.required && isBlank(getPath(values, f.path)))
    .map((f) => (f.group ? `${f.group}: ${f.label.charAt(0).toLowerCase()}${f.label.slice(1)}` : f.label));
}
export const inputRequiredText = (missing) => (missing.length ? `Input required: ${missing.join(', ')}.` : '');
