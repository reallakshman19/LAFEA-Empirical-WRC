#!/usr/bin/env node
/**
 * Phase 8.2: why probe LAME-R90-T30-SX converges in an oscillating way on the strongly distorted Q8 mesh
 * (lafea-plane-strain-bbar-lame-check.mjs, KNOWN). A diagnosis, not a check: it asserts nothing about the
 * outcome and is not picked up by check:all (no -check suffix). It reuses the check's own fixture, so the
 * meshes, solves and probes are the check's, at ν 0.3 only (about 20 s instead of 24 minutes).
 *
 * Sections:
 *  1. The failing series and its neighbours: every σx probe on Q8 at the three distortions and on T6 at
 *     STRONG, levels L1–L4. Value, Lamé value, error, the containing element and the probe's parent
 *     coordinates, and the classification on the finest three levels (the check's own convergence code).
 *  2. (a) Finding the point: the parent coordinates per level (in 1), and whether they drift.
 *  3. (b) Reading the stress: the same element's 2 × 2 Gauss points (where Q8 stresses are most accurate):
 *     their error against Lamé, level by level. And the probe's error measured against the stress scale
 *     (σθ), not against σx itself.
 *  4. (c) The element: the stress at a FIXED place in the element (the probe's L2 parent coordinates),
 *     level by level, against Lamé there; and the same probe on the REGULAR mesh (in 1).
 *  5. One level finer than the frozen ladder (L5, h = 1.25 mm, diagnosis only): the classification on
 *     L3–L5, and a fit of the error to c2·h² + c3·h³ on L3–L4 with its prediction for L2 and L5.
 *
 * Usage: node scripts/lafea-q8-distortion-diagnosis.mjs [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LAFEA_CONTINUUM_PROBE_CONVERGENCE_DEFINITION_SCHEMA,
  LAFEA_CONTINUUM_PROBE_CONVERGENCE_OBSERVATIONS_SCHEMA,
  createLafeaContinuumProbeConvergenceDefinition,
  createLafeaContinuumProbeConvergenceObservations,
  evaluateLafeaContinuumProbeConvergence,
} from '../src/workspace/lafea-continuum-probe-convergence.js';
import { evaluateLafeaContinuumPhysicalProbe } from '../src/workspace/lafea-continuum-physical-probe.js';
import { executeLameBbarQualificationCase, lameOracle } from './lib/lafea-plane-strain-bbar-lame-fixture.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8'));
const definition = readJson('validation/lafea-incompressible/plane-strain-bbar-v1.json');
const policy = readJson('validation/lafea-incompressible/plane-strain-bbar-convergence-v1.json');
const meshPolicy = readJson('validation/lafea-incompressible/plane-strain-bbar-probe-mesh-policy-v1.json');
const benchmark = definition.benchmarks.THICK_CYLINDER;
const LEVELS = benchmark.meshLadder.levels;
const NU = 0.3;
const SX_PROBES = benchmark.fixedPhysicalProbes.filter((p) => p.quantityId === 'STRESS_SIGMA_X');
const distortion = (id) => definition.distortionMatrix.find((d) => d.distortionId === id);
const asJson = process.argv.includes('--json');
const out = { schema: 'lafea-q8-distortion-diagnosis/v1', nu: NU, series: [], fixedPlace: [], gauss: [] };
const say = (text = '') => { if (!asJson) console.log(text); };

/** Exact Lamé stresses at any physical point (the oracle's formulas, at (x, y)). */
function lameAt(x, y) {
  const r = Math.hypot(x, y);
  const theta = Math.atan2(y, x);
  const o = lameOracle(definition, NU, { r, thetaDegrees: theta * 180 / Math.PI, quantityId: 'STRESS_SIGMA_X', units: 'MPa' });
  const c = Math.cos(theta); const s = Math.sin(theta);
  return {
    sigmaX: o.expectedValue,
    sigmaY: o.sigmaR * s * s + o.sigmaTheta * c * c,
    tauXY: (o.sigmaR - o.sigmaTheta) * s * c,
    sigmaR: o.sigmaR,
    sigmaTheta: o.sigmaTheta,
  };
}
/** Q8 serendipity shape functions, node order c1 c2 c3 c4 m12 m23 m34 m41 (the fixture's order). */
function q8Shape(xi, eta) {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const n = corners.map(([a, b]) => 0.25 * (1 + a * xi) * (1 + b * eta) * (a * xi + b * eta - 1));
  n.push(0.5 * (1 - xi * xi) * (1 - eta)); // m12 (eta = -1)
  n.push(0.5 * (1 + xi) * (1 - eta * eta)); // m23 (xi = +1)
  n.push(0.5 * (1 - xi * xi) * (1 + eta)); // m34 (eta = +1)
  n.push(0.5 * (1 - xi) * (1 - eta * eta)); // m41 (xi = -1)
  return n;
}
function mapQ8(run, elementId, xi, eta) {
  const element = run.mesh.elements.find((e) => e.elementId === elementId);
  const byId = new Map(run.mesh.nodes.map((n) => [n.nodeId, n]));
  const n = q8Shape(xi, eta);
  return element.nodeIds.reduce((p, id, i) => ({ x: p.x + n[i] * byId.get(id).x, y: p.y + n[i] * byId.get(id).y }), { x: 0, y: 0 });
}
/** The FE stress at a physical point, through the same evaluator the check uses. */
function feStressAt(run, template, x, y, tag) {
  const { probeIdentityHash: _hash, ...raw } = template;
  const evidence = evaluateLafeaContinuumPhysicalProbe(run.stage, {
    ...raw, probeId: `${template.probeId}/DIAG/${tag}`, physicalCoordinate: { x, y },
  });
  return evidence;
}
function classify(probeId, evidenceByLevel, label, ladder = LEVELS) {
  const levels = ladder.slice(-policy.minimumUsefulLevels);
  const evidence = evidenceByLevel.slice(-policy.minimumUsefulLevels);
  const conv = createLafeaContinuumProbeConvergenceDefinition({
    schema: LAFEA_CONTINUUM_PROBE_CONVERGENCE_DEFINITION_SCHEMA,
    studyId: `DIAG/${label}/${probeId}`,
    quantityIdentityHash: evidence[0].quantityIdentityHash,
    refinementRatio: policy.refinementRatio,
    gciSafetyFactor: policy.gciSafetyFactor,
    nearZeroAbsolute: policy.nearZeroAbsoluteByQuantityClass.STRESS_MPA,
    orderStabilityRelativeTolerance: policy.orderStabilityRelativeTolerance,
    levels: levels.map((l) => ({ levelId: l.levelId, h: l.targetElementLength })),
  });
  const obs = createLafeaContinuumProbeConvergenceObservations({
    schema: LAFEA_CONTINUUM_PROBE_CONVERGENCE_OBSERVATIONS_SCHEMA,
    studyId: conv.studyId,
    definitionHash: conv.semanticHash,
    levels: levels.map((l, i) => ({ levelId: l.levelId, evidence: evidence[i] })),
  });
  return evaluateLafeaContinuumProbeConvergence(conv, obs);
}
/** Simple reading of a 3-value sequence: differences, monotone or not, observed order. */
function trend(values) {
  const [a, b, c] = values.slice(-3);
  const d1 = b - a; const d2 = c - b;
  const monotone = Math.sign(d1) === Math.sign(d2) && Math.abs(d2) < Math.abs(d1);
  const order = monotone ? Math.log2(Math.abs(d1 / d2)) : null;
  return { d1, d2, monotone, order };
}
const f = (v, n = 4) => (v === null || v === undefined ? '—' : Number(v).toExponential(n - 1));
const pct = (v) => `${(v * 100).toFixed(3)}%`;

