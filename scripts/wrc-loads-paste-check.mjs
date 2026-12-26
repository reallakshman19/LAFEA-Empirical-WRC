/**
 * Step L1 (decision 24): pasting a table of loads (src/app/wrc/loads-paste.js).
 *
 * Checks:
 *  1. CAESAR II's global loads, pasted, give CAESAR II's own WRC 537 loads (the A5 check case), and the same
 *     calculation as the frozen example.
 *  2. Units: a column's unit in its header wins; otherwise the paste's units; loads end in the attachment's units.
 *  3. A known case is replaced, a new name adds a case; WRC-axes rows clear a global entry; the input is untouched.
 *  4. Load types: a Type column sets or clears them; without one, a CAESAR II tag in the name sets them, and an
 *     updated case otherwise keeps its own.
 *  5. Tabs, semicolons, commas and spaces all split the cells.
 *  7. The starting Case 1 nobody changed makes way for the pasted cases, in any units; a case changed in any way is kept, and so is
 *     one the table names or one on an attachment the table does not mention.
 *  6. Every refusal, with nothing planned to apply: unknown attachment, repeated row, mixed or missing load
 *     columns, a bad number, an unknown header, unit or type, global loads or cylinder names on a sphere, sphere
 *     names on a cylinder, more than 20 cases.
 */
import assert from 'node:assert/strict';
import { pasteSummary, parseLoadsTable, planLoadsPaste } from '../src/app/wrc/loads-paste.js';
import { frameAt, toGlobalLoads } from '../src/app/wrc/vessel-axes.js';
import { convertCaseUnits } from '../src/app/wrc/wrc-units.js';
import { DEFAULT_CASE } from '../src/app/wrc/wrc-calc.js';
import { EXAMPLE_VESSELS, addAttachment, checkVessel, normalizeCase, normalizeVessel, vesselFromCase } from '../src/app/wrc/vessel-model.js';

const plan = (vessel, text, units) => planLoadsPaste(vessel, parseLoadsTable(text), units);
const rows = (...lines) => lines.join('\n');
const caesar = normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL);
const two = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);

// 1. The CAESAR II check case: its global loads pasted into the same vessel with every load zeroed.
{
  const zeroed = JSON.parse(JSON.stringify(caesar));
  for (const lc of zeroed.attachments[0].loadCases) {
    lc.loads = { P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 };
    delete lc.global;
  }
  const table = rows(
    'Node\tLoad case\tFx (N)\tFy (N)\tFz (N)\tMx (N.m)\tMy (N.m)\tMz (N.m)',
    ...caesar.attachments[0].loadCases.map((lc) => ['N1', lc.name, ...['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'].map((k) => lc.global[k])].join('\t')),
  );
  const p = plan(zeroed, table);
  assert.deepEqual(p.problems, []);
  assert.equal(p.changes.length, 3);
  const pasted = normalizeVessel(p.vessel);
  caesar.attachments[0].loadCases.forEach((lc, i) => {
    assert.deepEqual(pasted.attachments[0].loadCases[i].loads, lc.loads, `${lc.name}: CAESAR II's own WRC loads`);
    assert.deepEqual(pasted.attachments[0].loadCases[i].global, lc.global, `${lc.name}: kept as entered in global axes`);
  });
  const a = checkVessel(caesar).rows[0].batch.governing;
  const b = checkVessel(pasted).rows[0].batch.governing;
  assert.equal(b.stressIntensity, a.stressIntensity, 'the same governing stress as the frozen example');
  assert.equal(b.name, a.name);
}

// 2. Units.
{
  // N1 holds N and N·m. Pasted in kN and kN·m (the paste's units), and one column in its own unit.
  const p = plan(two, rows('Attachment,Case,P,Vc,Vl (N),Mc,Ml,Mt (N·mm)', 'N1,Operating,1.5,2,300,4,5,6000'), { forceUnit: 'kN', momentUnit: 'kN·m' });
  assert.deepEqual(p.problems, []);
  assert.deepEqual(p.changes[0].stored, { P: 1500, Vc: 2000, Vl: 300, Mc: 4000, Ml: 5000, Mt: 6 });
  assert.equal(p.changes[0].forceUnit, 'N');
  assert.equal(p.changes[0].momentUnit, 'N·m');
  // US units into an SI attachment: 1 kip = 4448.2216152605 N, 1 ft·lbf = 1.3558179483314 N·m.
  const us = plan(two, rows('Attachment;Case;P (kip);Vc;Vl;Mc (ft-lb);Ml;Mt', 'N2;Operating;1;0;0;1;0;0'));
  assert.deepEqual(us.problems, []);
  assert.equal(us.changes[0].stored.P, 4448.22161526);
  assert.equal(us.changes[0].stored.Mc, 1.35581794833);
  // The same units: the numbers exactly as typed.
  const same = plan(two, rows('Attachment\tCase\tP\tVc\tVl\tMc\tMl\tMt', 'N1\tOperating\t0.1\t0.2\t0.3\t1e-7\t-5\t7'));
  assert.deepEqual(same.changes[0].stored, { P: 0.1, Vc: 0.2, Vl: 0.3, Mc: 1e-7, Ml: -5, Mt: 7 });
}

