/**
 * Roadmap 2.1, "Open in modeller" for the Branch connection tab: exact both ways, and solved by that tab's own FE.
 * The page itself runs in e2e/lafea-modeller-branch-link.spec.js.
 *
 *  1. Tab → modeller → tab changes nothing: five runs, five sizes, four angles, with and without a pad, odd decimals; the
 *     model evaluates cleanly and nothing is listed as changed. Measured on the placed bodies: the branch, its bore and
 *     its pad start inside the run's bore (below the curve, short of the far wall) and come out clear of the run, on it.
 *  2. The pad is the tab's diameter along the run, at any angle. One that cannot be drawn says so and stays on the tab.
 *  3. An edit in the modeller is the same branch on the tab, listed in plain words; nothing else changes. A size from the
 *     engineering database shows as overridden there.
 *  4. Refusals in plain words, both ways.
 *  5. The modeller's FE input is the tab's, with and without a pad, and every number solved from it is equal; the
 *     equations beside it, the mesh shown and the verdicts are the tab's too.
 *  6. A blank corrosion allowance is named, never read as 0; a branch the FE cannot take is refused with its reason.
 *  7. The method router offers this FE beside a square branch's method, and to nothing else.
 *  8. Back on the tab: what changed is told once, with the case before (sending itself is in the browser test).
 */
import assert from 'node:assert/strict';
import { createDocument, createEvaluator } from '../src/app/modeller/document.js';
import { operations } from '../src/app/modeller/analytic-operations.js';
import { surfaceFrame } from '../src/app/modeller/surface-frame.js';
import { branchChanges, branchIds, branchModel, mergeBranch, readBranch } from '../src/app/modeller/branch-link.js';
import * as fe from '../src/app/modeller/branch-link-fe.js';
import { routeMethods } from '../src/app/modeller/method-router.js';
import { MODELLER_SAMPLES } from '../src/app/modeller/samples.js';
import { arrivalKey, takeArrival } from '../src/app/modeller/tab-arrival.js';
import { DEFAULT_BRANCH_CASE, branchFieldStates, normalizeBranchCase, runBranchCase } from '../src/app/branch/branch-case.js';
import { branchFeSpec } from '../src/app/branch/branch-fe-spec.js';
import { solveBranchFe } from '../src/app/branch/branch-fe.js';
import { branchConvergence } from '../src/app/convergence/branch-series.js';

const engine = createEvaluator(operations);
const evaluate = (features) => engine.evaluate(createDocument(features, 0));
const rad = (deg) => (deg * Math.PI) / 180;
const example = normalizeBranchCase(DEFAULT_BRANCH_CASE);
const make = (run, branch, angle, pad, rest = {}) => ({
  ...structuredClone(example),
  design: { ...example.design, angle },
  run: { ...example.run, outsideDiameter: run[0], wall: run[1], ...rest.run },
  branch: { ...example.branch, outsideDiameter: branch[0], wall: branch[1], ...rest.branch },
  pad: pad ? { on: true, outsideDiameter: pad[0], thickness: pad[1] } : { ...example.pad, on: false },
});
const edit = (features, id, params) => features.map((f) => (f.id === id ? { ...f, params: { ...f.params, ...params } } : f));
const back = (c, features = branchModel(c).features) => mergeBranch(c, readBranch(features));

/** Distances from the run's axis round a placed cylinder's end, `at` along it, with how far along the run each is. */
function ring(values, placed, radius, at) {
  const p = surfaceFrame(values.get('pipe'), placed.params);
  return Array.from({ length: 72 }, (_, i) => {
    const [c, s] = [radius * Math.cos(rad(5 * i)), radius * Math.sin(rad(5 * i))];
    const point = p.origin.map((o, k) => o + c * p.x[k] + s * p.y[k] + at * p.z[k]);
    return { off: Math.hypot(point[0], point[1]), along: point[2] };
  });
}

