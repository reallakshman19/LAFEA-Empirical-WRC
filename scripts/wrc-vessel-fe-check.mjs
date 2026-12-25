/**
 * Phase 7, step 7.1 (decision 14: one FE model per attachment): the shell-FE run for every attachment
 * (src/app/wrc/vessel-fe.js).
 *  1. The runs: every attachment × load case, each with exactly the reference the single cross-check uses.
 *  2. Runs that cannot be made are listed with a plain reason (WRC blocked, no loads); the key ignores units.
 *  3. The queue: in order, with progress; a second run with nothing changed solves nothing (cache).
 *  4. Cancel stops the run in progress and those after it; a failing run is reported and the others go on.
 *  5. No empirical number changes: the vessel's WRC 537 results are identical before and after a queue run.
 *  6. A real FE run through the queue equals the single-attachment cross-check on the same input.
 *  7. The options go by shape: a round attachment gets a plug 10 walls thick (ROUND_FE_OPTIONS), a lug 4
 *     (VESSEL_FE_OPTIONS, unchanged, shared with the modeller's lug link), and the run key carries them.
 */
import assert from 'node:assert/strict';
import { crossCheckWrc537 } from '../src/app/lafea/nozzle-shell.js';
import { crossCheckWrc537Rectangular } from '../src/app/lafea/lug-shell.js';
import {
  FE_RUN_STATUS, ROUND_FE_OPTIONS, VESSEL_FE_OPTIONS, createFeQueue, estimateFeSeconds, feComparison, feOptionsFor, feReferenceFor, feRunKey,
  vesselFeRuns,
} from '../src/app/wrc/vessel-fe.js';
import { lugFePlan } from '../src/app/modeller/lug-link-fe.js';
import { EXAMPLE_VESSELS, caseFor, checkVessel, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { WRC_FE_MODE, wrcFeReference } from '../src/app/wrc/wrc-calc.js';

let passed = 0;
const ok = async (name, fn) => { await fn(); passed += 1; console.log(`  PASS ${name}`); };
const example = () => normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const deepFreeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };
/** What the worker does (nozzle-worker.js), run in this process. */
const solveHere = (reference) => (reference.geometry?.rectangular
  ? crossCheckWrc537Rectangular(reference, { ...VESSEL_FE_OPTIONS })
  : crossCheckWrc537(reference, { ...ROUND_FE_OPTIONS }));
const fakeResult = (fe) => ({ feGoverning: { fe, location: 'Du' }, rows: [], mesh: { dofs: 1 }, milliseconds: 1 });

await ok('every attachment × load case is a run, with the single cross-check\'s own reference', () => {
  for (const key of Object.keys(EXAMPLE_VESSELS)) {
    const vessel = normalizeVessel(EXAMPLE_VESSELS[key]);
    const { runs, skipped } = vesselFeRuns(vessel);
    assert.equal(skipped.length, 0, key);
    assert.equal(runs.length, vessel.attachments.reduce((s, a) => s + a.loadCases.length, 0), key);
    for (const run of runs) {
      // The panel: state = caseFor(vessel) with this case active, then wrcFeReference({ ...state, loads }).
      const state = { ...caseFor(vessel, run.index), activeCase: run.caseIndex };
      const panelReference = wrcFeReference({ ...state, loads: { ...state.loadCases[run.caseIndex].loads } });
      assert.deepEqual(run.reference, panelReference, `${key} ${run.name} ${run.caseName}`);
      assert.equal(run.key, feRunKey(panelReference));
    }
  }
  const { runs } = vesselFeRuns(example(), { only: 1 });
  assert.deepEqual(runs.map((r) => r.name), ['N2']);
});

await ok('runs that cannot be made are listed with the reason; the key ignores the display units', () => {
  const vessel = example();
  vessel.attachments[0] = { ...vessel.attachments[0], loadCases: [{ name: 'Empty', loads: { P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } }] };
  vessel.attachments[1] = { ...vessel.attachments[1], attachmentOutsideDiameter: 1400 }; // β far above 0.5
  const { runs, skipped } = vesselFeRuns(vessel);
  assert.deepEqual(runs.map((r) => r.name), ['L1']);
  assert.deepEqual(skipped.map((r) => [r.name, r.caseName]), [['N1', 'Empty'], ['N2', 'Operating']]);
  assert.match(skipped[0].reason, /no loads/);
  assert.match(skipped[1].reason, /^WRC 537 is not calculated here/);
  assert.equal(feReferenceFor(vessel, 1, 0).feMode, WRC_FE_MODE.BLOCKED);
  const us = normalizeVessel({ ...EXAMPLE_VESSELS.TWO_NOZZLES_LUG, shell: { ...EXAMPLE_VESSELS.TWO_NOZZLES_LUG.shell, units: 'US' } });
  assert.deepEqual(vesselFeRuns(us).runs.map((r) => r.key), vesselFeRuns(example()).runs.map((r) => r.key));
  const moved = example();
  moved.attachments[1] = { ...moved.attachments[1], attachmentStation: 2500 };
  const keys = vesselFeRuns(moved).runs.map((r) => r.key);
  const before = vesselFeRuns(example()).runs.map((r) => r.key);
  assert.deepEqual([keys[0] === before[0], keys[1] === before[1], keys[2] === before[2]], [true, false, true], 'only the moved attachment changes');
});

