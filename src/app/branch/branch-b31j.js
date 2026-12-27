/**
 * Stress intensification factors (i) of a fabricated tee by ASME B31J, Table 1-1: Sketch 2.3 (no pad) and Sketch 2.2 (with a
 * pad), in the 2017 and the 2023 edition. Read on the pages of the owner's copies (2026-12-27: 2017 pp. 3, 4, 9 to 11; 2023
 * pp. 3 to 5, 10 to 12), which are not in this repository. Pure; no DOM. Lengths in any one unit.
 *
 * R, r mean radii; T, t nominal walls; D = 2R, d = 2r; tp the pad, at most 1.5T. Legs: `branch` (leg 3) and `run` (legs 1, 2).
 * The two editions differ in three places, and each is used as printed:
 *   i_ir, no pad:   (d/D)^0.5 in 2017, (d/D)^1.0 in 2023;
 *   i_ir, pad:      (d/D)^0.54 (t/T)^0.34 in 2017, (d/D)^1.0 (t/T)^-0.34 in 2023;
 *   i_ob, no pad:   t/T at least 0.85 in 2017, at least 0.6 in 2023; and Sketch 2.1's branch factors take t/T at least 0.6 in 2023.
 * Note (7): the pad's factors are at most Sketch 2.3's; both are at least Sketch 2.1's (a B16.9 tee); i_ob at least i_ib and i_ir at
 * least i_or; i_ob's own multiplier for D/T of 25 and more; nothing below 1. It holds for R/T and r/t up to 50, d/D up to 1, and a
 * branch square to the run within 5 degrees; or within 45 degrees with D/T below 50 and d/D up to 0.6, and then i_tb = i_ob.
 */
export const B31J_EDITIONS = Object.freeze(['2017', '2023']);

const cubic = (x, a, b, c, zero = 0) => zero + a * x + b * x ** 2 + c * x ** 3;

/** Sketch 2.1, a B16.9 welding tee: only the floor of the other two here. */
function weldingTee({ q, x, y }, edition) {
  const yb = edition === '2023' ? Math.max(y, 0.6) : y;
  const q23 = q ** (2 / 3);
  return {
    branch: { inPlane: 0.33 * q23 * x ** 0.18 * yb ** 0.7, outOfPlane: 0.42 * q23 * x ** 0.37 * yb ** 0.37, torsion: 0.42 * q23 * x ** 1.1 * yb ** 1.1 },
    run: { inPlane: 0.98 * q ** 0.35 * x ** 0.72 * y ** -0.52, outOfPlane: 0.61 * q ** 0.29 * x ** 1.95 * y ** -0.53, torsion: 0.34 * q23 * x * y ** -0.5 },
  };
}

/** Sketch 2.3, no pad, before note (7)'s bounds. */
function plainTee({ q, x, y, DT }, edition) {
  const xo = Math.max(x, 0.5);
  const more = y <= 0.85 && x < 1 && DT >= 25 ? Math.max(1, (0.75 * y - 0.89 * y ** 2 + 0.18) * DT ** 0.34) : 1;
  return {
    branch: {
      inPlane: cubic(x, 1.45, -2.39, 1.34, 0.038) * q ** 0.76 * Math.max(y, 1) ** 0.74,
      outOfPlane: more * cubic(x, 2, 2, -3.1, 0.038) * q ** (2 / 3) * Math.max(y, edition === '2023' ? 0.6 : 0.85),
      torsion: 0.45 * q ** 0.8 * y ** 0.29 * x ** 2,
    },
    run: {
      inPlane: Math.max(1.5, 1.2 * x ** (edition === '2023' ? 1 : 0.5) * q ** 0.4 * y ** -0.35),
      outOfPlane: cubic(xo, 1, -2.7, 2.62) * q ** 0.43 * Math.max(y, 0.5) ** -0.7,
      torsion: 1.2 * q ** 0.46 * Math.max(y, 0.15) ** -0.45 * x ** 1.37,
    },
  };
}

