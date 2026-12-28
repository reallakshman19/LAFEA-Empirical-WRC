/**
 * Decision 25, batch 3a: one pipe-shoe case, as the calculator edits, saves and checks it.
 *
 * Units are fixed for now: lengths in mm, loads in kN, pressure in bar (gauge), stresses in MPa.
 * The case holds:
 *  - the pipe (outside diameter, wall, corrosion allowance, mill tolerance) and an optional pad;
 *  - what was chosen from the engineering database (`chosen`: size, schedule, materials, temperature), blank if typed;
 *  - the design pressure, and the allowables: Sc and Sh of the pipe (cold and hot) and the shoe material's hot
 *    allowable for its weld and section;
 *  - the shoe: an arrangement A–K built from the web length, gusset length and plate thickness, with its height and
 *    weld leg; or (batch 3b) its own plates as edited on the plan view (`shoe.plates`, null while it is an
 *    arrangement);
 *  - a criteria set: the allowable for each kind of load case, as a·Sc + b·Sh. The example set is labelled "example,
 *    set your own": the owner enters their own once and it is kept with the project and in this browser;
 *  - the load cases: name, kind, W (vertical), WL (axial), WC (lateral), and an optional pressure of its own;
 *  - (batch 6a) the job's supports: a tag and its own load cases each, checked with this shoe (shoe-supports.js);
 *  - (batch 6b) a list of pipe sizes: a name and the dimensions that differ from the shoe's (shoe-sizes.js); a size
 *    filled from the database also brings its arrangement or plates, mill tolerance, shoe allowable and loads;
 *  - the report's title block (`report`): calculation number, revision, date, project and who prepared, checked and
 *    approved it.
 * runShoeCase() checks every load case with the Kellogg, weld and WRC 537 engines. Pure: no DOM.
 */
import { kelloggShoeCheck } from './shoe-kellogg.js';
import { SHOE_TYPES, padProblem, plateProblems, shoeOutline, shoePreset } from './shoe-model.js';
import { shoeWeldCheck } from './shoe-weld.js';
import { shoeWrcCheck } from './shoe-wrc.js';
import { inputRequiredProblems, missingShoeInputs } from './shoe-required.js';
import { wallProblems } from '../ui-kit/possible-size.js';

export const SHOE_CASE_SCHEMA = 'lafea-emp-app/pipe-shoe/v1';

/** The kinds of load case; a thermal case combines the line loads without the 1.5 on fC (Kellogg). */
export const CASE_KINDS = Object.freeze({
  SUSTAINED: 'Sustained',
  THERMAL: 'Thermal (expansion)',
  OCCASIONAL: 'Occasional',
  HYDROTEST: 'Hydrotest',
  BLAST: 'Blast',
  OTHER: 'Other',
});

/**
 * Kellogg Subject 3810, Table B note 1: the total allowable stress shall not exceed 30,000 psi (K2). In MPa, to 0.01.
 * A criteria set may carry it as `cap`; the workbook's rules carry it, the example set does not.
 */
export const KELLOGG_TOTAL_LIMIT_MPA = Math.round(30000 * 0.006894757 * 100) / 100;

/**
 * The example criteria set: an allowable of a·Sc + b·Sh for each kind, at most `cap` MPa when it has one ('' for none).
 * Not anyone's design basis: set your own.
 */
export const EXAMPLE_CRITERIA = Object.freeze({
  label: 'Example, set your own',
  example: true,
  cap: '',
  rules: Object.freeze({
    SUSTAINED: Object.freeze({ a: 0, b: 1 }),
    THERMAL: Object.freeze({ a: 1.25, b: 0.25 }),
    OCCASIONAL: Object.freeze({ a: 0, b: 1.33 }),
    HYDROTEST: Object.freeze({ a: 1, b: 0 }),
    BLAST: Object.freeze({ a: 0, b: 1 }),
    OTHER: Object.freeze({ a: 0, b: 1 }),
  }),
});

/** Generic starting dimensions for each arrangement (not anyone's standard sizes). */
export const SHOE_PRESETS = Object.freeze(Object.fromEntries(Object.entries(SHOE_TYPES).map(([type, label]) => [type, Object.freeze({
  label: `${type}: ${label}`,
  webLength: 300,
  gussetLength: type === 'A' ? 10 : 120,
  plateThickness: 10,
})])));

