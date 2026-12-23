/**
 * The stayed plate check (UG-47) on the Pipe external pressure tab: its inputs, defaults and results. Pure: no DOM.
 * Lengths mm, pressure and stresses MPa. Its own inputs: it does not read the pipe above it, the FE, or UG-28.
 *
 * The starting values are the public external pressure example the benchmark uses (a 0.164 in plate on 0.5 in pins
 * at 6 in, 30 psi), in mm and MPa. Not from a workbook.
 */
import { stayedPlate } from './stayed-plate.js';

const IN = 25.4;
const PSI = 0.0068948;
const r4 = (x) => Math.round(x * 1e4) / 1e4;

export const STAYS_DEFAULTS = Object.freeze({
  t: r4(0.164 * IN), P: r4(30 * PSI), S: r4(18350 * PSI), C: 2.2, p: r4(6 * IN), h: r4(6 * IN), v: r4(6 * IN), d: r4(0.5 * IN), Sstay: r4(18350 * PSI),
});

/** [path, label, unit, help]. */
export const STAYS_FIELDS = Object.freeze([
  ['stays.t', 'Plate wall used', 'mm', 'Less corrosion.'],
  ['stays.P', 'Pressure on the plate P', 'MPa', ''],
  ['stays.S', 'Plate allowable stress S', 'MPa', ''],
  ['stays.C', 'Factor C (UG-47(a))', '', 'For your stay type and how it is attached, from UG-47(a). The example uses 2.2.'],
  ['stays.p', 'Maximum pitch p', 'mm', 'As UG-47 defines it: the largest distance between lines through the stay centres. For a square pattern, the larger spacing.'],
  ['stays.h', 'Spacing one way (the stay\'s load area)', 'mm', ''],
  ['stays.v', 'Spacing the other way', 'mm', ''],
  ['stays.d', 'Stay (pin) diameter at its smallest', 'mm', ''],
  ['stays.Sstay', 'Stay allowable stress', 'MPa', ''],
]);

export const STAYS_LIMITS = Object.freeze([
  'Stayed plate: UG-47(a), t = p·√(P / SC); the stay load on the full pitch area h·v (no deduction for the stay\'s own section, the safe side) over the stay\'s section, against its allowable (UG-50). C is typed in.',
  'Not done: UG-47\'s other limits (minimum plate thickness, pitch limits), the weld of welded stays (UW-19), and dimpled or embossed assemblies by Appendix 17 or proof test (UG-101). For a dimpled jacket this is the UG-47 formula only, with the C you give.',
  'Cone-to-cylinder junctions under external pressure (Appendix 1-8): not built; no public source for the code\'s equations was found. The example\'s own cone check uses a handbook method instead.',
]);

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const LABELS = Object.fromEntries(STAYS_FIELDS.map(([path, label]) => [path, label]));

/** The check for a case: { ok, problems } and the results. */
export function runStayedPlate(c) {
  const s = { ...STAYS_DEFAULTS, ...(c.stays ?? {}) };
  const v = Object.fromEntries(['t', 'P', 'S', 'C', 'p', 'h', 'v', 'd', 'Sstay'].map((k) => [k, num(s[k])]));
  const missing = ['t', 'P', 'S', 'C', 'p', 'h', 'v', 'd', 'Sstay'].filter((k) => !(v[k] > 0)).map((k) => LABELS[`stays.${k}`]);
  if (missing.length) return { ok: false, problems: [`The stayed plate check needs positive values for: ${missing.join(', ')}.`] };
  return { ok: true, problems: [], ...stayedPlate(v), t: v.t, p: v.p, Sstay: v.Sstay };
}
