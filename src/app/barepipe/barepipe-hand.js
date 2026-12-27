/**
 * Bare pipe on a bearing (shell indentation), the hand check: the owner's CRF workbook "Bare Pipe - Local Loading"
 * (Stress tool box, Pipe Shell Indentation), read back from its cached results (the .xls holds no readable formulas
 * here), and the same check with Kellogg's factor on a radial line load, for comparison.
 *
 * The workbook:
 *   f = Fa / 2(L + W)                (N/mm: the bearing load spread on the footprint's outline, L along the pipe, W around)
 *   S = 1.17 · f · √R / t^1.5        (MPa: R the pipe's outside radius, t the effective wall)
 *   S ≤ 0.67 · Sh
 * with t = (Tnom − mill tolerance − corrosion) + (pad − pad tolerance), tolerances in mm, as its labels read (its
 * example has every tolerance, the corrosion and the pad at 0, so this is not confirmed by a number).
 *
 * Where 1.17 comes from (the workbook does not say): it is Kellogg's line-load constant (Design Manual, Piping
 * Mechanical, Subject 3810, p. 1 ¶2; docs/PIPE-SHOE-PLAN.md §9), and it is the long-cylinder result for a load f per
 * unit length spread round a circumference: the wall bends along the pipe with M = f/(4λ), λ⁴ = 3(1 − ν²)/(R²t²), so
 * σ = 6M/t² = 1.5/[3(1 − ν²)]^¼ · f·√R / t^1.5 = 1.1669·f·√R / t^1.5 at ν = 0.3 (Timoshenko and Woinowsky-Krieger,
 * Theory of Plates and Shells, the long cylinder under a load along a circular section). `ringConstant` gives it.
 * That result is for a ring load; the workbook puts the bearing's load on its outline, as Kellogg does for an
 * attachment. Kellogg's Table A (3810 pp. 4 to 7) then takes 1.5·fA for a radial line load (the shoe check does);
 * the workbook leaves the 1.5 out. Both are shown, beside the check: since 2026-12-26 the shell theory decides (barepipe-check.js).
 *
 * The 0.67·Sh limit and the bearing-width table are the workbook's; neither states a source.
 * Pure; no DOM. Units: mm, N, MPa.
 */
import { wallProblems } from '../ui-kit/possible-size.js';

/** The workbook's lookup: nominal size (in) → bearing width W (mm) and pipe radius R = OD/2 (mm). */
export const BARE_PIPE_TABLE = Object.freeze([
  [1, 0.508, 16.7], [1.5, 0.762, 24.15], [2, 1.016, 30.15], [3, 1.27, 44.45], [4, 1.778, 57.15], [6, 2.54, 84.15],
  [8, 3.302, 109.55], [10, 3.81, 136.55], [12, 4.826, 161.9], [14, 5.588, 177.8], [16, 6.35, 203.2], [18, 7.112, 228.6],
  [20, 7.874, 254], [24, 9.398, 304.8], [28, 11, 355.6], [30, 11.938, 381], [34, 13.208, 431.8], [36, 14.224, 457.2],
  [42, 16.51, 533.4],
].map(([nps, width, radius]) => Object.freeze({ nps, width, radius })));

export const WORKBOOK_CONSTANT = 1.17;
export const WORKBOOK_ALLOWABLE_FACTOR = 0.67;
export const KELLOGG_RADIAL_FACTOR = 1.5;

/** The workbook's row for a nominal size, or null. */
export const tableRow = (nps) => BARE_PIPE_TABLE.find((row) => Math.abs(row.nps - Number(nps)) < 1e-9) ?? null;

/** 1.5 / [3(1 − ν²)]^¼: the long-cylinder ring-load constant (1.1669 at ν = 0.3). */
export function ringConstant(nu = 0.3) {
  return 1.5 / (3 * (1 - nu * nu)) ** 0.25;
}

