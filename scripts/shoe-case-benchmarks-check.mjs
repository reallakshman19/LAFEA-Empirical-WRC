/**
 * Decision 25, batch 3a (SHOE-B3-AC2): the owner's benchmark cases typed into the calculator's case, as its form
 * holds them (mm, kN, bar, a criteria rule per kind), give the workbook's numbers.
 *
 * Needs the private benchmarks (scripts/lib/private-benchmarks.mjs); SKIPPED without them. Every local-stress case
 * whose arrangement the engine draws as the workbook does (B, C, D, E, G, H, I) goes through runShoeCase(), the same
 * function the panel runs: SL and SC at the shoe and the pad's edge, and the verdict, equal the workbook to 1e-9,
 * but for K1 (Kellogg 3810: the pressure stress at the shoe is on the pipe's own wall T, not the pipe and pad t): each
 * such stress is the workbook's with exactly that term moved, and each verdict follows.
 * Prints counts only.
 */
import assert from 'node:assert/strict';
import { requireShoeOracle } from './lib/private-benchmarks.mjs';
import { runShoeCase } from '../src/app/shoe/shoe-case.js';

const data = requireShoeOracle();
const same = (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const KIND = { sustain: 'SUSTAINED', thermal: 'THERMAL', hydrotest: 'HYDROTEST', occasional: 'OCCASIONAL', blast: 'OTHER' };
const mill = (v, u) => ({ value: Number(v), unit: u === '%' ? '%' : 'mm' });

let cases = 0; let stresses = 0; let k1Stresses = 0; let k1Verdicts = 0;
for (const run of [...data.localStress, ...(data.shoeTypes ?? [])]) {
  const c = run.cells;
  if (!'BCDEGHI'.includes(c.N35)) continue;
  const kind = KIND[String(c.AH22).toLowerCase()];
  assert.ok(kind, `unknown load case ${c.AH22}`);
  const S = Number(c.BC22);
  const rules = Object.fromEntries(Object.values(KIND).map((k) => [k, { a: 0, b: 1 }]));
  const r = runShoeCase({
    pipe: { outsideDiameter: Number(c.BC16), wall: Number(c.N18), corrosionAllowance: Number(c.N21), millTolerance: mill(c.N22, c.S22) },
    pad: { on: c.N19 === 'Y', width: Number(c.N40), length: Number(c.N41), thickness: Number(c.N20), millTolerance: mill(c.N23, c.S23) },
    pressure: Number(c.N26),
    materials: { Sc: S, Sh: S, shoeS: 100 },
    shoe: { type: c.N35, webLength: Number(c.N36), gussetLength: Number(c.N38), plateThickness: 10, height: Number(c.AH21), weldLeg: 6 },
    criteria: { example: false, label: 'Benchmark', rules },
    cases: [{ name: String(c.AH22), kind, W: Number(c.AH18), WL: Number(c.AH16), WC: Number(c.AH20), pressure: '' }],
  });
  const where = `${run.inputs.material} NPS ${run.inputs.nps} type ${c.N35} pad ${c.N19} ${c.AH22}`;
  assert.equal(r.ok, true, `${where}: ${r.problems}`);
  const k = r.cases[0].kellogg;
  const expect = [[0, 'SL', c.BN16], [0, 'SC', c.BN20], ...(c.N19 === 'Y' ? [[1, 'SL', c.BN27], [1, 'SC', c.BN30]] : [])];
  const PR = Number(c.N26) * 0.1 * Number(c.BC16) / 2;
  const k1 = (i, key, wb) => { const p = k.places[i]; const div = key === 'SL' ? 2 : 1; return Number(wb) - PR / (div * p.t) + PR / (div * p.T); };
  for (const [i, key, wb] of expect) {
    const v = k1(i, key, wb);
    assert.ok(same(k.places[i][key], v), `${where}: ${k.places[i].id} ${key} ${k.places[i][key]} vs ${v}`); stresses += 1;
    if (!same(v, Number(wb))) k1Stresses += 1;
  }
  const kelloggPass = k.places.every((p) => p.ratioSL <= 1 && p.ratioSC <= 1);
  assert.equal(kelloggPass, Math.max(...expect.map(([i, key, wb]) => k1(i, key, wb))) / S <= 1, `${where}: the verdict`);
  if (kelloggPass !== /PASS/u.test(c.BS35)) { assert.ok(c.N19 === 'Y' && PR > 0, `${where}: only K1 changes a verdict`); k1Verdicts += 1; }
  cases += 1;
}
assert.ok(cases > 100, `only ${cases} cases`);
console.log(`PASS shoe-case-benchmarks: ${cases} benchmark cases typed into the calculator's case give the workbook's ${stresses} stresses and every verdict, but for K1 (pressure on the pipe's own wall: ${k1Stresses} stresses, ${k1Verdicts} verdicts, each exactly that term)`);
