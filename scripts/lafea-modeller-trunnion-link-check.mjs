/**
 * Roadmap 2.1, "Open in modeller" for the Pipe trunnion tab (trunnions WRC 537 often cannot cover): exact both ways,
 * and solved by that tab's own FE. The page itself runs in e2e/lafea-modeller-trunnion-link.spec.js.
 *
 *  1. Tab → modeller → tab changes nothing: solid and tube, with and without a pad, five pipes, odd decimals; the model
 *     evaluates cleanly, its trunnion stands `arm` above the pipe's surface, and nothing is listed as changed.
 *  2. A pad that would reach the side of the pipe is not drawn, says so, and stays on the tab.
 *  3. An edit in the modeller is the same trunnion on the tab, listed in plain words; loads, allowables, tolerances and
 *     the weld never change.
 *  4. Refusals in plain words: no trunnion, not a straight pipe, inclined, not round any more, a pad off the trunnion.
 *  5. The modeller's FE input is the tab's, and so is every number solved from it (1e-9 relative; they are equal), on
 *     trunnions WRC 537 refuses and one it covers, γ = 5 included.
 *  6. A blank input on the tab is named, never filled in; a trunnion past the FE's own limit is refused with its reason.
 *  7. Back on the tab: what changed is told once, with the case before (sending itself is in the browser test).
 */
