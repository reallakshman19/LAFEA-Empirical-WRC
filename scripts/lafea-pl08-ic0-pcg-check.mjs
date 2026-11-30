/**
 * PL-08: the incomplete-Cholesky (IC(0)) preconditioner and the opt-in refinement in the shared PCG
 * (src/core/lafea-linear-solve/incomplete-cholesky.js, pcg.js).
 *  - with no fill-in possible (a tridiagonal matrix) IC(0) is the exact Cholesky factor, so PCG converges at once;
 *  - on a 2-D Laplacian (fill-in dropped) it gives the same solution as Jacobi PCG in far fewer iterations;
 *  - it is insensitive to row scaling (translational vs rotational stiffness), since it factors D^-1/2 A D^-1/2;
 *  - on Kershaw's matrix, where plain IC(0) breaks down, the diagonal shift is used and the solve is still exact;
 *  - refinement drives the residual past the caller's target and stops on stagnation, keeping the best solution;
 *  - without the new options the Jacobi PCG and its evidence are exactly as before;
 *  - bad input fails closed.
 */
import assert from 'node:assert/strict';
import {
  INCOMPLETE_CHOLESKY_REVISION,
  buildIncompleteCholesky,
  solveDeterministicJacobiPcg,
} from '../src/core/lafea-linear-solve/index.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`  PASS ${name}`); };

/** Lower-triangle rows (Map per row) and a multiply for a dense symmetric matrix given as a function. */
function system(size, entry) {
  const rows = Array.from({ length: size }, (_, i) => {
    const row = new Map();
    for (let j = 0; j <= i; j += 1) { const v = entry(i, j); if (v !== 0) row.set(j, v); }
    return row;
  });
  const multiply = (x) => {
    const out = new Array(size).fill(0);
    rows.forEach((row, i) => {
      for (const [j, v] of row) { out[i] += v * x[j]; if (j !== i) out[j] += v * x[i]; }
    });
    return out;
  };
  const diagonal = rows.map((row, i) => row.get(i));
  return { size, rows, multiply, diagonal };
}
function solve(sys, rhs, extra = {}) {
  return solveDeterministicJacobiPcg({
    size: sys.size, diagonal: sys.diagonal, rightHandSide: rhs, multiply: sys.multiply,
    diagonalTolerance: 1e-12, residualTolerance: 1e-8, ...extra,
  });
}
function laplacian(n) {
  return system(n * n, (i, j) => {
    if (i === j) return 4;
    const [ri, ci, rj, cj] = [Math.floor(i / n), i % n, Math.floor(j / n), j % n];
    return Math.abs(ri - rj) + Math.abs(ci - cj) === 1 ? -1 : 0;
  });
}
const maxDiff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

check('tridiagonal: IC(0) is the exact factor, PCG converges in one iteration to the exact solution', () => {
  const sys = system(50, (i, j) => (i === j ? 2 : i - j === 1 ? -1 : 0));
  const exact = Array.from({ length: 50 }, (_, i) => Math.sin(i + 1));
  const rhs = sys.multiply(exact);
  const ic = buildIncompleteCholesky(sys.size, sys.rows);
  assert.equal(ic.kind, 'IC0');
  assert.equal(ic.evidence.algorithmRevision, INCOMPLETE_CHOLESKY_REVISION);
  assert.equal(ic.evidence.diagonalShift, 0);
  const solved = solve(sys, rhs, { preconditioner: ic });
  assert.ok(solved.evidence.iterations <= 2, `iterations ${solved.evidence.iterations}`);
  assert.ok(maxDiff(solved.solution, exact) < 1e-10);
  assert.equal(solved.evidence.method, 'DETERMINISTIC_IC0_PCG');
  assert.equal(solved.evidence.preconditioner, 'IC0');
});

check('2-D Laplacian: same solution as Jacobi PCG, at least 2× fewer iterations', () => {
  const sys = laplacian(30);
  const rhs = Array.from({ length: sys.size }, (_, i) => ((i * 7) % 11) - 5);
  const jacobi = solve(sys, rhs);
  const ic = solve(sys, rhs, { preconditioner: buildIncompleteCholesky(sys.size, sys.rows) });
  assert.ok(maxDiff(jacobi.solution, ic.solution) < 1e-8);
  assert.ok(ic.evidence.iterations * 2 <= jacobi.evidence.iterations, `${ic.evidence.iterations} vs ${jacobi.evidence.iterations}`);
});

