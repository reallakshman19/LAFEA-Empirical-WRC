/**
 * The pipe-shoe database and its lookups (SHOE-DB-AC2, SHOE-DB-AC3). Runs everywhere, CI included; the comparison
 * with the owner's workbook itself is scripts/shoe-db-oracle-check.mjs (private).
 *
 *  1. The tables are whole: every row as long as its columns, sizes rising, every shoe-table size in the schedule and
 *     the OD table, every number finite or a blank.
 *  2. The OD table equals the published pipe ODs (ASME B36.10M: the inch OD × 25.4) to 0.01 mm.
 *  2b. The corrected cells (D8) hold the corrected value and keep the workbook's; a filled shoe uses them,
 *     says so, and nothing else changes with it.
 *  3. The schedule's computed pad width is (OD + pad thickness)·3.14/3 (a 120° wrap, as the workbook takes π).
 *  4. The workbook's own hot allowables: CS and SDSS equal their grade rows interpolated (as the workbook rounded them), DSS within 0.1 %; SS and CRA
 *     do not (D3), so the lookup refuses them away from their own temperatures.
 *  5. The lookups by hand: the interpolation, its refusals, the rules (arrangement, section, corrosion allowance,
 *     mill tolerance, support material), the loads (the "axial" force is W, N → kN), the criteria and the five cases.
 *  8. The plate of an SS shoe (D7): the material table's stainless plate by default at every size and temperature;
 *     carbon steel by the workbook's weld rule when chosen, and said; no other class changes.
 *  7. The stainless choice (D3): 316L by default and never above the value on file at the same or a hotter temperature;
 *     316 by its row, up to 800 °F; every standard SS shoe uses one set for Sc, Sh and the plate; no other class changes.
 *  6. The weld table is the standard (D2): the default, listed first; a shoe from the older one says so, and whether the
 *     standard has that size; a table height that is not the weld sheet's lever arm is said.
 */
import assert from 'node:assert/strict';
import { KSI_TO_MPA, SHOE_DB } from '../src/app/shoe/shoe-db.js';
import {
  DEFAULT_PLATE, DEFAULT_STAINLESS, SHOE_PLATES, SHOE_TABLES, STAINLESS, STANDARD_TABLE, WORKBOOK_STAINLESS, allowableAt, classPipeGrade, coldAllowable, hotAllowable, millToleranceFor, olderTableNote, standardShoe, supportMaterial, tableClasses, tableSizes, valueAt, valueAtHundreds,
} from '../src/app/shoe/shoe-lookup.js';

const near = (a, b, tol) => Math.abs(a - b) <= tol;
const rel = (a, b, r = 1e-9) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
const okNum = (v) => v === null || Number.isFinite(v);

// 1. Whole tables.
const { columns } = SHOE_DB.shoeTables;
for (const table of ['localStress', 'weld']) {
  for (const cls of ['CS', 'SS']) {
    const rows = SHOE_DB.shoeTables[table][cls];
    assert.ok(rows.length >= 20, `${table} ${cls}: ${rows.length} rows`);
    rows.forEach((r, i) => {
      assert.equal(r.length, columns.length, `${table} ${cls} row ${i}`);
      assert.ok(r.every(okNum), `${table} ${cls} NPS ${r[0]}: a value is not a number`);
      if (i) assert.ok(r[0] > rows[i - 1][0], `${table} ${cls}: sizes must rise`);
      assert.ok(SHOE_DB.schedule.rows.some((s) => s[0] === r[0]), `${table} ${cls} NPS ${r[0]} not in the schedule`);
      assert.ok(SHOE_DB.outsideDiameters.some((s) => s[0] === r[0]), `${table} ${cls} NPS ${r[0]} not in the OD table`);
    });
  }
}
SHOE_DB.schedule.rows.forEach((r) => assert.equal(r.length, SHOE_DB.schedule.columns.length, `schedule NPS ${r[0]}`));
for (const t of ['allowables', 'hotYield']) {
  for (const [g, { S }] of Object.entries(SHOE_DB[t].grades)) {
    assert.equal(S.length, SHOE_DB[t].temperaturesF.length, `${t} ${g}`);
    assert.ok(S.every(okNum), `${t} ${g}: a value is not a number`);
  }
}

