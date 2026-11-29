/**
 * PL-07: evidence for WRC 537 interpolated γ, from the frozen one-time shell-FE sweep
 * (validation/wrc-gamma-sweep/gamma-sweep-v1.json, written by scripts/wrc-gamma-sweep-run.mjs). This check
 * runs no FE: it reads the frozen FE values and recomputes the WRC 537 side every time.
 *
 * The question: between the tabulated rows (γ = 15, 50, 100) the calculator interpolates the curve values. If
 * that were poor, the ratio FE / WRC at an interpolated γ would move away from the trend set by the rows either
 * side, because the FE model has no rows and varies smoothly with γ. For each β and each load read on the curves
 * (P, Mc, ML):
 *   trend(γ)     = the FE / WRC ratios at the two neighbouring rows, joined by a straight line in log γ;
 *   deviation(γ) = ratio(γ) / trend(γ) − 1.
 * A negative deviation means WRC 537 is above the trend there (conservative); a positive one, below it.
 *
 * The criterion fixed before the sweep ran was |deviation| ≤ 10%. What the sweep found (2026-11-29), frozen here
 * so any change shows:
 *  - linear-in-γ interpolation (the app's default): every deviation is negative, −0.8% to −15.4%, so it never
 *    falls below the trend: it is conservative. The 10% criterion is NOT met at two points, both conservative:
 *    β 0.3, ML, γ 30 (−15.4%) and γ 40 (−13.2%);
 *  - log-γ interpolation (the other option): every deviation within −6.8% … +0.5%, inside the criterion.
 *  - coverage: 30 of the 45 interpolated points. The FE model could not solve three thin-shell geometries (its
 *    iterative solver stalls, KI-13): γ 75 at β 0.1, and γ 100 at β 0.2 and 0.3, so γ 50–100 is tested at β 0.1 only.
 *
 * Checks:
 *  1. The record is complete, and each solved point's WRC 537 value and tier are what the calculator gives now.
 *  2. The geometries FE could not solve, and so the points not tested, are exactly those above.
 *  3. Linear in γ: never above the trend by more than 1% (conservative), and only the two points named exceed 10%.
 *  4. Log γ, recomputed without FE: every tested point within 10%.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SWEEP, sweepCase } from './wrc-gamma-sweep-run.mjs';
import { calculateWrc537, classifyGamma } from '../src/app/wrc/wrc-calc.js';

const FILE = 'validation/wrc-gamma-sweep/gamma-sweep-v1.json';
export const TOLERANCE = 0.10;
const ROWS = [15, 50, 100];
const LOADS = ['P', 'Mc', 'Ml'];

const record = JSON.parse(readFileSync(FILE, 'utf8'));
let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const solved = record.points.filter((p) => !p.failed);
const failed = record.points.filter((p) => p.failed);
const at = (gamma, beta, load) => solved.find((p) => p.gamma === gamma && p.beta === beta && p.load === load);
const key = (d) => `β ${d.beta} ${d.load} γ ${d.gamma}`;

/** The deviations at every interpolated γ, with WRC computed in `coordinate`. */
function deviations(coordinate) {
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
  assert.equal(record.schema, 'lafea-emp-app/wrc-gamma-sweep/v1');
  assert.equal(record.complete, true, 'the sweep ran to the end');
  assert.equal(record.coordinate, 'LINEAR_GAMMA');
  assert.equal(record.feModel.options.plugFactor, 4, 'the app\'s cross-check settings');
  assert.equal(new Set(record.points.map((p) => `${p.gamma}:${p.beta}`)).size, SWEEP.gammas.length * SWEEP.betas.length, 'every geometry is recorded');
  for (const p of solved) {
    const now = calculateWrc537(sweepCase(p.gamma, p.beta, p.load));
    assert.ok(now.ok, `γ ${p.gamma} β ${p.beta} ${p.load}`);
    assert.ok(Math.abs(now.governing.stressIntensity - p.wrcMax) <= 1e-3 * p.wrcMax, `γ ${p.gamma} β ${p.beta} ${p.load}: WRC ${now.governing.stressIntensity} vs frozen ${p.wrcMax}`);
    assert.equal(classifyGamma(p.gamma).tier, p.tier);
    assert.equal(p.tier === 'INTERPOLATED', !ROWS.includes(p.gamma));
  }
}, `the record is complete (${solved.length} points solved), and the WRC 537 side is what the calculator gives now`);

// 2. Coverage.
ok(() => {
  assert.deepEqual(failed.map((f) => `γ ${f.gamma} β ${f.beta}`), ['γ 75 β 0.1', 'γ 100 β 0.2', 'γ 100 β 0.3']);
  assert.ok(failed.every((f) => /^NOZZLE_FE_NOT_ACCEPTED/u.test(f.failed)));
  const all = deviations('LINEAR_GAMMA');
  assert.equal(all.length, 45);
  assert.equal(all.filter((d) => !d.skipped).length, 30, '30 of 45 interpolated points tested');
}, 'coverage: FE could not solve γ 75 at β 0.1 and γ 100 at β 0.2 and 0.3; 30 of 45 interpolated points are tested');

// 3. Linear in γ, the default.
ok(() => {
  const rows = deviations('LINEAR_GAMMA').filter((d) => !d.skipped);
  for (const d of rows) console.log(`    linear ${key(d)}: ratio ${d.ratio.toFixed(3)}, trend ${d.trend.toFixed(3)}, ${pct(d)}`);
  for (const d of rows) assert.ok(d.deviation <= 0.01, `${key(d)}: ${pct(d)} above the trend (unconservative)`);
  assert.deepEqual(rows.filter((d) => Math.abs(d.deviation) > TOLERANCE).map(key), ['β 0.3 Ml γ 30', 'β 0.3 Ml γ 40'], 'only these two exceed 10%, both conservative');
}, 'linear in γ: never above the FE trend by more than 1% (conservative); outside 10% only at β 0.3, ML, γ 30 and 40');

// 4. Log γ.
ok(() => {
  const rows = deviations('LOG_GAMMA').filter((d) => !d.skipped);
  const worst = rows.reduce((m, d) => (Math.abs(d.deviation) > Math.abs(m.deviation) ? d : m));
  for (const d of rows) assert.ok(Math.abs(d.deviation) <= TOLERANCE, `log γ ${key(d)}: ${pct(d)}`);
  console.log(`    log γ: all ${rows.length} within ${100 * TOLERANCE}%; worst ${key(worst)}, ${pct(worst)}`);
}, `log γ: every tested point within ${100 * TOLERANCE}% of the FE trend`);

console.log(`wrc gamma sweep: ${passed} checks passed`);
