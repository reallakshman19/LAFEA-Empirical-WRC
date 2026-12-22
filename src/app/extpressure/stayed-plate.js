// Stayed flat plates (ASME VIII-1 UG-47(a), with the stay stress of UG-50): a code check.
// Empirical: nothing here reads the FE, and the FE reads none of it. Any consistent units (the tab: mm and MPa).
// docs/EXTERNAL-PRESSURE-MORE.md says where each rule comes from and what is left out.

/**
 * UG-47(a) stayed flat plate and UG-50 stay.
 * In: t plate wall used; P pressure; S plate allowable stress; C (UG-47(a), for the stay type); p the maximum pitch as
 * UG-47 defines it; h and v the spacings the stay carries (its load area h·v); d stay diameter at its smallest;
 * Sstay the stay's allowable stress.
 */
export function stayedPlate({ t, P, S, C, p, h, v, d, Sstay }) {
  const tRequired = p * Math.sqrt(P / (S * C)); // t = p·√(P / SC)
  const pMax = t * Math.sqrt((S * C) / P); // the same, for p
  const load = P * h * v; // on the full pitch area, no deduction for the stay's own section (the safe side)
  const area = (Math.PI * d * d) / 4;
  const stress = load / area;
  return { tRequired, pMax, load, area, stress, plateOk: t >= tRequired, stayOk: Sstay > 0 ? stress <= Sstay : null };
}
