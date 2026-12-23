/**
 * PL-07: evidence for WRC 537 interpolated γ, from the frozen one-time shell-FE sweep
 * (validation/wrc-gamma-sweep/gamma-sweep-v2.json, written by scripts/wrc-gamma-sweep-run.mjs). This check
 * runs no FE: it reads the frozen FE values and recomputes the WRC 537 side every time.
 *
 * Two records: v1 (2026-11-29) ran the nozzle FE model with Jacobi CG, which could not solve three thin shells
 * (γ 75 at β 0.1, γ 100 at β 0.2 and 0.3), so 30 of 45 interpolated points were tested. v2 (2026-11-30) reran
 * every geometry with the PL-08 incomplete-Cholesky solver: all 24 solve, and at the 21 geometries both solved the
 * FE stresses agree to 1e-4. The findings below are from v2.
 *
 * The question: between the tabulated rows (γ = 15, 50, 100) the calculator interpolates the curve values. If
 * that were poor, the ratio FE / WRC at an interpolated γ would move away from the trend set by the rows either
 * side, because the FE model has no rows and varies smoothly with γ. For each β and each load read on the curves
 * (P, Mc, ML):
 *   trend(γ)     = the FE / WRC ratios at the two neighbouring rows, joined by a straight line in log γ;
 *   deviation(γ) = ratio(γ) / trend(γ) − 1.
 * A negative deviation means WRC 537 is above the trend there (conservative); a positive one, below it.
 * The criterion fixed before the sweep ran was |deviation| ≤ 10%.
 *
 * What the sweep found, frozen here so any change shows (all 45 interpolated points, v2):
 *  - linear-in-γ interpolation (the app's default, decision 12): every deviation is negative, −0.3% to −15.4%, so it
 *    never falls below the trend: it is conservative. The 10% criterion is NOT met at two points, both conservative:
 *    β 0.3, ML, γ 30 (−15.4%) and γ 40 (−13.2%). The 15 points v1 could not test are all within −0.3% … −5.3%;
 *  - log-γ interpolation (the other option): every deviation within −8.1% … +0.5%, inside the criterion. Its worst
 *    point, β 0.3, P, γ 75 (−8.1%), is one v1 could not test (v1's worst was −6.8%).
 *
 * Checks:
 *  1. Both records are complete; v2 used the IC(0) solver, solved every geometry, and its WRC 537 values and tiers
 *     are what the calculator gives now.
 *  2. v2 reproduces v1 wherever v1 solved; v1's three unsolved geometries are the ones named above.
 *  3. Linear in γ: the findings above.
 *  4. Log γ, recomputed without FE: the findings above.
 *  5. v3 (2026-12-22): the same sweep with the shell core's DISPLACEMENT rule, the default since (docs/SHELL-NORMAL-ROTATION.md;
 *     ML up to 29% higher). Linear in γ is still never above the trend (-0.2% to -14.0%; past 10% at β 0.3, ML, γ 30, 40,
 *     62 and 75). Log γ: -12.3% to +0.7%; it now misses 10% at β 0.3, ML, γ 62 and 75, on the safe side.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SWEEP, sweepCase } from './wrc-gamma-sweep-run.mjs';
import { calculateWrc537, classifyGamma } from '../src/app/wrc/wrc-calc.js';

const FILE = 'validation/wrc-gamma-sweep/gamma-sweep-v2.json';
const FILE_V1 = 'validation/wrc-gamma-sweep/gamma-sweep-v1.json';
export const TOLERANCE = 0.10;
const ROWS = [15, 50, 100];
const LOADS = ['P', 'Mc', 'Ml'];

const record = JSON.parse(readFileSync(FILE, 'utf8'));
const v1 = JSON.parse(readFileSync(FILE_V1, 'utf8'));
let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const solved = record.points.filter((p) => !p.failed);
const at = (gamma, beta, load) => solved.find((p) => p.gamma === gamma && p.beta === beta && p.load === load);
const key = (d) => `β ${d.beta} ${d.load} γ ${d.gamma}`;

/** The deviations at every interpolated γ, with WRC computed in `coordinate`. */
function deviations(coordinate, points = solved) {
  const at = (gamma, beta, load) => points.find((p) => p.gamma === gamma && p.beta === beta && p.load === load);
  const out = [];
  const wrc = (p) => calculateWrc537({ ...sweepCase(p.gamma, p.beta, p.load), coordinate }).governing.stressIntensity;
  for (const beta of SWEEP.betas) {
    for (const load of LOADS) {
      const ratio = (g) => { const p = at(g, beta, load); return p ? p.feMax / wrc(p) : null; };
      for (const gamma of SWEEP.gammas.filter((g) => !ROWS.includes(g))) {
        const lo = ROWS.filter((r) => r < gamma).at(-1);
        const hi = ROWS.find((r) => r > gamma);
        const [rl, rh, rg] = [ratio(lo), ratio(hi), ratio(gamma)];
        if (rl === null || rh === null || rg === null) { out.push({ beta, load, gamma, skipped: true }); continue; }
        const t = (Math.log(gamma) - Math.log(lo)) / (Math.log(hi) - Math.log(lo));
        const trend = rl + (rh - rl) * t;
        out.push({ beta, load, gamma, ratio: rg, trend, deviation: rg / trend - 1 });
      }
    }
  }
  return out;
}
const pct = (d) => `${(100 * d.deviation).toFixed(1)}%`;