const runs = new Map();
function runsFor(elementType, distortionId) {
  const key = `${elementType}/${distortionId}`;
  if (!runs.has(key)) {
    runs.set(key, LEVELS.map((level) => executeLameBbarQualificationCase(definition, meshPolicy, {
      elementType, poissonRatio: NU, level, distortion: distortion(distortionId),
    })));
  }
  return runs.get(key);
}

// 1 and 2. The series, with parent coordinates
say('== 1. σx probes, ν 0.3, levels L1–L4 (h 20 / 10 / 5 / 2.5 mm); classification on L2–L4');
for (const [elementType, distortionId] of [['Q8', 'REGULAR'], ['Q8', 'MODERATE'], ['Q8', 'STRONG_QUALIFIED'], ['T6', 'STRONG_QUALIFIED']]) {
  const series = runsFor(elementType, distortionId);
  for (const probe of SX_PROBES) {
    const exact = lameOracle(definition, NU, probe);
    const evidence = series.map((run) => run.probes.find((p) => p.probe.probeId === probe.probeId));
    const conv = classify(probe.probeId, evidence, `${elementType}/${distortionId}`);
    const rows = evidence.map((e, i) => ({
      levelId: LEVELS[i].levelId,
      value: e.authoritativeValue,
      error: e.authoritativeValue - exact.expectedValue,
      relativeError: (e.authoritativeValue - exact.expectedValue) / Math.abs(exact.expectedValue),
      errorOverStressScale: (e.authoritativeValue - exact.expectedValue) / Math.abs(exact.sigmaTheta),
      elementId: e.mapping.elementId,
      xi: e.mapping.naturalCoordinates.xi,
      eta: e.mapping.naturalCoordinates.eta,
    }));
    out.series.push({ elementType, distortionId, probeId: probe.probeId, exact: exact.expectedValue, sigmaTheta: exact.sigmaTheta, classification: conv.classification, observedOrder: conv.observedOrder ?? null, rows });
    say(`\n${elementType} ${distortionId} ${probe.probeId}: exact σx ${exact.expectedValue.toFixed(6)} MPa (σθ ${exact.sigmaTheta.toFixed(4)}) → ${conv.classification}${conv.observedOrder ? `, order ${conv.observedOrder.toFixed(2)}` : ''}`);
    for (const r of rows) {
      say(`  ${r.levelId}  σx ${r.value.toFixed(7)}  error ${f(r.error)} (${pct(r.relativeError)} of σx, ${pct(r.errorOverStressScale)} of σθ)  ${r.elementId} ξ ${r.xi.toFixed(4)} η ${r.eta.toFixed(4)}`);
    }
  }
}

