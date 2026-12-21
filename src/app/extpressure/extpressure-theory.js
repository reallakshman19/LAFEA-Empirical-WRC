/**
 * Pipe under external pressure: the classical elastic buckling pressures the FE is set beside (docs/EXTERNAL-PRESSURE.md).
 * Theory, not FE, and not a code check. Pure; no DOM. Units: mm, MPa.
 *
 *  - Bresse, the long tube (ring theory): p = 3D/Rm³ = E·t³ / (4(1 − ν²)·Rm³), two lobes.
 *  - Donnell's equation for a simply supported cylinder with a membrane state before buckling (Batdorf, NACA TN 1341,
 *    1947), one half-wave along it: p = D(n² + λ²)² / (Rm³·n²) + E·t·λ⁴ / (Rm·n²·(n² + λ²)²), λ = π·Rm/L, the
 *    lowest over n. With the end load of closed ends (hydrostatic) the axial membrane force −p·Rm/2 adds λ²/2 to n²
 *    in both denominators. Accurate when n is large (about 1/n² high); for two lobes it gives 4D/Rm³, a third high.
 */

/** The plate's bending stiffness D = E·t³ / 12(1 − ν²). */
export const flexuralRigidity = (E, t, nu) => (E * t ** 3) / (12 * (1 - nu * nu));

/** Bresse's long-tube buckling pressure (MPa). */
export function bressePressure({ Rm, t, E, nu }) {
  return (3 * flexuralRigidity(E, t, nu)) / Rm ** 3;
}

/** Donnell's pressure for n lobes and one half-wave along a length L between the rings (MPa). */
export function donnellPressureFor(n, { Rm, t, L, E, nu, endLoad = false }) {
  const D = flexuralRigidity(E, t, nu);
  const lam = (Math.PI * Rm) / L;
  const s = n * n + lam * lam;
  const den = n * n + (endLoad ? (lam * lam) / 2 : 0);
  return (D * s * s) / (Rm ** 3 * den) + (E * t * lam ** 4) / (Rm * den * s * s);
}

/** Donnell's lowest pressure over n = 2 to 200: { p, n }. */
export function donnellPressure(spec) {
  let best = { p: Infinity, n: 2 };
  for (let n = 2; n <= 200; n += 1) {
    const p = donnellPressureFor(n, spec);
    if (p < best.p) best = { p, n };
  }
  return best;
}
