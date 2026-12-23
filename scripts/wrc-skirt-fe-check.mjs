/**
 * Vessel skirt, the axisymmetric FE (src/app/skirt/skirt-axi.js, skirt-fe.js, skirt-bench.js). The tolerances were
 * written down before the first FE run (2026-12-20 10:14 Muscat, docs/SKIRT.md); a result outside its tolerance is a
 * recorded miss: it is printed as MISS and frozen, so it cannot quietly get worse, and it does not fail the check.
 *  1. T1 radial conduction in a hollow cylinder (thin and thick): nodal T within 0.1 % of (Ti − To).
 *  2. T2 the skirt as a fin (K 1 and K 2.7 on the workbook's skirt): mid-wall T within 1 % of θ0, F within 1 %.
 *  3. T3 thermal stress in a long thick cylinder (Timoshenko and Goodier §150): σθ, σz at both faces within 2 %; σr's
 *     peak within 3 % (MISS on the benchmark's 8 elements: 3.5 %, recorded). It is the mesh: 16 elements give 0.55 %.
 *  4. T4 a thin cylinder with an imposed e^(−m x) temperature against shell theory: w within 2 % of R·α·θ0, axial
 *     bending at one wall from the top within 5 %, mid-wall hoop within 3 % (two decay rates).
 *  5. E1 every solve: equilibrium residual ≤ 1e-8, heat in = heat out within 0.5 %.
 *  6. J1 the junction model on the workbook's sample (no tolerance: a comparison), frozen, both meshes.
 *  7. The model's refusals.
 */
import assert from 'node:assert/strict';
import { benchT1, benchT2, benchT3, benchT4 } from '../src/app/skirt/skirt-bench.js';
import { buildSkirtMesh, skirtFeSpec, solveSkirtFe } from '../src/app/skirt/skirt-fe.js';
import { finM } from '../src/app/skirt/skirt-hand.js';
import { DEFAULT_SKIRT_CASE, feSkirtInput, runSkirtCase, skirtFeComparison } from '../src/app/skirt/skirt-case.js';

let checks = 0;
const misses = [];
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const within = (value, tol, what) => assert.ok(value <= tol, `${what}: ${value} over ${tol}`);
const frozen = (value, expected, tol, what) => assert.ok(Math.abs(value - expected) <= tol * Math.max(1, Math.abs(expected)), `${what}: ${value} vs frozen ${expected}`);
const p = (v) => `${(v * 100).toFixed(2)} %`;

// 1. T1.
{
  const thin = benchT1({ a: 500, b: 520 });
  const thick = benchT1({ a: 100, b: 200 });
  within(thin.error, 0.001, 'T1 thin'); within(thick.error, 0.001, 'T1 thick');
  within(thin.heatError, 0.005, 'T1 thin heat'); within(thick.heatError, 0.005, 'T1 thick heat');
  within(Math.max(thin.residual, thick.residual), 1e-8, 'T1 residual');
  ok(`1 T1 radial conduction: thin ${thin.error.toExponential(1)}, thick ${thick.error.toExponential(1)} of ΔT (tolerance 1e-3); heat ${thick.heatError.toExponential(1)}`);
}

// 2. T2.
{
  const out = [1, 2.7].map((K) => ({ K, ...benchT2({ m: finM(K, 18) }) }));
  for (const r of out) {
    within(r.error, 0.01, `T2 K ${r.K}`);
    within(r.Ferror, 0.01, `T2 F K ${r.K}`);
    within(r.balance, 0.005, 'T2 heat balance');
    within(r.residual, 1e-8, 'T2 residual');
  }
  ok(`2 T2 the fin: K 1 ${p(out[0].error)} of θ0, F ${p(out[0].Ferror)}; K 2.7 ${p(out[1].error)}, F ${p(out[1].Ferror)} (tolerance 1 %)`);
}