// 3. Replace, add, clear a global entry; the input untouched.
{
  const before = JSON.stringify(caesar);
  const p = plan(caesar, rows(
    'Attachment\tCase\tP\tVc\tVl\tMc\tMl\tMt',
    'n1\tSUSTAINED\t1\t2\t3\t4\t5\t6', // names are matched whatever their case
    'N1\tWind\t7\t8\t9\t10\t11\t12',
  ));
  assert.deepEqual(p.problems, []);
  assert.equal(JSON.stringify(caesar), before, 'the vessel passed in is not changed');
  assert.deepEqual(p.changes.map((c) => [c.caseName, c.action]), [['Sustained', 'update'], ['Wind', 'add']]);
  const cases = p.vessel.attachments[0].loadCases;
  assert.equal(cases.length, 4);
  assert.equal(cases[0].global, undefined, 'a case pasted in WRC axes is no longer entered in global axes');
  assert.deepEqual(cases[0].loads, { P: 1, Vc: 2, Vl: 3, Mc: 4, Ml: 5, Mt: 6 });
  assert.deepEqual(cases[3], { name: 'Wind', loads: { P: 7, Vc: 8, Vl: 9, Mc: 10, Ml: 11, Mt: 12 } });
  assert.equal(pasteSummary(p.changes), '2 load cases (1 updated, 1 added) on N1.');
  assert.equal(plan(caesar, '').vessel, undefined, 'an empty paste plans nothing');
  assert.deepEqual(plan(caesar, '  \n ').problems, []);
}

// 4. Load types.
{
  const header = 'Attachment\tCase\tType\tP\tVc\tVl\tMc\tMl\tMt';
  const typed = plan(two, rows(header, 'N1\tOperating\tSUS\t0\t0\t0\t0\t0\t0', 'N2\tSeismic\toccasional\t0\t0\t0\t0\t0\t0', 'L1\tCase 1\t\t0\t0\t0\t0\t0\t0'));
  assert.deepEqual(typed.problems, []);
  assert.deepEqual(typed.changes.map((c) => [c.type, c.typeFrom]), [['SUSTAINED', 'column'], ['OCCASIONAL', 'column'], ['', 'column']]);
  const withType = JSON.parse(JSON.stringify(typed.vessel));
  // No Type column: a CAESAR II tag sets the type, EXP is operating / expansion; otherwise an update keeps its type.
  const tagged = plan(withType, rows('Attachment\tCase\tP\tVc\tVl\tMc\tMl\tMt', 'N2\tL5 (EXP) L1-L3\t0\t0\t0\t0\t0\t0', 'N1\tOperating\t0\t0\t0\t0\t0\t0', 'N2\tL9 (HYD) WW+HP\t0\t0\t0\t0\t0\t0'));
  assert.deepEqual(tagged.problems, []);
  assert.deepEqual(tagged.changes.map((c) => [c.type, c.typeFrom]), [['OPERATING', 'name'], ['SUSTAINED', 'kept'], ['', null]]);
  const blank = plan(withType, rows(header, 'N1\tOperating\t\t0\t0\t0\t0\t0\t0'));
  assert.equal(blank.vessel.attachments[0].loadCases[0].loadType, undefined, 'a blank Type cell clears the type');
}

// 5. Separators.
for (const [name, text] of [
  ['tabs', 'Attachment\tCase\tP\tVc\tVl\tMc\tMl\tMt\nN1\tOperating\t1\t2\t3\t4\t5\t6'],
  ['semicolons', 'Attachment;Case;P;Vc;Vl;Mc;Ml;Mt\nN1;Operating;1;2;3;4;5;6'],
  ['commas', 'Attachment, Case, P, Vc, Vl, Mc, Ml, Mt\r\nN1, Operating, 1, 2, 3, 4, 5, 6\r\n'],
  ['spaces', 'Attachment  Case P Vc Vl Mc Ml Mt\nN1 Operating 1 2 3 4 5 6'],
  ['quotes and a minus sign', '"Attachment"\t"Case"\tP\tVc\tVl\tMc\tMl\tMt\n"N1"\t"Operating"\t1\t2\t3\t4\t5\t−6'],
]) {
  const p = plan(two, text);
  assert.deepEqual(p.problems, [], name);
  assert.deepEqual(Object.values(p.changes[0].stored), name.includes('minus') ? [1, 2, 3, 4, 5, -6] : [1, 2, 3, 4, 5, 6], name);
}

