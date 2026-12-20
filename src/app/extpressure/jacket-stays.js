// Half-pipe jackets (ASME VIII-1 Appendix EE) and stayed flat plates (UG-47(a), UG-50): code checks.
// Empirical: nothing here reads the FE, and the FE reads none of it. Any consistent units (the tab: mm and MPa).
// docs/EXTERNAL-PRESSURE-MORE.md says where each rule comes from and what is left out.

/**
 * Appendix EE, a half-pipe jacket on a cylindrical shell.
 * In: Do shell outside diameter; tv shell wall used; Sv shell allowable stress; E shell joint efficiency (for the
 * information line only); P vessel internal pressure; Sextra other axial tensile stress in the shell (optional);
 * P1 jacket pressure; Dp half-pipe outside diameter; tp half-pipe wall used; Sp half-pipe allowable stress;
 * K from Figure EE-1, EE-2 or EE-3 (typed: the charts are not in hand); ws fillet weld leg (optional).
 */
export function halfPipeJacket({ Do, tv, Sv, E = 1, P = 0, Sextra = 0, P1, Dp, tp, Sp, K, ws }) {
  const R = Do / 2 - tv; // the shell's inside radius, as the benchmark sheet takes it
  const Slong = (P * R) / (2 * tv) + (Sextra || 0); // S′: longitudinal tensile stress in the shell
  const Sprime = Math.max(Slong, 0);
  const F = Math.min(1.5 * Sv, 1.5 * Sv - Sprime);
  const Pallow = K > 0 ? F / K : NaN; // P′ = F / K
  const shellT = P > 0 ? (P * R) / (Sv * E - 0.6 * P) : 0; // the shell wall for the vessel's own pressure (UG-27)
  const r = Dp / 2 - tp; // the half-pipe's inside radius
  const pipeT = (P1 * r) / (0.85 * Sp - 0.6 * P1); // the half-pipe wall for the jacket pressure
  const wsMin = 1.414 * Math.min(tv, tp); // the benchmark sheet's weld rule: a throat as thick as the thinner part
  return {
    R, Sprime, F, Pallow, shellT, r, pipeT, wsMin,
    jacketOk: Pallow > 0 ? P1 <= Pallow : null,
    pipeOk: tp >= pipeT,
    shellOk: P > 0 ? tv >= shellT : null,
    weldOk: ws > 0 ? ws >= wsMin : null,
  };
}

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