// 2. Published ODs.
const INCH_OD = { 0.5: 0.84, 0.75: 1.05, 1: 1.315, 1.5: 1.9, 2: 2.375, 3: 3.5, 4: 4.5, 6: 6.625, 8: 8.625, 10: 10.75, 12: 12.75 };
let ods = 0;
SHOE_DB.outsideDiameters.forEach(([nps, od], i) => {
  const inch = INCH_OD[nps] ?? nps;
  assert.ok(nps >= 14 || INCH_OD[nps] !== undefined, `NPS ${nps}: no published OD in this check`);
  assert.ok(near(od, inch * 25.4, 0.01), `NPS ${nps}: OD ${od} vs ${inch * 25.4}`);
  if (i) assert.ok(od > SHOE_DB.outsideDiameters[i - 1][1], 'ODs must rise');
  ods += 1;
});

// 2b. The corrected cells (D8).
const sc = (name) => SHOE_DB.schedule.columns.indexOf(name);
assert.deepEqual(SHOE_DB.corrections.map((c) => [c.table, c.nps, c.column, c.workbook]),
  [['schedule', 10, 'ssWall', 4.49], ['schedule', 10, 'ssPadThickness', 4.49], ['schedule', 10, 'ssPadWidthCalc', 290.4395333333334]]);
for (const c of SHOE_DB.corrections) assert.equal(SHOE_DB[c.table].rows.find((r) => r[0] === c.nps)[sc(c.column)], c.value, `NPS ${c.nps} ${c.column}`);
for (const r of SHOE_DB.schedule.rows) assert.equal(r[sc('ssPadThickness')], r[sc('ssWall')], `NPS ${r[0]}: an SS pad is as thick as its pipe`);
for (const [table, cls] of [['localStress', 'SS'], ['localStress', 'DSS'], ['weld', 'SS']]) {
  for (const pad of [true, false]) {
    const at = { table, cls, nps: 10, pad, pressure: 10, tempC: 200 };
    const [now, was] = [standardShoe(at), standardShoe({ ...at, workbookSchedule: true })];
    assert.deepEqual([now.fields.pipe.wall, was.fields.pipe.wall], [4.19, 4.49], `${table} ${cls} wall`);
    assert.deepEqual([now.fields.pad.thickness, was.fields.pad.thickness], [4.19, 4.49], `${table} ${cls} pad`);
    assert.match(now.sources['pipe.wall'], /B36\.19M-2004/u);
    assert.equal(now.notes.filter((n) => /^Pipe wall: 4\.19 mm.*workbook had 4\.49 mm/u.test(n)).length, 1, 'the wall correction is said once');
    assert.equal(now.notes.filter((n) => /^Pad thickness: 4\.19 mm.*workbook had 4\.49 mm/u.test(n)).length, pad ? 1 : 0, 'the pad correction is said where there is a pad');
    assert.deepEqual({ ...now.fields, pipe: { ...now.fields.pipe, wall: 4.49 }, pad: { ...now.fields.pad, thickness: 4.49 } }, was.fields, 'only the wall and the pad thickness differ');
  }
}
for (const at of [{ cls: 'CS', nps: 10 }, { cls: 'SS', nps: 8 }]) {
  assert.ok(!standardShoe({ ...at, pressure: 10, tempC: 200 }).notes.some((n) => /^(Pipe wall|Pad thickness)/u.test(n)), 'no note where nothing was corrected');
}

// 3. Pad width.
for (const r of SHOE_DB.schedule.rows) {
  assert.ok(rel(r[sc('csPadWidthCalc')], ((r[sc('od')] + r[sc('csPadThickness')]) * 3.14) / 3), `NPS ${r[0]}: CS pad width`);
  assert.ok(rel(r[sc('ssPadWidthCalc')], ((r[sc('od')] + r[sc('ssPadThickness')]) * 3.14) / 3), `NPS ${r[0]}: SS pad width`);
}

// 4. The workbook's own hot allowables against their rows (D3).
const own = SHOE_DB.classHotAllowable;
const rowAt = (cls, T) => valueAt(SHOE_DB.classGrade[cls], T).MPa;
// CS and SDSS as the workbook rounded them (to 0.005 MPa); DSS within 0.1 %.
for (const [cls, ok] of [['CS', (a, b) => near(a, b, 0.005)], ['SDSS', (a, b) => near(a, b, 0.005)], ['DSS', (a, b) => rel(a, b, 1e-3)]]) {
  own.temperaturesC.forEach((T, i) => { if (own.MPa[cls][i] !== null) assert.ok(ok(rowAt(cls, T), own.MPa[cls][i]), `${cls} at ${T} °C`); });
}
assert.ok(rowAt('SS', 400) > own.MPa.SS[1] * 1.2, 'SS: the row gives about 22 % more than the workbook (D3)');
assert.ok(rowAt('CRA', 200) > own.MPa.CRA[0] * 1.5, 'CRA: the row is far from the workbook\'s value (D3)');