export const DEFAULT_SHOE_CASE = Object.freeze({
  schema: SHOE_CASE_SCHEMA,
  title: 'Pipe shoe',
  pipe: { outsideDiameter: 273.05, wall: 9.27, corrosionAllowance: 1.5, millTolerance: { value: 12.5, unit: '%' } },
  pad: { on: true, width: 300, length: 400, thickness: 9.27, millTolerance: { value: 12.5, unit: '%' } },
  pressure: 10,
  materials: { Sc: 138, Sh: 120, shoeS: 110 },
  shoe: { type: 'E', webLength: 300, gussetLength: 120, plateThickness: 10, height: 200, weldLeg: 6 },
  criteria: EXAMPLE_CRITERIA,
  cases: [
    { name: 'Sustained', kind: 'SUSTAINED', W: 20, WL: 0, WC: 0, pressure: '' },
    { name: 'Thermal', kind: 'THERMAL', W: 20, WL: 6, WC: 4, pressure: '' },
    { name: 'Occasional', kind: 'OCCASIONAL', W: 25, WL: 8, WC: 8, pressure: '' },
  ],
  supports: [],
  sizes: [],
  source: null,
  report: { calcNo: '', revision: '', date: '', project: '', preparedBy: '', checkedBy: '', approvedBy: '' },
});

/** The report's title block: key → label. */
export const REPORT_FIELDS = Object.freeze({
  calcNo: 'Calculation no.', revision: 'Revision', date: 'Date', project: 'Project',
  preparedBy: 'Prepared by', checkedBy: 'Checked by', approvedBy: 'Approved by',
});

export const MAX_CASES = 50;
export const MAX_SUPPORTS = 200;
export const MAX_SIZES = 100;
/** The dimensions a size can set (shoe-sizes.js); a blank one is the shoe's own. */
export const SIZE_KEYS = Object.freeze(['outsideDiameter', 'wall', 'padWidth', 'padLength', 'padThickness', 'webLength', 'gussetLength', 'plateThickness', 'height', 'weldLeg']);

const clone = (v) => JSON.parse(JSON.stringify(v));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const mill = (m, fallback) => ({ value: pick(m?.value, fallback.value), unit: m?.unit === 'mm' ? 'mm' : (m?.unit === '%' ? '%' : fallback.unit) });
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const pick = (v, fallback) => (v === undefined ? fallback : v);

/** What was chosen from the engineering database (shoe-inputs.js): kept with the case, never read by a check. */
const CHOSEN_KEYS = Object.freeze(['nps', 'schedule', 'grade', 'tempC', 'shoeGrade']);

