/**
 * Branch connection: stress intensification factors (i) and flexibility factors (k) by published equations.
 * Pure; no DOM. Lengths in any one unit.
 *
 * 1. ASME B31.3 Table D300, fabricated tee (welded-on branch), as it stood before B31.3 took its factors from B31J:
 *    h = T̄ / r2 (unreinforced) or (T̄ + ½·T̄r)^2.5 / (T̄^1.5 · r2) with a pad or saddle (4.05·T̄ / r2 when T̄r > 1.5·T̄);
 *    i_o = 0.9 / h^(2/3), i_i = 0.75·i_o + 0.25, k = 1. T̄ the run's nominal wall, r2 its mean radius.
 * 2. EPRI TR-110996 (Wais and Rodabaugh, 1998), unreinforced branch connections, fitted to its 36 shell FE models and
 *    checked against Markl-type tests (the published work behind B31J's unreinforced fabricated tee; B31J's own
 *    factors are in branch-b31j.js, for the moment check). R, r mean radii; T, t walls; D, d mean diameters.
 *    i (eqs. 2-7 to 2-12, each at least 1):
 *      in-plane branch   0.515 (R/T)^1.05 (r/t)^-0.387 (r/R)^0.49
 *      out-of-plane br.  1.28 (1.28 r/R − (r/R)^4) (R/T)^1.4 (r/t)^-0.558 (r/R)^0.4057
 *      torsion branch    0.85 (R/T) (r/t)^-0.5 (r/R)^2.1
 *      in-plane run      0.985 (R/T)^-0.137 (r/t)^0.482 (r/R)^0.241
 *      out-of-plane run  0.605 (R/T)^-0.237 (r/t)^0.528 (r/R)^1.42
 *      torsion run       0.864 (R/T)^-0.0473 (r/t)^0.543 (r/R)^0.6093
 *    k of the branch (eqs. 4-11, 4-18, 4-25), the number of branch outside diameters of extra branch length:
 *      in-plane      0.488 (D/T)^1.279 (d/D)^0.391 (d/t)^-0.602
 *      out-of-plane  0.828 (3 d/D − 3.75 (d/D)² + (d/D)³) (D/T)^1.72 (d/D)^0.5057 (d/t)^-0.717
 *      torsion       2.43 (D/T)^0.751 (d/D)^2.11 (d/t)^-0.553
 *    Its FE range: R/T 9.0 to 49.5, r/t 8.1 to 75, r/R 0.1 to 1.0, t/T 0.2 to 2.0.
 */
export const EPRI_RANGE = Object.freeze({ RT: [9.0, 49.5], rt: [8.1, 75], rR: [0.1, 1.0], tT: [0.2, 2.0] });

export const BRANCH_SIF_LIMITS = Object.freeze([
  'B31.3 Table D300 factors are the older code values (before B31.3 took its factors from ASME B31J); they ignore the branch\'s size and wall.',
  'The EPRI TR-110996 equations are for unreinforced welded-on branches at 90 degrees, as welded, inside their FE range; a pad is not covered by them.',
  'i from FE is taken as C/2 (TR-110996: i = C2·K2/2 with K2 about 1). Fatigue use of i follows the piping code in force.',
]);

/** B31.3 Table D300, fabricated tee. Walls nominal; r2 the run's mean radius. pad: { T } or null. */
export function b31_3TableD300({ runOutsideDiameter, runWall, pad = null }) {
  const T = runWall;
  const r2 = (runOutsideDiameter - T) / 2;
  let h;
  let form;
  if (pad && pad.T > 0) {
    if (pad.T > 1.5 * T) { h = (4.05 * T) / r2; form = 'pad thicker than 1.5 T̄: h = 4.05 T̄ / r2'; }
    else { h = (T + 0.5 * pad.T) ** 2.5 / (T ** 1.5 * r2); form = 'with pad: h = (T̄ + ½ T̄r)^2.5 / (T̄^1.5 r2)'; }
  } else { h = T / r2; form = 'unreinforced: h = T̄ / r2'; }
  const io = 0.9 / h ** (2 / 3);
  const ii = 0.75 * io + 0.25;
  return { h, r2, form, outOfPlane: Math.max(1, io), inPlane: Math.max(1, ii), k: 1 };
}

/** EPRI TR-110996 equations from outside diameters and walls. */
export function epriBranchFactors({ runOutsideDiameter, runWall, branchOutsideDiameter, branchWall }) {
  const T = runWall;
  const t = branchWall;
  const R = (runOutsideDiameter - T) / 2;
  const r = (branchOutsideDiameter - t) / 2;
  const RT = R / T;
  const rt = r / t;
  const rR = r / R;
  const D = 2 * R;
  const d = 2 * r;
  const DT = D / T;
  const dD = d / D;
  const dt = d / t;
  const at1 = (v) => Math.max(1, v);
  const i = {
    branch: {
      inPlane: at1(0.515 * RT ** 1.05 * rt ** -0.387 * rR ** 0.49),
      outOfPlane: at1(1.28 * (1.28 * rR - rR ** 4) * RT ** 1.4 * rt ** -0.558 * rR ** 0.4057),
      torsion: at1(0.85 * RT * rt ** -0.5 * rR ** 2.1),
    },
    run: {
      inPlane: at1(0.985 * RT ** -0.137 * rt ** 0.482 * rR ** 0.241),
      outOfPlane: at1(0.605 * RT ** -0.237 * rt ** 0.528 * rR ** 1.42),
      torsion: at1(0.864 * RT ** -0.0473 * rt ** 0.543 * rR ** 0.6093),
    },
  };
  const k = {
    inPlane: 0.488 * DT ** 1.279 * dD ** 0.391 * dt ** -0.602,
    outOfPlane: 0.828 * (3 * dD - 3.75 * dD ** 2 + dD ** 3) * DT ** 1.72 * dD ** 0.5057 * dt ** -0.717,
    torsion: 2.43 * DT ** 0.751 * dD ** 2.11 * dt ** -0.553,
  };
  const ratios = { RT, rt, rR, tT: t / T };
  const outside = [];
  const span = (v, [lo, hi], words) => { if (v < lo - 1e-9 || v > hi + 1e-9) outside.push(`${words} ${v.toFixed(2)} is outside ${lo} to ${hi}`); };
  span(RT, EPRI_RANGE.RT, 'R/T');
  span(rt, EPRI_RANGE.rt, 'r/t');
  span(rR, EPRI_RANGE.rR, 'r/R');
  span(t / T, EPRI_RANGE.tT, 't/T');
  return { i, k, ratios, inRange: outside.length === 0, outside };
}
