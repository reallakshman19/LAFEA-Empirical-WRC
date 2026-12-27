/**
 * The attachment's side of the weld fillet: WRC 537 Appendix B §B.4, with Kn and Kb from the fillet radius.
 *
 * The factors of wrc-scf.js with h = 2T belong to the shell at the foot of the fillet (point A of Figure B-4, §B.3.1).
 * The other end of the fillet, where it runs into the attachment (point C of Figure B-6), can be critical too. §B.4:
 * take the ordinary P/A and M·c/I stress in the attachment and apply the factors of Figure B-2 to it, here with the
 * attachment's own size as h: its outside diameter dn (§B.2; the figure's abscissa is then 2·r/dn). So
 *   peak = Kn·|P|/A + Kb·M/Z, with M the resultant of the two bending moments.
 * It is a separate stress in the attachment. It is never put on the shell stresses, whose factors are the shell's own,
 * and it changes no other result.
 *
 * Where it is not given:
 *  - a thin, flexible nozzle or pipe: §B.4 says the treatment "would not be proper" there, and is for one that is thick
 *    in relation to its diameter. It sets no number; rm/t above 10, the usual limit of a thin wall, is used here
 *    (judgement), and every hollow attachment at or below it is shown with the caution;
 *  - a rectangular attachment: the footprint entered includes the weld legs, so the plate's own section is not known;
 *  - a pad's outer edge has no attachment side.
 * Torsion, shear and pressure are not part of §B.4 and not included. There is no limit to compare with: a peak stress is
 * for a fatigue check. Pure functions, no DOM.
 */
import { attachmentWall } from './wrc-attachment-wall.js';
import { APPENDIX_B_RANGE, appendixBBending, appendixBTension, scfMethod } from './wrc-scf.js';

/** rm/t above this is taken as a thin, flexible wall, where §B.4 does not apply. */
export const ATTACHMENT_SIDE_THIN = 10;

/**
 * For one load case: `loads` in N and N·mm ({ P, Mc, Ml }), lengths of `input` in mm. Null unless Kn and Kb come from a
 * usable fillet radius. Otherwise { status, ... }:
 *  - RECTANGULAR: nothing more;
 *  - every round one: r, d, abscissa (2·r/d), inRange (of Figure B-2), Kn, Kb, hollow;
 *  - NO_WALL (a hollow one with no usable wall thickness) and THIN ({ t, gamma }): no stress;
 *  - OK: t and gamma when hollow, A, Z, axial = |P|/A, bending = M/Z, nominal = their sum, peak.
 */
export function attachmentSide(input, loads) {
  const r = Number(input?.filletRadius);
  if (scfMethod(input) !== 'APPENDIX_B' || !(r > 0)) return null;
  if (input.attachmentType === 'RECTANGULAR') return { status: 'RECTANGULAR' };
  const d = Number(input.attachmentOutsideDiameter);
  if (!(d > 0)) return null;
  const hollow = input.attachmentType !== 'TRUNNION' || input.trunnionConstruction === 'HOLLOW';
  const abscissa = 2 * r / d;
  const base = {
    r, d, abscissa, hollow,
    inRange: abscissa >= APPENDIX_B_RANGE.minimum && abscissa <= APPENDIX_B_RANGE.maximum,
    Kn: appendixBTension(r / d), Kb: appendixBBending(r / d),
  };
  let inside = 0;
  let wall = {};
  if (hollow) {
    const { t } = attachmentWall(input);
    if (!(t > 0) || !(t < d / 2)) return { ...base, status: 'NO_WALL' };
    wall = { t, gamma: (d - t) / (2 * t) };
    if (wall.gamma > ATTACHMENT_SIDE_THIN * (1 + 1e-9)) return { ...base, ...wall, status: 'THIN' };
    inside = d - 2 * t;
  }
  const A = Math.PI * (d ** 2 - inside ** 2) / 4;
  const Z = Math.PI * (d ** 4 - inside ** 4) / (32 * d);
  const axial = Math.abs(loads.P) / A;
  const bending = Math.hypot(loads.Mc, loads.Ml) / Z;
  return { ...base, ...wall, status: 'OK', A, Z, axial, bending, nominal: axial + bending, peak: base.Kn * axial + base.Kb * bending };
}

export const ATTACHMENT_SIDE_TITLE = 'Attachment side of the weld fillet';

/** What the lines saying that the attachment's stresses are not calculated add when this one is given. */
export function attachmentSideException(a) { return a?.status === 'OK' ? ', apart from the peak in it at the weld fillet (Appendix B §B.4)' : ''; }

/** Why there is no stress, or the cautions with it: plain-language lines. `noun` is nozzle or trunnion. */
export function attachmentSideNotes(a, { fmt, noun = 'attachment' }) {
  if (a.status === 'RECTANGULAR') return ['Not given for a rectangular attachment: its footprint as entered includes the weld legs, so the plate\'s own section is not known.'];
  const out = [];
  if (a.status === 'NO_WALL') out.push(`Enter the ${noun}'s wall thickness, less than its outside radius, for the stress in it.`);
  if (a.status === 'THIN') {
    out.push(`No stress is given: the ${noun}'s wall is thin (rm/t = ${fmt(a.gamma, 1)}, above ${ATTACHMENT_SIDE_THIN}). WRC 537 §B.4 says this method is not proper for a thin, flexible nozzle, which bends through its wall; use FE or a code rule. The limit of ${ATTACHMENT_SIDE_THIN} is judgement.`);
  }
  if (a.status === 'OK') {
    out.push(`WRC 537 Appendix B §B.4: Kn × P/A + Kb × M/Z in the ${noun} itself, where the fillet meets it. A peak stress for a fatigue check, so it has no limit here and is not in the code check. Torsion, shear and pressure are not included, and the weld is not checked.`);
    if (a.hollow) out.push(`§B.4 allows this only for a ${noun} that is thick in relation to its diameter (here rm/t = ${fmt(a.gamma, 1)}). A thinner one bends through its wall, and the real stress is then higher.`);
  }
  if (!a.inRange) {
    out.push(a.abscissa < APPENDIX_B_RANGE.minimum
      ? `2r/d = ${fmt(a.abscissa, 3)} is below ${APPENDIX_B_RANGE.minimum}, off the top of Figure B-2. The formulas were used as they stand; check the fillet radius.`
      : `2r/d = ${fmt(a.abscissa, 3)} is above ${APPENDIX_B_RANGE.maximum}, past the end of Figure B-2. The formulas were extended beyond the chart.`);
  }
  return out;
}
