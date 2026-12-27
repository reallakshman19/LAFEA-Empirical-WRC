/**
 * The UG-28 code check on the Pipe external pressure tab's case: the pipe between the rings (UG-28(c)(1)) and, when
 * typed in, a head or sphere (UG-28(d) / UG-33). Pure: no DOM. Lengths mm, pressure and stresses MPa.
 * An empirical (code) result: it reads the case, never the FE, and the FE never reads it.
 */
import { UG28_TABLE_SOURCE } from './ug28-tables.js';
import { MORE_TABLE_SOURCES } from './ug28-tables-more.js';
import { MATERIAL_CHARTS, factorAShell, ug28Head, ug28Shell } from './ug28.js';
import { EXT_PRESSURE_FIELDS } from './extpressure-fields.js';
import { inputRequiredText, isBlank, missingInputs } from '../ui-kit/fields.js';
import { thinHeadWarning } from '../ui-kit/possible-size.js';

/** The check's own inputs; a saved case without them gets these. */
export const UG28_DEFAULTS = Object.freeze({ chart: 'typed', temperature: 20, B: '', designPressure: 0.101, headRo: '', headT: '', headB: '' });

/**
 * The material table in hand that a material chosen for E and ν goes with, and why: none for the rest. CS-2 is II-D's chart for
 * carbon and low-alloy steel with a yield of 207 MPa (30 ksi) and over, by the table's own title; the composition does
 * not give the yield, so the words under the choice ask for it. HA-5 is filled for nothing: it is in hand for one grade only.
 */
const CS2_WHY = 'Filled for carbon and low-alloy steel with a yield of 207 MPa (30 ksi) or more, the table\'s own title. Check your grade\'s yield: for a lower one choose "B typed in".';
export const CHART_FOR_MATERIAL = Object.freeze(Object.fromEntries(['Carbon steel, C ≤ 0.30%', 'Carbon steel, C > 0.30%', '1Cr–1/2Mo', '1 1/4Cr–1/2Mo–Si'].map((m) => [m, Object.freeze({ chart: 'CS-2', why: CS2_WHY })])));

/**
 * The case after a new material: its table is filled in when none was chosen and no B typed, or when the one there was
 * the old material's. A table or a B of the user's own stays.
 */
export function withMaterialChart(before, after, changed) {
  if (changed !== 'material.composition') return after;
  const u = before.ug28;
  const was = CHART_FOR_MATERIAL[before.material.composition]?.chart;
  const now = CHART_FOR_MATERIAL[after.material.composition]?.chart;
  const free = (u.chart === 'typed' && isBlank(u.B) && isBlank(u.headB)) || isBlank(u.chart) || (was && u.chart === was);
  return free ? { ...after, ug28: { ...after.ug28, chart: now ?? 'typed' } } : after;
}

export const UG28_CHARTS = Object.freeze([
  ['typed', 'B typed in (your material\'s chart)'],
  ...Object.entries(MATERIAL_CHARTS).map(([key, chart]) => [key, chart.label]),
]);

/** The check's inputs: [path, label, unit, help, kit flags]. Which are required depends on the case: ug28Fields(). */
export const UG28_FIELDS = Object.freeze([
  ['ug28.chart', 'Material table for factor B', '', '', { kind: 'select', options: UG28_CHARTS.map(([value, label]) => ({ value, label })) }],
  ['ug28.temperature', 'Design temperature', '°C', 'For the material table, and for the E of the material chosen above. Inside the material table\'s temperatures only: HA-5 20 to 345 °C; CS-2 up to 480 °C (its top curve reads "up to 150 °C").'],
  ['ug28.B', 'Pipe: factor B, typed', 'MPa', 'Read off your material\'s chart at the pipe\'s factor A shown. Used when the material is "B typed in".'],
  ['ug28.designPressure', 'Design external pressure P', 'MPa', 'Full vacuum is 0.101 MPa.'],
  ['ug28.headRo', 'Head or sphere: outside radius Ro', 'mm', 'Optional. Sphere: its outside radius. Torispherical: the outside crown radius. Ellipsoidal: Ko·Do (Ko 0.9 for 2:1).'],
  ['ug28.headT', 'Head or sphere: wall used t', 'mm', 'Optional. Less corrosion and thinning.'],
  ['ug28.headB', 'Head or sphere: factor B, typed', 'MPa', 'At the head\'s own factor A shown. Used when the material is "B typed in".'],
]);

/**
 * The inputs as a case needs them: a material table needs the temperature, a typed B needs B once a material is chosen
 * (before that the starting example only says where B comes from), and a head needs both its radius and its wall once
 * either is given.
 */
export function ug28Fields(c) {
  const u = { ...UG28_DEFAULTS, ...(c.ug28 ?? {}) };
  const typed = u.chart === 'typed';
  const head = !isBlank(u.headRo) || !isBlank(u.headT);
  const required = { 'ug28.temperature': (!typed && !isBlank(u.chart)) || !isBlank(c.material?.composition), 'ug28.B': typed && !isBlank(c.material?.composition), 'ug28.headRo': head, 'ug28.headT': head, 'ug28.headB': head && typed };
  return UG28_FIELDS.map(([path, label, unit, help, flags]) => [path, label, unit, help, { ...flags, required: required[path] ?? true }]);
}

