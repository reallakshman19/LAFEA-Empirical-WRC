/**
 * Empirical tabs 2 to 7, less to type (docs/TABS-2-TO-7-REVIEW.md, section 2): what fills or follows by itself, and where it must not.
 *
 *  F1. a new pipe size keeps the schedule by its name, STD before a number where the two part, and says when Sch 40 is another wall.
 *  F2. the starting example's schedule is nobody's choice: a new size asks for it. A typed wall is cleared too.
 *  F3. the branch takes the run's material while the two are alike, and keeps its own once it differs.
 *  F4. the skirt's inside radius, head wall and attachment depth follow their walls until typed over.
 *  F5. a carbon or low-alloy steel fills table CS-2 with its yield condition in words; no other material fills a table; a
 *      table or a B of the user's own stays; the tab opens without a required input.
 *  F6. a weld leg alone asks for no limit; a leg and one limit ask for the other two.
 *  F7. every standard shoe names its size in the form's lists, changes no value it was filled with, and reads as no override.
 *  F8. a saved case opens as it was saved: nothing follows or fills on opening.
 */
import assert from 'node:assert/strict';
import { barePipeFieldStates, normalizeBarePipeCase, withBarePipeInput } from '../src/app/barepipe/barepipe-case.js';
import { normalizeBranchCase, runBranchCase, withBranchInput } from '../src/app/branch/branch-case.js';
import { extPressureFieldStates, normalizeExtPressureCase, runExtPressureCase, withExtPressureInput } from '../src/app/extpressure/extpressure-case.js';
import { runUg28Case } from '../src/app/extpressure/ug28-case.js';
import { normalizeShoeCase, runShoeCase } from '../src/app/shoe/shoe-case.js';
import { shoeFieldStates, withShoeInput } from '../src/app/shoe/shoe-inputs.js';
import { SHOE_TABLES, STAINLESS, standardShoe, tableClasses, tableSizes } from '../src/app/shoe/shoe-lookup.js';
import { applyStandardShoe } from '../src/app/shoe/shoe-standard.js';
import { feMissingInputs, normalizeSkirtCase, skirtFieldStates, withSkirtInput } from '../src/app/skirt/skirt-case.js';
import { activeTrunnionFields, normalizeTrunnionCase, runTrunnionCase, withTrunnionInput } from '../src/app/trunnion/trunnion-case.js';
import { DEFAULT_CASE } from '../src/app/wrc/wrc-calc.js';
import { withWrcInput } from '../src/app/wrc/wrc-inputs.js';
import { allowableStress, npsOfNumber, scheduleInSize } from '../src/data/engineering-db.js';
import { FIELD_STATES, missingInputs } from '../src/app/ui-kit/fields.js';

const ok = (name) => console.log(`  ok   ${name}`);
const steps = (withInput, c, list) => list.reduce((now, [path, value]) => withInput(now, path, value), c);

{
  const b = (mm) => `B36.10M:${mm}`;
  assert.equal(scheduleInSize(b(9.53), '16', '12'), b(9.53), 'F1 Sch 30 / STD: STD stays STD');
  assert.equal(scheduleInSize(b(7.11), '6', '12'), b(9.53), 'F1 Sch 40 / STD: STD in NPS 12, not Sch 40');
  assert.equal(scheduleInSize(b(10.31), '12', '6'), b(7.11), 'F1 Sch 40'); assert.equal(scheduleInSize(b(3.4), '6', '4'), b(3.05), 'F1 Sch 10');
  assert.equal(scheduleInSize('B36.19M:4.19', '10', '12'), 'B36.19M:4.57', 'F1 its own standard');
  for (const [id, from, to] of [[b(2.11), '6', '4'], [b(38.89), '24', '6'], [b(9.99), '6', '4'], ['', '6', '4'], [undefined, '6', '4'], [b(7.11), '6', '']]) assert.equal(scheduleInSize(id, from, to), '', `F1 none: ${id} ${from} ${to}`);
  const bare = steps(withBarePipeInput, normalizeBarePipeCase({}), [['pipe.nps', '16'], ['pipe.schedule', b(9.53)], ['pipe.nps', '12']]).pipe;
  assert.deepEqual([bare.schedule, bare.wall, bare.outsideRadius], [b(9.53), 9.53, 161.9], 'F1 the review\'s case 4A to 4B');
  const note = (nps, id) => barePipeFieldStates({ ...normalizeBarePipeCase({}), pipe: { ...normalizeBarePipeCase({}).pipe, nps, schedule: id } })['pipe.schedule'].text;
  assert.match(note('12', b(9.53)), /Sch 40 is another wall, 10\.31 mm/u); assert.match(note('12', b(12.7)), /Sch 80 is another wall, 17\.48 mm/u);
  assert.equal(note('6', b(7.11)), 'Fills the nominal wall.', 'F1 no note where they are one wall'); assert.equal(note('12', b(10.31)), 'Fills the nominal wall.');
  const kept = (withInput, c, key) => { const p = steps(withInput, c, [[`${key}.nps`, '16'], [`${key}.schedule`, b(9.53)], [`${key}.nps`, '12']]); return p[key].schedule; };
  for (const [name, withInput, c, key] of [['branch', withBranchInput, normalizeBranchCase({}), 'run'], ['trunnion', withTrunnionInput, normalizeTrunnionCase({}), 'pipe'], ['external pressure', withExtPressureInput, normalizeExtPressureCase({}), 'pipe'], ['shoe', withShoeInput, normalizeShoeCase({}), 'chosen']]) assert.equal(kept(withInput, c, key), b(9.53), `F1 ${name}`);
  const tab1 = steps(withWrcInput, DEFAULT_CASE, [['shellNps', '16'], ['shellSchedule', b(9.53)], ['shellNps', '12']]); assert.deepEqual([tab1.shellSchedule, tab1.shellThickness], ['', ''], 'F1 the WRC 537 tab still asks');
  ok('F1 a new size keeps the schedule by its name');
}