/** A complete case from anything (a saved file, a partial edit): unknown keys dropped, missing ones defaulted. */
export function normalizeShoeCase(raw) {
  const d = DEFAULT_SHOE_CASE;
  const r = isObj(raw) ? raw : {};
  const p = isObj(r.pipe) ? r.pipe : {};
  const pad = isObj(r.pad) ? r.pad : {};
  const m = isObj(r.materials) ? r.materials : {};
  const s = isObj(r.shoe) ? r.shoe : {};
  const rules = {};
  for (const kind of Object.keys(CASE_KINDS)) {
    const rule = r.criteria?.rules?.[kind];
    rules[kind] = { a: pick(rule?.a, d.criteria.rules[kind].a), b: pick(rule?.b, d.criteria.rules[kind].b) };
  }
  const example = isObj(r.criteria) ? r.criteria.example === true : true;
  const cap = example ? d.criteria.cap : pick(r.criteria?.cap, '');
  return {
    schema: SHOE_CASE_SCHEMA,
    title: String(pick(r.title, d.title)).slice(0, 120),
    pipe: {
      outsideDiameter: pick(p.outsideDiameter, d.pipe.outsideDiameter),
      wall: pick(p.wall, d.pipe.wall),
      corrosionAllowance: pick(p.corrosionAllowance, d.pipe.corrosionAllowance),
      millTolerance: mill(p.millTolerance, d.pipe.millTolerance),
    },
    pad: {
      on: pad.on === undefined ? d.pad.on : pad.on === true,
      width: pick(pad.width, d.pad.width),
      length: pick(pad.length, d.pad.length),
      thickness: pick(pad.thickness, d.pad.thickness),
      millTolerance: mill(pad.millTolerance, d.pad.millTolerance),
    },
    pressure: pick(r.pressure, d.pressure),
    chosen: Object.fromEntries(CHOSEN_KEYS.map((k) => [k, ['string', 'number'].includes(typeof r.chosen?.[k]) ? r.chosen[k] : ''])),
    materials: { Sc: pick(m.Sc, d.materials.Sc), Sh: pick(m.Sh, d.materials.Sh), shoeS: pick(m.shoeS, d.materials.shoeS), ...(typeof m.Sps === 'number' ? { Sps: m.Sps } : {}) }, // Sps: only once it is typed
    shoe: {
      type: SHOE_TYPES[s.type] ? s.type : d.shoe.type,
      webLength: pick(s.webLength, d.shoe.webLength),
      gussetLength: pick(s.gussetLength, d.shoe.gussetLength),
      plateThickness: pick(s.plateThickness, d.shoe.plateThickness),
      height: pick(s.height, d.shoe.height),
      weldLeg: pick(s.weldLeg, d.shoe.weldLeg),
      plates: Array.isArray(s.plates) ? s.plates.slice(0, MAX_PLATES).map(normalizePlate) : null,
    },
    criteria: { label: example ? EXAMPLE_CRITERIA.label : String(r.criteria?.label ?? 'My criteria').slice(0, 80), example, cap: cap === null ? '' : cap, rules },
    // An empty list stays empty (and is reported), so a file never gets loads it did not have.
    cases: (Array.isArray(r.cases) ? r.cases : d.cases).slice(0, MAX_CASES).map(normalizeLoadCase),
    supports: (Array.isArray(r.supports) ? r.supports : []).slice(0, MAX_SUPPORTS).map((x, i) => ({
      tag: String(x?.tag ?? `Support ${i + 1}`).slice(0, 60),
      cases: (Array.isArray(x?.cases) ? x.cases : []).slice(0, MAX_CASES).map(normalizeLoadCase),
    })),
    sizes: (Array.isArray(r.sizes) ? r.sizes : []).slice(0, MAX_SIZES).map(normalizeSize),
    source: normalizeSource(r.source),
    report: Object.fromEntries(Object.keys(REPORT_FIELDS).map((k) => [k, String(r.report?.[k] ?? '').slice(0, 120)])),
  };
}

/**
 * Where a case came from, when it was filled from the database (shoe-standard.js): what was chosen (`label`), the
 * value of every field it filled (`values`, by path such as "pipe.wall" or "cases.0.W"), where each came from
 * (`sources`) and what to look at (`notes`). Null for a case typed by hand.
 */
export function normalizeSource(x) {
  if (!isObj(x)) return null;
  const prim = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
  const entries = (o, ok) => (isObj(o) ? Object.entries(o).filter(([k, v]) => k.length <= 120 && ok(v)).slice(0, 400) : []);
  return {
    label: String(x.label ?? '').slice(0, 200),
    choice: Object.fromEntries(entries(x.choice, prim)),
    values: Object.fromEntries(entries(x.values, prim)),
    sources: Object.fromEntries(entries(x.sources, (v) => typeof v === 'string').map(([k, v]) => [k, v.slice(0, 200)])),
    notes: (Array.isArray(x.notes) ? x.notes : []).filter((v) => typeof v === 'string').slice(0, 20).map((v) => v.slice(0, 300)),
  };
}

const valueAtPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
const SOURCE_FIELDS = Object.freeze([
  'pipe.outsideDiameter', 'pipe.wall', 'pipe.corrosionAllowance', 'pipe.millTolerance.value', 'pipe.millTolerance.unit',
  'pad.on', 'pad.width', 'pad.length', 'pad.thickness', 'pad.millTolerance.value', 'pad.millTolerance.unit',
  'pressure', 'materials.Sc', 'materials.Sh', 'materials.shoeS',
  'shoe.type', 'shoe.webLength', 'shoe.gussetLength', 'shoe.plateThickness', 'shoe.height', 'shoe.weldLeg',
]);

