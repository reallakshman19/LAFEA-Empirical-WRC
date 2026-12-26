/**
 * Roadmap 1.1: the one convergence judgement of the FE tabs (src/core/mesh-convergence). Quick, no solve.
 *
 *  1. Closed form: f = f0 + C·h^p on three meshes gives back p and f0, with equal and with unequal mesh ratios.
 *  2. The core's rules, not copies that can drift: the publication policy of runContinuumConvergenceStudy and the
 *     acceptance limits of mesh-convergence-framework.js are the ones used.
 *  3. An oscillating series is flagged on every kind of number. It passes when it swings by no more than 2 % in all, or the quantity's own
 *     limit where that is less (the owner's decision of 2026-12-25), with no estimate of what is left; read at a sharp corner, never.
 *  4. A corner that keeps growing is singular; a smooth number that does the same is "not converged".
 *  5. A number that converges slowly does not pass on a small last change alone (the GCI is held to the same limit).
 *  6. The pipe shoe's mesh table (docs/HANDOVER.md 3.3zz5) as judged: scripts/shoe-fe-check.mjs solves it again.
 *  7. Refusals: fewer than three meshes, a missing value, meshes that are not refined.
 */
import assert from 'node:assert/strict';
import {
  PUBLISHABLE_TRENDS, SEQUENCE_RULES, SEQUENCE_TRENDS, SWING_LIMIT, classifySequence, judgeConvergence, meshSizesFromCounts, observedOrderFor, summarizeVerdicts,
} from '../src/core/mesh-convergence/index.js';
import { LAFEA_CONTINUUM_CONVERGENCE_PUBLICATION_POLICY as POLICY } from '../src/workspace/lafea-continuum-convergence-study.js';
import { canonicalQuantityHistory, qualifyConvergence } from '../src/core/lafea-meshing/mesh-convergence-framework.js';
import { SHOE_MESH_TABLE, SHOE_MESH_UNKNOWNS } from './lib/shoe-mesh-table.mjs';

const near = (a, b, tolerance, what) => assert.ok(Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(b)), `${what}: ${a} against ${b}`);
const WELD = 'WELD_STRUCTURAL_STRESS';

// 1. Closed form.
for (const h of [[4, 2, 1], [1.4, 1.2, 1], [3, 1.7, 1], [1.38, 1.344, 1].map((r, i, a) => (i === 0 ? a[0] * a[1] : i === 1 ? a[1] : 1))]) {
  for (const p of [0.5, 1, 2, 3.7]) {
    for (const C of [8, -8]) {
      const q = classifySequence(h.map((x) => 100 + C * x ** p), h, SEQUENCE_RULES);
      assert.equal(q.classification, 'MONOTONIC_CONVERGING', `h ${h}, p ${p}: converging`);
      near(q.observedOrder, p, 1e-6, `h ${h}: the order`);
      near(q.richardsonExtrapolatedValue, 100, 1e-6, `h ${h}, p ${p}: the Richardson value`);
      near(q.gciFineAbsolute, 1.25 * Math.abs(C), 1e-5, `h ${h}, p ${p}: GCI is 1.25 times the error left`);
    }
  }
}
// A logarithm (order 0) and any growth past it have no order: diverging, on unequal ratios too.
const uneven = [1.38 * 1.344, 1.344, 1];
assert.equal(classifySequence(uneven.map((h) => 5 - Math.log(h)), uneven, SEQUENCE_RULES).classification, 'DIVERGENT', 'a logarithmic peak diverges');
assert.equal(classifySequence(uneven.map((h) => h ** -0.4), uneven, SEQUENCE_RULES).classification, 'DIVERGENT', 'a power-law peak diverges');
assert.ok(Number.isNaN(observedOrderFor(1, 2, 2)), 'equal changes have no order');
near(observedOrderFor(4, 2, 2), 2, 1e-12, 'constant ratio: the order is ln(change ratio)/ln r');
// Four meshes: a steady order is asymptotic; an unsteady one has not settled.
assert.equal(classifySequence([8, 4, 2, 1].map((h) => 10 + h * h), [8, 4, 2, 1], SEQUENCE_RULES).classification, 'ASYMPTOTIC');
assert.equal(classifySequence([110, 90, 50, 49].map((v, i) => (i === 0 ? 200 : v)), [8, 4, 2, 1], SEQUENCE_RULES).classification, 'PRE_ASYMPTOTIC');

// Mesh sizes from counts: four times the elements of a two-dimensional mesh is half the size, so the order comes out right.
{
  const sizes = meshSizesFromCounts([100, 400, 1600]);
  near(sizes[0] / sizes[1], 2, 1e-12, 'four times the elements, half the size');
  near(judgeConvergence({ values: [116, 104, 101], meshSizes: sizes, quantity: WELD }).observedOrder, 2, 1e-9, 'and a second-order series reads order 2');
}

