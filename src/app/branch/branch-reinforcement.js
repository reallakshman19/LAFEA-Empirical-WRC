/**
 * Branch connection: reinforcement of a welded branch for internal pressure, ASME B31.3 para. 304.3.3 (area
 * replacement), as the owner's CRF workbook PEC-EN-VSS-L-3478 computes it (Appendix 1, read formula by formula; the
 * workbook cites B31.3-2008). Pure; no DOM. Units: mm, MPa, degrees.
 *
 *  th = P·Dh / (2(Sh·Eh·Wh + P·Yh)),  tb the same for the branch (304.1.2 eq. 3a, D the outside diameter);
 *  Th = T̄h(1 − mill %) − mill mm,  Tb and Tr the same (the pad takes the run's mill tolerance);
 *  L4 = min(2.5(Th − c), 2.5(Tb − c) + Tr);  d1 = (Db − 2(Tb − c)) / sin β;
 *  d2 = min(max(d1, (Tb − c) + (Th − c) + d1/2), Dh);
 *  A1 = th·d1·(2 − sin β);  A2 = (2d2 − d1)(Th − th − c);  A3 = 2·L4·(Tb − tb − c) / sin β, times Sb/Sh when Sb < Sh;
 *  A4 = pad + welds: pad Treff·(Dreff − Db / sin β), Treff = min(Tr, L4), Dreff = min(Dr, 2d2); the branch fillet
 *       (throat tc = min(0.7·T̄b, 6 mm), legs tc/0.707, two of them: 2·tc²) and the pad fillet (throat 0.5·T̄r: 2·tr²),
 *       each cut back where it reaches past the zone as the workbook does;
 *  adequate when A2 + A3 + A4 ≥ A1.
 * The branch fillet is cut where Tr + tc·√2 passes L4 (to 0 when the pad alone fills L4); the pad fillet where
 * Dr/2 + tr·√2 passes d2 (to 0 when the pad already reaches d2). Both as the workbook, which is an approximation of
 * "the part of the weld inside the zone".
 */
import { wallProblems } from '../ui-kit/possible-size.js';

const rad = (deg) => (deg * Math.PI) / 180;
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

export const BRANCH_HAND_LIMITS = Object.freeze([
  'ASME B31.3 304.3.3 area replacement for internal pressure only, as the CRF workbook does it (B31.3-2008 wording).',
  'B31.3 304.3.1 limits: run Dh/Th below 100 with Db/Dh at most 1, or, with Dh/Th 100 or more, Db less than Dh/2; branch angle 45 to 90 degrees; the branch axis crosses the run axis.',
  'The pad has the run\'s allowable stress and mill tolerance (workbook notes 6.6 and 6.7).',
  'Fillet welds at 45 degrees, at the least sizes of B31.3 328.5.4 (branch throat the lesser of 0.7·T̄b and 6 mm; pad throat 0.5·T̄r).',
  'Not checked: external pressure, extruded outlets (304.3.4), multiple openings (304.3.3(f)), and the minimum weld sizes needed by other loads.',
]);

/** Minimum wall from the nominal: a mill tolerance in % or in mm (not both). */
export function minimumWall(nominal, millPercent = 0, millMm = 0) {
  return nominal * (1 - (num(millPercent) || 0) / 100) - (num(millMm) || 0);
}

/** Pressure design thickness, B31.3 304.1.2 eq. (3a), D the outside diameter. */
export function pressureThickness(P, D, S, E = 1, W = 1, Y = 0.4) {
  return (P * D) / (2 * (S * E * W + P * Y));
}

/**
 * The calculation. Input (mm, MPa, degrees):
 *  { P, header: { D, T, S, E, W, Y, c, millPercent, millMm }, branch: { same }, angle, pad: { D, T } | null }
 * Returns every intermediate, the areas, the verdict and the 304.3.1 applicability, or { ok: false, reasons }. A size that
 * cannot exist is refused: a wall of half the diameter or more, no wall left after tolerance and corrosion (two negative
 * numbers would multiply to spare area), or a pad that does not reach past the branch (its area would be negative).
 */
