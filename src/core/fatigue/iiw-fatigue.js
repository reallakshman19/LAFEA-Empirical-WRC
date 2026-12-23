/**
 * IIW structural hot-spot fatigue screening (pure, no DOM).
 *
 * Basis:
 *  Recommendations for Fatigue Design of Welded Joints and Components,
 *  A. F. Hobbacher, IIW-2259-15 (ex XIII-2460-13 / XV-1440-13), 2nd edition, Springer, 2016.
 *
 * Quoted clauses and tables (checked against IIW-1823-07 / IIW-2259-15):
 *  - Section 2.2.3 & 2.2.3.4 (Eq. 2.7): structural hot-spot stress at a Type "a" plate surface toe,
 *    fine-mesh linear extrapolation σ_hs = 1.67·σ(0.4t) − 0.67·σ(1.0t).
 *  - Section 2.2.3.1 (Fig. 2.2-9) & Section 4.3: biaxial surface stress evaluated by principal stress
 *    within ±60° of normal to the weld toe, else σ_⊥ (normal to the weld toe).
 *  - Section 3.2 (Fig. 3.1): normal-stress S-N slope m = 3.00 above the constant-amplitude knee point
 *    at N = 10^7 cycles ("The constant amplitude knee point is assumed to correspond to N = 10^7 cycles").
 *    Standard constant-amplitude S-N curves terminate in a horizontal cut-off at the knee point (CAFL).
 *  - Section 3.3.1 (Table 3.3): steel structural hot-spot classes:
 *      FAT 100 — butt joint (as welded, NDT), full-penetration K-butt cruciform/T-joint, non-load-carrying
 *                fillet weld, bracket/stiffener ends, cover plate ends, short type "b".
 *      FAT 90  — cruciform/lap joints with load-carrying fillet welds, long type "b".
 *  - Section 3.5.1 (Category III): as-welded welded components carry high tensile residual stresses already
 *    included in the S-N curves: "f(R) = 1 no enhancement" (no mean stress correction).
 *  - Section 3.5.2.1 (Eq. 3.6, Table 3.6; was Table {3.5}-1 in 2008): wall thickness reduction factor
 *    f(t) = (t_ref / t_eff)^n for t_eff > t_ref = 25 mm, with n = 0.3 for cruciform joints, transverse
 *    T-joints, transverse attachments and stiffener ends (as-welded); n = 0.2 for toe-ground or transverse
 *    butt welds; n = 0.1 for butt welds ground flush / longitudinal welds / type "b".
 *  - Section 4.3.1 (Eqs. 4.4–4.5, Fig. 4.1, Table 4.1 & Table 4.2; was Table {4.3}-2 in 2008): under
 *    variable-amplitude loading the S-N curve is extended beyond N = 10^7 at the modified Palmgren-Miner
 *    (Haibach) slope m2 = 2·m1 − 1 = 5, with recommended allowable Miner damage sum D = 0.5.
 *  - Section 5.3 (Table 5.1; was Table {6.4}-4 in 2008): partial safety factors γ_M for fatigue resistance
 *    (1.0–1.40 by consequence of failure and fail-safe vs safe-life strategy); γ_M = 1.0 is adequate only
 *    for conservative S-N data, normal fabrication quality and regular in-service inspection (screening).
 */

export const IIW_DOCUMENT = 'IIW Recommendations for Fatigue Design of Welded Joints and Components (Hobbacher, 2nd ed. 2016, IIW-2259-15)';
export const IIW_SECTIONS = Object.freeze({
  method: '§2.2.3 & §2.2.3.4 (Eq. 2.7), Structural hot-spot stress',
  direction: '§2.2.3.1 (Fig. 2.2-9) & §4.3, Principal stress within ±60° of weld-toe normal',
  curves: '§3.3.1, Table 3.3, Structural hot-spot FAT classes (FAT 90 / FAT 100)',
  sn: '§3.2 (Fig. 3.1), §4.3.1 (Fig. 4.1) & Table 4.2, S-N curves (m1 = 3, knee 1e7, CA cut-off, VA m2 = 5)',
  thickness: '§3.5.2.1 (Eq. 3.6) & Table 3.6, Thickness reduction factor',
  meanStress: '§3.5.1 (Category III), As-welded: no mean stress correction (f(R) = 1.0)',
  safetyFactor: '§5.3, Table 5.1, Partial safety factor γ_M on fatigue resistance',
});

export const IIW_FAT_CLASSES = Object.freeze({
  90: Object.freeze({ value: 90, label: 'FAT 90 — Load-carrying fillet weld toe (IIW Table 3.3)' }),
  100: Object.freeze({ value: 100, label: 'FAT 100 — Full-penetration or non-load-carrying weld toe (IIW Table 3.3)' }),
});