// 3. (b) The containing element's Gauss points, on the failing series
const G = 1 / Math.sqrt(3);
const GAUSS = [[-G, -G], [G, -G], [G, G], [-G, G]];
const failing = runsFor('Q8', 'STRONG_QUALIFIED');
const template = failing[0].probes.find((p) => p.probe.probeId === 'LAME-R90-T30-SX').probe;
say('\n== 3. (b) Q8 STRONG, the element holding LAME-R90-T30-SX: σx error at its 2 × 2 Gauss points');
failing.forEach((run, i) => {
  const probe = run.probes.find((p) => p.probe.probeId === 'LAME-R90-T30-SX');
  const errors = GAUSS.map(([xi, eta], k) => {
    const pt = mapQ8(run, probe.mapping.elementId, xi, eta);
    const e = feStressAt(run, template, pt.x, pt.y, `G${k}`);
    return e.authoritativeValue - lameAt(pt.x, pt.y).sigmaX;
  });
  out.gauss.push({ levelId: LEVELS[i].levelId, elementId: probe.mapping.elementId, errors });
  say(`  ${LEVELS[i].levelId}  ${probe.mapping.elementId}  Gauss-point σx errors ${errors.map((e) => f(e)).join(' ')}  max |error| ${f(Math.max(...errors.map(Math.abs)))}`);
});

// 4. (c) A fixed place in the element: the probe's L2 parent coordinates, on every level
const anchor = failing[1].probes.find((p) => p.probe.probeId === 'LAME-R90-T30-SX').mapping.naturalCoordinates;
say(`\n== 4. (c) Q8 STRONG: σx at a fixed place in the probe's element (ξ ${anchor.xi.toFixed(4)}, η ${anchor.eta.toFixed(4)}, the L2 parent coordinates)`);
const fixedValues = [];
const fixedEvidence = [];
failing.forEach((run, i) => {
  const probe = run.probes.find((p) => p.probe.probeId === 'LAME-R90-T30-SX');
  const pt = mapQ8(run, probe.mapping.elementId, anchor.xi, anchor.eta);
  const e = feStressAt(run, template, pt.x, pt.y, 'FIXED');
  const error = e.authoritativeValue - lameAt(pt.x, pt.y).sigmaX;
  fixedValues.push(error);
  fixedEvidence.push(e);
  out.fixedPlace.push({ levelId: LEVELS[i].levelId, x: pt.x, y: pt.y, value: e.authoritativeValue, error });
  say(`  ${LEVELS[i].levelId}  at (${pt.x.toFixed(4)}, ${pt.y.toFixed(4)})  σx ${e.authoritativeValue.toFixed(7)}  error ${f(error)}`);
});
const fixedTrend = trend(fixedValues);
say(`  error trend over L2–L4: ${fixedTrend.monotone ? `shrinks steadily, order ${fixedTrend.order.toFixed(2)}` : 'not steady'}`);
out.fixedPlaceErrorTrend = fixedTrend;