// 2. The core's own rules.
for (const key of Object.keys(SEQUENCE_RULES)) assert.equal(SEQUENCE_RULES[key], POLICY[key], `${key} is the continuum study's`);
assert.deepEqual([...PUBLISHABLE_TRENDS].sort(), [...POLICY.publishableClassifications].sort(), 'the trends that may pass are the study\'s');
assert.ok(PUBLISHABLE_TRENDS.every((t) => SEQUENCE_TRENDS.includes(t)));
for (const [quantity, limit] of [['STRAIN_ENERGY', 0.02], ['SELECTED_DISPLACEMENT', 0.01], ['SCL_MEMBRANE_STRESS', 0.03], ['SCL_MEMBRANE_PLUS_BENDING_STRESS', 0.03], [WELD, 0.05]]) {
  assert.equal(qualifyConvergence(canonicalQuantityHistory(quantity, [1, 1, 1])).limit, limit, `${quantity}: spec 10.4`);
  // Order 2, ratio 2: the last change is d and the GCI 1.25·d/3, so the change decides.
  const at = (d) => judgeConvergence({ values: [100 + 5 * d, 100 + d, 100], meshSizes: [4, 2, 1], quantity });
  assert.equal(at(100 * limit * 0.99).verdict, 'PASS', `${quantity}: just inside passes`);
  assert.equal(at(100 * limit * 1.01).verdict, 'NOT_CONVERGED', `${quantity}: just outside does not`);
  assert.equal(at(1).limit, limit);
}

// 3. Oscillating: flagged, and a pass only when the whole swing is small.
assert.equal(SWING_LIMIT, 0.02, 'the owner\'s 2 %');
for (const [values, small] of [[[10, 12, 11], false], [[100, 100.01, 100.005], true], [[-5, -4.89, -4.95], false], [[-5, -4.96, -4.98], true], [[102.646, 102.259, 102.423], true]]) {
  for (const kind of ['SMOOTH', 'PEAK', 'CORNER']) {
    const j = judgeConvergence({ values, meshSizes: uneven, quantity: WELD, kind });
    assert.equal(j.trend, 'OSCILLATORY', `${values}: oscillating`);
    assert.equal(j.verdict, small && kind !== 'CORNER' ? 'PASS' : 'NOT_CONVERGED', `${values} (${kind})`);
    assert.deepEqual([j.richardson, j.gci], [null, null], 'and has no Richardson value and no estimated error');
    if (kind !== 'CORNER') { assert.match(j.reason, /up and down/u); assert.match(j.reason, small ? /inside the 2\.0 % allowed.*not estimated/u : /over the 2\.0 % allowed/u); }
  }
}
// The whole swing counts, not the last change: 100 → 97.5 → 97.6 moves 0.1 % at the end and 2.6 % in all.
assert.equal(judgeConvergence({ values: [100, 97.5, 97.6], meshSizes: uneven, quantity: WELD }).verdict, 'NOT_CONVERGED');
for (const [quantity, allowed] of [['SELECTED_DISPLACEMENT', 0.01], ['STRAIN_ENERGY', 0.02], ['SCL_MEMBRANE_STRESS', 0.02], ['SCL_MEMBRANE_PLUS_BENDING_STRESS', 0.02], [WELD, 0.02]]) {
  const swings = (by) => judgeConvergence({ values: [100 * (1 - by / 2), 100 * (1 + by / 2), 100], meshSizes: uneven, quantity }).verdict;
  assert.equal(swings(allowed * 0.99), 'PASS', `${quantity}: just inside`); assert.equal(swings(allowed * 1.01), 'NOT_CONVERGED', `${quantity}: just outside`);
}
// One that keeps moving one way without slowing down is not a swing, however little it moves.
assert.equal(judgeConvergence({ values: [100, 100.1, 100.3], meshSizes: uneven, quantity: WELD }).verdict, 'NOT_CONVERGED');
near(judgeConvergence({ values: [102.646, 102.259, 102.423], meshSizes: uneven, quantity: WELD }).swing, 0.387 / 102.423, 1e-9, 'the swing is over all three meshes');

// 4. Singular: the lug's corner on its three meshes, and a power law.
for (const values of [[249.61, 285.47, 366.75], uneven.map((h) => 40 * h ** -0.3)]) {
  for (const kind of ['PEAK', 'CORNER']) assert.equal(judgeConvergence({ values, meshSizes: uneven, quantity: WELD, kind }).verdict, 'SINGULAR', `${kind} that keeps growing`);
  assert.equal(judgeConvergence({ values, meshSizes: uneven, quantity: WELD, kind: 'SMOOTH' }).verdict, 'NOT_CONVERGED', 'a smooth number is not called singular');
}
const slowing = { values: [10, 11, 11.05], meshSizes: uneven, quantity: WELD };
assert.equal(judgeConvergence({ ...slowing, kind: 'PEAK' }).verdict, 'PASS', 'a highest value that settles may pass');
assert.equal(judgeConvergence({ ...slowing, kind: 'CORNER' }).verdict, 'SINGULAR', 'one read at a sharp corner never does');
assert.equal(judgeConvergence({ values: [12, 11, 10.99], meshSizes: uneven, quantity: WELD, kind: 'CORNER' }).verdict, 'NOT_CONVERGED');
assert.equal(judgeConvergence({ values: [-249.61, -285.47, -366.75], meshSizes: uneven, quantity: WELD, kind: 'PEAK' }).verdict, 'SINGULAR', 'the size counts, not the sign');

