/**
 * The occasional factor k on the WRC 537 tab: 1 unless another is typed (the owner's choice of 2026-12-29; docs/STRESS-CATEGORIES.md, section 9).
 *
 *  K1 Blank, missing and the starting case: k = 1. S and 1.5·S are not raised for a cylinder, a sphere, the nozzle's own wall, the shear and
 *     the shell FE's categories. The limits are written out here by hand.
 *  K2 A typed 1.2 gives what it gave: the review's case 1A, as recorded before the change.
 *  K3 Which verdicts change: the record's table, worked out again. A pass turns into a fail only where a limit of S or 1.5·S governs at over
 *     1/1.2 of it; S_PS and every other load type stay.
 *  K4 A saved case keeps the 1.2 it holds, and its input line says the app may have filled it in. A file from before k existed takes 1.
 *  K5 The record says what a k above 1 does, for an occasional case only.
 *  K6 The shoe tab's second opinion does not move.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases } from '../src/app/wrc/wrc-calc.js';
import { occasionalFactorNote } from '../src/app/wrc/wrc-load-types.js';
import { wrcFieldStates } from '../src/app/wrc/wrc-inputs.js';
import { caseFor, vesselFile, vesselFromCase, vesselFromFile } from '../src/app/wrc/vessel-model.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { nozzleCategories } from '../src/app/stress-categories/nozzle-categories.js';
import { shoeWrcCheck } from '../src/app/shoe/shoe-wrc.js';

let passed = 0; const check = (name, run) => { run(); passed += 1; console.log(`  ok  ${name}`); };
const S = 138;
const occasional = (f = 1) => ({ P: -20 * f, Vl: 12 * f, Vc: 10 * f, Ml: 16 * f, Mc: 13 * f, Mt: 7 * f });
const { occasionalFactor: ignored, ...START } = DEFAULT_CASE;
const CASE_1A = { // docs/WRC-TAB1-REVIEW.md, with no k in it
  ...START, shellOutsideDiameter: 1219, shellThickness: 16, corrosionAllowance: 3, cylinderLength: 6000, attachmentStation: 2000, attachmentOutsideDiameter: 219.1, attachmentThickness: 8.18,
  padOutsideDiameter: 380, padThickness: 10, designPressure: 1.5, allowableS: S, forceUnit: 'kN', momentUnit: 'kN·m',
};
const CASE_1B = { ...CASE_1A, attachmentOutsideDiameter: 273.05, attachmentThickness: 9.27, attachmentStation: 2500, padOutsideDiameter: '', padThickness: '' };
const CORRODED = { ...CASE_1A, nozzleAllowable: S, attachmentCorrosion: 3 };
const run = (c, loads = occasional(), loadType = 'OCCASIONAL') => { const r = calculateWrc537Cases({ ...c, loadCases: [{ name: 'One', loadType, loads }] }); assert.ok(r.cases[0].result.ok, JSON.stringify(r.cases[0].result.reasons)); return r; };
const limits = (r, i = 0) => r.cases[0].result.locations[i].result.codeCheck.items.map((x) => Number(x.limit.toFixed(6)));
const verdict = (r) => { const cc = r.cases[0].result.codeCheck; return `${cc.pass ? 'passes' : 'fails'}, ${cc.worst.ratio.toFixed(2)}`; };

check('K1 blank, missing and the starting case take 1', () => {
  assert.equal(DEFAULT_CASE.occasionalFactor, 1);
  for (const more of [{}, { occasionalFactor: '' }, { occasionalFactor: null }, { occasionalFactor: 1 }]) {
    const r = run({ ...CORRODED, ...more, shearCheck: 'ON' });
    assert.deepEqual([limits(r, 0), limits(r, 1)], [[138, 207, 207, 82.8], [138, 207, 414, 82.8]], JSON.stringify(more));
    assert.equal(r.cases[0].result.nozzleWall.item.limit, 138, 'the nozzle\'s own wall');
  }
  const sphere = { ...START, ...EXAMPLE_CASES.SPHERE_NOZZLE, allowableS: 120 };
  assert.deepEqual(limits(run(sphere, EXAMPLE_CASES.SPHERE_NOZZLE.loads)), [120, 180, 180], 'a sphere');
  const g = run(CASE_1A).cases[0].result.locations[1].result.geometry;
  const result = { geometry: { meanRadius: g.Rm, thickness: g.T }, rows: ['A', 'B', 'C', 'D'].flatMap((p) => ['u', 'l'].map((f) => ({ location: p + f, feCircumferential: 40, feLongitudinal: 10, feShear: 5, fe: 0 }))) };
  const fe = (more) => nozzleCategories({ input: { ...CASE_1A, loadType: 'OCCASIONAL', ...more }, reference: { feLocation: { id: 'PAD_EDGE' } }, result }).items.map((x) => Number(x.limit.toFixed(6)));
  assert.deepEqual([fe({}), fe({ occasionalFactor: 1.2 })], [[138, 207, 414], [165.6, 248.4, 414]], 'the shell FE\'s categories');
});

check('K2 a typed 1.2 as before', () => {
  const r = run({ ...CASE_1A, occasionalFactor: 1.2 });
  assert.deepEqual([limits(r, 0), limits(r, 1)], [[165.6, 248.4, 248.4], [165.6, 248.4, 414]]);
  assert.equal(verdict(r), 'passes, 0.89');
  assert.deepEqual(r.cases[0].result.locations.map((l) => l.result.rows), run(CASE_1A).cases[0].result.locations.map((l) => l.result.rows), 'no stress moves');
});

check('K3 the verdicts that change, as the record lists them', () => {
  const CASES = {
    '1A': [CASE_1A, 1], '1A, the nozzle\'s own wall checked with 3 mm of corrosion': [CORRODED, 1], '1A, load bending set primary': [{ ...CASE_1A, bendingClass: 'PB' }, 1],
    '1A × 0.9': [CASE_1A, 0.9], '1A × 1.2': [CASE_1A, 1.2], '1A × 1.5': [CASE_1A, 1.5], '1B': [CASE_1B, 1.2],
  };
  const doc = readFileSync(new URL('../docs/STRESS-CATEGORIES.md', import.meta.url), 'utf8').replace(/\*\*/gu, '');
  for (const [name, [c, f]] of Object.entries(CASES)) {
    const [before, now] = [1.2, ''].map((occasionalFactor) => verdict(run({ ...c, occasionalFactor }, occasional(f))));
    assert.ok(doc.includes(`| ${name}, occasional | ${before} | ${now} |`), `the record has | ${name}, occasional | ${before} | ${now} |`);
  }
  // Where it turns: just under and just over 1/1.2 of the limit with 1.2, found by the loads.
  let [low, high] = [0.5, 1]; for (let i = 0; i < 40; i += 1) { const mid = (low + high) / 2; if (run(CASE_1A, occasional(mid)).cases[0].result.codeCheck.pass) low = mid; else high = mid; }
  const at = run({ ...CASE_1A, occasionalFactor: 1.2 }, occasional(low)).cases[0].result.codeCheck.worst.ratio; assert.ok(Math.abs(at - 1 / 1.2) < 1e-9, `turns at ${at}`);
  for (const type of ['', 'SUSTAINED', 'OPERATING']) assert.deepEqual(...[{}, { occasionalFactor: 1.2 }].map((more) => run({ ...CASE_1A, ...more }, occasional(), type).cases[0].result.locations.map((l) => l.result.codeCheck.items)), `${type || 'no type'}: k is not used`);
});

