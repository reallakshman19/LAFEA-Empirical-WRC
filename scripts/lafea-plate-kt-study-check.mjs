/**
 * Phase 8.1 (PL-09, KI-14): "Certify Kt", a convergence study on the peak stress at the hole edge.
 * (src/app/lafea/lafea-plate.js: plateKtLevels, plateKtStudyRequest; the optional per-level arc angle in
 * src/workspace/lafea-continuum-convergence-study.js and -workbench.js.)
 *
 * Checks:
 *  1. Levels: the coarsest is no larger than the hole; arc angle 7.5° × h / d, at most 15°.
 *  2. Refusals: no hole, no normal stress, a plate too big for the finest level.
 *  3. Contract: without the arc-angle field a study definition is unchanged (hash frozen from main at
 *     80bce7e); with it, bad angle sets are refused (missing or extra level, 0, over 180, not a number,
 *     coarser on a finer level).
 *  4. Arc angles that mesh: a level keeps its planned angle when its mesh passes the quality check, else the
 *     first of KT_ARC_TRIALS that does; with none, a plain reason. The Kt example keeps every planned angle.
 *  5. The Kt example (d = 20 mm, levels 20 / 10 / 5 mm): the study passes (MONOTONIC_CONVERGING), Kt on the
 *     finest level is within 1% of the reference 3.025, and the three Kt values are frozen (±0.1%).
 *  6. The same plate with d = 40 mm (levels 40 / 20 / 10 mm): the study does not pass (OSCILLATORY), so Kt
 *     is not certified; the three Kt values are frozen (±0.1%). The verdict is shown as the study gives it.
 *  7. A 100 × 50 mm plate with d = 20 mm (levels 20 / 10 / 5 mm): the planned 3.75° at h = 10 mm leaves one
 *     poor element, so 3.375° (0.9×) is used; the study then runs on all three meshes. It does not pass
 *     (DIVERGENT: Kt rises 3.684 / 3.707 / 3.736, by more each time), though the finest Kt is within 0.3% of
 *     the reference 3.726. Frozen ±0.1%.
 * About 5 minutes (the Kt example's finest level is the slow part).
 */
import assert from 'node:assert/strict';
import { createLafeaWorkbenchStore } from '../src/workspace/lafea-lifecycle-workbench-store.js';
import { createLafeaContinuumConvergenceStudyDefinition } from '../src/workspace/lafea-continuum-convergence-study.js';
import {
  KT_ARC_DEGREES_AT_H_EQUAL_D,
  KT_ARC_TRIALS,
  MAX_KT_FINE_ELEMENTS,
  PLATE_DEFAULTS,
  buildPlateModel,
  chooseKtArcAngles,
  normalizePlateInput,
  plateKtLevels,
  plateKtStudyRefusals,
  plateKtStudyRequest,
  plateMeshProfile,
} from '../src/app/lafea/lafea-plate.js';

const clone = (value) => JSON.parse(JSON.stringify(value));
const plate = (change = () => {}) => { const raw = clone(PLATE_DEFAULTS); change(raw); return normalizePlateInput(raw); };
const near = (actual, expected, rel, label) => assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected),
  `${label}: ${actual} not within ${rel * 100}% of ${expected}`);

// 1. Levels
assert.equal(KT_ARC_DEGREES_AT_H_EQUAL_D, 7.5);
assert.deepEqual(plateKtLevels(plate()), [
  { levelId: 'COARSE', h: 20, arcDegrees: 7.5 },
  { levelId: 'MEDIUM', h: 10, arcDegrees: 3.75 },
  { levelId: 'FINE', h: 5, arcDegrees: 1.875 },
], 'Kt example: mesh 40 on a 20 mm hole starts at h = d');
assert.deepEqual(plateKtLevels(plate((r) => { r.holeDiameter = 40; })).map((l) => [l.h, l.arcDegrees]),
  [[40, 7.5], [20, 3.75], [10, 1.875]]);
assert.deepEqual(plateKtLevels(plate((r) => { r.meshSize = 10; })).map((l) => [l.h, l.arcDegrees]),
  [[10, 3.75], [5, 1.875], [2.5, 0.9375]], 'a mesh smaller than the hole is kept');
assert.deepEqual(plateKtLevels(plate((r) => { r.holeDiameter = 10; r.meshSize = 40; })).map((l) => l.arcDegrees),
  [7.5, 3.75, 1.875]);
assert.equal(plateKtLevels(plate((r) => { r.shape = 'RECT'; })), null);

