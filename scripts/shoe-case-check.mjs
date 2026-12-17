/**
 * Decision 25, batch 3a (SHOE-B3-AC1): the pipe-shoe case as the calculator runs and saves it.
 *
 *  1. normalizeShoeCase fills defaults, drops unknown keys, keeps an owner's criteria and never changes its input.
 *  2. runShoeCase gives exactly what the engines give when called by hand: kN → N, bar → MPa (× 0.1), a case's own
 *     pressure over the design pressure, the thermal flag, no pad, the allowable a·Sc + b·Sh per kind, the weld
 *     against the shoe material's allowable, WRC 537 with the load type for sustained and occasional cases.
 *  3. The worst ratio and PASS/FAIL; problems are named and stop the run.
 *  4. The project file: the shoe section is saved and read back; a project saved before it has none; a broken one
 *     is refused with a plain reason; the vessel and plate sections are untouched.
 */
import assert from 'node:assert/strict';
import {
  CASE_KINDS, DEFAULT_SHOE_CASE, EXAMPLE_CRITERIA, KELLOGG_TOTAL_LIMIT_MPA, SHOE_CASE_SCHEMA, allowableFor, isCapped, normalizeShoeCase, runShoeCase, shoePlates,
} from '../src/app/shoe/shoe-case.js';
import { kelloggShoeCheck } from '../src/app/shoe/shoe-kellogg.js';
import { shoeOutline, shoePreset } from '../src/app/shoe/shoe-model.js';
import { shoeWeldCheck } from '../src/app/shoe/shoe-weld.js';
import { shoeWrcCheck } from '../src/app/shoe/shoe-wrc.js';
import { buildProject, readProject } from '../src/app/project/project-file.js';
import { vesselFromCase } from '../src/app/wrc/vessel-model.js';
import { DEFAULT_CASE } from '../src/app/wrc/wrc-calc.js';

const DEFAULT_VESSEL = vesselFromCase(DEFAULT_CASE);

const close = (a, b, what, rel = 1e-12) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
const clone = (v) => JSON.parse(JSON.stringify(v));

