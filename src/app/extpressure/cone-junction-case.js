/**
 * The cone-to-cylinder junction check (ASME VIII-1 Appendix 1-8, external pressure) on the Pipe external pressure tab:
 * its inputs, defaults and results. Pure: no DOM. Lengths mm, pressure and stresses MPa, line loads N/mm. Its own
 * inputs: it reads neither the pipe above it nor the FE. Factor A comes from the material tables of ug28.js.
 *
 * The starting values are the code's Nonmandatory Appendix L example (D_L 202.5 in, D_s 50.75 in, α 30°, 50 psi at
 * 650 °F, SA-516 70 on CS-2), in mm and MPa. Not from a workbook.
 */
import { largeEnd, requiredInertia, smallEnd } from './cone-junction.js';
import { MATERIAL_CHARTS, factorAFromB } from './ug28.js';
import { inputRequiredText, missingInputs } from '../ui-kit/fields.js';

const IN = 25.4;
const PSI = 0.0068948;
const LBIN = 0.17512685; // N/mm per lbf/in
const r4 = (x) => Math.round(x * 1e4) / 1e4;

export const CONE_DEFAULTS = Object.freeze({
  DL: r4(202.5 * IN), Ds: r4(50.75 * IN), alphaDeg: 29.98, Lc: r4(150.522 * IN), P: r4(50 * PSI),
  Ss: r4(17500 * PSI), k: 1, tc: r4(1.25 * IN), trL: '', trS: r4(1.017 * IN),
  E1L: 0.85, tsL: r4(1.25 * IN), tL: '', LL: r4(250 * IN), f1: r4(249.901 * LBIN), AsL: 0, IL: '', IpL: r4(64.39 * IN ** 4),
  E1S: 1, tsS: r4(0.375 * IN), tS: r4(0.325 * IN), Ls: r4(75 * IN), f2: r4(62.518 * LBIN), AsS: 0, IS: '', IpS: r4(1.17 * IN ** 4),
  chart: 'CS-2', temperature: r4((650 - 32) / 1.8),
});

export const CONE_CHARTS = Object.freeze(Object.entries(MATERIAL_CHARTS).map(([key, chart]) => [key, chart.label]));

const OPTIONAL = { required: false };

/** [path, label, unit, help, kit flags]; required unless marked optional. */
export const CONE_FIELDS = Object.freeze({
  common: [
    ['cone.chart', 'Material table for factor A', '', '', { kind: 'select', options: CONE_CHARTS.map(([value, label]) => ({ value, label })) }],
    ['cone.DL', 'Large end outside diameter D_L', 'mm', ''],
    ['cone.Ds', 'Small end outside diameter D_s', 'mm', ''],
    ['cone.alphaDeg', 'Half-apex angle α', '°', 'Up to 60° (Table 1-8.1\'s range).'],
    ['cone.Lc', 'Cone slant length L_c', 'mm', ''],
    ['cone.tc', 'Cone wall used t_c', 'mm', 'Less corrosion.'],
    ['cone.P', 'External pressure P', 'MPa', ''],
    ['cone.Ss', 'Cylinder allowable stress S_s', 'MPa', 'At the design temperature.'],
    ['cone.k', 'k', '', '1 unless a ring of another material is added (k = y / (S_r·E_r), not below 1).'],
    ['cone.temperature', 'Design temperature (for factor A)', '°C', ''],
  ],
  large: [
    ['cone.tsL', 'Large cylinder wall used t_s', 'mm', ''],
    ['cone.tL', 'Large cylinder required wall t', 'mm', 'From UG-28 at the junction. Needed for the area check only.', OPTIONAL],
    ['cone.trL', 'Cone required wall at the large end t_r', 'mm', 'Needed for the area check only.', OPTIONAL],
    ['cone.E1L', 'Joint efficiency E₁ (large end)', '', ''],
    ['cone.LL', 'Large cylinder design length L_L', 'mm', 'To the next line of support (or a third of a head\'s depth added).'],
    ['cone.f1', 'Axial line load f₁ (large end), not pressure', 'N/mm', 'Added to P·R_L/2 as the code does; use the code\'s sign convention.'],
    ['cone.AsL', 'Ring area at the large end A_s', 'mm²', '0 if none.'],
    ['cone.IL', 'Available I, ring alone (large end)', 'mm⁴', 'Optional.', OPTIONAL],
    ['cone.IpL', 'Available I′, ring with shell and cone (large end)', 'mm⁴', 'Optional.', OPTIONAL],
  ],
  small: [
    ['cone.tsS', 'Small cylinder wall used t_s', 'mm', ''],
    ['cone.tS', 'Small cylinder required wall t', 'mm', 'Needed for the area check only.', OPTIONAL],
    ['cone.trS', 'Cone required wall at the small end t_r', 'mm', 'Needed for the area check only.', OPTIONAL],
    ['cone.E1S', 'Joint efficiency E₁ (small end)', '', ''],
    ['cone.Ls', 'Small cylinder design length L_s', 'mm', ''],
    ['cone.f2', 'Axial line load f₂ (small end), not pressure', 'N/mm', ''],
    ['cone.AsS', 'Ring area at the small end A_s', 'mm²', '0 if none.'],
    ['cone.IS', 'Available I, ring alone (small end)', 'mm⁴', 'Optional.', OPTIONAL],
    ['cone.IpS', 'Available I′, ring with shell and cone (small end)', 'mm⁴', 'Optional.', OPTIONAL],
  ],
});