// 6. Refusals: each names its line, and nothing is planned to apply.
const W = 'Attachment\tCase\tP\tVc\tVl\tMc\tMl\tMt';
const sphere = normalizeVessel({ ...EXAMPLE_VESSELS.TWO_NOZZLES_LUG, shell: { ...EXAMPLE_VESSELS.TWO_NOZZLES_LUG.shell, shellType: 'SPHERE' } });
const full = JSON.parse(JSON.stringify(two));
full.attachments[0].loadCases = Array.from({ length: 20 }, (_, i) => ({ name: `C${i + 1}`, loads: { P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } }));
for (const [name, vessel, text, expected] of [
  ['unknown attachment', two, rows(W, 'N9\tOperating\t0\t0\t0\t0\t0\t0'), /Line 2: there is no attachment named "N9"\. The attachments are N1, N2, L1\./u],
  ['repeated row', two, rows(W, 'N1\tA\t0\t0\t0\t0\t0\t0', 'N1\ta\t0\t0\t0\t0\t0\t0'), /Line 3: N1 "a" is also on line 2/u],
  ['mixed axes', two, rows('Attachment\tCase\tFx\tFy\tFz\tMx\tMy\tMz\tP', 'N1\tA\t0\t0\t0\t0\t0\t0\t0'), /mixes global loads/u],
  ['a missing load column', two, rows('Attachment\tCase\tP\tVc\tVl\tMc\tMl', 'N1\tA\t0\t0\t0\t0\t0'), /no Mt column/u],
  ['no load columns', two, rows('Attachment\tCase', 'N1\tA'), /no load columns/u],
  ['no case column', two, rows('Attachment\tP\tVc\tVl\tMc\tMl\tMt', 'N1\t0\t0\t0\t0\t0\t0'), /no Case column/u],
  ['a blank load', two, rows(W, 'N1\tA\t0\t\t0\t0\t0\t0'), /Line 2: Vc is blank/u],
  ['a word for a load', two, rows(W, 'N1\tA\t0\tten\t0\t0\t0\t0'), /Line 2: Vc is "ten"/u],
  ['too many cells', two, rows(W, 'N1\tA\t0\t0\t0\t0\t0\t0\t9'), /Line 2: 9 cells, but the header row has 8/u],
  ['an unknown header', two, rows(`${W}\tRemark`, 'N1\tA\t0\t0\t0\t0\t0\t0\tx'), /"Remark" is not a column/u],
  ['two columns for one load', two, rows(`${W}\tP`, 'N1\tA\t0\t0\t0\t0\t0\t0\t0'), /two columns are read as P/u],
  ['an unknown unit', two, rows('Attachment\tCase\tP (tonne)\tVc\tVl\tMc\tMl\tMt', 'N1\tA\t0\t0\t0\t0\t0\t0'), /the unit "tonne" is not one/u],
  ['an unknown type', two, rows('Attachment\tCase\tType\tP\tVc\tVl\tMc\tMl\tMt', 'N1\tA\tHydrotest\t0\t0\t0\t0\t0\t0'), /"Hydrotest" is not a load type/u],
  ['global loads on a sphere', sphere, rows('Attachment\tCase\tFx\tFy\tFz\tMx\tMy\tMz', 'N1\tA\t0\t0\t0\t0\t0\t0'), /global axes are for a cylinder/u],
  ['cylinder names on a sphere', sphere, rows(W, 'N1\tA\t0\t0\t0\t0\t0\t0'), /name the load columns P V2 V1 M1 M2 MT/u],
  ['sphere names on a cylinder', two, rows('Attachment\tCase\tP\tV2\tV1\tM1\tM2\tMT', 'N1\tA\t0\t0\t0\t0\t0\t0'), /V1, V2, M1 and M2 are the names for a sphere/u],
  ['a 21st case', full, rows(W, 'N1\tC21\t0\t0\t0\t0\t0\t0'), /N1 has 20 load cases already/u],
  ['no attachment name', two, rows(W, '\tA\t0\t0\t0\t0\t0\t0'), /Line 2: no attachment name/u],
]) {
  const p = plan(vessel, text);
  assert.ok(p.problems.some((s) => expected.test(s)), `${name}: ${JSON.stringify(p.problems)}`);
  assert.equal(p.vessel, undefined, `${name}: nothing to apply`);
}
// Sphere names on a sphere: the same boxes as the form's.
{
  const p = plan(sphere, rows('Attachment\tCase\tP\tV2\tV1\tM1\tM2\tMT', 'N1\tOperating\t1\t2\t3\t4\t5\t6'));
  assert.deepEqual(p.problems, []);
  assert.deepEqual(p.vessel.attachments[0].loadCases[0].loads, { P: 1, Vc: 2, Vl: 3, Mc: 4, Ml: 5, Mt: 6 });
}