// 1. The record and the WRC side.
ok(() => {
  for (const r of [record, v1]) {
    assert.equal(r.schema, 'lafea-emp-app/wrc-gamma-sweep/v1');
    assert.equal(r.complete, true, 'the sweep ran to the end');
    assert.equal(r.coordinate, 'LINEAR_GAMMA');
    assert.equal(r.feModel.options.plugFactor, 4, 'the app\'s cross-check settings');
    assert.equal(new Set(r.points.map((p) => `${p.gamma}:${p.beta}`)).size, SWEEP.gammas.length * SWEEP.betas.length, 'every geometry is recorded');
  }
  assert.equal(record.feModel.options.preconditioner, 'IC0', 'v2 ran with the PL-08 solver');
  assert.equal(v1.feModel.options.preconditioner, undefined, 'v1 ran with Jacobi CG');
  assert.equal(solved.length, record.points.length, 'v2 solved every geometry');
  assert.equal(solved.length, SWEEP.gammas.length * SWEEP.betas.length * LOADS.length);
  for (const p of solved) {
    const now = calculateWrc537(sweepCase(p.gamma, p.beta, p.load));
    assert.ok(now.ok, `γ ${p.gamma} β ${p.beta} ${p.load}`);
    assert.ok(Math.abs(now.governing.stressIntensity - p.wrcMax) <= 1e-3 * p.wrcMax, `γ ${p.gamma} β ${p.beta} ${p.load}: WRC ${now.governing.stressIntensity} vs frozen ${p.wrcMax}`);
    assert.equal(classifyGamma(p.gamma).tier, p.tier);
    assert.equal(p.tier === 'INTERPOLATED', !ROWS.includes(p.gamma));
  }
}, `both records are complete; v2 (IC(0) solver) solved all ${solved.length} points, and the WRC 537 side is what the calculator gives now`);

// 2. v2 against v1.
ok(() => {
  const v1Failed = v1.points.filter((p) => p.failed);
  assert.deepEqual(v1Failed.map((f) => `γ ${f.gamma} β ${f.beta}`), ['γ 75 β 0.1', 'γ 100 β 0.2', 'γ 100 β 0.3']);
  let compared = 0;
  for (const p of v1.points.filter((q) => !q.failed)) {
    const q = at(p.gamma, p.beta, p.load);
    assert.ok(Math.abs(q.feMax - p.feMax) <= 1e-4 * p.feMax, `γ ${p.gamma} β ${p.beta} ${p.load}: v2 ${q.feMax} vs v1 ${p.feMax}`);
    compared += 1;
  }
  assert.equal(compared, 63);
  const all = deviations('LINEAR_GAMMA');
  assert.equal(all.length, 45);
  assert.equal(all.filter((d) => !d.skipped).length, 45, 'all 45 interpolated points tested');
}, 'v2 reproduces v1\'s 63 FE values to 1e-4; v1\'s three unsolved geometries now solve, so all 45 interpolated points are tested');

