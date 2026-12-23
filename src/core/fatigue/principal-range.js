/**
 * IIW hot-spot stress range from two surface stress tensors (pure, no DOM).
 *
 * Implements IIW-2259-15 (2016) §2.2.3.1 (Figure 2.2-9) and §4.3:
 *  - Given two load states 1 and 2 in weld-local axes:
 *      perp  = normal stress perpendicular to the weld toe
 *      para  = normal stress parallel to the weld toe
 *      shear = in-plane shear stress
 *  - Form the stress range tensor Δσ = σ(state 1) − σ(state 2).
 *  - Compute principal stress ranges Δσ1, Δσ2 and their principal axis angles relative to
 *    the weld-toe normal. Pick the principal stress range largest in magnitude; if its direction
 *    is within ±60° of the weld-toe normal (Fig. 2.2-9a), Δσ_hs = |Δσ_principal|. If it lies
 *    outside ±60° (Fig. 2.2-9b), use the normal stress range perpendicular to the weld toe,
 *    Δσ_hs = |Δσ_⊥|.
 */

export const IIW_PRINCIPAL_ANGLE_LIMIT_DEG = 60;

/**
 * Difference tensor `state1 - state2` in `{ perp, para, shear }` components.
 */
export function stressRangeTensor(state1, state2) {
  const s1 = state1 ?? {};
  const s2 = state2 ?? {};
  return {
    perp: (Number(s1.perp) || 0) - (Number(s2.perp) || 0),
    para: (Number(s1.para) || 0) - (Number(s2.para) || 0),
    shear: (Number(s1.shear) || 0) - (Number(s2.shear) || 0),
  };
}

/** Normalize an angle in radians to (-π/2, π/2]. */
function normalizeAxisRad(rad) {
  let a = rad % Math.PI;
  if (a <= -Math.PI / 2) a += Math.PI;
  if (a > Math.PI / 2) a -= Math.PI;
  return a;
}

/**
 * Evaluate principal stress ranges and select Δσ_hs per IIW §2.2.3.1 (Fig. 2.2-9).
 */
export function iiwHotSpotRangeFromTensor(delta) {
  const sx = Number(delta?.perp) || 0;
  const sy = Number(delta?.para) || 0;
  const tau = Number(delta?.shear) || 0;
  const mean = 0.5 * (sx + sy);
  const diff = 0.5 * (sx - sy);
  const radius = Math.hypot(diff, tau);
  const s1 = mean + radius;
  const s2 = mean - radius;

  // Direction of principal stress s1 relative to weld-toe normal (perp axis): tan(2θ1) = 2·τ / (σ⊥ − σ∥).
  // When radius === 0 (hydrostatic/zero), direction is isotropic; use perpendicular component (= |s1|).
  let theta1Rad = 0;
  if (radius > 0) theta1Rad = normalizeAxisRad(0.5 * Math.atan2(2 * tau, sx - sy));
  const theta2Rad = normalizeAxisRad(theta1Rad + Math.PI / 2);

  const abs1 = Math.abs(s1);
  const abs2 = Math.abs(s2);
  const deg = (r) => (r * 180) / Math.PI;
  const ang1 = deg(theta1Rad);
  const ang2 = deg(theta2Rad);

  // Pick largest-magnitude principal stress (tie-break by smaller angle to normal for pure shear / equibiaxial).
  const pickFirst = abs1 > abs2 + 1e-12 * Math.max(1, abs1, abs2)
    ? true
    : abs2 > abs1 + 1e-12 * Math.max(1, abs1, abs2)
      ? false
      : Math.abs(ang1) <= Math.abs(ang2);

  const principalSigned = pickFirst ? s1 : s2;
  const principalMag = Math.abs(principalSigned);
  const angleDeg = pickFirst ? ang1 : ang2;
  const within60 = Math.abs(angleDeg) <= IIW_PRINCIPAL_ANGLE_LIMIT_DEG + 1e-9;

  return {
    deltaSigmaMpa: within60 ? principalMag : Math.abs(sx),
    principalMpa: principalMag,
    principalSignedMpa: principalSigned,
    minorPrincipalMpa: pickFirst ? s2 : s1,
    angleDeg,
    within60,
    method: radius === 0 ? 'ISOTROPIC_OR_ZERO' : within60 ? 'PRINCIPAL_WITHIN_60' : 'NORMAL_FALLBACK_GT_60',
    tensor: { perp: sx, para: sy, shear: tau },
  };
}

/**
 * Convenience wrapper combining two surface states and applying IIW §2.2.3.1 / Fig. 2.2-9.
 */
export function iiwHotSpotStressRange(state1, state2) {
  return iiwHotSpotRangeFromTensor(stressRangeTensor(state1, state2));
}