// 1 and 2. Tab → modeller → tab, and the drawn bodies measured.
let trips = 0;
let drawn = 0;
for (const [od, wall] of [[114.3, 6.02], [168.3, 3.4], [273.05, 9.27], [609.6, 9.53], [1219.2, 12.7]]) {
  for (const share of [0.2, 0.505, 0.679, 0.8, 0.97]) {
    for (const angle of [90, 60.123456789, 45, 30]) {
      for (const wide of [null, 1.4, 1.05]) {
        const d = share * od;
        const c = make([od, wall], [d, wall], angle, wide && [(wide * d) / Math.sin(rad(angle)) + 1 / 3, wall / 3]);
        const m = branchModel(c);
        const name = `${od} × ${wall}, branch ${share}, ${angle}°, pad ${wide}`;
        const { diagnostics, values } = evaluate(m.features);
        assert.deepEqual([...diagnostics], [], `${name}: evaluates cleanly`);
        const f = new Map(m.features.map((x) => [x.id, x]));
        assert.deepEqual(f.get('pipe-section').params, { outerRadius: od / 2, thickness: wall }, `${name}: the tab's nominal run`);
        const [length, runLength] = [f.get('branch-path').params.length, f.get('pipe-path').params.length];
        const padRadius = m.padDrawn ? f.get('branch-pad-section').params.outerRadius : 0;
        for (const p of ring(values, f.get('branch-bore-position'), d / 2 - wall, 0)) assert.ok(p.off <= od / 2 - wall + 1e-9, `${name}: the bore starts inside the run's own bore`);
        for (const p of ring(values, f.get('branch-placed'), Math.max(d / 2, padRadius), 0)) assert.ok(p.off < od / 2, `${name}: nothing starts above the run's surface`);
        for (const p of ring(values, f.get('branch-placed'), d / 2, length)) assert.ok(p.off > od / 2 && p.along > 0, `${name}: the branch comes out clear of the run`);
        // Where the branch (and its pad) meets the run's top line: x = ±radius on the branch's axis, at the run's surface.
        const placed = surfaceFrame(values.get('pipe'), f.get('branch-placed').params);
        const top = (radius) => { const at = (od / 2 - placed.origin[0] - radius * placed.x[0]) / placed.z[0]; return placed.origin[2] + radius * placed.x[2] + at * placed.z[2]; };
        for (const radius of [d / 2, padRadius]) assert.ok(top(-radius) > 0 && top(radius) < runLength, `${name}: on the run`);
        assert.equal(m.padDrawn, Boolean(wide) && ((wide * d) / Math.sin(rad(angle)) + 1 / 3) * Math.sin(rad(angle)) < od, `${name}: the pad is drawn where it can be`);
        if (m.padDrawn) assert.ok(Math.abs(top(padRadius) - top(-padRadius) - c.pad.outsideDiameter) < 1e-9 * od, `${name}: the pad is the tab's diameter along the run`);
        assert.equal(f.has('branch-reinforcement'), m.padDrawn);
        // At 90 degrees the lengths are the shell FE's own.
        if (angle === 90) assert.ok(Math.abs(length - od / 2 - branchFeSpec(c).branchLength) < 1e-9 && Math.abs(runLength - branchFeSpec(c).runLength) < 1e-9, `${name}: the FE's lengths`);
        assert.deepEqual(back(c), c, `${name}: the round trip is exact`);
        assert.deepEqual(branchChanges(c, back(c)), [], `${name}: nothing listed`);
        drawn += m.padDrawn ? 1 : 0;
        trips += 1;
      }
    }
  }
}
assert.ok(drawn > 100, `enough drawn pads tried (${drawn})`);
assert.deepEqual(back(example), example, 'the workbook\'s example at 45 degrees');
assert.equal(branchModel(example).padDrawn, true);
for (const [why, c] of [['reaches the side of the run', make([168.3, 3.4], [114.3, 3.05], 90, [228, 3.4])], ['no wider than the hole', make([168.3, 3.4], [114.3, 3.05], 45, [160, 3.4])]]) {
  const m = branchModel(c);
  assert.equal(m.padDrawn, false, why);
  assert.equal(readBranch(m.features).pad, undefined, 'the model does not speak for a pad it does not draw');
  assert.deepEqual(back(c, m.features), c, 'the pad stays on the tab');
}

