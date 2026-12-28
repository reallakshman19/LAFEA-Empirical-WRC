/**
 * Plain WRC 537 (2013) cylindrical-shell local stress calculator.
 *
 * calculateWrc537 checks one shell location. calculateWrcAttachment adds the optional reinforcing
 * pad (two locations: at the attachment with shell + pad, and at the pad edge), and
 * calculateWrc537Cases runs every load case through it.
 *
 * A thin, engineer-facing wrapper over the verified EMP1 numerics:
 *  - curve ordinates: buildEmp1Wrc537InterpolatedTable5Ordinates (exact γ rows delegate
 *    to the source-qualified selector; other γ are blended between bracket rows)
 *  - stresses:        evaluateEmp1Wrc537CylindricalTable5 (WRC 537 Table 5 superposition)
 *
 * It takes inputs in WRC axes (P, Vc, Vl, Mc, Ml, Mt), so no global-frame transfer is done.
 * Pure function: no DOM, safe to unit-test in Node.
 */
import {
  EMP1_WRC537_GAMMA_INTERPOLATION_POLICY,
  EMP1_WRC537_TABLE5_REQUIRED_FIGURES,
  buildEmp1Wrc537InterpolatedTable5Ordinates,
  classifyEmp1Wrc537BracketSignChange,
  emp1Wrc537CommonTabulatedGammas,
  evaluateEmp1Wrc537InterpolatedOrdinate,
} from '../../core/emp1/emp1-wrc537-cylindrical-gamma-interpolation.js';
import {
  EMP1_WRC537_CYL_LOCATIONS,
  emp1Wrc537PlaneStressIntensity as tresca,
  evaluateEmp1Wrc537CylindricalTable5,
} from '../../core/emp1/emp1-wrc537-cylindrical-table5.js';
import { WRC537_RECT_RATIO_RANGE, rectangularTerms } from './wrc537-rectangular.js';
import { FORCE_UNITS, MOMENT_UNITS, lengthText, stressText, unitSystem } from './wrc-units.js';
import { WRC_SPHERE_LOAD_NAMES, calculateWrc537Sphere, deriveSphereGeometry, isSphereShell } from './wrc-sphere-calc.js';
import { directionsNote, loadDirectionsMode, turnedLoads, worstDirections } from './wrc-directions.js';
import { pressureAt, pressureMethod, wrcPressureStress } from './wrc-pressure.js';
import { resolveScf, scfWarnings } from './wrc-scf.js';
import { attachmentSide } from './wrc-attachment-side.js';
import { attachmentExceptions, nozzleWall, nozzleWallProblem, withWall } from './wrc-nozzle-wall.js';
import { codeCheckItems, loadTypeOf, occasionalFactor, occasionalFactorProblem, padEdgeByTable } from './wrc-load-types.js';
import { WRC_CURVE_END_TEXT, curveEndMode, heldWarnings, holdWithin } from './wrc-curve-end.js';
import { shearFactorProblem, shearNote, withShearItem } from './wrc-shear-check.js';

export {
  ELLIPSOIDAL_K_RANGE, WRC_SHELL_TYPES, WRC_SPHERE_LOAD_NAMES, ellipsoidalHeadRadius, headRadiusFromInput, headRadiusNotes,
  isHeadShell, isSphereShell,
} from './wrc-sphere-calc.js';
export { WRC_LOAD_DIRECTIONS, WRC_LOAD_DIRECTIONS_HELP, WRC_LOAD_DIRECTIONS_TEXT, loadDirectionsMode } from './wrc-directions.js';
export { WRC_PRESSURE_METHODS } from './wrc-pressure.js';
export { WRC_SCF_METHODS } from './wrc-scf.js';
export { DEFAULT_OCCASIONAL_FACTOR, WRC_LOAD_TYPES, WRC_LOAD_TYPE_TEXT, WRC_PAD_EDGE_CAUTION, WRC_PAD_EDGE_TEXT, loadTypeOf } from './wrc-load-types.js';
export { WRC_CURVE_END, WRC_CURVE_END_HELP, WRC_CURVE_END_TEXT, curveEndMode } from './wrc-curve-end.js';
export { DEFAULT_SHEAR_FACTOR, WRC_SHEAR_CHECK, WRC_SHEAR_CHECK_HELP, WRC_SHEAR_FACTOR_HELP, shearCheckOn, shearFactor } from './wrc-shear-check.js';
export { WRC_MAXIMUM_CURVES, WRC_MAXIMUM_CURVES_HELP, WRC_MAXIMUM_CURVES_TEXT, maximumCurvesMode } from './wrc-maximum-curves.js';

/**
 * A length (mm) or stress (MPa) in the case's display units, for reasons and warnings. `lengthIn(v, 1, input)`
 * is the number ("120.5" or "4.74"); `units(input).length` / `.stress` is its unit. In SI the text is as before.
 */
const lengthIn = (mm, digits, input) => lengthText(mm, digits, unitSystem(input));
const stressIn = (mpa, digits, input) => stressText(mpa, digits, unitSystem(input));
const units = (input) => unitSystem(input);

export const WRC_LOCATIONS = EMP1_WRC537_CYL_LOCATIONS;
export const WRC_BETA_RANGE = Object.freeze({ minimum: 0.05, maximum: 0.5 });
export const WRC_ML_FIGURES = Object.freeze({ circumferential: '1B', longitudinal: '2B' });
export const WRC_GAMMA_GRID = emp1Wrc537CommonTabulatedGammas(
  'ORIGINAL',
  [...EMP1_WRC537_TABLE5_REQUIRED_FIGURES, WRC_ML_FIGURES.circumferential, WRC_ML_FIGURES.longitudinal],
);
export const WRC_COORDINATES = Object.freeze({
  LINEAR_GAMMA: 'Linear in γ: conservative, the default',
  LOG_GAMMA: 'Log γ: best estimate, can be unconservative',
});

// Load units (N, kN, lbf, kip; N·m … ft·kip) and the display units live in wrc-units.js.
export { FORCE_UNITS, MOMENT_UNITS } from './wrc-units.js';

/** Route tiers, most to least authoritative. */
export const WRC_TIER = Object.freeze({
  SOURCE_QUALIFIED: 'SOURCE_QUALIFIED',
  TABULATED_ROW: 'TABULATED_ROW',
  INTERPOLATED: 'INTERPOLATED',
  HELD: 'HELD', // step E5: a curve read at its last plotted point
  BLOCKED: 'BLOCKED',
});

export const WRC_TIER_TEXT = Object.freeze({
  SOURCE_QUALIFIED: 'WRC 537, γ = 5 row: the source-qualified range',
  TABULATED_ROW: 'WRC 537, tabulated γ row. The source does not print the β limit for γ above 5, so 0.05–0.5 is assumed.',
  INTERPOLATED: 'Interpolated γ: engineering judgement, not a WRC rule. Use for screening and review.',
  HELD: WRC_CURVE_END_TEXT,
  BLOCKED: 'Not calculated. See the reasons below.',
});

/** How the shell bending stress from external loads is classified for the code check. */
export const WRC_BENDING_CLASS = Object.freeze({
  Q: 'Secondary Q, PL+Pb+Q ≤ SPS (default)',
  PB: 'Primary Pb, PL+Pb ≤ 1.5S (conservative)',
});

/** 'ROUND' is the nozzle (kept as the stored value, so saved cases still open). */
export const WRC_ATTACHMENT_TYPES = Object.freeze({
  ROUND: 'Nozzle (round, opens the shell)',
  TRUNNION: 'Trunnion (round, closed)',
  RECTANGULAR: 'Rectangular (lug, plate)',
});

export const WRC_TRUNNION_CONSTRUCTION = Object.freeze({
  SOLID: 'Solid bar',
  HOLLOW: 'Pipe (hollow)',
});

export const WRC_TRUNNION_METHOD_TEXT = 'Trunnion: checked as a round attachment of its outside diameter. WRC 537 §4.2.2 has no solid/hollow '
  + 'selector for cylindrical shells, so a solid bar and a pipe of the same diameter give the same shell stress. Only the shell '
  + 'is checked: stresses in the trunnion and its weld are not calculated.';

export const WRC_RECT_METHOD_TEXT = 'Rectangular attachment: WRC 537 §4.2.2 gives each load and stress component its own β '
  + '(equations 28–30 with Table 6 for P; Tables 7 and 8 for Mc and ML), read on the same curves as a round attachment. '
  + 'Shear is Vc/(4·c1·T) and VL/(4·c2·T) (equations 50–51).';

