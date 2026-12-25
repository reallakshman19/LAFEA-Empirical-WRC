/**
 * The stress range at one hot spot from its surface stresses (roadmap 3.2, docs/FATIGUE.md section 7). Pure: no DOM.
 *
 * A stress is { across, along, shear }: across the weld toe (normal to its line), along the toe, and the shear between
 * them, MPa, on one face of the wall.
 *
 * The rule (IIW, structural hot spots, 2008 edition section 2.2.3.1): where the surface has stress both ways, take the
 * principal stress that acts within 60° of the perpendicular to the weld toe. Two principal stresses are at right angles,
 * so at least one is always within 60°; where both are, the larger counts. Added here, on the careful side: the range is
 * never less than the stress straight across the toe.
 */
export const TOE_ANGLE_LIMIT = 60;

/** The range of one difference of stress: { range, angle (degrees from the perpendicular; 0 straight across), across }. */
export function toeRange({ across, along, shear }) {
  const mean = (across + along) / 2;
  const half = (across - along) / 2;
  const radius = Math.hypot(half, shear);
  // The larger principal stress mean + radius acts at θ from the perpendicular, tan 2θ = 2τ / (σ across − σ along).
  const theta = radius > 0 ? (Math.abs(Math.atan2(shear, half)) * 90) / Math.PI : 0;
  let best = { range: Math.abs(across), angle: 0, across: Math.abs(across) };
  for (const [value, angle] of [[mean + radius, theta], [mean - radius, 90 - theta]]) {
    if (angle <= TOE_ANGLE_LIMIT + 1e-9 && Math.abs(value) > best.range * (1 + 1e-12)) best = { ...best, range: Math.abs(value), angle };
  }
  return best;
}

const add = (a, b, sign = 1) => ({ across: a.across + sign * b.across, along: a.along + sign * b.along, shear: a.shear + sign * b.shear });
export const scaled = (s, factor) => ({ across: s.across * factor, along: s.along * factor, shear: s.shear * factor });
const ZERO = Object.freeze({ across: 0, along: 0, shear: 0 });

/** Loads that move together, signs kept: the range of the sum of their stresses. */
export const signedRange = (terms) => toeRange(terms.reduce((sum, t) => add(sum, t), ZERO));

/**
 * Loads that each cycle on their own, signs disregarded: the largest range over every way of giving each load a sign.
 * Never less than the sum of the sizes of the stresses across the toe, and never less than signedRange of the same terms.
 */
export function worstSignRange(terms) {
  const list = terms.filter((t) => t.across || t.along || t.shear);
  if (!list.length) return toeRange(ZERO);
  let best = null;
  for (let mask = 0; mask < 2 ** (list.length - 1); mask += 1) { // the first load keeps its sign: the others turn about it
    const r = toeRange(list.reduce((sum, t, i) => add(sum, t, i > 0 && (mask >> (i - 1)) & 1 ? -1 : 1), ZERO));
    if (!best || r.range > best.range) best = r;
  }
  return best;
}
