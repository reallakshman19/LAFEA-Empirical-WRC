/**
 * Step E1: the calculator for an attachment on a spherical shell or a dished head (WRC 537 section 3).
 *
 * calculateWrc537 (wrc-calc.js) hands a case here when its shell is not a cylinder. The result has the
 * same shape as the cylinder's, so the load cases, the pad's two locations, the envelope, the code check
 * and the vessel table work unchanged. In `rows`, `longitudinal` holds the radial stress σx and
 * `circumferential` the tangential stress σy (also given as `radial` and `tangential`).
 *
 * The shell:
 *  - SPHERE: a sphere or hemispherical head, Rm from the outside diameter as for a cylinder;
 *  - ELLIPSOIDAL_HEAD: WRC 537 §3.5.3, "with reasonable accuracy" using the mean radius at the attachment;
 *  - TORISPHERICAL_HEAD: the crown (dish) radius as a sphere, for an attachment in the crown. Common
 *    practice, not a WRC 537 rule.
 * For a head the user gives the inside radius of curvature at the attachment (uncorroded); the mean radius
 * of the corroded wall is that plus the corrosion allowance plus half the corroded thickness.
 *
 * The stored load keys are the cylinder's, read as WRC 537 section 3 loads: Vc is V2 and Ml is M2 (stress at
 * A and B), Vl is V1 and Mc is M1 (stress at C and D). So files, load cases and units need no change.
 * Pure functions, no DOM.
 */
import {
  EMP1_WRC537_SPH_COMPONENTS, EMP1_WRC537_SPH_LOCATIONS, EMP1_WRC537_SPH_NOZZLE_GRID, emp1Wrc537SphCurveRange, emp1Wrc537SphFigure,
  emp1Wrc537SphOutOfRange, evaluateEmp1Wrc537Spherical, raiseEmp1Wrc537SphOrdinates, readEmp1Wrc537SphOrdinates, selectEmp1Wrc537SphCharts,
} from '../../core/emp1/emp1-wrc537-spherical.js';
import { FORCE_UNITS, MOMENT_UNITS, lengthText, stressText, unitSystem } from './wrc-units.js';
import { attachmentCorrosionProblem, attachmentWall } from './wrc-attachment-wall.js';
import { pressureAt, pressureMethod, wrcPressureStress } from './wrc-pressure.js';
import { resolveScf, scfWarnings } from './wrc-scf.js';
import { codeCheckItems, loadTypeOf, occasionalFactor, occasionalFactorProblem, padEdgeByTable } from './wrc-load-types.js';
import { WRC_CURVE_END_TEXT, curveEndMode, heldWarnings, readSphOrdinatesHeld } from './wrc-curve-end.js';
import { shearFactorProblem, shearNote, withShearItem } from './wrc-shear-check.js';
import { highestIntensity, maximumCurvesMode, maximumCurvesNote, maximumDeltas } from './wrc-maximum-curves.js';

export const WRC_SHELL_TYPES = Object.freeze({
  CYLINDER: 'Cylinder',
  SPHERE: 'Sphere or hemispherical head',
  ELLIPSOIDAL_HEAD: 'Ellipsoidal head',
  TORISPHERICAL_HEAD: 'Torispherical head (in the crown)',
});

/** Section 3 names of the stored load keys on a sphere. */
export const WRC_SPHERE_LOAD_NAMES = Object.freeze({ P: 'P', Vc: 'V2', Vl: 'V1', Mc: 'M1', Ml: 'M2', Mt: 'MT' });

/** A square attachment: length and width may differ by this share of the larger. */
export const WRC_SPHERE_SQUARE_TOLERANCE = 0.005;

/** Bijlaard's applicability limits, WRC 537 Appendix A.2 and Figure A-1. */
export const WRC_SPHERE_APPLICABILITY = Object.freeze({ minDmOverT: 20, maxDiameterRatio: 1 / 3 });

export const WRC_SPHERE_TIER_TEXT = Object.freeze({
  RIGID: 'WRC 537 section 3, rigid attachment: Figures SR-2 (P) and SR-3 (M).',
  EXACT: 'WRC 537 section 3, the nozzle chart for this γ and τ.',
  INTERPOLATED: 'Between WRC 537 nozzle charts: the curve values are interpolated in γ and τ. Engineering judgement, not a WRC rule. Use for screening and review.',
  BLOCKED: 'Not calculated. See the reasons below.',
});