// 1. normalize.
{
  const n = normalizeShoeCase({ junk: 1, pipe: { wall: 12 }, shoe: { type: 'Z' } });
  assert.equal(n.schema, SHOE_CASE_SCHEMA); assert.equal(n.junk, undefined);
  assert.equal(n.pipe.wall, 12); assert.equal(n.pipe.outsideDiameter, DEFAULT_SHOE_CASE.pipe.outsideDiameter);
  assert.equal(n.shoe.type, DEFAULT_SHOE_CASE.shoe.type, 'an unknown arrangement falls back');
  assert.equal(n.criteria.example, true); assert.equal(n.criteria.label, EXAMPLE_CRITERIA.label);
  const mine = normalizeShoeCase({ criteria: { example: false, label: 'Mine', rules: { SUSTAINED: { a: 0, b: 2 } } } });
  assert.equal(mine.criteria.example, false); assert.equal(mine.criteria.label, 'Mine');
  assert.deepEqual(mine.criteria.rules.SUSTAINED, { a: 0, b: 2 }); assert.deepEqual(mine.criteria.rules.THERMAL, clone(EXAMPLE_CRITERIA.rules.THERMAL));
  assert.deepEqual(Object.keys(mine.criteria.rules), Object.keys(CASE_KINDS));
  // K2: a criteria set may carry a limit on every allowable (Kellogg 3810, Table B note 1); the example has none.
  assert.equal(n.criteria.cap, '', 'the example has no limit');
  assert.equal(mine.criteria.cap, '', 'no limit unless given');
  const capped = normalizeShoeCase({ criteria: { example: false, label: 'Capped', cap: 200, rules: { SUSTAINED: { a: 0, b: 2 }, HYDROTEST: { a: 1, b: 0 } } } });
  assert.equal(capped.criteria.cap, 200, 'a limit is kept');
  assert.equal(normalizeShoeCase(JSON.parse(JSON.stringify(capped))).criteria.cap, 200, 'and saved');
  const mats = { Sc: 137.9, Sh: 120 };
  assert.equal(allowableFor('SUSTAINED', capped.criteria, mats), 200, '2·Sh = 240 is held to the limit');
  assert.equal(isCapped('SUSTAINED', capped.criteria, mats), true);
  assert.equal(allowableFor('HYDROTEST', capped.criteria, mats), 137.9, 'under the limit: a·Sc + b·Sh');
  assert.equal(isCapped('HYDROTEST', capped.criteria, mats), false);
  assert.equal(allowableFor('SUSTAINED', mine.criteria, mats), 240, 'no limit: a·Sc + b·Sh');
  assert.equal(KELLOGG_TOTAL_LIMIT_MPA, 206.84, '30,000 psi');
  for (const bad of [0, -5, 'x']) {
    assert.match((runShoeCase({ ...clone(DEFAULT_SHOE_CASE), criteria: { ...capped.criteria, cap: bad } }).problems ?? []).join(' '), /most any allowable may be must be more than 0/u, `limit ${bad} refused`);
  }
  const run = runShoeCase({ ...clone(DEFAULT_SHOE_CASE), materials: { ...DEFAULT_SHOE_CASE.materials, ...mats }, criteria: capped.criteria });
  assert.ok(run.ok); assert.equal(run.cases.find((x) => x.kind === 'SUSTAINED')?.allowable ?? 200, 200, 'a run uses the limit');
  const input = clone(DEFAULT_SHOE_CASE); const before = JSON.stringify(input);
  normalizeShoeCase(input); runShoeCase(input);
  assert.equal(JSON.stringify(input), before, 'the input is never changed');
  assert.equal(normalizeShoeCase({ cases: [{ kind: 'NOPE' }] }).cases[0].kind, 'SUSTAINED');
}
// 2. The same as the engines by hand.
const job = normalizeShoeCase({
  ...clone(DEFAULT_SHOE_CASE),
  pipe: { outsideDiameter: 323.85, wall: 10.31, corrosionAllowance: 2, millTolerance: { value: 0.3, unit: 'mm' } },
  pad: { on: true, width: 340, length: 420, thickness: 10, millTolerance: { value: 12.5, unit: '%' } },
  pressure: 15,
  materials: { Sc: 138, Sh: 115, shoeS: 100 },
  shoe: { type: 'D', webLength: 280, gussetLength: 140, plateThickness: 12, height: 250, weldLeg: 8 },
  criteria: { example: false, label: 'Test', rules: { SUSTAINED: { a: 0, b: 1.5 }, THERMAL: { a: 1, b: 0.5 }, OCCASIONAL: { a: 0.5, b: 1 }, HYDROTEST: { a: 2, b: 0 }, OTHER: { a: 0, b: 1 } } },
  cases: [
    { name: 'S', kind: 'SUSTAINED', W: 30, WL: 2, WC: 1, pressure: '' },
    { name: 'T', kind: 'THERMAL', W: 30, WL: 12, WC: 6, pressure: '' },
    { name: 'H', kind: 'HYDROTEST', W: 45, WL: 0, WC: 0, pressure: 22.5 },
  ],
});
{
  const r = runShoeCase(job);
  assert.equal(r.ok, true, JSON.stringify(r.problems));
  const plates = shoePreset('D', { webLength: 280, gussetLength: 140, thickness: 12 });
  assert.deepEqual(shoePlates(job.shoe), plates);
  const outline = shoeOutline(plates);
  const pipe = { outsideDiameter: 323.85, wall: 10.31, corrosionAllowance: 2, millTolerance: { value: 0.3, unit: 'mm' } };
  const pad = { width: 340, length: 420, thickness: 10, millTolerance: { value: 12.5, unit: '%' } };
  const allow = { SUSTAINED: 1.5 * 115, THERMAL: 138 + 0.5 * 115, HYDROTEST: 2 * 138 };
  job.cases.forEach((lc, i) => {
    const got = r.cases[i];
    close(got.allowable, allow[lc.kind], `${lc.name}: allowable a·Sc + b·Sh`);
    close(allowableFor(lc.kind, job.criteria, job.materials), allow[lc.kind], `${lc.name}: allowableFor`);
    const bar = lc.pressure === '' ? 15 : lc.pressure;
    close(got.pressure, bar, `${lc.name}: its own pressure, or the design pressure`);
    const loads = { W: lc.W * 1000, WL: lc.WL * 1000, WC: lc.WC * 1000 };
    const k = kelloggShoeCheck({ pipe, pad, outline, height: 250, loads, pressure: bar / 10, allowable: allow[lc.kind], thermal: lc.kind === 'THERMAL' });
    got.kellogg.places.forEach((p, j) => { close(p.SL, k.places[j].SL, `${lc.name} ${p.id} SL`); close(p.SC, k.places[j].SC, `${lc.name} ${p.id} SC`); });
    const w = shoeWeldCheck({ plates, weldLeg: 8, height: 250, loads, allowable: 100 });
    close(got.weld.weld.longitudinal, w.weld.longitudinal, `${lc.name}: weld`); close(got.weld.section.circumferential, w.section.circumferential, `${lc.name}: section`);
    assert.equal(got.weld.pass, w.pass, `${lc.name}: the weld against the shoe material's allowable`);
    if (Number.isFinite(w.weld.maxWL)) close(got.weld.weld.maxWL, w.weld.maxWL, `${lc.name}: the largest axial load at the shoe material's allowable`);
    const wrc = shoeWrcCheck({ pipe, pad, plates, height: 250, loads, pressure: bar / 10, allowable: 115, loadType: lc.kind === 'SUSTAINED' ? 'SUSTAINED' : '' }).result;
    assert.equal(got.wrc.ok, wrc.ok, `${lc.name}: WRC 537 ok`);
    if (wrc.ok) close(got.wrc.governing.stressIntensity, wrc.governing.stressIntensity, `${lc.name}: WRC 537`);
    else assert.deepEqual(got.wrc.reasons, wrc.reasons);
    const ratios = [...k.places.flatMap((p) => [p.ratioSL, p.ratioSC]), w.weld.longitudinal / 100, w.weld.circumferential / 100, w.section.longitudinal / 100, w.section.circumferential / 100];
    close(got.worst.ratio, Math.max(...ratios), `${lc.name}: the worst ratio`);
    assert.equal(got.pass, Math.max(...ratios) <= 1);
  });
  const thermal = r.cases[1].kellogg.places[0];
  const asSustained = runShoeCase({ ...job, cases: [{ ...job.cases[1], kind: 'OTHER' }] }).cases[0].kellogg.places[0];
  assert.ok(asSustained.SC > thermal.SC, 'only a thermal case drops the 1.5 on fC');
  close(r.worst.ratio, Math.max(...r.cases.map((c) => c.worst.ratio)), 'the worst of all cases');
  assert.equal(r.pass, r.cases.every((c) => c.pass));
  const noPad = runShoeCase({ ...job, pad: { ...job.pad, on: false } });
  assert.equal(noPad.cases[0].kellogg.places.length, 1, 'no pad: one place');
}
// 3. Failing, and problems.
{
  const heavy = runShoeCase({ ...job, cases: [{ name: 'Big', kind: 'SUSTAINED', W: 500, WL: 200, WC: 200, pressure: '' }] });
  assert.equal(heavy.pass, false); assert.ok(heavy.worst.ratio > 1); assert.equal(heavy.worst.caseName, 'Big');
  const weakWeld = runShoeCase({ ...job, materials: { ...job.materials, shoeS: 5 }, shoe: { ...job.shoe, weldLeg: 2 } });
  assert.equal(weakWeld.worst.check, 'Weld', 'a small weld on a weak shoe governs');
  assert.equal(weakWeld.pass, false);
  const bad = runShoeCase({ ...job, pipe: { ...job.pipe, wall: 0 }, materials: { ...job.materials, shoeS: '' }, cases: [{ name: 'x', kind: 'SUSTAINED', W: 'a', WL: 0, WC: 0, pressure: -1 }] });
  assert.equal(bad.ok, false);
  const text = bad.problems.join(' ');
  for (const re of [/pipe wall must be more than 0/u, /shoe material's hot allowable/u, /W is not a number/u, /pressure must be 0 or more/u]) assert.match(text, re);
  assert.match(runShoeCase({ ...job, criteria: { ...job.criteria, rules: { ...job.criteria.rules, OTHER: { a: 0, b: 0 } } } }).problems.join(' '), /not both 0/u);
  const none = runShoeCase({ ...job, cases: [] });
  assert.equal(none.ok, false, 'no load case is not checked'); assert.match(String(none.problems), /at least one load case/u);
}
// 4. The project file.
{
  const project = buildProject({ vessel: clone(DEFAULT_VESSEL), plate: null, shoe: job, savedAt: new Date('2026-12-16T00:00:00Z') });
  assert.ok(project.shoe, 'the project has a shoe section'); assert.equal(project.shoe.schema, SHOE_CASE_SCHEMA);
  const read = readProject(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(read.shoe, normalizeShoeCase(job), 'saved and read back');
  assert.deepEqual(read.vessel, readProject(JSON.parse(JSON.stringify(buildProject({ vessel: clone(DEFAULT_VESSEL) })))).vessel, 'the vessel section is unchanged');
  const older = clone(project); delete older.shoe;
  assert.equal(readProject(older).shoe, null, 'a project saved before the shoe has none');
  assert.equal('shoe' in buildProject({ vessel: clone(DEFAULT_VESSEL) }), false);
  const broken = clone(project); broken.shoe.schema = 'something/else';
  assert.throws(() => readProject(broken), /pipe-shoe section cannot be read/u);
}
console.log('PASS shoe-case: normalize, the same as the engines by hand (units, pressures, thermal, pad, criteria a·Sc + b·Sh, weld allowable, WRC 537), worst and verdict, problems, the project file\'s shoe section');
