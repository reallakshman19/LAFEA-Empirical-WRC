/**
 * Decision 25, batch 2b: the local stress in the pipe at a shoe, by Kellogg's line-load method (Kellogg, Design
 * Manual, Piping Mechanical, Subject 3810, "Design of pipe attachments"). Checked against those pages equation by
 * equation (PR 4, docs/PIPE-SHOE-PLAN.md §Kellogg 3810): where the owner's workbook differs from them, the app follows
 * Kellogg and names the difference (K1, K2), except K3, kept on the safe side.
 *
 * The shoe's moments and vertical load become line loads on a weld outline (weld-outline.js): fL from ML, fC from MC,
 * fA from W. Each gives a stress in the pipe wall of the form k·f·√R / t^1.5, plus the pressure stress:
 *   SL = 1.17·(fL + 1.5·fA)·√R / t^1.5 + P·R / (2T)                      (along the pipe)
 *   SC = 1.17·(√(fL² + (k·fC)²) + 1.5·fA)·√R / t^1.5 + P·R / T           (around it; k = 1.5, or 1 in a thermal case)
 *        or, when fL ≥ 3·fC and fC ≥ 2·fL (only when both are zero), 1.75·(fC + fA)·√R / t^1.5 + P·R / T.
 * R is the pipe's outside radius. t is the wall that bends (with the pad, at the shoe); T is the pipe's own wall, which
 * carries the pressure: Kellogg 3810 pages 1, 2 and 13 (K1; the workbook used t, so with a pad its pressure stress at
 * the shoe was too low). K3: Kellogg's Table A note 2 takes fL and fC separately when fL ≥ 3·fC or fC ≥ 2·fL; the
 * workbook's test reads "and", so the resultant is used almost always, which is never lower (by at most 4.3 % on the
 * standard shoes). The app keeps the resultant and says so.
 * Two places are checked:
 *   at the shoe: the line loads on the shoe's own outline, t = the pipe wall less corrosion and mill tolerance, plus the
 *     pad less its mill tolerance (Kellogg takes off corrosion only: taking off the mill tolerance too is on the safe
 *     side); T = the pipe wall alone, the same less;
 *   at the pad's edge (with a pad): the line loads on the pad's outline (a rectangle of lines), t = T = the pipe alone.
 * The allowable comes in already chosen for the load case (the owner's criteria set, batch 3). Units: N, mm, MPa.
 * Pure: no DOM.
 */
import { wallProblems } from '../ui-kit/possible-size.js';
import { lineLoads, outlineProperties } from './weld-outline.js';

/** A thickness less its mill tolerance: `{ value, unit: '%' | 'mm' }`, % of the nominal thickness. */
export function lessMillTolerance(nominal, mill) {
  const v = Number(mill?.value) || 0;
  return mill?.unit === '%' ? nominal - (v * nominal) / 100 : nominal - v;
}

/** The pad's weld outline: a rectangle of lines, `length` along the pipe and `width` around it. */
export function padOutline(pad) {
  const b = Number(pad.length);
  const d = Number(pad.width);
  return outlineProperties([
    { x1: 0, y1: 0, x2: b, y2: 0 }, { x1: 0, y1: d, x2: b, y2: d },
    { x1: 0, y1: 0, x2: 0, y2: d }, { x1: b, y1: 0, x2: b, y2: d },
  ]);
}

/**
 * SL and SC at one place from its line loads (N/mm), the bending wall t (mm), the pipe's own wall T for the pressure
 * stress (mm; t when not given), radius R (mm), pressure P (MPa).
 */
export function kelloggStresses({ fL, fC, fA }, { t, T = t, R, P, thermal = false }) {
  const shape = Math.sqrt(R) / t ** 1.5;
  const SL = 1.17 * (fL + 1.5 * fA) * shape + (P * R) / (2 * T);
  const k = thermal ? 1 : 1.5;
  const combined = fL < 3 * fC || fC < 2 * fL;
  const SC = combined
    ? 1.17 * (Math.sqrt(fL ** 2 + (k * fC) ** 2) + 1.5 * fA) * shape + (P * R) / T
    : 1.75 * (fC + fA) * shape + (P * R) / T;
  return { SL, SC, branch: combined ? '1.17' : '1.75' };
}

/**
 * The Kellogg check of one shoe and one load case. Input:
 *   pipe: { outsideDiameter, wall, corrosionAllowance, millTolerance: { value, unit } }
 *   pad: null | { width (around), length (along), thickness, millTolerance }
 *   outline: the shoe's weld outline (shoeOutline(plates))
 *   height: from the pipe surface to the line of the horizontal loads (mm)
 *   loads: { W (vertical), WL (axial stop), WC (lateral guide) } in N
 *   pressure (MPa), allowable (MPa), thermal (a thermal load case combines fL and fC without the 1.5)
 * Returns { ok, reasons?, places: [{ id, label, t, T, lineLoads, SL, SC, ratioSL, ratioSC }], worst, pass }.
 */
export function kelloggShoeCheck({ pipe, pad = null, outline, height, loads, pressure = 0, allowable, thermal = false }) {
  const reasons = [];
  const R = Number(pipe.outsideDiameter) / 2;
  const tc = lessMillTolerance(Number(pipe.wall), pipe.millTolerance) - (Number(pipe.corrosionAllowance) || 0);
  if (!(R > 0)) reasons.push('Enter the pipe outside diameter.');
  reasons.push(...wallProblems(['The pipe', pipe.outsideDiameter, pipe.wall]));
  if (!(tc > 0)) reasons.push('The pipe wall less its mill tolerance and corrosion allowance must be more than 0.');
  if (!(allowable > 0)) reasons.push('Enter the allowable stress for this load case.');
  const ML = (Number(loads.WL) || 0) * (Number(height) || 0);
  const MC = (Number(loads.WC) || 0) * (Number(height) || 0);
  const W = Number(loads.W) || 0;
  const shoeLoads = lineLoads(outline, { ML, MC, W });
  if (!shoeLoads.ok) reasons.push(...shoeLoads.reasons);
  if (reasons.length) return { ok: false, reasons };
  const P = Number(pressure) || 0;
  const place = (id, label, f, t) => {
    const s = kelloggStresses(f, { t, T: tc, R, P, thermal });
    return { id, label, t, T: tc, lineLoads: f, SL: s.SL, SC: s.SC, branch: s.branch, ratioSL: s.SL / allowable, ratioSC: s.SC / allowable };
  };
  const tShoe = pad ? tc + lessMillTolerance(Number(pad.thickness), pad.millTolerance) : tc;
  const places = [place('SHOE', 'At the shoe', shoeLoads, tShoe)];
  if (pad) places.push(place('PAD_EDGE', "At the pad's edge", lineLoads(padOutline(pad), { ML, MC, W }), tc));
  const all = places.flatMap((p) => [{ place: p.id, stress: 'SL', ratio: p.ratioSL }, { place: p.id, stress: 'SC', ratio: p.ratioSC }]);
  const worst = all.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  return { ok: true, R, places, worst, pass: worst.ratio <= 1, moments: { ML, MC } };
}