// 2. Refusals
assert.deepEqual(plateKtStudyRefusals(plate()), []);
assert.match(plateKtStudyRefusals(plate((r) => { r.shape = 'RECT'; })).join(' '), /needs a plate with a hole/);
assert.match(plateKtStudyRefusals(plate((r) => { r.edges.RIGHT.normal = 0; r.edges.RIGHT.shear = 50; })).join(' '),
  /tension or compression stress/);
assert.match(plateKtStudyRefusals(plate((r) => { r.length = 1600; r.height = 800; })).join(' '),
  new RegExp(`too big for the Kt study.*limit ${MAX_KT_FINE_ELEMENTS}`));
{
  const built = buildPlateModel(clone(PLATE_DEFAULTS));
  assert.equal(built.ktStudyRequest.studyId, 'plate-kt-peak');
  assert.equal(built.ktStudyRequest.probe.quantityId, 'PRINCIPAL_MAXIMUM');
  assert.deepEqual(built.ktStudyRequest.probe.physicalCoordinate, built.peakProbe.physicalCoordinate,
    'the study point is the peak point the solve reports');
  const rect = buildPlateModel({ ...clone(PLATE_DEFAULTS), shape: 'RECT' });
  assert.equal(rect.ktStudyRequest, null);
  assert.equal(rect.ktLevels, null);
}

// 3. Contract
{
  const built = buildPlateModel(clone(PLATE_DEFAULTS));
  const normal = createLafeaContinuumConvergenceStudyDefinition(built.convergenceRequest);
  assert.equal(normal.semanticHash,
    'sha256:f84b7eb9cfb0f85c32b7283c393e7e8da4770f94ca66d5758b3ca79a68e56b1d',
    'without arc angles the normal plate study definition is as on main');
  assert.equal(Object.hasOwn(normal, 'curvatureToleranceDegreesByLevel'), false);
  const kt = createLafeaContinuumConvergenceStudyDefinition(built.ktStudyRequest);
  assert.deepEqual({ ...kt.curvatureToleranceDegreesByLevel }, { COARSE: 7.5, MEDIUM: 3.75, FINE: 1.875 });
  const refused = (angles, code) => assert.throws(
    () => createLafeaContinuumConvergenceStudyDefinition({ ...built.ktStudyRequest, curvatureToleranceDegreesByLevel: angles }),
    (error) => error.code === code, code);
  refused({ COARSE: 7.5, MEDIUM: 3.75 }, 'LAFEA3_CONVERGENCE_ARC_ANGLE_LEVELS_INVALID');
  refused({ COARSE: 7.5, MEDIUM: 3.75, FINE: 1.875, EXTRA: 1 }, 'LAFEA3_CONVERGENCE_ARC_ANGLE_LEVELS_INVALID');
  refused({ COARSE: 7.5, MEDIUM: 3.75, FINE: 0 }, 'LAFEA3_CONVERGENCE_ARC_ANGLE_INVALID');
  refused({ COARSE: 181, MEDIUM: 3.75, FINE: 1.875 }, 'LAFEA3_CONVERGENCE_ARC_ANGLE_INVALID');
  refused({ COARSE: '7.5', MEDIUM: 3.75, FINE: 1.875 }, 'LAFEA3_CONVERGENCE_ARC_ANGLE_INVALID');
  refused({ COARSE: 3.75, MEDIUM: 7.5, FINE: 1.875 }, 'LAFEA3_CONVERGENCE_ARC_ANGLE_NOT_REFINED');
  refused(null, 'LAFEA3_CONVERGENCE_ARC_ANGLE_LEVELS_INVALID');
}

// 4. Arc angles that mesh (the rule itself, with a stand-in mesher)
{
  const p = plate();
  assert.deepEqual(KT_ARC_TRIALS, [1, 0.9, 1.1, 0.8, 1.2, 1.3, 1.4, 1.5]);
  const tried = [];
  const chosen = chooseKtArcAngles(p, (h, angle) => { tried.push([h, angle]); return !(h === 10 && angle === 3.75); });
  assert.equal(chosen.refusal, null);
  assert.deepEqual(chosen.levels.map((l) => [l.h, l.arcDegrees, l.plannedArcDegrees]),
    [[20, 7.5, 7.5], [10, 3.375, 3.75], [5, 1.875, 1.875]], 'the first passing trial, 0.9×, replaces a failing angle');
  assert.deepEqual(tried, [[20, 7.5], [10, 3.75], [10, 3.375], [5, 1.875]]);
  assert.deepEqual(plateKtStudyRequest(p, 'plate-kt-peak', chosen.levels).curvatureToleranceDegreesByLevel,
    { COARSE: 7.5, MEDIUM: 3.375, FINE: 1.875 });
  const none = chooseKtArcAngles(p, (h) => h !== 10);
  assert.equal(none.levels, null);
  assert.match(none.refusal, /mesh at h = 10 mm does not pass its quality check/);
  assert.match(chooseKtArcAngles(plate((r) => { r.shape = 'RECT'; }), () => true).refusal, /needs a plate with a hole/);
}

