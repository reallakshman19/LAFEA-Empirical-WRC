/**
 * Roadmap 1.1: the convergence verdict in the FE tabs (src/app/convergence). Quick: it solves the skirt only.
 *
 *  1. The nozzle and lug: the shown mesh is the solvers' own default, solved with the caller's options unchanged; the
 *     shown numbers are never the judging meshes'; a judging mesh that fails leaves them in place, not judged.
 *  2. Every tab runs three meshes, shows the second one's numbers, and has a verdict cell beside them.
 *  3. The skirt on its three meshes, start to end: the numbers shown are the second mesh's, as before; the corner peak
 *     is singular; the plots and the table carry every number.
 *  4. The plate's Kt levels (docs: d/W examples of lafea-plate-kt-study-check.mjs) read as their study classed them.
 *  5. The buckling pressure is compared at one number of lobes.
 *  6. The words beside a number say why it does not pass.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NOZZLE_FE_MESHES, NOZZLE_SHOWN, solveOnThreeMeshes } from '../src/app/convergence/nozzle-series.js';
import { NOZZLE_FE_DEFAULTS } from '../src/app/lafea/nozzle-shell.js';
import { LUG_FE_DEFAULTS } from '../src/app/lafea/lug-shell.js';
import { FE_LEVELS, SHOWN_MESHES, convergenceHtml, judgedOf, shownResults } from '../src/app/convergence/convergence-view.js';
import { changeWords, reportConvergenceNote, verdictCell, verdictWords } from '../src/app/convergence/verdict-chip.js';
import { skirtConvergence } from '../src/app/convergence/skirt-series.js';
import { extPressureConvergence } from '../src/app/convergence/extpressure-series.js';
import { plateKtConvergence } from '../src/app/convergence/plate-series.js';
import { judgeConvergence } from '../src/core/mesh-convergence/index.js';
import { SKIRT_FE_LEVELS, skirtFeSpec, solveSkirtFe } from '../src/app/skirt/skirt-fe.js';
import { DEFAULT_SKIRT_CASE, feSkirtInput, normalizeSkirtCase, runSkirtCase, skirtFeComparison } from '../src/app/skirt/skirt-case.js';
import { SHOE_FE_LEVELS } from '../src/app/shoe/shoe-fe.js';
import { TRUNNION_FE_LEVELS } from '../src/app/trunnion/trunnion-fe.js';
import { BARE_PIPE_FE_LEVELS } from '../src/app/barepipe/barepipe-fe.js';
import { EXT_PRESSURE_FE_LEVELS } from '../src/app/extpressure/extpressure-fe.js';

// 1. The nozzle and lug.
for (const defaults of [NOZZLE_FE_DEFAULTS, LUG_FE_DEFAULTS]) {
  for (const [key, value] of Object.entries(NOZZLE_FE_MESHES[NOZZLE_SHOWN])) assert.equal(defaults[key], value, `the shown mesh is the solver's own default (${key})`);
}
{
  const calls = [];
  const fake = (o) => {
    calls.push(o);
    const n = o.patchDivisions ?? 16;
    const v = 100 + 256 / n ** 2;
    const rows = ['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl'].map((location) => ({ location, fe: v, feCircumferential: location.endsWith('u') ? v : -v / 2, feLongitudinal: 0, feShear: 0 }));
    return { geometry: { thickness: 10 }, mesh: { dofs: 32 * n * n }, rows, feGoverning: { fe: v, location: 'Au' }, edgePeak: { value: 10 * n } };
  };
  let posted = null;
  const r = solveOnThreeMeshes(fake, { plugFactor: 4 }, (shown) => { posted = shown; });
  assert.deepEqual(calls[0], { plugFactor: 4 }, 'the shown mesh is solved first, with the options as they came');
  assert.equal(posted.feGoverning.fe, 101, 'and posted at once');
  assert.equal(posted.convergence, undefined, 'before it is judged');
  assert.equal(r.feGoverning.fe, 101, 'the shown number is not a judging mesh\'s');
  assert.deepEqual(r.convergence.meshes.map((m) => m.count), [12, 16, 24].map((n) => 32 * n * n));
  assert.equal(judgedOf(r.convergence, 'governing').verdict, 'PASS');
  assert.ok(Math.abs(judgedOf(r.convergence, 'governing').richardson - 100) < 1e-6);
  assert.equal(judgedOf(r.convergence, 'edge-peak').verdict, 'SINGULAR');
  // Roadmap 1.2: the section's membrane is judged as a section stress (3 %), a quarter of the point's value here.
  assert.equal(judgedOf(r.convergence, 'membrane-A').quantity, 'SCL_MEMBRANE_STRESS');
  assert.ok(Math.abs(judgedOf(r.convergence, 'membrane-A').values[1] - 101 / 4) < 1e-9);
  const failing = solveOnThreeMeshes((o) => { if (o.patchDivisions === 24) throw new Error('out of memory'); return fake(o); }, {});
  assert.equal(failing.feGoverning.fe, 101, 'a judging mesh that fails leaves the shown number');
  assert.equal(failing.convergence, null);
  assert.equal(failing.convergenceError, 'out of memory');
  assert.match(reportConvergenceNote(failing.convergence), /not judged/u);
  assert.match(reportConvergenceNote(r.convergence), /4,608, 8,192, 18,432/u);
}

// 2. Three meshes on every tab, the second shown.
assert.deepEqual([...FE_LEVELS], [0, 1, 2]);
assert.equal(SHOWN_MESHES, 2, 'the tabs show mesh 2, as before roadmap 1.1; another choice is the owner\'s');
for (const levels of [SHOE_FE_LEVELS, TRUNNION_FE_LEVELS, BARE_PIPE_FE_LEVELS, EXT_PRESSURE_FE_LEVELS, SKIRT_FE_LEVELS]) assert.equal(levels.length, 3);
for (const file of ['shoe/shoe-fe-panel', 'trunnion/trunnion-panel', 'barepipe/barepipe-panel', 'branch/branch-panel', 'skirt/skirt-panel', 'extpressure/extpressure-panel']) {
  const text = fs.readFileSync(new URL(`../src/app/${file}.js`, import.meta.url), 'utf8');
  assert.match(text, /checked \? \[\.\.\.FE_LEVELS\] : \[0\]/u, `${file}: three meshes a run`);
  assert.match(text, /shownResults\(run\.results\)/u, `${file}: the shown mesh's numbers`);
  assert.match(text, /verdictCell\(/u, `${file}: a verdict beside its numbers`);
  assert.match(text, /convergenceHtml\(study/u, `${file}: the convergence plots`);
  assert.doesNotMatch(text, /Change with the mesh/u, `${file}: the old change column is gone`);
}

// 3. The skirt, solved.
{
  const state = normalizeSkirtCase(DEFAULT_SKIRT_CASE);
  const spec = skirtFeSpec(feSkirtInput(state));
  const results = FE_LEVELS.map((level) => solveSkirtFe(spec, { level }));
  assert.ok(results[0].elements < results[1].elements && results[1].elements < results[2].elements, 'each mesh is finer');
  const hand = runSkirtCase(state);
  const shown = skirtFeComparison(shownResults(results), hand);
  assert.equal(shown.top.axialBending, results[1].sections[0].axial.bending, 'the number shown is mesh 2\'s');
  const study = skirtConvergence(results);
  assert.equal(judgedOf(study, 'growth').verdict, 'PASS');
  assert.equal(judgedOf(study, 'top-bending').verdict, 'NOT_CONVERGED');
  assert.match(changeWords(judgedOf(study, 'top-bending')), /^slow, .* left$/u);
  for (const id of ['peak-skirt', 'peak-shell', 'peak-ring', 'peak-head']) assert.equal(judgedOf(study, id).verdict, 'SINGULAR', id);
  const html = convergenceHtml(study);
  for (const item of study.items) {
    assert.ok(html.includes(`data-convergence-plot="${item.id}"`) && html.includes(`<tr data-convergence="${item.id}"`), `${item.id}: a plot and a table row`);
  }
  assert.ok(!/NaN|undefined/u.test(html), 'nothing unset in the section');
  assert.match(html, /4 of 11 pass, 3 not converged, 4 singular/u);
  assert.match(convergenceHtml(skirtConvergence(results.slice(0, 1))), /it needs three meshes/u);
  assert.match(convergenceHtml(skirtConvergence(results.slice(0, 2)), { judging: true }), /when all three meshes are solved/u);
  assert.match(verdictCell(judgedOf(skirtConvergence(results.slice(0, 2)), 'growth'), { judging: true }), /Judging/u);
}

// 4. The plate's Kt levels.
{
  const kt = (values) => plateKtConvergence(values.map((v, i) => ({ h: 40 / 2 ** i, kt: v, text: '' }))).items[0].judged;
  assert.equal(kt([3.684, 3.707, 3.736]).trend, 'DIVERGENT', 'the 100 × 50 plate, as its study classed it');
  assert.equal(kt([3.0, 3.03, 3.045]).verdict, 'PASS');
}

// 5. The buckling pressure: the lobes of the number shown, on every mesh (the tab's example without a mill tolerance, as it was until 2026-12-27; its first mesh finds 3).
{
  const r = (unknowns, lobes, tried) => ({ lobes, pressure: tried[lobes], mesh: { unknowns }, tried: Object.entries(tried).map(([n, pressure]) => ({ lobes: Number(n), pressure })) });
  const runs = [r(3662, 3, { 2: 1.4817764, 3: 1.4750031, 4: 2.6006534 }), r(7888, 2, { 2: 1.412571, 3: 1.4634867 }), r(17592, 2, { 2: 1.3821219, 3: 1.4584847 })];
  const p = extPressureConvergence(runs).items[0].judged;
  assert.deepEqual(p.values, [1.4817764, 1.412571, 1.3821219], 'all three at two lobes, not the first mesh\'s three');
  assert.ok(p.richardson > 1.35 && p.richardson < 1.365, `extrapolated ${p.richardson}`);
  assert.equal(p.verdict, 'NOT_CONVERGED');
  assert.equal(extPressureConvergence([r(3662, 3, { 3: 1.475 }), ...runs.slice(1)]).items[0].judged.verdict, 'NOT_JUDGED', 'a mesh without that mode: not judged');
}

// 6. The words.
{
  const j = (values, kind) => judgeConvergence({ values, meshSizes: [4, 2, 1], quantity: 'WELD_STRUCTURAL_STRESS', kind });
  assert.equal(changeWords(j([10, 11, 11.2])), '+1.8 % on mesh 3');
  assert.equal(changeWords(j([10, 10.1, 10.4])), 'diverging, +2.9 % on mesh 3');
  assert.equal(changeWords(j([10, 10.2, 10.1])), 'oscillating, 2.0 % in all');
  assert.equal(changeWords(j([10, 10, 10])), 'no change on mesh 3');
  assert.equal(verdictWords(j([10, 13, 17], 'CORNER')), 'Singular (+23.5 % on mesh 3)');
  assert.equal(verdictWords(undefined), 'Not judged');
}

console.log('Convergence in the FE tabs: the shown mesh is unchanged and solved first, three meshes on every tab, the skirt from solve to plot, the plate, and the words. PASS');