export const IIW_AMPLITUDE_MODES = Object.freeze({
  CONSTANT: Object.freeze({
    id: 'CONSTANT',
    label: 'Constant amplitude (stops at 1e7 CAFL cut-off)',
    postKneeSlope: null,
    damageLimit: 1.0,
    clause: 'IIW 2016 §3.2 (Fig. 3.1)',
  }),
  VARIABLE: Object.freeze({
    id: 'VARIABLE',
    label: 'Variable amplitude (slope m2 = 5 past 1e7, D <= 0.5)',
    postKneeSlope: 5,
    damageLimit: 0.5,
    clause: 'IIW 2016 §4.3.1 (Fig. 4.1, Table 4.1 & Table 4.2)',
  }),
});

export const IIW_THICKNESS_EXPONENTS = Object.freeze({
  ATTACHMENT_AS_WELDED: Object.freeze({ exponent: 0.3, label: 'As-welded T / cruciform / attachment toe (n = 0.3, IIW Table 3.6)' }),
  BUTT_OR_GROUND: Object.freeze({ exponent: 0.2, label: 'Transverse butt weld or toe-ground T-joint (n = 0.2, IIW Table 3.6)' }),
  FLUSH_OR_LONGITUDINAL: Object.freeze({ exponent: 0.1, label: 'Flush-ground butt, longitudinal weld or plate edge (n = 0.1, IIW Table 3.6)' }),
});

export const IIW_SN_CONSTANTS = Object.freeze({
  referenceCycles: 2e6, // §3.2: FAT class defined at 2 million cycles
  kneeCycles: 1e7, // §3.2 & Table 4.2: knee point N_k = 10^7 cycles (normal stress)
  slopeAboveKnee: 3, // §3.2 & Table 4.2: m1 = 3.00 for Δσ >= Δσ_knee
  slopeVariableBelowKnee: 5, // §4.3.1 & Table 4.2: m2 = 2·m1 − 1 = 5 (modified Palmgren-Miner)
  referenceThicknessMm: 25, // §3.5.2.1 (Eq. 3.6): t_ref = 25 mm
  defaultSafetyFactor: 1.0, // §5.3 & Table 5.1: screening value (1.0–1.40 in Table 5.1)
  defaultExponent: 0.3, // Table 3.6: transverse attachment / T-joint / cruciform as-welded
});

export const FATIGUE_VERDICTS = Object.freeze({
  PASS: 'PASS',
  NEEDS_DETAILED_ASSESSMENT: 'NEEDS_DETAILED_ASSESSMENT',
  NO_VERDICT_CONVERGENCE: 'NO_VERDICT_CONVERGENCE',
  UNREADABLE: 'UNREADABLE',
});

/**
 * IIW 2016 §3.5.2.1 (Eq. 3.6) thickness reduction factor f(t) = (t_ref / t_eff)^n for t_eff > 25 mm.
 * Throws when inputs are not positive numbers.
 */
export function thicknessCorrectionFactor(effectiveThicknessMm, exponent = IIW_SN_CONSTANTS.defaultExponent) {
  const t = Number(effectiveThicknessMm);
  const n = Number(exponent);
  if (!(t > 0) || !Number.isFinite(t)) throw new RangeError(`Effective thickness must be positive, got ${effectiveThicknessMm}`);
  if (!(n >= 0 && n <= 1) || !Number.isFinite(n)) throw new RangeError(`Thickness exponent must be in [0, 1], got ${exponent}`);
  if (t <= IIW_SN_CONSTANTS.referenceThicknessMm) return 1;
  return (IIW_SN_CONSTANTS.referenceThicknessMm / t) ** n;
}

/**
 * Knee stress range (MPa) at N = 10^7 cycles for a given effective design FAT strength.
 */
export function snKneeStress(designFatMpa) {
  const f = Number(designFatMpa);
  if (!(f > 0) || !Number.isFinite(f)) throw new RangeError(`Design FAT must be positive, got ${designFatMpa}`);
  const { referenceCycles, kneeCycles, slopeAboveKnee } = IIW_SN_CONSTANTS;
  return f * (referenceCycles / kneeCycles) ** (1 / slopeAboveKnee);
}

/**
 * Allowable cycles from the IIW 2016 normal-stress S-N curve.
 * - Up to knee (N <= 1e7, Δσ >= Δσ_knee): N = 2e6 * (FAT_d / Δσ)^3  [§3.2, Table 4.2]
 * - Below knee (Δσ < Δσ_knee):
 *   - CONSTANT: stops at CAFL cut-off (returns Infinity, belowCutOff: true)  [§3.2 Fig. 3.1]
 *   - VARIABLE: N = 1e7 * (Δσ_knee / Δσ)^5  [§4.3.1 Eq. 4.5, m2 = 2·m1 − 1 = 5]
 */