export const WRC_SPHERE_METHOD_TEXT = 'Spherical shell: WRC 537 section 3 (Bijlaard). U = r0/√(Rm·T) '
  + '(0.875·c1/√(Rm·T) for a square attachment); a nozzle also uses γ = rm/t and τ = T/t. Radial load P from Figure SR-2 '
  + 'or SP-1 to SP-10, moments M1 and M2 from SR-3 or SM-1 to SM-10, signs from Table 1, and the eight points of Tables 2 and 3. '
  + 'Shear is V/(π·r0·T) (V/(4·c1·T) for a square) and torsion MT/(2π·r0²·T).';

export const WRC_HEAD_TEXT = Object.freeze({
  ELLIPSOIDAL_HEAD: 'Ellipsoidal head: WRC 537 §3.5.3 allows the spherical method "with reasonable accuracy" using the mean shell radius at the attachment. '
    + 'Enter the inside radius of curvature of the head where the attachment meets it.',
  TORISPHERICAL_HEAD: 'Torispherical head: the crown is treated as a sphere of the crown (dish) radius. This is common practice, not a WRC 537 rule, '
    + 'and holds only for an attachment wholly in the crown, clear of the knuckle.',
});

const LOAD_KEYS = Object.freeze(['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt']);
const FORCE_KEYS = new Set(['P', 'Vc', 'Vl']);

export function isSphereShell(input) { return Boolean(input?.shellType) && input.shellType !== 'CYLINDER' && Boolean(WRC_SHELL_TYPES[input.shellType]); }
export function isHeadShell(input) { return input?.shellType === 'ELLIPSOIDAL_HEAD' || input?.shellType === 'TORISPHERICAL_HEAD'; }

/** Rigid (solid) or hollow, for the sphere charts. A pad edge is rigid: the pad is the attachment there. */
export function sphereAttachmentKind(input) {
  if (input.padEdge) return 'RIGID';
  if (input.attachmentType === 'RECTANGULAR') return 'RIGID';
  if (input.attachmentType === 'TRUNNION') return input.trunnionConstruction === 'HOLLOW' ? 'HOLLOW' : 'RIGID';
  return 'HOLLOW';
}

/** ASME VIII-2 4.3.7.1: its ellipsoidal-head rule holds for k = D/(2h) from 1.7 to 2.2. */
export const ELLIPSOIDAL_K_RANGE = Object.freeze({ minimum: 1.7, maximum: 2.2 });

/**
 * The radius of an ellipsoidal head at an attachment, worked out from the head (lengths in mm).
 *  - L, ASME VIII-2 4.3.7.1's equivalent crown radius: L = D·(0.44·k + 0.02), k = D/(2h); 0.9·D for a 2:1 head. The
 *    common practice for WRC 537 §3.5.3, which asks for "the mean shell radius at the attachment" without saying how.
 *  - r, the same paragraph's knuckle radius, D·(0.5/k − 0.08), and where the crown meets it: crownEdge, the distance from
 *    the head's axis, (D/2 − r)·L/(L − r). An attachment reaching past it is outside the crown.
 *  - R1 (along the meridian) and R2 (around) of the true ellipsoid at the attachment's centre, for comparison: both
 *    D²/(4h) at the centre (D for a 2:1 head, so L is 10 % smaller there), R1 falling to h²/(D/2) at the tangent line.
 * D is the inside diameter, h the inside depth (D/4, a 2:1 head, when not given), offset the attachment's centre from
 * the head's axis, reach its farthest edge from its own centre.
 */
export function ellipsoidalHeadRadius({ D, h, offset = 0, reach = 0 }) {
  const a = D / 2;
  const b = h === '' || h == null || !Number.isFinite(Number(h)) ? D / 4 : Number(h);
  const problems = [];
  if (!(D > 0)) return { problems: ['Give the head\'s inside diameter.'] };
  if (!(b > 0) || b > a) return { problems: ['The head\'s inside depth must be more than 0 and at most half its diameter.'] };
  if (!(offset >= 0) || offset >= a) return { problems: ['The attachment\'s distance from the head\'s axis must be 0 or more and inside the head.'] };
  const k = D / (2 * b);
  const L = D * (0.44 * k + 0.02);
  const r = D * (0.5 / k - 0.08);
  const crownEdge = (a - r) * L / (L - r);
  const q = a ** 4 - offset ** 2 * (a ** 2 - b ** 2);
  const R1 = q ** 1.5 / (a ** 4 * b);
  const R2 = Math.sqrt(q) / b;
  const inRange = k >= ELLIPSOIDAL_K_RANGE.minimum - 1e-12 && k <= ELLIPSOIDAL_K_RANGE.maximum + 1e-12;
  if (!inRange) problems.push(`k = D/(2h) = ${k.toFixed(3)} is outside ASME VIII-2 4.3.7.1's range, ${ELLIPSOIDAL_K_RANGE.minimum} to ${ELLIPSOIDAL_K_RANGE.maximum}, so its L is not given.`);
  const edge = offset + Math.max(0, reach);
  return { D, h: b, offset, reach, k, L, r, crownEdge, R1, R2, edge, inRange, inCrown: edge <= crownEdge, problems };
}

