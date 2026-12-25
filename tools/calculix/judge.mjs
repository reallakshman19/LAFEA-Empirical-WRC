/**
 * The pass mark and the gate. The 3 % and the 1 point were fixed before the first full run (22 Dec 2026) and have not moved.
 *  - Each quantity: difference = app / judge − 1. PASS within ±3 % (a count: equal). Otherwise MISS.
 *  - The judge is CalculiX's shells; at a joint or on a thick wall, where solid.json has the quantity, it is the solid model
 *    (the owner, 24 Dec 2026: there two shell codes can agree and both be wrong, and the app was often nearer the solid).
 *  - The run fails when a quantity that is not a recorded miss misses, when a recorded miss passes or has moved by more
 *    than 1 percentage point (the record must then be looked at and updated), or when any number is missing. Where the solid
 *    judges, it also fails when the app has moved by more than 1 point against CalculiX's shells, which are run every time:
 *    the solids are not, so this keeps a change of either shell code in sight.
 * A recorded miss (recorded-misses.json) stays marked MISS on the results page. It is never a pass.
 */
export const LIMIT = 0.03;
export const MOVE = 0.01;

export function judge({ id, app, calculix, solid, whole = false }, recorded = {}, recordedShells = {}) {
  if (!Number.isFinite(app) || !Number.isFinite(calculix)) return { difference: null, mark: 'NO NUMBER', gate: 'fail', why: 'a number is missing' };
  if (calculix === 0) return { difference: null, mark: 'NO NUMBER', gate: 'fail', why: 'CalculiX gives 0: nothing to compare with' };
  if (solid !== undefined && !(Number.isFinite(solid) && solid !== 0)) return { difference: null, mark: 'NO NUMBER', gate: 'fail', why: 'the solid model has no number' };
  const difference = app / (solid ?? calculix) - 1; const shells = app / calculix - 1;
  if (solid !== undefined && !(Math.abs(shells - recordedShells[id]) <= MOVE)) {
    return { difference, mark: Math.abs(difference) <= LIMIT ? 'PASS' : 'MISS', gate: 'fail', why: recordedShells[id] === undefined ? 'its difference from CalculiX\'s shells is not recorded' : `against CalculiX's shells it moved from ${(recordedShells[id] * 100).toFixed(1)} % to ${(shells * 100).toFixed(1)} %` };
  }
  const pass = whole ? app === calculix : Math.abs(difference) <= LIMIT;
  const mark = pass ? 'PASS' : 'MISS';
  const known = recorded[id];
  if (known === undefined) return { difference, mark, gate: pass ? 'ok' : 'fail', why: pass ? null : 'outside 3 % and not a recorded miss' };
  if (pass) return { difference, mark, gate: 'fail', why: 'a recorded miss now passes: update recorded-misses.json' };
  if (Math.abs(difference - known) > MOVE) return { difference, mark, gate: 'fail', why: `a recorded miss moved from ${(known * 100).toFixed(1)} % to ${(difference * 100).toFixed(1)} %` };
  return { difference, mark, gate: 'ok', why: 'recorded miss, unchanged' };
}
