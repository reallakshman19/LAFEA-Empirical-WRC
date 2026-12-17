/**
 * The retired workbook against the calculator, end to end (SHOE-STD-AC2): every case of the owner's workbook, set up
 * from its own inputs only (class, NPS, pad, load case, pressure, temperature) through "From the database"
 * (standardShoe + applyStandardShoe) and run by the calculator (runShoeCase), gives the workbook's results, or
 * differs for a named reason that the check proves is the only one.
 *
 * Needs the private benchmarks (scripts/lib/private-benchmarks.mjs); SKIPPED without them. The shoe is put at the
 * workbook's fixed shoe temperature here (D4), as the workbook's own SH needs. Prints counts only.
 *  - Local stress: SL and SC at the shoe and the pad's edge, and the verdict. Where the arrangement's outline is not
 *    the workbook's (types A and F), Kellogg fed the workbook's own outline numbers gives its stresses: the outline is
 *    the only difference (scripts/shoe-outline-benchmarks-check.mjs says why each formula differs).
 *  - Weld: the weld's Z, area, stresses, verdict and largest loads; the section's too, except type B's Z_L and SL,
 *    where the workbook leaves out the end gussets' parallel-axis term (scripts/shoe-engines-benchmarks-check.mjs).
 *    For SS shoes SH is the workbook's only by its interpolation between whole hundreds (D6): those cases compare
 *    every stress, and the verdict and largest loads at the workbook's SH.
 */
import assert from 'node:assert/strict';
import { requireShoeOracle } from './lib/private-benchmarks.mjs';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, prepareShoeCase, runShoeCase } from '../src/app/shoe/shoe-case.js';
import { kelloggShoeCheck } from '../src/app/shoe/shoe-kellogg.js';
import { SHOE_DB } from '../src/app/shoe/shoe-db.js';
import { standardShoe } from '../src/app/shoe/shoe-lookup.js';
import { applyStandardShoe } from '../src/app/shoe/shoe-standard.js';
import { shoeWeldCheck } from '../src/app/shoe/shoe-weld.js';

const data = requireShoeOracle();
const same = (a, b, rel = 1e-9) => Math.abs(Number(a) - Number(b)) <= rel * Math.max(1, Math.abs(Number(b)));
const blank = normalizeShoeCase(DEFAULT_SHOE_CASE);
const fixedShoeT = (cls) => SHOE_DB.rules.support[cls === 'CS' ? 'CS' : 'SS'].temperatureC;

let localCases = 0; let localValues = 0; const outlineOnly = {};
for (const run of data.localStress) {
  const c = run.cells; const x = run.inputs;
  const where = `${x.material} NPS ${x.nps} pad ${x.pad} ${x.loadCase}`;
  const std = standardShoe({ table: 'localStress', cls: x.material, nps: x.nps, pad: x.pad === 'Y', pressure: x.pressureBarG, tempC: x.temperatureC, shoeTempC: fixedShoeT(x.material) });
  const filled = applyStandardShoe(blank, std);
  const one = { ...filled, cases: filled.cases.filter((lc) => lc.name.toLowerCase() === String(x.loadCase).toLowerCase()) };
  assert.equal(one.cases.length, 1, `${where}: its load case`);
  const r = runShoeCase(one);
  assert.ok(r.ok, `${where}: ${r.problems}`);
  const k = r.cases[0].kellogg;
  const expect = [[0, 'SL', c.BN16], [0, 'SC', c.BN20], ...(x.pad === 'Y' ? [[1, 'SL', c.BN27], [1, 'SC', c.BN30]] : [])];
  const pass = (kk) => kk.places.every((p) => p.ratioSL <= 1 && p.ratioSC <= 1);
  if (expect.every(([i, key, wb]) => same(k.places[i][key], wb))) {
    assert.equal(pass(k), /PASS/u.test(c.BS35), `${where}: the verdict`);
    localValues += expect.length + 1;
  } else {
    // The outline is the only difference: the same case with the workbook's own outline numbers gives its stresses.
    const p = prepareShoeCase(normalizeShoeCase(one));
    const lc = one.cases[0];
    const wbOutline = { length: Number(c.BC38), IL: Number(c.Q48), IC: Number(c.Q54), cL: Number(c.Q49), cC: Number(c.Q55) };
    const kw = kelloggShoeCheck({ pipe: p.pipe, pad: p.pad, outline: wbOutline, height: p.height,
      loads: { W: lc.W * 1000, WL: lc.WL * 1000, WC: lc.WC * 1000 }, pressure: Number(one.pressure) * 0.1,
      allowable: r.cases[0].allowable, thermal: lc.kind === 'THERMAL' });
    for (const [i, key, wb] of expect) assert.ok(same(kw.places[i][key], wb), `${where}: with the workbook's outline, ${key}`);
    assert.equal(pass(kw), /PASS/u.test(c.BS35), `${where}: the verdict with the workbook's outline`);
    assert.ok('AF'.includes(c.N35), `${where}: an outline difference outside types A and F`);
    outlineOnly[c.N35] = (outlineOnly[c.N35] ?? 0) + 1;
  }
  localCases += 1;
}