// 7. The starting case.
{
  const start = vesselFromCase(DEFAULT_CASE);
  const three = rows(W, 'N1\tSustained\t-12\t4\t6\t6\t8\t4', 'N1\tOperating\t-18\t7\t9\t10\t14\t6', 'N1\tOccasional\t-20\t10\t12\t13\t16\t7');
  const names = (v, text = three) => { const p = plan(v, text); assert.deepEqual(p.problems, []); return [p.vessel.attachments.map((a) => a.loadCases.map((c) => c.name).join()).join(' | '), p.dropped.join()]; };
  const three3 = 'Sustained,Operating,Occasional';
  assert.deepEqual(names(start), [three3, 'N1'], 'the starting case goes');
  assert.equal(plan(start, three).vessel.attachments[0].activeCase, 0);
  assert.equal(pasteSummary(plan(start, three).changes, ['N1']), '3 load cases (3 added) on N1. The starting Case 1 of N1, never changed, is replaced.');
  const kN = normalizeVessel({ ...start, attachments: [{ ...start.attachments[0], forceUnit: 'kN', momentUnit: 'kN·m' }] });
  assert.deepEqual(names(kN), [three3, 'N1'], 'choosing kN does not change the case');
  assert.deepEqual(names(vesselFromCase(convertCaseUnits(normalizeCase(DEFAULT_CASE), 'US'))), [three3, 'N1'], 'nor does showing it in US units');
  const back = convertCaseUnits(convertCaseUnits(normalizeCase(DEFAULT_CASE), 'US'), 'SI');
  assert.deepEqual(names(vesselFromCase(back)), [three3, 'N1'], 'nor there and back');
  // Changed in any way: kept.
  const [own] = start.attachments[0].loadCases;
  const edited = (change) => normalizeVessel({ ...start, attachments: [{ ...start.attachments[0], loadCases: [{ ...own, ...change }] }] });
  for (const [what, change] of [
    ['one load', { loads: { ...own.loads, Mt: 1001 } }], ['one load set to 0', { loads: { ...own.loads, P: 0 } }], ['every load 0', { loads: { P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } }],
    ['one load blanked', { loads: { ...own.loads, P: '' } }], ['a name', { name: 'Wind' }], ['a type', { loadType: 'SUSTAINED' }], ['global axes', { global: toGlobalLoads(own.loads, frameAt(start.shell.axes, 0)) }],
  ]) assert.deepEqual(names(edited(change)), [`${change.name ?? 'Case 1'},${three3}`, ''], `${what} changed: kept`);
  const more = normalizeVessel({ ...start, attachments: [{ ...start.attachments[0], loadCases: [own, { name: 'Wind', loads: own.loads }] }] });
  assert.deepEqual(names(more), [`Case 1,Wind,${three3}`, ''], 'one of several cases: kept');
  assert.deepEqual(names(start, rows(W, 'N1\tcase 1\t1\t2\t3\t4\t5\t6', 'N1\tWind\t1\t2\t3\t4\t5\t6')), ['Case 1,Wind', ''], 'named by the table: it is the user\'s');
  // A new attachment's blank case goes the same way, on the attachments the table names only.
  const N2 = addAttachment(addAttachment(edited({ name: 'Wind' })), 0);
  assert.deepEqual(names(N2, rows(W, 'N2\tSustained\t1\t2\t3\t4\t5\t6')), ['Wind | Sustained | Case 1', 'N2']);
  // Twenty pasted cases fit where the starting case was.
  assert.equal(plan(start, rows(W, ...Array.from({ length: 20 }, (_, i) => `N1\tC${i + 1}\t1\t2\t3\t4\t5\t6`))).vessel.attachments[0].loadCases.length, 20);
  assert.equal(start.attachments[0].loadCases.length, 1, 'the vessel passed in is not changed');
}

console.log('wrc-loads-paste-check: CAESAR II global loads pasted give its own WRC loads and the frozen result; units, replace and add, load types, separators and 18 refusals. PASS');