// 3. T3.
{
  const r = benchT3({});
  for (const [key, label] of [['hoopInner', 'σθ inside'], ['hoopOuter', 'σθ outside'], ['axialInner', 'σz inside'], ['axialOuter', 'σz outside']]) within(r[key], 0.02, `T3 ${label}`);
  within(r.residual, 1e-8, 'T3 residual');
  // The closed form itself: σr free at both faces, σz = σr + σθ.
  assert.ok(Math.abs(r.values.exIn.sr) < 1e-9 && Math.abs(r.values.exOut.sr) < 1e-9);
  if (r.radialPeak > 0.03) {
    misses.push(`T3 σr peak ${p(r.radialPeak)} against 3 % (8 Q8 through a wall as thick as the bore's radius)`);
    frozen(r.radialPeak, 0.0348, 0.002, 'T3 σr peak, recorded miss');
  }
  ok(`3 T3 thick cylinder: σθ ${p(r.hoopInner)} / ${p(r.hoopOuter)}, σz ${p(r.axialInner)} / ${p(r.axialOuter)} (tolerance 2 %); σr peak ${p(r.radialPeak)}${r.radialPeak > 0.03 ? ' MISS (recorded)' : ''}`);
}

// 3b. Why T3 misses (2026-12-23): σr's error falls with the mesh and is inside the tolerance from 16 elements; on a wall as
// thin as a skirt's, with the tab's 4 elements, it is a small part of the hoop stress.
{
  const errors = [4, 8, 16, 32].map((nr) => benchT3({ nr }).radialPeak);
  errors.slice(1).forEach((e, i) => assert.ok(e < errors[i] / 3, `T3 σr: each doubling cuts the error at least threefold (${errors.map(p).join(', ')})`));
  within(errors[2], 0.03, 'T3 σr peak with 16 elements');
  const shares = [1000, 500].map((a) => {
    const { values: v } = benchT3({ a, b: a + 18, length: 2000, nr: 4 });
    return Math.abs(v.feMin - v.exMin) / Math.abs(v.exIn.st);
  });
  for (const share of shares) within(share, 0.002, 'σr error on a skirt\'s wall, as a share of the hoop stress');
  ok(`3b T3's miss is the mesh: σr peak ${errors.map(p).join(', ')} with 4, 8, 16, 32 elements; on an 18 mm wall at 1000 and 500 mm radius, 4 elements, ${shares.map(p).join(' and ')} of the hoop stress`);
}

// 4. T4.
{
  const out = [150, 500].map((len) => benchT4({ m: 1 / len }));
  for (const r of out) {
    within(r.wError, 0.02, 'T4 w');
    within(r.bending.error, 0.05, 'T4 bending');
    within(r.hoop.error, 0.03, 'T4 hoop');
    within(r.residual, 1e-8, 'T4 residual');
  }
  ok(`4 T4 thin cylinder vs shell theory: m = 1/150 mm: w ${p(out[0].wError)}, bending ${p(out[0].bending.error)}, hoop ${p(out[0].hoop.error)}; m = 1/500 mm: ${p(out[1].wError)}, ${p(out[1].bending.error)}, ${p(out[1].hoop.error)}`);
}

