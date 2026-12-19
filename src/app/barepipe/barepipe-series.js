/**
 * Bare pipe on a bearing: the shell-theory solution by double Fourier series (Bijlaard's method, the basis of WRC 107),
 * for radial loads on rectangles of a cylinder whose ends are held round by diaphragms (radial and round-the-pipe
 * movement held; free along the pipe and free to turn). An analytic answer independent of the FE: used to benchmark
 * it, and shown beside the hand check.
 *
 * The equation is Morley's form of Donnell's (Morley, "An improvement on Donnell's approximation for thin-walled
 * circular cylinders", Q. J. Mech. Appl. Math. 12, 1959), which keeps Donnell's simplicity but is accurate for every
 * number of waves round the pipe, ovalising (n = 2) and beam bending (n = 1) included:
 *   D·∇⁴(∇² + 1/R²)² w + (E·t/R²)·∂⁴w/∂x⁴ = ∇⁴ q,      ∇⁴F = −(E·t/R)·∂²w/∂x²
 * w inward, q the radial load inward (MPa), F the stress function (Nx = F,yy, Nθ = F,xx), y = R·θ, R the mean radius.
 * With w = Σ w_mn·sin(αx)·cos(nθ), α = mπ/Lp, k = n/R:
 *   w_mn = q_mn·(α² + k²)² / [D·(α² + k²)²·(α² + (n² − 1)/R²)² + E·t·α⁴/R²]
 *   Mx = D·(α² + ν·(k² − 1/R²))·w,   Mθ = D·((k² − 1/R²) + ν·α²)·w     (bending; outside in compression under an inward dent)
 *   Nx = −E·t·α²·k²·w / (R·(α² + k²)²),   Nθ = −E·t·α⁴·w / (R·(α² + k²)²)
 * and the stresses at the outside and inside surfaces N/t ∓ 6M/t².
 * A uniform load q0 on |x − x0| ≤ c2, |θ − θ0| ≤ φ0 (φ0 = c1/R, c1 half the width along the mid-surface):
 *   q_mn = q0 · (4/(Lp·α))·sin(α·x0)·sin(α·c2) · (φ0/π for n = 0, 2·sin(n·φ0)/(n·π) for n ≥ 1);
 * a point load F (c1 = c2 = 0) is the limit, 2F·sin(α·x0)/(π·R·Lp) (half that for n = 0).
 * The n = 1 terms carry the pipe's beam bending between the diaphragms; `beamStress` gives it so it can be taken away.
 * Pure; no DOM. Units: mm, N, MPa.
 */

const sinc = (x) => (Math.abs(x) < 1e-12 ? 1 : Math.sin(x) / x);

/**
 * Stresses and the inward deflection at points of the cylinder.
 * options: { R (mean radius), t, Lp, E, nu, loads: [{ x0, theta0, c1, c2, F }], points: [{ x, theta }], m, n }
 * (m, n: the numbers of terms; F inward, N). Returns per point { w, out: { x, h }, in: { x, h } } (MPa, mm).
 */