// 5 to 7. The runs, as the plate form does them: mesh each level once, then the study
function runKtStudy(raw, expectedArcs) {
  const m = buildPlateModel(raw);
  const store = createLafeaWorkbenchStore({ initialStage: 'LAFEA.3', initialDocument: m.source, initialSourceHash: m.authority.sourceHash });
  try {
    store.activateDomainFirstProfile();
    store.registerAnalysisDomain(m.domain);
    store.registerAnalysisGeometryEvidence(m.geometryEvidence);
    const chosen = chooseKtArcAngles(m.input, (h, angle) => {
      store.bindAnalysisMeshProfile(plateMeshProfile(h));
      return store.generateAnalysisMesh({ curvatureToleranceDegrees: angle })?.evidence?.qualification === 'PASS';
    });
    assert.equal(chosen.refusal, null);
    assert.deepEqual(chosen.levels.map((l) => l.arcDegrees), expectedArcs, 'arc angles chosen by meshing');
    store.bindAnalysisMeshProfile(m.meshProfile);
    assert.equal(store.generateAnalysisMesh()?.evidence?.qualification, 'PASS');
    const started = Date.now();
    const study = store.runContinuumConvergenceStudy(plateKtStudyRequest(m.input, 'plate-kt-peak', chosen.levels));
    const kt = study.study.levels.map((level) => level.authoritativeValue / m.nominalStress);
    console.log(`  d = ${m.input.holeDiameter} mm: ${study.status} (${study.projection?.classification}), `
      + `Kt ${kt.map((v) => v.toFixed(4)).join(' / ')}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
    return { study, kt, model: m };
  } finally {
    store.destroy();
  }
}

{
  const { study, kt, model } = runKtStudy(clone(PLATE_DEFAULTS), [7.5, 3.75, 1.875]);
  assert.equal(study.status, 'CURRENT_PASS', 'Kt example: the study passes');
  assert.equal(study.projection.classification, 'MONOTONIC_CONVERGING');
  assert.deepEqual(study.study.levels.map((l) => l.h), [20, 10, 5]);
  near(kt[2], model.referenceKt.ktGross, 0.01, 'Kt example: finest Kt vs the reference 3.025');
  [3.0018, 3.0387, 3.0463].forEach((frozen, i) => near(kt[i], frozen, 0.001, `Kt example level ${i + 1}`));
}
{
  const { study, kt } = runKtStudy({ ...clone(PLATE_DEFAULTS), holeDiameter: 40 }, [7.5, 3.75, 1.875]);
  assert.equal(study.status, 'CURRENT_BLOCK', 'd = 40 mm: the study does not pass, so Kt is not certified');
  assert.equal(study.projection.classification, 'OSCILLATORY');
  assert.deepEqual(study.study.levels.map((l) => l.h), [40, 20, 10]);
  [3.1425, 3.1541, 3.1471].forEach((frozen, i) => near(kt[i], frozen, 0.001, `d = 40 mm level ${i + 1}`));
}

{
  const { study, kt, model } = runKtStudy({ ...clone(PLATE_DEFAULTS), length: 100, height: 50, meshSize: 20 }, [7.5, 3.375, 1.875]);
  assert.equal(study.status, 'CURRENT_BLOCK', '100 × 50 mm: the study does not pass, so Kt is not certified');
  assert.equal(study.projection.classification, 'DIVERGENT');
  near(kt[2], model.referenceKt.ktGross, 0.005, '100 × 50 mm: finest Kt vs the reference');
  [3.6838, 3.7069, 3.7358].forEach((frozen, i) => near(kt[i], frozen, 0.001, `100 × 50 mm level ${i + 1}`));
}

console.log('lafea-plate-kt-study-check: PASS (levels, refusals, contract, arc angles that mesh, Kt example certified, '
  + 'd = 40 mm and the 100 × 50 mm plate not certified)');