// 5 and 6. J1 on the workbook's sample, both meshes.
const spec = skirtFeSpec(feSkirtInput(DEFAULT_SKIRT_CASE));
const results = [0, 1].map((level) => solveSkirtFe(spec, { level }));
{
  for (const r of results) {
    within(r.heat.balance, 0.005, 'E1 heat balance');
    within(Math.max(r.heat.residual, r.elasticResidual), 1e-8, 'E1 residual');
    assert.ok(Math.abs(r.baseReaction) < 1e-6 * r.nodes, 'thermal only: the base carries no net force');
  }
  ok(`5 E1 every solve: heat balance ${Math.max(...results.map((r) => r.heat.balance)).toExponential(1)}, residual ≤ ${Math.max(...results.map((r) => Math.max(r.heat.residual, r.elasticResidual))).toExponential(1)}`);
}
{
  const hand = runSkirtCase(DEFAULT_SKIRT_CASE);
  const c = skirtFeComparison(results, hand);
  const [l0, l1] = results;
  frozen(l1.skirtTopC, 78.2084, 1e-5, 'skirt top °C');
  frozen(l1.F, 0.172259, 1e-5, 'F');
  frozen(l1.growthMm, 0.353163, 1e-5, 'growth');
  frozen(l1.sections[0].axial.bending, 20.8132, 1e-5, 'axial bending at the top');
  frozen(l1.sections[1].membranePlusBending, 17.7487, 1e-5, 'M+B at half a wall');
  frozen(l0.sections[0].axial.bending, 21.2352, 1e-5, 'axial bending at the top, coarse');
  frozen(l1.peak.skirt, 24.8509, 1e-5, 'corner peak');
  assert.ok(Math.abs(c.top.change) < 0.03, 'the linearised bending at the top changes under 3 % with the mesh');
  assert.ok(c.peakChange > 0.3, 'the corner peak does not converge (a sharp corner)');
  const ratio = c.top.axialBending / c.shellTopBending;
  assert.ok(ratio > 0.4 && ratio < 0.65, `"about half" of the rigid-vessel estimate: ${ratio}`);
  assert.ok(c.F.fe < c.F.fin && c.F.fin < c.F.workbook, 'FE below fin below workbook on the sample');
  const withS = skirtFeComparison(results, runSkirtCase({ ...DEFAULT_SKIRT_CASE, design: { ...DEFAULT_SKIRT_CASE.design, S: 138 } }));
  frozen(withS.screen.value, Math.max(l1.sections[0].membranePlusBending, l1.sections[1].membranePlusBending), 1e-12, 'screen takes the larger section');
  frozen(withS.screen.ratio, withS.screen.value / 414, 1e-12, 'screen ÷ 3·S');
  assert.equal(c.screen, null, 'no screen without S');
  ok(`6 J1 the sample (comparison, frozen): skirt top ${l1.skirtTopC.toFixed(2)} °C, F ${l1.F.toFixed(4)} (fin ${c.F.fin.toFixed(4)}, workbook ${c.F.workbook.toFixed(4)}), growth ${l1.growthMm.toFixed(3)} mm (workbook ${c.growth.workbook.toFixed(3)}); axial bending at the top ${l1.sections[0].axial.bending.toFixed(1)} MPa = ${ratio.toFixed(2)} × the rigid-vessel estimate ${c.shellTopBending.toFixed(1)}; mesh change ${p(c.top.change)}; corner peak ${l0.peak.skirt.toFixed(1)} → ${l1.peak.skirt.toFixed(1)}; with S 138 MPa the thermal range is ${withS.screen.ratio.toFixed(3)} × 3·S`);
}

// 7. Refusals and the mesh.
{
  const base = feSkirtInput(DEFAULT_SKIRT_CASE);
  assert.throws(() => skirtFeSpec({ ...base, headWall: 25 }), /head's wall reaches past/u);
  assert.throws(() => skirtFeSpec({ ...base, topC: 20 }), /hotter than ambient/u);
  assert.throws(() => skirtFeSpec({ ...base, skirtHeight: 50 }), /four walls high/u);
  assert.throws(() => skirtFeSpec({ ...base, alpha: Number.NaN }), /Expansion coefficient/u);
  // A skirt standing out from the shell, and a thinner head: the mesh still joins (one connected body).
  const { mesh } = buildSkirtMesh(skirtFeSpec({ ...base, skirtInsideRadius: 1024, headWall: 14, skirtWall: 12 }), 1);
  const parent = Array.from({ length: mesh.r.length }, (_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (const ids of mesh.elements) for (const id of ids) parent[find(id)] = find(ids[0]);
  assert.equal(new Set(mesh.elements.flat().map(find)).size, 1, 'one connected body');
  ok('7 refusals (head past the skirt, not hotter, short skirt, no α) and a skirt standing out from the shell still one body');
}

for (const m of misses) console.log(`MISS (recorded) ${m}`);
console.log(`vessel skirt FE check: ${checks}/8 PASS${misses.length ? `, ${misses.length} recorded miss` : ''}`);