export function snAllowableCycles({ deltaSigmaMpa, fat, amplitude = 'CONSTANT', thicknessFactor = 1, gammaM = 1 }) {
  const dSigma = Number(deltaSigmaMpa);
  const fatNum = Number(fat);
  const fT = Number(thicknessFactor);
  const gM = Number(gammaM);
  if (!(fatNum === 90 || fatNum === 100)) throw new RangeError(`FAT must be 90 or 100, got ${fat}`);
  if (!(fT > 0 && fT <= 1) || !Number.isFinite(fT)) throw new RangeError(`Thickness factor must be in (0, 1], got ${thicknessFactor}`);
  if (!(gM > 0) || !Number.isFinite(gM)) throw new RangeError(`Safety factor gamma_M must be positive, got ${gammaM}`);
  if (!(dSigma >= 0) || !Number.isFinite(dSigma)) throw new RangeError(`Stress range must be >= 0, got ${deltaSigmaMpa}`);
  const mode = IIW_AMPLITUDE_MODES[amplitude];
  if (!mode) throw new RangeError(`Amplitude mode must be CONSTANT or VARIABLE, got ${amplitude}`);

  const designFat = (fatNum * fT) / gM;
  const kneeStress = snKneeStress(designFat);
  if (dSigma === 0) {
    return {
      allowableCycles: Infinity,
      designFat,
      kneeStress,
      slopeUsed: null,
      belowCutOff: mode.id === 'CONSTANT',
      belowKnee: true,
    };
  }
  if (dSigma >= kneeStress) {
    const { referenceCycles, slopeAboveKnee } = IIW_SN_CONSTANTS;
    return {
      allowableCycles: referenceCycles * (designFat / dSigma) ** slopeAboveKnee,
      designFat,
      kneeStress,
      slopeUsed: slopeAboveKnee,
      belowCutOff: false,
      belowKnee: false,
    };
  }
  if (mode.id === 'CONSTANT') {
    return {
      allowableCycles: Infinity,
      designFat,
      kneeStress,
      slopeUsed: null,
      belowCutOff: true,
      belowKnee: true,
    };
  }
  const { kneeCycles, slopeVariableBelowKnee } = IIW_SN_CONSTANTS;
  return {
    allowableCycles: kneeCycles * (kneeStress / dSigma) ** slopeVariableBelowKnee,
    designFat,
    kneeStress,
    slopeUsed: slopeVariableBelowKnee,
    belowCutOff: false,
    belowKnee: true,
  };
}

/**
 * Complete IIW hot-spot fatigue screen for a single hot spot.
 * Step 1.1 gate: if convergenceVerdict is 'NOT_CONVERGED' or 'SINGULAR', returns NO fatigue verdict,
 * withholding pass/needs-detailed-assessment and exposing only the convergence flag.
 */
export function evaluateHotSpotFatigue({
  stressRangeMpa,
  fat = 100,
  effectiveThicknessMm,
  thicknessExponent = IIW_SN_CONSTANTS.defaultExponent,
  gammaM = IIW_SN_CONSTANTS.defaultSafetyFactor,
  designCycles = 1e5,
  amplitude = 'CONSTANT',
  convergenceVerdict = 'PASS',
}) {
  const nDesign = Number(designCycles);
  if (!(nDesign >= 0) || !Number.isFinite(nDesign)) throw new RangeError(`Design cycles must be >= 0, got ${designCycles}`);
  const fT = thicknessCorrectionFactor(effectiveThicknessMm, thicknessExponent);
  const blocked = convergenceVerdict === 'NOT_CONVERGED' || convergenceVerdict === 'SINGULAR';
  if (blocked) {
    return {
      fat,
      stressRangeMpa,
      thicknessFactor: fT,
      gammaM,
      designCycles: nDesign,
      amplitude,
      meanStressCorrection: 'As-welded: no mean stress correction (f(R) = 1.0, IIW §3.5.1 Category III)',
      allowableCycles: null,
      usage: null,
      damageLimit: IIW_AMPLITUDE_MODES[amplitude].damageLimit,
      kneeStress: null,
      slopeUsed: null,
      belowCutOff: false,
      belowKnee: false,
      convergenceVerdict,
      verdict: FATIGUE_VERDICTS.NO_VERDICT_CONVERGENCE,
    };
  }
  const sn = snAllowableCycles({ deltaSigmaMpa: stressRangeMpa, fat, amplitude, thicknessFactor: fT, gammaM });
  const mode = IIW_AMPLITUDE_MODES[amplitude];
  const usage = Number.isFinite(sn.allowableCycles) ? nDesign / sn.allowableCycles : 0;
  const pass = sn.belowCutOff || usage <= mode.damageLimit;
  return {
    fat,
    stressRangeMpa,
    thicknessFactor: fT,
    gammaM,
    designCycles: nDesign,
    amplitude,
    meanStressCorrection: 'As-welded: no mean stress correction (f(R) = 1.0, IIW §3.5.1 Category III)',
    allowableCycles: sn.allowableCycles,
    usage,
    damageLimit: mode.damageLimit,
    kneeStress: sn.kneeStress,
    slopeUsed: sn.slopeUsed,
    belowCutOff: sn.belowCutOff,
    belowKnee: sn.belowKnee,
    convergenceVerdict,
    verdict: pass ? FATIGUE_VERDICTS.PASS : FATIGUE_VERDICTS.NEEDS_DETAILED_ASSESSMENT,
  };
}