/** Where the shell is checked. Without a pad there is one location; with a pad there are two. */
export const WRC_LOCATION_TEXT = Object.freeze({
  ATTACHMENT: 'At the attachment',
  JUNCTION: 'At the attachment (shell + pad)',
  PAD_EDGE: 'At the pad edge (shell only)',
});

export const WRC_PAD_METHOD_TEXT = 'Reinforcing pad: WRC 537 itself has no pad rule (it lists pad guidance as future work). '
  + 'The shell is checked twice, as PV Elite and similar programs do: at the attachment with the shell and pad '
  + 'thicknesses added, and at the pad edge with the shell alone and the pad (its diameter, or its length and width) as the attachment. '
  + 'This assumes the pad is fully welded and acts with the shell. It is common practice, not a WRC rule.';

export const DEFAULT_CASE = Object.freeze({
  title: 'Nozzle on cylinder',
  // Step E1: 'CYLINDER', 'SPHERE', 'ELLIPSOIDAL_HEAD' or 'TORISPHERICAL_HEAD' (wrc-sphere-calc.js).
  shellType: 'CYLINDER',
  headInsideRadius: '',
  // The radius helper for an ellipsoidal head (ASME VIII-2 4.3.7.1), optional: inside diameter, inside depth, offset.
  headInsideDiameter: '',
  headInsideDepth: '',
  headAttachmentOffset: '',
  shellOutsideDiameter: 1000,
  shellThickness: 12,
  corrosionAllowance: 0,
  attachmentType: 'ROUND',
  trunnionConstruction: 'SOLID',
  attachmentOutsideDiameter: 219.1,
  attachmentThickness: '',
  // The attachment's own corrosion allowance, off that wall (wrc-attachment-wall.js). Blank takes nothing off.
  attachmentCorrosion: '',
  weldLeg: '',
  attachmentLength: '',
  attachmentWidth: '',
  padOutsideDiameter: '',
  padLength: '',
  padWidth: '',
  padThickness: '',
  cylinderLength: 3000,
  attachmentStation: 1500,
  // Display units (wrc-units.js). Lengths stay in mm and stresses in MPa whatever this says.
  units: 'SI',
  forceUnit: 'N',
  momentUnit: 'N·m',
  loads: Object.freeze({ P: -2000, Vc: 500, Vl: -800, Mc: 1500, Ml: -2500, Mt: 1000 }),
  coordinate: 'LINEAR_GAMMA',
  // Step E5: REFUSE (the default) or HOLD, past the plotted end of a curve (wrc-curve-end.js).
  curveEnd: 'REFUSE',
  // AS_ENTERED (each load's sign, the default) or WORST (every direction is tried; wrc-directions.js).
  loadDirections: 'AS_ENTERED',
  // Spheres and heads: REGULAR (the default) or MAXIMUM, the dashed curves of §3.5.2 (wrc-maximum-curves.js).
  maximumCurves: 'REGULAR',
  designPressure: 0,
  // Step E2: THIN (thin-shell membrane, the default) or LAME (thick wall, at each surface).
  pressureStressMethod: 'THIN',
  // Step E3: TYPED (Kn and Kb as typed, the default) or APPENDIX_B (from the fillet radius, WRC 537 Appendix B).
  scfMethod: 'TYPED',
  filletRadius: '',
  Kn: 1,
  Kb: 1,
  allowableS: '',
  allowableSps: '',
  // The nozzle's or trunnion's own allowable: its wall is checked too (wrc-nozzle-wall.js). Blank leaves that out.
  nozzleAllowable: '',
  bendingClass: 'Q',
  // Step E4: the factor on the sustained limits for load cases of type OCCASIONAL (shared by the shell).
  occasionalFactor: 1.2,
  // OFF (the default) or ON: the shear alone against shearFactor·S (wrc-shear-check.js).
  shearCheck: 'OFF',
  shearFactor: 0.6,
});

/** Reference cases, each with independently known answers (see scripts/wrc-calculator-check.mjs). */
export const EXAMPLE_CASES = Object.freeze({
  GAMMA5_ORACLE: Object.freeze({
    title: 'WRC 537 γ = 5 reference case (independent hand calc: Au = 72.67 MPa)',
    shellOutsideDiameter: 220,
    shellThickness: 20,
    corrosionAllowance: 0,
    attachmentOutsideDiameter: 2 * 17.714285714285715,
    cylinderLength: 300,
    attachmentStation: 80,
    forceUnit: 'N',
    momentUnit: 'N·mm',
    loads: Object.freeze({ P: -1000, Vc: 250, Vl: -400, Mc: 500000, Ml: -600000, Mt: 700000 }),
    coordinate: 'LINEAR_GAMMA',
  }),
  CAESAR_GAMMA48: Object.freeze({
    title: 'CAESAR II 2017 WRC benchmark, γ = 48 (governing Du = 1.754 MPa in CAESAR II)',
    shellOutsideDiameter: 1844,
    shellThickness: 19,
    corrosionAllowance: 0,
    attachmentOutsideDiameter: 323.85,
    cylinderLength: 6000,
    attachmentStation: 3000,
    forceUnit: 'N',
    momentUnit: 'N·mm',
    loads: Object.freeze({ P: -161, Vc: -53, Vl: -2109, Mc: 121000, Ml: 33000, Mt: -775000 }),
    coordinate: 'LINEAR_GAMMA',
  }),
  PAD_36IN: Object.freeze({
    title: '36-inch nozzle with reinforcing pad (geometry of the PV Elite WRC 297 reference)',
    shellOutsideDiameter: 2161,
    shellThickness: 25,
    corrosionAllowance: 0,
    attachmentOutsideDiameter: 914.4,
    padOutsideDiameter: 1064.4,
    padThickness: 25,
    cylinderLength: '',
    attachmentStation: '',
    forceUnit: 'N',
    momentUnit: 'N·m',
    loads: Object.freeze({ P: -25926.99, Vc: 22115.01, Vl: 69592.96, Mc: -45209.96, Ml: 78037.98, Mt: 101000.95 }),
    coordinate: 'LINEAR_GAMMA',
    designPressure: 0.5237,
    Kn: 1.2,
    Kb: 1.2,
  }),
  TRUNNION_10IN: Object.freeze({
    title: '10-inch trunnion on a 24-inch pipe',
    shellOutsideDiameter: 610,
    shellThickness: 12.7,
    corrosionAllowance: 0,
    attachmentType: 'TRUNNION',
    trunnionConstruction: 'HOLLOW',
    attachmentOutsideDiameter: 273.1,
    cylinderLength: '',
    attachmentStation: '',
    forceUnit: 'N',
    momentUnit: 'N·m',
    loads: Object.freeze({ P: -15000, Vc: 3000, Vl: -5000, Mc: 2500, Ml: -6000, Mt: 1000 }),
    coordinate: 'LINEAR_GAMMA',
  }),
  LUG_200X100: Object.freeze({
    title: 'Lug footprint 200 mm along × 100 mm around the shell',
    shellOutsideDiameter: 1500,
    shellThickness: 12,
    corrosionAllowance: 0,
    attachmentType: 'RECTANGULAR',
    attachmentLength: 200,
    attachmentWidth: 100,
    cylinderLength: 4000,
    attachmentStation: 2000,
    forceUnit: 'N',
    momentUnit: 'N·m',
    loads: Object.freeze({ P: -5000, Vc: 1000, Vl: -3000, Mc: 1000, Ml: -4000, Mt: 0 }),
    coordinate: 'LINEAR_GAMMA',
  }),
  // Step E1 (WRC 537 section 3). On a sphere the boxes Vc, Vl, Mc, Ml hold V2, V1, M1, M2.
  SPHERE_NOZZLE: Object.freeze({
    title: 'Nozzle on a sphere: γ = 15, τ = 2, read on charts SP-6 and SM-6',
    shellType: 'SPHERE',
    shellOutsideDiameter: 2040,
    shellThickness: 20,
    corrosionAllowance: 0,
    attachmentType: 'ROUND',
    attachmentOutsideDiameter: 310,
    attachmentThickness: 10,
    cylinderLength: '',
    attachmentStation: '',
    forceUnit: 'N',
    momentUnit: 'N·m',
    loads: Object.freeze({ P: -15000, Vc: 3000, Vl: -2000, Mc: 4000, Ml: -6000, Mt: 2000 }),
    coordinate: 'LINEAR_GAMMA',
  }),
  HEAD_TRUNNION: Object.freeze({
    title: 'Solid trunnion on an ellipsoidal head (radius at the attachment 1800 mm)',
    shellType: 'ELLIPSOIDAL_HEAD',
    headInsideRadius: 1800,
    shellOutsideDiameter: 2032,
    shellThickness: 16,
    corrosionAllowance: 0,
    attachmentType: 'TRUNNION',
    trunnionConstruction: 'SOLID',
    attachmentOutsideDiameter: 168.3,
    cylinderLength: '',
    attachmentStation: '',
    forceUnit: 'N',
    momentUnit: 'N·m',
    loads: Object.freeze({ P: 8000, Vc: -1500, Vl: 1000, Mc: -2500, Ml: 3500, Mt: 800 }),
    coordinate: 'LINEAR_GAMMA',
  }),
});