check('K4 saved cases', () => {
  const open = (c) => caseFor(vesselFromFile(JSON.parse(JSON.stringify(vesselFile(vesselFromCase(c))))), 0);
  assert.equal(open({ ...CASE_1A, occasionalFactor: 1.2 }).occasionalFactor, 1.2, 'kept');
  assert.equal(open(CASE_1A).occasionalFactor, 1, 'a file with no k');
  const line = (occasionalFactor) => wrcFieldStates(open({ ...CASE_1A, occasionalFactor })).occasionalFactor.text;
  assert.equal(line(1.2), 'Source: Typed, or filled in by the app before 29 December 2026');
  assert.equal(line(1.15), 'Source: Typed'); assert.match(line(1), /^Source: Example/u); assert.equal(line(''), 'Blank: 1 is used');
});

check('K5 what the record says', () => {
  const html = (more, type) => buildWrcReportHtml(run({ ...CASE_1A, ...more }, occasional(), type), { generatedAt: new Date('2026-12-29T00:00:00Z') });
  const words = occasionalFactorNote('OCCASIONAL', 1.2);
  for (const part of [/^k = 1\.2 raises the limits on S and 1\.5S of this occasional case by 20 %\./u, /VIII-1 UG-23\(d\) allows 1\.2/u, /VIII-2 takes 1, by a published description/u, /Table 5\.3 is not yet compared with print/u, /filled in 1\.2 until 29 December 2026/u]) assert.match(words, part);
  assert.ok(html({ occasionalFactor: 1.2 }).includes(words)); assert.match(html({ occasionalFactor: 1.2 }), /<td>k<\/td><td class="n">1\.20/u);
  for (const text of [html({}), html({ occasionalFactor: 1 }), html({ occasionalFactor: 1.2 }, 'SUSTAINED')]) assert.ok(!text.includes('raises the limits on S'));
  assert.equal(occasionalFactorNote('SUSTAINED', 1.2), ''); assert.equal(occasionalFactorNote('OCCASIONAL', 1), '');
  assert.match(html({}), /<td>k<\/td><td class="n">1\.00/u); assert.match(occasionalFactorNote('OCCASIONAL', 1.33), /by 33 %/u);
});

check('K6 the shoe tab', () => {
  const shoe = { pipe: { outsideDiameter: 610, wall: 20 }, plates: [{ kind: 'web', x: 0, y: 0, length: 200, thickness: 100 }], height: 100, loads: { W: 10000, WL: 0, WC: 0 }, allowable: S, loadType: 'OCCASIONAL' };
  const { result } = shoeWrcCheck(shoe); assert.ok(result.ok, JSON.stringify(result.reasons));
  assert.deepEqual(result.locations[0].result.codeCheck.items.map((x) => Number(x.limit.toFixed(6))), [165.6, 248.4, 248.4]);
});

console.log(`wrc occasional factor: ${passed} checks passed`);
