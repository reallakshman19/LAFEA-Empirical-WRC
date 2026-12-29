/**
 * The ASME limits at a pad's edge on the WRC 537 tab (the owner's choice of 2026-12-28; docs/STRESS-CATEGORIES.md, section 3).
 *
 *  L1 Case 1A of docs/WRC-TAB1-REVIEW.md, sustained and occasional: at the pad's edge Pm ≤ S, PL ≤ 1.5 S (times k) and the total
 *     ≤ S_PS, which k does not raise. The limits are written out here by hand. Its verdicts, as recorded.
 *  L2 Nothing else moves: the stresses, the place where the nozzle meets shell and pad, operating cases, cases with no load type, a
 *     case without a pad, and every case whose load bending is set primary.
 *  L3 An S_PS typed is used, also where it is the stricter one.
 *  L4 A lug's pad, a trunnion's and a sphere's follow the same rule.
 *  L5 The shell FE's categories follow it with the same checks and limits; the pipe shoe tab and the modeller keep the app's rule.
 *  L6 The source, that it was not compared with the printed table, and the caution are in the report and only where they apply.
 *  L7 A saved vessel holds nothing of it: opened again it gives these verdicts.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases } from '../src/app/wrc/wrc-calc.js';
import { WRC_PAD_EDGE_CAUTION, WRC_PAD_EDGE_TEXT } from '../src/app/wrc/wrc-load-types.js';
import { caseFor, vesselFile, vesselFromCase, vesselFromFile } from '../src/app/wrc/vessel-model.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { nozzleCategories } from '../src/app/stress-categories/nozzle-categories.js';
import { categoriesHtml } from '../src/app/stress-categories/category-view.js';
import { limitsAsCase } from '../src/app/modeller/fe-limits.js';
import { shoeWrcCheck } from '../src/app/shoe/shoe-wrc.js';

let passed = 0; const check = (name, run) => { run(); passed += 1; console.log(`  ok  ${name}`); };
const S = 138; const k = 1.2;
const CASE_1A = {
  ...DEFAULT_CASE, shellOutsideDiameter: 1219, shellThickness: 16, corrosionAllowance: 3, cylinderLength: 6000, attachmentStation: 2000, attachmentOutsideDiameter: 219.1, attachmentThickness: 8.18,
  padOutsideDiameter: 380, padThickness: 10, designPressure: 1.5, allowableS: S, occasionalFactor: k, forceUnit: 'kN', momentUnit: 'kN·m',
  loadCases: [
    { name: 'Sustained', loadType: 'SUSTAINED', loads: { P: -12, Vl: 6, Vc: 4, Ml: 8, Mc: 6, Mt: 4 } },
    { name: 'Operating', loadType: 'OPERATING', loads: { P: -18, Vl: 9, Vc: 7, Ml: 14, Mc: 10, Mt: 6 } },
    { name: 'Occasional', loadType: 'OCCASIONAL', loads: { P: -20, Vl: 12, Vc: 10, Ml: 16, Mc: 13, Mt: 7 } },
  ],
};
const run = (c) => { const r = calculateWrc537Cases(c); assert.ok(r.allCalculated ?? r.cases.every((x) => x.result.ok), JSON.stringify(r.cases[0].result.reasons)); return r; };
const at = (r, i, id) => r.cases[i].result.locations.find((l) => l.id === id).result;
const items = (r, i, id) => at(r, i, id).codeCheck.items.map((x) => [x.id, Number(x.limit.toFixed(6)), x.limitText]);
const one = (c, loadType) => run({ ...c, loadCases: [{ name: 'One', loadType, loads: c.loads }] });
const same = (a, b, what) => assert.equal(JSON.stringify(a), JSON.stringify(b), what);

const now = run(CASE_1A);
check('L1 the limits at the pad\'s edge, by hand, and case 1A\'s verdicts', () => {
  assert.deepEqual(items(now, 0, 'PAD_EDGE'), [['PM', 138, 'S'], ['PL', 207, '1.5 S'], ['PLPBQ', 414, 'SPS = 3 S']]);
  assert.deepEqual(items(now, 2, 'PAD_EDGE'), [['PM', 165.6, '1.2 × S'], ['PL', 248.4, '1.2 × 1.5 S'], ['PLPBQ', 414, 'SPS = 3 S']], 'k does not raise S_PS');
  for (const [i, words] of [[0, 'sustained'], [2, 'occasional']]) {
    const r = at(now, i, 'PAD_EDGE'); const total = r.codeCheck.items[2];
    assert.equal(total.label, `PL + Pb + Q, total (${words}, pad edge: ASME secondary limit)`);
    assert.equal(total.value, r.governing.stressIntensity); assert.equal(total.ratio, r.governing.stressIntensity / 414);
  }
  const verdicts = now.cases.map((c) => [c.result.codeCheck.pass, Number(c.result.codeCheck.worst.ratio.toFixed(2)), c.result.codeCheck.worst.locationId]);
  // Before, held to 1.5 S (times k): 0.89 passing, 0.62 passing, 1.23 failing, each at the pad's edge.
  assert.deepEqual(verdicts, [[true, 0.62, 'JUNCTION'], [true, 0.62, 'PAD_EDGE'], [true, 0.89, 'JUNCTION']]);
  assert.deepEqual([0, 1, 2].map((i) => Number(at(now, i, 'PAD_EDGE').governing.stressIntensity.toFixed(1))), [183.4, 255.5, 304.8], 'the review\'s stresses');
});

check('L2 nothing else moves', () => {
  const own = run({ ...CASE_1A, padEdgeLimits: 'APP' });
  for (const i of [0, 1, 2]) for (const id of ['JUNCTION', 'PAD_EDGE']) {
    same(at(now, i, id).rows, at(own, i, id).rows, `${id}: the stresses`);
    if (id === 'JUNCTION' || i === 1) same(at(now, i, id).codeCheck, at(own, i, id).codeCheck, `${id} ${i}: the check`);
  }
  assert.deepEqual(items(now, 0, 'JUNCTION').at(-1), ['PLPB', 207, '1.5 S']); assert.deepEqual(items(own, 0, 'PAD_EDGE').at(-1), ['PLPB', 207, '1.5 S']);
  const untyped = (c) => run({ ...c, loadCases: c.loadCases.map(({ name, loads }) => ({ name, loads })) });
  same(untyped(CASE_1A).cases.map((c) => c.result.codeCheck), untyped({ ...CASE_1A, padEdgeLimits: 'APP' }).cases.map((c) => c.result.codeCheck), 'no load type');
  const bare = run({ ...CASE_1A, padOutsideDiameter: '', padThickness: '' }); assert.deepEqual(items(bare, 0, 'ATTACHMENT').at(-1), ['PLPB', 207, '1.5 S'], 'a nozzle without a pad');
  const primary = run({ ...CASE_1A, bendingClass: 'PB' }); assert.deepEqual([items(primary, 0, 'PAD_EDGE').at(-1), items(primary, 2, 'PAD_EDGE').at(-1)], [['PLPB', 207, '1.5 S'], ['PLPB', 248.4, '1.2 × 1.5 S']], 'load bending set primary');
});

check('L3 an S_PS typed', () => {
  const typed = run({ ...CASE_1A, allowableSps: 200 });
  for (const i of [0, 2]) assert.deepEqual(items(typed, i, 'PAD_EDGE').at(-1), ['PLPBQ', 200, 'SPS']);
  assert.ok(at(typed, 2, 'PAD_EDGE').codeCheck.items[2].ratio > 304 / 248.4, 'stricter than before where S_PS is under 1.5 S');
});

check('L4 a lug\'s pad, a trunnion\'s and a sphere\'s', () => {
  const lug = { ...DEFAULT_CASE, ...EXAMPLE_CASES.LUG_200X100, padLength: 300, padWidth: 180, padThickness: 10, allowableS: S };
  const trunnion = { ...DEFAULT_CASE, ...EXAMPLE_CASES.TRUNNION_10IN, padOutsideDiameter: 330, padThickness: 8, allowableS: S };
  const sphere = { ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE, allowableS: S, padThickness: 10 }; sphere.padOutsideDiameter = 1.5 * sphere.attachmentOutsideDiameter;
  for (const [name, c] of Object.entries({ lug, trunnion, sphere })) {
    assert.deepEqual(items(one({ ...c, occasionalFactor: k }, 'OCCASIONAL'), 0, 'PAD_EDGE').map((x) => x[1]), [k * S, k * 1.5 * S, 3 * S].map((v) => Number(v.toFixed(6))), name);
    assert.equal(items(one(c, 'SUSTAINED'), 0, 'JUNCTION').at(-1)[0], 'PLPB', `${name}, at the attachment`);
  }
});

check('L5 the shell FE\'s categories; the shoe tab and the modeller', () => {
  const g = at(now, 0, 'PAD_EDGE').geometry; // an FE result made up of eight points: 100 in bending round the shell, 40 as membrane
  const result = { geometry: { meanRadius: g.Rm, thickness: g.T }, rows: ['A', 'B', 'C', 'D'].flatMap((p) => [['u', 1], ['l', -1]].map(([f, s]) => ({ location: p + f, feCircumferential: 40 + 200 * s, feLongitudinal: 10, feShear: 5, fe: 0 }))) };
  const of = (more, id = 'PAD_EDGE') => nozzleCategories({ input: { ...CASE_1A, ...more }, reference: { feLocation: { id } }, result });
  for (const [loadType, i] of [['SUSTAINED', 0], ['OPERATING', 1], ['OCCASIONAL', 2]]) {
    assert.deepEqual(of({ loadType }).items.map((x) => [x.id, Number(x.limit.toFixed(6))]), items(now, i, 'PAD_EDGE').map((x) => x.slice(0, 2)), `${loadType}: as the code check`);
  }
  assert.match(of({ loadType: 'OCCASIONAL' }).rule, /secondary \(Q\), as the row has it, for an occasional load too; the factor k does not raise its limit/u);
  assert.equal(of({ loadType: 'SUSTAINED' }, 'ATTACHMENT').items.at(-1).id, 'PLPB'); assert.equal(of({ loadType: 'SUSTAINED', bendingClass: 'PB' }).items.at(-1).id, 'PLPB');
  assert.equal(of(limitsAsCase({ loadType: 'SUSTAINED', allowableS: S })).items.at(-1).id, 'PLPB', 'the modeller');
  const html = categoriesHtml(of({ loadType: 'SUSTAINED' })); assert.match(html, /near nozzle or other opening/u); assert.match(html, /not yet checked against the printed table/u);
  const shoe = shoeWrcCheck({ pipe: { outsideDiameter: 610, wall: 20 }, pad: { length: 260, width: 180, thickness: 10 }, plates: [{ kind: 'web', x: 0, y: 0, length: 200, thickness: 100 }], height: 100, loads: { W: 10000, WL: 0, WC: 0 }, allowable: S, loadType: 'SUSTAINED' }).result;
  assert.ok(shoe.ok, JSON.stringify(shoe.reasons)); assert.equal(shoe.locations.find((l) => l.id === 'PAD_EDGE').result.codeCheck.items.at(-1).id, 'PLPB', 'the shoe tab');
});

check('L6 the source and the caution, where they apply', () => {
  assert.match(WRC_PAD_EDGE_TEXT, /ASME VIII-2, 2025 edition, Part 5, Table 5\.6/u); assert.match(WRC_PAD_EDGE_TEXT, /by analogy; not yet compared with the printed table/u);
  const html = (c) => buildWrcReportHtml(run(c), { generatedAt: new Date('2026-12-28T00:00:00Z') }); const times = (text, part) => text.split(part).length - 1;
  assert.equal(times(html(CASE_1A), 'At the pad edge a sustained or occasional case'), 2, 'the sustained and the occasional case'); assert.equal(times(html(CASE_1A), WRC_PAD_EDGE_CAUTION), 2);
  assert.equal(times(html({ ...CASE_1A, bendingClass: 'PB' }), 'At the pad edge a sustained'), 0); assert.equal(times(html({ ...CASE_1A, padOutsideDiameter: '', padThickness: '' }), 'At the pad edge a sustained'), 0);
  // The caution's figures are those of the record's last run (tools/calculix/solid/README.md, section 7).
  const readme = readFileSync(new URL('../tools/calculix/solid/README.md', import.meta.url), 'utf8');
  const [, share, most] = WRC_PAD_EDGE_CAUTION.match(/up to (\d+) % .* up to ([\d.]+) times/u); assert.ok(readme.includes(`up to ${share} % of the mixes`) && readme.includes(`up to ${most} times`), 'the README has the same figures');
});

check('L7 a saved vessel', () => {
  const file = JSON.parse(JSON.stringify(vesselFile(vesselFromCase(CASE_1A)))); assert.ok(!/padEdgeLimits|atPadEdge/u.test(JSON.stringify(file)));
  const opened = run(caseFor(vesselFromFile(file), 0));
  assert.deepEqual(opened.cases.map((c) => [c.result.codeCheck.pass, c.result.codeCheck.worst.ratio]), now.cases.map((c) => [c.result.codeCheck.pass, c.result.codeCheck.worst.ratio]));
});

console.log(`wrc pad edge limits: ${passed} checks passed`);