check('row scaling 0.1 … 1e9 on the diagonal leaves the preconditioner unchanged (M_s^-1 = S^-1/2 M^-1 S^-1/2)', () => {
  const base = laplacian(12);
  const s = Array.from({ length: base.size }, (_, i) => 10 ** ((i % 6) * 2 - 1));
  const root = s.map(Math.sqrt);
  const scaled = system(base.size, (i, j) => (base.rows[i].get(j) ?? 0) * root[i] * root[j]);
  const r = Array.from({ length: base.size }, (_, i) => Math.cos(i));
  const zBase = buildIncompleteCholesky(base.size, base.rows).apply(r);
  const zScaled = buildIncompleteCholesky(scaled.size, scaled.rows).apply(r.map((v, i) => v * root[i]));
  const back = zScaled.map((v, i) => v * root[i]);
  assert.ok(maxDiff(back, zBase) < 1e-12 * Math.max(...zBase.map(Math.abs)), `differs by ${maxDiff(back, zBase)}`);
});

check('Kershaw\'s matrix: IC(0) breaks down, the shifted factor is used, the solve is exact', () => {
  const K = [[3, -2, 0, 2], [-2, 3, -2, 0], [0, -2, 3, -2], [2, 0, -2, 3]];
  const sys = system(4, (i, j) => K[i][j]);
  const ic = buildIncompleteCholesky(4, sys.rows);
  assert.ok(ic.evidence.diagonalShift > 0 && ic.evidence.factorAttempts > 1, JSON.stringify(ic.evidence));
  const exact = [1, -2, 3, -4];
  const solved = solve(sys, sys.multiply(exact), { preconditioner: ic });
  assert.ok(maxDiff(solved.solution, exact) < 1e-9);
});

check('refinement: residual well past the target, stops on stagnation, records it; best solution kept', () => {
  const sys = laplacian(20);
  const rhs = Array.from({ length: sys.size }, (_, i) => (i % 5) - 2);
  const ic = buildIncompleteCholesky(sys.size, sys.rows);
  const normal = solve(sys, rhs, { preconditioner: ic });
  const refined = solve(sys, rhs, { preconditioner: ic, refinement: 1000 });
  assert.ok(refined.evidence.finalResidualInfinity <= refined.evidence.convergenceTarget);
  assert.ok(refined.evidence.finalResidualInfinity < normal.evidence.finalResidualInfinity / 50);
  assert.equal(refined.evidence.refinement, 1000);
  assert.equal('refinement' in normal.evidence, false);
  // An unreachable aim: still accepted once the target is met, by stopping on stagnation.
  const unreachable = solve(sys, rhs, { preconditioner: ic, refinement: 1e300 });
  assert.equal(unreachable.evidence.accepted, true);
  assert.ok(unreachable.evidence.finalResidualInfinity <= refined.evidence.finalResidualInfinity * 10);
});

check('default Jacobi PCG: same evidence keys and values as before PL-08', () => {
  const sys = laplacian(10);
  const rhs = Array.from({ length: sys.size }, (_, i) => i % 3);
  const solved = solve(sys, rhs);
  assert.deepEqual(Object.keys(solved.evidence), [
    'method', 'algorithmRevision', 'pivotScale', 'pivotTolerance', 'pivots', 'minimumPivot', 'maximumPivot', 'pivotRatio',
    'preconditioner', 'iterationLimit', 'iterations', 'reliableResidualInterval', 'reliableResidualReplacements',
    'residualScale', 'initialResidualInfinity', 'finalResidualInfinity', 'convergenceTarget', 'residualTolerance',
    'diagonalScale', 'diagonalTolerance', 'minimumDiagonal', 'maximumDiagonal', 'diagonalRatio', 'accepted',
  ]);
  assert.equal(solved.evidence.method, 'DETERMINISTIC_JACOBI_PCG');
  assert.equal(solved.evidence.preconditioner, 'JACOBI');
});

check('bad input fails closed', () => {
  const codeOf = (fn) => { try { fn(); } catch (error) { return error.code; } return null; };
  const sys = laplacian(3);
  assert.equal(codeOf(() => buildIncompleteCholesky(2, [new Map([[0, -1]]), new Map([[1, 1]])])), 'IC_NON_POSITIVE_DIAGONAL');
  assert.equal(codeOf(() => buildIncompleteCholesky(2, [new Map([[0, 1]]), new Map([[0, 1]])])), 'INVALID_IC_INPUT');
  assert.equal(codeOf(() => solve(sys, new Array(sys.size).fill(1), { preconditioner: { kind: 'X' } })), 'INVALID_PCG_INPUT');
  assert.equal(codeOf(() => solve(sys, new Array(sys.size).fill(1), { refinement: 0.5 })), 'INVALID_PCG_INPUT');
});

console.log(`lafea PL-08 IC(0) PCG: ${passed} checks passed`);