// 5. The lookups by hand.
const a106 = valueAt('A106 Gr.B', 400); // 752 °F: 13.9 + (2/50)·(11.4 - 13.9) = 13.8 ksi
assert.ok(a106.ok && rel(a106.ksi, 13.8), `A106 Gr.B at 400 °C: ${a106.ksi}`);
assert.ok(rel(valueAt('A106 Gr.B', 20).ksi, 20), 'the first column covers -20 to 100 °F');
assert.ok(rel(valueAt('A283 Gr.C', 260).ksi, 16.3), 'exactly on a column (500 °F)');
assert.equal(valueAt('A106 Gr.B', 460).ok, false, '860 °F: a blank column refuses');
assert.equal(valueAt('A387 Gr.11 Cl.1', 490).ok, false, 'above the table refuses');
assert.equal(valueAt('A106 Gr.B', -40).ok, false, 'below -20 °F refuses');
assert.equal(valueAt('No such grade', 100).ok, false, 'an unknown grade refuses');
// Neighbouring columns vs the workbook's whole hundreds (D6): A387 at 450 °C = 842 °F.
assert.ok(rel(valueAt('A387 Gr.11 Cl.1', 450).ksi, 16.8 + (42 / 50) * (16.3 - 16.8)), 'A387 at 842 °F, neighbouring columns');
assert.ok(rel(valueAtHundreds('A387 Gr.11 Cl.1', 450).ksi, 16.8 + (42 / 100) * (15 - 16.8)), 'A387 at 842 °F, whole hundreds');
assert.ok(rel(coldAllowable('A106 Gr.B').MPa, 20 * KSI_TO_MPA), 'Sc of A106 Gr.B');
// Sh is ASME B31.3-2022's row (the owner, 2026-12-24); the workbook's own way still gives the workbook's own values.
assert.equal(hotAllowable('CS', 400, WORKBOOK_STAINLESS).MPa, own.MPa.CS[1], 'the workbook\'s own CS at 400 °C');
assert.ok(rel(hotAllowable('CS', 300, WORKBOOK_STAINLESS).MPa, rowAt('CS', 300)), 'the workbook\'s own CS at 300 °C: its row');
assert.equal(hotAllowable('SS', 400, WORKBOOK_STAINLESS).MPa, own.MPa.SS[1], 'the workbook\'s own SS at 400 °C');
// 572 °F: A106 Gr.B 19 + 0.72·(17.9 - 19) = 18.208 ksi. 752 °F: 13.9 + 0.04·(11.4 - 13.9) = 13.8 ksi.
assert.ok(rel(hotAllowable('CS', 300).MPa, 18.208 * KSI_TO_MPA), 'CS at 300 °C');
assert.ok(rel(hotAllowable('CS', 400).MPa, 13.8 * KSI_TO_MPA), 'CS at 400 °C');
assert.match(hotAllowable('CS', 300).source, /A106 Gr\.B, 18\.21 ksi, between 500 and 600 °F \(ASME B31\.3-2022 Table A-1, p\. 175, line 31\)/u);
// CRA is alloy 825 (D3, the owner 2026-12-24): its 23.3 ksi is the workbook's own CRA value, to its rounding.
assert.equal(classPipeGrade('CRA'), 'B423 N08825');
assert.ok(rel(hotAllowable('CRA', 200).MPa, 23.3 * KSI_TO_MPA) && near(hotAllowable('CRA', 200).MPa, own.MPa.CRA[0], 0.01), 'CRA at 200 °C: alloy 825, two sources');
assert.ok(rel(hotAllowable('CRA', 400).MPa, (23.2 + 0.04 * (23 - 23.2)) * KSI_TO_MPA), 'CRA at 400 °C');
const cra = standardShoe({ table: 'localStress', cls: 'CRA', nps: 10, pad: true, pressure: 1, tempC: 300 });
assert.deepEqual([cra.grade, cra.fields.materials.Sc, cra.fields.materials.Sh], ['B423 N08825', 23.3 * KSI_TO_MPA, 23.3 * KSI_TO_MPA], 'CRA: Sc and Sh of alloy 825');
assert.equal(cra.support.grade, 'A283 Gr.C', 'its shoe by the weld rule');
const craSmall = standardShoe({ table: 'localStress', cls: 'CRA', nps: 1, pad: true, pressure: 1, tempC: 300 });
assert.deepEqual([craSmall.support.grade, craSmall.fields.materials.shoeS], ['B424 N08825', 23.3 * KSI_TO_MPA], 'a small CRA shoe is of the class\'s own plate');
const craBook = standardShoe({ table: 'localStress', cls: 'CRA', nps: 1, pad: true, pressure: 1, tempC: 200, stainless: WORKBOOK_STAINLESS });
assert.deepEqual([craBook.grade, craBook.fields.materials.Sc, craBook.fields.materials.Sh, craBook.support.grade], ['B444 N06625', 40 * KSI_TO_MPA, own.MPa.CRA[0], 'B443 N06625'], 'the workbook\'s own CRA');
assert.equal(hotAllowable('SS', 300, WORKBOOK_STAINLESS).ok, false, 'the workbook has no SS value of its own at 300 °C');
assert.match(hotAllowable('CRA', 300, WORKBOOK_STAINLESS).problem, /^Type Sh: .*D3/u, 'the workbook has no CRA value of its own at 300 °C');
assert.deepEqual(millToleranceFor(24), { value: 12.5, unit: '%' });
assert.deepEqual(millToleranceFor(26), { value: 0.3, unit: 'mm' });
assert.deepEqual(supportMaterial('CS', 10), { grade: 'A283 Gr.C', temperatureC: 206 });
assert.deepEqual(supportMaterial('SS', 10, undefined, 'CARBON'), { grade: 'A387 Gr.11 Cl.1', temperatureC: 450 });
assert.deepEqual(supportMaterial('SS', 1.5, undefined, 'CARBON'), { grade: 'A240 TP316/316L', temperatureC: 450 });
assert.deepEqual(supportMaterial('CS', 10, 400), { grade: 'A283 Gr.C', temperatureC: 400 }, 'the design temperature (D4)');
assert.deepEqual(supportMaterial('SS', 10, 400, 'CARBON'), { grade: 'A283 Gr.C', temperatureC: 400 }, 'below 450 °C the rule picks A283 Gr.C');
assert.deepEqual(supportMaterial('SS', 10, 450, 'CARBON'), { grade: 'A387 Gr.11 Cl.1', temperatureC: 450 });
assert.deepEqual(tableSizes('weld', 'CS').slice(0, 2), [1.5, 2]);