/** The radius helper on a case: null unless it is an ellipsoidal head with the head's diameter given. */
export function headRadiusFromInput(input) {
  if (input?.shellType !== 'ELLIPSOIDAL_HEAD' || !(num(input.headInsideDiameter) > 0)) return null;
  const rect = input.attachmentType === 'RECTANGULAR';
  // The attachment's farthest edge: a square footprint's corner, or the round attachment's outside radius.
  const reach = rect ? Math.SQRT2 * num(input.attachmentWidth) / 2 : num(input.attachmentOutsideDiameter) / 2;
  const radius = ellipsoidalHeadRadius({ D: num(input.headInsideDiameter), h: input.headInsideDepth, offset: numOr(input.headAttachmentOffset, 0), reach: Number.isFinite(reach) ? reach : 0 });
  if (radius.problems.length && !Number.isFinite(radius.k)) return radius;
  return { ...radius, used: radius.inRange && Math.abs(num(input.headInsideRadius) - radius.L) <= 1e-6 * radius.L };
}

/** The notes the radius helper adds to a result (and the report): where the radius came from, and a knuckle warning. */
export function headRadiusNotes(input, len = (mm) => `${mm.toFixed(1)} mm`) {
  const hr = headRadiusFromInput(input);
  if (!hr || !Number.isFinite(hr.k)) return [];
  const notes = [];
  if (hr.used) {
    notes.push(`Radius at the attachment: ASME VIII-2 4.3.7.1's equivalent crown radius L = D·(0.44·k + 0.02) = ${len(hr.L)}, with D = ${len(hr.D)}, h = ${len(hr.h)} and k = D/(2h) = ${hr.k.toFixed(3)}. `
      + `This is the common practice for WRC 537 §3.5.3, not its own rule. The true ellipsoid's radii at the attachment's centre are ${len(hr.R1)} along the meridian and ${len(hr.R2)} around.`);
  }
  if (!hr.inCrown) {
    notes.push(`The attachment reaches ${len(hr.edge)} from the head's axis, past the crown, which ends at ${len(hr.crownEdge)} (ASME VIII-2 4.3.7.1, knuckle radius ${len(hr.r)}). `
      + 'Nearer the knuckle the spherical method is less accurate; when the stress is close to the allowable, check with FE.');
  }
  return notes;
}

/** Derived geometry, available even when the stress calculation is blocked. Lengths in mm. */
export function deriveSphereGeometry(input) {
  const shell = WRC_SHELL_TYPES[input.shellType] ? input.shellType : 'SPHERE';
  const OD = num(input.shellOutsideDiameter);
  const tn = num(input.shellThickness);
  const ca = num(input.corrosionAllowance ?? 0);
  const T = tn - ca;
  const head = shell === 'ELLIPSOIDAL_HEAD' || shell === 'TORISPHERICAL_HEAD';
  const Ri = head ? num(input.headInsideRadius) : (OD - 2 * tn) / 2;
  const Rm = head ? Ri + ca + T / 2 : (OD - T) / 2;
  const root = Math.sqrt(Rm * T);
  const kind = sphereAttachmentKind(input);
  const rect = input.attachmentType === 'RECTANGULAR';
  const base = {
    sphere: true, shell, head, OD, tn, ca, T, Ri, Rm, root, kind, rectangular: rect, shape: rect ? 'SQUARE' : 'ROUND',
    DmOverT: 2 * Rm / T, gamma: NaN, beta: NaN, L: NaN, x: NaN, endDistance: NaN,
  };
  if (rect) {
    const c1 = num(input.attachmentWidth) / 2;
    const c2 = num(input.attachmentLength) / 2;
    return { ...base, c1, c2, r0: NaN, U: 0.875 * c1 / root, diameterRatio: (2 * c1) / (2 * Rm), t: NaN, rm: NaN, nozzleGamma: NaN, nozzleTau: NaN };
  }
  const r0 = num(input.attachmentOutsideDiameter) / 2;
  const t = kind === 'HOLLOW' ? attachmentWall(input).t : NaN;
  const rm = r0 - t / 2;
  return {
    ...base, r0, c1: NaN, c2: NaN, U: r0 / root, t, rm,
    nozzleGamma: rm / t, nozzleTau: T / t,
    // Figure A-1 plots dm/Dm: the attachment's mean diameter for a nozzle, its outside diameter if it is solid.
    diameterRatio: (kind === 'HOLLOW' ? 2 * rm : 2 * r0) / (2 * Rm),
  };
}

