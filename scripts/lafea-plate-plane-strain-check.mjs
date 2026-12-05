/**
 * Phase 8.3 (decision 15, first shape): plane strain in the LAFEA plate form (src/app/lafea/lafea-plate.js),
 * through the same domain-first workbench store the LAFEA tab uses.
 *
 * Checks:
 *  1. Inputs: a plate saved before plane strain existed opens as plane stress, and its model (source hash,
 *     domain, mesh, study) is exactly what it was, so no plane-stress result moves. Plane strain is refused
 *     at ν ≥ 0.45 with a plain reason (the core's limit for its displacement element), and σz as a result
 *     quantity is refused in plane stress. The display units do not change a plane-strain model.
 *  2. Closed form, uniaxial strain: a 400 × 200 mm plate on rollers (left ux = 0, bottom uy = 0), 100 MPa on
 *     the right edge, E 200 000 MPa, ν 0.3. Exact in plane strain: σx = 100, σy = 0, σz = νσx = 30 MPa,
 *     ux = (1 − ν²)σ·x/E, uy = −ν(1 + ν)σ·y/E. In plane stress: ux = σ·x/E, uy = −νσ·y/E, σz = 0.
 *     T6 represents a linear field exactly, so the check holds every value to 1e-9 (relative).
 *  3. The Kt example in plane strain: its study passes; Kt is within 1% of the same plate in plane stress
 *     (at a hole the in-plane stresses barely depend on ν), and within 2% of the finite-width reference;
 *     σz at the peak point is ν(σx + σy). Frozen ±0.5%: Kt 3.0621 (plane stress 3.0471), σz 92.206 MPa.
 *     About 2½ minutes.
 */
import assert from 'node:assert/strict';
import { createLafeaWorkbenchStore } from '../src/workspace/lafea-lifecycle-workbench-store.js';
import {
  PLANE_STRAIN_MAX_POISSON,
  PLATE_DEFAULTS,
  buildPlateModel,
  coreFormulation,
  normalizePlateInput,
  platePhysicalProbe,
  validatePlateInput,
} from '../src/app/lafea/lafea-plate.js';

const PUBLISHABLE = ['ASYMPTOTIC', 'MONOTONIC_CONVERGING', 'NEAR_ZERO_FINE_DIFFERENCE'];
const clone = (value) => JSON.parse(JSON.stringify(value));
const E = 200000;
const NU = 0.3;
const SIGMA = 100;
const close = (actual, expected, rel, what) => {
  const scale = Math.max(Math.abs(expected), 1e-12);
  assert.ok(Math.abs(actual - expected) / scale <= rel, `${what}: ${actual} vs ${expected}`);
};

