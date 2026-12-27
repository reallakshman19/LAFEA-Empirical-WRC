/**
 * Pipe trunnion, the weld at the pipe: one continuous ring of equal-leg fillet weld round the trunnion, taken as a
 * thin elastic ring on the throat (the owner's TRN-001 hand calcs VR-01 to VR-03, sections 4 to 7):
 *   a = s / √2 (throat),  r = Dw / 2 (Dw = the trunnion's outside diameter),  A = π·Dw·a,  I = π·a·r³,  Z = I / r,
 *   J = 2·I;  σb = M / Z,  τ = V / A,  σeq = √(σb² + 3·τ²).
 * Here, for a whole load case: M = √(ML² + MC²) at the pipe surface, V = √(FL² + FC²); the axial force adds
 * |FA| / A to the normal stress and a torsion adds |MT|·r / J to the shear, both on the safe side (the VR records have
 * neither). Each stress against its own limit, typed: this app holds no weld allowable of its own.
 * Units: mm, N, N·mm, MPa. Pure: no DOM.
 */

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** The ring's section from the trunnion's outside diameter Dw and the fillet leg s. */
export function weldRing(outsideDiameter, leg) {
  const Dw = num(outsideDiameter);
  const s = num(leg);
  const a = s / Math.SQRT2;
  const r = Dw / 2;
  const A = Math.PI * Dw * a;
  const I = Math.PI * a * r ** 3;
  return { Dw, s, a, r, A, I, Z: I / r, J: 2 * I };
}

/** Stresses on the ring from a moment M, shear V, axial FA and torsion MT (magnitudes). */
export function weldRingStresses(ring, { M = 0, V = 0, FA = 0, MT = 0 }) {
  const normal = Math.abs(M) / ring.Z + Math.abs(FA) / ring.A;
  const shear = Math.abs(V) / ring.A + (Math.abs(MT) * ring.r) / ring.J;
  return { normal, shear, equivalent: Math.sqrt(normal ** 2 + 3 * shear ** 2) };
}

/**
 * The largest single transverse force R (N) at `arm` (mm) from the weld that keeps each stress within its limit,
 * as VR-01 to VR-03 section 5: bending, direct shear, combined, and the least of the three.
 */
export function weldScreeningLoad(ring, arm, limits) {
  const L = num(arm);
  const bending = (num(limits.normal) * ring.Z) / L;
  const shear = num(limits.shear) * ring.A;
  const combined = num(limits.equivalent) / Math.sqrt((L / ring.Z) ** 2 + 3 * (1 / ring.A) ** 2);
  const least = Math.min(bending, shear, combined);
  const governs = least === bending ? 'BENDING' : least === shear ? 'SHEAR' : 'COMBINED';
  return { bending, shear, combined, least, governs };
}

const blank = (v) => v === '' || v == null;
/** The check is asked for by a leg and at least one limit: the leg alone also serves the two-joint FE and the fatigue screen. */
export const weldAsked = (weld) => !!weld && !blank(weld.leg) && ['normal', 'shear', 'equivalent'].some((k) => !blank(weld[k]));

/** The weld's typed inputs that are blank, as labels (an empty list when the weld is not asked for). */
export function weldMissing(weld) {
  if (!weldAsked(weld)) return [];
  const labels = { normal: 'Weld normal stress limit', shear: 'Weld shear stress limit', equivalent: 'Weld combined stress limit' };
  return Object.entries(labels).filter(([k]) => weld[k] === '' || weld[k] == null).map(([, label]) => label);
}

/**
 * The weld check for one case. `weld`: { leg, normal, shear, equivalent } (mm, MPa); `moments`: the junction moments
 * (ML, MC, MT in N·mm, FA in N); `loads`: { FL, FC } in N. Returns { asked: false } with no leg, or with a leg and no
 * limit at all (then legOnly is true), { asked, missing } with some limits blank (Input required), or the ring, its stresses and the ratios.
 */
export function weldCheck({ weld, trunnionDiameter, moments, loads }) {
  if (!weldAsked(weld)) return weld && !blank(weld.leg) ? { asked: false, legOnly: true } : { asked: false };
  const missing = weldMissing(weld);
  if (missing.length) return { asked: true, ok: false, missing };
  if (!(num(weld.leg) > 0) || !(num(trunnionDiameter) > 0)) return { asked: true, ok: false, missing: [], reasons: ['The weld leg and the trunnion diameter must be more than 0.'] };
  const ring = weldRing(trunnionDiameter, weld.leg);
  const M = Math.hypot(num(moments.ML) || 0, num(moments.MC) || 0);
  const V = Math.hypot(num(loads.FL) || 0, num(loads.FC) || 0);
  const s = weldRingStresses(ring, { M, V, FA: moments.FA, MT: moments.MT });
  const ratios = { normal: s.normal / num(weld.normal), shear: s.shear / num(weld.shear), equivalent: s.equivalent / num(weld.equivalent) };
  const worst = Math.max(ratios.normal, ratios.shear, ratios.equivalent);
  return { asked: true, ok: true, ring, M, V, stresses: s, ratios, worst, pass: worst <= 1 };
}