const row = (table, cls, nps) => {
  const r = SHOE_DB.shoeTables[table][cls].find((x) => x[0] === nps);
  return Object.fromEntries(columns.map((c, i) => [c, r[i]]));
};
const cs10 = standardShoe({ table: 'localStress', cls: 'CS', nps: 10, pad: true, pressure: 19.6, tempC: 400 });
const t10 = row('localStress', 'CS', 10);
assert.ok(cs10.ok, cs10.problems.join('; '));
assert.equal(cs10.fields.shoe.type, 'E');
assert.equal(cs10.fields.pipe.outsideDiameter, 273.05);
assert.equal(cs10.fields.pipe.corrosionAllowance, 1);
assert.deepEqual([cs10.fields.shoe.webLength, cs10.fields.shoe.gussetLength, cs10.fields.shoe.height, cs10.fields.shoe.plateThickness], [t10.W, t10.H, t10.L, t10.WT]);
assert.deepEqual([cs10.fields.pad.width, cs10.fields.pad.length], [t10.padWidth, t10.padLength]);
assert.deepEqual(cs10.fields.cases.map((c) => c.kind), ['SUSTAINED', 'THERMAL', 'HYDROTEST', 'OCCASIONAL', 'BLAST']);
for (const c of cs10.fields.cases) {
  assert.ok(rel(c.W, t10.axial / 1000) && rel(c.WL, t10.longitudinal / 1000) && rel(c.WC, t10.circumferential / 1000), 'loads: axial → W, N → kN');
}
assert.deepEqual(cs10.fields.criteria.rules.HYDROTEST, { a: 2.4, b: 0 });
assert.deepEqual(cs10.fields.criteria.rules.SUSTAINED, { a: 0, b: 2 });
assert.equal(cs10.fields.criteria.example, false);
assert.ok(cs10.sources['materials.Sh'] && cs10.sources['pipe.wall'], 'every filled field says where it came from');
// At 400 °C (752 °F) A283 Gr.C is beyond its table (750 °F): the shoe allowable is left to type, and said (D4).
assert.ok(cs10.fields.materials.shoeS === '' && cs10.notes.some((n) => /A283 Gr\.C/u.test(n)), 'A283 Gr.C at 400 °C: type it');
const cs10at300 = standardShoe({ table: 'localStress', cls: 'CS', nps: 10, pad: true, pressure: 19.6, tempC: 300 });
assert.ok(rel(cs10at300.fields.materials.shoeS, (15 + 0.72 * (14.1 - 15)) * KSI_TO_MPA), 'the shoe allowable at the design temperature (D4)');
const cs10shoe = standardShoe({ table: 'localStress', cls: 'CS', nps: 10, pad: true, pressure: 19.6, tempC: 400, shoeTempC: 206 });
assert.ok(rel(cs10shoe.fields.materials.shoeS, (15.7 + 0.028 * (15 - 15.7)) * KSI_TO_MPA) && /you set/u.test(cs10shoe.sources['materials.shoeS']), 'a shoe temperature of your own');
assert.equal(standardShoe({ table: 'localStress', cls: 'CS', nps: 2, pad: false, pressure: 1, tempC: 100 }).fields.shoe.type, 'A');
assert.equal(standardShoe({ table: 'localStress', cls: 'CS', nps: 30, pad: false, pressure: 1, tempC: 100 }).fields.shoe.type, 'F');
assert.equal(standardShoe({ table: 'localStress', cls: 'SS', nps: 10, pad: false, pressure: 1, tempC: 100 }).fields.pipe.corrosionAllowance, 0);
assert.equal(standardShoe({ table: 'weld', cls: 'CS', nps: 4, pad: true, pressure: 1, tempC: 100 }).weldSection.type, 'A');
assert.equal(standardShoe({ table: 'weld', cls: 'CS', nps: 6, pad: true, pressure: 1, tempC: 100 }).weldSection.type, 'B');
const ss300 = standardShoe({ table: 'localStress', cls: 'SS', nps: 10, pad: true, pressure: 1, tempC: 300 });
assert.ok(ss300.ok && rel(ss300.fields.materials.Sh, (14.8 + 0.72 * (14 - 14.8)) * KSI_TO_MPA) && /A312 TP316L, 14\.22 ksi/u.test(ss300.sources['materials.Sh']), 'SS at 300 °C: 316L\'s own row');
const blankLoads = standardShoe({ table: 'localStress', cls: 'CS', nps: 0.5, pad: false, pressure: 1, tempC: 100 });
assert.ok(blankLoads.fields.cases[0].W === 0 && blankLoads.notes.some((n) => /taken as 0/u.test(n)), 'a blank load is 0, said');
assert.equal(standardShoe({ table: 'localStress', cls: 'CS', nps: 10, pad: true, pressure: '', tempC: 400 }).ok, false, 'no pressure');
assert.equal(standardShoe({ table: 'localStress', cls: 'CS', nps: 11, pad: true, pressure: 1, tempC: 400 }).ok, false, 'no NPS 11');
assert.equal(standardShoe({ table: 'weld', cls: 'DSS', nps: 10, pad: true, pressure: 1, tempC: 400 }).ok, false, 'the weld table is CS and SS');