export function cylinderSeries({ R, t, Lp, E, nu = 0.3, loads, points, m: M = 600, n: N = 600 }) {
  const D = (E * t ** 3) / (12 * (1 - nu * nu));
  const out = points.map(() => ({ w: 0, Nx: 0, Nh: 0, Mx: 0, Mh: 0 }));
  // Per-load factors independent of m and n, and the patch shapes.
  const L = loads.map((ld) => ({ ...ld, phi0: ld.c1 / R }));
  const sinX = points.map(() => 0);
  for (let mi = 1; mi <= M; mi += 1) {
    const a = (mi * Math.PI) / Lp;
    const a2 = a * a;
    // x-parts: the load's (amplitude per unit q0, with the patch size folded in as F/(4 c1 c2)) and each point's.
    const loadX = L.map((ld) => (2 * ld.F * Math.sin(a * ld.x0) * sinc(a * ld.c2)) / (Lp * Math.PI * R)); // = q0·(4/(Lpα))sin(αx0)sin(αc2)·(1/π)·(2c1/R)... with q0 = F/(4c1c2)
    if (loadX.every((v) => v === 0)) continue;
    for (let p = 0; p < points.length; p += 1) sinX[p] = Math.sin(a * points[p].x);
    for (let ni = 0; ni <= N; ni += 1) {
      const k2 = (ni / R) ** 2;
      const s = a2 + k2;
      const den = D * s * s * (a2 + (ni * ni - 1) / (R * R)) ** 2 + (E * t * a2 * a2) / (R * R);
      const wPerQ = (s * s) / den;
      const bx = D * (a2 + nu * (k2 - 1 / (R * R)));
      const bh = D * (k2 - 1 / (R * R) + nu * a2);
      const nx = (-E * t * a2 * k2) / (R * s * s);
      const nh = (-E * t * a2 * a2) / (R * s * s);
      for (let li = 0; li < L.length; li += 1) {
        const ld = L[li];
        // θ-part: φ0/π → with the 2c1/R folded above, n = 0 takes half and n ≥ 1 takes sinc(nφ0).
        const qmn = loadX[li] * (ni === 0 ? 0.5 : sinc(ni * ld.phi0));
        if (qmn === 0) continue;
        const w = qmn * wPerQ;
        for (let p = 0; p < points.length; p += 1) {
          const v = w * sinX[p] * Math.cos(ni * (points[p].theta - ld.theta0));
          const o = out[p];
          o.w += v; o.Nx += nx * v; o.Nh += nh * v; o.Mx += bx * v; o.Mh += bh * v;
        }
      }
    }
  }
  return out.map((o) => ({
    w: o.w,
    Nx: o.Nx, Nh: o.Nh, Mx: o.Mx, Mh: o.Mh,
    out: { x: o.Nx / t - (6 * o.Mx) / t ** 2, h: o.Nh / t - (6 * o.Mh) / t ** 2 },
    in: { x: o.Nx / t + (6 * o.Mx) / t ** 2, h: o.Nh / t + (6 * o.Mh) / t ** 2 },
  }));
}

/**
 * The pipe's beam stress along it (MPa) at (x, θ) from the same loads, the pipe a simply supported beam of length Lp
 * (the diaphragms), thin-wall I = π·R³·t: a fibre on the side the load pushes towards is in tension.
 */
export function beamStress({ R, t, Lp, loads }, x, theta) {
  const I = Math.PI * R ** 3 * t;
  let s = 0;
  for (const ld of loads) {
    const a = ld.x0;
    // The patch's net sideways force: F·sin(φ0)/φ0 (0 for a load all round the pipe).
    const phi0 = Math.min(Math.PI, ld.c1 / R);
    const P = ld.F * (phi0 > 1e-12 ? Math.sin(phi0) / phi0 : 1);
    const M = x < a ? (P * (Lp - a) * x) / Lp : (P * a * (Lp - x)) / Lp;
    // The load pushes inward at θ0, so towards −(the outward normal at θ0); a fibre at θ lies R·cos(θ − θ0) along that normal.
    s += (M * -R * Math.cos(theta - ld.theta0)) / I;
  }
  return s;
}

/** Long cylinder, a band of total load P = q·c (N per mm of circumference) round it, width c: the exact centre values. */
export function longCylinderBand({ R, t, E, nu = 0.3, P, c }) {
  const beta = (3 * (1 - nu * nu) / (R * R * t * t)) ** 0.25;
  const q = P / c;
  const k = (E * t) / (R * R);
  const a = (beta * c) / 2;
  const M = (q / (2 * beta * beta)) * Math.exp(-a) * Math.sin(a);
  const w = (q / k) * (1 - Math.exp(-a) * Math.cos(a));
  return { beta, M, w, bending: (6 * M) / t ** 2, hoop: (-E * w) / R, lineLoadLimit: { M: P / (4 * beta), w: P / (8 * beta ** 3 * ((E * t ** 3) / (12 * (1 - nu * nu)))) } };
}