const WELD = { K45: ['weld', 'Z_L'], K46: ['weld', 'Z_C'], K47: ['weld', 'A'], K48: ['weld', 'SL'], K49: ['weld', 'SC'], K50: ['weld', 'SA'],
  K62: ['section', 'Z_C'], K63: ['section', 'A'], K65: ['section', 'SC'], K66: ['section', 'SA'] };
const AT_SH = { K57: ['weld', 'maxWL'], K58: ['weld', 'maxWC'] };
let weldCases = 0; let weldValues = 0; let typeB = 0; let atWorkbookSH = 0;
for (const run of data.weld) {
  const c = run.cells; const x = run.inputs;
  const where = `weld ${x.shoeLoad} ${x.material} NPS ${x.nps}`;
  const std = standardShoe({ table: 'weld', cls: x.material, nps: x.nps, pad: true, pressure: 0, tempC: 400, shoeTempC: fixedShoeT(x.material) });
  const filled = applyStandardShoe(blank, std);
  const r = runShoeCase({ ...filled, cases: filled.cases.slice(0, 1) });
  assert.ok(r.ok, `${where}: ${r.problems}`);
  let w = r.cases[0].weld;
  for (const [cell, [part, key]] of Object.entries(WELD)) { assert.ok(same(w[part][key], c[cell]), `${where}: ${cell} ${part} ${key}`); weldValues += 1; }
  if (!same(filled.materials.shoeS, c.K42)) {
    // D6: the same shoe at the workbook's SH gives its verdict and largest loads.
    const p = prepareShoeCase(normalizeShoeCase(filled));
    const lc = filled.cases[0];
    w = shoeWeldCheck({ plates: p.plates, weldLeg: Number(filled.shoe.weldLeg), height: p.height, loads: { W: lc.W * 1000, WL: lc.WL * 1000, WC: lc.WC * 1000 }, allowable: Number(c.K42) });
    atWorkbookSH += 1;
  }
  for (const [cell, [part, key]] of Object.entries(AT_SH)) { assert.ok(same(w[part][key], c[cell]), `${where}: ${cell} ${part} ${key}`); weldValues += 1; }
  assert.equal(w.weld.pass, c.K54 === 'OK', `${where}: the weld verdict`);
  if (c.K26 === 'B') typeB += 1;
  else {
    assert.ok(same(w.section.Z_L, c.K61) && same(w.section.SL, c.K64), `${where}: the section along the pipe`);
    assert.equal(w.section.pass, c.K70 === 'OK', `${where}: the section verdict`);
    weldValues += 3;
  }
  weldValues += 1; weldCases += 1;
}
assert.ok(localCases >= 580 && weldCases >= 104, `only ${localCases} local and ${weldCases} weld cases`);
const outlines = Object.entries(outlineOnly).map(([t, n]) => `${n} of type ${t}`).join(' and ') || 'none';
console.log(`PASS shoe-workbook-parity: ${localCases} local-stress cases through the calculator: ${localValues} stresses and verdicts equal, and ${outlines} differ only by the outline; ${weldCases} weld cases: ${weldValues} values equal (type B's section along the pipe in ${typeB} left out, the workbook's missing term; ${atWorkbookSH} SS verdicts at the workbook's SH, D6)`);