/** Stored loads (in the case's units) as WRC 537 section 3 loads in N and N·mm. */
export function sphereLoadsToBase(input) {
  const f = FORCE_UNITS[input.forceUnit] ?? NaN;
  const m = MOMENT_UNITS[input.momentUnit] ?? NaN;
  const base = Object.fromEntries(LOAD_KEYS.map((k) => [k, num(input.loads?.[k] ?? 0) * (FORCE_KEYS.has(k) ? f : m)]));
  return { base, section3: { P: base.P, V1: base.Vl, V2: base.Vc, M1: base.Mc, M2: base.Ml, MT: base.Mt } };
}

/** One location on a sphere, with the loads as entered: the same contract as calculateWrc537 (which searches the load directions). Never throws for engineering-range problems. */
export function calculateWrc537Sphere(input) {
  const g = deriveSphereGeometry(input);
  const { base: loads, section3 } = sphereLoadsToBase(input);
  const reasons = [];
  const warnings = [];
  const u = unitSystem(input);
  const len = (mm, digits) => lengthText(mm, digits, u);
  const str = (mpa, digits) => stressText(mpa, digits, u);

  // Input sanity
  if (g.head) {
    if (!(g.Ri > 0)) reasons.push(reason('INPUT', 'Head inside radius at the attachment must be a positive number.'));
  } else if (!(g.OD > 0)) reasons.push(reason('INPUT', 'Shell outside diameter must be a positive number.'));
  if (!(g.tn > 0)) reasons.push(reason('INPUT', 'Shell thickness must be a positive number.'));
  if (!(g.ca >= 0)) reasons.push(reason('INPUT', 'Corrosion allowance must be zero or positive.'));
  if (g.tn > 0 && g.ca >= g.tn) reasons.push(reason('INPUT', 'Corrosion allowance must be less than the shell thickness.'));
  if (!g.head && g.T > 0 && g.OD > 0 && 2 * g.tn >= g.OD) reasons.push(reason('INPUT', 'The wall is thicker than the radius: check the diameter and thickness.'));
  if (g.rectangular) {
    for (const [key, label] of [['c2', 'Attachment length'], ['c1', 'Attachment width']]) if (!(g[key] > 0)) reasons.push(reason('INPUT', `${label} must be a positive number.`));
  } else if (!(g.r0 > 0)) reasons.push(reason('INPUT', 'Attachment outside diameter must be a positive number.'));
  if (g.kind === 'HOLLOW' && !g.rectangular) {
    const corroded = attachmentCorrosionProblem(input);
    if (corroded) reasons.push(reason('INPUT', corroded));
    else if (!(g.t > 0)) {
      reasons.push(reason('INPUT', 'Wall thickness of the attachment at the shell must be a positive number: the sphere charts for a nozzle need γ = rm/t and τ = T/t.',
        'Enter the attachment wall thickness.'));
    } else if (g.r0 > 0 && !(g.t < g.r0)) reasons.push(reason('INPUT', 'The attachment wall thickness must be less than its outside radius.'));
  }
  for (const k of LOAD_KEYS) if (!Number.isFinite(loads[k])) reasons.push(reason('INPUT', `Load ${WRC_SPHERE_LOAD_NAMES[k]} must be a number (use 0 if none).`));
  if (!FORCE_UNITS[input.forceUnit] || !MOMENT_UNITS[input.momentUnit]) reasons.push(reason('INPUT', 'Choose force and moment units.'));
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

  const coordinate = input.coordinate === 'LOG_GAMMA' ? 'LOG' : 'LINEAR';
  let selection = null;
  const used = { P: section3.P !== 0, M: section3.M1 !== 0 || section3.M2 !== 0 };
  if (!reasons.length) {
    if (g.rectangular) {
      if (Math.abs(g.c1 - g.c2) > WRC_SPHERE_SQUARE_TOLERANCE * Math.max(g.c1, g.c2)) {
        reasons.push(reason('SHAPE', `WRC 537 section 3 covers round and square attachments on a sphere only; this one is ${len(2 * g.c2, 1)} × ${len(2 * g.c1, 1)} ${u.length}.`,
          'Make the length and width equal, or check it another way (FE or a code rule).'));
      }
      if (section3.MT !== 0) {
        reasons.push(reason('TORSION', 'WRC 537 §3.3.3 has no method for torsion MT on a square attachment.', 'Set MT = 0, or check the torsion another way.'));
      }
    }
    selection = selectEmp1Wrc537SphCharts({ attachment: g.kind, gamma: g.nozzleGamma, tau: g.nozzleTau, coordinate });
    if (selection.kind === 'OUTSIDE') reasons.push(nozzleGridReason(g, selection));
  }
  // Step E5: past the end of a chart curve, refuse (the default) or read it at its last plotted point.
  const hold = curveEndMode(input) === 'HOLD';
  if (!reasons.length) {
    const outside = emp1Wrc537SphOutOfRange(selection, g.U, used);
    if (outside.length && !hold) reasons.push(uRangeReason(g, outside, selection, used, len, u));
  }

  const base = { input: clone(input), geometry: g, loadsBase: loads, sphereLoads: section3, coordinate: input.coordinate === 'LOG_GAMMA' ? 'LOG_GAMMA' : 'LINEAR_GAMMA', gammaClass: { tier: 'BLOCKED' }, selection };
  if (reasons.length) return { ...base, ok: false, tier: 'BLOCKED', tierText: WRC_SPHERE_TIER_TEXT.BLOCKED, reasons, warnings };

  // WRC 537 §3.5.2: the dashed maximum curves, on choice (wrc-maximum-curves.js).
  const useMaximum = maximumCurvesMode(input) === 'MAXIMUM';
  const evaluateWith = (sel) => {
    const read = hold ? readSphOrdinatesHeld(sel, g.U, used) : readEmp1Wrc537SphOrdinates(sel, g.U, used);
    const geometry = { Rm: g.Rm, T: g.T, shape: g.shape, r0: g.r0, c1: g.c1 };
    const at = (ordinates) => evaluateEmp1Wrc537Spherical({ geometry, loads: section3, Kn, Kb, ordinates });
    const stresses = at(read.ordinates);
    if (!useMaximum) return { read, stresses };
    const { ordinates, raised, outside } = raiseEmp1Wrc537SphOrdinates(read, g.U);
    return { read, stresses, maximum: { ordinates, raised, outside, deltas: maximumDeltas(stresses.components, at(ordinates).components) } };
  };
  let main;
  try {
    main = evaluateWith(selection);
  } catch (error) {
    return { ...base, ok: false, tier: 'BLOCKED', tierText: WRC_SPHERE_TIER_TEXT.BLOCKED, reasons: [reason('CURVE', `The WRC sphere curves could not be read (${error.code ?? error.message}).`, 'Check the inputs.')], warnings };
  }
  // Pressure stress (step E2): the thin-shell membrane stress of a sphere, p·Rm/2T in every direction at both
  // surfaces (the default), or Lamé at each surface.
  const method = pressureMethod(input);
  const pressureStress = wrcPressureStress({ pressure, Rm: g.Rm, T: g.T, sphere: true, method });
  const sp = pressureStress.sphere;
  const rows = buildRows(main, pressureStress, pressure);
  const governing = rows.reduce((best, row) => (row.stressIntensity > best.stressIntensity ? row : best), rows[0]);

  let spread = null;
  if (selection.kind === 'INTERPOLATED') {
    const corners = selection.terms.map((term) => {
      const one = { ...selection, kind: 'EXACT', terms: [{ ...term, weight: 1 }] };
      const r = buildRows(evaluateWith(one), pressureStress, pressure);
      const gov = r.reduce((best, row) => (row.stressIntensity > best.stressIntensity ? row : best), r[0]);
      return { figure: emp1Wrc537SphFigure(term, 'P').replace('SP', 'SP/SM'), gamma: term.gamma, tau: term.tau, stressIntensity: gov.stressIntensity, location: gov.location };
    });
    const values = corners.map((c) => c.stressIntensity);
    spread = { corners, low: Math.min(governing.stressIntensity, ...values), high: Math.max(governing.stressIntensity, ...values) };
    spread.width = (spread.high - spread.low) / governing.stressIntensity;
    warnings.push(`γ = ${fmt(g.nozzleGamma, 2)} and τ = ${fmt(g.nozzleTau, 2)} fall between the WRC 537 nozzle charts, so the curve values were interpolated `
      + `(${coordinate === 'LOG' ? 'in log γ and log τ' : 'linearly in γ and τ'}) from ${selection.terms.map((t) => `SP/SM-${t.number} (γ ${t.gamma}, τ ${t.tau})`).join(', ')}. `
      + `Read on each chart alone, the governing stress ranges ${str(spread.low, 2)}–${str(spread.high, 2)} ${u.stress}. This is engineering judgement, not a WRC rule.`);
  }
  warnings.push(...applicabilityWarnings(g));
  if (g.head) warnings.push(WRC_HEAD_TEXT[g.shell], ...headRadiusNotes(input, (mm) => `${len(mm, 1)} ${u.length}`));
  if (g.kind === 'HOLLOW') {
    warnings.push('WRC 537 §3.5.1: only the shell is checked. The stress in the nozzle wall can be higher, mainly when the opening is not reinforced or the reinforcement is on the shell and not on the nozzle.');
  }
  if (input.attachmentType === 'TRUNNION') {
    warnings.push(input.trunnionConstruction === 'HOLLOW'
      ? 'Pipe trunnion: read on the nozzle charts, as a hollow cylindrical attachment (WRC 537 §3.2.2.2). Stresses in the trunnion and its weld are not calculated.'
      : 'Solid trunnion: read on the rigid-attachment charts SR-2 and SR-3. Stresses in the trunnion and its weld are not calculated.');
  }
  if (g.rectangular) warnings.push('Square attachment: U = 0.875·c1/√(Rm·T) (WRC 537 eq. 3), rigid charts SR-2 and SR-3, shear V/(4·c1·T) (eq. 20).');
  warnings.push('WRC 537 §3.3.5: the stress intensity is checked at the eight points of Table 1 only; the shell maximum can lie elsewhere for a general load.');
  if (pressure !== 0) {
    warnings.push((method === 'LAME'
      ? `Pressure ${str(pressure, 3)} ${u.stress} adds the thick-wall (Lamé) stress of a sphere at each surface, in both directions: ${str(pressureStress.outside.circumferential, 2)} ${u.stress} at the outside points (Au, Bu, Cu, Du) and ${str(pressureStress.inside.circumferential, 2)} ${u.stress} at the inside points (Al, Bl, Cl, Dl). `
        + `The radial stress, −p = ${str(-pressure, 2)} ${u.stress} at the inside surface and 0 outside, is not added to the stress intensity. PL and Pm still use the thin-shell membrane stress p·Rm/2T = ${str(sp, 2)} ${u.stress}. `
      : `Pressure ${str(pressure, 3)} ${u.stress} adds the thin-shell membrane stress of a sphere, p·Rm/2T = ${str(sp, 2)} ${u.stress}, in both directions at every point. `)
      + `This is common practice, not part of WRC 537 (§3.3.5 leaves pressure out). ${g.kind === 'HOLLOW' ? 'The extra pressure stress at the edge of the opening is not included: check it with the code nozzle rules.' : 'The local stress from the attachment restraining the shell\'s pressure growth is not included.'}`
      + (g.shell === 'ELLIPSOIDAL_HEAD' || g.shell === 'TORISPHERICAL_HEAD' ? ' In a head the real membrane stress differs from the sphere value; use the code head rules for the pressure check.' : ''));
  }
  warnings.push(...scfWarnings(scf, { fmt, len, lengthUnit: u.length }));
  const codeCheck = buildSphereCodeCheck(rows, governing, { pressure, g, input, shear: main.stresses.components.shear });
  warnings.push(...shearNote(codeCheck, (mpa) => `${str(mpa, 2)} ${u.stress}`));
  const held = main.read.held ?? [];
  warnings.unshift(...(main.maximum ? [maximumCurvesNote(main.maximum, g.U, fmt)] : []), ...heldWarnings(held, fmt));
  const tier = held.length ? 'HELD' : selection.kind === 'INTERPOLATED' ? 'INTERPOLATED' : 'TABULATED_ROW';
  const chartText = selection.kind === 'RIGID' ? WRC_SPHERE_TIER_TEXT.RIGID
    : selection.kind === 'EXACT' ? `WRC 537 section 3, nozzle charts SP-${selection.terms[0].number} and SM-${selection.terms[0].number} (γ = ${selection.terms[0].gamma}, τ = ${selection.terms[0].tau}).`
      : WRC_SPHERE_TIER_TEXT.INTERPOLATED;
  const tierText = held.length ? `${chartText} ${WRC_CURVE_END_TEXT}` : chartText;
  return {
    ...base,
    ok: true,
    tier,
    tierText,
    ...(held.length ? { held } : {}),
    ...(main.maximum ? { maximum: main.maximum } : {}),
    reasons: [],
    warnings,
    ordinates: main.read.ordinates,
    provenance: main.read.provenance,
    scale: main.stresses.scale,
    components: main.stresses.components,
    rectangular: null,
    factorSpread: null,
    sphereSpread: spread,
    rows,
    governing,
    pressureStress,
    stressConcentration: { Kn, Kb, method: scf.method, appendixB: scf.appendixB },
    codeCheck,
    policy: { coordinate: base.coordinate, interpolationPolicy: 'WRC 537 nozzle charts, interpolated in γ then τ between charts (judgement)' },
  };
}