// 6. The standard table (D2).
assert.equal(STANDARD_TABLE, 'weld');
assert.equal(Object.keys(SHOE_TABLES)[0], 'weld', 'the standard is listed first');
assert.ok(/older/u.test(SHOE_TABLES.localStress) && !/older/u.test(SHOE_TABLES.weld), 'the other table is called older wherever it is named');
for (const cls of ['CS', 'SS']) {
  for (const nps of tableSizes('weld', cls)) {
    const at = { cls, nps, pad: true, pressure: 10, tempC: 200 };
    const std = standardShoe(at);
    assert.deepEqual(std, standardShoe({ ...at, table: 'weld' }), `${cls} ${nps}: with no table named, the standard one`);
    const t = row('weld', cls, nps);
    assert.deepEqual([std.weldSection.d, std.weldSection.b1, std.weldSection.b2], [t.W, t.WT, t.H], `${cls} ${nps}: its dimensions`);
    assert.ok(!std.notes.some((n) => /older table/u.test(n)), `${cls} ${nps}: not called older`);
    // The lever arm is 200 mm for every size; five small CS shoes are lower, which makes it the safe side.
    assert.equal(std.fields.shoe.height, 200);
    assert.equal(std.notes.some((n) => n.includes(`height of ${t.L} mm; 200 mm is filled in`) && /on the safe side/u.test(n) && !/NOT/u.test(n)), t.L < 200, `${cls} ${nps}: the height note`);
  }
}
assert.deepEqual(tableSizes('weld', 'CS').filter((nps) => row('weld', 'CS', nps).L !== 200), [1.5, 2, 3, 4, 6]);
const olderNotes = { has: 0, hasNot: 0 };
for (const cls of tableClasses('localStress')) {
  for (const nps of tableSizes('localStress', cls)) {
    const notes = standardShoe({ table: 'localStress', cls, nps, pad: true, pressure: 10, tempC: 200 }).notes.filter((n) => /older table/u.test(n));
    assert.equal(notes.length, 1, `${cls} ${nps}: said once`);
    const standardHasIt = ['CS', 'SS'].includes(cls) && nps >= 1.5;
    assert.match(notes[0], standardHasIt ? /The standard for NPS .* is in the Weld table.*it differs/u : /the standard, the Weld table.*has no NPS/u, `${cls} ${nps}`);
    olderNotes[standardHasIt ? 'has' : 'hasNot'] += 1;
  }
}
assert.ok(olderNotes.has === 52 && olderNotes.hasNot > 50, JSON.stringify(olderNotes));
assert.equal(olderTableNote('weld', 'CS', 10), null);

