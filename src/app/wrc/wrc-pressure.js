/**
 * Step E2: the pressure stress added at the eight WRC points.
 *
 * Two choices (`input.pressureStressMethod`):
 *  - THIN (the default, and what every older file gets): the thin-shell membrane stress, the same at both
 *    surfaces. Cylinder p·Rm/T hoop and p·Rm/2T along; sphere p·Rm/2T both ways.
 *  - LAME: the thick-wall (Lamé) elastic stress at each surface. The outside points (Au, Bu, Cu, Du) get the
 *    outside-surface value and the inside points (Al, Bl, Cl, Dl) the inside-surface value.
 *
 * Lamé, with ri = Rm − T/2 and ro = Rm + T/2 (the corroded wall the WRC calculation uses):
 *  - cylinder, closed ends: σθ(r) = p·ri²·(1 + ro²/r²)/(ro² − ri²); σaxial = p·ri²/(ro² − ri²) (uniform);
 *  - sphere: σt(r) = p·ri³·(1 + ro³/(2·r³))/(ro³ − ri³), in both in-surface directions;
 *  - the radial stress σr is −p at the inside surface and 0 at the outside. It is not added to the
 *    stress intensity at the eight points (owner, 2026-12-06): it is shown as a note.
 *
 * Only the surface (total) stresses change. The membrane part used for PL and the Pm check stays the
 * thin-shell membrane stress, as the code membrane rules use it. Pure functions, no DOM.
 */

export const WRC_PRESSURE_METHODS = Object.freeze({
  THIN: 'Thin shell (membrane)',
  LAME: 'Thick wall (Lamé)',
});

/** The method a case asks for; anything else (an old file, a blank) is THIN. */
export function pressureMethod(input) {
  return input?.pressureStressMethod === 'LAME' ? 'LAME' : 'THIN';
}

/** True for an inside-surface point (Al, Bl, Cl, Dl). */
export function isInsidePoint(location) {
  return /l$/.test(String(location));
}

const radii = (Rm, T) => ({ ri: Rm - T / 2, ro: Rm + T / 2 });

/** Lamé stresses of a closed-end cylinder at both surfaces. */
export function lameCylinder(p, Rm, T) {
  const { ri, ro } = radii(Rm, T);
  const d = ro * ro - ri * ri;
  const hoopAt = (r) => p * ri * ri * (1 + (ro * ro) / (r * r)) / d;
  const axial = p * ri * ri / d;
  return {
    ri, ro,
    outside: { hoop: hoopAt(ro), axial, radial: 0 },
    inside: { hoop: hoopAt(ri), axial, radial: -p },
  };
}

/** Lamé stresses of a sphere at both surfaces (σt is the same in both in-surface directions). */
export function lameSphere(p, Rm, T) {
  const { ri, ro } = radii(Rm, T);
  const d = ro ** 3 - ri ** 3;
  const tangentialAt = (r) => p * ri ** 3 * (1 + ro ** 3 / (2 * r ** 3)) / d;
  return {
    ri, ro,
    outside: { tangential: tangentialAt(ro), radial: 0 },
    inside: { tangential: tangentialAt(ri), radial: -p },
  };
}

/**
 * The pressure stress for one geometry: the thin-shell membrane values (kept for PL, Pm and the stress
 * map) and, per surface, what is added at the points of that surface.
 * `circumferential` / `longitudinal` follow the result rows (on a sphere: tangential σy / radial σx).
 */
export function wrcPressureStress({ pressure, Rm, T, sphere = false, method = 'THIN' }) {
  const p = Number(pressure) || 0;
  if (sphere) {
    const sp = p * Rm / (2 * T);
    const membrane = { circumferential: sp, longitudinal: sp, sphere: sp };
    if (method !== 'LAME') return { method: 'THIN', ...membrane, outside: membrane, inside: membrane };
    const l = lameSphere(p, Rm, T);
    return {
      method: 'LAME', ...membrane, lame: l,
      outside: { circumferential: l.outside.tangential, longitudinal: l.outside.tangential },
      inside: { circumferential: l.inside.tangential, longitudinal: l.inside.tangential },
    };
  }
  const membrane = { circumferential: p * Rm / T, longitudinal: p * Rm / (2 * T) };
  if (method !== 'LAME') return { method: 'THIN', ...membrane, outside: membrane, inside: membrane };
  const l = lameCylinder(p, Rm, T);
  return {
    method: 'LAME', ...membrane, lame: l,
    outside: { circumferential: l.outside.hoop, longitudinal: l.outside.axial },
    inside: { circumferential: l.inside.hoop, longitudinal: l.inside.axial },
  };
}

/** What is added at one of the eight points. */
export function pressureAt(pressureStress, location) {
  return isInsidePoint(location) ? pressureStress.inside : pressureStress.outside;
}
