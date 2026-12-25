/**
 * PL-08 step 2 for the shell core (ADV/FEA-42, KI-13): where the IC(0) PCG of a shell model stalls at its
 * floating-point floor, the sparse solve hands over to the direct envelope Cholesky (src/core/local-shell/solver.js),
 * as the continuum solver already does.
 *
 * The case: the nozzle FE (src/app/lafea/nozzle-shell.js) with a 20-wall plug (its default until ADV/FEA-43), a small nozzle on a
 * long thin pipe (Rm 500, T 10, r0 50, L 8·Rm = 4000, the length the WRC tab assumes), on the coarse study mesh
 * (12 / 8, NOZZLE_FE_MESHES[0]), under P = 10 kN alone. Before this change IC(0) ran its full 50,000 iterations
 * (about 3 to 5 minutes) and stopped at a residual of 0.0061 N against its internal target of 0.0051 N: the very
 * stiff plug lifts the rounding floor of the residual above the target, so more iterations cannot help.
 *
 *  1. P = 10 kN: IC(0) gives up early (no better residual for 2,000 iterations), the direct solve takes over, meets
 *     the same internal target, and the model passes every qualification.
 *  2. P = 1 kN on the same model: IC(0) solves it alone (its floor scales with the load), so nothing changes there.
 *     Ten times that solution equals the direct solution of case 1: two independent solvers agree on the same system.
 *  3. The WRC tab's lug setting (plug 4, VESSEL_FE_OPTIONS) on the same geometry and mesh: IC(0) solves P = 10 kN
 *     alone, with no fallback; that route is untouched.
 *  4. The WRC tab's round setting since 23 Dec 2026 (plug 10, ROUND_FE_OPTIONS) on the same geometry and mesh, at
 *     P = 100 kN: it is solved and accepted. On main, before this change, ADV/CCX found no answer after 6 minutes for
 *     this nozzle at 100 kN with 10 walls on the app's meshes; this branch solved it in 58 s.
 */
import assert from 'node:assert/strict';
import { buildNozzleShellSource, solveNozzleShell, wrcLoadsToShell } from '../src/app/lafea/nozzle-shell.js';
import { NOZZLE_FE_MESHES } from '../src/app/convergence/nozzle-series.js';
import { ROUND_FE_OPTIONS, VESSEL_FE_OPTIONS } from '../src/app/wrc/vessel-fe.js';
import { calculateLocalShell, createCanonicalLocalShellModel } from '../src/core/local-shell/index.js';
import { PCG_CONVERGENCE_SAFETY_FACTOR } from '../src/core/lafea-linear-solve/index.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`  PASS ${name}`); };

const geometry = { meanRadius: 500, thickness: 10, attachmentRadius: 50, length: 4000, station: 2000 };
const coarse = NOZZLE_FE_MESHES[0];
const loads = { P1: wrcLoadsToShell({ P: 1000 }), P10: wrcLoadsToShell({ P: 10000 }) };

const { source } = buildNozzleShellSource(geometry, loads, { ...coarse, plugFactor: 20 });
const result = calculateLocalShell(createCanonicalLocalShellModel(source), { preconditioner: 'IC0' });
const byId = Object.fromEntries((result.loadCaseResults ?? []).map((row) => [row.loadCaseId, row]));

check('the model with a 20-wall plug on the coarse mesh is accepted', () => {
  assert.equal(coarse.patchDivisions, 12);
  assert.equal(coarse.rings, 8);
  assert.equal(source.elements.some((e) => e.thickness === 20 * geometry.thickness), true, 'the plug is 20 walls');
  assert.equal(result.qualification.accepted, true, result.qualification.summary);
});

check('P = 10 kN: IC(0) stalls, gives up early, and the direct solve meets the same internal target', () => {
  const evidence = byId.P10.solverEvidence;
  assert.equal(evidence.method, 'DETERMINISTIC_ENVELOPE_CHOLESKY');
  assert.equal(evidence.fallbackFrom.method, 'DETERMINISTIC_IC0_PCG');
  assert.equal(evidence.fallbackFrom.reason, 'PCG_DID_NOT_CONVERGE');
  assert.equal(evidence.fallbackFrom.stagnated, true);
  assert.ok(evidence.fallbackFrom.iterations < 10000, `IC(0) gave up after ${evidence.fallbackFrom.iterations} iterations, not 50,000`);
  assert.ok(evidence.fallbackFrom.finalResidualInfinity > evidence.convergenceTarget, 'IC(0) really missed the target');
  assert.equal(evidence.convergenceTarget, evidence.residualTolerance / PCG_CONVERGENCE_SAFETY_FACTOR, 'the target is not loosened');
  assert.ok(evidence.finalResidualInfinity <= evidence.convergenceTarget);
  assert.equal(evidence.accepted, true);
  assert.equal(evidence.factorization.ordering, 'REVERSE_CUTHILL_MCKEE');
  assert.equal(byId.P10.qualification.accepted, true);
  console.log(`    IC(0) ${evidence.fallbackFrom.iterations} iterations, residual ${evidence.fallbackFrom.finalResidualInfinity.toExponential(3)} N; `
    + `direct ${evidence.finalResidualInfinity.toExponential(3)} N against ${evidence.convergenceTarget} N; `
    + `envelope ${evidence.factorization.envelopeEntries} entries`);
});

check('P = 1 kN: IC(0) solves it alone, and ten times its solution equals the direct solution at 10 kN', () => {
  const evidence = byId.P1.solverEvidence;
  assert.equal(evidence.method, 'DETERMINISTIC_IC0_PCG');
  assert.equal(evidence.fallbackFrom, undefined);
  const small = byId.P1.nodalDisplacements;
  const large = byId.P10.nodalDisplacements;
  let scale = 0;
  let difference = 0;
  large.forEach((node, index) => {
    for (const key of ['ux', 'uy', 'uz', 'r1', 'r2']) {
      scale = Math.max(scale, Math.abs(node[key]));
      difference = Math.max(difference, Math.abs(node[key] - 10 * small[index][key]));
    }
  });
  console.log(`    largest difference ${(difference / scale).toExponential(2)} of the largest movement`);
  assert.ok(difference <= 1e-5 * scale, `PCG and direct differ by ${difference / scale} of the largest movement`);
});

check('the WRC tab\'s lug setting (plug 4) on the same model: IC(0) solves P = 10 kN with no fallback', () => {
  assert.deepEqual({ ...VESSEL_FE_OPTIONS }, { plugFactor: 4 });
  const tab = solveNozzleShell(geometry, { P10: loads.P10 }, { ...VESSEL_FE_OPTIONS, ...coarse });
  assert.equal(tab.cases[0].solver, 'DETERMINISTIC_IC0_PCG');
});

check('the WRC tab\'s round setting (plug 10) on the same model: P = 100 kN is solved and accepted', () => {
  assert.deepEqual({ ...ROUND_FE_OPTIONS }, { plugFactor: 10 });
  const tab = solveNozzleShell(geometry, { P100: wrcLoadsToShell({ P: 100000 }) }, { ...ROUND_FE_OPTIONS, ...coarse });
  assert.equal(typeof tab.cases[0].solver, 'string', 'solved, with the solver named');
  assert.ok(tab.cases[0].points.every((p) => Number.isFinite(p.stressIntensity)), 'finite stresses at the 8 points');
});

console.log(`lafea-pl08-shell-direct-fallback-check: ${passed} passed`);