/**
 * The eight rows: σx radial (`longitudinal`), σy tangential (`circumferential`), shear, total and membrane-only SI.
 * The total adds the pressure stress of each point's surface (step E2); the membrane-only value the thin-shell p·Rm/2T.
 * With the maximum curves each point keeps the raised values that give the highest stress intensity, PL on its own.
 */
function buildRows({ stresses, maximum }, pressureStress, pressure) {
  const s = stresses.stresses;
  const m = stresses.membrane;
  const sp = pressureStress.sphere;
  return EMP1_WRC537_SPH_LOCATIONS.map((location, i) => {
    const surface = pressureAt(pressureStress, location);
    const radial = s.radial[i] + surface.longitudinal;
    const tangential = s.tangential[i] + surface.circumferential;
    if (maximum) {
      const deltas = (name, membraneOnly) => Object.entries(maximum.deltas[name]).filter(([key]) => !membraneOnly || key.endsWith('mem')).map(([, v]) => v[i]);
      const total = highestIntensity(radial, deltas('radial'), tangential, deltas('tangential'), s.shear[i]);
      const membrane = highestIntensity(m.radial[i] + sp, deltas('radial', true), m.tangential[i] + sp, deltas('tangential', true), s.shear[i]);
      return {
        location, radial: total.a, tangential: total.b, longitudinal: total.a, circumferential: total.b,
        shear: s.shear[i], stressIntensity: total.value, membraneIntensity: membrane.value,
      };
    }
    return {
      location,
      radial,
      tangential,
      longitudinal: radial,
      circumferential: tangential,
      shear: s.shear[i],
      stressIntensity: pressure === 0 ? s.stressIntensity[i] : si(radial, tangential, s.shear[i]),
      membraneIntensity: si(m.radial[i] + sp, m.tangential[i] + sp, s.shear[i]),
    };
  });
}