export function isRectangular(input) { return input?.attachmentType === 'RECTANGULAR'; }
export function isTrunnion(input) { return input?.attachmentType === 'TRUNNION'; }

const LOAD_KEYS = Object.freeze(['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt']);
const FORCE_KEYS = new Set(['P', 'Vc', 'Vl']);

/** Derived geometry, available even when the stress calculation is blocked. */
export function deriveWrcGeometry(input) {
  if (isSphereShell(input)) return deriveSphereGeometry(input);
  const OD = num(input.shellOutsideDiameter);
  const tn = num(input.shellThickness);
  const ca = num(input.corrosionAllowance ?? 0);
  const T = tn - ca; // corroded wall
  const Rm = (OD - T) / 2; // mean radius of the corroded wall (bore grows by CA)
  const gamma = Rm / T;
  const L = num(input.cylinderLength);
  const x = num(input.attachmentStation);
  const endDistance = Number.isFinite(L) && Number.isFinite(x) ? Math.min(x, L - x) : NaN;
  if (isRectangular(input)) {
    // WRC 537 (28): c1 half-length around the shell, c2 half-length along it.
    const c1 = num(input.attachmentWidth) / 2;
    const c2 = num(input.attachmentLength) / 2;
    const beta1 = c1 / Rm;
    const beta2 = c2 / Rm;
    return { rectangular: true, OD, tn, ca, T, Rm, c1, c2, beta1, beta2, ratio: beta1 / beta2, r0: NaN, gamma, beta: NaN, L, x, endDistance };
  }
  const r0 = num(input.attachmentOutsideDiameter) / 2;
  const beta = 0.875 * r0 / Rm;
  return { rectangular: false, OD, tn, ca, T, Rm, r0, gamma, beta, L, x, endDistance };
}

/** Convert user-unit loads to N and N·mm. */
export function loadsToBase(input) {
  const f = FORCE_UNITS[input.forceUnit] ?? NaN;
  const m = MOMENT_UNITS[input.momentUnit] ?? NaN;
  return Object.fromEntries(LOAD_KEYS.map((k) => [k, num(input.loads?.[k] ?? 0) * (FORCE_KEYS.has(k) ? f : m)]));
}

/** Classify γ against the tabulated grid. */
export function classifyGamma(gamma) {
  const grid = WRC_GAMMA_GRID;
  const exact = grid.find((g) => Math.abs(g - gamma) <= 1e-9 * Math.max(1, g));
  if (exact === 5) return { tier: WRC_TIER.SOURCE_QUALIFIED, exact };
  if (exact !== undefined) return { tier: WRC_TIER.TABULATED_ROW, exact };
  if (gamma < grid[0] || gamma > grid[grid.length - 1]) return { tier: WRC_TIER.BLOCKED };
  const i = grid.findIndex((g) => g > gamma);
  return { tier: WRC_TIER.INTERPOLATED, lower: grid[i - 1], upper: grid[i] };
}

/**
 * Run the calculation for one shell location. Never throws for engineering-range problems: those come back as
 * `blocked` reasons in plain language, each with a suggested fix.
 *
 * With `loadDirections: 'WORST'` the result is that of the sign combination of the loads that governs
 * (wrc-directions.js): `loadsBase` are the loads of that combination, `input` stays as entered, and `directions` and a
 * note say which loads were reversed. A combination that cannot be calculated blocks the result.
 */
export function calculateWrc537(input) {
  const entered = calculateWrc537One(input);
  if (loadDirectionsMode(input) !== 'WORST' || !entered.ok) return entered;
  const directions = worstDirections(entered);
  const r = directions.reversed.length ? calculateWrc537One({ ...input, loads: turnedLoads(input.loads, directions.signs) }) : entered;
  if (!r.ok) return { ...r, input: entered.input };
  const note = directionsNote(directions, r.loadsBase, {
    names: isSphereShell(input) ? WRC_SPHERE_LOAD_NAMES : {},
    stress: (mpa) => `${stressIn(mpa, 2, input)} ${units(input).stress}`,
  });
  return { ...r, input: entered.input, directions, warnings: [note, ...r.warnings] };
}