// 7. The stainless choice (D3).
assert.equal(DEFAULT_STAINLESS, '316L');
assert.deepEqual(Object.keys(STAINLESS).sort(), ['316', '316L'], 'the workbook\'s mixture is not offered');
const PIPE = 'A312 TP316/316L'; const PLATE = 'A240 TP316/316L';
// By hand from TP316L's row (p. 195, line 11) and 316L plate's (p. 203, line 153), the same up to 900 °F.
const L = (T) => ({ '-20': 16.7, 20: 16.7, 200: 15.7 + 0.08 * (16.7 - 15.7), 300: 14.8 + 0.72 * (14 - 14.8), 400: 13.2 + 0.04 * (12.9 - 13.2), 450: 12.9 + 0.84 * (12.7 - 12.9) }[T] * KSI_TO_MPA);
for (const T of [-20, 20, 200, 300, 400, 450]) {
  for (const g of [PIPE, PLATE]) assert.ok(rel(allowableAt(g, T).MPa, L(T)), `316L at ${T} °C`);
  assert.equal(hotAllowable('SS', T).MPa, allowableAt(PIPE, T).MPa, `Sh, 316L at ${T} °C`);
  assert.ok(L(T) < allowableAt(PIPE, T, '316').MPa / 1.15, `316L is below 316 at ${T} °C`);
}
// The workbook's two SS values are 316L's own at 200 and 400 °C, to its rounding: two sources, one number (D3).
own.temperaturesC.forEach((T, i) => assert.ok(near(L(T), own.MPa.SS[i], 0.02), `the workbook's SS at ${T} °C is 316L's row`));
const [cold, at300] = [allowableAt(PIPE, 20).MPa, allowableAt(PIPE, 300).MPa];
assert.equal(coldAllowable(PIPE).MPa, cold, 'Sc of 316L');
assert.ok(rel(coldAllowable(PIPE, '316').MPa, 20 * KSI_TO_MPA), 'Sc of 316');
for (const T of [483, 800]) for (const s of ['316L', '316']) assert.match(hotAllowable('SS', T, s).problem, /^Type Sh: .*up to 482 °C/u, `${s} at ${T} °C: type it`);
for (const T of [-40, NaN]) for (const s of ['316L', '316']) assert.equal(allowableAt(PIPE, T, s).ok, false, `${s} at ${T}`);
for (const table of ['weld', 'localStress']) {
  for (const cls of tableClasses(table)) {
    for (const nps of tableSizes(table, cls)) {
      const of = (stainless) => standardShoe({ table, cls, nps, pad: true, pressure: 10, tempC: 300, ...(stainless ? { stainless } : {}) });
      const [d, l, s] = [of(), of('316L'), of('316')];
      assert.deepEqual(d, l, '316L unless chosen');
      const stainlessNotes = (x) => x.notes.filter((n) => /^Stainless: /u.test(n)).length;
      if (cls === 'SS') {
        assert.deepEqual([d.fields.materials.Sc, d.fields.materials.Sh, d.choice.stainless], [cold, at300, '316L'], `${table} SS ${nps}`);
        assert.deepEqual([s.fields.materials.Sc, s.fields.materials.Sh, s.choice.stainless], [coldAllowable(PIPE, '316').MPa, allowableAt(PIPE, 300, '316').MPa, '316'], `${table} SS ${nps}, 316`);
        if (d.support.grade === PLATE) assert.deepEqual([d.fields.materials.shoeS, s.fields.materials.shoeS], [at300, allowableAt(PLATE, 300, '316').MPa], `${table} SS ${nps}: the plate too`);
        assert.deepEqual([stainlessNotes(d), stainlessNotes(s)], [1, 1], 'said once');
      } else {
        assert.equal(d.support.grade === PLATE, false);
        assert.deepEqual({ ...s, choice: 0 }, { ...d, choice: 0 }, `${table} ${cls} ${nps}: no change`);
        assert.deepEqual([stainlessNotes(d), d.choice.stainless], [0, '']);
      }
    }
  }
}
assert.equal(standardShoe({ cls: 'SS', nps: 1.5, pad: true, pressure: 1, tempC: 100 }).support.grade, PLATE, 'the small SS shoe is of the plate');
assert.match(standardShoe({ cls: 'SS', nps: 10, pad: true, pressure: 1, tempC: 100, stainless: '304' }).problems[0], /316L or 316|316 or 316L/u);