function si(sx, sy, tau) {
  const d = Math.sqrt((sx - sy) ** 2 + 4 * tau ** 2);
  const p1 = 0.5 * (sx + sy + d);
  const p2 = 0.5 * (sx + sy - d);
  return Math.max(Math.abs(p1 - p2), Math.abs(p1), Math.abs(p2));
}

/** As the cylinder's code check, with the sphere's pressure membrane stress Pm = p·Rm/2T. */
function buildSphereCodeCheck(rows, governing, { pressure, g, input, shear }) {
  const S = num(input.allowableS);
  if (!(S > 0)) return null;
  const SpsIn = num(input.allowableSps);
  const Sps = SpsIn > 0 ? SpsIn : 3 * S;
  const bendingClass = input.bendingClass === 'PB' ? 'PB' : 'Q';
  const membrane = rows.reduce((best, row) => (row.membraneIntensity > best.membraneIntensity ? row : best), rows[0]);
  // Step E4: the load type of this case picks the limits; with none they are the ones used before.
  const loadType = loadTypeOf(input);
  const k = occasionalFactor(input);
  const byTable = Boolean(input.atPadEdge) && padEdgeByTable(input) && (loadType === 'SUSTAINED' || loadType === 'OCCASIONAL');
  const items = withShearItem(codeCheckItems({
    S, Sps, SpsIn, bendingClass, membrane, governing, type: loadType, k, byTable,
    pm: Math.abs(pressure) * g.Rm / (2 * g.T), pmLabel: 'Pm, general primary membrane (pressure only, sphere p·Rm/2T)',
  }), { input, shear, rectangular: g.rectangular, S, loadType, k });
  const worst = items.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  return { S, Sps, bendingClass, items, pass: items.every((i) => i.pass), worst, ...(loadType ? { loadType, k } : {}), ...(byTable ? { byTable } : {}) };
}

