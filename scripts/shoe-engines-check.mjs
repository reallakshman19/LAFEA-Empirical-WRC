/**
 * Decision 25, batch 2b (SHOE-B2-AC2, SHOE-B2-AC4): the Kellogg, weld and WRC 537 engines against hand calculations.
 * Every number here is made up for the check (none comes from the owner's workbook), and every step is written out.
 *
 *  1. Kellogg at the shoe and at the pad's edge: a cross-shaped shoe on a 300 mm pipe with a pad, by hand. The
 *     pressure stress is on the pipe's own wall T at both places, the pad only bends (Kellogg 3810 pages 1, 2, 13; K1).
 *  2. A thermal case drops the 1.5 on fC; with no horizontal load the 1.75 branch is taken; with no pad there is one
 *     place; mill tolerance in % or mm; refusals.
 *  3. The stresses scale with the loads when there is no pressure (step L2's exact search relies on it).
 *  4. The weld and section of a single plate (d × b1), by the published formulas; the double-gusset section with the
 *     parallel-axis term of its gussets; a crossing gusset's overlap counted once; the largest loads fill the allowable.
 *  5. WRC 537: the shoe's bounding box, pad and loads go in as described; a 10" shoe with a pad is refused with WRC 537's
 *     own reason; a 48" shoe runs and equals the calculator run directly.
 */
import assert from 'node:assert/strict';
import { kelloggShoeCheck, lessMillTolerance } from '../src/app/shoe/shoe-kellogg.js';
import { shoeOutline, shoePreset } from '../src/app/shoe/shoe-model.js';
import { footprint, plateRectangles, shoeWeldCheck, weldSectionPreset } from '../src/app/shoe/shoe-weld.js';
import { shoeWrcCheck, wrcInputForShoe } from '../src/app/shoe/shoe-wrc.js';
import { calculateWrcAttachment } from '../src/app/wrc/wrc-calc.js';

const close = (a, b, what, rel = 1e-12) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);