import assert from 'node:assert/strict';
import { createDocument, createEvaluator } from '../src/app/modeller/document.js';
import { operations } from '../src/app/modeller/analytic-operations.js';
import { mergeTrunnion, readTrunnion, trunnionChanges, trunnionModel, trunnionIds } from '../src/app/modeller/trunnion-link.js';
import { trunnionFePlan, trunnionFeView } from '../src/app/modeller/trunnion-link-fe.js';
import { trunnionConvergence } from '../src/app/convergence/trunnion-series.js';
import { MODELLER_SAMPLES } from '../src/app/modeller/samples.js';
import { SUBVIEW_KEY, arrivalKey, takeArrival } from '../src/app/modeller/tab-arrival.js';
import { TRUNNION_CASE_KEY } from '../src/app/trunnion/trunnion-lazy.js';
import { DEFAULT_TRUNNION_CASE, normalizeTrunnionCase, runTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { feTrunnionInput, trunnionFeComparison } from '../src/app/trunnion/trunnion-compare.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';

const engine = createEvaluator(operations);
const make = (pipe, trunnion, pad, rest = {}) => normalizeTrunnionCase({ pipe: { outsideDiameter: pipe[0], wall: pipe[1] }, trunnion: { outsideDiameter: trunnion[0], wall: trunnion[1], arm: trunnion[2] }, pad: pad ? { on: true, width: pad[0], thickness: pad[1] } : { on: false }, ...rest });
const edit = (features, id, params) => features.map((f) => (f.id === id ? { ...f, params: { ...f.params, ...params } } : f));
const back = (c, features = trunnionModel(c).features) => mergeTrunnion(c, readTrunnion(features));

// 1. Tab → modeller → tab.
let drawn = 0;
let trips = 0;
for (const [od, wall] of [[114.3, 6.02], [228.7, 35.2], [273.05, 9.27], [609.6, 9.53], [1219.2, 12.7]]) {
  for (const share of [0.2, 0.505, 0.8, 0.97]) {
    for (const tw of [0, 5.123]) {
      for (const pad of [null, [0.1 * od + 0.123456789, wall], [0.77, 1.1]]) {
        const arm = 0.7 * od + 1 / 3;
        const c = make([od, wall], [share * od, tw, arm], pad);
        const m = trunnionModel(c);
        const name = `${od} × ${wall}, trunnion ${share}, wall ${tw}, pad ${pad}`;
        const e = engine.evaluate(createDocument(m.features, 0));
        assert.deepEqual([...e.diagnostics], [], `${name}: evaluates cleanly`);
        const f = new Map(m.features.map((x) => [x.id, x]));
        assert.deepEqual(f.get('pipe-section').params, { outerRadius: od / 2, thickness: wall }, `${name}: the tab's nominal pipe`);
        const length = (tw ? f.get('trunnion-path') : f.get('trunnion-solid')).params.length;
        const { offset, station, inclination } = f.get('trunnion-placed').params;
        assert.ok(Math.abs(length + offset - arm) < 1e-9 && inclination === 0 && station === 0.5, `${name}: reaches the load point`);
        const r = (share * od) / 2;
        assert.ok(-offset > od / 2 - Math.sqrt((od / 2) ** 2 - r ** 2), `${name}: its foot is below the pipe's curve all round`);
        assert.equal(m.padDrawn, !!pad && r + pad[0] < od / 2, `${name}: the pad is drawn where it can be`);
        assert.equal(f.has('trunnion-reinforcement'), m.padDrawn);
        assert.deepEqual(back(c), c, `${name}: the round trip is exact`);
        assert.deepEqual(trunnionChanges(c, back(c)), [], `${name}: nothing listed`);
        drawn += m.padDrawn ? 1 : 0;
        trips += 1;
      }
    }
  }
}
assert.ok(drawn > 20, `enough drawn pads tried (${drawn})`);

// 2. The tab's own example: its pad reaches the side of the pipe.
const wide = normalizeTrunnionCase(DEFAULT_TRUNNION_CASE);
assert.equal(trunnionModel(wide).padDrawn, false);
assert.equal(readTrunnion(trunnionModel(wide).features).pad, undefined, 'the model does not speak for a pad it does not draw');
assert.deepEqual(back(wide), wide, 'the pad stays on the tab');

// 3. Edits.
const base = make([323.9, 9.53], [219.1, 8.18, 300], [40, 9.53], { loads: { FA: 1, FL: 2, FC: 3, ML: 4, MC: 5, MT: 6 }, design: { pressure: 1.5, Sh: 100, factor: 1.2, cap: false, thermal: true }, weld: { leg: 6, normal: 90, shear: 60, equivalent: 90 } });
const model = trunnionModel(base).features;
let e = edit(model, 'pipe-section', { outerRadius: 170, thickness: 10 });
e = edit(e, 'trunnion-section', { outerRadius: 100, thickness: 7 });
e = edit(e, 'trunnion-path', { length: model.find((f) => f.id === 'trunnion-path').params.length + 25 });
e = edit(e, 'trunnion-pad-section', { outerRadius: 145, thickness: 45 });
e = edit(e, 'trunnion-reinforcement', { bandThickness: 12 });
const edited = back(base, e);
assert.deepEqual(edited, { ...base, pipe: { ...base.pipe, outsideDiameter: 340, wall: 10 }, trunnion: { ...base.trunnion, outsideDiameter: 200, wall: 7, arm: 325 }, pad: { ...base.pad, on: true, width: 45, thickness: 12 } }, 'the edit, and only the edit');
assert.deepEqual(trunnionChanges(base, edited).map((r) => `${r.what}: ${r.was} → ${r.now}`), [
  'Pipe outside diameter, mm: 323.9 → 340', 'Pipe wall, mm: 9.53 → 10', 'Trunnion outside diameter, mm: 219.1 → 200', 'Trunnion wall, mm: 8.18 → 7',
  'Length to the load, mm: 300 → 325', 'Pad width, mm: 40 → 45', 'Pad thickness, mm: 9.53 → 12']);
const noPad = back(base, model.filter((f) => !/pad|reinforcement/u.test(f.id)));
assert.deepEqual(noPad, { ...base, pad: { ...base.pad, on: false } }, 'a pad taken away in the modeller is off on the tab');
assert.deepEqual(trunnionIds(MODELLER_SAMPLES[1].features()), [], 'a nozzle with its bore is not a trunnion');
// A trunnion not made by this link goes to the tab too: the sample's, under its own names.
const sample = MODELLER_SAMPLES[0].features();
assert.deepEqual(trunnionIds(sample), ['trunnion']);
assert.deepEqual(readTrunnion(sample, 'trunnion'), { outsideDiameter: 220, wall: 20, trunnion: { outsideDiameter: 50, wall: 0, arm: 60 }, pad: null });

// 4. Refusals.
const refuses = (features, pattern) => assert.throws(() => readTrunnion(features), pattern);
refuses([], /no round trunnion "trunnion-attachment"/u);
refuses(edit(model, 'trunnion-placed', { inclination: 10 }), /inclined 10°/u);
refuses(edit(model, 'trunnion-placed', { offset: -5000 }), /does not reach out of the pipe/u);
refuses(edit(model, 'trunnion-pad-position', { station: 0.4 }), /not centred on the trunnion/u);
refuses(model.map((f) => (f.id === 'trunnion-attachment' ? { ...f, params: {} } : f.id === 'trunnion-reinforcement' ? { ...f, id: 'other-pad' } : f)), /possible pad; choose its owner/u);
refuses(edit(model, 'trunnion-pad-section', { thickness: 30 }), /does not start at the trunnion/u);
refuses(model.map((f) => (f.id === 'pipe-path' ? { ...f, op: 'arc-path' } : f)), /not on a straight pipe/u);
refuses(model.map((f) => (f.id === 'trunnion-tube' ? { ...f, op: 'solid-box' } : f)), /no round trunnion/u);
for (const [c, pattern] of [
  [make([200, 100], [50, 5, 100]), /wall less than half the diameter/u], [make([200, 10], [200, 5, 100]), /smaller than the pipe/u],
  [make([200, 10], [50, 25, 100]), /wall less than half/u], [make([200, 10], [50, 5, 0]), /length to the load/u],
  [make([200, 10], [50, 5, 100], ['', 5]), /pad needs a width/u], [make(['', 10], [50, 5, 100]), /pipe needs an outside diameter/u],
]) assert.throws(() => trunnionModel(c), pattern);

// 5. The tab's own FE on the model's trunnion: the same input, so the same numbers.
const near = (a, b, where) => {
  if (typeof a === 'number') { assert.ok(Object.is(a, b) || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)), `${where}: ${a} against ${b}`); return 1; }
  if (a === null || typeof a !== 'object') { assert.equal(a, b, where); return 0; }
  assert.deepEqual(Object.keys(a), Object.keys(b), where);
  return Object.keys(a).reduce((n, k) => n + near(a[k], b[k], `${where}.${k}`), 0);
};
const loads = { FA: 5000, FL: -800, FC: 1000, ML: 300, MC: -200, MT: 100 };
const solved = [
  ['β above 0.5, a tube on a pad', make([323.9, 9.53], [219.1, 8.18, 300], [40, 9.53], { loads }), false],
  ['γ = 5, solid', make([220, 20], [50, 0, 60], null, { loads, pipe: { outsideDiameter: 220, wall: 20, corrosionAllowance: 0, millTolerance: { value: 0, unit: '%' } } }), true],
];
for (const [name, c, covered] of solved) {
  const plan = trunnionFePlan(trunnionModel(c).features, 'trunnion-attachment', c);
  assert.equal(plan.state, 'READY', name);
  assert.deepEqual(plan.input, feTrunnionInput(c), `${name}: the tab's own FE input`);
  const mine = solveTrunnionFe(plan.input, { level: 0 });
  const tab = solveTrunnionFe(feTrunnionInput(c), { level: 0 });
  assert.ok(near(mine.cases, tab.cases, name) > 100, `${name}: numbers compared`);
  const view = trunnionFeView(plan.case, [mine]);
  const own = trunnionFeComparison(c, runTrunnionCase(c).kellogg, [tab]);
  assert.deepEqual(view.rows.map((r) => [r.label, r.kellogg, r.fe]), own.rows.map((r) => [r.label, r.kellogg, r.fe]), `${name}: the tab's rows`);
  const k = runTrunnionCase(c).kellogg;
  assert.deepEqual(view.rows.map((r) => r.utilisation), k.places.flatMap((p) => [p.ratioSL, p.ratioSC]), `${name}: Kellogg's own ratios`);
  assert.equal(view.wrc.ok, covered, `${name}: WRC 537 ${covered ? 'covers' : 'refuses'} it`);
}
// The mesh shown and the verdicts are the tab's too (roadmap 1.1): three made-up meshes, each number moving by its own share.
{
  const c = solved[0][1];
  const one = solveTrunnionFe(feTrunnionInput(c), { level: 0 });
  let k = 0;
  const moved = (v, share) => (typeof v === 'number' ? v * (1 + share * (1 + (k++ % 7) / 7)) : Array.isArray(v) ? v.map((x) => moved(x, share)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([key, x]) => [key, moved(x, share)])) : v);
  const meshes = [[0.3, 1], [0.1, 4], [0.02, 16]].map(([share, times]) => { k = 0; return { ...one, cases: moved(one.cases, share), mesh: { ...one.mesh, unknowns: one.mesh.unknowns * times } }; });
  const view = trunnionFeView(c, meshes);
  const { kellogg } = runTrunnionCase(c);
  assert.deepEqual(view.rows.map((r) => r.fe), trunnionFeComparison(c, kellogg, [meshes[1]]).rows.map((r) => r.fe), 'the second mesh\'s numbers, as on the tab');
  assert.notDeepEqual(view.rows.map((r) => r.fe), trunnionFeComparison(c, kellogg, [meshes[2]]).rows.map((r) => r.fe), 'not the finest\'s');
  assert.deepEqual(view.study, trunnionConvergence(c, kellogg, meshes), 'the tab\'s verdicts');
  assert.equal(view.study.meshes.length, 3);
  assert.ok(view.study.items.every((item) => item.judged.verdict !== 'NOT_JUDGED'), 'every number judged');
}
const changed = make([323.9, 9.53], [219.1, 8.18, 300], [40, 9.53]);
assert.equal(trunnionFePlan(edit(trunnionModel(changed).features, 'pipe-section', { thickness: 12 }), 'trunnion-attachment', changed).input.pipeWall, 12 * 0.875 - 3, 'an edited wall reaches the FE, less the tab\'s mill tolerance and corrosion');

