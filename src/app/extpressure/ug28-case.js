/**
 * The UG-28 code check on the Pipe external pressure tab's case: the pipe between the rings (UG-28(c)(1)) and, when
 * typed in, a head or sphere (UG-28(d) / UG-33). Pure: no DOM. Lengths mm, pressure and stresses MPa.
 * An empirical (code) result: it reads the case, never the FE, and the FE never reads it.
 */
import { UG28_TABLE_SOURCE } from './ug28-tables.js';
import { MORE_TABLE_SOURCES } from './ug28-tables-more.js';
import { MATERIAL_CHARTS, factorAShell, ug28Head, ug28Shell } from './ug28.js';

/** The check's own inputs; a saved case without them gets these. */
export const UG28_DEFAULTS = Object.freeze({ chart: 'typed', temperature: 20, B: '', designPressure: 0.101, headRo: '', headT: '', headB: '' });

/** [path, label, unit, help] for the number inputs. */
export const UG28_FIELDS = Object.freeze([
  ['ug28.temperature', 'Design temperature', '°C', 'For the material table. Inside its temperatures only: HA-5 20 to 345 °C; CS-2 up to 480 °C (its top curve reads "up to 150 °C").'],
  ['ug28.B', 'Pipe: factor B, typed', 'MPa', 'Read off your material\'s chart at the pipe\'s factor A shown. Used when the material is "B typed in".'],
  ['ug28.designPressure', 'Design external pressure P', 'MPa', 'Full vacuum is 0.101 MPa.'],
  ['ug28.headRo', 'Head or sphere: outside radius Ro', 'mm', 'Optional. Sphere: its outside radius. Torispherical: the outside crown radius. Ellipsoidal: Ko·Do (Ko 0.9 for 2:1).'],
  ['ug28.headT', 'Head or sphere: wall used t', 'mm', 'Optional. Less corrosion and thinning.'],
  ['ug28.headB', 'Head or sphere: factor B, typed', 'MPa', 'At the head\'s own factor A shown. Used when the material is "B typed in".'],
]);

export const UG28_CHARTS = Object.freeze([
  ['typed', 'B typed in (your material\'s chart)'],
  ...Object.entries(MATERIAL_CHARTS).map(([key, chart]) => [key, chart.label]),
]);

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
const wallUsed = (c) => num(c.pipe.wall) * (1 - (num(c.pipe.millTolerance) || 0) / 100) - (num(c.pipe.corrosionAllowance) || 0);

/** The UG-28 results for a case: { ok, problems, shell, head, notes }. */
export function runUg28Case(c) {
  const u = { ...UG28_DEFAULTS, ...(c.ug28 ?? {}) };
  const Do = num(c.pipe.outsideDiameter);
  const t = wallUsed(c);
  const L = num(c.rings.spacing);
  const E = num(c.material.E);
  const P = num(u.designPressure);
  const problems = [];
  if (!(Do > 0) || !(t > 0) || !(L > 0)) problems.push('The pipe needs its outside diameter, a wall left after tolerances, and L.');
  if (problems.length) return { ok: false, problems };
  const typedB = u.chart === 'typed';
  const B = num(u.B);
  const headB = num(u.headB);
  const common = { chart: typedB ? undefined : u.chart, T: num(u.temperature), elasticModulus: E > 0 ? E : undefined };
  const out = { ok: true, problems: [], typedB, P };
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
  }
  return out;
}