/** One shell location with the loads as entered. */
function calculateWrc537One(input) {
  if (isSphereShell(input)) return calculateWrc537Sphere(input);
  const geometry = deriveWrcGeometry(input);
  const loads = loadsToBase(input);
  const reasons = [];
  const warnings = [];
  const g = geometry;

  // Input sanity
  const sizeFields = g.rectangular
    ? [['c2', 'Attachment length along the shell'], ['c1', 'Attachment width around the shell']]
    : [['r0', 'Attachment outside diameter']];
  for (const [key, label] of [['OD', 'Shell outside diameter'], ['tn', 'Shell thickness'], ...sizeFields]) {
    if (!(g[key] > 0)) reasons.push(reason('INPUT', `${label} must be a positive number.`));
  }
  if (!(g.ca >= 0)) reasons.push(reason('INPUT', 'Corrosion allowance must be zero or positive.'));
  if (g.tn > 0 && g.ca >= g.tn) reasons.push(reason('INPUT', 'Corrosion allowance must be less than the shell thickness.'));
  if (g.T > 0 && g.OD > 0 && 2 * g.T >= g.OD) reasons.push(reason('INPUT', 'The wall is thicker than the radius: check the diameter and thickness.'));
  for (const k of LOAD_KEYS) {
    if (!Number.isFinite(loads[k])) reasons.push(reason('INPUT', `Load ${k} must be a number (use 0 if none).`));
  }
  if (!FORCE_UNITS[input.forceUnit] || !MOMENT_UNITS[input.momentUnit]) reasons.push(reason('INPUT', 'Choose force and moment units.'));
  const coordinate = WRC_COORDINATES[input.coordinate] ? input.coordinate : 'LINEAR_GAMMA';
  // Kn and Kb (step E3): typed, or from the fillet radius on this location's wall (Appendix B).
  const scf = resolveScf(input, g.T);
  const { Kn, Kb } = scf;
  const pressure = numOr(input.designPressure, 0);
  for (const text of scf.reasons) reasons.push(reason('INPUT', text, 'Enter the fillet radius between the attachment and the shell, or choose typed values.'));
  if (!Number.isFinite(pressure)) reasons.push(reason('INPUT', 'Design pressure must be a number (use 0 if none).'));
  const kProblem = occasionalFactorProblem(input);
  if (kProblem) reasons.push(reason('INPUT', kProblem, 'Enter the occasional factor under Allowables (1.2 is the usual value).'));
  const shearProblem = shearFactorProblem(input);
  if (shearProblem) reasons.push(reason('INPUT', shearProblem, 'Enter the shear limit factor under Allowables (0.6 to 0.8 is usual).'));

  // Step E5: past the end of a curve, refuse (the default) or read the curve at its last plotted point.
  // `read` is the geometry the curves are read at: γ held within the rows; β is held where it is read.
  const hold = curveEndMode(input) === 'HOLD';
  const held = [];
  let read = g;
  let gammaClass = { tier: WRC_TIER.BLOCKED };
  if (!reasons.length) {
    gammaClass = classifyGamma(g.gamma);
    if (gammaClass.tier === WRC_TIER.BLOCKED && hold && g.gamma > 0) {
      const range = [WRC_GAMMA_GRID[0], WRC_GAMMA_GRID.at(-1)];
      read = { ...g, gamma: holdWithin(g.gamma, range) };
      held.push({ quantity: 'γ', name: 'γ = Rm/T', value: g.gamma, heldAt: read.gamma, range, curves: `every curve${g.rectangular ? ' and Table 7/8 factor' : ''}` });
      gammaClass = classifyGamma(read.gamma);
    }
    if (gammaClass.tier === WRC_TIER.BLOCKED) {
      reasons.push(reason('GAMMA',
        `γ = Rm/T = ${fmt(g.gamma, 1)} is outside the WRC 537 curves (γ ${WRC_GAMMA_GRID[0]} to ${WRC_GAMMA_GRID.at(-1)}).`,
        g.gamma < WRC_GAMMA_GRID[0]
          ? 'The shell is too thick for WRC 537. Use FE (LAFEA) instead.'
          : 'The shell is too thin for WRC 537. Use FE (LAFEA) instead.'));
    }
    if (g.rectangular) {
      reasons.push(...rectangularRangeReasons(read, loads, input.coordinate === 'LOG_GAMMA' ? 'LOG_GAMMA' : 'LINEAR_GAMMA', gammaClass, input, hold ? held : null));
    } else if (!(g.beta >= WRC_BETA_RANGE.minimum && g.beta <= WRC_BETA_RANGE.maximum) && hold && g.beta > 0) {
      const range = [WRC_BETA_RANGE.minimum, WRC_BETA_RANGE.maximum];
      held.push({ quantity: 'β', name: 'β = 0.875·r0/Rm', value: g.beta, heldAt: holdWithin(g.beta, range), range, curves: 'every Table 5 curve' });
    } else if (!(g.beta >= WRC_BETA_RANGE.minimum && g.beta <= WRC_BETA_RANGE.maximum)) {
      const lowHigh = g.beta < WRC_BETA_RANGE.minimum ? 'small' : 'large';
      reasons.push(reason('BETA',
        `β = 0.875·r0/Rm = ${fmt(g.beta, 3)} is outside 0.05–0.5: the attachment is too ${lowHigh} for this shell.`,
        `Attachment OD must lie between ${lengthIn(2 * WRC_BETA_RANGE.minimum * g.Rm / 0.875, 1, input)} and ${lengthIn(2 * WRC_BETA_RANGE.maximum * g.Rm / 0.875, 1, input)} ${units(input).length} for this shell.`));
    }
    // WRC 537 §4.5.2 cylinder-length rules (only checked when a length is given)
    const hasLength = Number.isFinite(g.L) && g.L > 0;
    if (hasLength) {
      if (!(g.x >= 0 && g.x <= g.L)) {
        reasons.push(reason('LENGTH', 'The attachment position must lie between 0 and the cylinder length.'));
      } else {
        if (loads.P !== 0 && g.L < g.Rm) {
          reasons.push(reason('LENGTH',
            `Cylinder length ${lengthIn(g.L, 0, input)} ${units(input).length} is less than Rm = ${lengthIn(g.Rm, 1, input)} ${units(input).length}, so WRC 537 §4.5.2 does not allow a radial load P.`,
            'Use a longer cylinder (the distance between stiffeners or heads), or set P = 0.'));
        }
        if ((loads.Mc !== 0 || loads.Ml !== 0) && g.endDistance < 0.5 * g.Rm) {
          reasons.push(reason('LENGTH',
            `The attachment is ${lengthIn(g.endDistance, 0, input)} ${units(input).length} from the nearest cylinder end, which is under 0.5·Rm = ${lengthIn(0.5 * g.Rm, 1, input)} ${units(input).length}. WRC 537 §4.5.2 does not allow Mc or Ml there.`,
            'Move the attachment further from the end, or use FE (LAFEA).'));
        }
      }
    } else {
      warnings.push('No cylinder length was given, so the §4.5.2 length and end-distance limits were not checked.');
    }
  }

  const base = { input: structuredCloneSafe(input), geometry, loadsBase: loads, coordinate, gammaClass };
  if (reasons.length) {
    return { ...base, ok: false, tier: WRC_TIER.BLOCKED, reasons, warnings };
  }

  let evaluated;
  try {
    evaluated = g.rectangular ? evaluateRectangular(read, loads, coordinate, Kn, Kb, null, hold) : evaluateRound(read, loads, coordinate, Kn, Kb, hold);
  } catch (error) {
    return { ...base, ok: false, tier: WRC_TIER.BLOCKED, reasons: [explainCoreError(error)], warnings };
  }
  // Pressure stress (step E2): the thin-shell membrane stress at both surfaces (the default), or Lamé at each surface.
  const method = pressureMethod(input);
  const pressureStress = wrcPressureStress({ pressure, Rm: g.Rm, T: g.T, method });
  const rows = buildRows(evaluated, pressureStress, pressure);
  const governing = rows.reduce((best, row) => (row.stressIntensity > best.stressIntensity ? row : best), rows[0]);
  let factorSpread = null;
  if (isTrunnion(input)) {
    warnings.push(WRC_TRUNNION_METHOD_TEXT);
    if (input.trunnionConstruction === 'HOLLOW') {
      warnings.push('Hollow trunnion: treated as rigid at the shell, like every WRC 537 cylinder case. A large, thin-walled trunnion pipe is more flexible than that, which these curves do not model.');
    }
  }
  if (g.rectangular) {
    warnings.push(...rectangularWarnings(evaluated.rectangular, loads));
    factorSpread = rectangularFactorSpread({ g: read, loads, coordinate, Kn, Kb, pressureStress, pressure, governing, hold });
    if (factorSpread?.wide) {
      warnings.push(`The Table 7/8 interpolation matters for this attachment: with the nearest printed rows instead, the governing stress ranges `
        + `${stressIn(factorSpread.low, 2, input)}–${stressIn(factorSpread.high, 2, input)} ${units(input).stress} (${fmt(100 * factorSpread.width, 1)}% of ${stressIn(governing.stressIntensity, 2, input)}). Check it by FE or a benchmark.`);
    }
  }
  if (pressure !== 0) {
    const su = units(input).stress;
    const added = method === 'LAME'
      ? `Pressure ${stressIn(pressure, 3, input)} ${su} adds the thick-wall (Lamé) stress at each surface: hoop ${stressIn(pressureStress.outside.circumferential, 2, input)} ${su} at the outside points (Au, Bu, Cu, Du) and ${stressIn(pressureStress.inside.circumferential, 2, input)} ${su} at the inside points (Al, Bl, Cl, Dl); longitudinal ${stressIn(pressureStress.outside.longitudinal, 2, input)} ${su} (closed ends). `
        + `The radial stress, −p = ${stressIn(-pressure, 2, input)} ${su} at the inside surface and 0 outside, is not added to the stress intensity. `
        + `PL and Pm still use the thin-shell membrane stress p·Rm/T = ${stressIn(pressureStress.circumferential, 2, input)} ${su}. `
      : `Pressure ${stressIn(pressure, 3, input)} ${su} adds thin-shell membrane stress p·Rm/T = ${stressIn(pressureStress.circumferential, 2, input)} ${su} (hoop) and p·Rm/2T = ${stressIn(pressureStress.longitudinal, 2, input)} ${su} (longitudinal) at every point. `;
    warnings.push(added
      + (isTrunnion(input)
        ? 'This is common practice, not part of WRC 537. A trunnion does not open the shell, so there is no opening-edge pressure stress; the local stress from the trunnion restraining the shell\'s pressure growth is not included.'
        : isRectangular(input)
          ? 'This is common practice, not part of WRC 537. The local stress from the attachment restraining the shell\'s pressure growth is not included.'
          : 'This is common practice, not part of WRC 537. The extra pressure stress at the edge of the opening is not included: check it with the code nozzle rules or FE.'));
  }
  warnings.push(...scfWarnings(scf, { fmt, len: (mm, d) => lengthIn(mm, d, input), lengthUnit: units(input).length }));
  const codeCheck = buildCodeCheck(rows, governing, { pressure, g, input, shear: evaluated.components.shear });
  warnings.push(...shearNote(codeCheck, (mpa) => `${stressIn(mpa, 2, input)} ${units(input).stress}`));
  if (gammaClass.tier === WRC_TIER.INTERPOLATED) {
    warnings.push(`γ ${fmt(g.gamma, 2)} lies between tabulated rows γ = ${gammaClass.lower} and ${gammaClass.upper}. `
      + `Curve values were blended (${coordinate === 'LINEAR_GAMMA' ? 'linear in γ' : 'log γ'}).`);
  }
  if (gammaClass.tier !== WRC_TIER.SOURCE_QUALIFIED) {
    warnings.push('The β limit of 0.05–0.5 is printed in WRC 537 only for γ = 5. Here it is an assumed limit.');
  }
  warnings.unshift(...heldWarnings(held, fmt));
  return {
    ...base,
    ok: true,
    tier: held.length ? WRC_TIER.HELD : gammaClass.tier,
    ...(held.length ? { held } : {}),
    reasons: [],
    warnings,
    ordinates: evaluated.ordinates,
    provenance: evaluated.provenance,
    scale: evaluated.scale,
    components: evaluated.components,
    rectangular: evaluated.rectangular ?? null,
    factorSpread,
    rows,
    governing,
    pressureStress,
    stressConcentration: { Kn, Kb, method: scf.method, appendixB: scf.appendixB },
    codeCheck,
    policy: { coordinate, interpolationPolicy: EMP1_WRC537_GAMMA_INTERPOLATION_POLICY.basis },
  };
}