export function branchReinforcement(input) {
  const h = input.header ?? {};
  const b = input.branch ?? {};
  const P = num(input.P);
  const beta = num(input.angle);
  const reasons = [];
  for (const [part, x] of [['run', h], ['branch', b]]) {
    if (!(num(x.D) > 0) || !(num(x.T) > 0)) reasons.push(`Enter the ${part} pipe's outside diameter and nominal wall.`);
    if (!(num(x.S) > 0)) reasons.push(`Enter the ${part} pipe's allowable stress.`);
    if ((num(x.millPercent) || 0) > 0 && (num(x.millMm) || 0) > 0) reasons.push(`Give the ${part} pipe's mill tolerance in % or in mm, not both.`);
  }
  if (!(P > 0)) reasons.push('Enter the design pressure (internal, more than 0).');
  if (!(beta > 0 && beta <= 90)) reasons.push('The branch angle must be more than 0 and at most 90 degrees.');
  reasons.push(...wallProblems(['The run pipe', h.D, h.T], ['The branch pipe', b.D, b.T]));
  if (reasons.length) return { ok: false, reasons };
  const sinB = Math.sin(rad(beta));
  const ch = num(h.c) || 0;
  const cb = num(b.c) || 0;
  const th = pressureThickness(P, h.D, h.S, num(h.E) || 1, num(h.W) || 1, h.Y ?? 0.4);
  const tb = pressureThickness(P, b.D, b.S, num(b.E) || 1, num(b.W) || 1, b.Y ?? 0.4);
  const Th = minimumWall(h.T, h.millPercent, h.millMm);
  const Tb = minimumWall(b.T, b.millPercent, b.millMm);
  if (!(Th - ch > 0)) reasons.push('The run pipe has no wall left after its mill tolerance and corrosion allowance.');
  if (!(Tb - cb > 0)) reasons.push('The branch pipe has no wall left after its mill tolerance and corrosion allowance.');
  const pad = input.pad ? { D: num(input.pad.D), T: num(input.pad.T) } : null;
  if (pad && !(pad.D > 0 && pad.T > 0)) reasons.push('The pad needs an outside diameter and a thickness more than 0, or take the pad out.');
  else if (pad && pad.D <= b.D / sinB) reasons.push(`The pad cannot exist: its outside diameter, ${pad.D} mm, does not reach past the branch, which is ${Number((b.D / sinB).toFixed(1))} mm long on the run.`);
  if (reasons.length) return { ok: false, reasons };
  const Tr = pad ? minimumWall(pad.T, h.millPercent, h.millMm) : 0;
  const L4 = Math.min(2.5 * (Th - ch), 2.5 * (Tb - cb) + Tr);
  const d1 = (b.D - 2 * (Tb - cb)) / sinB;
  const d2 = Math.min(Math.max(d1, Tb - cb + (Th - ch) + d1 / 2), h.D);
  const A1 = th * d1 * (2 - sinB);
  const A2 = (2 * d2 - d1) * (Th - th - ch);
  const A3full = (2 * L4 * (Tb - tb - cb)) / sinB;
  const A3 = Math.min(A3full, A3full * (b.S / h.S));
  // A4: the pad and the fillet welds.
  const Dreff = pad ? Math.min(pad.D, 2 * d2) : 0;
  const Treff = pad ? Math.min(Tr, L4) : 0;
  const padArea = pad ? Treff * (Dreff - b.D / sinB) : 0;
  const tc = Math.min(0.7 * b.T, 6);
  const branchWeldFull = 2 * tc ** 2;
  const reachUp = Tr + tc * Math.SQRT2;
  const branchWeld = reachUp > L4 ? (Tr < L4 ? branchWeldFull - (reachUp - L4) ** 2 : 0) : branchWeldFull;
  const tr = pad ? 0.5 * pad.T : 0;
  const padWeldFull = 2 * tr ** 2;
  const reachOut = (pad ? pad.D / 2 : 0) + tr * Math.SQRT2;
  const padWeld = pad ? (reachOut > d2 ? (pad.D / 2 < d2 ? padWeldFull - (reachOut - d2) ** 2 : 0) : padWeldFull) : 0;
  const A4 = padArea + branchWeld + padWeld;
  const available = A2 + A3 + A4;
  const DhTh = h.D / Th;
  const applicability = [];
  if (DhTh < 100) { if (!(b.D / h.D <= 1)) applicability.push(`The branch is larger than the run (Db/Dh ${(b.D / h.D).toFixed(2)}): B31.3 304.3.1 needs Db/Dh at most 1.`); }
  else if (!(b.D < h.D / 2)) applicability.push(`The run is thin (Dh/Th ${DhTh.toFixed(0)}, 100 or more): B31.3 304.3.1 then needs the branch smaller than half the run.`);
  if (beta < 45) applicability.push(`The branch angle ${beta} degrees is below the 45 degrees B31.3 304.3.1 allows.`);
  const notes = [];
  if (A2 < 0) notes.push('The run has less wall than pressure needs (A2 below 0): the run itself does not hold the pressure.');
  if (A3full < 0) notes.push('The branch has less wall than pressure needs (A3 below 0).');
  return {
    ok: true,
    th, tb, Th, Tb, Tr, L4, d1, d2, Dreff, Treff, tc, tr,
    areas: { A1, A2, A3, A3full, A4, padArea, branchWeld, branchWeldFull, padWeld, padWeldFull },
    required: A1, available, ratio: A1 / available, adequate: A1 <= available,
    applicability, inRange: applicability.length === 0, notes, DhTh, sinB,
  };
}

/** The CRF workbook's own example (its Appendix 1, row 35), for the tab's default and the check. Pressure in MPa. */
export const WORKBOOK_EXAMPLE = Object.freeze({
  P: 0.35, // 3.5 bar g
  designTemperature: 115,
  header: Object.freeze({ D: 168.3, T: 3.4, S: (19.8 / 145) * 1000, E: 1, W: 1, Y: 0.4, c: 0, millPercent: 12.5, millMm: 0 }),
  branch: Object.freeze({ D: 114.3, T: 3.05, S: (19.8 / 145) * 1000, E: 1, W: 1, Y: 0.4, c: 0, millPercent: 12.5, millMm: 0 }),
  angle: 45,
  pad: Object.freeze({ D: 228, T: 3.4 }),
});