// 1. Inputs
const old = clone(PLATE_DEFAULTS);
delete old.formulation;
assert.equal(normalizePlateInput(old).formulation, 'PLANE_STRESS', 'a plate saved before 8.3 opens as plane stress');
assert.equal(normalizePlateInput({ ...old, formulation: 'XX' }).formulation, 'PLANE_STRESS');
{
  const before = buildPlateModel(old);
  const stress = buildPlateModel({ ...old, formulation: 'PLANE_STRESS' });
  assert.equal(stress.authority.sourceHash, before.authority.sourceHash, 'plane stress: the model source is unchanged');
  assert.deepEqual(stress.domain, before.domain, 'nor the analysis domain');
  assert.deepEqual(stress.meshProfile, before.meshProfile, 'nor the mesh');
  assert.deepEqual(stress.convergenceRequest, before.convergenceRequest, 'nor the convergence study');
  assert.equal(stress.source.formulation, 'PLANE_STRESS');
  assert.equal(stress.sigmaZProbe, null, 'no σz reading in plane stress');
  const strain = buildPlateModel({ ...old, formulation: 'PLANE_STRAIN' });
  assert.equal(strain.source.formulation, 'PLANE_STRAIN', 'plane strain uses the displacement element');
  assert.equal(strain.domain.formulation, 'PLANE_STRAIN');
  assert.notEqual(strain.authority.sourceHash, before.authority.sourceHash);
  const us = buildPlateModel({ ...old, formulation: 'PLANE_STRAIN', units: 'US' });
  assert.equal(us.authority.sourceHash, strain.authority.sourceHash, 'the units do not change a plane-strain model');
  assert.deepEqual(us.convergenceRequest, strain.convergenceRequest);
}
assert.equal(coreFormulation({ formulation: 'PLANE_STRAIN' }), 'PLANE_STRAIN');
assert.equal(coreFormulation({}), 'PLANE_STRESS');
const errorsFor = (raw) => validatePlateInput(normalizePlateInput(raw)).join(' | ');
assert.equal(PLANE_STRAIN_MAX_POISSON, 0.45);
assert.match(errorsFor({ ...old, formulation: 'PLANE_STRAIN', poissonRatio: 0.45 }), /^Plane strain here needs Poisson's ratio below 0\.45/u);
assert.equal(errorsFor({ ...old, formulation: 'PLANE_STRAIN', poissonRatio: 0.449 }), '');
assert.equal(errorsFor({ ...old, poissonRatio: 0.45 }), '', 'plane stress keeps ν up to 0.5');
assert.match(errorsFor({ ...old, formulation: 'PLANE_STRAIN', poissonRatio: 0.5 }), /^Poisson's ratio must be at least 0 and less than 0\.5\.$/u, 'one reason, not two');
const sigmaZPoint = { x: 300, y: 150, quantityId: 'STRESS_SIGMA_Z' };
assert.match(errorsFor({ ...old, probe: sigmaZPoint }), /σz is zero in plane stress/u);
assert.equal(errorsFor({ ...old, formulation: 'PLANE_STRAIN', probe: sigmaZPoint }), '');

function solved(raw, after) {
  const m = buildPlateModel(raw);
  const store = createLafeaWorkbenchStore({ initialStage: 'LAFEA.3', initialDocument: m.source, initialSourceHash: m.authority.sourceHash });
  try {
    store.activateDomainFirstProfile();
    assert.equal(store.registerAnalysisDomain(m.domain).projection.state, 'CURRENT_PASS');
    assert.equal(store.registerAnalysisGeometryEvidence(m.geometryEvidence).projection.state, 'CURRENT_PASS');
    store.bindAnalysisMeshProfile(m.meshProfile);
    assert.equal(store.generateAnalysisMesh().evidence.qualification, 'PASS');
    assert.equal(store.prepareContinuumForRun().projection.state, 'CURRENT_PASS');
    store.run();
    assert.equal(store.getState().stages['LAFEA.3'].execution?.status, 'QUALIFIED');
    const read = (point) => {
      const evidence = store.evaluateContinuumPhysicalProbe(platePhysicalProbe(m.input, point, `check/${point.quantityId}/${point.x}/${point.y}`));
      assert.equal(evidence.status, 'PASS');
      return evidence.authoritativeValue;
    };
    return after({ m, store, read });
  } finally {
    store.destroy();
  }
}

// 2. Closed form: uniaxial strain (exact on any mesh)
const rollers = (formulation) => ({
  ...clone(PLATE_DEFAULTS),
  formulation,
  shape: 'RECT',
  elasticModulus: E,
  poissonRatio: NU,
  edges: {
    LEFT: { support: 'ROLLER_X', normal: 0, shear: 0 },
    BOTTOM: { support: 'ROLLER_Y', normal: 0, shear: 0 },
    RIGHT: { support: 'FREE', normal: SIGMA, shear: 0 },
    TOP: { support: 'FREE', normal: 0, shear: 0 },
  },
});
const points = [{ x: 123, y: 77 }, { x: 399, y: 150 }, { x: 250, y: 199 }];
const closedForm = {};
for (const formulation of ['PLANE_STRAIN', 'PLANE_STRESS']) {
  const strain = formulation === 'PLANE_STRAIN';
  const exx = strain ? (1 - NU * NU) * SIGMA / E : SIGMA / E;
  const eyy = strain ? -NU * (1 + NU) * SIGMA / E : -NU * SIGMA / E;
  closedForm[formulation] = solved(rollers(formulation), ({ m, read }) => {
    assert.equal(m.sigmaZProbe !== null, strain);
    for (const { x, y } of points) {
      close(read({ x, y, quantityId: 'DISPLACEMENT_X' }), exx * x, 1e-9, `${formulation} ux at ${x}, ${y}`);
      close(read({ x, y, quantityId: 'DISPLACEMENT_Y' }), eyy * y, 1e-9, `${formulation} uy at ${x}, ${y}`);
      close(read({ x, y, quantityId: 'STRESS_SIGMA_X' }), SIGMA, 1e-9, `${formulation} σx`);
      assert.ok(Math.abs(read({ x, y, quantityId: 'STRESS_SIGMA_Y' })) < 1e-9 * SIGMA, `${formulation} σy = 0`);
      const sz = read({ x, y, quantityId: 'STRESS_SIGMA_Z' });
      if (strain) close(sz, NU * SIGMA, 1e-9, 'plane strain σz = νσx');
      else assert.equal(sz, 0, 'plane stress σz = 0');
    }
    return { uxEnd: read({ x: 399, y: 150, quantityId: 'DISPLACEMENT_X' }) * 400 / 399 };
  });
}
close(closedForm.PLANE_STRAIN.uxEnd / closedForm.PLANE_STRESS.uxEnd, 1 - NU * NU, 1e-9, 'plane strain is stiffer by 1/(1 − ν²)');

// 3. The Kt example in plane strain, against the same plate in plane stress
function ktRun(formulation) {
  return solved({ ...clone(PLATE_DEFAULTS), formulation }, ({ m, store }) => {
    const study = store.runContinuumConvergenceStudy(m.convergenceRequest);
    const peak = store.evaluateContinuumPhysicalProbe(m.peakProbe).authoritativeValue;
    const at = m.peakProbe.physicalCoordinate;
    const component = (quantityId) => store.evaluateContinuumPhysicalProbe(platePhysicalProbe(m.input, { ...at, quantityId }, `check/kt/${quantityId}`)).authoritativeValue;
    const sigmaZ = m.sigmaZProbe ? store.evaluateContinuumPhysicalProbe(m.sigmaZProbe).authoritativeValue : null;
    return {
      model: m,
      status: study.status,
      classification: study.projection?.classification,
      resultReady: store.getState().stages['LAFEA.3'].lifecycleReadiness?.resultReady === true,
      kt: peak / m.nominalStress,
      peak,
      sigmaZ,
      sx: component('STRESS_SIGMA_X'),
      sy: component('STRESS_SIGMA_Y'),
    };
  });
}
const ps = ktRun('PLANE_STRESS');
const pe = ktRun('PLANE_STRAIN');
assert.equal(pe.status, 'CURRENT_PASS', `plane-strain Kt plate study: ${pe.status} ${pe.classification}`);
assert.ok(PUBLISHABLE.includes(pe.classification));
assert.equal(pe.resultReady, true);
close(ps.peak, 304.712, 0.005, 'plane stress peak unchanged (lafea-plate-form-check freezes it)');
close(pe.kt, ps.kt, 0.01, 'plane-strain Kt within 1% of plane stress');
close(pe.kt, pe.model.referenceKt.ktGross, 0.02, 'plane-strain Kt within 2% of the finite-width reference');
close(pe.sigmaZ, NU * (pe.sx + pe.sy), 1e-9, 'σz = ν(σx + σy) at the peak point');
assert.equal(ps.sigmaZ, null);
const frozen = { kt: 3.0621, sigmaZ: 92.206 };
close(pe.kt, frozen.kt, 0.005, 'plane-strain Kt frozen');
close(pe.sigmaZ, frozen.sigmaZ, 0.005, 'plane-strain σz at the peak frozen');

console.log(JSON.stringify({
  check: 'lafea-plate-plane-strain',
  status: 'PASS',
  uniaxialStrain: { uxEndPlaneStrain: closedForm.PLANE_STRAIN.uxEnd, uxEndPlaneStress: closedForm.PLANE_STRESS.uxEnd },
  ktPlate: {
    planeStress: { kt: +ps.kt.toFixed(4), classification: ps.classification },
    planeStrain: { kt: +pe.kt.toFixed(4), classification: pe.classification, sigmaZ: +pe.sigmaZ.toFixed(3) },
    referenceKt: +pe.model.referenceKt.ktGross.toFixed(4),
  },
}));