export const BARE_PIPE_HAND_LIMITS = Object.freeze([
  'The workbook\'s formula is Kellogg\'s line-load method: the bearing\'s load is spread evenly on the outline of its footprint (2·(L + W)), and each unit length is taken to bend the wall as a load all round the pipe would. It is not a contact analysis.',
  'Its constant 1.17 is the long-cylinder ring-load result at Poisson\'s ratio 0.3 (1.1669), with R the outside radius; the workbook does not say where it comes from.',
  'Kellogg\'s Table A takes 1.5 times a radial line load; the workbook does not. The line with Kellogg\'s factor is shown for comparison only.',
  'The bearing width W (the contact width round the pipe) is the workbook\'s table by pipe size; its source is not stated. The 0.67·Sh limit is the workbook\'s; it does not state a source either.',
  'Since 2026-12-26 it does not decide: it leaves out the bending round the pipe, and shell theory gives 3.6 to 6.5 times its stress on the cases recorded in docs/BARE-PIPE.md.',
  'No pressure, no beam bending of the pipe, no friction or axial load: the bearing load only.',
  'The pad (if any) is added to the wall, as the workbook does; its size is not used by the hand check.',
]);

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/**
 * The workbook's check. Input (mm, N, MPa): R (outside radius), Tnom, tolerance, corrosion, padThickness,
 * padTolerance, length (L, along the pipe), width (W, around), load (Fa, the bearing's load on the pipe), Sh; and
 * padSize { length, width } when there is a pad: one that does not reach round the bearing is refused, as the FE does.
 * Returns { ok, reasons } or { ok, T, padMin, t, f, S, allowable, ratio, pass, kellogg: { S, ratio, pass } }.
 */
export function barePipeHandCheck(input) {
  const R = num(input.R);
  const Tnom = num(input.Tnom);
  const tol = num(input.tolerance) || 0;
  const c = num(input.corrosion) || 0;
  const pad = num(input.padThickness) || 0;
  const padTol = pad > 0 ? num(input.padTolerance) || 0 : 0;
  const L = num(input.length);
  const W = num(input.width);
  const F = num(input.load);
  const Sh = num(input.Sh);
  const reasons = [];
  if (!(R > 0)) reasons.push('Enter the pipe radius (half the outside diameter).');
  if (!(Tnom > 0)) reasons.push('Enter the pipe\'s nominal wall.');
  if (!(L > 0) || !(W >= 0) || !(L + W > 0)) reasons.push('The bearing needs a length along the pipe more than 0 and a width round it of 0 or more.');
  if (!Number.isFinite(F)) reasons.push('Enter the bearing load.');
  if (!(Sh > 0)) reasons.push('Enter the allowable stress Sh.');
  reasons.push(...wallProblems(['The pipe', 2 * R, Tnom]));
  const T = Tnom - tol - c;
  if (Tnom > 0 && !(T > 0)) reasons.push('The wall less its tolerance and corrosion is 0 or less.');
  if (pad > 0 && !(pad - padTol > 0)) reasons.push('The pad less its tolerance is 0 or less.');
  const size = input.padSize;
  if (size && !(pad > 0)) reasons.push('The pad needs a thickness more than 0, or take the pad out.');
  if (size && !(num(size.length) >= L && num(size.width) >= W && num(size.width) > 0)) reasons.push('The pad must be at least as long and as wide as the bearing: its thickness is added to the wall under all of it.');
  if (reasons.length) return { ok: false, reasons };
  const padMin = pad > 0 ? pad - padTol : 0;
  const t = T + padMin;
  const f = Math.abs(F) / (2 * (L + W));
  const shape = Math.sqrt(R) / t ** 1.5;
  const S = WORKBOOK_CONSTANT * f * shape;
  const allowable = WORKBOOK_ALLOWABLE_FACTOR * Sh;
  const SK = KELLOGG_RADIAL_FACTOR * S;
  return {
    ok: true, R, T, padMin, t, f, S, allowable, ratio: S / allowable, pass: S <= allowable,
    kellogg: { S: SK, ratio: SK / allowable, pass: SK <= allowable },
    ringConstant: ringConstant(0.3),
  };
}