// 3. Edits.
const base = make([323.9, 9.53], [168.3, 7.11], 90, [250, 9.53], { run: { nps: '12', schedule: '', corrosionAllowance: 1 }, branch: { nps: '6', schedule: 'B36.10M:7.11', corrosionAllowance: 1.5 } });
const model = branchModel(base).features;
assert.deepEqual(branchIds(model), ['branch-attachment']);
let e = edit(model, 'pipe-section', { outerRadius: 170, thickness: 10 });
e = edit(e, 'branch-section', { outerRadius: 80, thickness: 7 });
e = edit(e, 'branch-bore-tool', { radius: 73 });
for (const id of ['branch-placed', 'branch-bore-position', 'branch-pad-position']) e = edit(e, id, { inclination: -30, azimuth: 77, station: 0.4 });
e = edit(e, 'branch-pad-section', { outerRadius: 130, thickness: 50 });
e = edit(e, 'branch-reinforcement', { bandThickness: 12 });
e = edit(e, 'branch-path', { length: 900 });
const edited = back(base, e);
const alongRun = edited.pad.outsideDiameter;
assert.ok(Math.abs(alongRun - 260 / Math.sin(rad(60))) < 1e-9, 'the pad along the run, at the new angle');
assert.deepEqual(edited, { ...base, design: { ...base.design, angle: 60 }, run: { ...base.run, outsideDiameter: 340, wall: 10 }, branch: { ...base.branch, outsideDiameter: 160, wall: 7 }, pad: { on: true, outsideDiameter: alongRun, thickness: 12 } }, 'the edit, and only the edit');
assert.deepEqual(branchChanges(base, edited).map((r) => `${r.what}: ${r.was} → ${r.now}`), [
  'Run outside diameter, mm: 323.9 → 340', 'Run wall, mm: 9.53 → 10', 'Branch outside diameter, mm: 168.3 → 160', 'Branch wall, mm: 7.11 → 7',
  'Angle between branch and run, degrees: 90 → 60', `Pad outside diameter, mm: 250 → ${alongRun}`, 'Pad thickness, mm: 9.53 → 12']);
assert.equal(branchFieldStates(base)['branch.wall'].state, 'database');
assert.equal(branchFieldStates(edited)['branch.wall'].state, 'override', 'a database wall changed here is marked on the tab');
const noPad = back(base, model.filter((f) => !/pad|reinforcement/u.test(f.id)));
assert.deepEqual(noPad, { ...base, pad: { ...base.pad, on: false } }, 'a pad taken away in the modeller is off on the tab');
// A nozzle not made by this link goes to the tab too; a trunnion, which has no hole, does not.
assert.deepEqual(branchIds(MODELLER_SAMPLES[0].features()), [], 'a trunnion is not a branch');
const sample = MODELLER_SAMPLES[1].features();
assert.equal(branchIds(sample).length, 1, 'the sample nozzle is');
assert.equal(readBranch(sample, branchIds(sample)[0]).angle, 90);