/**
 * The 8 result rows: load stresses plus the pressure stress of each point's surface (step E2), total and
 * membrane-only (PL) Tresca. The membrane-only value always uses the thin-shell membrane stress.
 */
function buildRows(evaluated, pressureStress, pressure) {
  const s = evaluated.stresses;
  const c = evaluated.components;
  return WRC_LOCATIONS.map((location, i) => {
    const surface = pressureAt(pressureStress, location);
    const circumferential = s.circumferential[i] + surface.circumferential;
    const longitudinal = s.longitudinal[i] + surface.longitudinal;
    const membraneCirc = c.circumferential.Pmem[i] + c.circumferential.Mcmem[i] + c.circumferential.Mlmem[i] + pressureStress.circumferential;
    const membraneLong = c.longitudinal.Pmem[i] + c.longitudinal.Mcmem[i] + c.longitudinal.Mlmem[i] + pressureStress.longitudinal;
    return {
      location,
      circumferential,
      longitudinal,
      shear: s.shear[i],
      stressIntensity: pressure === 0 ? s.stressIntensity[i] : tresca(circumferential, longitudinal, s.shear[i]),
      membraneIntensity: tresca(membraneCirc, membraneLong, s.shear[i]),
    };
  });
}

/** A spread wider than this share of the governing stress is flagged in the warnings. */
export const WRC_FACTOR_SPREAD_FLAG = 0.10;

/**
 * Interpolation spread of a rectangular attachment (roadmap PL-01). When a Table 7/8 factor used by a
 * non-zero load is interpolated, the attachment is run again with the printed rows on each side of each
 * bracket instead: (lower or upper β1/β2 row) × (lower or upper γ row), up to four corner runs. The curves are
 * read exactly as in the main run; only the factors change. Returns null when no factor is interpolated.
 * The corners show how much the judgement matters; they are not a proven bound.
 */
function rectangularFactorSpread({ g, loads, coordinate, Kn, Kb, pressureStress, pressure, governing, hold = false }) {
  const isUsed = (t) => t.load !== 'P' && loads[t.load] !== 0;
  const baseTerms = rectangularTerms({ beta1: g.beta1, beta2: g.beta2, gamma: g.gamma, coordinate }).terms;
  const used = ['circ', 'long'].flatMap((f) => Object.values(baseTerms[f])).filter(isUsed);
  if (!used.some((t) => t.factorInterpolated)) return null;
  const corners = [];
  const seen = new Set();
  for (const ratio of ['lo', 'hi']) {
    for (const gammaSide of ['lo', 'hi']) {
      const pick = { ratio, gamma: gammaSide };
      const terms = rectangularTerms({ beta1: g.beta1, beta2: g.beta2, gamma: g.gamma, coordinate, pick }).terms;
      const usedTerms = ['circ', 'long'].flatMap((f) => Object.values(terms[f])).filter(isUsed);
      const signature = usedTerms.map((t) => `${t.factor}|${t.beta}`).join(';');
      if (seen.has(signature)) continue; // an exact dimension makes two picks identical
      seen.add(signature);
      const outside = !hold && usedTerms.find((t) => !(t.beta >= WRC_BETA_RANGE.minimum && t.beta <= WRC_BETA_RANGE.maximum));
      if (outside) {
        corners.push({ pick, skipped: `${outside.load} ${outside.component} β = ${fmt(outside.beta, 3)} is outside 0.05–0.5` });
        continue;
      }
      try {
        const rows = buildRows(evaluateRectangular(g, loads, coordinate, Kn, Kb, pick, hold), pressureStress, pressure);
        const gov = rows.reduce((best, row) => (row.stressIntensity > best.stressIntensity ? row : best), rows[0]);
        corners.push({ pick, stressIntensity: gov.stressIntensity, location: gov.location });
      } catch (error) {
        corners.push({ pick, skipped: explainCoreError(error).text });
      }
    }
  }
  const values = corners.filter((c) => !c.skipped).map((c) => c.stressIntensity);
  if (!values.length) return { corners, low: NaN, high: NaN, width: NaN, wide: false };
  const low = Math.min(governing.stressIntensity, ...values);
  const high = Math.max(governing.stressIntensity, ...values);
  const width = (high - low) / governing.stressIntensity;
  return { corners, low, high, width, wide: width > WRC_FACTOR_SPREAD_FLAG };
}

/** Round attachment: one β for every curve, WRC 537 Table 5. */
function evaluateRound(g, loads, coordinate, Kn, Kb, hold = false) {
  const ordinateSet = buildEmp1Wrc537InterpolatedTable5Ordinates({
    variant: 'ORIGINAL',
    gamma: g.gamma,
    // Step E5: with the hold, the curves are read at β held within 0.05–0.5; the stress formula keeps the real β.
    beta: hold ? holdWithin(g.beta, [WRC_BETA_RANGE.minimum, WRC_BETA_RANGE.maximum]) : g.beta,
    coordinate,
    betaDomain: { basis: 'OWNER_DECLARED', ...WRC_BETA_RANGE },
    longitudinalMomentFigures: WRC_ML_FIGURES,
  });
  const table5 = evaluateEmp1Wrc537CylindricalTable5({
    geometry: { meanRadius: g.Rm, shellThickness: g.T, attachmentRadius: g.r0, beta: g.beta },
    stressConcentration: { Kn, Kb },
    loads,
    curveOrdinates: ordinateSet.ordinates,
  });
  return { ordinates: ordinateSet.ordinates, provenance: ordinateSet.provenance, scale: table5.scale, components: table5.components, stresses: table5.stresses };
}

/** The figure for each Table 5 term: the same map as buildEmp1Wrc537InterpolatedTable5Ordinates, ML bending 1B/2B. */
const TABLE5_FIGURES = Object.freeze({
  circ: Object.freeze({ Pmem_AB: '4C', Pmem_CD: '3C', Pbend_AB: '2C-1', Pbend_CD: '1C', Mcmem: '3A', Mcbend: '1A', Mlmem: '3B', Mlbend: WRC_ML_FIGURES.circumferential }),
  long: Object.freeze({ Pmem_AB: '3C', Pmem_CD: '4C', Pbend_AB: '1C-1', Pbend_CD: '2C', Mcmem: '4A', Mcbend: '2A', Mlmem: '4B', Mlbend: WRC_ML_FIGURES.longitudinal }),
});
const TABLE5_ALL_FIGURES = Object.freeze([...EMP1_WRC537_TABLE5_REQUIRED_FIGURES, WRC_ML_FIGURES.circumferential, WRC_ML_FIGURES.longitudinal]);
const ZERO_LOADS = Object.freeze({ P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 });

/**
 * Rectangular attachment: each term is read at its own β (wrc537-rectangular.js) and scaled by its own
 * β in the stress formula. The verified Table 5 evaluator is reused for the signs and the superposition:
 * it is called with β = 1, so each moment ordinate passed in is (curve value × C) / β_term, which gives
 * σ = value · C · M / (Rm² β_term T) for membrane and 6 · value · M / (Rm β_term T²) for bending.
 * Shear (50–51) is evaluated through the same core with an equivalent radius: π·r·T = 4·c·T.
 */
