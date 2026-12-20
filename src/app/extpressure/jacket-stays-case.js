/**
 * The half-pipe jacket (Appendix EE) and stayed plate (UG-47) checks on the Pipe external pressure tab: their inputs,
 * defaults and results. Pure: no DOM. Lengths mm, pressure and stresses MPa. Their own inputs: they do not read the
 * pipe above them, the FE, or the UG-28 check.
 *
 * The starting values are the public external pressure example the benchmarks use (a 48 in shell with an NPS 3
 * half-pipe at 30 psi; a 0.164 in plate on 0.5 in pins at 6 in, 30 psi), in mm and MPa. Not from a workbook.
 */
import { halfPipeJacket, stayedPlate } from './jacket-stays.js';

const IN = 25.4;
const PSI = 0.0068948;
const r4 = (x) => Math.round(x * 1e4) / 1e4;

export const JACKET_DEFAULTS = Object.freeze({
  Do: r4(48 * IN), tv: r4(0.188 * IN), Sv: r4(18350 * PSI), E: 0.7, P: 0, Sextra: 0,
  P1: r4(30 * PSI), Dp: r4(3.5 * IN), tp: r4(0.189 * IN), Sp: r4(17100 * PSI), K: '', ws: r4(0.313 * IN),
});
export const STAYS_DEFAULTS = Object.freeze({
  t: r4(0.164 * IN), P: r4(30 * PSI), S: r4(18350 * PSI), C: 2.2, p: r4(6 * IN), h: r4(6 * IN), v: r4(6 * IN), d: r4(0.5 * IN), Sstay: r4(18350 * PSI),
});

/** [path, label, unit, help]. */
export const JACKET_FIELDS = Object.freeze([
  ['jacket.Do', 'Shell outside diameter', 'mm', ''],
  ['jacket.tv', 'Shell wall used', 'mm', 'Less corrosion and thinning.'],
  ['jacket.Sv', 'Shell allowable stress S', 'MPa', 'At the design temperature.'],
  ['jacket.P', 'Vessel internal pressure P', 'MPa', 'Sets the shell\'s longitudinal stress S′ = P·R / 2t. 0 under vacuum or no pressure.'],
  ['jacket.Sextra', 'Other axial tensile stress in the shell', 'MPa', 'Added to S′ (weight, wind and the like). 0 if none.'],
  ['jacket.E', 'Shell joint efficiency E', '', 'Only for the information line on the shell wall the vessel pressure needs.'],
  ['jacket.P1', 'Jacket pressure P₁', 'MPa', ''],
  ['jacket.Dp', 'Half-pipe outside diameter', 'mm', 'NPS 2, 3 or 4: Appendix EE has K charts for these only.'],
  ['jacket.tp', 'Half-pipe wall used', 'mm', 'Less mill tolerance and corrosion.'],
  ['jacket.Sp', 'Half-pipe allowable stress', 'MPa', ''],
  ['jacket.K', 'Factor K, read from Figure EE-1, EE-2 or EE-3', '', 'Read off the chart for your pipe size, shell diameter and shell wall, and type it in: the charts are not in hand.'],
  ['jacket.ws', 'Fillet weld leg', 'mm', 'Optional. Checked by the example sheet\'s rule (see the limits).'],
]);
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

export const JACKET_STAYS_LIMITS = Object.freeze([
  'Half-pipe jacket: ASME VIII-1 Appendix EE as the 2007 edition used in the public example: P′ = F / K, F = 1.5·S − S′ and not more than 1.5·S, S′ the shell\'s longitudinal tensile stress (taken as 0 when it is compressive); the half-pipe wall P₁·r / (0.85·S − 0.6·P₁). K is read from the charts by you; the app does not have them. Later editions may differ: check the edition your job uses.',
  'S′ from the vessel\'s internal pressure is P·R / 2t with R the shell\'s inside radius, as the example sheet takes it; add any other axial tension yourself.',
  'Fillet weld: the example sheet\'s rule, a leg of at least 1.414 times the thinner of the shell and the half-pipe. It is the sheet\'s, not a quoted code rule: check it against Figure EE-4.',
  'Not done for the jacket: the shell under the jacket pressure as an external pressure (UG-28 with the half-pipe\'s width as L), jackets other than half-pipes (Appendix 9), and pipe sizes other than NPS 2, 3 and 4.',
  'Stayed plate: UG-47(a), t = p·√(P / SC); the stay load on the full pitch area h·v (no deduction for the stay\'s own section, the safe side) over the stay\'s section, against its allowable (UG-50). C is typed in. Not done: UG-47\'s other limits (minimum plate thickness, pitch limits), the weld of welded stays (UW-19), and dimpled or embossed assemblies by Appendix 17 or proof test (UG-101); for a dimpled jacket this is the UG-47 formula only, with the C you give.',
  'Cone-to-cylinder junctions under external pressure (Appendix 1-8): not built; no public source for the code\'s equations was found. The example\'s own cone check uses a handbook method instead.',
]);

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const take = (obj, keys) => Object.fromEntries(keys.map((k) => [k, num(obj[k])]));
const LABELS = Object.fromEntries([...JACKET_FIELDS, ...STAYS_FIELDS].map(([path, label]) => [path, label]));

/** The two checks for a case: { jacket, stays }, each { ok, problems } and the results. */
export function runJacketStays(c) {
  const j = { ...JACKET_DEFAULTS, ...(c.jacket ?? {}) };
  const s = { ...STAYS_DEFAULTS, ...(c.stays ?? {}) };
  const out = {};
  {
    const v = take(j, ['Do', 'tv', 'Sv', 'E', 'P', 'Sextra', 'P1', 'Dp', 'tp', 'Sp', 'K', 'ws']);
    const problems = [];
    for (const k of ['Do', 'tv', 'Sv', 'P1', 'Dp', 'tp', 'Sp']) if (!(v[k] > 0)) problems.push(LABELS[`jacket.${k}`]);
    if (problems.length === 0 && (!(v.tv < v.Do / 2) || !(v.tp < v.Dp / 2))) problems.push('a wall less than its radius');
    if (!(v.P >= 0)) v.P = 0;
    if (!(v.E > 0 && v.E <= 1)) v.E = 1;
    out.jacket = problems.length
      ? { ok: false, problems: [`The jacket check needs positive values for: ${problems.join(', ')}.`] }
      : { ok: true, problems: [], needsK: !(v.K > 0), ...halfPipeJacket({ ...v, Sextra: v.Sextra || 0 }), P1: v.P1, P: v.P };
  }
  {
    const v = take(s, ['t', 'P', 'S', 'C', 'p', 'h', 'v', 'd', 'Sstay']);
    const missing = ['t', 'P', 'S', 'C', 'p', 'h', 'v', 'd'].filter((k) => !(v[k] > 0)).map((k) => LABELS[`stays.${k}`]);
    out.stays = missing.length
      ? { ok: false, problems: [`The stayed plate check needs positive values for: ${missing.join(', ')}.`] }
      : { ok: true, problems: [], ...stayedPlate(v), t: v.t, p: v.p, Sstay: v.Sstay };
  }
  return out;
}