// 5. Slow convergence: the skirt's axial bending on its 176, 420 and 1,016 elements: 1.7 % on the last mesh, about
// 10 % estimated error left.
{
  const j = judgeConvergence({ values: [21.235, 20.813, 20.461], meshSizes: meshSizesFromCounts([176, 420, 1016]), quantity: 'SCL_MEMBRANE_PLUS_BENDING_STRESS' });
  assert.ok(Math.abs(j.change) < j.limit && j.gci > j.limit, 'a small last change with a large error left');
  assert.equal(j.verdict, 'NOT_CONVERGED');
  assert.match(j.reason, /Converging slowly/u);
}

// 6. The shoe's mesh table.
{
  const sizes = meshSizesFromCounts(SHOE_MESH_UNKNOWNS);
  assert.equal(SHOE_MESH_TABLE.length, 24, 'every row of the table');
  const judged = SHOE_MESH_TABLE.map((row) => ({ ...row, ...judgeConvergence({ values: row.values, meshSizes: sizes, quantity: WELD }) }));
  // The table's values are rounded to 0.001: their last change is the table's to that rounding.
  for (const j of judged) assert.ok(Math.abs(Math.abs(j.change) * 100 - j.lastChange) <= 0.05 + 0.1 / j.values[2], `${j.name}: the table's last change (${j.change} against ${j.lastChange} %)`);
  const of = (name) => judged.find((j) => j.name === name);
  assert.equal(of('W shoe inside along').verdict, 'PASS');
  assert.equal(of('WL pad edge outside along').trend, 'DIVERGENT');
  assert.equal(of('WL pad edge outside along').verdict, 'NOT_CONVERGED');
  assert.equal(of('W pad edge inside along').trend, 'OSCILLATORY');
  assert.equal(of('W pad edge inside along').verdict, 'PASS', 'swings 1.5 % in all');
  assert.equal(of('WL shoe outside along').trend, 'OSCILLATORY');
  assert.equal(of('WL shoe outside along').verdict, 'NOT_CONVERGED', 'swings 5.4 % in all');
  assert.deepEqual(judged.filter((j) => j.trend === 'OSCILLATORY' && j.verdict === 'PASS').map((j) => j.name),
    ['W pad edge inside along', 'WC shoe inside around', 'WC pad edge outside along', 'WC pad edge outside around', 'WC pad edge inside along'], 'the five that swing by no more than 2 %');
}

// 7. Refusals, and the summary line.
assert.doesNotThrow(() => judgeConvergence({ values: [1, 1], meshSizes: [2, 1], quantity: WELD }), 'two meshes are answered, not an error');
assert.equal(judgeConvergence({ values: [1, 1], meshSizes: [2, 1], quantity: WELD }).verdict, 'NOT_JUDGED', 'two meshes are not judged');
assert.match(judgeConvergence({ values: [1], meshSizes: [1], quantity: WELD }).reason, /this run has 1/u);
assert.match(judgeConvergence({ values: [1, NaN, 1], meshSizes: [3, 2, 1], quantity: WELD }).reason, /Mesh 2 gave no value/u);
assert.equal(judgeConvergence({ values: [1, 1, 1], meshSizes: [3, 1, 1], quantity: WELD }).verdict, 'NOT_JUDGED', 'meshes that are not refined');
assert.equal(judgeConvergence({ values: [0, 0, 0], meshSizes: [3, 2, 1], quantity: WELD }).verdict, 'NOT_JUDGED', 'zero on every mesh');
assert.equal(judgeConvergence({ values: [5, 5, 5], meshSizes: [3, 2, 1], quantity: WELD }).verdict, 'PASS', 'no change passes');
assert.throws(() => judgeConvergence({ values: [1, 2, 3], meshSizes: [3, 2, 1], quantity: 'RAW_SINGULAR_PEAK_STRESS' }), 'a quantity the core does not accept is refused');
assert.throws(() => judgeConvergence({ values: [1, 2, 3], meshSizes: [3, 2, 1], quantity: WELD, kind: 'OTHER' }));
const v = (...list) => summarizeVerdicts(list.map((verdict) => ({ verdict }))).verdict;
assert.equal(v('PASS', 'PASS'), 'PASS');
assert.equal(v('PASS', 'SINGULAR'), 'PASS', 'a singular corner beside passing numbers is listed apart');
assert.equal(v('PASS', 'NOT_CONVERGED', 'SINGULAR'), 'NOT_CONVERGED');
assert.equal(v('PASS', 'NOT_JUDGED'), 'NOT_JUDGED');
assert.equal(v('SINGULAR'), 'SINGULAR');
assert.equal(v(), 'NOT_JUDGED');

console.log('Mesh convergence: closed forms, the core\'s own rules and limits, oscillating, singular and slow series, the shoe table and refusals. PASS');