// 4. Refusals.
const refuses = (features, pattern) => assert.throws(() => readBranch(features), pattern);
refuses([], /no branch "branch-attachment" with its bore/u);
refuses(edit(model, 'branch-bore-tool', { radius: 60 }), /not the branch's own bore/u);
refuses(edit(model, 'branch-bore-position', { station: 0.3 }), /not centred on the branch/u);
refuses(edit(model, 'branch-pad-position', { inclination: 10 }), /pad \(branch-pad-position\) is not centred/u);
refuses(edit(model, 'branch-pad-section', { thickness: 30 }), /does not start at the branch/u);
refuses(edit(model, 'branch-path', { length: 100 }), /does not reach out of the run/u);
refuses(edit(model, 'branch-bore-position', { offset: -5 }), /does not go through the run's wall/u);
refuses(model.map((f) => (f.id === 'pipe-path' ? { ...f, op: 'arc-path' } : f)), /not on a straight pipe/u);
refuses(model.map((f) => (f.id === 'branch-attachment' ? { ...f, params: {} } : f.id === 'branch-reinforcement' ? { ...f, id: 'other-pad' } : f)), /possible pad; choose its owner/u);
for (const [c, pattern] of [
  [make([200, 100], [50, 5], 90), /run needs an outside diameter and a wall/u], [make(['', 10], [50, 5], 90), /run needs an outside diameter/u],
  [make([200, 10], [50, 25], 90), /branch needs an outside diameter and a wall/u], [make([200, 10], [50, ''], 90), /branch needs/u],
  [make([200, 10], [200, 10], 90), /equal-size tee/u], [make([200, 30], [150, 2], 90), /bore is wider than the run's/u],
  [make([200, 10], [50, 5], ''), /angle/u], [make([200, 10], [50, 5], 95), /angle/u], [make([200, 10], [50, 5], 90, ['', 5]), /pad needs a diameter/u],
]) assert.throws(() => branchModel(c), pattern);

// 5. The tab's own FE on the model's branch: the same input, so the same numbers.
const solved = [base, make([219.1, 8.18], [60.3, 3.91], 90, null)];
const meshes = [];
for (const c of solved) {
  const m = branchModel(c);
  const plan = fe.plan(m.features, m.attachment, c);
  assert.equal(plan.state, 'READY');
  assert.equal(plan.padFromTab, false);
  assert.deepEqual(plan.message, { spec: branchFeSpec(c) }, 'the tab\'s own FE input');
  // The second is also solved from the tab's side (the solver takes about 5 s a branch).
  const mine = solveBranchFe(plan.message.spec, { level: 0 });
  const tab = c === base ? mine : solveBranchFe(branchFeSpec(c), { level: 0 });
  for (const key of ['k', 'C', 'i']) assert.deepEqual(mine.branch[key], tab.branch[key], `the same ${key}`);
  meshes.push(mine);
  const view = fe.view(plan.case, [mine]);
  const hand = runBranchCase(c);
  assert.deepEqual(view.reinforcement, hand.reinforcement, 'the tab\'s reinforcement check');
  assert.deepEqual(view.rows.map((r) => [r.k, r.C, r.i, r.epriK, r.epriI, r.d300I]), [
    ['inPlane', hand.d300.inPlane], ['outOfPlane', hand.d300.outOfPlane], ['torsion', undefined],
  ].map(([key, d300]) => [tab.branch.k[key], tab.branch.C[key], tab.branch.i[key], hand.epri.k[key], hand.epri.i.branch[key], d300]), 'each number in its own place');
}
{
  // The mesh shown and the verdicts are the tab's (roadmap 1.1): three made-up meshes, each number moving by its share.
  const one = meshes[0];
  const moved = (o, share) => Object.fromEntries(Object.entries(o).map(([key, v]) => [key, v * (1 + share)]));
  const three = [[0.3, 1], [0.1, 4], [0.02, 16]].map(([share, times]) => ({ ...one, branch: { ...one.branch, k: moved(one.branch.k, share), C: moved(one.branch.C, share), i: moved(one.branch.i, share) }, mesh: { ...one.mesh, unknowns: one.mesh.unknowns * times } }));
  const view = fe.view(base, three);
  assert.deepEqual(view.rows.map((r) => r.k), Object.values(three[1].branch.k), 'the second mesh\'s numbers, as on the tab');
  assert.deepEqual(view.study, branchConvergence(three), 'the tab\'s verdicts');
  assert.equal(view.study.meshes.length, 3);
}
assert.equal(fe.plan(edit(model, 'pipe-section', { thickness: 12 }), 'branch-attachment', base).message.spec.runWall, 11, 'an edited wall reaches the FE, less the tab\'s corrosion');

// 6. Blank and out of reach.
const blank = { ...base, run: { ...base.run, corrosionAllowance: '' }, design: { ...base.design, pressure: '' } };
const blankPlan = fe.plan(model, 'branch-attachment', blank);
assert.deepEqual([blankPlan.state, blankPlan.reasons], ['INPUT_REQUIRED', ['Run pipe: corrosion allowance']], 'named; the pressure is not the FE\'s input');
assert.match(fe.view(blank, [meshes[0]]).reinforcement.reasons.join(' '), /Input required.*pressure/u, 'and stops the reinforcement check');
const slanting = branchModel(example);
const slantingPlan = fe.plan(slanting.features, slanting.attachment, example);
assert.equal(slantingPlan.state, 'NOT_AVAILABLE');
assert.match(slantingPlan.reasons.join(' '), /90 degrees/u);
const undrawn = make([168.3, 3.4], [114.3, 3.05], 90, [228, 3.4]);
const undrawnPlan = fe.plan(branchModel(undrawn).features, 'branch-attachment', undrawn);
assert.equal(undrawnPlan.padFromTab, true, 'a pad that is not drawn is still in the FE, and the page is told');
assert.ok(undrawnPlan.message.spec.pad.width > 50);

// 7. The method router.
const route = (features) => routeMethods(createDocument(features, 0), evaluate(features).values)[0];
const square = route(model);
assert.equal(square.engine, 'NONE', 'the branch FE is not a method for the loads on this branch');
assert.match(square.next, /WRC 537 screen\. For its flexibility k and stress index C.*run the branch shell FE/u);
assert.doesNotMatch(route(slanting.features).next, /branch shell FE/u, 'not where that FE would refuse');
assert.doesNotMatch(route(MODELLER_SAMPLES[0].features()).next, /branch shell FE/u, 'nor for a trunnion');

// 8. Back on the tab.
const memory = new Map([[arrivalKey('branch-connection'), JSON.stringify({ before: base, changes: branchChanges(base, noPad) })]]);
const storage = { getItem: (k) => memory.get(k) ?? null, removeItem: (k) => memory.delete(k) };
assert.deepEqual(takeArrival('branch-connection', storage), { before: base, note: 'From the Local modeller: Pad: on → off.' });
assert.equal(takeArrival('branch-connection', storage), null, 'told once');

console.log(`Branch "Open in modeller": PASS (${trips} round trips exact, ${drawn} with a drawn pad; ${solved.length} branches solved by the tab's own FE)`);