function nozzleGridReason(g, selection) {
  const grid = Object.entries(EMP1_WRC537_SPH_NOZZLE_GRID).map(([gamma, taus]) => `γ ${gamma}: τ ${taus[0]}–${taus.at(-1)}`).join('; ');
  const what = selection.limit === 'GAMMA_LOW' ? 'below 5' : selection.limit === 'GAMMA_HIGH' ? 'above 50' : `τ outside ${selection.tauRange[0]}–${selection.tauRange[1]} for the γ ${selection.gammaRow} charts`;
  return reason('NOZZLE_GRID',
    `γ = rm/t = ${fmt(g.nozzleGamma, 2)} and τ = T/t = ${fmt(g.nozzleTau, 2)}: ${selection.limit === 'TAU' ? what : `γ is ${what}`}. No WRC 537 nozzle chart covers this attachment (charts: ${grid}).`,
    'Check the wall thicknesses. A thicker or thinner attachment wall moves γ and τ; otherwise check it another way (FE or a code rule).');
}

function uRangeReason(g, outside, selection, used, len, u) {
  // The U every needed curve can read, and the attachment size that gives it.
  let low = -Infinity;
  let high = Infinity;
  for (const load of ['P', 'M']) {
    if (!used[load]) continue;
    for (const term of selection.terms) {
      for (const component of EMP1_WRC537_SPH_COMPONENTS) {
        const [a, b] = emp1Wrc537SphCurveRange(emp1Wrc537SphFigure(term, load), component);
        low = Math.max(low, a);
        high = Math.min(high, b);
      }
    }
  }
  const first = outside[0];
  const sizeOf = (U) => (g.rectangular ? 2 * U * g.root / 0.875 : 2 * U * g.root);
  const noun = g.rectangular ? 'side' : 'outside diameter';
  const fix = low <= high
    ? `For this shell the attachment ${noun} must lie between ${len(sizeOf(low), 1)} and ${len(sizeOf(high), 1)} ${u.length} (U ${fmt(low, 2)}–${fmt(high, 2)}).`
    : 'No single U is covered by every curve this case needs: check it another way (FE or a code rule).';
  return reason('U_RANGE',
    `U = ${g.rectangular ? '0.875·c1' : 'r0'}/√(Rm·T) = ${fmt(g.U, 3)} is outside the plotted range of the ${first.component} curve of Figure ${first.figure} (U ${fmt(first.range[0], 2)}–${fmt(first.range[1], 2)})`
      + `${outside.length > 1 ? ` and ${outside.length - 1} more curve${outside.length > 2 ? 's' : ''}` : ''}. The curve fits are not valid outside the plotted range.`,
    fix);
}