export const CONE_LIMITS = Object.freeze([
  'ASME VIII-1 Mandatory Appendix 1-8, external pressure, from the owner\'s package of public excerpts (2001 to 2023 editions, the code\'s Appendix L example and a Bentley verification manual). Area: A_rL with Δ from Table 1-8.1 at the large end, A_rs at the small end, against A_e (plus a ring\'s area). Line of support: B = ¾·F·D / A_T, A from the material table, I_s = A·D²·A_T / 14 (ring alone) and I′_s = A·D²·A_T / 10.9 (ring with shell and cone).',
  'Judgement: at the small end, N = R_s·tan α/2 + L_s/2 + (R_L² − R_s²)/(6·R_s·tan α) and A_Ts = L_s·t_s/2 + L_c·t_c/2 + A_s are the agent\'s reading by symmetry with the large end; the package does not give them. They reproduce the Appendix L example\'s F_s and A_Ts.',
  'Stopped, not passed: a negative F_L or F_s (the code\'s rule for it is not in hand), α above 60°, a B above the material curve\'s top (the section is too small).',
  'Not done: the cone wall itself (UG-33(f)); minimum cylinder lengths at the junction; the available I or I′ of a section (type it in); internal pressure (Appendix 1-5). The sign of f₁ and f₂ follows the code; the app adds them to P·R/2 as given.',
]);

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const LABELS = Object.fromEntries(Object.values(CONE_FIELDS).flat().map(([path, label]) => [path, label]));

function stiffness(end, chart, T, availI, availIp) {
  if (!(end.F > 0)) return { stopped: `F is ${end.F.toFixed(2)} N/mm, not positive: the code's rule for that case is not in hand. Check it by hand.` };
  const fa = factorAFromB(chart, T, end.B);
  if (fa.error) return { stopped: fa.error, ok: false };
  const req = requiredInertia(fa.A, end.D, end.AT);
  const okI = availI > 0 ? availI >= req.Is : null;
  const okIp = availIp > 0 ? availIp >= req.IsPrime : null;
  return { A: fa.A, elastic: fa.elastic, ...req, availI, availIp, okI, okIp };
}

/** The check for a case: { ok, problems } or { ok, large, small } with each end's area and stiffness results. */
export function runConeJunction(c) {
  const u = { ...CONE_DEFAULTS, ...(c.cone ?? {}) };
  const blank = missingInputs(Object.values(CONE_FIELDS).flat(), { cone: u });
  if (blank.length) return { ok: false, problems: [inputRequiredText(blank)] };
  const v = Object.fromEntries(Object.keys(CONE_DEFAULTS).filter((key) => key !== 'chart').map((key) => [key, num(u[key])]));
  const need = ['DL', 'Ds', 'alphaDeg', 'Lc', 'P', 'Ss', 'tc', 'tsL', 'LL', 'tsS', 'Ls', 'E1L', 'E1S'];
  const missing = need.filter((key) => !(v[key] > 0)).map((key) => LABELS[`cone.${key}`]);
  if (missing.length) return { ok: false, problems: [`The cone junction check needs positive values for: ${missing.join(', ')}.`] };
  if (!(v.Ds < v.DL)) return { ok: false, problems: ['The small end diameter must be less than the large end\'s.'] };
  if (v.alphaDeg > 60) return { ok: false, problems: [`α ${v.alphaDeg}° is above 60°, past Table 1-8.1: not checked here.`] };
  if (!MATERIAL_CHARTS[u.chart]) return { ok: false, problems: ['Pick a material table for factor A.'] };
  const k = v.k >= 1 ? v.k : 1;
  const g = { DL: v.DL, Ds: v.Ds, alphaDeg: v.alphaDeg, Lc: v.Lc, P: v.P, Ss: v.Ss, k, tc: v.tc };
  const z = (x) => (Number.isFinite(x) ? x : 0);
  const areaInputsL = v.tL >= 0 && v.trL >= 0;
  const areaInputsS = v.tS >= 0 && v.trS >= 0;
  const L = largeEnd({ ...g, E1: v.E1L, f1: z(v.f1), ts: v.tsL, t: z(v.tL), tr: z(v.trL), LL: v.LL, As: z(v.AsL) });
  const S = smallEnd({ ...g, E1: v.E1S, f2: z(v.f2), ts: v.tsS, t: z(v.tS), tr: z(v.trS), Ls: v.Ls, As: z(v.AsS) });
  const T = v.temperature;
  let large;
  let small;
  try {
    large = { ...L, areaKnown: areaInputsL || !L.needsArea, ...stiffness(L, u.chart, T, v.IL, v.IpL) };
    small = { ...S, areaKnown: areaInputsS, ...stiffness(S, u.chart, T, v.IS, v.IpS) };
  } catch (error) {
    return { ok: false, problems: [error.message] };
  }
  return { ok: true, problems: [], chart: u.chart, large, small };
}