await ok('the queue solves in order with progress; nothing changed means nothing solved again', async () => {
  const { runs } = vesselFeRuns(example());
  const solved = [];
  const queue = createFeQueue({ solve: async (reference) => { solved.push(reference.loadsBase.P); return fakeResult(100 + solved.length); } });
  const progress = [];
  const first = await queue.run(runs, { onProgress: (p) => progress.push([p.done, p.total, Boolean(p.solving)]) });
  assert.deepEqual(first.runs.map((r) => r.status), [FE_RUN_STATUS.SOLVED, FE_RUN_STATUS.SOLVED, FE_RUN_STATUS.SOLVED]);
  assert.deepEqual(solved, runs.map((r) => r.reference.loadsBase.P));
  assert.deepEqual(progress, [[0, 3, true], [1, 3, false], [1, 3, true], [2, 3, false], [2, 3, true], [3, 3, false]]);
  assert.equal(estimateFeSeconds(runs, new Map()), 170 + 170 + 450, 'three meshes a run since roadmap 1.1');
  assert.equal(estimateFeSeconds(runs, queue.cache), 0);
  const second = await queue.run(runs);
  assert.equal(solved.length, 3, 'nothing solved the second time');
  assert.deepEqual(second.runs.map((r) => r.status), [FE_RUN_STATUS.CACHED, FE_RUN_STATUS.CACHED, FE_RUN_STATUS.CACHED]);
  assert.equal(second.runs[1].result.feGoverning.fe, 102);
  const c = feComparison(second.runs[0], second.runs[0].result);
  assert.equal(c.wrcSI, runs[0].reference.governing.stressIntensity);
  assert.equal(c.ratio, 101 / runs[0].reference.governing.stressIntensity);
  assert.equal(feComparison({ ...runs[2], feMode: WRC_FE_MODE.FE_ONLY }, fakeResult(5)).ratio, null);
});

await ok('cancel stops the run in progress and the rest; a failure is reported and the others go on', async () => {
  const { runs } = vesselFeRuns(example());
  let calls = 0;
  let queue;
  queue = createFeQueue({
    solve: (reference, { signal }) => new Promise((resolve, reject) => {
      calls += 1;
      if (calls === 1) { resolve(fakeResult(1)); return; }
      signal.addEventListener('abort', () => reject(new Error('Cancelled.')), { once: true });
      setTimeout(() => queue.cancel(), 5); // cancelled while the second run is solving
    }),
  });
  const out = await queue.run(runs);
  assert.equal(out.cancelled, true);
  assert.deepEqual(out.runs.map((r) => r.status), [FE_RUN_STATUS.SOLVED, FE_RUN_STATUS.CANCELLED, FE_RUN_STATUS.CANCELLED]);
  assert.equal(calls, 2, 'nothing starts after cancel');
  assert.equal(queue.running, false);
  assert.equal(queue.cache.size, 1);
  const failing = createFeQueue({ solve: async (reference) => { if (reference.geometry.rectangular) throw new Error('LUG model refused'); return fakeResult(2); } });
  const mixed = await failing.run(runs);
  assert.deepEqual(mixed.runs.map((r) => r.status), [FE_RUN_STATUS.SOLVED, FE_RUN_STATUS.SOLVED, FE_RUN_STATUS.ERROR]);
  assert.equal(mixed.runs[2].error, 'LUG model refused');
  assert.equal(failing.cache.size, 2, 'a failure is not kept');
});

await ok('cancelled while its convergence is judged: the number stays, and the next run judges it', async () => {
  const runs = vesselFeRuns(example()).runs.slice(0, 1);
  const cache = new Map();
  let queue;
  queue = createFeQueue({
    cache,
    solve: (reference, { signal }) => new Promise((resolve, reject) => {
      cache.set(runs[0].key, { ...fakeResult(1), convergence: null }); // the panel keeps the shown mesh's result at once
      signal.addEventListener('abort', () => reject(new Error('Cancelled.')), { once: true });
      setTimeout(() => queue.cancel(), 5);
    }),
  });
  const out = await queue.run(runs);
  assert.deepEqual(out.runs.map((r) => r.status), [FE_RUN_STATUS.SOLVED]);
  assert.equal(cache.get(runs[0].key).convergence, null);
  let calls = 0;
  const again = createFeQueue({ cache, solve: async () => { calls += 1; return { ...fakeResult(1), convergence: { items: [] } }; } });
  assert.equal((await again.run(runs)).runs[0].status, FE_RUN_STATUS.SOLVED);
  assert.equal((await again.run(runs)).runs[0].status, FE_RUN_STATUS.CACHED);
  assert.equal(calls, 1, 'judged once, then kept');
});