// 3. Linear in γ, the default.
ok(() => {
  const rows = deviations('LINEAR_GAMMA');
  for (const d of rows) console.log(`    linear ${key(d)}: ratio ${d.ratio.toFixed(3)}, trend ${d.trend.toFixed(3)}, ${pct(d)}`);
  for (const d of rows) assert.ok(d.deviation <= 0.01, `${key(d)}: ${pct(d)} above the trend (unconservative)`);
  assert.ok(rows.every((d) => d.deviation < 0), 'every deviation is negative (WRC above the FE trend)');
  assert.deepEqual(rows.filter((d) => Math.abs(d.deviation) > TOLERANCE).map(key), ['β 0.3 Ml γ 30', 'β 0.3 Ml γ 40'], 'only these two exceed 10%, both conservative');
  const newPoints = rows.filter((d) => (d.beta === 0.1 && d.gamma === 75) || (d.beta > 0.1 && d.gamma > 50));
  assert.equal(newPoints.length, 15);
  assert.ok(newPoints.every((d) => d.deviation >= -0.06), 'the points v1 could not test are all within 6%');
}, 'linear in γ: never above the FE trend (conservative); outside 10% only at β 0.3, ML, γ 30 and 40');

// 4. Log γ.
ok(() => {
  const rows = deviations('LOG_GAMMA');
  const worst = rows.reduce((m, d) => (Math.abs(d.deviation) > Math.abs(m.deviation) ? d : m));
  for (const d of rows) console.log(`    log ${key(d)}: ${pct(d)}`);
  console.log(`    log γ worst ${key(worst)}, ${pct(worst)}`);
  for (const d of rows) assert.ok(Math.abs(d.deviation) <= TOLERANCE, `log γ ${key(d)}: ${pct(d)}`);
  assert.ok(rows.every((d) => d.deviation <= 0.006), 'log γ is at most 0.5% below the trend');
  assert.equal(key(worst), 'β 0.3 P γ 75');
  assert.ok(Math.abs(worst.deviation + 0.081) < 0.0005, `worst ${pct(worst)}`);
}, `log γ: every point within ${100 * TOLERANCE}% of the FE trend (−8.1% … +0.5%)`);

// 5. The sweep again with the repaired shell element.
ok(() => {
  const v3 = JSON.parse(readFileSync('validation/wrc-gamma-sweep/gamma-sweep-v3.json', 'utf8'));
  assert.equal(v3.complete, true);
  assert.equal(v3.feModel.normalRotation, 'DISPLACEMENT');
  assert.deepEqual(v3.feModel.options, record.feModel.options, 'the same model but for the rotation rule');
  assert.deepEqual(v3.points.map(({ gamma, beta, load, tier, wrcMax }) => ({ gamma, beta, load, tier, wrcMax })), record.points.map(({ gamma, beta, load, tier, wrcMax }) => ({ gamma, beta, load, tier, wrcMax })), 'the same points and WRC 537 values');
  const linear = deviations('LINEAR_GAMMA', v3.points);
  const log = deviations('LOG_GAMMA', v3.points);
  assert.ok([...linear, ...log].every((d) => !d.skipped) && linear.length === 45);
  for (const d of linear) console.log(`    v3 linear ${key(d)}: ${pct(d)}`);
  for (const d of log) console.log(`    v3 log ${key(d)}: ${pct(d)}`);
  assert.ok(linear.every((d) => d.deviation < 0), 'linear in γ: every point is still on the safe side');
  const over = (rows) => rows.filter((d) => Math.abs(d.deviation) > TOLERANCE);
  assert.deepEqual(over(linear).map(key), ['β 0.3 Ml γ 30', 'β 0.3 Ml γ 40', 'β 0.3 Ml γ 62', 'β 0.3 Ml γ 75']);
  assert.deepEqual(over(log).map(key), ['β 0.3 Ml γ 62', 'β 0.3 Ml γ 75']);
  assert.ok(over(log).every((d) => d.deviation < 0), 'log γ: outside 10% only on the safe side');
}, 'v3, the repaired shell element: linear in γ still never above the trend; log γ outside 10% at two points, on the safe side');

console.log(`wrc gamma sweep: ${passed} checks passed`);
