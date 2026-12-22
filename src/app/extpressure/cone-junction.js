// Cone-to-cylinder junction under external pressure, ASME VIII-1 Mandatory Appendix 1-8: the area check and the
// line-of-support (moment of inertia) check at the large and small ends. A code check: nothing here reads the FE.
// Any consistent units (the tab: mm, MPa, N/mm). Method and sources: docs/EXTERNAL-PRESSURE-MORE.md, part 2.

/** Table 1-8.1: [P/(Ss·E1), Δ in degrees] (2001 and 2017 editions agree; via the owner's package, 2026-12-21). */
export const TABLE_1_8_1 = Object.freeze([
  [0, 0], [0.002, 5], [0.005, 7], [0.01, 10], [0.02, 15], [0.04, 21], [0.08, 29], [0.1, 33], [0.125, 37],
  [0.15, 40], [0.2, 47], [0.25, 52], [0.3, 57], [0.35, 60],
]);

const deg = Math.PI / 180;

/** Δ from Table 1-8.1, linear between rows; 60° from 0.35 on. */
export function deltaLargeEnd(ratio) {
  const t = TABLE_1_8_1;
  if (!(ratio >= 0)) throw new Error('P/(Ss·E1) must be 0 or more.');
  if (ratio >= t[t.length - 1][0]) return t[t.length - 1][1];
  let i = 0;
  while (ratio > t[i + 1][0]) i += 1;
  const [x1, y1] = t[i];
  const [x2, y2] = t[i + 1];
  return y1 + ((ratio - x1) / (x2 - x1)) * (y2 - y1);
}

/**
 * The geometry and loads both ends share. In: DL, Ds outside diameters; alpha half-apex angle (deg); Lc cone slant
 * length; P external pressure.
 */
function common({ DL, Ds, alphaDeg }) {
  const a = alphaDeg * deg;
  return { RL: DL / 2, Rs: Ds / 2, a, tanA: Math.tan(a), cosA: Math.cos(a) };
}

/**
 * Large end. In: DL, Ds, alphaDeg, Lc, P, f1, Ss, E1, k (≥ 1), ts (cylinder wall), t (its required wall), tc (cone
 * wall), tr (its required wall), LL (the large cylinder's design length), As (ring area, 0 if none).
 */
export function largeEnd({ DL, Ds, alphaDeg, Lc, P, f1 = 0, Ss, E1 = 1, k = 1, ts, t, tc, tr, LL, As = 0 }) {
  const { RL, Rs, tanA, cosA } = common({ DL, Ds, alphaDeg });
  const Q = (P * RL) / 2 + f1;
  const ratio = P / (Ss * E1);
  const delta = deltaLargeEnd(ratio);
  const needsArea = delta < alphaDeg;
  const Ar = needsArea ? ((k * Q * RL * tanA) / (Ss * E1)) * (1 - 0.25 * ((P * RL - Q) / Q) * (delta / alphaDeg)) : 0;
  const Ae = 0.55 * (Math.sqrt(DL * ts) * (ts - t) + Math.sqrt((DL * tc) / cosA) * (tc - tr));
  const M = (-RL * tanA) / 2 + LL / 2 + (RL * RL - Rs * Rs) / (3 * RL * tanA);
  const F = P * M + f1 * tanA;
  const AT = (LL * ts) / 2 + (Lc * tc) / 2 + As;
  const B = (0.75 * F * DL) / AT;
  return { end: 'large', Q, ratio, delta, needsArea, Ar, Ae, As, areaOk: !needsArea || Ae + As >= Ar, M, F, AT, B, D: DL };
}

/**
 * Small end. In: as the large end, with f2 and the small cylinder's ts, t, Ls. N and A_Ts are the agent's reading by
 * symmetry with the large end (judgement; checked against the Appendix L example, K2).
 */
export function smallEnd({ DL, Ds, alphaDeg, Lc, P, f2 = 0, Ss, E1 = 1, k = 1, ts, t, tc, tr, Ls, As = 0 }) {
  const { RL, Rs, tanA, cosA } = common({ DL, Ds, alphaDeg });
  const Q = (P * Rs) / 2 + f2;
  const Ar = (k * Q * Rs * tanA) / (Ss * E1);
  const Ae = 0.55 * Math.sqrt(Ds * ts) * ((ts - t) + (tc - tr) / cosA);
  const N = (Rs * tanA) / 2 + Ls / 2 + (RL * RL - Rs * Rs) / (6 * Rs * tanA);
  const F = P * N + f2 * tanA;
  const AT = (Ls * ts) / 2 + (Lc * tc) / 2 + As;
  const B = (0.75 * F * Ds) / AT;
  return { end: 'small', Q, Ar, Ae, As, areaOk: Ae + As >= Ar, N, F, AT, B, D: Ds };
}

/** The required moments of inertia from factor A: { Is (ring alone), IsPrime (ring with shell and cone) }. */
export function requiredInertia(A, D, AT) {
  return { Is: (A * D * D * AT) / 14, IsPrime: (A * D * D * AT) / 10.9 };
}