/** True while factor B is typed: with a material table chosen its two boxes are not used, and the tab puts them away. */
export const usesTypedB = (c) => !MATERIAL_CHARTS[c.ug28?.chart];

export const UG28_LIMIT_NOTES = Object.freeze([
  'The chart method of ASME VIII-1 UG-28(c)(1) for Do/t of 10 or more, and UG-28(d) / UG-33 for spheres and heads. Do/t below 10 (UG-28(c)(2)), cones, stiffening rings (UG-29) and the knuckle checks of UG-33 are not done.',
  `Factor A: ${UG28_TABLE_SOURCE.tableG}. Do/t 150 to 1000: ${MORE_TABLE_SOURCES.S6}, and ${MORE_TABLE_SOURCES.S7} where the 2015 excerpt is cut off.`,
  'Where those rows have no value (Do/t 200 between L/Do 2 and 12, 250 above 14, 400 between 0.08 and 0.4, 500 between 1 and 12, 800 between 0.10 and 0.6, and past where rows 400 to 1000 leave the chart), A is recomputed from Figure G\'s buckling formula and anchored to the table on each side, with a warning on the result. Tried on points held back from whole rows it kept within 3 % (0.4 % at worst). Using it was the owner\'s choice (2026-12-20).',
  `Factor B: ${UG28_TABLE_SOURCE.ha5}; CS-2 (carbon and low-alloy steel, yield 207 MPa and over): ${MORE_TABLE_SOURCES.S4}, 150 to 480 °C, with its own E left of the line. Other material tables (CS-1, HA-1 and the rest) are not in hand: type B from your chart.`,
  UG28_TABLE_SOURCE.note,
  'L is the length between lines of support as UG-28(b) defines it (rings, flanges, or a third of each head\'s depth added at a head). The tab uses the length between the rings as typed.',
]);

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
// The wall used, as the tab's case defines it (extpressure-case.js effectiveWall), repeated here so the code check
// takes nothing from the FE's modules.
const wallUsed = (c) => num(c.pipe.wall) * (1 - num(c.pipe.millTolerance) / 100) - num(c.pipe.corrosionAllowance);

/** The UG-28 results for a case: { ok, problems, shell, head, headWarning }; headWarning when the head's wall looks typed in metres. */
export function runUg28Case(c) {
  const u = { ...UG28_DEFAULTS, ...(c.ug28 ?? {}) };
  const Do = num(c.pipe.outsideDiameter);
  const t = wallUsed(c);
  const L = num(c.rings.spacing);
  const E = num(c.material.E);
  const P = num(u.designPressure);
  // Factor B itself is asked for beside factor A, which it is read at; P only sets the verdict.
  const later = ['ug28.B', 'ug28.headRo', 'ug28.headT', 'ug28.headB', 'ug28.designPressure'];
  const blank = missingInputs([...EXT_PRESSURE_FIELDS.pipe, ...EXT_PRESSURE_FIELDS.rings, ...ug28Fields(c).filter(([path]) => !later.includes(path))], { ...c, ug28: u });
  if (blank.length) return { ok: false, problems: [inputRequiredText(blank)] };
  const problems = [];
  if (!(Do > 0) || !(t > 0) || !(L > 0)) problems.push('The pipe needs its outside diameter, a wall left after tolerances, and L.');
  if (problems.length) return { ok: false, problems };
  const typedB = u.chart === 'typed';
  const B = num(u.B);
  const headB = num(u.headB);
  const common = { chart: typedB ? undefined : u.chart, T: num(u.temperature), elasticModulus: E > 0 ? E : undefined };
  const out = { ok: true, problems: [], typedB, P, headWarning: thinHeadWarning(u.headRo, u.headT) };
  // The pipe between the rings.
  try {
    if (typedB && !(B > 0)) {
      const fa = factorAShell(Do / t, L / Do, { allowTheory: true });
      const elasticPa = (2 * fa.A * E) / (3 * (Do / t));
      out.shell = { needsB: true, doT: Do / t, lOverDo: L / Do, ...fa, elasticPa };
    } else out.shell = ug28Shell({ Do, t, L, ...common, B: typedB ? B : undefined, allowTheory: true });
  } catch (error) {
    out.shell = { error: error.message, doT: Do / t, lOverDo: L / Do };
  }
  // The head or sphere, when typed in.
  const Ro = num(u.headRo);
  const th = num(u.headT);
  if (Ro > 0 && th > 0) {
    try {
      if (typedB && !(headB > 0)) {
        const A = 0.125 / (Ro / th);
        out.head = { needsB: true, roT: Ro / th, A, elasticPa: (0.0625 * E) / (Ro / th) ** 2 };
      } else out.head = ug28Head({ Ro, t: th, ...common, B: typedB ? headB : undefined });
    } catch (error) {
      out.head = { error: error.message, roT: Ro / th };
    }
  } else if (!isBlank(u.headRo) || !isBlank(u.headT)) {
    const headBlank = missingInputs(ug28Fields(c).filter(([path]) => path === 'ug28.headRo' || path === 'ug28.headT'), { ...c, ug28: u });
    out.head = { error: headBlank.length ? inputRequiredText(headBlank) : 'The head or sphere needs a radius and a wall more than 0.' };
  }
  return out;
}