/** The fields a database fill sets, by path, as they are in `c` (plates and the case count as one value each). */
export function filledValues(c) {
  const out = {};
  for (const path of SOURCE_FIELDS) out[path] = valueAtPath(c, path) ?? null;
  out['shoe.plates'] = Array.isArray(c.shoe?.plates) ? JSON.stringify(c.shoe.plates) : null;
  out['criteria.label'] = c.criteria?.label ?? null;
  out['criteria.cap'] = c.criteria?.cap ?? null;
  for (const kind of Object.keys(CASE_KINDS)) {
    out[`criteria.rules.${kind}.a`] = c.criteria?.rules?.[kind]?.a ?? null;
    out[`criteria.rules.${kind}.b`] = c.criteria?.rules?.[kind]?.b ?? null;
  }
  out.cases = (c.cases ?? []).length;
  (c.cases ?? []).forEach((lc, i) => { for (const k of ['name', 'kind', 'W', 'WL', 'WC', 'pressure']) out[`cases.${i}.${k}`] = lc[k]; });
  return out;
}

const sameValue = (a, b) => (a === b || (a !== '' && b !== '' && a !== null && b !== null && typeof a !== 'boolean' && typeof b !== 'boolean'
  && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Number(a) === Number(b)));

/** What has changed since the case was filled from the database: [{ path, was, now }]; [] if nothing or no source. */
export function sourceChanges(c) {
  if (!c?.source) return [];
  const now = filledValues(c);
  return Object.entries(c.source.values)
    .filter(([path, was]) => !sameValue(was, Object.hasOwn(now, path) ? now[path] : null))
    .map(([path, was]) => ({ path, was, now: Object.hasOwn(now, path) ? now[path] : null }));
}

/**
 * One size with only its own keys: a name, and each dimension a number or '' (the shoe's own). A size may also set
 * (only when given): `type` (an arrangement, which replaces the shoe's own plates), `plates` (its own plates),
 * `millTolerance` (the pipe's and the pad's), `shoeS`, the loads `W`, `WL`, `WC` of every load case (kN), and
 * `source` (where it came from).
 */
export function normalizeSize(x, i = 0) {
  const out = { label: String(x?.label ?? `Size ${i + 1}`).slice(0, 60) };
  for (const k of SIZE_KEYS) out[k] = x?.[k] === undefined || x[k] === null ? '' : x[k];
  const given = (k) => x?.[k] !== undefined && x[k] !== null && x[k] !== '';
  if (given('type') && SHOE_TYPES[x.type]) out.type = x.type;
  if (Array.isArray(x?.plates)) out.plates = x.plates.slice(0, MAX_PLATES).map(normalizePlate);
  if (isObj(x?.millTolerance)) out.millTolerance = mill(x.millTolerance, DEFAULT_SHOE_CASE.pipe.millTolerance);
  for (const k of SIZE_EXTRA_KEYS) if (given(k)) out[k] = x[k];
  if (given('source')) out.source = String(x.source).slice(0, 120);
  return out;
}
/** A size's own shoe allowable and loads (kN), set only when given. */
export const SIZE_EXTRA_KEYS = Object.freeze(['shoeS', 'W', 'WL', 'WC']);

/** One load case with only its own keys. */
export function normalizeLoadCase(c, i = 0) {
  return {
    name: String(c?.name ?? `Case ${i + 1}`).slice(0, 60),
    kind: CASE_KINDS[c?.kind] ? c.kind : 'SUSTAINED',
    W: pick(c?.W, 0),
    WL: pick(c?.WL, 0),
    WC: pick(c?.WC, 0),
    pressure: pick(c?.pressure, ''),
  };
}

export const MAX_PLATES = 40;
export const PLATE_FACES = Object.freeze({ line: 'One line (Kellogg convention)', both: 'Both faces (two lines, the plate thickness apart)' });

/** One plate with only its own keys; numbers kept as typed (problems name the bad ones). */
export function normalizePlate(p, i = 0) {
  const r = isObj(p) ? p : {};
  return {
    id: String(r.id ?? `plate-${i + 1}`).slice(0, 40),
    kind: r.kind === 'gusset' ? 'gusset' : 'web',
    x: pick(r.x, 0),
    y: pick(r.y, 0),
    length: pick(r.length, ''),
    thickness: pick(r.thickness, ''),
    faces: ['line', 'both', 'both-coincident'].includes(r.faces) ? r.faces : 'line',
  };
}

/** True when the shoe is its own plates, edited on the plan view, rather than an arrangement. */
export const isCustomShoe = (shoe) => Array.isArray(shoe?.plates);

/** The shoe's plates: its own, or those of its arrangement and dimensions. */
export const shoePlates = (shoe) => (isCustomShoe(shoe)
  ? shoe.plates.map((p) => ({ ...p, x: num(p.x), y: num(p.y), length: num(p.length), thickness: num(p.thickness) }))
  : shoePreset(shoe.type, { webLength: num(shoe.webLength), gussetLength: num(shoe.gussetLength), thickness: num(shoe.plateThickness) }));