function evaluateRectangular(g, loads, coordinate, Kn, Kb, pick = null, hold = false) {
  const rect = rectangularTerms({ beta1: g.beta1, beta2: g.beta2, gamma: g.gamma, coordinate, pick });
  const ordinates = { circ: {}, long: {} };
  const provenance = { circ: {}, long: {} };
  const raw = { circ: {}, long: {} };
  for (const family of ['circ', 'long']) {
    for (const [key, figure] of Object.entries(TABLE5_FIGURES[family])) {
      const term = rect.terms[family][key];
      if (loads[term.load] === 0) {
        ordinates[family][key] = 0;
        provenance[family][key] = { figure, y: 0, interpolationUsed: false, unused: true, ...termInfo(term) };
        continue;
      }
      // Step E5: with the hold, the curve is read at the term's β held within 0.05–0.5; the formula keeps the real β.
      const readBeta = hold ? holdWithin(term.beta, [WRC_BETA_RANGE.minimum, WRC_BETA_RANGE.maximum]) : term.beta;
      const ev = evaluateEmp1Wrc537InterpolatedOrdinate({
        figure, variant: 'ORIGINAL', gamma: g.gamma, beta: readBeta, coordinate,
        betaDomain: { basis: 'OWNER_DECLARED', ...WRC_BETA_RANGE }, figures: TABLE5_ALL_FIGURES,
      });
      const magnitude = Math.abs(ev.y) * term.factor;
      ordinates[family][key] = term.load === 'P' ? magnitude : magnitude / term.beta;
      provenance[family][key] = { figure: ev.figure, y: ev.y, interpolationUsed: ev.interpolationUsed, unused: false, ...termInfo(term), ...(readBeta !== term.beta ? { heldAt: readBeta } : {}) };
      raw[family][key] = ev;
    }
  }
  // Same fail-closed rule as the round route: a curve that changes sign between the γ rows, while carrying a
  // material share of its family, could cancel towards zero.
  for (const family of ['circ', 'long']) {
    const evs = Object.entries(raw[family]);
    const familyMaximum = Math.max(0, ...evs.map(([, ev]) => Math.abs(ev.y)));
    const material = evs.filter(([, ev]) => ev.signChange?.signChange
      && classifyEmp1Wrc537BracketSignChange(ev.bracketOrdinates.lowerY, ev.bracketOrdinates.upperY, familyMaximum).material === true);
    if (material.length) {
      const error = new Error(`EMP1_WRC537_GAMMA_INTERP_MATERIAL_SIGN_CHANGE_ACROSS_BRACKET:${material.map(([k]) => `${family}.${k}`).join(',')}`);
      error.code = error.message;
      throw error;
    }
  }
  const core = (attachmentRadius, coreLoads) => evaluateEmp1Wrc537CylindricalTable5({
    geometry: { meanRadius: g.Rm, shellThickness: g.T, attachmentRadius, beta: 1 },
    stressConcentration: { Kn, Kb },
    loads: coreLoads,
    curveOrdinates: ordinates,
  });
  const normal = core(1, { ...loads, Vc: 0, Vl: 0, Mt: 0 });
  const vc = core(4 * g.c1 / Math.PI, { ...ZERO_LOADS, Vc: loads.Vc }).components.shear.Vc; // τ = Vc/(4·c1·T), eq. 50
  const vl = core(4 * g.c2 / Math.PI, { ...ZERO_LOADS, Vl: loads.Vl }).components.shear.Vl; // τ = VL/(4·c2·T), eq. 51
  const mt = WRC_LOCATIONS.map(() => 0); // blocked before this point unless Mt = 0
  const shear = WRC_LOCATIONS.map((_, i) => vc[i] + vl[i]);
  const { circumferential, longitudinal } = normal.stresses;
  return {
    ordinates,
    provenance,
    scale: { vcShear: Math.abs(loads.Vc) / (4 * g.c1 * g.T), vlShear: Math.abs(loads.Vl) / (4 * g.c2 * g.T), note: 'Moment terms use each term\'s own β; see provenance.' },
    components: { circumferential: normal.components.circumferential, longitudinal: normal.components.longitudinal, shear: { Vc: vc, Vl: vl, Mt: mt } },
    stresses: {
      circumferential,
      longitudinal,
      shear,
      stressIntensity: WRC_LOCATIONS.map((_, i) => tresca(circumferential[i], longitudinal[i], shear[i])),
    },
    rectangular: { ratio: rect.ratio, beta1: g.beta1, beta2: g.beta2, terms: rect.terms },
  };
}

function termInfo(term) {
  return {
    load: term.load, component: term.component, beta: term.beta, factor: term.factor, tableFactor: term.tableFactor ?? null, basis: term.basis,
    factorApproximate: Boolean(term.factorApproximate), factorInterpolated: Boolean(term.factorInterpolated),
  };
}

/**
 * Blocking rules for a rectangular attachment that WRC 537 states (§4.2.2, §4.3.4, Tables 6–8).
 * Each is marked `feRoute`: the shell-FE model has no such limit, so it can answer these cases alone.
 */
function rectangularRangeReasons(g, loads, coordinate, gammaClass, input = {}, held = null) {
  const out = [];
  const push = (r) => out.push({ ...r, feRoute: true });
  const range = WRC537_RECT_RATIO_RANGE;
  if (loads.Mt !== 0) {
    push(reason('TORSION',
      'WRC 537 §4.3.4 gives no method for torsion Mt on a rectangular attachment ("acceptable methods of analyzing this situation are not available").',
      'Check the torsion by FE (LAFEA) or test, as the bulletin says. Run the other loads here with Mt = 0 only if you assess the torsion separately.'));
  }
  if (!(g.ratio >= range.minimum - 1e-12 && g.ratio <= range.maximum + 1e-12)) {
    push(reason('RATIO',
      `The footprint shape β1/β2 = c1/c2 = ${fmt(g.ratio, 3)} is outside 0.25–4, where WRC 537 Tables 6–8 hold. A thin plate welded straight to the shell is usually outside it.`,
      `Width around the shell must be between ${lengthIn(range.minimum * 2 * g.c2, 1, input)} and ${lengthIn(range.maximum * 2 * g.c2, 1, input)} ${units(input).length} for this length. Otherwise use FE (LAFEA). A pad does not help here: at the lug the footprint is still the plate.`));
    return out;
  }
  if (gammaClass.tier === WRC_TIER.BLOCKED) return out;
  const square = Math.abs(g.ratio - 1) <= 1e-9;
  if (!square && (loads.Mc !== 0 || loads.Ml !== 0) && g.gamma < 15 - 1e-9) {
    push(reason('GAMMA',
      `γ = ${fmt(g.gamma, 1)}: WRC 537 Tables 7 and 8 (the Mc and ML factors for a non-square attachment) start at γ = 15.`,
      'Use FE (LAFEA), or a square footprint, for Mc or ML on this shell.'));
    return out;
  }
  const rect = rectangularTerms({ beta1: g.beta1, beta2: g.beta2, gamma: g.gamma, coordinate });
  const outside = [];
  for (const family of ['circ', 'long']) {
    for (const [key, term] of Object.entries(rect.terms[family])) {
      if (loads[term.load] === 0) continue;
      if (!(term.beta >= WRC_BETA_RANGE.minimum && term.beta <= WRC_BETA_RANGE.maximum)) outside.push({ key, term });
    }
  }
  if (outside.length && held) {
    // Step E5: each term past 0.05–0.5 is read at the end of its curve instead.
    const range = [WRC_BETA_RANGE.minimum, WRC_BETA_RANGE.maximum];
    const seen = new Set();
    for (const { term } of outside) {
      const name = `${term.load} ${term.component} β`;
      if (seen.has(`${name}|${term.beta}`)) continue;
      seen.add(`${name}|${term.beta}`);
      held.push({ quantity: 'β', name, value: term.beta, heldAt: holdWithin(term.beta, range), range, curves: `the ${term.load} ${term.component} curve` });
    }
  } else if (outside.length) {
    const worst = outside.reduce((a, b) => (Math.abs(Math.log(b.term.beta / 0.2)) > Math.abs(Math.log(a.term.beta / 0.2)) ? b : a));
    const lowHigh = worst.term.beta < WRC_BETA_RANGE.minimum ? 'small' : 'large';
    const list = [...new Set(outside.map((o) => `${o.term.load} ${o.term.component} β = ${fmt(o.term.beta, 3)}`))].join('; ');
    push(reason('BETA',
      `The equivalent β for some terms is outside the curves' 0.05–0.5: ${list}. The footprint is too ${lowHigh} for this shell.`,
      'Change the footprint size, or use FE (LAFEA).'));
  }
  return out;
}

function rectangularWarnings(rect, loads) {
  const used = ['circ', 'long'].flatMap((f) => Object.values(rect.terms[f])).filter((t) => loads[t.load] !== 0);
  const out = [WRC_RECT_METHOD_TEXT];
  const moments = used.filter((t) => t.load !== 'P');
  if (moments.some((t) => t.factorInterpolated)) {
    out.push(`Table 7/8 factors for β1/β2 = ${fmt(rect.ratio, 3)} were interpolated between the printed rows (in γ, and in log β1/β2 with factor 1 for a square). This is engineering judgement, not a WRC rule.`);
  }
  if (moments.some((t) => t.factorApproximate)) {
    out.push('Some Table 7/8 factors used are printed in parentheses in WRC 537: "determined by an approximate solution".');
  }
  out.push('Radial-load K factors (Table 6) are applied per stress component (Nφ, Nx, Mφ, Mx) at every point. Table 6 is stated to hold approximately for 4 ≥ β1/β2 ≥ 0.25.');
  return out;
}

