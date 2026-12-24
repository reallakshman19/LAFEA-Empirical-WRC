/**
 * Roadmap 3.1 (docs/NATIVE-MESH-GATE.md): the native shell route's three densities judged by the app's convergence
 * verdict, and the CI gate over them. Made-up runs whose answers are known, so it runs without Gmsh or a browser:
 *  N1. An energy that converges at second order (E = E0·(1 + 0.02·(h/8)²)) on 8, 6 and 4 mm passes, with its
 *      Richardson value within 0.1 % of E0; the peak beside the ideal joint that grows on every mesh is SINGULAR.
 *  N2. A study (domain-size) row is not a density and is left out; a family is judged on its own three runs.
 *  N3. The gate: six families judged pass; one density not solved, two densities only, a diverging energy and a
 *      missing family each fail it, by name; an energy going up and down is reported, not failed.
 */
import assert from 'node:assert/strict';
import { densityVerdictLine, judgeNativeDensitySweep, nativeDensityGate } from '../src/app/modeller/native-density-verdict.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const SIZES = [8, 6, 4];
const FAMILIES = ['cylinder', 'elbow', 'sphere'].flatMap((family) => ['penetration', 'external'].map((intent) => ({ family, intent })));
const run = (family, intent, i, energy, peak, more = {}) => ({ family, intent, densityIndex: i, meshSizeMm: SIZES[i], study: false, state: 'solved', cases: [{ id: 'signed-0-1', energy, peakMPa: peak }], ...more });
const converging = (f, E0 = 4.25) => SIZES.map((h, i) => run(f.family, f.intent, i, E0 * (1 + 0.02 * (h / 8) ** 2), 40 + 5 * i));
const all = () => FAMILIES.flatMap((f) => converging(f));

// N1.
{
  const [j] = judgeNativeDensitySweep(converging(FAMILIES[0]));
  assert.equal(j.energy.verdict, 'PASS', j.energy.reason);
  assert.ok(Math.abs(j.energy.richardson / 4.25 - 1) < 1e-3, `Richardson ${j.energy.richardson}`);
  assert.equal(j.peak.verdict, 'SINGULAR');
  assert.deepEqual(j.meshSizesMm, SIZES);
  assert.match(densityVerdictLine(j), /cylinder penetration: h 8, 6, 4 mm; energy Pass/u);
}
ok('N1 a converging energy passes, the growing peak beside the joint is singular');

// N2.
{
  const rows = [...converging(FAMILIES[0]), { ...run('cylinder', 'penetration', 0, 99, 99), study: true, domainHalfMm: 36 }];
  const judged = judgeNativeDensitySweep(rows);
  assert.equal(judged.length, 1);
  assert.equal(judged[0].energy.verdict, 'PASS');
  const shuffled = [...converging(FAMILIES[1])].reverse();
  assert.deepEqual(judgeNativeDensitySweep(shuffled)[0].meshSizesMm, SIZES, 'coarsest first whatever the order');
}
ok('N2 study rows left out; runs put coarsest first');

// N3.
{
  assert.deepEqual(nativeDensityGate(judgeNativeDensitySweep(all())), { ok: true, failures: [] });
  const unsolved = all().map((r) => (r.family === 'elbow' && r.intent === 'external' && r.densityIndex === 2 ? { ...r, state: 'unresolved', reason: 'Native pair unresolved', cases: [] } : r));
  const g1 = nativeDensityGate(judgeNativeDensitySweep(unsolved));
  assert.equal(g1.ok, false); assert.match(g1.failures.join(' '), /elbow external: density 2: Native pair unresolved/u);
  const two = all().filter((r) => !(r.family === 'sphere' && r.intent === 'penetration' && r.densityIndex === 2));
  assert.match(nativeDensityGate(judgeNativeDensitySweep(two)).failures.join(' '), /sphere penetration: 2 densities, three are needed/u);
  const diverging = all().map((r) => (r.family === 'cylinder' && r.intent === 'external' ? { ...r, cases: [{ id: 'signed-0-1', energy: [1, 1.1, 1.4][r.densityIndex], peakMPa: 40 }] } : r));
  assert.match(nativeDensityGate(judgeNativeDensitySweep(diverging)).failures.join(' '), /cylinder external: energy diverging/u);
  const missing = all().filter((r) => r.family !== 'sphere' || r.intent !== 'external');
  assert.match(nativeDensityGate(judgeNativeDensitySweep(missing)).failures.join(' '), /5 family and joint series, 6 expected/u);
  const wobble = all().map((r) => (r.family === 'elbow' && r.intent === 'penetration' ? { ...r, cases: [{ id: 'signed-0-1', energy: [4.0, 4.2, 4.1][r.densityIndex], peakMPa: 40 }] } : r));
  const judged = judgeNativeDensitySweep(wobble);
  assert.equal(judged.find((j) => j.family === 'elbow' && j.intent === 'penetration').energy.verdict, 'NOT_CONVERGED');
  assert.equal(nativeDensityGate(judged).ok, true, 'oscillating is reported, not failed');
}
ok('N3 the gate fails by name, and reports an oscillating energy without failing');

console.log(`lafea-native-density-verdict-check: ${checks} pass`);
