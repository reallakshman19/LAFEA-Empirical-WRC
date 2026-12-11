/**
 * The modeller's two sample models (src/app/modeller/samples.js), loaded from the toolbar icons.
 *  1. Each is a valid local-stress/1 document: unique ids, no evaluation diagnostics, and a JSON round trip
 *     through restoreDocument gives the same document.
 *  2. Each ends in a WRC 537 screen the unchanged calculator accepts (source-qualified), with the governing
 *     stress frozen here, so a change to the samples or to the modeller → WRC bridge shows up.
 *  3. The nozzle is built by the cylinder-nozzle recipe (bore cut, opened host); the trunnion is external.
 *  4. An unknown sample id is refused.
 */
import assert from 'node:assert/strict';
import { MODELLER_SAMPLES, sampleFeatures } from '../src/app/modeller/samples.js';
import { createDocument, createEvaluator, restoreDocument } from '../src/app/modeller/document.js';
import { operations } from '../src/app/modeller/analytic-operations.js';
import { wrcScreenPlan } from '../src/app/modeller/wrc-screen.js';
import { WRC_TIER, calculateWrc537 } from '../src/app/wrc/wrc-calc.js';

const frozen = {
  'trunnion-on-pipe': { features: 9, location: 'Au', stress: 32.082, attachmentType: 'TRUNNION' },
  'nozzle-on-pipe': { features: 14, location: 'Al', stress: 17.702, attachmentType: 'ROUND' },
};
assert.deepEqual(MODELLER_SAMPLES.map((s) => s.id), Object.keys(frozen));
for (const sample of MODELLER_SAMPLES) {
  const want = frozen[sample.id];
  assert.ok(sample.title && sample.description && /<(rect|path)\b/u.test(sample.icon), `${sample.id}: title, description, icon`);
  const doc = createDocument(sampleFeatures(sample.id), 0);
  assert.equal(doc.features.length, want.features, `${sample.id}: feature count`);
  assert.equal(new Set(doc.features.map((f) => f.id)).size, doc.features.length, `${sample.id}: unique ids`);
  assert.deepEqual(restoreDocument(JSON.stringify(doc)), doc, `${sample.id}: round trip`);
  const { values, diagnostics } = createEvaluator(operations).evaluate(doc);
  assert.equal(diagnostics.size, 0, `${sample.id}: ${[...diagnostics.values()].join('; ')}`);
  const screens = wrcScreenPlan(doc, values);
  assert.equal(screens.length, 1);
  assert.equal(screens[0].state, 'ready', screens[0].reason);
  assert.equal(screens[0].input.attachmentType, want.attachmentType);
  const r = calculateWrc537(screens[0].input);
  assert.equal(r.ok, true, JSON.stringify(r.reasons));
  assert.equal(r.tier, WRC_TIER.SOURCE_QUALIFIED);
  assert.equal(r.governing.location, want.location, `${sample.id}: governing point`);
  assert.ok(Math.abs(r.governing.stressIntensity - want.stress) < 5e-4, `${sample.id}: ${r.governing.stressIntensity}`);
}
const nozzle = sampleFeatures('nozzle-on-pipe');
assert.ok(nozzle.some((f) => f.id === 'nozzle-opened-host' && f.op === 'subtract'), 'the nozzle bore is cut by the recipe');
assert.ok(!sampleFeatures('trunnion-on-pipe').some((f) => f.op === 'subtract'), 'the trunnion does not cut the pipe');
assert.throws(() => sampleFeatures('nope'), /Unknown sample/u);
console.log('lafea-modeller-samples-check: PASS (2 samples evaluate cleanly, round trip, and reach the WRC calculator)');
