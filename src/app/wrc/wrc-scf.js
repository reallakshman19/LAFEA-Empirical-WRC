/**
 * Step E3: the stress concentration factors Kn and Kb, typed (the default) or worked out from WRC 537
 * Appendix B (decision 18).
 *
 * Source: WRC Bulletin 537 (2013), Appendix B, printed pages 171-174 (PDF pages 183-186) and Figure B-2
 * (printed page 176). The licensed PDF is not in this repository.
 *  - Kn, membrane ("tension" curve of Figure B-2), eq. B.54: KT = 1 + [1 / (5.6·r/h)]^0.65.
 *  - Kb, bending ("bending" curve of Figure B-2), eq. B.56: KB = 1 + [1 / (9.4·r/h)]^0.80. B.2 gives it as
 *    more consistent with Peterson's data than Heywood's B.55, and somewhat conservative.
 *  - Both for a plate of "infinite" width (H much larger than h), with h = 2T for the vessel shell (B.2).
 *    So the factors depend only on r/T, the abscissa of Figure B-2 (r/T from about 0.04 to 3.5).
 *  - r is the fillet radius between the attachment and the shell, r_A at point A of Figure B-4 (B.3.1).
 *  - B.4: a structural attachment is treated the same way as a nozzle.
 *
 * B.3.1 applies the factors to the stresses perpendicular to the change in section. The app multiplies the
 * membrane and bending load stresses in both directions, as WRC 537 eq. 1 and typed values do (owner,
 * 2026-12-06): conservative, and the same meaning whichever way Kn and Kb were found.
 * T is the wall the calculation uses at that location (corroded; with a pad, shell + pad at the attachment).
 * Pure functions, no DOM.
 */

export const WRC_SCF_METHODS = Object.freeze({
  TYPED: 'Typed values',
  APPENDIX_B: 'From fillet radius',
});

/** The r/T range Figure B-2 covers. Outside it the factors are still worked out, with a warning. */
export const APPENDIX_B_RANGE = Object.freeze({ minimum: 0.04, maximum: 3.5 });

/** The method a case asks for; anything else (an old file, a blank) is TYPED. */
export function scfMethod(input) {
  return input?.scfMethod === 'APPENDIX_B' ? 'APPENDIX_B' : 'TYPED';
}

/** Eq. B.54, tension, H infinite. `rOverH` is r/h. */
export function appendixBTension(rOverH) {
  return 1 + (1 / (5.6 * rOverH)) ** 0.65;
}

/** Eq. B.56, bending, H infinite (the Figure B-2 bending curve). `rOverH` is r/h. */
export function appendixBBending(rOverH) {
  return 1 + (1 / (9.4 * rOverH)) ** 0.80;
}

/** Kn and Kb at the shell for a fillet radius r on a wall T (h = 2T). */
export function appendixBFactors(r, T) {
  const h = 2 * T;
  const rOverT = r / T;
  const rOverH = r / h;
  return {
    r, T, h, rOverT, rOverH,
    Kn: appendixBTension(rOverH),
    Kb: appendixBBending(rOverH),
    inRange: rOverT >= APPENDIX_B_RANGE.minimum && rOverT <= APPENDIX_B_RANGE.maximum,
  };
}

/**
 * Kn and Kb for one location. Returns { method, Kn, Kb, appendixB, reasons }; `reasons` holds plain-language
 * texts when the input is not usable (the caller turns them into blocked reasons).
 */
export function resolveScf(input, T) {
  if (scfMethod(input) !== 'APPENDIX_B') {
    const Kn = numOr(input?.Kn, 1);
    const Kb = numOr(input?.Kb, 1);
    const reasons = Kn > 0 && Kb > 0 ? [] : ['Kn and Kb must be positive numbers (use 1 if you have no value).'];
    return { method: 'TYPED', Kn, Kb, appendixB: null, reasons };
  }
  const r = Number(input?.filletRadius);
  const blank = input?.filletRadius === '' || input?.filletRadius == null;
  if (blank || !(r > 0)) {
    return { method: 'APPENDIX_B', Kn: NaN, Kb: NaN, appendixB: null, reasons: ['The fillet radius must be a positive number for Kn and Kb from Appendix B.'] };
  }
  if (!(T > 0)) return { method: 'APPENDIX_B', Kn: NaN, Kb: NaN, appendixB: null, reasons: [] }; // the wall is refused elsewhere
  const appendixB = appendixBFactors(r, T);
  return { method: 'APPENDIX_B', Kn: appendixB.Kn, Kb: appendixB.Kb, appendixB, reasons: [] };
}

/**
 * The note for a result's warnings. `fmt(value, digits)` and `len(mm, digits)` / `lengthUnit` format in the
 * case's units.
 */
export function scfWarnings(scf, { fmt, len, lengthUnit }) {
  if (scf.method !== 'APPENDIX_B') {
    return scf.Kn !== 1 || scf.Kb !== 1
      ? [`User-supplied stress concentration factors: Kn = ${fmt(scf.Kn, 3)} (membrane), Kb = ${fmt(scf.Kb, 3)} (bending). They multiply the WRC load stresses only, not the pressure or shear stress.`]
      : [];
  }
  const a = scf.appendixB;
  const out = [`Kn = ${fmt(a.Kn, 3)} and Kb = ${fmt(a.Kb, 3)} from WRC 537 Appendix B (eqs. B.54 and B.56, Figure B-2), `
    + `fillet radius r = ${len(a.r, 2)} ${lengthUnit} on the wall T = ${len(a.T, 2)} ${lengthUnit} (r/T = ${fmt(a.rOverT, 3)}). `
    + 'They multiply the membrane and bending load stresses in both directions, not the pressure or shear stress; Appendix B §B.3.1 applies them to the stress perpendicular to the weld only, so this is conservative. '
    + 'WRC 537 §2 gives these factors for brittle materials and fatigue: they make the code check stricter than the plain WRC 537 check.'];
  if (a.rOverT < APPENDIX_B_RANGE.minimum) {
    out.push(`r/T = ${fmt(a.rOverT, 3)} is below ${APPENDIX_B_RANGE.minimum}, off the top of Figure B-2 (factors above about 5). The formulas were used as they stand; check the fillet radius.`);
  } else if (a.rOverT > APPENDIX_B_RANGE.maximum) {
    out.push(`r/T = ${fmt(a.rOverT, 3)} is above ${APPENDIX_B_RANGE.maximum}, past the end of Figure B-2. The formulas were extended beyond the chart.`);
  }
  return out;
}

function numOr(value, fallback) {
  if (value === '' || value == null) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}
