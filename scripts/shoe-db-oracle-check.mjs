/**
 * The pipe-shoe database against the owner's retired workbook (SHOE-DB-AC1): the database equals the workbook, and
 * the lookups set a standard shoe up exactly as the workbook does.
 *
 * Needs the private benchmarks (scripts/lib/private-benchmarks.mjs); SKIPPED without them.
 *  1. Every cell of the two shoe tables and the schedule equals the workbook's (Excel's own values);
 *     a corrected cell (D8) keeps the workbook's value beside its own, and that one equals it.
 *  2. Every local-stress case, from the workbook's own inputs only (class, NPS, pad, load case, pressure,
 *     temperature): OD, wall, corrosion allowance, mill tolerance and its unit, pad thickness, width and length,
 *     Sc, Sh, the arrangement, L1, L2, height, the three loads and the case's allowable equal the workbook's cells.
 *  3. Every weld case: the section, d, b1, b2, lever arm, weld leg, the three loads, the support material and its
 *     allowable SH at the workbook's fixed shoe temperature equal (the app itself uses the design temperature, D4). SH comes from neighbouring columns, the workbook's from whole hundreds of °F (D6): where they
 *     differ, the check proves the workbook's way gives its number, and counts the case.
 * Prints counts only: the workbook's numbers are in the database, not in this output.
 */
import assert from 'node:assert/strict';
import { requireShoeOracle } from './lib/private-benchmarks.mjs';
import { SHOE_DB } from '../src/app/shoe/shoe-db.js';
import { WORKBOOK_STAINLESS, scheduleCorrection, standardShoe, supportMaterial, valueAt, valueAtHundreds } from '../src/app/shoe/shoe-lookup.js';

const data = requireShoeOracle();
const same = (a, b, rel = 1e-9) => Math.abs(Number(a) - Number(b)) <= rel * Math.max(1, Math.abs(Number(b)));
const blank = (v) => v === null || v === undefined || v === '';
const colName = (n) => { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const colNum = (s) => [...s].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);

// 1. The tables, cell by cell.
let cells = 0;
const compareRows = (rows, block, col0, row0, width, what) => {
  rows.forEach((r, i) => {
    for (let k = 0; k < width; k += 1) {
      const addr = `${colName(colNum(col0) + k)}${row0 + i}`;
      const wb = block[addr];
      const db = r[k];
      if (blank(wb)) assert.ok(db === null, `${what} ${addr}: blank in the workbook, ${db} in the database`);
      else if (typeof db === 'string') assert.equal(db, String(wb).trim(), `${what} ${addr}`);
      else assert.ok(same(db, wb), `${what} ${addr}: ${db} vs the workbook's`);
      cells += 1;
    }
  });
};
const T = data.templates;
compareRows(SHOE_DB.shoeTables.localStress.CS, T.localStressCS, 'CK', 46, 10, 'local-stress CS');
compareRows(SHOE_DB.shoeTables.localStress.SS, T.localStressSS, 'CK', 84, 10, 'local-stress SS');
compareRows(SHOE_DB.shoeTables.weld.CS, T.weld, 'BF', 43, 10, 'weld CS');
compareRows(SHOE_DB.shoeTables.weld.SS, T.weld, 'BQ', 44, 10, 'weld SS');
// Schedule: database columns → workbook columns A..O (J and M are empty in the workbook).
const SCHED_COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L', 'N', 'O'];
SHOE_DB.schedule.rows.forEach((r, i) => SCHED_COLS.forEach((c, k) => {
  const wb = T.schedule[`${c}${9 + i}`];
  if (typeof r[k] === 'string') assert.equal(r[k], String(wb).trim(), `schedule ${c}${9 + i}`);
  else {
    const value = scheduleCorrection(r[0], SHOE_DB.schedule.columns[k])?.workbook ?? r[k];
    assert.ok(same(value, wb), `schedule ${c}${9 + i}: ${value} vs the workbook's`);
  }
  cells += 1;
}));