/**
 * Code check against user-entered allowables, using the ASME VIII-2 Part 5 stress categories:
 *  - Pm      (pressure hoop membrane, thin shell)     <= S
 *  - PL      (membrane at the attachment, all points) <= 1.5 S
 *  - PL+Pb+Q (total, all points)                      <= SPS (default 3 S), when load bending is Q
 *  - PL+Pb   (total, all points)                      <= 1.5 S, when load bending is treated as primary
 * Returns null when no allowable S has been entered.
 */
function buildCodeCheck(rows, governing, { pressure, g, input, shear }) {
  const S = num(input.allowableS);
  if (!(S > 0)) return null;
  const SpsIn = num(input.allowableSps);
  const Sps = SpsIn > 0 ? SpsIn : 3 * S;
  const bendingClass = WRC_BENDING_CLASS[input.bendingClass] ? input.bendingClass : 'Q';
  const membrane = rows.reduce((best, row) => (row.membraneIntensity > best.membraneIntensity ? row : best), rows[0]);
  // Step E4: the load type of this case picks the limits; with none they are the ones above.
  const loadType = loadTypeOf(input);
  const k = occasionalFactor(input);
  const byTable = Boolean(input.atPadEdge) && padEdgeByTable(input) && (loadType === 'SUSTAINED' || loadType === 'OCCASIONAL');
  const items = withShearItem(codeCheckItems({
    S, Sps, SpsIn, bendingClass, membrane, governing, type: loadType, k, byTable,
    pm: Math.abs(pressure) * g.Rm / g.T, pmLabel: 'Pm, general primary membrane (pressure only)',
  }), { input, shear, rectangular: g.rectangular, S, loadType, k });
  const worst = items.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  return { S, Sps, bendingClass, items, pass: items.every((i) => i.pass), worst, ...(loadType ? { loadType, k } : {}), ...(byTable ? { byTable } : {}) };
}

/** Pad fields for the attachment type: a round pad for a round attachment, a rectangular pad for a rectangular one. */
function padFields(input) {
  return isRectangular(input) ? [input.padLength, input.padWidth, input.padThickness] : [input.padOutsideDiameter, input.padThickness];
}

/** True when any pad field holds a non-zero value. Blank or 0 in all of them means no pad. */
export function hasPad(input) {
  return padFields(input).some((v) => !(v === '' || v == null || Number(v) === 0));
}

/**
 * The shell locations to check, each as an equivalent plain WRC 537 input.
 *  - no pad:   ATTACHMENT, the input itself.
 *  - with pad: JUNCTION, the wall thickened by the pad on the outside (OD + 2·tp, t + tp), round attachment as given;
 *              PAD_EDGE, the shell alone with the pad diameter as the attachment.
 * Corrosion stays on the inside of the shell, so the junction wall is T = t − CA + tp and
 * Rm = (OD − T + tp)/2: the mean radius of the combined wall (PV Elite: D = 2161 for ID 2111, T 25 + pad 25).
 */
export function wrcLocationInputs(input) {
  if (!hasPad(input)) return [{ id: 'ATTACHMENT', label: WRC_LOCATION_TEXT.ATTACHMENT, input }];
  const tp = num(input.padThickness);
  return [
    {
      id: 'JUNCTION',
      label: WRC_LOCATION_TEXT.JUNCTION,
      input: { ...input, shellOutsideDiameter: num(input.shellOutsideDiameter) + 2 * tp, shellThickness: num(input.shellThickness) + tp },
    },
    {
      id: 'PAD_EDGE',
      label: WRC_LOCATION_TEXT.PAD_EDGE,
      input: {
        ...(isRectangular(input)
          ? { ...input, attachmentLength: num(input.padLength), attachmentWidth: num(input.padWidth) }
          : { ...input, attachmentOutsideDiameter: num(input.padOutsideDiameter) }),
        atPadEdge: true, // the code check follows the ASME table here (wrc-load-types.js)
        // On a sphere the pad edge is read on the rigid-attachment charts: the pad is the attachment there.
        ...(isSphereShell(input) ? { padEdge: true } : {}),
      },
    },
  ];
}

function padReasons(input) {
  if (!hasPad(input)) return [];
  if (isRectangular(input)) {
    const out = [];
    const both = 'Enter all three pad fields, or leave them blank for no pad.';
    for (const [key, label] of [['padLength', 'Pad length along the shell'], ['padWidth', 'Pad width around the shell'], ['padThickness', 'Pad thickness']]) {
      if (!(num(input[key]) > 0)) out.push(reason('PAD', `${label} must be a positive number.`, both));
    }
    for (const [pad, att, label] of [['padLength', 'attachmentLength', 'length'], ['padWidth', 'attachmentWidth', 'width']]) {
      if (num(input[pad]) > 0 && num(input[att]) > 0 && !(num(input[pad]) > num(input[att]))) {
        out.push(reason('PAD', `The pad ${label} (${lengthIn(num(input[pad]), 1, input)} ${units(input).length}) must be larger than the attachment ${label} (${lengthIn(num(input[att]), 1, input)} ${units(input).length}).`, 'Check the pad size.'));
      }
    }
    return out;
  }
  const dp = num(input.padOutsideDiameter);
  const tp = num(input.padThickness);
  const dA = num(input.attachmentOutsideDiameter);
  const out = [];
  if (!(dp > 0)) out.push(reason('PAD', 'Pad outside diameter must be a positive number.', 'Enter both pad fields, or leave both blank for no pad.'));
  if (!(tp > 0)) out.push(reason('PAD', 'Pad thickness must be a positive number.', 'Enter both pad fields, or leave both blank for no pad.'));
  if (dp > 0 && dA > 0 && !(dp > dA)) {
    out.push(reason('PAD', `The pad (${lengthIn(dp, 1, input)} ${units(input).length}) must be larger than the attachment (${lengthIn(dA, 1, input)} ${units(input).length}).`, 'Check the pad outside diameter.'));
  }
  return out;
}

const TIER_ORDER = [WRC_TIER.SOURCE_QUALIFIED, WRC_TIER.TABULATED_ROW, WRC_TIER.INTERPOLATED, WRC_TIER.HELD, WRC_TIER.BLOCKED];

/**
 * The method line of a cylinder result (one location, or an attachment with its locations). A result held at a
 * curve end (step E5) gives the γ row it was read on, then the held text.
 */
export function wrcTierText(r) {
  if (r?.tier !== WRC_TIER.HELD) return WRC_TIER_TEXT[r?.tier] ?? '';
  const read = (r.locations ? r.locations.map((l) => l.result) : [r]).map((x) => x.gammaClass?.tier).filter((t) => t && t !== WRC_TIER.BLOCKED);
  const worst = read.length ? read.reduce((a, b) => (TIER_ORDER.indexOf(b) > TIER_ORDER.indexOf(a) ? b : a)) : null;
  return `${worst ? `${WRC_TIER_TEXT[worst]} ` : ''}${WRC_TIER_TEXT.HELD}`;
}

/**
 * One attachment, one load case: the shell is checked at every location from wrcLocationInputs.
 * `governing` and `codeCheck` are the worst over the locations; each location keeps its full result. With Kn and Kb from the
 * fillet radius, `attachmentSide` is the stress in the attachment at the fillet (wrc-attachment-side.js). With an allowable
 * of its own, `nozzleWall` is the check of the attachment's wall, which then counts in `codeCheck` (wrc-nozzle-wall.js).
 */