{
  for (const [name, withInput, c, key] of [['bare pipe', withBarePipeInput, normalizeBarePipeCase({}), 'pipe'], ['branch', withBranchInput, normalizeBranchCase({}), 'run'], ['branch pipe', withBranchInput, normalizeBranchCase({}), 'branch'], ['external pressure', withExtPressureInput, normalizeExtPressureCase({}), 'pipe']]) {
    const next = withInput(c, `${key}.nps`, '10')[key];
    assert.deepEqual([next.schedule, next.wall], ['', ''], `F2 ${name}: the example's schedule is asked for again`);
  }
  const typed = steps(withTrunnionInput, normalizeTrunnionCase({}), [['pipe.nps', '10'], ['pipe.schedule', 'B36.10M:9.27'], ['pipe.wall', 9], ['pipe.nps', '12']]).pipe;
  assert.deepEqual([typed.schedule, typed.wall], ['', ''], 'F2 a typed wall belongs to the old size');
  ok('F2 the example\'s schedule and a typed wall are not carried');
}

{
  const alike = steps(withBranchInput, normalizeBranchCase({}), [['design.temperature', 150], ['run.grade', 'A106 Gr.B']]);
  for (const k of ['grade', 'seam', 'S', 'E', 'W', 'Y']) assert.equal(alike.branch[k], alike.run[k], `F3 ${k}`);
  assert.equal(alike.branch.S, 137.88);
  const seam = steps(withBranchInput, alike, [['run.grade', 'A312 TP316L'], ['run.seam', 'EFW-DOUBLE']]);
  assert.deepEqual([seam.branch.grade, seam.branch.seam, seam.branch.E], ['A312 TP316L', 'EFW-DOUBLE', 0.85], 'F3 how it is made');
  const own = steps(withBranchInput, alike, [['branch.grade', 'A312 TP304'], ['run.grade', 'A333 Gr.6']]);
  assert.deepEqual([own.run.grade, own.branch.grade], ['A333 Gr.6', 'A312 TP304'], 'F3 its own stays');
  const typedS = steps(withBranchInput, normalizeBranchCase({}), [['branch.S', 100], ['run.grade', 'A106 Gr.B']]);
  assert.deepEqual([typedS.branch.grade, typedS.branch.S], ['', 100], 'F3 an allowable of its own stays');
  assert.equal(withBranchInput(alike, 'branch.grade', 'A333 Gr.6').run.grade, 'A106 Gr.B', 'F3 one way only');
  ok('F3 the branch follows the run\'s material while they are alike');
}