// 2. Local-stress cases from their inputs only.
const kindOf = Object.fromEntries(SHOE_DB.rules.loadCases.map(([name, kind]) => [name.toLowerCase(), kind]));
let local = 0; let lookups = 0;
for (const run of data.localStress) {
  const c = run.cells; const x = run.inputs;
  const s = standardShoe({ table: 'localStress', cls: x.material, nps: x.nps, pad: x.pad === 'Y', pressure: x.pressureBarG, tempC: x.temperatureC, stainless: WORKBOOK_STAINLESS, plate: 'CARBON', workbookSchedule: true });
  const where = `${x.material} NPS ${x.nps} pad ${x.pad} ${x.loadCase}`;
  assert.ok(s.ok, `${where}: ${s.problems}`);
  const f = s.fields;
  const kind = kindOf[String(x.loadCase).toLowerCase()];
  const rule = f.criteria.rules[kind];
  const pairs = [
    ['OD', f.pipe.outsideDiameter, c.BC16], ['wall', f.pipe.wall, c.N18], ['CA', f.pipe.corrosionAllowance, c.N21],
    ['mill', f.pipe.millTolerance.value, c.N22], ['pad mill', f.pad.millTolerance.value, c.N23],
    ['Sc', f.materials.Sc, c.N29], ['Sh', f.materials.Sh, c.N30],
    ['L1', f.shoe.webLength, c.N36], ['L2', f.shoe.gussetLength, c.N38], ['height', f.shoe.height, c.AH21],
    ['PL', f.cases[0].WL, c.AH16], ['PA', f.cases[0].W, c.AH18], ['PC', f.cases[0].WC, c.AH20],
    ['allowable', rule.a * f.materials.Sc + rule.b * f.materials.Sh, c.BC22],
  ];
  if (x.pad === 'Y') pairs.push(['pad t', f.pad.thickness, c.N20], ['pad width', f.pad.width, c.N40], ['pad length', f.pad.length, c.N41]);
  for (const [what, app, wb] of pairs) { assert.ok(same(app, wb), `${where}: ${what} ${app} vs the workbook's`); lookups += 1; }
  assert.equal(f.pipe.millTolerance.unit, c.S22 === '%' ? '%' : 'mm', `${where}: mill unit`);
  assert.equal(f.shoe.type, c.N35, `${where}: arrangement`);
  lookups += 2; local += 1;
}

// 3. Weld cases from their inputs only.
let weld = 0; let weldLookups = 0; let hundreds = 0;
for (const run of data.weld) {
  const c = run.cells; const x = run.inputs;
  const s = standardShoe({ table: 'weld', cls: x.material, nps: x.nps, pad: true, pressure: 0, tempC: 400, stainless: WORKBOOK_STAINLESS, plate: 'CARBON', workbookSchedule: true });
  const where = `weld ${x.shoeLoad} ${x.material} NPS ${x.nps}`;
  assert.ok(s.weldSection, `${where}: ${s.problems}`);
  const w = s.weldSection; const f = s.fields;
  const pairs = [['b1', w.b1, c.K28], ['b2', w.b2, c.K29], ['d', w.d, c.K30], ['W', f.cases[0].W * 1000, c.K33],
    ['WL', f.cases[0].WL * 1000, c.K34], ['WC', f.cases[0].WC * 1000, c.K35], ['E', f.shoe.height, c.K27], ['h', f.shoe.weldLeg, c.K31]];
  for (const [what, app, wb] of pairs) { assert.ok(same(app, wb), `${where}: ${what} ${app} vs the workbook's`); weldLookups += 1; }
  assert.equal(w.type, c.K26, `${where}: section`);
  const sup = supportMaterial(x.material, x.nps, undefined, 'CARBON');
  assert.equal(sup.grade, c.K41, `${where}: support material`);
  assert.ok(same(sup.temperatureC, c.K40), `${where}: shoe temperature`);
  // The app checks the shoe at the design temperature (D4); at the workbook's fixed shoe temperature it gives its SH.
  assert.equal(s.support.temperatureC, 400, `${where}: the shoe at the design temperature`);
  const atWorkbook = valueAt(sup.grade, sup.temperatureC);
  if (same(atWorkbook.MPa, c.K42)) weldLookups += 1;
  else {
    const h = valueAtHundreds(sup.grade, sup.temperatureC);
    assert.ok(h.ok && same(h.MPa, c.K42), `${where}: SH ${atWorkbook.MPa} is neither the workbook's nor its hundreds interpolation`);
    hundreds += 1;
  }
  weldLookups += 4; weld += 1;
}
assert.ok(local >= 580 && weld >= 104, `only ${local} local and ${weld} weld cases`);
console.log(`PASS shoe-db-oracle: ${cells} table cells equal the workbook; ${local} local-stress cases from their inputs give the workbook's ${lookups} looked-up values; ${weld} weld cases give its ${weldLookups}, and ${hundreds} SH values differ only by the workbook's interpolation between whole hundreds of °F (D6)`);