function applicabilityWarnings(g) {
  const out = [];
  const a = WRC_SPHERE_APPLICABILITY;
  if (g.DmOverT < a.minDmOverT) {
    out.push(`Dm/T = ${fmt(g.DmOverT, 1)} is below ${a.minDmOverT}, outside Bijlaard's applicability limits (WRC 537 Appendix A.2, Figure A-1). The shell is thick for this shallow-shell method: treat the result with caution.`);
  }
  const curveLimit = sphereThickShellRatioLimit(g.DmOverT);
  if (g.diameterRatio > a.maxDiameterRatio) {
    out.push(`The attachment is ${fmt(g.diameterRatio, 3)} of the shell's mean diameter, above about 1/3, the limit of Bijlaard's shallow-shell theory (WRC 537 Appendix A.2, Figure A-1). Treat the result with caution.`);
  } else if (g.DmOverT >= a.minDmOverT && g.diameterRatio > curveLimit) {
    out.push(`Dm/T = ${fmt(g.DmOverT, 1)}: for a thicker shell Figure A-1 of WRC 537 lowers the diameter-ratio limit below 1/3, here to ${fmt(curveLimit, 3)}, `
      + `and this attachment is ${fmt(g.diameterRatio, 3)} of the shell's mean diameter. Treat the result with caution. (The limit is the figure's curve Dm/T = 4 + 16u, with u = 1.82·U, Bijlaard's parameter for ν = 0.3, as read from the figure.)`);
  }
  return out;
}

/** Bijlaard's parameter u = U·[12(1 − ν²)]^¼, with ν = 0.3. */
export const BIJLAARD_U_FACTOR = (12 * (1 - 0.3 ** 2)) ** 0.25;

/**
 * The thick-shell part of Figure A-1: the curve Dm/T = 4 + 16u, as a limit on dm/Dm (1/3 where the curve is
 * above it). Read from the figure's drawing: the curve runs from (20, 0.173) to (54, 0.331), which this
 * formula gives with u = 1.82·U and U ≈ (dm/Dm)·√(Dm/2T).
 */
export function sphereThickShellRatioLimit(DmOverT) {
  if (!(DmOverT > 4)) return 0;
  const limit = (DmOverT - 4) / (16 * BIJLAARD_U_FACTOR * Math.sqrt(DmOverT / 2));
  return Math.min(limit, WRC_SPHERE_APPLICABILITY.maxDiameterRatio);
}

function reason(kind, text, fix = '') { return { kind, text, fix }; }
function numOr(value, fallback) { return value === '' || value == null ? fallback : num(value); }
function num(value) { return typeof value === 'number' ? value : (value === '' || value == null ? NaN : Number(value)); }
function fmt(value, digits = 2) { return Number.isFinite(value) ? value.toFixed(digits) : '—'; }
function clone(value) { try { return structuredClone(value); } catch { return JSON.parse(JSON.stringify(value)); } }
