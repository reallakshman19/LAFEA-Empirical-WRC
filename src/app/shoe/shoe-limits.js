/**
 * Decision 25, batch 3c: how much load each of a shoe's load cases can take (Kellogg, the weld and the shoe section;
 * WRC 537 is a second opinion and is left out, as it is from the verdict).
 *
 * Every stress in those checks is a size of the loads, or a pressure term plus one: SL and SC grow in proportion to
 * the line loads (SC through √(fL² + (k·fC)²), which grows with every load), the weld and section stresses in
 * proportion to |WL|, |WC| and |W|. So each ratio never falls as a load grows, and the worst ratio is 1 at exactly one
 * load: the search halves the interval until it is found to 1e-10 of its size.
 *
 * For each load case:
 *  - factor: how many times the case's loads (all three together) can be multiplied before the worst ratio is 1;
 *  - for W, WL and WC each: the largest size that load can have with the other two as they are.
 * Status: OK; PRESSURE_FAILS (the pressure alone fails: no load passes); OTHERS_FAIL (for one load: the other two,
 * as they are, fail already); NO_LOADS (the case has none, so there is no factor); NO_LIMIT (passes beyond 1e6 times,
 * or 1e6 kN). Pure: no DOM.
 */
import { checkLoadCase, normalizeShoeCase, prepareShoeCase, shoeCaseProblems } from './shoe-case.js';

export const LIMIT_TOLERANCE = 1e-10;
const CAP = 1e6;

/** The largest t ≥ 0 with ratio(t) ≤ 1, for a ratio that never falls as t grows. */
function largestPassing(ratio, start = 1) {
  const r0 = ratio(0);
  if (r0 > 1) return { status: 'FAILS_AT_ZERO', value: 0, ratioAtZero: r0 };
  let hi = Math.max(start, 1e-9);
  while (ratio(hi) <= 1) {
    if (hi >= CAP) return { status: 'NO_LIMIT', value: CAP };
    hi = Math.min(hi * 2, CAP);
  }
  let lo = 0;
  while (hi - lo > LIMIT_TOLERANCE * hi) {
    const mid = (lo + hi) / 2;
    if (ratio(mid) <= 1) lo = mid; else hi = mid;
  }
  return { status: 'OK', value: lo };
}

/**
 * The limits of every load case of a shoe case. Returns { ok: false, problems } or
 * { ok: true, cases: [{ name, status, factor, governing, limits: { W, WL, WC: { status, value } } }] } (loads in kN).
 */
export function shoeLimits(raw) {
  const c = normalizeShoeCase(raw);
  const problems = shoeCaseProblems(c);
  if (problems.length) return { ok: false, problems };
  const prepared = prepareShoeCase(c);
  const worstAt = (lc) => checkLoadCase(prepared, lc, { wrc: false }).worst;
  const cases = c.cases.map((lc) => {
    const base = { ...lc, W: Math.abs(Number(lc.W)), WL: Math.abs(Number(lc.WL)), WC: Math.abs(Number(lc.WC)) };
    const scaled = (k) => ({ ...base, W: base.W * k, WL: base.WL * k, WC: base.WC * k });
    const atZero = worstAt(scaled(0));
    const limits = {};
    for (const key of ['W', 'WL', 'WC']) {
      const found = largestPassing((t) => worstAt({ ...base, [key]: t }).ratio, Math.max(base[key], 1));
      limits[key] = found.status === 'FAILS_AT_ZERO' ? { status: 'OTHERS_FAIL', value: 0 } : found;
    }
    if (atZero.ratio > 1) return { name: lc.name, status: 'PRESSURE_FAILS', factor: 0, governing: atZero, limits };
    if (base.W === 0 && base.WL === 0 && base.WC === 0) return { name: lc.name, status: 'NO_LOADS', factor: null, governing: atZero, limits };
    const found = largestPassing((k) => worstAt(scaled(k)).ratio);
    const governing = worstAt(scaled(found.value));
    return { name: lc.name, status: found.status, factor: found.value, governing, limits };
  });
  return { ok: true, cases };
}