export function calculateWrcAttachment(input) {
  const padded = hasPad(input);
  let pad = null;
  if (padded && isRectangular(input)) {
    pad = { rectangular: true, length: num(input.padLength), width: num(input.padWidth), thickness: num(input.padThickness) };
  } else if (padded) {
    pad = { rectangular: false, outsideDiameter: num(input.padOutsideDiameter), thickness: num(input.padThickness), width: (num(input.padOutsideDiameter) - num(input.attachmentOutsideDiameter)) / 2 };
  }
  const wallProblem = nozzleWallProblem(input);
  const invalid = [...padReasons(input), ...(wallProblem ? [reason('WALL', wallProblem, 'Enter it, or leave the attachment\'s own allowable blank for no check of its wall.')] : [])];
  if (invalid.length) {
    return {
      input: structuredCloneSafe(input), padded, pad, locations: [], ok: false, tier: WRC_TIER.BLOCKED,
      reasons: invalid, warnings: [], governing: null, codeCheck: null,
    };
  }
  const locations = wrcLocationInputs(input).map((spec) => ({ id: spec.id, label: spec.label, result: calculateWrc537(spec.input) }));
  const prefix = (label, text) => (padded ? `${label}: ${text}` : text);
  // At the pad edge the "attachment" is the pad, so say so in the suggested fix.
  const fixFor = (l, r) => (l.id === 'PAD_EDGE' ? r.fix.replace(/^Attachment OD/u, 'Pad OD').replace(/^Width around the shell/u, 'Pad width around the shell') : r.fix);
  const reasons = locations.flatMap((l) => l.result.reasons.map((r) => ({ ...r, text: prefix(l.label, r.text), fix: fixFor(l, r), locationId: l.id })));
  const warnings = [...(padded ? [WRC_PAD_METHOD_TEXT] : []),
    ...new Set(locations.flatMap((l) => l.result.warnings.map((w) => prefix(l.label, w))))];
  const ok = locations.every((l) => l.result.ok);
  const tier = locations.map((l) => l.result.tier).reduce((a, b) => (TIER_ORDER.indexOf(b) > TIER_ORDER.indexOf(a) ? b : a));
  let governing = null;
  let codeCheck = null;
  if (ok) {
    const gov = locations.reduce((a, b) => (b.result.governing.stressIntensity > a.result.governing.stressIntensity ? b : a));
    governing = { locationId: gov.id, label: gov.label, location: gov.result.governing.location, stressIntensity: gov.result.governing.stressIntensity };
    if (locations.every((l) => l.result.codeCheck)) {
      const worst = locations.reduce((a, b) => (b.result.codeCheck.worst.ratio > a.result.codeCheck.worst.ratio ? b : a));
      codeCheck = {
        pass: locations.every((l) => l.result.codeCheck.pass),
        worst: { ...worst.result.codeCheck.worst, locationId: worst.id, locationLabel: worst.label },
      };
    }
  }
  // Kn and Kb from the fillet radius: also the stress on the attachment's side of it (Appendix B §B.4), on its own.
  const side = ok ? attachmentSide(input, loadsToBase(input)) : null;
  const wall = ok ? nozzleWall(input, loadsToBase(input)) : null;
  codeCheck = withWall(codeCheck, wall);
  const notes = warnings.map((w) => w.replace(/(tresses in the trunnion and its weld are not calculated)\.$/u, `$1${attachmentExceptions(side, wall)}.`)
    .replace(/(§3\.5\.1: )only the shell is checked\./u, wall?.status === 'OK' ? '$1the WRC 537 stresses are in the shell only.' : '$&'));
  return {
    input: structuredCloneSafe(input), padded, pad, locations, ok, tier: ok ? tier : WRC_TIER.BLOCKED, reasons, warnings: notes, governing, codeCheck,
    ...(side ? { attachmentSide: side } : {}),
    ...(wall ? { nozzleWall: wall } : {}),
  };
}

/**
 * Run several load cases on one geometry. `input.loadCases` = [{ name, loads }]; when absent,
 * `input.loads` is the only case. Each case's result comes from calculateWrcAttachment (one or two
 * shell locations); the envelope is the worst over cases and locations.
 */
export function calculateWrc537Cases(input) {
  const list = Array.isArray(input.loadCases) && input.loadCases.length
    ? input.loadCases
    : [{ name: 'Case 1', loads: input.loads }];
  const cases = list.map((c, index) => {
    // Step E4: the case's load type goes to the code check; with none, nothing is added.
    const loadType = loadTypeOf(c);
    const caseInput = { ...input, loads: c?.loads ?? {}, ...(loadType ? { loadType } : {}) };
    return {
      name: String(c?.name || `Case ${index + 1}`),
      ...(loadType ? { loadType } : {}),
      result: isSphereShell(input) && c?.global ? globalOnSphere(caseInput) : calculateWrcAttachment(caseInput),
    };
  });
  const ok = cases.filter((c) => c.result.ok);
  const governing = ok.reduce((best, c) => (best && best.result.governing.stressIntensity >= c.result.governing.stressIntensity ? best : c), null);
  const checked = ok.filter((c) => c.result.codeCheck);
  const worstCheck = checked.reduce((a, b) => (a && a.result.codeCheck.worst.ratio >= b.result.codeCheck.worst.ratio ? a : b), null);
  return {
    cases,
    allCalculated: ok.length === cases.length,
    governing: governing
      ? { name: governing.name, ...governing.result.governing }
      : null,
    codeCheck: worstCheck
      ? { pass: checked.length === cases.length && checked.every((c) => c.result.codeCheck.pass), worstCase: worstCheck.name, worst: worstCheck.result.codeCheck.worst }
      : null,
  };
}

/** Step E1: loads entered in global axes are converted with the cylinder's frame, so a sphere refuses them. */
function globalOnSphere(input) {
  return {
    input: structuredCloneSafe(input), padded: hasPad(input), pad: null, locations: [], ok: false, tier: WRC_TIER.BLOCKED, warnings: [], governing: null, codeCheck: null,
    reasons: [reason('AXES', 'Loads entered in global axes are converted with the axes of a cylinder, so they cannot be used on a sphere or head.',
      'Enter this load case in WRC 537 axes (P, V1, V2, M1, M2, MT).')],
  };
}

/** How the shell-FE cross-check can run for a case (see wrcFeReference). */
export const WRC_FE_MODE = Object.freeze({
  COMPARE: 'COMPARE', // WRC 537 has a result at the FE location: compare point by point
  FE_ONLY: 'FE_ONLY', // a rectangle WRC 537 refuses only for limits FE does not have: FE alone
  BLOCKED: 'BLOCKED', // nothing to run (input errors, γ outside the curves, length rules, pad input)
});

/**
 * The WRC 537 result the shell-FE model stands for, for one load case (`input.loads`), without pressure
 * or Kn/Kb. The FE model is a rigid attachment on the bare shell, so with a pad it is the pad edge (the
 * pad is the attachment there) and otherwise the attachment itself. The check at the attachment with
 * shell + pad has no FE counterpart.
 * Returns that location's calculateWrc537 result plus `feMode` and `feLocation` { id, label }; for
 * BLOCKED, `reasons` says why.
 */
export function wrcFeReference(input) {
  if (isSphereShell(input)) {
    return {
      ok: false, feMode: WRC_FE_MODE.BLOCKED, feLocation: null, geometry: deriveWrcGeometry(input),
      reasons: [reason('FE', 'The shell FE cross-check models a cylinder only, so it is not available for a sphere or head.')],
    };
  }
  // The FE cross-check stands for the WRC 537 curves as plotted: no curve is held at its end (step E5). It runs the
  // loads as entered, so its WRC 537 side does too.
  const attachment = calculateWrcAttachment({ ...input, designPressure: 0, scfMethod: 'TYPED', Kn: 1, Kb: 1, allowableS: '', nozzleAllowable: '', curveEnd: 'REFUSE', loadDirections: 'AS_ENTERED' });
  const location = attachment.locations.find((l) => l.id === 'PAD_EDGE') ?? attachment.locations[0];
  if (!location) return { ok: false, feMode: WRC_FE_MODE.BLOCKED, reasons: attachment.reasons, feLocation: null };
  const r = location.result;
  const feLocation = { id: location.id, label: location.label };
  if (r.ok) return { ...r, feMode: WRC_FE_MODE.COMPARE, feLocation };
  const feOnly = r.geometry.rectangular && r.reasons.length > 0 && r.reasons.every((x) => x.feRoute);
  return { ...r, feMode: feOnly ? WRC_FE_MODE.FE_ONLY : WRC_FE_MODE.BLOCKED, feLocation };
}

function explainCoreError(error) {
  const code = String(error?.code ?? error?.message ?? error);
  if (code.includes('MATERIAL_SIGN_CHANGE')) {
    return reason('CURVE',
      'One of the WRC curves changes sign between the two γ rows used for interpolation, so blending them could understate the stress.',
      'Use the nearest tabulated γ (5, 15, 50, 100 or 300) as a bound, or use FE (LAFEA).');
  }
  if (code.includes('DENOMINATOR') || code.includes('RESULT_INVALID')) {
    return reason('CURVE', 'A WRC curve fit cannot be evaluated at this β.', 'Change the attachment size slightly, or use FE (LAFEA).');
  }
  return reason('CURVE', `The WRC curve evaluation was refused (${code}).`, 'Check the inputs.');
}

function reason(kind, text, fix = '') { return { kind, text, fix }; }
function numOr(value, fallback) { return value === '' || value == null ? fallback : num(value); }
function num(value) { return typeof value === 'number' ? value : (value === '' || value == null ? NaN : Number(value)); }
export function fmt(value, digits = 2) { return Number.isFinite(value) ? value.toFixed(digits) : '—'; }
function structuredCloneSafe(value) { try { return structuredClone(value); } catch { return JSON.parse(JSON.stringify(value)); } }