/** Sketch 2.2, with a pad, before note (7)'s bounds. */
function paddedTee({ R, T, x, y, DT, tp }, edition) {
  const Te = T + 0.5 * tp;
  const s = R / Te;
  const m = T * R ** (2 / 3) * Te ** (-5 / 3);
  const more = y <= 0.85 && x < 1 && DT >= 25 ? Math.max(1, (1.07 * y - 1.08 * y ** 2 + 0.026) * DT ** 0.34) : 1;
  return {
    branch: {
      inPlane: cubic(x, 3.33, -5.49, 2.94) * m * y ** 0.3,
      outOfPlane: more * cubic(x, 2.86, 2.4, -4.34) * m * Math.max(y, 0.85) ** 0.3,
      torsion: 0.642 * x ** 2 * m * y ** 0.3,
    },
    run: {
      inPlane: Math.max(1.5, s ** 0.45 * (edition === '2023' ? x * y ** -0.34 : x ** 0.54 * y ** 0.34)),
      outOfPlane: cubic(x, 1.29, -2.87, 2.39) * y ** -0.25 * s ** 0.35,
      torsion: 0.36 * s ** (2 / 3) * y ** -0.6 * x ** 1.4,
    },
  };
}

const each = (a, b, f) => Object.fromEntries(['branch', 'run'].map((leg) => [leg, Object.fromEntries(['inPlane', 'outOfPlane', 'torsion'].map((k) => [k, f(a[leg][k], b[leg][k])]))]));

function noteSeven(i, tee) {
  const out = each(i, tee, (v, low) => Math.max(1, v, low));
  out.branch.outOfPlane = Math.max(out.branch.outOfPlane, out.branch.inPlane);
  out.run.inPlane = Math.max(out.run.inPlane, out.run.outOfPlane);
  return out;
}

/** Why B31J has no factor for this connection, in words; empty when it has. angle in degrees. */
export function b31jProblems({ runOutsideDiameter, runWall, branchOutsideDiameter, branchWall, angle }) {
  const R = (runOutsideDiameter - runWall) / 2;
  const r = (branchOutsideDiameter - branchWall) / 2;
  const out = [];
  const f = (v) => Number(v.toFixed(3));
  if (R / runWall > 50) out.push(`R/T is ${f(R / runWall)}: ASME B31J's factors stop at 50.`);
  if (r / branchWall > 50) out.push(`r/t is ${f(r / branchWall)}: ASME B31J's factors stop at 50.`);
  if (r / R > 1) out.push(`d/D is ${f(r / R)}: ASME B31J's factors stop at 1.`);
  if (angle < 45) out.push(`The branch is at ${angle} degrees: ASME B31J has no factors below 45.`);
  else if (angle < 85 && !((2 * R) / runWall < 50 && r / R <= 0.6)) out.push(`The branch is at ${angle} degrees: off square by more than 5 degrees, ASME B31J needs D/T below 50 and d/D of 0.6 or less, and here they are ${f((2 * R) / runWall)} and ${f(r / R)}.`);
  return out;
}

/** The six factors of one edition: { branch: { inPlane, outOfPlane, torsion }, run: { … } }. Nominal walls; pad: { T } or null; angle in degrees. */
export function b31jFactors({ runOutsideDiameter, runWall: T, branchOutsideDiameter, branchWall: t, pad = null, angle = 90 }, edition) {
  if (!B31J_EDITIONS.includes(edition)) throw new TypeError(`No ASME B31J ${edition} here.`);
  const R = (runOutsideDiameter - T) / 2;
  const r = (branchOutsideDiameter - t) / 2;
  const g = { R, T, q: R / T, x: r / R, y: t / T, DT: (2 * R) / T, tp: pad ? Math.min(pad.T, 1.5 * T) : 0 };
  const floor = weldingTee(g, edition);
  let i = noteSeven(plainTee(g, edition), floor);
  if (g.tp > 0) i = noteSeven(each(paddedTee(g, edition), i, Math.min), floor);
  if (angle < 85) i.branch.torsion = i.branch.outOfPlane;
  return i;
}