{
  const review = steps(withSkirtInput, normalizeSkirtCase({}), [['vessel.insideRadius', 1200], ['vessel.shellWall', 20], ['skirt.wall', 12]]);
  assert.deepEqual(review.vessel, { insideRadius: 1200, shellWall: 20, headWall: 20, skirtInsideRadius: 1220, junctionDepth: 12 }, 'F4 the review\'s case');
  assert.equal(skirtFieldStates(review)['vessel.headWall'].text, 'Source: Follows the shell wall');
  const typed = steps(withSkirtInput, normalizeSkirtCase({}), [['vessel.shellWall', ''], ['vessel.shellWall', 2], ['vessel.shellWall', 20.5]]).vessel;
  assert.deepEqual([typed.headWall, typed.skirtInsideRadius], [20.5, 1020.5], 'F4 digit by digit, through a blank');
  assert.deepEqual(feMissingInputs(withSkirtInput(review, 'vessel.shellWall', '')), ['Shell wall'], 'F4 only the wall is asked for');
  const own = steps(withSkirtInput, review, [['vessel.headWall', 16], ['vessel.skirtInsideRadius', 1210], ['vessel.junctionDepth', 15], ['vessel.shellWall', 25], ['skirt.wall', 14], ['vessel.insideRadius', 1190]]).vessel;
  assert.deepEqual([own.headWall, own.skirtInsideRadius, own.junctionDepth], [16, 1210, 15], 'F4 typed ones stay');
  assert.equal(skirtFieldStates(withSkirtInput(review, 'vessel.headWall', 16))['vessel.headWall'].text, 'Source: Typed');
  ok('F4 three skirt sizes follow their walls until typed over');
}

{
  const open = normalizeExtPressureCase({});
  assert.deepEqual(runExtPressureCase(open).missing, [], 'F5 nothing is required on opening'); assert.equal(runUg28Case(open).shell.needsB, true, 'F5 and UG-28 still says that it needs B');
  const pick = (c, m) => withExtPressureInput(c, 'material.composition', m);
  for (const m of ['Carbon steel, C ≤ 0.30%', 'Carbon steel, C > 0.30%', '1Cr–1/2Mo', '1 1/4Cr–1/2Mo–Si']) assert.equal(pick(open, m).ug28.chart, 'CS-2', `F5 ${m}`);
  for (const m of ['18Cr–8Ni', '16Cr–12Ni–2Mo', '22Cr–5Ni–3Mo–N', 'N06625', 'Titanium Grade 2']) assert.equal(pick(open, m).ug28.chart, 'typed', `F5 no table for ${m}`);
  const carbon = pick(open, 'Carbon steel, C ≤ 0.30%');
  assert.match(extPressureFieldStates(carbon)['ug28.chart'].text, /yield of 207 MPa \(30 ksi\) or more.*Table CS-2/u, 'F5 the condition is in words');
  assert.ok(runUg28Case(carbon).shell.Pa > 0);
  assert.equal(pick(carbon, '18Cr–8Ni').ug28.chart, 'typed', 'F5 the old material\'s table goes with it'); assert.deepEqual(runExtPressureCase(pick(carbon, '18Cr–8Ni')).missing, ['Pipe: factor B, typed']);
  assert.equal(pick(withExtPressureInput(open, 'ug28.chart', 'HA-5'), 'Carbon steel, C ≤ 0.30%').ug28.chart, 'HA-5', 'F5 a table chosen stays');
  assert.equal(pick(withExtPressureInput(open, 'ug28.B', 40), 'Carbon steel, C ≤ 0.30%').ug28.chart, 'typed', 'F5 a typed B stays');
  assert.equal(withExtPressureInput(withExtPressureInput(carbon, 'ug28.chart', 'typed'), 'ug28.temperature', 100).ug28.chart, 'typed', 'F5 B typed in, chosen against the filling, stays');
  ok('F5 CS-2 is filled for carbon and low-alloy steel only, with its yield condition');
}

{
  const required = (weld) => { const c = normalizeTrunnionCase({ weld }); return missingInputs(activeTrunnionFields(c).weld, c); };
  assert.deepEqual(required({ leg: 7 }), [], 'F6 the leg alone'); assert.deepEqual(required({ leg: 7, normal: 40 }), ['Weld shear stress limit', 'Weld combined stress limit']); assert.deepEqual(required({ normal: 40 }), []);
  const run = runTrunnionCase({ weld: { leg: 7 } }); const none = runTrunnionCase({});
  assert.equal(run.status, 'CALCULATED'); assert.deepEqual(run.weld, { asked: false, legOnly: true }); assert.deepEqual(run.kellogg, none.kellogg, 'F6 Kellogg is the same');
  assert.deepEqual(runTrunnionCase({ weld: { leg: 7, shear: 30 } }).weld.missing, ['Weld normal stress limit', 'Weld combined stress limit']);
  assert.equal(runTrunnionCase({ weld: { leg: 7, normal: 40, shear: 30, equivalent: 45 } }).weld.ok, true);
  ok('F6 a weld leg alone asks for no limit');
}

