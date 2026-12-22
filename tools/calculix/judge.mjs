/**
 * The pass mark and the gate, fixed before the first full run (22 Dec 2026).
 *  - Each quantity: difference = app / CalculiX − 1. PASS within ±3 % (a count: equal). Otherwise MISS.
 *  - The run fails when a quantity that is not a recorded miss misses, when a recorded miss passes or has moved by more
 *    than 1 percentage point (the record must then be looked at and updated), or when any number is missing.
 * A recorded miss (recorded-misses.json) stays marked MISS on the results page. It is never a pass.
 */
export const LIMIT = 0.03;
export const MOVE = 0.01;

export function judge({ id, app, calculix, whole = false }, recorded = {}) {
  if (!Number.isFinite(app) || !Number.isFinite(calculix)) return { difference: null, mark: 'NO NUMBER', gate: 'fail', why: 'a number is missing' };
  if (calculix === 0) return { difference: null, mark: 'NO NUMBER', gate: 'fail', why: 'CalculiX gives 0: nothing to compare with' };
  const difference = app / calculix - 1;
  const pass = whole ? app === calculix : Math.abs(difference) <= LIMIT;
  const mark = pass ? 'PASS' : 'MISS';
  const known = recorded[id];
  if (known === undefined) return { difference, mark, gate: pass ? 'ok' : 'fail', why: pass ? null : 'outside 3 % and not a recorded miss' };
  if (pass) return { difference, mark, gate: 'fail', why: 'a recorded miss now passes: update recorded-misses.json' };
  if (Math.abs(difference - known) > MOVE) return { difference, mark, gate: 'fail', why: `a recorded miss moved from ${(known * 100).toFixed(1)} % to ${(difference * 100).toFixed(1)} %` };
  return { difference, mark, gate: 'ok', why: 'recorded miss, unchanged' };
}