/** The allowable for a kind of load case under a criteria set: a·Sc + b·Sh, at most the set's cap when it has one. */
export function allowableFor(kind, criteria, { Sc, Sh }) {
  const rule = criteria?.rules?.[kind] ?? { a: 0, b: 1 };
  const value = num(rule.a) * num(Sc) + num(rule.b) * num(Sh);
  const cap = num(criteria?.cap);
  return cap > 0 ? Math.min(value, cap) : value;
}

/** True when the set's cap, not a·Sc + b·Sh, gives this kind's allowable. */
export function isCapped(kind, criteria, { Sc, Sh }) {
  const cap = num(criteria?.cap);
  return cap > 0 && allowableFor(kind, { ...criteria, cap: '' }, { Sc, Sh }) > cap;
}

/** Problems with the inputs, as plain sentences (empty when every check can run). */
export function shoeCaseProblems(c) {
  const out = [];
  const pos = (v, what) => { if (!(num(v) > 0)) out.push(`${what} must be more than 0.`); };
  const nonneg = (v, what) => { if (!(num(v) >= 0)) out.push(`${what} must be 0 or more.`); };
  pos(c.pipe.outsideDiameter, 'The pipe outside diameter');
  pos(c.pipe.wall, 'The pipe wall');
  out.push(...wallProblems(['The pipe', c.pipe.outsideDiameter, c.pipe.wall]));
  nonneg(c.pipe.corrosionAllowance, 'The corrosion allowance');
  nonneg(c.pipe.millTolerance.value, 'The pipe mill tolerance');
  if (c.pad.on) {
    pos(c.pad.width, 'The pad width'); pos(c.pad.length, 'The pad length'); pos(c.pad.thickness, 'The pad thickness');
    nonneg(c.pad.millTolerance.value, 'The pad mill tolerance');
  }
  nonneg(c.pressure, 'The design pressure');
  pos(c.materials.Sc, 'Sc (the pipe\'s cold allowable)');
  pos(c.materials.Sh, 'Sh (the pipe\'s hot allowable)');
  pos(c.materials.shoeS, 'The shoe material\'s hot allowable');
  if (!isCustomShoe(c.shoe)) { pos(c.shoe.webLength, 'The web length'); pos(c.shoe.gussetLength, 'The gusset length'); pos(c.shoe.plateThickness, 'The plate thickness'); }
  nonneg(c.shoe.height, 'The shoe height'); pos(c.shoe.weldLeg, 'The weld leg');
  if (c.criteria.cap !== '' && !(num(c.criteria.cap) > 0)) out.push('Criteria: the most any allowable may be must be more than 0, or blank for no limit.');
  for (const [kind, rule] of Object.entries(c.criteria.rules)) {
    if (!(num(rule.a) >= 0) || !(num(rule.b) >= 0) || !(num(rule.a) + num(rule.b) > 0)) out.push(`Criteria, ${CASE_KINDS[kind]}: the multipliers must be 0 or more, and not both 0.`);
  }
  if (!c.cases.length) out.push('Add at least one load case.');
  c.cases.forEach((lc, i) => {
    for (const k of ['W', 'WL', 'WC']) if (!Number.isFinite(num(lc[k]))) out.push(`Load case ${i + 1} (${lc.name}): ${k} is not a number.`);
    if (lc.pressure !== '' && !(num(lc.pressure) >= 0)) out.push(`Load case ${i + 1} (${lc.name}): its pressure must be 0 or more, or blank for the design pressure.`);
  });
  if (!out.length) out.push(...plateProblems(shoePlates(c.shoe)));
  if (!out.length && c.pad.on) out.push(...padProblem(c.pad, shoePlates(c.shoe)));
  return out;
}

/**
 * Every load case through the three checks. Returns { ok, problems } (with status 'INPUT_REQUIRED' and `missing`, the
 * blank required inputs, when there are any: R5.3, shoe-required.js) or
 * { ok: true, outline, cases: [{ name, kind, allowable, pressure, kellogg, weld, wrc, pass, worst }], pass, worst }.
 * `worst` is the highest ratio (stress over allowable) of a case or of all of them, with where it is.
 */
