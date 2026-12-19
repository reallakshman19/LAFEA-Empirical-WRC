/**
 * Pipe trunnion (dummy leg), the hand check: the local stress in the pipe wall by Kellogg's line-load method, and the
 * trunnion's own stress at the pipe. The same Kellogg equations as the pipe shoe (shoe-kellogg.js, checked against
 * Kellogg, Design Manual, Piping Mechanical, Subject 3810, February 1996, pages 1 to 7: docs/PIPE-SHOE-PLAN.md §9),
 * on a round weld line instead of the shoe's straight lines.
 *
 * A round weld line of radius r, taken as a ring of lines (Kellogg 3810 p. 3 ¶9–10: f = M·c / I, I in length × distance²):
 *   I = π·r³ about any diameter, c = r, length 2π·r, so
 *   fL = ML / (π·r²)  from the moment along the pipe,   fC = MC / (π·r²)  from the moment around it,
 *   fA = FA / (2π·r)  from the force along the trunnion (radial to the pipe).
 * Kellogg adds the loads numerically, signs disregarded (p. 7 note 1). Then, with R the pipe's outside radius:
 *   SL = 1.17·(fL + 1.5·fA)·√R / t^1.5 + P·R / (2T)
 *   SC = 1.17·(√(fL² + (1.5·fC)²) + 1.5·fA)·√R / t^1.5 + P·R / T     (1.5 on fC dropped for a thermal case)
 * (kelloggStresses, shared with the shoe, including its choice K3 on when to combine fL and fC.)
 * Two places:
 *   at the trunnion's weld: r = the trunnion's outside radius, t = the pipe wall (less mill tolerance and corrosion)
 *     plus the pad (less its mill tolerance), T = the pipe wall alone, the same less (K1, Kellogg pp. 1, 2, 13);
 *   at the pad's edge (with a pad): r = the trunnion's outside radius plus the pad width, t = T = the pipe alone.
 * Torsion about the trunnion axis is not part of the line-load method: a torsion is reported, not used (limit 4).
 *
 * The trunnion itself, at the pipe's surface (bending plus axial, as the owner's CRF trunnion workbook takes it):
 *   S = √(ML² + MC²) / Z + |FA| / A, against the trunnion's allowable.
 *
 * The loads: FA along the trunnion (+ away from the pipe), FL along the pipe, FC around it, acting at the trunnion's end,
 * `arm` from the pipe's outside surface; and moments typed at the pipe surface (ML, MC, MT), added to the forces' own.
 * Units: N, mm, MPa. Pure: no DOM.
 */
import { kelloggStresses, lessMillTolerance } from '../shoe/shoe-kellogg.js';

/** Kellogg 3810 Table B note 1 (as read in docs/PIPE-SHOE-PLAN.md §9, K2): the total allowable is at most 30,000 psi. */
export const KELLOGG_ALLOWABLE_CAP = 206.84; // MPa

/** The app's limits on this hand check, numbered as the page shows them. */
export const TRUNNION_HAND_LIMITS = Object.freeze([
  'Kellogg line-load method (Subject 3810 pages 1 to 7) on a round weld line: a screening check of the pipe wall at the weld and at the pad edge. It is not WRC 537 and gives no stress at the 8 WRC points.',
  'Kellogg states no limit on the trunnion-to-pipe size ratio. Past d/D 0.5 the line-load idea (a stiff attachment on a flexible shell) is less sure; the FE beside it is the check there.',
  'The pad is taken as part of the pipe wall at the trunnion (thicknesses added, Kellogg p. 1); no gap, no pad-edge weld of its own.',
  'Torsion about the trunnion is not in the line-load method. A torsion is shown but not used; use WRC 537 (β up to 0.5) or the FE for it.',
  'The trunnion stress is bending plus axial at the pipe surface (the CRF workbook\'s check); shear from the forces and torsion is not added.',
  'Pressure stress is P·R/2T along and P·R/T around, on the pipe wall alone (Kellogg pp. 1, 2, 13).',
]);

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** Line loads (N/mm) on a round weld line of radius r (mm) from ML, MC (N·mm) and FA (N). Magnitudes. */
export function circleLineLoads(r, { ML = 0, MC = 0, FA = 0 }) {
  return {
    fL: Math.abs(ML) / (Math.PI * r * r),
    fC: Math.abs(MC) / (Math.PI * r * r),
    fA: Math.abs(FA) / (2 * Math.PI * r),
  };
}

/** Section of the trunnion: outside diameter and wall (wall 0 or blank: solid). */
export function trunnionSection(outsideDiameter, wall) {
  const D = num(outsideDiameter);
  const w = num(wall);
  const d = w > 0 && w < D / 2 ? D - 2 * w : 0;
  const I = (Math.PI / 64) * (D ** 4 - d ** 4);
  return { D, d, solid: d === 0, A: (Math.PI / 4) * (D ** 2 - d ** 2), I, Z: (2 * I) / D };
}

/** The moments at the pipe surface (N·mm) from the forces at the end and the typed moments. */
export function junctionMoments(loads, arm) {
  const H = num(arm) || 0;
  return {
    ML: (num(loads.FL) || 0) * H + (num(loads.ML) || 0),
    MC: (num(loads.FC) || 0) * H + (num(loads.MC) || 0),
    MT: num(loads.MT) || 0,
    FA: num(loads.FA) || 0,
  };
}