await ok('no empirical number changes: WRC 537 results are identical before and after a queue run', async () => {
  const vessel = deepFreeze(example()); // the queue and the run list must not write to the vessel
  const before = JSON.stringify(checkVessel(vessel));
  const { runs } = vesselFeRuns(vessel);
  await createFeQueue({ solve: async () => fakeResult(3) }).run(runs);
  assert.equal(JSON.stringify(checkVessel(vessel)), before);
});

await ok('a real FE run through the queue equals the single-attachment cross-check on the same input', async () => {
  const vessel = example();
  const { runs } = vesselFeRuns(vessel, { only: 1 }); // N2: a 168.3 mm nozzle, all six loads
  const queue = createFeQueue({ solve: async (reference) => solveHere(reference) });
  const out = await queue.run(runs);
  assert.equal(out.runs[0].status, FE_RUN_STATUS.SOLVED);
  const state = { ...caseFor(vessel, 1), activeCase: 0 };
  const single = crossCheckWrc537(wrcFeReference({ ...state, loads: { ...state.loadCases[0].loads } }), { plugFactor: 10 });
  const strip = (r) => ({ rows: r.rows, feGoverning: r.feGoverning, mesh: r.mesh, geometry: r.geometry });
  assert.deepEqual(strip(out.runs[0].result), strip(single));
  const c = feComparison(out.runs[0], out.runs[0].result);
  console.log(`    N2: WRC ${c.wrcSI.toFixed(2)} MPa at ${c.wrcLocation}, FE ${c.feSI.toFixed(2)} MPa at ${c.feLocation}, FE/WRC ${c.ratio.toFixed(2)}; `
    + `${single.mesh.dofs} DOF`);
});

await ok('a round attachment gets a plug 10 walls thick and a lug 4; the run key carries it', () => {
  assert.deepEqual({ ...ROUND_FE_OPTIONS }, { plugFactor: 10 });
  assert.deepEqual({ ...VESSEL_FE_OPTIONS }, { plugFactor: 4 }, 'lugs unchanged');
  const vessel = example();
  const { runs } = vesselFeRuns(vessel);
  const round = runs.filter((r) => !r.rectangular);
  const lugs = runs.filter((r) => r.rectangular);
  assert.ok(round.length >= 2 && lugs.length >= 1, 'the example has nozzles and a lug');
  for (const run of round) {
    assert.equal(feOptionsFor(run.reference).plugFactor, 10, run.name);
    assert.equal(JSON.parse(run.key).options.plugFactor, 10, `${run.name}: the key carries 10 walls`);
    assert.notEqual(run.key, feRunKey(run.reference, VESSEL_FE_OPTIONS), `${run.name}: an answer solved with 4 walls is not taken for 10`);
  }
  for (const run of lugs) {
    assert.equal(feOptionsFor(run.reference).plugFactor, 4, run.name);
    assert.equal(JSON.parse(run.key).options.plugFactor, 4, `${run.name}: the key carries 4 walls`);
  }
  assert.equal(feOptionsFor(null).plugFactor, 10, 'no reference: the round default');
  // An explicit option still wins, for every run.
  assert.ok(vesselFeRuns(vessel, { options: VESSEL_FE_OPTIONS }).runs.every((r) => JSON.parse(r.key).options.plugFactor === 4));
});

await ok('the panel sends the worker the options for the shape, in both of its calls; the modeller\'s lug link keeps 4', async () => {
  const { readFileSync } = await import('node:fs');
  const panel = readFileSync(new URL('../src/app/wrc/wrc-panel.js', import.meta.url), 'utf8');
  const posts = [...panel.matchAll(/worker\.postMessage\(\{ wrcResult: [^\n]*\}\);/gu)].map((m) => m[0]);
  assert.equal(posts.length, 2);
  for (const post of posts) assert.match(post, /options: \{ \.\.\.feOptionsFor\(reference\) \}/u);
  assert.doesNotMatch(panel, /VESSEL_FE_OPTIONS|plugFactor/u, 'no fixed plug in the panel');
  const lug = readFileSync(new URL('../src/app/modeller/lug-link-fe.js', import.meta.url), 'utf8');
  assert.match(lug, /options: \{ \.\.\.VESSEL_FE_OPTIONS \}/u);
  assert.equal(typeof lugFePlan, 'function');
});

console.log(`wrc-vessel-fe-check: ${passed} checks passed`);