// 6. Blank and out of reach.
const blank = { ...base, loads: { ...base.loads, FC: '' }, design: { ...base.design, Sh: '' } };
assert.deepEqual(trunnionFePlan(model, 'trunnion-attachment', blank).reasons, ['Allowable Sh', 'FC around the pipe']);
assert.equal(trunnionFePlan(model, 'trunnion-attachment', blank).state, 'INPUT_REQUIRED');
const big = make([300, 10], [295, 5, 200]);
const bigPlan = trunnionFePlan(trunnionModel(big).features, 'trunnion-attachment', big);
assert.equal(bigPlan.state, 'NOT_AVAILABLE');
assert.match(bigPlan.reasons.join(' '), /too large for this model/u);

// 7. Back on the tab. (The modeller's page module imports a style sheet, which node cannot load: the browser test sends.)
const memory = new Map([[arrivalKey('pipe-trunnion'), JSON.stringify({ before: base, changes: trunnionChanges(base, noPad) })]]);
const storage = { getItem: (k) => memory.get(k) ?? null, removeItem: (k) => memory.delete(k) };
assert.deepEqual(takeArrival('pipe-trunnion', storage), { before: base, note: 'From the Local modeller: Pad: on → off.' });
assert.equal(takeArrival('pipe-trunnion', storage), null, 'told once');
assert.equal(SUBVIEW_KEY, 'lafea-emp-app/empirical-subview');
assert.equal(TRUNNION_CASE_KEY, 'lafea-emp-app/pipe-trunnion/case');

console.log(`Trunnion "Open in modeller": PASS (${trips} round trips exact, ${drawn} with a drawn pad; ${solved.length} trunnions solved by the tab's own FE, equal)`);
