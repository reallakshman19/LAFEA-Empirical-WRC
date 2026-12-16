/**
 * Decision 25, batch 2a (SHOE-B2-AC3, the outline part): the weld outline against the owner's private workbook.
 *
 * Needs the private benchmarks (scripts/lib/private-benchmarks.mjs); SKIPPED without them. For every case there (the
 * real sizes, which use types A, E and F, and every type A–K forced on four sizes) the engine's outline from the same
 * L1 and L2 is compared with the workbook's own cells: total weld length, I_L, I_C, c_L and c_C.
 * - B, C, D, E, G, H, I: equal to 1e-9.
 * - A, F, J, K: the workbook's formulas do not follow from one geometry. For each, the check proves the workbook equals
 *   one exact formula, so every difference is explained, not tolerated:
 *     A: one line for its length and I_L (the engine counts the web's two fillets), and I_C = L1·L2²/8;
 *     F: I_L and I_C are those of three webs L2 long spaced over L1 (L1 and L2 swapped), while c_L, c_C and the
 *        length are those of three webs L1 long spaced over L2;
 *     J: I_C = L2³/12 + 5·L2²/8 (a length short of a moment of inertia);
 *     K: its centroid divides by L1 + 2·L2 where its weld length is 2·L1 + L2.
 * Prints counts and ratios only: the workbook's numbers stay private.
 */
import assert from 'node:assert/strict';
import { requireShoeOracle } from './lib/private-benchmarks.mjs';
import { shoeOutline, shoePreset } from '../src/app/shoe/shoe-model.js';

const data = requireShoeOracle();
const same = (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const runs = [...data.localStress.filter((r) => r.inputs.pad === 'Y' && r.inputs.loadCase === 'Sustain'), ...(data.shoeTypes ?? [])];
const counts = {};
const fRatios = [];
for (const run of runs) {
  const c = run.cells;
  const type = c.N35; const L1 = Number(c.N36); const L2 = Number(c.N38);
  const wb = { length: Number(c.BC38), IL: Number(c.Q48), IC: Number(c.Q54), cL: Number(c.Q49), cC: Number(c.Q55) };
  const e = shoeOutline(shoePreset(type, { webLength: L1, gussetLength: L2, thickness: L2 }));
  const where = `${run.inputs.material} NPS ${run.inputs.nps} type ${type}`;
  if ('BCDEGHI'.includes(type)) {
    for (const k of Object.keys(wb)) assert.ok(same(e[k], wb[k]), `${where}: ${k} ${e[k]} vs the workbook's ${wb[k]}`);
  } else if (type === 'A') {
    assert.ok(same(wb.length, L1) && same(wb.IL, L1 ** 3 / 12), `${where}: the workbook counts one line`);
    assert.ok(same(e.length, 2 * wb.length) && same(e.IL, 2 * wb.IL), `${where}: the engine counts both fillets`);
    assert.ok(same(wb.IC, L1 * L2 ** 2 / 8) && same(e.IC, 4 * wb.IC), `${where}: I_C = L1·L2²/8, a quarter of two lines L2 apart`);
    assert.ok(same(wb.cL, e.cL) && same(wb.cC, e.cC), `${where}: the distances agree`);
  } else if (type === 'F') {
    const swapped = shoeOutline(shoePreset('F', { webLength: L2, gussetLength: L1 }));
    assert.ok(same(wb.IL, swapped.IL) && same(wb.IC, swapped.IC), `${where}: the workbook's I are the swapped plates'`);
    for (const k of ['length', 'cL', 'cC']) assert.ok(same(wb[k], e[k]), `${where}: ${k} is the unswapped plates'`);
    fRatios.push((wb.cL / wb.IL) / (e.cL / e.IL));
  } else if (type === 'J') {
    assert.ok(same(wb.IC, L2 ** 3 / 12 + (5 * L2 ** 2) / 8), `${where}: I_C = L2³/12 + 5·L2²/8`);
    for (const k of ['length', 'IL', 'cL', 'cC']) assert.ok(same(wb[k], e[k]), `${where}: ${k} agrees`);
  } else if (type === 'K') {
    const xWb = (L1 ** 2 + L2 * L1) / (L1 + 2 * L2);
    assert.ok(same(wb.cL, Math.max(xWb, L1 - xWb)), `${where}: the workbook's centroid divides by L1 + 2·L2`);
    assert.ok(same(wb.length, 2 * L1 + L2) && same(e.length, wb.length), `${where}: the weld length is 2·L1 + L2`);
    assert.ok(same(wb.IC, e.IC) && same(wb.cC, e.cC), `${where}: I_C and c_C agree`);
  } else {
    assert.fail(`${where}: unknown type`);
  }
  counts[type] = (counts[type] ?? 0) + 1;
}
const span = fRatios.length ? `${Math.min(...fRatios).toFixed(2)}–${Math.max(...fRatios).toFixed(2)}` : 'none';
console.log(`PASS shoe-outline-benchmarks: ${runs.length} cases by type ${JSON.stringify(counts)}. B, C, D, E, G, H, I equal the workbook; A, F, J, K differ exactly as explained (type F: the workbook's longitudinal line load per unit moment is ${span}× the engine's)`);