{
  let n = 0;
  for (const table of Object.keys(SHOE_TABLES)) for (const cls of tableClasses(table)) for (const nps of tableSizes(table, cls)) for (const stainless of Object.keys(STAINLESS)) {
    const std = standardShoe({ table, cls, nps, pad: true, pressure: 10, tempC: 120, stainless }); if (!std.fields) continue;
    const c = applyStandardShoe(normalizeShoeCase({}), std); const name = `F7 ${table} ${cls} ${nps} ${stainless}`;
    assert.equal(c.chosen.nps, npsOfNumber(Number(nps)), name); assert.deepEqual(c.pipe, normalizeShoeCase({ pipe: std.fields.pipe }).pipe, `${name}: the pipe`); assert.deepEqual(c.materials, normalizeShoeCase({ materials: std.fields.materials }).materials, `${name}: the allowables`);
    assert.deepEqual(Object.entries(shoeFieldStates(c)).filter(([, s]) => s.state === FIELD_STATES.OVERRIDE), [], `${name}: no override`); n += 1;
    for (const [grade, S] of [[c.chosen.grade, c.materials.Sh], [c.chosen.shoeGrade, c.materials.shoeS]]) if (grade) assert.ok(Math.abs(allowableStress(grade, 120).value - S) < 0.006, `${name}: ${grade} gives the allowable that was filled`);
  }
  assert.ok(n > 300);
  const s = applyStandardShoe(normalizeShoeCase({}), standardShoe({ table: 'weld', cls: 'CS', nps: 12, pad: true, pressure: 20, tempC: 120 }));
  assert.deepEqual(s.chosen, { nps: '12', schedule: 'B36.10M:9.53', grade: 'A106 Gr.B', tempC: 120, shoeGrade: 'A283 Gr.C' }); assert.equal(s.pipe.outsideDiameter, 323.85, 'F7 the shoe tables\' diameter stays');
  assert.equal(shoeFieldStates(withShoeInput(s, 'pipe.wall', 8))['pipe.wall'].state, FIELD_STATES.OVERRIDE, 'F7 an edit is an override');
  const hot = withShoeInput(s, 'chosen.tempC', 300).materials;
  assert.deepEqual([hot.Sh, hot.shoeS], [125.54, 98.95], 'F7 a new temperature gives new allowables, not the old ones');
  assert.equal(withShoeInput(withShoeInput(s, 'materials.Sh', 100), 'chosen.tempC', 300).materials.Sh, 100, 'F7 a typed one stays');
  const cooler = applyStandardShoe(normalizeShoeCase({}), standardShoe({ table: 'weld', cls: 'CS', nps: 12, pad: true, pressure: 20, tempC: 300, shoeTempC: 100 }));
  assert.equal(cooler.chosen.shoeGrade, '', 'F7 a shoe at its own temperature has no choice that says it');
  ok(`F7 ${n} standard shoes name themselves in the lists and keep every value`);
}

{
  // Saved with sizes that agree with nothing, a leg without limits, and a material without a table: opened as saved.
  const same = (normalize, raw) => { const c = normalize(raw); assert.deepEqual(normalize(JSON.parse(JSON.stringify(c))), c); return c; };
  const skirt = same(normalizeSkirtCase, { vessel: { insideRadius: 1200, shellWall: 20, headWall: 18, skirtInsideRadius: 1018, junctionDepth: 18 }, skirt: { wall: 12 } });
  assert.deepEqual(skirt.vessel, { insideRadius: 1200, shellWall: 20, headWall: 18, skirtInsideRadius: 1018, junctionDepth: 18 }, 'F8 skirt');
  const ext = same(normalizeExtPressureCase, { material: { composition: 'Carbon steel, C ≤ 0.30%' }, ug28: { chart: 'typed', B: '' } }); assert.equal(ext.ug28.chart, 'typed', 'F8 external pressure');
  const branch = same(normalizeBranchCase, { run: { grade: 'A106 Gr.B', S: 137.88 }, branch: { grade: '', S: 110 } }); assert.deepEqual([branch.branch.grade, branch.branch.S], ['', 110], 'F8 branch'); assert.equal(runBranchCase(branch).status, 'CALCULATED');
  const shoe = same(normalizeShoeCase, { pipe: { outsideDiameter: 323.85, wall: 9.53 } }); assert.equal(shoe.chosen.nps, '', 'F8 shoe'); assert.equal(runShoeCase(shoe).ok, true);
  ok('F8 a saved case opens as it was saved');
}
console.log('wrc-fewer-clicks: 8 checks passed');