/** Problems that stop the check, as sentences. */
export function trunnionProblems({ pipe, trunnion, pad = null }) {
  const out = [];
  const OD = num(pipe?.outsideDiameter);
  const wall = num(pipe?.wall);
  if (!(OD > 0) || !(wall > 0) || wall >= OD / 2) out.push('The pipe needs an outside diameter and a wall more than 0, the wall less than half the diameter.');
  const tc = lessMillTolerance(wall, pipe?.millTolerance) - (num(pipe?.corrosionAllowance) || 0);
  if (OD > 0 && wall > 0 && !(tc > 0)) out.push('The pipe wall less its mill tolerance and corrosion allowance must be more than 0.');
  const d = num(trunnion?.outsideDiameter);
  if (!(d > 0)) out.push('Enter the trunnion outside diameter.');
  else if (OD > 0 && d > OD) out.push('The trunnion is larger than the pipe: this check is for a trunnion no larger than the pipe.');
  const tw = num(trunnion?.wall);
  if (trunnion?.wall !== '' && trunnion?.wall != null && !(tw >= 0 && (tw === 0 || tw < d / 2))) out.push('The trunnion wall must be 0 (solid) or less than half its diameter.');
  if (!(num(trunnion?.arm) >= 0)) out.push('Enter the trunnion length from the pipe surface to the load (0 or more).');
  if (pad && !(num(pad.width) > 0 && num(pad.thickness) > 0)) out.push('The pad width and thickness must be more than 0, or leave the pad out.');
  return out;
}

/**
 * The Kellogg check for one load case.
 * Input: { pipe: { outsideDiameter, wall, corrosionAllowance, millTolerance: { value, unit } },
 *          trunnion: { outsideDiameter, wall, arm }, pad: null | { width, thickness, millTolerance },
 *          loads: { FA, FL, FC, ML, MC, MT }, pressure, allowable, trunnionAllowable, thermal }
 * `allowable` is the pipe's (already chosen for the load case, any cap applied by the caller); `trunnionAllowable` the
 * trunnion's. Returns { ok, reasons? , places, trunnion, worst, pass, moments }.
 */
export function kelloggTrunnionCheck({ pipe, trunnion, pad = null, loads, pressure = 0, allowable, trunnionAllowable, thermal = false }) {
  const reasons = trunnionProblems({ pipe, trunnion, pad });
  if (!(num(allowable) > 0)) reasons.push('Enter the pipe allowable stress for this load case.');
  if (reasons.length) return { ok: false, reasons };
  const R = num(pipe.outsideDiameter) / 2;
  const tc = lessMillTolerance(num(pipe.wall), pipe.millTolerance) - (num(pipe.corrosionAllowance) || 0);
  const P = num(pressure) || 0;
  const m = junctionMoments(loads, trunnion.arm);
  const r0 = num(trunnion.outsideDiameter) / 2;
  const tPad = pad ? lessMillTolerance(num(pad.thickness), pad.millTolerance) : 0;
  const place = (id, label, r, t) => {
    const f = circleLineLoads(r, m);
    const s = kelloggStresses(f, { t, T: tc, R, P, thermal });
    return { id, label, r, t, T: tc, lineLoads: f, SL: s.SL, SC: s.SC, branch: s.branch, ratioSL: s.SL / allowable, ratioSC: s.SC / allowable };
  };
  const places = [place('WELD', 'At the trunnion weld', r0, tc + tPad)];
  if (pad) places.push(place('PAD_EDGE', "At the pad's edge", r0 + num(pad.width), tc));
  const sec = trunnionSection(trunnion.outsideDiameter, trunnion.wall);
  const bending = Math.hypot(m.ML, m.MC) / sec.Z;
  const axial = Math.abs(m.FA) / sec.A;
  const ta = num(trunnionAllowable);
  const member = { ...sec, bending, axial, S: bending + axial, allowable: ta > 0 ? ta : NaN, ratio: ta > 0 ? (bending + axial) / ta : NaN };
  const all = places.flatMap((p) => [{ place: p.id, stress: 'SL', ratio: p.ratioSL }, { place: p.id, stress: 'SC', ratio: p.ratioSC }]);
  if (Number.isFinite(member.ratio)) all.push({ place: 'TRUNNION', stress: 'S', ratio: member.ratio });
  const worst = all.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  const notes = [];
  if (m.MT !== 0) notes.push('A torsion about the trunnion was entered. Kellogg\'s line-load method has no torsion term, so it is not in these stresses (limit 4).');
  return { ok: true, R, tc, places, trunnion: member, worst, pass: worst.ratio <= 1, moments: m, notes };
}

/** WRC 537 β for a round attachment on this pipe: 0.875·ro / Rm on the corroded wall (as wrc-calc.js). */
export function trunnionBeta(pipe, trunnion) {
  const T = num(pipe.wall) - (num(pipe.corrosionAllowance) || 0);
  const Rm = (num(pipe.outsideDiameter) - T) / 2;
  return { beta: (0.875 * num(trunnion.outsideDiameter)) / 2 / Rm, dOverD: num(trunnion.outsideDiameter) / num(pipe.outsideDiameter), Rm, T };
}
