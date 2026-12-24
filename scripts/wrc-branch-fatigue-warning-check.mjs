/**
 * The Branch tab's warning that its fatigue screen reads the out-of-plane moment low (docs/BRANCH.md section 6).
 *  1. The figures in the words are those of public/calculix/sizes.json, worked out here again from the raw stresses:
 *     the main run (no weld) against the welded solids, on every branch in the file.
 *  2. The words carry every figure, name what was not compared, and claim no more than the file holds.
 *  3. The tab shows them, above the fatigue section and whatever the case (the page itself: e2e/branch-calculator.spec.js).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NO_WELD_AGAINST_SOLID as F, branchFatigueWarning } from '../src/app/branch/branch-fatigue-basis.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };

const rows = JSON.parse(read('public/calculix/sizes.json')).rows.filter((r) => r.family === 'branch-weld');
const off = (load) => rows.map((r) => r.across.main[load] / r.across.solid[load] - 1);
const pct = (v) => Math.round(Math.abs(v) * 100);
{
  const mc = off('MC');
  const ml = off('ML');
  // Low: by more than the 3 % the results page takes as agreement.
  const low = mc.filter((v) => v < -0.03);
  assert.equal(rows.length, F.branches, 'the number of branches compared');
  assert.ok(rows.every((r) => !r.pad), 'none of them has a pad');
  assert.deepEqual({ low: low.length, leastLow: pct(Math.max(...low)), mostLow: pct(Math.min(...low)), highest: pct(Math.max(...mc)) }, { ...F.outOfPlane }, 'out-of-plane');
  assert.ok(Math.max(...mc) > 0, 'the highest out-of-plane reading is high, not low');
  assert.deepEqual({ mostLow: pct(Math.min(...ml)), highest: pct(Math.max(...ml)) }, { ...F.inPlane }, 'in-plane');
  const worst = 1 / (1 + Math.min(...mc)); // the allowed range goes with 1/stress, the life with its cube
  assert.equal(pct(worst - 1), F.allowedRangeOver, 'the allowed range too large by');
  assert.equal(Number((worst ** 3).toFixed(1)), F.lifeOver, 'the life too long by');
  console.log(`  no weld against the welded solid, MC: ${mc.map((v) => `${(v * 100).toFixed(1)} %`).join(', ')}`);
  console.log(`  ML: ${ml.map((v) => `${(v * 100).toFixed(1)} %`).join(', ')}`);
  ok('1. the warning\'s figures are the results file\'s');
}
{
  const { title, text } = branchFatigueWarning();
  assert.match(title, /^Warning: .*out-of-plane.*unsafe/u);
  for (const words of [`${F.outOfPlane.leastLow} to ${F.outOfPlane.mostLow} % low on ${F.outOfPlane.low} of them`, `on ${F.branches} branches without a pad`, `up to ${F.allowedRangeOver} % too large`, `up to about ${F.lifeOver} times too long`, `from ${F.inPlane.mostLow} % low to ${F.inPlane.highest} % high`, 'has no weld in it', 'Torsion, and a branch with a pad, were not compared']) assert.ok(text.includes(words), `the words hold "${words}"`);
  ok('2. the words carry the figures and what was not compared');
}
{
  const panel = read('src/app/branch/branch-panel.js');
  const at = panel.indexOf('data-role="branch-fatigue-warning"');
  assert.ok(at > 0, 'the tab has the warning');
  assert.ok(at < panel.indexOf('data-role="branch-fatigue"'), 'above the fatigue section');
  assert.match(panel, /data-role="branch-fatigue-warning">\$\{fatigueWarningHtml\(\)\}</u, 'with its words');
  assert.doesNotMatch(panel.match(/<div[^>]*data-role="branch-fatigue-warning"/u)[0], /hidden/u, 'never hidden');
  ok('3. the tab shows it above the fatigue screen');
}
console.log(`wrc-branch-fatigue-warning-check: ${checks} checks passed`);