// 1. By hand: pipe OD 300, wall 10 less 12.5 % less CA 1 = 7.75; pad 400 along × 320 around × 10 less 12.5 % = 8.75.
const pipe = { outsideDiameter: 300, wall: 10, corrosionAllowance: 1, millTolerance: { value: 12.5, unit: '%' } };
const pad = { length: 400, width: 320, thickness: 10, millTolerance: { value: 12.5, unit: '%' } };
const cross = shoePreset('I', { webLength: 200, gussetLength: 100 });
const base = { pipe, pad, outline: shoeOutline(cross), height: 250, loads: { W: 10000, WL: 4000, WC: 3000 }, pressure: 2, allowable: 150 };
{
  const R = 150; const tPipe = 7.75; const tShoe = 7.75 + 8.75;
  // Shoe outline (a cross 200 × 100): length 300, IL = 200³/12, cL = 100, IC = 100³/12, cC = 50.
  const fL = (4000 * 250) * 100 / (200 ** 3 / 12); // 150 N/mm
  const fC = (3000 * 250) * 50 / (100 ** 3 / 12); // 450 N/mm
  const fA = 10000 / 300;
  close(fL, 150, 'fL by hand'); close(fC, 450, 'fC by hand');
  const shapeShoe = Math.sqrt(R) / tShoe ** 1.5;
  const SLshoe = 1.17 * (fL + 1.5 * fA) * shapeShoe + 2 * R / (2 * tPipe);
  const SCshoe = 1.17 * (Math.hypot(fL, 1.5 * fC) + 1.5 * fA) * shapeShoe + 2 * R / tPipe;
  // Pad edge: a rectangle of lines 400 × 320: IL = 400³/6 + 320·400²/2, cL = 200; IC = 320³/6 + 400·320²/2, cC = 160.
  const pfL = (4000 * 250) * 200 / (400 ** 3 / 6 + 320 * 400 ** 2 / 2);
  const pfC = (3000 * 250) * 160 / (320 ** 3 / 6 + 400 * 320 ** 2 / 2);
  const pfA = 10000 / (2 * (400 + 320));
  const shapePad = Math.sqrt(R) / tPipe ** 1.5;
  const SLpad = 1.17 * (pfL + 1.5 * pfA) * shapePad + 2 * R / (2 * tPipe);
  const SCpad = 1.17 * (Math.hypot(pfL, 1.5 * pfC) + 1.5 * pfA) * shapePad + 2 * R / tPipe;
  const r = kelloggShoeCheck(base);
  assert.equal(r.ok, true);
  const [shoe, edge] = r.places;
  close(shoe.t, tShoe, 't at the shoe'); close(edge.t, tPipe, 't at the pad edge');
  close(shoe.T, tPipe, 'T at the shoe: the pipe alone'); close(edge.T, tPipe, 'T at the pad edge');
  close(shoe.lineLoads.fL, fL, 'fL'); close(shoe.lineLoads.fC, fC, 'fC'); close(shoe.lineLoads.fA, fA, 'fA');
  close(shoe.SL, SLshoe, 'SL at the shoe'); close(shoe.SC, SCshoe, 'SC at the shoe');
  close(edge.SL, SLpad, 'SL at the pad edge'); close(edge.SC, SCpad, 'SC at the pad edge');
  const worst = Math.max(SLshoe, SCshoe, SLpad, SCpad) / 150;
  close(r.worst.ratio, worst, 'worst ratio'); assert.equal(r.pass, worst <= 1);
  close(r.moments.ML, 1e6, 'ML = WL·height'); close(r.moments.MC, 750000, 'MC = WC·height');
}
// 2. Thermal, the 1.75 branch, no pad, mill in mm, refusals.
{
  const thermal = kelloggShoeCheck({ ...base, thermal: true }).places[0];
  const plain = kelloggShoeCheck(base).places[0];
  const shape = Math.sqrt(150) / 16.5 ** 1.5;
  close(thermal.SC, 1.17 * (Math.hypot(150, 450) + 1.5 * (10000 / 300)) * shape + 300 / 7.75, 'thermal SC drops the 1.5');
  close(thermal.SL, plain.SL, 'thermal SL unchanged');
  const vertical = kelloggShoeCheck({ ...base, loads: { W: 10000 } }).places[0];
  assert.equal(vertical.branch, '1.75');
  close(vertical.SC, 1.75 * (10000 / 300) * shape + 300 / 7.75, 'no horizontal load: the 1.75 branch');
  const bare = kelloggShoeCheck({ ...base, pad: null });
  assert.equal(bare.places.length, 1); close(bare.places[0].t, 7.75, 'no pad: the pipe alone'); close(bare.places[0].T, 7.75, 'no pad: T = t');
  close(lessMillTolerance(10, { value: 0.3, unit: 'mm' }), 9.7, 'mill tolerance in mm');
  close(lessMillTolerance(10, { value: 12.5, unit: '%' }), 8.75, 'mill tolerance in %');
  assert.match(kelloggShoeCheck({ ...base, allowable: 0 }).reasons.join(' '), /allowable/u);
  assert.match(kelloggShoeCheck({ ...base, pipe: { ...pipe, wall: 1 } }).reasons.join(' '), /wall/u);
  const lone = kelloggShoeCheck({ ...base, outline: shoeOutline([{ id: 'w', kind: 'web', x: 0, y: 0, length: 200, thickness: 10, faces: 'line' }]) });
  assert.equal(lone.ok, false); assert.match(lone.reasons.join(' '), /no width around the pipe/u);
}
// 3. Proportional to the loads with no pressure.
{
  const one = kelloggShoeCheck({ ...base, pressure: 0 });
  const two = kelloggShoeCheck({ ...base, pressure: 0, loads: { W: 20000, WL: 8000, WC: 6000 } });
  one.places.forEach((p, i) => { close(two.places[i].SL, 2 * p.SL, `${p.id} SL doubles`); close(two.places[i].SC, 2 * p.SC, `${p.id} SC doubles`); });
}
// 4. The weld and the section.
{
  const d = 200; const b1 = 10; const b2 = 120; const h = 6; const th = h / Math.SQRT2;
  const loads = { W: 9000, WL: 2000, WC: 1500 }; const E = 220; const S = 117;
  const a = shoeWeldCheck({ plates: weldSectionPreset('A', { d, b1, b2 }), weldLeg: h, height: E, loads, allowable: S });
  close(a.weld.A, th * 2 * (d + b1), 'weld area: throat × perimeter');
  close(a.weld.Z_L, th * (d ** 3 / 6 + b1 * d ** 2 / 2) / (d / 2), 'weld Z_L: d³/6 + b1·d²/2 over d/2');
  close(a.weld.Z_C, th * (b1 ** 3 / 6 + d * b1 ** 2 / 2) / (b1 / 2), 'weld Z_C');
  close(a.section.A, d * b1, 'section area'); close(a.section.Z_L, (b1 * d ** 3 / 12) / (d / 2), 'section Z_L'); close(a.section.Z_C, (d * b1 ** 3 / 12) / (b1 / 2), 'section Z_C');
  close(a.weld.SL, 2000 * E / a.weld.Z_L, 'SL = ML/Z'); close(a.weld.SA, 9000 / a.weld.A, 'SA = W/A');
  assert.equal(a.weld.pass, a.weld.SL + a.weld.SA <= S && a.weld.SC + a.weld.SA <= S);
  const filled = shoeWeldCheck({ plates: weldSectionPreset('A', { d, b1, b2 }), weldLeg: h, height: E, loads: { ...loads, WL: a.weld.maxWL }, allowable: S });
  close(filled.weld.longitudinal, S, 'the largest axial load fills the allowable', 1e-11);
  const b = footprint(plateRectangles(weldSectionPreset('B', { d, b1, b2 })));
  close(b.area, b1 * (d - 2 * b1) + 2 * b2 * b1, 'double-gusset area');
  close(b.IL, (b1 * (d - 2 * b1) ** 3) / 12 + 2 * ((b2 * b1 ** 3) / 12 + b2 * b1 * (d / 2 - b1 / 2) ** 2), 'double-gusset I with the gussets\' parallel-axis term');
  const crossing = footprint(plateRectangles(shoePreset('I', { webLength: d, gussetLength: b2, thickness: b1 })));
  close(crossing.area, d * b1 + b2 * b1 - b1 * b1, 'a crossing gusset\'s overlap counted once');
}
// 5. WRC 537.
{
  const plates = shoePreset('E', { webLength: 300, gussetLength: 110, thickness: 10 });
  const input = wrcInputForShoe({ pipe, pad, plates, height: 250, loads: { W: 20000, WL: 6000, WC: 5000 }, pressure: 1.5, allowable: 138 });
  close(input.attachmentLength, 310, 'along: the web plus half a gusset each end'); close(input.attachmentWidth, 110, 'around: the gusset');
  assert.equal(input.attachmentType, 'RECTANGULAR'); assert.equal(input.padLength, 400); assert.equal(input.padWidth, 320);
  assert.deepEqual(input.loads, { P: 20000, Vc: 5000, Vl: 6000, Mc: 1250, Ml: 1500, Mt: 0 });
  const small = shoeWrcCheck({ pipe: { outsideDiameter: 273.05, wall: 9.27, corrosionAllowance: 1 }, pad: { width: 300, length: 400, thickness: 9.27 }, plates, height: 250, loads: { W: 20000, WL: 6000, WC: 5000 }, pressure: 1.5, allowable: 138 });
  assert.equal(small.result.ok, false); assert.match(small.result.reasons.map((x) => x.text).join(' '), /γ = 7\.8/u);
  const big = shoeWrcCheck({ pipe: { outsideDiameter: 1219.2, wall: 12.7, corrosionAllowance: 1 }, pad: null, plates: shoePreset('E', { webLength: 300, gussetLength: 300, thickness: 10 }), height: 250, loads: { W: 20000, WL: 6000, WC: 5000 }, pressure: 1.5, allowable: 138 });
  assert.equal(big.result.ok, true);
  close(big.result.governing.stressIntensity, calculateWrcAttachment(big.input).governing.stressIntensity, 'the same as the calculator run directly');
}
console.log('PASS shoe-engines: Kellogg at the shoe and pad edge by hand, thermal, the 1.75 branch, no pad, mill tolerance, refusals, proportional to the loads; weld and section by the published formulas, the parallel-axis term, overlaps once, largest loads; WRC 537 input, refusal and run');
