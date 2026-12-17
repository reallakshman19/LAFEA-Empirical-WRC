/**
 * Decision 25, batch 2b (SHOE-B2-AC3): the Kellogg and weld engines against the owner's private workbook.
 *
 * Needs the private benchmarks (scripts/lib/private-benchmarks.mjs); SKIPPED without them.
 *  1. Kellogg, fed the workbook's own outline numbers: every stress at the shoe and the pad's edge, every case and
 *     load case, equals the workbook to 1e-9, and so does every PASS/FAIL, except for one named difference, K1
 *     (Kellogg 3810 pages 1, 2, 13): with a pad, the app's pressure stress at the shoe is on the pipe's own wall T, the
 *     workbook's on the pipe and pad t. The check proves that is the only difference: each such stress equals the
 *     workbook's with P·R/(2t) or P·R/t taken out and P·R/(2T) or P·R/T put in, and each verdict follows from those.
 *  2. Kellogg with the engine's own outline: equal for types B, C, D, E, G, H, I (A, F, J and K differ only through
 *     the outline, see shoe-outline-benchmarks-check.mjs).
 *  3. The weld sheet: weld Z, area, stresses and largest loads equal to 1e-9 for every case. The shoe's own section
 *     equals too, except for the double-gusset type B: the workbook leaves out its end gussets' parallel-axis term in
 *     I about the across-pipe axis. The check proves that is the only difference, and that the workbook's I is then
 *     smaller (conservative).
 * Prints counts only.
 */
import assert from 'node:assert/strict';
import { requireShoeOracle } from './lib/private-benchmarks.mjs';
import { kelloggShoeCheck } from '../src/app/shoe/shoe-kellogg.js';
import { shoeOutline, shoePreset } from '../src/app/shoe/shoe-model.js';
import { footprint, plateRectangles, shoeWeldCheck, weldSectionPreset } from '../src/app/shoe/shoe-weld.js';