export function runShoeCase(raw) {
  const c = normalizeShoeCase(raw);
  const problems = shoeCaseProblems(c);
  const missing = missingShoeInputs(c);
  if (missing.length) return { ok: false, status: 'INPUT_REQUIRED', missing, problems: inputRequiredProblems(missing, problems), input: c };
  if (problems.length) return { ok: false, problems, input: c };
  const prepared = prepareShoeCase(c);
  const cases = c.cases.map((lc) => checkLoadCase(prepared, lc));
  const worst = cases.map((x) => ({ ...x.worst, caseName: x.name })).reduce((a, b) => (b.ratio > a.ratio ? b : a));
  return { ok: true, input: c, plates: prepared.plates, outline: prepared.outline, cases, pass: cases.every((x) => x.pass), worst };
}

/** What every load case of a checked case shares: its plates, outline, pipe, pad and height. */
export function prepareShoeCase(c) {
  const plates = shoePlates(c.shoe);
  return {
    c,
    plates,
    outline: shoeOutline(plates),
    pipe: {
      outsideDiameter: num(c.pipe.outsideDiameter), wall: num(c.pipe.wall), corrosionAllowance: num(c.pipe.corrosionAllowance),
      millTolerance: { value: num(c.pipe.millTolerance.value), unit: c.pipe.millTolerance.unit },
    },
    pad: c.pad.on ? {
      width: num(c.pad.width), length: num(c.pad.length), thickness: num(c.pad.thickness),
      millTolerance: { value: num(c.pad.millTolerance.value), unit: c.pad.millTolerance.unit },
    } : null,
    height: num(c.shoe.height),
  };
}

/**
 * One load case (loads in kN) through Kellogg, the weld and the shoe section, and (unless `wrc: false`) WRC 537.
 * Returns { name, kind, allowable, pressure, kellogg, weld, wrc, items, worst, pass }.
 */
export function checkLoadCase(prepared, lc, { wrc: withWrc = true } = {}) {
  const { c, plates, outline, pipe, pad, height } = prepared;
  const allowable = allowableFor(lc.kind, c.criteria, c.materials);
  const bar = lc.pressure === '' || lc.pressure === undefined ? num(c.pressure) : num(lc.pressure);
  const loads = { W: num(lc.W) * 1000, WL: num(lc.WL) * 1000, WC: num(lc.WC) * 1000 };
  const kellogg = kelloggShoeCheck({ pipe, pad, outline, height, loads, pressure: bar * 0.1, allowable, thermal: lc.kind === 'THERMAL' });
  const weld = shoeWeldCheck({ plates, weldLeg: num(c.shoe.weldLeg), height, loads, allowable: num(c.materials.shoeS) });
  const wrcLoadType = lc.kind === 'SUSTAINED' || lc.kind === 'OCCASIONAL' ? lc.kind : '';
  const wrc = withWrc ? shoeWrcCheck({ pipe, pad, plates, height, loads, pressure: bar * 0.1, allowable: num(c.materials.Sh), loadType: wrcLoadType }).result : null;
  const items = [];
  if (kellogg.ok) for (const p of kellogg.places) items.push({ check: 'Kellogg', where: `${p.label}, SL`, ratio: p.ratioSL }, { check: 'Kellogg', where: `${p.label}, SC`, ratio: p.ratioSC });
  const S = num(c.materials.shoeS);
  items.push({ check: 'Weld', where: 'Weld, along the pipe', ratio: weld.weld.longitudinal / S }, { check: 'Weld', where: 'Weld, around the pipe', ratio: weld.weld.circumferential / S });
  items.push({ check: 'Shoe section', where: 'Shoe section, along the pipe', ratio: weld.section.longitudinal / S }, { check: 'Shoe section', where: 'Shoe section, around the pipe', ratio: weld.section.circumferential / S });
  const worst = items.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  return { name: lc.name, kind: lc.kind, allowable, pressure: bar, kellogg, weld, wrc, items, worst, pass: kellogg.ok && items.every((i) => i.ratio <= 1) };
}

/** A file for this case alone (the project file holds it as its `shoe` section). */
export const shoeCaseFile = (c) => clone(normalizeShoeCase(c));

/** A case from a parsed file, or an Error with a plain message. */
export function shoeCaseFromFile(parsed) {
  if (!isObj(parsed) || parsed.schema !== SHOE_CASE_SCHEMA) throw new Error('The pipe-shoe section cannot be read.');
  return normalizeShoeCase(parsed);
}
