/**
 * The engineering database (src/data, docs/ENGINEERING-DATABASE.md) and the pipe chosen from it. Criteria:
 *  D1. the pipe tables are the imported ones, unchanged (pinned), with their standard, edition, file and commit;
 *  D2. each size: one diameter, walls rising and thinner than the radius, no wall or schedule name twice;
 *  D3. they agree with two other sets: 40S/80S equal Sch 40/80 up to NPS 10/8 across the two standards, and the shoe
 *      workbook's own pipe walls (one known difference, reported to the owner);
 *  D4. a lookup gives the tables' value with its source; anything not in a table is refused, never the nearest;
 *  D5. S is ASME B31.3-2022 Table A-1's, pinned, each with its page and line; at the columns both have it equals the
 *      workbook's 2014 values but for the 22 the standard changed, named here; linear between columns, equal to the shoe
 *      lookup, never rising with temperature, and refused past the row's ends and at a blank temperature;
 *  D6. a choice fills its values, a new size clears the old wall, an override survives a new temperature, and what the
 *      database cannot give is left blank (INPUT_REQUIRED), never the old value;
 *  D7. the branch tab: a choice changes only its own pipe, a case saved before the database keeps its numbers;
 *  D8. the trunnion tab: the pipe's and the trunnion's own sizes, one material for both, the pad's mill tolerance on the
 *      page, a blank dimension never taken as 0 by the FE, a case saved before the database keeps its results;
 *  D9. the bare pipe tab: the radius is half the diameter for every size, the workbook's bearing width is never called a
 *      database value and is asked for where its table has no row, a case saved with a size in inches keeps its results;
 *  D11. the shoe tab: the size, schedule, materials and temperature fill the diameter, wall, Sc, Sh and the shoe's
 *      allowable; what the tables cannot give is asked for; a filled standard shoe keeps its own sources;
 *  D12. the WRC 537 tab: a size, schedule, material and temperature fill the shell's and the attachment's values, in
 *      either unit system; every required blank is refused by name, a load included; a case saved before keeps its results;
 *  D10. the external pressure tab: the size and schedule fill the pipe, UG-28 asks only for what its material table and
 *      head need, no blank is taken as 0 by the theory, the FE's input or a code check, and the record names each source.
 *  D13. E, expansion and Poisson's ratio: ASME II-D 2023 (metric), pinned, each with its page; linear inside a table,
 *      refused outside it or where the page has no row; the mean between two temperatures splits and adds up;
 *  D14. a material fills the external pressure tab's E and ν and the skirt's two α, E and ν; a new temperature fills them
 *      again but keeps an override; both starting cases and a case saved with one α keep their results;
 *  D15. a material fills the LAFEA plate's E and ν the same way, in SI and US units; the model solves with that E; the
 *      Kt example and a plate saved before the dropdown build the same model; the report says where E and ν came from.
 *  D16. E, W and Y (B31.3-2022), and the branch tab, which asks how the pipe is made;
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { PIPE_DIMENSIONS } from '../src/data/pipe-dimensions.js';
import { ALLOWABLE_ROWS } from '../src/data/allowable-stress.js';
import { allowableStress, materialOptions, pipeGradeOptions, pipeOutsideDiameter, pipeSizeOptions, npsNumber, npsOfNumber, pipeWall, pipeWallOptions } from '../src/data/engineering-db.js';
import { afterPipeChoice } from '../src/data/pipe-choice.js';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, runShoeCase } from '../src/app/shoe/shoe-case.js';
import { SHOE_DB } from '../src/app/shoe/shoe-db.js';
import { shoeFieldStates, withShoeInput } from '../src/app/shoe/shoe-inputs.js';
import { STANDARD_TABLE, standardShoe } from '../src/app/shoe/shoe-lookup.js';
import { buildShoeRecordHtml } from '../src/app/shoe/shoe-record.js';
import { caseForSize } from '../src/app/shoe/shoe-sizes.js';
import { applyStandardShoe } from '../src/app/shoe/shoe-standard.js';
import { allowableAt } from '../src/app/shoe/shoe-lookup.js';
import { citation } from '../src/app/ui-kit/fields.js';
import { EXPANSION_ROWS, MATERIALS, MODULUS_ROWS } from '../src/data/physical-properties.js';
import { elasticModulus, meanExpansion, physicalMaterialOptions, poissonsRatio } from '../src/data/material-choice.js';
import { DEFAULT_SKIRT_CASE, feSkirtInput, growthWithOwnAlpha, normalizeSkirtCase, runSkirtCase, skirtFieldStates, withSkirtInput } from '../src/app/skirt/skirt-case.js';
import { buildSkirtRecordHtml } from '../src/app/skirt/skirt-record.js';
import { QUALITY_ROWS, Y_COLUMNS, Y_ROWS, coefficientY, qualityFactor, seamOptions, weldFactor } from '../src/data/pressure-factors.js';
import { DEFAULT_BRANCH_CASE, branchFieldStates, branchScheduleOptions, normalizeBranchCase, runBranchCase, withBranchInput } from '../src/app/branch/branch-case.js';
import { buildBranchRecordHtml } from '../src/app/branch/branch-record.js';
import { DEFAULT_TRUNNION_CASE, normalizeTrunnionCase, runTrunnionCase, trunnionFieldStates, withTrunnionInput } from '../src/app/trunnion/trunnion-case.js';
import { feCompareProblems } from '../src/app/trunnion/trunnion-compare.js';
import { barePipeFieldStates, feProblems, normalizeBarePipeCase, runBarePipeCase, withBarePipeInput } from '../src/app/barepipe/barepipe-case.js';
import { BARE_PIPE_TABLE } from '../src/app/barepipe/barepipe-hand.js';
import { buildBarePipeRecordHtml } from '../src/app/barepipe/barepipe-record.js';
import { PLATE_DEFAULTS, buildPlateModel, normalizePlateInput, validatePlateInput } from '../src/app/lafea/lafea-plate.js';
import { PLATE_EXAMPLE_MATERIAL, plateMaterialStates, withPlateMaterial } from '../src/app/lafea/plate-material.js';
import { cleanPlate, samePlate } from '../src/app/project/project-file.js';
import { buildProjectReportHtml } from '../src/app/project/project-report.js';
import { EXT_PRESSURE_FIELDS } from '../src/app/extpressure/extpressure-fields.js';
import { DEFAULT_EXT_PRESSURE_CASE, extPressureFieldStates, normalizeExtPressureCase, runExtPressureCase, withExtPressureInput } from '../src/app/extpressure/extpressure-case.js';
import { WRC_FIELDS, loadsState, missingWrcInputs, wrcFieldStates, withWrcInput } from '../src/app/wrc/wrc-inputs.js';
import { DEFAULT_CASE, EXAMPLE_CASES } from '../src/app/wrc/wrc-calc.js';
import { EXAMPLE_VESSELS, caseFor, checkVessel, normalizeCase, normalizeVessel, vesselFile, vesselFromCase, vesselFromFile } from '../src/app/wrc/vessel-model.js';
import { convertCaseUnits, fromDisplay, toDisplay, UNIT_SYSTEMS } from '../src/app/wrc/wrc-units.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { runUg28Case } from '../src/app/extpressure/ug28-case.js';
import { runStayedPlate } from '../src/app/extpressure/stayed-plate-case.js';
import { runConeJunction } from '../src/app/extpressure/cone-junction-case.js';
import { buildExtPressureRecordHtml } from '../src/app/extpressure/extpressure-record.js';
import { buildTrunnionRecordHtml } from '../src/app/trunnion/trunnion-record.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const m10 = PIPE_DIMENSIONS['B36.10M'];
const m19 = PIPE_DIMENSIONS['B36.19M'];
const wallOf = (t, nps, name) => t.sizes.find((s) => s[0] === nps)?.[3].find(([n]) => n.split('/').includes(name))?.[1];

{
  const pin = crypto.createHash('sha256').update(JSON.stringify([m10.sizes, m19.sizes])).digest('hex');
  assert.equal(pin, 'dbc743043c8aaebafaff86316b9653583ef38ec2b6eeaca22f905d1e6f7de1d7', 'the tables changed: import them again and state why');
  assert.deepEqual([m10, m19].map((t) => [t.sizes.length, t.sizes.reduce((n, s) => n + s[3].length, 0)]), [[44, 766], [25, 93]]);
  for (const t of [m10, m19]) {
    assert.match(t.standard, /^ASME B36\.1[09]M$/u);
    assert.equal(t.edition, '2004');
    assert.match(t.from.commit, /^[0-9a-f]{40}$/u);
    assert.match(t.from.sha256, /^[0-9a-f]{64}$/u);
  }
  ok('D1. the pipe tables are the imported ones, with their source');
}

for (const t of [m10, m19]) {
  t.sizes.forEach(([nps, dn, od, walls], i) => {
    const at = `${t.standard} NPS ${nps}`;
    assert.ok(i === 0 || (od > t.sizes[i - 1][2] && dn > t.sizes[i - 1][1]), `${at}: sizes rise`);
    walls.forEach(([, w], j) => assert.ok(w > 0 && w < od / 2 && (j === 0 || w > walls[j - 1][1]), `${at}: wall ${w}`));
    const names = walls.flatMap(([n]) => n.split('/')).filter(Boolean);
    assert.equal(new Set(names).size, names.length, `${at}: a schedule twice`);
  });
}
ok('D2. one diameter a size, walls rising, no schedule twice');

{
  for (const [nps] of m19.sizes) {
    const n = nps.split(' ').reduce((sum, x) => sum + (x.includes('/') ? x.split('/')[0] / x.split('/')[1] : Number(x)), 0);
    if (n <= 10) assert.equal(wallOf(m19, nps, '40S'), wallOf(m10, nps, '40'), `40S NPS ${nps}`);
    if (n <= 8) assert.equal(wallOf(m19, nps, '80S'), wallOf(m10, nps, '80'), `80S NPS ${nps}`);
  }
  const name = (n) => ({ 0.5: '1/2', 0.75: '3/4', 1.5: '1 1/2' }[n] ?? String(n));
  const differ = [];
  let compared = 0;
  for (const [nps, cs, , csWall, , , ss, ssWall] of SHOE_DB.schedule.rows) {
    for (const [table, schedule, wall] of [[m10, cs, csWall], [m19, ss, ssWall]]) {
      const ours = wallOf(table, name(nps), String(schedule).toUpperCase());
      if (ours === undefined) continue;
      compared += 1;
      if (ours !== wall) differ.push(`NPS ${nps} ${schedule}: ${wall} against ${ours}`);
    }
  }
  assert.ok(compared >= 35, `${compared} walls compared`);
  assert.deepEqual(differ, []);
  ok(`D3. the two standards agree, and all ${compared} walls they share with the shoe tab's tables are equal`);
}

{
  assert.deepEqual(pipeOutsideDiameter('6'), { ok: true, value: 168.3, source: { standard: 'ASME B36.10M', edition: '2004', table: 'pipe dimension table', note: 'NPS 6' } });
  assert.deepEqual([pipeOutsideDiameter('10').value, pipeOutsideDiameter('10', 'B36.19M').value], [273, 273.1]);
  const w = pipeWall('6', 'B36.10M:7.11');
  assert.equal(w.value, 7.11);
  assert.equal(citation(w.source), 'ASME B36.10M, 2004, pipe dimension table (NPS 6, Sch 40 / STD)');
  assert.equal(citation(pipeWall('6', 'B36.19M:7.11').source), 'ASME B36.19M, 2004, pipe dimension table (NPS 6, Sch 40S)');
  for (const [nps, id] of [['6', 'B36.10M:7.1'], ['7', 'B36.10M:7.11'], ['30', 'B36.19M:9.53'], ['6', ''], ['6', undefined], ['', 'B36.10M:7.11'], ['6', 'X:7.11']]) assert.equal(pipeWall(nps, id).ok, false, `${nps} ${id}`);
  for (const nps of ['7', '', undefined, '6.0']) assert.equal(pipeOutsideDiameter(nps).ok, false, String(nps));
  assert.equal(pipeOutsideDiameter('36', 'B36.19M').ok, false, 'B36.19M stops at NPS 30');
  // Every option of every dropdown gives a value.
  let options = 0;
  for (const { value: nps } of pipeSizeOptions()) for (const { value } of pipeWallOptions(nps).flatMap((g) => g.options)) { options += 1; assert.ok(pipeWall(nps, value).ok); }
  assert.equal(options, 859);
  assert.deepEqual(pipeWallOptions(''), []);
  ok('D4. every option gives its value and source; anything else is refused, not the nearest');
}

{
  const pin = crypto.createHash('sha256').update(JSON.stringify(ALLOWABLE_ROWS)).digest('hex');
  assert.equal(pin, '5cc3a6f34477cc85817afa89006bbfdf2e2febac940bf72668870d6ef4e494d4', 'the Table A-1 rows changed');
  // The workbook copied the 2014 table by itself: at every column it did not interpolate, the two agree but for these.
  const changed = []; let same = 0;
  for (const [grade, { S, interpolated }] of Object.entries(SHOE_DB.allowables.grades)) {
    const now = ALLOWABLE_ROWS[grade];
    SHOE_DB.allowables.temperaturesF.forEach((T, i) => {
      const k = now.F.indexOf(T);
      if (S[i] === null || interpolated.includes(T) || now.S[k] === undefined) return;
      if (S[i] === now.S[k]) same += 1; else changed.push(`${grade} ${T}: ${S[i]} → ${now.S[k]}`);
    });
  }
  assert.equal(same, 117);
  assert.deepEqual(changed, [
    'A312 TP316/316L 850: 12.1 → 15.7', 'A312 TP316/316L 900: 12.4 → 15.6',
    'B861 Gr.2 150: 16 → 15.6', 'B861 Gr.2 250: 13.2 → 13.3', 'B861 Gr.2 350: 11.1 → 11.2',
    'A387 Gr.11 Cl.1 400: 19.7 → 19.6', 'A387 Gr.11 Cl.1 750: 17.3 → 17.2', 'A387 Gr.11 Cl.1 850: 16.3 → 16.4', 'A387 Gr.11 Cl.1 900: 15 → 13.7',
    'A516 Gr.60 750: 13.9 → 13', 'A516 Gr.60 800: 11.4 → 10.8',
    'A240 TP316/316L 850: 12.1 → 15.7', 'A240 TP316/316L 900: 12.4 → 15.6',
    ...[[100, 18.3, 16.8], [200, 18.3, 16.8], [300, 17.7, 16.3], [400, 17.1, 15.7], [500, 16.3, 15], [600, 15.3, 14.1], [650, 14.8, 13.6], [700, 14.3, 13.2], [750, 13, 12]].map(([T, a, b]) => `A283 Gr.C ${T}: ${a} → ${b}`),
  ]);
  const pipe = pipeGradeOptions().map((o) => o.value);
  assert.deepEqual(materialOptions().map((g) => [g.label, g.options.length]), [['Plate', 8], ['Pipe', 14]]);
  assert.ok(pipe.every((g) => !/^(A283|A516|A240|A387|B424)/u.test(g)), 'plate grades are not offered for pipe');
  assert.deepEqual(materialOptions().flatMap((g) => g.options).filter((o) => /certified/u.test(o.label)).map((o) => o.label), ['A240 316, or certified 316 and 316L', 'A312 TP316, or certified 316 and 316L']);
  for (const [grade, row] of Object.entries(ALLOWABLE_ROWS)) {
    assert.ok(row.S.every((v, i) => i === 0 || v <= row.S[i - 1]), `${grade}: S never rises with temperature`);
    const last = (row.F[row.S.length - 1] - 32) / 1.8;
    for (const T of [-28, 20, 37, 65, 93.3, 115, 204.4, 260, 300, last]) {
      const [a, b] = [allowableStress(grade, T), allowableAt(grade, T, '316')];
      assert.ok(a.ok && b.ok && Math.abs(a.value - b.MPa) <= 0.005 + 1e-9, `${grade} ${T}: every tab the same`);
      assert.ok(citation(a.source).startsWith(`ASME B31.3, 2022, Table A-1, p. ${row.page}, line ${row.line} (`), citation(a.source));
    }
    assert.match(allowableStress(grade, last + 1).problem, /^The database has S for /u, `${grade}: nothing past its last column`);
  }
  for (const [low, high] of [['A312 TP316L', 'A312 TP316/316L'], ['A240 316L', 'A240 TP316/316L'], ['A312 TP304L', 'A312 TP304'], ['A240 304L', 'A240 304']]) for (const T of [20, 200, 300, 400, 480]) assert.ok(allowableStress(low, T).value < allowableStress(high, T).value, `${low} ${T}`);
  // By hand: A106 Gr.B is 19 ksi at 500 °F and 17.9 at 600 °F, so 18.45 at 550 °F (287.78 °C), × 6.894757 = 127.21 MPa.
  const s = allowableStress('A106 Gr.B', (550 - 32) / 1.8);
  assert.equal(s.value, 127.21);
  assert.equal(citation(s.source), 'ASME B31.3, 2022, Table A-1, p. 175, line 31 (A106 Gr.B, 18.45 ksi, between 500 and 600 °F)');
  assert.equal(allowableStress('A106 Gr.B', 20).value, 137.9);
  for (const T of ['', ' ', null, undefined, NaN, 'x', -30, 483, 500]) assert.equal(allowableStress('A106 Gr.B', T).ok, false, String(T));
  for (const g of ['A283 Gr.X', '', null, undefined, 'toString']) assert.equal(allowableStress(g, 20).ok, false, String(g));
  ok('D5. S is ASME B31.3-2022 Table A-1\'s, the same on every tab, and is refused outside it');
}

{
  const none = { nps: '', schedule: '', grade: '', outsideDiameter: 200, wall: 9, S: 100 };
  const go = (pipe, key, value, tempC = 20) => afterPipeChoice(key, { pipe, tempC }, { pipe: { ...pipe, [key]: value }, tempC });
  const sized = go(none, 'nps', '10');
  assert.deepEqual([sized.outsideDiameter, sized.wall, sized.schedule, sized.S], [273, '', '', 100]);
  const s10 = go(sized, 'schedule', 'B36.19M:4.19');
  assert.deepEqual([s10.outsideDiameter, s10.wall], [273.1, 4.19], 'the schedule\'s own standard gives the diameter');
  assert.deepEqual(go({ ...s10, outsideDiameter: 270 }, 'schedule', 'B36.10M:9.27').outsideDiameter, 270, 'an overridden diameter stays');
  assert.deepEqual([go(s10, 'nps', '12').wall, go(s10, 'nps', '12').schedule], [4.57, 'B36.19M:4.57'], 'a new size keeps the schedule by its name, Sch 10S, with its own wall');
  assert.deepEqual([go({ ...s10, wall: 5 }, 'nps', '12').wall, go({ ...s10, wall: 5 }, 'nps', '12').schedule], ['', ''], 'a new size clears a wall that was typed');
  assert.deepEqual([go(s10, 'nps', '').outsideDiameter, go(s10, 'nps', '').wall], [273.1, 4.19], 'clearing the size keeps the numbers');
  const g = go(s10, 'grade', 'A106 Gr.B');
  assert.equal(g.S, 137.9);
  assert.equal(go(s10, 'grade', 'A106 Gr.B', '').S, '', 'no temperature, no S');
  const heat = (pipe, from, to) => afterPipeChoice('temperature', { pipe, tempC: from }, { pipe, tempC: to }).S;
  assert.equal(heat(g, 20, 371), allowableStress('A106 Gr.B', 371).value);
  assert.equal(heat(g, 20, 600), '', 'past the table, S is left blank');
  assert.equal(heat({ ...g, S: '' }, 600, 20), 137.9);
  assert.equal(heat({ ...g, S: 90 }, 20, 371), 90, 'an override stays');
  assert.equal(heat(none, 20, 371), 100, 'no grade, S is the user\'s');
  ok('D6. a choice fills its values; nothing old is kept where the database has no answer');
}

{
  const start = normalizeBranchCase();
  const c = withBranchInput(withBranchInput(start, 'run.nps', '8'), 'run.schedule', 'B36.10M:8.18');
  assert.deepEqual([c.run.outsideDiameter, c.run.wall], [219.1, 8.18]);
  assert.deepEqual(c.branch, start.branch);
  assert.deepEqual(start, normalizeBranchCase(), 'the case before is not changed');
  assert.equal(runBranchCase(withBranchInput(start, 'run.nps', '8')).status, 'INPUT_REQUIRED');
  assert.equal(branchFieldStates(withBranchInput(c, 'run.wall', 7))['run.wall'].state, 'override');
  const hot = withBranchInput(withBranchInput(withBranchInput(c, 'run.grade', 'A106 Gr.B'), 'branch.grade', 'A106 Gr.B'), 'design.temperature', 371);
  assert.ok(hot.run.S === hot.branch.S && hot.run.S === allowableStress('A106 Gr.B', 371).value);
  assert.ok(branchScheduleOptions(c)['run.schedule'].flatMap((g) => g.options).some((o) => o.value === 'B36.10M:8.18'));
  // Saved before the database (version 1): its numbers stay and are typed or the example's, never "override".
  const { nps, schedule, grade, ...oldRun } = { ...DEFAULT_BRANCH_CASE.run, wall: 6 };
  const old = normalizeBranchCase({ version: 1, design: { pressure: 1, angle: 90 }, run: oldRun });
  assert.deepEqual([old.run.nps, old.run.schedule, old.run.grade, old.run.wall, old.design.temperature], ['', '', '', 6, '']);
  assert.ok(nps && schedule && grade === '' && Object.values(branchFieldStates(old)).every((s) => s.state !== 'override'));
  const html = buildBranchRecordHtml(hot, { generatedAt: new Date(0) });
  for (const text of ['NPS 8 (DN 200)', 'Sch 40 / STD, 8.18 mm', 'ASME B36.10M, 2004, pipe dimension table (NPS 8, Sch 40 / STD)', 'ASME B31.3, 2022, Table A-1, p. 175, line 31 (A106 Gr.B']) assert.ok(html.includes(text), text);
  ok('D7. the branch tab fills from the database, keeps old cases, and its record names each source');
}
{
  const set = (c, ...pairs) => pairs.reduce((x, [path, value]) => withTrunnionInput(x, path, value), c);
  const start = normalizeTrunnionCase();
  const c = set(start, ['pipe.nps', '10'], ['pipe.schedule', 'B36.10M:15.09'], ['trunnion.nps', '6'], ['trunnion.schedule', 'B36.10M:7.11'], ['design.temperature', 200], ['pipe.grade', 'A106 Gr.B']);
  assert.deepEqual([c.pipe.outsideDiameter, c.pipe.wall, c.trunnion.outsideDiameter, c.trunnion.wall], [273, 15.09, 168.3, 7.11]);
  assert.equal(c.design.Sh, allowableStress('A106 Gr.B', 200).value);
  assert.ok(!('S' in c.pipe) && !('S' in c.trunnion) && !('grade' in c.trunnion), 'one allowable, in one place');
  assert.deepEqual([c.pipe.corrosionAllowance, c.loads, c.pad], [start.pipe.corrosionAllowance, start.loads, start.pad]);
  assert.deepEqual(['pipe.wall', 'trunnion.wall', 'design.Sh', 'pipe.grade', 'trunnion.arm', 'weld.shear'].map((p) => trunnionFieldStates(c)[p].state), ['database', 'database', 'database', 'choice', 'example', 'empty']);
  assert.equal(trunnionFieldStates(set(c, ['weld.leg', 6]))['weld.shear'].state, 'empty', 'a leg alone asks for no limit');
  assert.equal(trunnionFieldStates(set(c, ['weld.leg', 6], ['weld.normal', 40]))['weld.shear'].state, 'required', 'a leg and one limit ask for the others');
  assert.equal(runTrunnionCase(set(start, ['pad.millTolerance.value', ''])).status, 'INPUT_REQUIRED');
  assert.ok(runTrunnionCase(set(start, ['pad.millTolerance.value', 12.5])).kellogg.worst.ratio > runTrunnionCase(start).kellogg.worst.ratio);
  for (const path of ['pipe.corrosionAllowance', 'trunnion.wall', 'pad.thickness']) assert.match(feCompareProblems(set(start, [path, '']))[0] ?? '', /^Input required: /u, path);
  assert.deepEqual(feCompareProblems(start), []);
  const without = (o, ...names) => Object.fromEntries(Object.entries(o).filter(([k]) => !names.includes(k)));
  const old = { ...DEFAULT_TRUNNION_CASE, version: 1, pipe: without(DEFAULT_TRUNNION_CASE.pipe, 'nps', 'schedule', 'grade'), trunnion: without(DEFAULT_TRUNNION_CASE.trunnion, 'nps', 'schedule'), design: without(DEFAULT_TRUNNION_CASE.design, 'temperature') };
  assert.deepEqual(runTrunnionCase(old), runTrunnionCase(start));
  const html = buildTrunnionRecordHtml(c, { generatedAt: new Date(0) });
  for (const text of ['NPS 10 (DN 250)', 'Sch 40 / STD, 7.11 mm', 'ASME B36.10M, 2004, pipe dimension table (NPS 10, Sch 80)', 'ASME B31.3, 2022, Table A-1, p. 175, line 31 (A106 Gr.B']) assert.ok(html.includes(text), text);
  ok('D8. the trunnion tab fills both sizes and one allowable, and assumes nothing for a blank');
}
{
  const start = normalizeBarePipeCase();
  const set = (c, ...pairs) => pairs.reduce((x, [path, value]) => withBarePipeInput(x, path, value), c);
  assert.deepEqual([npsNumber('1 1/2'), npsNumber('3/4'), npsNumber('12'), npsNumber(''), npsOfNumber(1.5), npsOfNumber(7)], [1.5, 0.75, 12, null, '1 1/2', null]);
  for (const { value: nps } of pipeSizeOptions()) {
    const c = set(start, ['pipe.nps', nps]);
    assert.equal(c.pipe.outsideRadius * 2, pipeOutsideDiameter(nps).value, nps);
    assert.ok(String(c.pipe.outsideRadius).length <= 7, `${nps}: ${c.pipe.outsideRadius}`);
    const row = BARE_PIPE_TABLE.find((r) => r.nps === npsNumber(nps));
    assert.equal(c.bearing.width, row ? row.width : '', `${nps}: bearing width`);
    assert.equal(barePipeFieldStates(c)['bearing.width'].state, row ? 'example' : 'required');
    assert.equal(barePipeFieldStates(c)['pipe.wall'].state, 'required');
  }
  const c = set(start, ['pipe.nps', '10'], ['pipe.schedule', 'B36.19M:4.19'], ['design.temperature', 100], ['pipe.grade', 'A312 TP316/316L']);
  assert.deepEqual([c.pipe.outsideRadius, c.pipe.wall, c.design.Sh], [136.55, 4.19, allowableStress('A312 TP316/316L', 100).value]);
  assert.match(barePipeFieldStates(c)['pipe.outsideRadius'].text, /B36\.19M, 2004, pipe dimension table \(NPS 10, half the outside diameter\)$/u);
  assert.equal(barePipeFieldStates(set(c, ['pipe.outsideRadius', 130]))['pipe.outsideRadius'].state, 'override');
  for (const path of ['pipe.tolerance', 'pipe.corrosion', 'bearing.width']) assert.match(feProblems(set(start, [path, '']))[0] ?? '', /^Input required: /u, path);
  assert.deepEqual(feProblems(set(start, ['design.Sh', ''])), [], 'the FE does not use Sh');
  const old = { version: 1, pipe: { nps: 4, outsideRadius: 57.15, wall: 3.05, tolerance: 0, corrosion: 0 }, design: { Sh: 138 } };
  assert.equal(normalizeBarePipeCase(old).pipe.nps, '4');
  assert.deepEqual([runBarePipeCase(old).hand, runBarePipeCase(old).shell], [runBarePipeCase(start).hand, runBarePipeCase(start).shell]);
  const html = buildBarePipeRecordHtml(c, { generatedAt: new Date(0) });
  for (const text of ['NPS 10 (DN 250)', 'Sch 10S, 4.19 mm', 'half the outside diameter', 'Table A-1, p. 197, line 62 (A312 TP316, or certified 316 and 316L']) assert.ok(html.includes(text), text);
  ok('D9. the bare pipe tab fills its radius, wall and Sh, and keeps the workbook\'s width apart');
}
{
  const start = normalizeExtPressureCase(DEFAULT_EXT_PRESSURE_CASE);
  const set = (c, ...pairs) => pairs.reduce((x, [path, value]) => withExtPressureInput(x, path, value), c);
  const c = set(start, ['pipe.nps', '12'], ['pipe.schedule', 'B36.10M:9.53'], ['ug28.chart', 'CS-2'], ['ug28.temperature', 200]);
  assert.deepEqual([c.pipe.outsideDiameter, c.pipe.wall], [pipeOutsideDiameter('12').value, 9.53]);
  const states = extPressureFieldStates(c);
  assert.match(states['pipe.wall'].text, /^Source: ASME B36\.10M, 2004, pipe dimension table \(NPS 12, STD\)$/u);
  assert.match(states['ug28.chart'].text, /factor B\. Source: ASME BPVC II-D \(metric\) 2019, Table CS-2/u);
  assert.equal(extPressureFieldStates(set(c, ['pipe.wall', 9]))['pipe.wall'].state, 'override');
  // The starting case: its pipe is in the tables, and factor B is asked for once a material without a table is chosen, until it is typed.
  assert.equal(extPressureFieldStates(start)['pipe.outsideDiameter'].state, 'database');
  assert.deepEqual(runExtPressureCase(start).missing, []);
  assert.deepEqual(runExtPressureCase(set(start, ['material.composition', '18Cr–8Ni'])).missing, ['Pipe: factor B, typed']);
  assert.deepEqual(runExtPressureCase(c).missing, []);
  assert.deepEqual(runExtPressureCase(set(c, ['ug28.temperature', ''])).missing, ['Design temperature']);
  // A blank is refused by name, never taken as 0.
  for (const [path, label] of Object.values(EXT_PRESSURE_FIELDS).flat().filter((f) => f[4]?.required !== false)) {
    const blank = set(c, [path, '']);
    const run = runExtPressureCase(blank);
    assert.deepEqual([run.ok, run.problems], [false, [`Input required: ${label}.`]], path);
    if (!path.startsWith('material')) assert.deepEqual(runUg28Case(blank).problems, [`Input required: ${label}.`], `UG-28: ${path}`);
  }
  for (const path of ['ug28.chart', 'ug28.temperature']) assert.match(runUg28Case(set(c, [path, ''])).problems[0], /^Input required: /u, path);
  assert.match(runUg28Case(set(c, ['ug28.headRo', 400])).head?.error ?? '', /^Input required: Head or sphere: wall used t\.$/u);
  assert.match(runStayedPlate(set(c, ['stays.Sstay', ''])).problems[0], /Stay allowable stress/u);
  for (const key of ['k', 'f1', 'f2', 'AsL', 'AsS', 'temperature', 'chart']) assert.match(runConeJunction(set(c, [`cone.${key}`, ''])).problems[0], /^Input required: /u, key);
  assert.equal(runConeJunction(set(c, ['cone.tL', ''], ['cone.IpL', ''])).ok, true, 'the walls and inertias of the optional parts may be blank');
  // A case saved before the database: its numbers, its results, no size read into it.
  const old = { version: 1, pipe: { outsideDiameter: 610, wall: 6.35, corrosionAllowance: 0, millTolerance: 0 } };
  const a = runExtPressureCase(old);
  const b = runExtPressureCase(set(start, ['pipe.millTolerance', 0]));
  assert.deepEqual([a.donnell, a.bresse, runUg28Case(a.case)], [b.donnell, b.bresse, runUg28Case(b.case)]);
  assert.equal(a.case.pipe.nps, '');
  // The record: sources, and a check with its own inputs only once it has been used.
  const html = buildExtPressureRecordHtml(c, { generatedAt: new Date(0) });
  assert.equal(html, buildExtPressureRecordHtml(c, { generatedAt: new Date(0) }));
  for (const text of ['NPS 12 (DN 300)', 'STD, 9.53 mm', 'Table CS-2', 'acceptable by UG-28', 'record-stays-unused', 'record-cone-unused', 'extpressure-sketch']) assert.ok(html.includes(text), text);
  const all = buildExtPressureRecordHtml(set(c, ['stays.C', 3], ['cone.k', 1.5]), { generatedAt: new Date(0) });
  for (const text of ['record-stays-plate', 'record-cone-large-inertia', 'record-cone-small-area']) assert.ok(all.includes(`data-role="${text}"`), text);
  assert.ok(!/undefined|NaN/u.test(html + all));
  ok('D10. the external pressure tab fills its pipe, and no check of it takes a blank as 0');
}
{
  const start = normalizeShoeCase(DEFAULT_SHOE_CASE);
  const set = (c, ...pairs) => pairs.reduce((x, [path, value]) => withShoeInput(x, path, value), c);
  const steps = [['chosen.nps', '10'], ['chosen.schedule', 'B36.10M:9.27'], ['chosen.tempC', 200], ['chosen.grade', 'A106 Gr.B'], ['chosen.shoeGrade', 'A516 Gr.60']];
  const c = set(start, ...steps);
  const S = (grade, tempC) => allowableStress(grade, tempC).value;
  assert.deepEqual([c.pipe.outsideDiameter, c.pipe.wall], [273, 9.27]);
  assert.deepEqual(c.materials, { Sc: S('A106 Gr.B', 20), Sh: S('A106 Gr.B', 200), shoeS: S('A516 Gr.60', 200) });
  const states = shoeFieldStates(c);
  for (const path of ['pipe.outsideDiameter', 'pipe.wall', 'materials.Sc', 'materials.Sh', 'materials.shoeS']) assert.equal(states[path].state, 'database', path);
  assert.match(states['materials.Sc'].text, /^Source: ASME B31\.3, 2022, Table A-1, p\. 175, line 31 \(A106 Gr\.B, 20 ksi, up to 100 °F\)$/u);
  assert.deepEqual([states['pipe.corrosionAllowance'].state, shoeFieldStates(set(c, ['pressure', 7])).pressure.state], ['example', 'typed']);
  // An override is marked and a new temperature keeps it; what was not overridden follows.
  const own = set(c, ['materials.shoeS', 90], ['chosen.tempC', 300]);
  assert.deepEqual([own.materials.shoeS, own.materials.Sh, own.materials.Sc], [90, S('A106 Gr.B', 300), S('A106 Gr.B', 20)]);
  assert.equal(shoeFieldStates(own)['materials.shoeS'].state, 'override');
  // What the database cannot give is asked for: no temperature, a new size after a typed wall, a row with no value.
  const cold = set(start, ['chosen.shoeGrade', 'A516 Gr.60'], ['chosen.grade', 'A106 Gr.B']);
  assert.deepEqual([cold.materials.shoeS, cold.materials.Sh, cold.materials.Sc], ['', '', S('A106 Gr.B', 20)]);
  assert.deepEqual(runShoeCase(cold).missing, ['Sh (the pipe\'s hot allowable)', 'The shoe material\'s hot allowable']);
  assert.deepEqual(runShoeCase(set(c, ['pipe.wall', 9], ['chosen.nps', '12'])).missing, ['The pipe wall']);
  // The choices never enter a check; a saved case without them has none, and keeps its results.
  const { chosen, ...rest } = c;
  const bare = runShoeCase(rest);
  assert.deepEqual([bare.cases, bare.worst], [runShoeCase(c).cases, runShoeCase(c).worst]);
  assert.deepEqual(Object.values(bare.input.chosen), ['', '', '', '', '']);
  assert.deepEqual(normalizeShoeCase(JSON.parse(JSON.stringify(c))).chosen, chosen);
  // A size row's pipe clears the choices; a filled standard shoe brings its own, so neither reads as an override of the old ones.
  assert.deepEqual(caseForSize(c, { label: 'x', outsideDiameter: 168.3, wall: 7.11 }).chosen, { ...chosen, nps: '', schedule: '' });
  const filled = applyStandardShoe(c, standardShoe({ table: STANDARD_TABLE, cls: 'CS', nps: 10, pad: true, pressure: 19.6, tempC: 200 }));
  assert.deepEqual(filled.chosen, { nps: '10', schedule: 'B36.10M:9.27', grade: 'A106 Gr.B', tempC: 200, shoeGrade: 'A283 Gr.C' });
  assert.equal(shoeFieldStates(filled)['pipe.wall'].state, 'database');
  assert.match(shoeFieldStates(set(filled, ['pipe.wall', 8]))['pipe.wall'].text, /^Override: .+ gives 9\.27 mm$/u);
  const html = buildShoeRecordHtml(c, { generatedAt: new Date(0) });
  for (const text of ['NPS 10 (DN 250)', 'Sch 40 / STD, 9.27 mm', 'ASME B36.10M, 2004', 'Table A-1, p. 179, line 101 (A516 Gr.60']) assert.ok(html.includes(text), text);
  assert.ok(!/undefined|NaN/u.test(html));
  ok('D11. the shoe tab fills its pipe and three allowables, and keeps a filled standard shoe apart');
}
{
  const start = normalizeCase(DEFAULT_CASE);
  const set = (c, ...pairs) => pairs.reduce((x, [key, value]) => withWrcInput(x, key, value), c);
  const run = (c) => checkVessel(vesselFromCase(c)).rows[0].batch;
  const c = set(start, ['shellNps', '24'], ['shellSchedule', 'B36.10M:9.53'], ['attachmentNps', '6'], ['attachmentSchedule', 'B36.10M:7.11'],
    ['designTemperature', 200], ['shellGrade', 'A106 Gr.B'], ['attachmentGrade', 'A106 Gr.B']);
  const S = allowableStress('A106 Gr.B', 200).value;
  assert.deepEqual([c.shellOutsideDiameter, c.shellThickness, c.attachmentOutsideDiameter, c.attachmentThickness, c.allowableS, c.nozzleAllowable], [610, 9.53, 168.3, 7.11, S, S]);
  const states = wrcFieldStates(c);
  for (const key of ['shellOutsideDiameter', 'shellThickness', 'attachmentOutsideDiameter', 'attachmentThickness', 'allowableS', 'nozzleAllowable']) assert.equal(states[key].state, 'database', key);
  assert.match(states.attachmentThickness.text, /^Source: ASME B36\.10M, 2004, pipe dimension table \(NPS 6, Sch 40 \/ STD\)$/u);
  assert.equal(states.corrosionAllowance.text, 'Source: Example (Nozzle on cylinder)');
  assert.deepEqual(missingWrcInputs(c), []);
  // The filled numbers are the typed ones: the same results.
  const typed = { ...start, shellOutsideDiameter: 610, shellThickness: 9.53, attachmentOutsideDiameter: 168.3, attachmentThickness: 7.11, allowableS: S, nozzleAllowable: S };
  assert.deepEqual(run(c).governing, run(typed).governing);
  assert.equal(run(c).cases[0].result.ok, true);
  // US units: the same case, still from the database, an override in psi and inches; °F round trips.
  const us = convertCaseUnits(c, 'US');
  assert.equal(wrcFieldStates(us).shellOutsideDiameter.state, 'database');
  assert.match(wrcFieldStates({ ...us, shellThickness: 12.7 }).shellThickness.text, /^Override: .+ gives 0\.3751969 in$/u);
  assert.equal(toDisplay('temperature', 200, UNIT_SYSTEMS.US), 392);
  assert.equal(fromDisplay('temperature', 392, UNIT_SYSTEMS.US), 200);
  // An override is marked, and a new temperature keeps it. A new size clears the wall, which is then asked for.
  const own = set(set(c, ['nozzleAllowable', 90]), ['designTemperature', 300]);
  assert.deepEqual([own.nozzleAllowable, own.allowableS], [90, allowableStress('A106 Gr.B', 300).value]);
  assert.equal(wrcFieldStates(own).nozzleAllowable.state, 'override');
  const resized = set(c, ['shellNps', '20'], ['attachmentNps', '4']);
  assert.deepEqual(missingWrcInputs(resized), ['Shell: nominal thickness', 'Attachment: wall thickness at shell (t)']);
  assert.equal(run(resized).cases[0].result.ok, false);
  // A sphere is no pipe, a solid trunnion has no wall, a lug has no pipe size: nothing of theirs is called a pipe's.
  assert.equal(wrcFieldStates({ ...c, shellType: 'SPHERE' }).shellOutsideDiameter.state, 'typed');
  assert.deepEqual(['shellNps', 'attachmentNps'].map((k) => k in wrcFieldStates({ ...c, shellType: 'SPHERE', attachmentType: 'RECTANGULAR' })), [false, false]);
  assert.equal('attachmentSchedule' in wrcFieldStates({ ...c, attachmentType: 'TRUNNION', trunnionConstruction: 'SOLID' }), false);
  // Every worked case is complete, and each required input left blank is named and refused, never read as 0 or 1.
  const worked = [...Object.values(EXAMPLE_CASES).map(normalizeCase), ...Object.values(EXAMPLE_VESSELS).flatMap((v) => { const x = normalizeVessel(v); return x.attachments.map((_, i) => caseFor(x, i)); })];
  let refused = 0;
  for (const w of [c, ...worked]) {
    assert.deepEqual(missingWrcInputs(w), [], w.title);
    const shown = wrcFieldStates(w);
    for (const f of WRC_FIELDS.filter((x) => shown[x.key] && !x.optional && !x.needed)) {
      const blank = { ...w, [f.key]: '' };
      assert.equal(missingWrcInputs(blank).length, 1, `${w.title}: ${f.key}`);
      assert.equal(wrcFieldStates(blank)[f.key].text, 'INPUT_REQUIRED');
      assert.equal(run(blank).cases[0].result.ok, false, `${w.title}: ${f.key} blank is refused`);
      refused += 1;
    }
    // The angle only turns loads given in global axes; a blank one is saved blank.
    const noAngle = { ...w, attachmentAngle: '' };
    const turned = w.loadCases.some((lc) => lc.global);
    assert.deepEqual([missingWrcInputs(noAngle), run(noAngle).cases[0].result.ok], turned ? [['Attachment: position around the shell'], false] : [[], run(w).cases[0].result.ok], `${w.title}: angle`);
    assert.equal(vesselFromFile(vesselFile(vesselFromCase(noAngle))).attachments[0].attachmentAngle, '', 'a blank angle is saved blank');
    const lc = w.loadCases[0];
    for (const k of Object.keys(lc.global ?? lc.loads)) {
      const loads = { ...(lc.global ?? lc.loads), [k]: '' };
      const blank = { ...w, loadCases: [lc.global ? { ...lc, global: loads } : { ...lc, loads }] };
      assert.deepEqual(missingWrcInputs(blank), [`load case ${lc.name}: ${k}`]);
      assert.equal(loadsState({ ...blank, activeCase: 0 }).state, 'required');
      for (const units of ['SI', 'US']) assert.equal(run(convertCaseUnits(blank, units)).cases[0].result.ok, false, `${w.title}: ${k} blank is refused in ${units}`);
      refused += 1;
    }
  }
  assert.ok(refused > 100, `enough blanks tried (${refused})`);
  assert.deepEqual(missingWrcInputs({ ...start, padThickness: 10 }), ['Reinforcing pad (optional): pad outside diameter']);
  // The loads' source: an example's, until one is changed; a change of units changes nothing.
  const caesar = normalizeCase(EXAMPLE_CASES.CAESAR_GAMMA48);
  assert.deepEqual([loadsState(caesar).state, loadsState(convertCaseUnits(caesar, 'US')).state], ['example', 'example']);
  assert.equal(loadsState({ ...caesar, loadCases: [{ ...caesar.loadCases[0], loads: { ...caesar.loadCases[0].loads, P: 1 } }] }).state, 'typed');
  // A case saved before the database has no choice in it, and the choices survive the file.
  assert.deepEqual([start.shellNps, start.attachmentSchedule, start.shellGrade], ['', '', '']);
  const back = vesselFromFile(JSON.parse(JSON.stringify(vesselFile(vesselFromCase(c)))));
  assert.deepEqual([back.shell.shellNps, back.shell.designTemperature, back.attachments[0].attachmentSchedule], ['24', 200, 'B36.10M:7.11']);
  assert.ok(!('shellNps' in back.attachments[0]), 'the shell\'s choices are shared by its attachments');
  const html = buildWrcReportHtml(run(c), { generatedAt: new Date(0) });
  for (const text of ['Where the inputs came from', 'NPS 24 (DN 600)', 'Sch 40 / STD, 7.11 mm', 'ASME B36.10M, 2004', 'Table A-1, p. 175, line 31 (A106 Gr.B']) assert.ok(html.includes(text), text);
  assert.ok(!/undefined|NaN/u.test(html));
  ok(`D12. the WRC 537 tab fills its shell and attachment, and refuses every required blank (${refused} tried)`);
}
const CS = 'Carbon steel, C ≤ 0.30%';
{
  const pin = crypto.createHash('sha256').update(JSON.stringify([MODULUS_ROWS, EXPANSION_ROWS, MATERIALS])).digest('hex');
  assert.equal(pin, '0252fb42357d2c625a43e062eafca37b075671599a4b2e23513ef5f9f26a4973', 'II-D\'s values changed: read them from the page again and state why');
  for (const r of Object.values(MODULUS_ROWS)) {
    assert.ok(r.E.length <= r.T.length && r.E.every((v, i) => i === 0 || (r.T[i] > r.T[i - 1] && v < r.E[i - 1])), `${r.row}: E falls as the temperature rises`);
  }
  for (const r of Object.values(EXPANSION_ROWS)) {
    assert.ok(r.B.length === r.T.length && r.B.every((v, i) => i === 0 || (r.T[i] > r.T[i - 1] && v >= r.B[i - 1] && v - r.B[i - 1] < 0.41)), `${r.row}: B rises smoothly`);
  }
  for (const m of Object.keys(MATERIALS)) {
    for (const x of [elasticModulus(m, 80), meanExpansion(m, 25, 80), poissonsRatio(m)]) {
      if (x.ok) assert.match(citation(x.source), /^ASME BPVC II-D \(metric\), 2023, Table (?:TM|TE|PRD)[-\d]*, p\. 11\d\d \(/u, m);
      else assert.match(x.problem, /type [αν]\.$/u, m);
    }
  }
  assert.equal(physicalMaterialOptions().flatMap((g) => g.options).length, Object.keys(MATERIALS).length);
  // On a column, half way between two, and past the ends.
  assert.deepEqual([100, 125, 450].map((t) => elasticModulus('16Cr–12Ni–2Mo', t).value), [189000, 187500, 165000]);
  assert.equal(elasticModulus(CS, 550).value, 137000);
  assert.match(elasticModulus(CS, 551).problem, /from -200 to 550 °C; 551 °C was asked for/u);
  assert.match(elasticModulus('22Cr–5Ni–3Mo–N', -100).problem, /from -75 to 450 °C/u);
  for (const blank of ['', null, undefined]) assert.deepEqual([elasticModulus(CS, blank).ok, meanExpansion(CS, blank, 80).ok, meanExpansion(CS, 25, blank).ok], [false, false, false], 'a blank is not 0 °C');
  // From 20 °C the mean is the table's own B; two steps add up to one; below 20 °C there is no table.
  assert.deepEqual([meanExpansion(CS, 20, 300).value, meanExpansion('18Cr–8Ni', 20, 100).value], [1.33e-5, 1.62e-5]);
  const grow = (a, b) => meanExpansion(CS, a, b).value * (b - a);
  assert.ok(Math.abs(grow(30, 150) + grow(150, 400) - grow(30, 400)) < 1e-6, 'expansion from 30 to 150 to 400 °C is that from 30 to 400 °C');
  assert.match(meanExpansion(CS, 10, 80).problem, /from 20 to 825 °C; 10 °C was asked for/u);
  assert.equal(meanExpansion(CS, 80, 80).ok, false);
  assert.match(meanExpansion('25Cr–7.5Ni–3.5Mo–N–Cu–W', 25, 80).problem, /does not list/u);
  assert.equal(elasticModulus('A516 Gr.60', 80).ok, false, 'a grade is not guessed into a composition');
  ok('D13. E, expansion and Poisson\'s ratio are II-D 2023\'s, with their pages, and nothing past a table');
}
{
  const ext = normalizeExtPressureCase(DEFAULT_EXT_PRESSURE_CASE);
  const set = (fn, c, ...pairs) => pairs.reduce((x, [path, value]) => fn(x, path, value), c);
  const x = set(withExtPressureInput, ext, ['material.composition', '18Cr–8Ni'], ['ug28.temperature', 200]);
  assert.deepEqual([x.material.E, x.material.nu], [183000, 0.31]);
  assert.match(extPressureFieldStates(x)['material.E'].text, /^Source: ASME BPVC II-D \(metric\), 2023, Table TM-1, p\. 1148 \(Material Group G, 200 °C\)$/u);
  assert.equal(set(withExtPressureInput, x, ['material.E', 180000], ['ug28.temperature', 100]).material.E, 180000, 'an override stays');
  assert.deepEqual(runExtPressureCase(set(withExtPressureInput, x, ['ug28.temperature', ''])).missing.slice(0, 2), ['Elastic modulus E', 'Design temperature'], 'no temperature, no E');
  assert.deepEqual(set(withExtPressureInput, x, ['material.composition', '']).material, { composition: '', E: 183000, nu: 0.31 }, 'clearing the material keeps the numbers');
  assert.deepEqual(ext.material, { composition: '', E: 200000, nu: 0.3 }, 'the starting case is as it was');

  const start = normalizeSkirtCase(DEFAULT_SKIRT_CASE);
  const s = set(withSkirtInput, start, ['material.composition', CS]);
  assert.deepEqual(s.material, { composition: CS, alpha: 1.17e-5, alphaTop: 1.198e-5, E: 199067, nu: 0.3 });
  const states = skirtFieldStates(s);
  assert.match(states['material.alpha'].text, /Table TE-1, p\. 1116 \(Group 1, mean from 25 to 34\.9 °C by coefficient B\)$/u);
  assert.match(states['material.alphaTop'].text, /mean from 25 to 80 °C/u);
  // Hot: the stress takes the α up to T, the growth the one up to T′; everything that moves T′ fills the growth's again.
  const hot = set(withSkirtInput, s, ['design.topC', 350]);
  const run = runSkirtCase(hot);
  assert.ok(hot.material.alphaTop > 1.1 * hot.material.alpha);
  assert.ok(Math.abs(run.workbook.growthMm - 3250 * hot.material.alpha * (run.workbook.meanC - 25)) < 1e-9);
  assert.equal(feSkirtInput(hot).alpha, hot.material.alphaTop);
  const scaled = growthWithOwnAlpha({ growthMm: 2, growthFromMean: 4, F: 1 }, hot);
  const ratio = hot.material.alpha / hot.material.alphaTop;
  assert.deepEqual([scaled.growthMm, scaled.growthFromMean, scaled.F], [2 * ratio, 4 * ratio, 1]);
  assert.ok(run.shell.topBending > 1.1 * runSkirtCase({ ...hot, material: { ...hot.material, alphaTop: hot.material.alpha } }).shell.topBending, 'one α up to T′ would put the stress over 10 % low');
  for (const pair of [['skirt.insulation', 'BARE'], ['skirt.height', 1500], ['design.ambientC', 40]]) {
    const c = set(withSkirtInput, hot, pair);
    assert.notEqual(c.material.alpha, hot.material.alpha, pair[0]);
    assert.equal(skirtFieldStates(c)['material.alpha'].state, 'database', pair[0]);
  }
  const own = set(withSkirtInput, hot, ['material.alpha', 1.3e-5], ['design.topC', 300]);
  assert.equal(own.material.alpha, 1.3e-5);
  assert.equal(skirtFieldStates(own)['material.alpha'].state, 'override');
  // What the tables cannot give is asked for.
  const duplex = set(withSkirtInput, s, ['material.composition', '25Cr–7.5Ni–3.5Mo–N–Cu–W']);
  assert.deepEqual([duplex.material.alpha, duplex.material.alphaTop], ['', '']);
  assert.match(skirtFieldStates(duplex)['material.composition'].text, /^Not everything is filled\. Table TE-1 does not list/u);
  assert.equal(set(withSkirtInput, s, ['design.ambientC', 10]).material.alpha, '');
  assert.equal(set(withSkirtInput, s, ['material.alpha', '']).material.alpha, '', 'a value cleared by hand stays blank');
  // The starting case, and a case saved with one α: the results they had.
  const saved = normalizeSkirtCase({ version: 1, material: { alpha: 1.3e-5, E: 190000, nu: 0.3 } });
  assert.deepEqual(saved.material, { composition: '', alpha: 1.3e-5, alphaTop: 1.3e-5, E: 190000, nu: 0.3 });
  const first = runSkirtCase(start);
  assert.ok(Math.abs(first.workbook.growthMm - 0.3700125) < 1e-9 && Math.abs(first.shell.topBending - 38.24501550410229) < 1e-9);
  const html = buildSkirtRecordHtml(hot, { generatedAt: new Date(0) });
  for (const text of ['Table TM-1, p. 1148 (carbon steels with C ≤ 0.30%, 350 °C)', 'mean from 25 to 350 °C', 'Table PRD, p. 1154']) assert.ok(html.includes(text), text);
  assert.ok(!/undefined|NaN/u.test(html));
  ok('D14. a material fills E, ν and the skirt\'s two α, and the starting and saved cases keep their results');
}
{
  const set = (p, ...pairs) => pairs.reduce((x, [key, value]) => normalizePlateInput(withPlateMaterial(x, { ...x, [key]: value }, key)), p);
  const start = normalizePlateInput(PLATE_DEFAULTS);
  const s = set(start, ['material', CS], ['temperature', 350]);
  assert.deepEqual([s.elasticModulus, s.poissonRatio], [179000, 0.3]);
  assert.match(plateMaterialStates(s).elasticModulus.text, /^Source: ASME BPVC II-D \(metric\), 2023, Table TM-1, p\. 1148 \(carbon steels with C ≤ 0\.30%, 350 °C\)$/u);
  assert.match(plateMaterialStates(s).poissonRatio.text, /Table PRD, p\. 1154/u);
  assert.equal(buildPlateModel(s).source.materials[0].elasticModulus, 179000, 'the model solves with it');
  assert.equal(set(s, ['temperature', 100]).elasticModulus, 198000, 'a new temperature fills E again');
  const typed = set(s, ['elasticModulus', 190000], ['temperature', 100]);
  assert.equal(typed.elasticModulus, 190000, 'an override stays');
  assert.match(plateMaterialStates(typed).elasticModulus.text, /^Override: .* gives 198000 MPa$/u);
  // Display units change the words and nothing else: the same value is still the database's, an override reads in psi.
  assert.equal(plateMaterialStates({ ...s, units: 'US' }).elasticModulus.state, 'database');
  assert.match(plateMaterialStates({ ...typed, units: 'US' }).elasticModulus.text, /gives 28717470 psi$/u);
  // Nothing is filled without a temperature, or past the table: the plate is refused, not solved on a guess.
  for (const T of ['', 900]) {
    const none = set(s, ['temperature', T]);
    assert.equal(plateMaterialStates(none).elasticModulus.text, 'INPUT_REQUIRED');
    assert.match(validatePlateInput(none).join(), /Young's modulus E must be a positive number/u);
  }
  assert.equal(plateMaterialStates(set(s, ['temperature', ''])).temperature.text, 'INPUT_REQUIRED');
  assert.equal(plateMaterialStates(set(s, ['material', 'N06625'])).poissonRatio.text, 'INPUT_REQUIRED');
  assert.deepEqual([set(s, ['material', '']).elasticModulus, set(s, ['material', '']).poissonRatio], [179000, 0.3], 'clearing the material keeps the numbers');
  // The Kt example and an older saved plate are as they were.
  assert.deepEqual([start.material, start.temperature, start.elasticModulus, start.poissonRatio], ['', null, 200000, 0.3]);
  assert.deepEqual(PLATE_EXAMPLE_MATERIAL, { elasticModulus: PLATE_DEFAULTS.elasticModulus, poissonRatio: PLATE_DEFAULTS.poissonRatio });
  const older = structuredClone(start);
  delete older.material;
  delete older.temperature;
  assert.ok(samePlate(older, start) && !samePlate(s, { ...s, material: '' }), 'a result solved before the dropdown still belongs to its plate');
  assert.equal(buildPlateModel(older).authority.sourceHash, buildPlateModel(start).authority.sourceHash);
  assert.deepEqual(normalizePlateInput(cleanPlate(s)), s, 'the project file keeps the material and temperature');
  const report = (plate) => buildProjectReportHtml({ vessel: normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL), plate, generatedAt: new Date(0), appVersion: 't' });
  assert.match(report(s), /Material, at its temperature<\/td><td class="n">Carbon steel, C ≤ 0\.30%, 350\.0<\/td><td>°C<[\s\S]*E: Source: ASME BPVC II-D \(metric\), 2023, Table TM-1, p\. 1148[\s\S]*ν: Source: ASME[^<]*Table PRD/u);
  assert.match(report(older), /E: Source: Example \(a round value for steel\)/u);
  assert.doesNotMatch(report(older), /Material, at its temperature/u);
  ok('D15. a material fills the LAFEA plate\'s E and ν, and the Kt example and saved plates are as they were');
}

{
  // D16. Every number again, as read from the pages: Table A-1B (p. 362 to 365) and Table 304.1.1 (p. 23).
  const four = { SEAMLESS: 1, 'EFW-RT': 1, 'EFW-DOUBLE': 0.85, 'EFW-SINGLE': 0.8 };
  assert.deepEqual(Object.fromEntries(Object.entries(QUALITY_ROWS).map(([spec, r]) => [spec, [r.page, r.E]])), {
    A106: [362, { SEAMLESS: 1 }], A333: [362, { SEAMLESS: 1, ERW: 0.85 }], A312: [363, four], A790: [363, four],
    B466: [364, { SEAMLESS: 1 }], B444: [364, { SEAMLESS: 1 }], B622: [364, { SEAMLESS: 1 }], B861: [365, { SEAMLESS: 1 }],
  });
  assert.deepEqual(Y_COLUMNS, [900, 950, 1000, 1050, 1100, 1150, 1200, 1250]);
  assert.deepEqual(Y_ROWS, {
    'ferritic steels': [0.4, 0.5, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7], 'austenitic steels': [0.4, 0.4, 0.4, 0.4, 0.5, 0.7, 0.7, 0.7],
    'nickel alloy N08825': [0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.5, 0.7], 'other ductile metals': Array(8).fill(0.4), 'every ductile metal': [0.4],
  });
  const C = (f) => (f - 32) / 1.8;
  const grades = pipeGradeOptions().map((o) => o.value);
  for (const g of grades) {
    assert.ok(seamOptions(g).length > 0, g);
    assert.deepEqual([coefficientY(g, 20).value, coefficientY(g, C(900)).value], [0.4, 0.4], g);
    assert.deepEqual([weldFactor(g, 'SEAMLESS', '').value, weldFactor(g, 'SEAMLESS', '').source.table], [1, 'para. 302.3.5(e), p. 18'], g);
    for (const { value: seam } of seamOptions(g)) for (const answer of [qualityFactor(g, seam), weldFactor(g, seam, 100), coefficientY(g, 100)]) if (answer.ok) citation(answer.source); else assert.match(answer.problem, /type [EW]\.$/u);
  }
  assert.deepEqual(['A106 Gr.B', 'A312 TP316L', 'B423 N08825', 'B444 N06625'].map((g) => coefficientY(g, 565).value), [0.7, 0.4, 0.4, 0.4]);
  assert.deepEqual([coefficientY('A106 Gr.B', C(925)).value, coefficientY('A312 TP304', C(1125)).value, coefficientY('B423 N08825', 700).value], [0.45, 0.6, 0.7]);
  assert.match(coefficientY('A790 S31803', 500).problem, /above 482 °C/u);
  assert.match(coefficientY('A106 Gr.B', '').problem, /design temperature/u);
  assert.equal(coefficientY('A516 Gr.60', 20).ok, false, 'a plate is not a pipe');
  assert.deepEqual(['ERW', 'EFW-DOUBLE'].map((seam) => qualityFactor('A333 Gr.6', seam).value ?? null), [0.85, null], 'only the ways its own row lists');
  assert.match(qualityFactor('B423 N08825', 'SEAMLESS').problem, /no row for B423: type E/u);
  assert.deepEqual([weldFactor('A333 Gr.6', 'ERW', C(900)).value, weldFactor('A312 TP316L', 'EFW-SINGLE', 200).value], [1, 1]);
  assert.match(weldFactor('A312 TP316L', 'EFW-SINGLE', C(901)).problem, /up to 482 °C/u);
  assert.match(weldFactor('A312 TP316L', 'EFW-SINGLE', '').problem, /design temperature/u);
  for (const g of ['A312 S31254', 'A790 S31803', 'A790 S32760']) assert.match(weldFactor(g, 'EFW-RT', 100).problem, /creep range/u, g);

  // On the branch tab.
  const set = (c, ...pairs) => pairs.reduce((x, [path, value]) => withBranchInput(x, path, value), c);
  const run = (c) => [c.run.seam, c.run.E, c.run.W, c.run.Y];
  const start = normalizeBranchCase();
  const ss = set(start, ['run.grade', 'A312 TP316/316L']);
  assert.deepEqual(run(ss), ['', '', '', 0.4], 'the material asks how the pipe is made');
  assert.equal(runBranchCase(ss).status, 'INPUT_REQUIRED');
  assert.deepEqual([ss.branch.grade, ss.branch.seam, ss.branch.outsideDiameter, ss.branch.wall], ['A312 TP316/316L', '', start.branch.outsideDiameter, start.branch.wall], 'the branch pipe, alike until now, takes the material and nothing else');
  const other = set(start, ['branch.S', 120]);
  assert.deepEqual(set(other, ['run.grade', 'A312 TP316/316L']).branch, other.branch, 'one with an allowable of its own is left alone');
  const welded = set(ss, ['run.seam', 'EFW-SINGLE']);
  assert.deepEqual(run(welded), ['EFW-SINGLE', 0.8, 1, 0.4]);
  const seamless = set(ss, ['run.seam', 'SEAMLESS']);
  assert.ok(Math.abs(runBranchCase(welded).reinforcement.th / runBranchCase(seamless).reinforcement.th - 1.25) < 0.002, 'E 0.80 needs a quarter more wall');
  assert.deepEqual(run(set(welded, ['run.grade', 'A312 TP316L'])), ['EFW-SINGLE', 0.8, 1, 0.4], 'the same specification keeps the choice');
  assert.deepEqual(run(set(welded, ['run.grade', 'A106 Gr.B'])), ['SEAMLESS', 1, 1, 0.4], 'A106 is only seamless');
  assert.deepEqual(run(set(welded, ['run.grade', 'A333 Gr.6'])), ['', '', '', 0.4]);
  assert.deepEqual(run(set(start, ['run.grade', 'A106 Gr.B'], ['run.grade', 'A312 TP316L'])), ['', '', '', 0.4], 'A106\'s seamless is not carried to A312');
  assert.deepEqual(run(set(welded, ['run.grade', 'B423 N08825'])), ['SEAMLESS', '', 1, 0.4], 'no E row: E is asked for');
  assert.deepEqual(run(set(welded, ['run.grade', ''])), ['', 0.8, 1, 0.4], 'clearing the material keeps the numbers');
  assert.deepEqual(run(set(welded, ['run.seam', ''])), ['', 0.8, 1, 0.4]);
  assert.deepEqual(run(set(welded, ['design.temperature', 600])), ['EFW-SINGLE', 0.8, '', 0.548], 'past W\'s range W is asked for, never kept');
  assert.deepEqual(run(set(welded, ['run.W', 0.9], ['run.Y', 0.3], ['design.temperature', 600])), ['EFW-SINGLE', 0.8, 0.9, 0.3], 'overrides stay');
  const states = branchFieldStates(set(welded, ['run.Y', 0.5]));
  assert.deepEqual(['run.E', 'run.W', 'run.Y', 'run.seam'].map((p) => states[p].state), ['database', 'database', 'override', 'choice']);
  assert.equal(states['run.E'].text, 'Source: ASME B31.3, 2022, Table A-1B, p. 363 (A312, electric fusion welded, single butt seam)');
  assert.match(branchFieldStates(set(start, ['run.grade', 'B423 N08825']))['run.seam'].text, /no row for B423/u);
  assert.deepEqual(branchScheduleOptions(welded)['run.seam'].map((o) => o.value), Object.keys(four));
  // Saved with a material but before this choice: its E and W are typed numbers and stay, at a new temperature too.
  const { seam, ...before } = { ...start.run, grade: 'A312 TP316/316L', S: 90, E: 0.85, W: 0.95 };
  const old = normalizeBranchCase({ ...start, run: before });
  assert.deepEqual([seam, run(old), run(set(old, ['design.temperature', 300]))], ['', ['', 0.85, 0.95, 0.4], ['', 0.85, 0.95, 0.4]]);
  assert.deepEqual(['run.E', 'run.W'].map((p) => branchFieldStates(old)[p].state), ['typed', 'typed']);
  assert.ok(!('E' in withTrunnionInput(normalizeTrunnionCase(), 'pipe.grade', 'A106 Gr.B').pipe), 'a tab without these factors gets none');
  const html = buildBranchRecordHtml(welded, { generatedAt: new Date(0) });
  for (const text of ['How the pipe is made', 'Single butt seam, fusion welded', 'electric fusion welded, single butt seam', 'Table A-1B, p. 363', 'Table 302.3.5, p. 20', 'Table 304.1.1, p. 23']) assert.ok(html.includes(text), text);
  ok('D16. E, W and Y are the 2022 book\'s, by material, how the pipe is made and temperature; the branch tab fills them');
}
console.log(`${checks} checks passed`);