const data = requireShoeOracle();
const same = (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const mill = (v, u) => ({ value: Number(v), unit: u === '%' ? '%' : 'mm' });

let stresses = 0; let geometryCases = 0; let k1Stresses = 0; let k1Verdicts = 0;
for (const run of [...data.localStress, ...(data.shoeTypes ?? [])]) {
  const c = run.cells;
  const pad = c.N19 === 'Y';
  const where = `${run.inputs.material} NPS ${run.inputs.nps} type ${c.N35} pad ${c.N19} ${c.AH22}`;
  const shoe = (outline) => kelloggShoeCheck({
    pipe: { outsideDiameter: Number(c.BC16), wall: Number(c.N18), corrosionAllowance: Number(c.N21), millTolerance: mill(c.N22, c.S22) },
    pad: pad ? { width: Number(c.N40), length: Number(c.N41), thickness: Number(c.N20), millTolerance: mill(c.N23, c.S23) } : null,
    outline, height: Number(c.AH21), loads: { W: Number(c.AH18) * 1000, WL: Number(c.AH16) * 1000, WC: Number(c.AH20) * 1000 },
    pressure: Number(c.N26) * 0.1, allowable: Number(c.BC22), thermal: String(c.AH22).toLowerCase() === 'thermal',
  });
  const expect = [['SL', 0, c.BN16], ['SC', 0, c.BN20], ...(pad ? [['SL', 1, c.BN27], ['SC', 1, c.BN30]] : [])];
  const r = shoe({ length: Number(c.BC38), IL: Number(c.Q48), IC: Number(c.Q54), cL: Number(c.Q49), cC: Number(c.Q55) });
  assert.equal(r.ok, true, `${where}: ${r.reasons}`);
  // K1: the workbook's stress at the shoe, its pressure term moved from the pipe and pad (t) to the pipe alone (T).
  const P = Number(c.N26) * 0.1; const R = Number(c.BC16) / 2;
  const k1 = (k, i, wb) => {
    const p = r.places[i]; const div = k === 'SL' ? 2 : 1;
    return Number(wb) - (P * R) / (div * p.t) + (P * R) / (div * p.T);
  };
  const expected = expect.map(([k, i, wb]) => [k, i, k1(k, i, wb)]);
  for (const [k, i, v] of expected) {
    assert.ok(same(r.places[i][k], v), `${where}: ${r.places[i].id} ${k}`); stresses += 1;
    if (!same(v, Number(expect.find((e) => e[0] === k && e[1] === i)[2]))) k1Stresses += 1;
  }
  const wbWorst = Math.max(...expect.map((e) => Number(e[2]))) / Number(c.BC22);
  assert.equal(wbWorst <= 1, /PASS/u.test(c.BS35), `${where}: the workbook's own verdict follows from its stresses`);
  assert.equal(r.pass, Math.max(...expected.map((e) => e[2])) / Number(c.BC22) <= 1, `${where}: the verdict`);
  if (r.pass !== /PASS/u.test(c.BS35)) { assert.ok(pad && P > 0, `${where}: only K1 changes a verdict`); k1Verdicts += 1; }
  if ('BCDEGHI'.includes(c.N35)) {
    const own = shoe(shoeOutline(shoePreset(c.N35, { webLength: Number(c.N36), gussetLength: Number(c.N38) })));
    for (const [k, i, v] of expected) assert.ok(same(own.places[i][k], v), `${where}: own outline ${r.places[i].id} ${k}`);
    geometryCases += 1;
  }
}

const WELD = { K45: ['weld', 'Z_L'], K46: ['weld', 'Z_C'], K47: ['weld', 'A'], K48: ['weld', 'SL'], K49: ['weld', 'SC'], K50: ['weld', 'SA'], K57: ['weld', 'maxWL'], K58: ['weld', 'maxWC'],
  K62: ['section', 'Z_C'], K63: ['section', 'A'], K65: ['section', 'SC'], K66: ['section', 'SA'] };
let weldValues = 0; let typeB = 0;
for (const run of [...data.weld, ...(data.weldTypes ?? [])]) {
  const c = run.cells;
  const type = c.K26; const d = Number(c.K30); const b1 = Number(c.K28); const b2 = Number(c.K29);
  const where = `${run.inputs.shoeLoad} ${run.inputs.material} NPS ${run.inputs.nps} weld type ${type}`;
  const plates = weldSectionPreset(type, { d, b1, b2 });
  const r = shoeWeldCheck({ plates, weldLeg: Number(c.K31), height: Number(c.K27), loads: { W: Number(c.K33), WL: Number(c.K34), WC: Number(c.K35) }, allowable: Number(c.K42) });
  for (const [cell, [part, key]] of Object.entries(WELD)) { assert.ok(same(r[part][key], Number(c[cell])), `${where}: ${cell} ${part} ${key}`); weldValues += 1; }
  assert.equal(r.weld.pass, c.K54 === 'OK', `${where}: the weld verdict`);
  if (type === 'B') {
    const workbookI = (b1 * (d - 2 * b1) ** 3) / 12 + (b2 * b1 ** 3) / 6;
    const fp = footprint(plateRectangles(plates));
    assert.ok(same(Number(c.K115), workbookI), `${where}: the workbook's I has no parallel-axis term`);
    assert.ok(same(fp.IL, workbookI + 2 * b2 * b1 * (d / 2 - b1 / 2) ** 2), `${where}: the engine's I adds exactly that term`);
    assert.ok(same(Number(c.K61), workbookI / (d / 2)), `${where}: the workbook's Z_L follows from its I`);
    assert.ok(fp.IL > workbookI, `${where}: so the workbook is conservative`);
    typeB += 1;
  } else {
    for (const cell of ['K61', 'K64']) assert.ok(same(cell === 'K61' ? r.section.Z_L : r.section.SL, Number(c[cell])), `${where}: ${cell}`);
    assert.equal(r.section.pass, c.K70 === 'OK', `${where}: the section verdict`);
  }
}
console.log(`PASS shoe-engines-benchmarks: ${stresses} Kellogg stresses and every verdict equal the workbook, but for K1 (pressure on the pipe's own wall: ${k1Stresses} stresses, ${k1Verdicts} verdicts, each exactly that term); ${geometryCases} cases equal with the engine's own outline; ${weldValues} weld-sheet values equal; type B's section differs in ${typeB} cases by exactly the gussets' parallel-axis term (the workbook conservative)`);