// 5. One level finer (diagnosis only; the frozen ladder stops at L4)
const L5 = { levelId: 'L5-DIAGNOSIS', targetElementLength: LEVELS.at(-1).targetElementLength / 2 };
// The fixture accepts only the frozen ladder's levels, so L5 is added to an in-memory copy (the file is unchanged).
const extended = structuredClone(definition);
extended.benchmarks.THICK_CYLINDER.meshLadder.levels.push(L5);
const run5 = executeLameBbarQualificationCase(extended, meshPolicy, {
  elementType: 'Q8', poissonRatio: NU, level: L5, distortion: distortion('STRONG_QUALIFIED'),
});
const failingEvidence = [...failing, run5].map((run) => run.probes.find((p) => p.probe.probeId === 'LAME-R90-T30-SX'));
const exact90 = lameOracle(definition, NU, SX_PROBES.find((p) => p.probeId === 'LAME-R90-T30-SX')).expectedValue;
const conv5 = classify('LAME-R90-T30-SX', failingEvidence, 'Q8/STRONG_QUALIFIED/L3-L5', [...LEVELS, L5]);
const e = failingEvidence.map((ev) => ev.authoritativeValue - exact90);
const hs = [...LEVELS, L5].map((l) => l.targetElementLength);
// c2·h² + c3·h³ through L3 and L4
const [h3, h4] = [hs[2], hs[3]];
const det = h3 ** 2 * h4 ** 3 - h4 ** 2 * h3 ** 3;
const c2 = (e[2] * h4 ** 3 - e[3] * h3 ** 3) / det;
const c3 = (h3 ** 2 * e[3] - h4 ** 2 * e[2]) / det;
const fit = (h) => c2 * h * h + c3 * h ** 3;
out.finerLevel = {
  h: L5.targetElementLength, value: failingEvidence[4].authoritativeValue, error: e[4],
  parent: failingEvidence[4].mapping.naturalCoordinates, classificationL3toL5: conv5.classification,
  observedOrderL3toL5: conv5.observedOrder ?? null, fit: { c2, c3, predictedL2: fit(hs[1]), predictedL5: fit(hs[4]) },
};
say(`
== 5. Q8 STRONG LAME-R90-T30-SX with one more level (h = ${L5.targetElementLength} mm, diagnosis only)`);
say(`  L5  σx ${failingEvidence[4].authoritativeValue.toFixed(7)}  error ${f(e[4])}  ξ ${failingEvidence[4].mapping.naturalCoordinates.xi.toFixed(4)} η ${failingEvidence[4].mapping.naturalCoordinates.eta.toFixed(4)}`);
say(`  classification on L3–L5: ${conv5.classification}${conv5.observedOrder ? `, order ${conv5.observedOrder.toFixed(2)}` : ''}`);
say(`  error ≈ c2·h² + c3·h³ through L3, L4: c2 ${f(c2)}, c3 ${f(c3)} (the two terms are equal at h = ${Math.abs(c2 / c3).toFixed(1)} mm)`);
say(`  predicted L2 error ${f(fit(hs[1]))} (observed ${f(e[1])}); predicted L5 ${f(fit(hs[4]))} (observed ${f(e[4])})`);

// Summary of the failing probe
const failingRow = out.series.find((s) => s.elementType === 'Q8' && s.distortionId === 'STRONG_QUALIFIED' && s.probeId === 'LAME-R90-T30-SX');
const errs = failingRow.rows.map((r) => Math.abs(r.error));
out.summary = {
  classification: failingRow.classification,
  absoluteErrorShrinksEveryLevel: errs.every((e, i) => i === 0 || e < errs[i - 1]),
  absoluteErrors: errs,
  parentCoordinates: failingRow.rows.map((r) => [r.xi, r.eta]),
};
say(`\n== Summary: LAME-R90-T30-SX on Q8 STRONG is ${failingRow.classification}; |error| by level ${errs.map((e) => f(e)).join(' / ')}`
  + ` (${out.summary.absoluteErrorShrinksEveryLevel ? 'shrinks every level' : 'does not shrink every level'})`);
if (asJson) console.log(JSON.stringify(out, null, 2));