// 8. The plate of an SS shoe (D7).
assert.equal(DEFAULT_PLATE, 'STAINLESS');
assert.deepEqual(Object.keys(SHOE_PLATES), ['STAINLESS', 'CARBON']);
for (const table of ['weld', 'localStress']) {
  for (const cls of tableClasses(table)) {
    for (const nps of tableSizes(table, cls)) {
      for (const tempC of [100, 300, 400, 450]) {
        const at = { table, cls, nps, pad: true, pressure: 10, tempC };
        const [d, s, c] = [standardShoe(at), standardShoe({ ...at, plate: 'STAINLESS' }), standardShoe({ ...at, plate: 'CARBON' })];
        const where = `${table} ${cls} ${nps} at ${tempC} °C`;
        assert.deepEqual(d, s, `${where}: stainless unless chosen`);
        const said = (x) => x.notes.filter((n) => /^Shoe plate: /u.test(n)).length;
        if (cls === 'SS') {
          assert.equal(d.support.grade, PLATE, where);
          const want = allowableAt(PLATE, tempC);
          assert.equal(d.fields.materials.shoeS, want.ok ? want.MPa : '', `${where}: the plate's allowable, by the stainless choice`);
          const rule = nps <= 1.5 ? PLATE : tempC >= 450 ? 'A387 Gr.11 Cl.1' : 'A283 Gr.C';
          assert.equal(c.support.grade, rule, `${where}: the workbook's weld rule`);
          assert.deepEqual([said(d), said(c), d.choice.plate, c.choice.plate], [0, rule === PLATE ? 0 : 1, 'STAINLESS', 'CARBON'], `${where}: said`);
          assert.deepEqual({ ...c.fields, materials: 0 }, { ...d.fields, materials: 0 }, `${where}: the plate changes only its allowable`);
        } else {
          assert.deepEqual(c, d, `${where}: no change`);
          assert.deepEqual([said(d), d.choice.plate], [0, '']);
        }
      }
    }
  }
}
assert.ok(allowableAt('A283 Gr.C', 300).MPa > allowableAt(PLATE, 300).MPa, 'carbon steel is the higher one at 300 °C, so stainless is the safe default');
assert.match(standardShoe({ cls: 'SS', nps: 10, pad: true, pressure: 1, tempC: 100, plate: 'x' }).problems[0], /shoe plate/u);

console.log(`PASS shoe-db: tables whole; ${ods} ODs equal the published ones; pad widths, the workbook's own hot allowables (CS, SDSS, DSS; SS is 316L's and CRA alloy 825's, D3) and every lookup rule as computed by hand; the weld table is the standard and the other says it is older (D2); stainless is 316L or 316 throughout, 316L by default and never above its value on file (D3); an SS shoe's plate is stainless unless carbon steel is chosen (D7)`);
