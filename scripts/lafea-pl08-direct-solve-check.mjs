/**
 * PL-08 step 2: the sparse direct solve (src/core/lafea-linear-solve/envelope-cholesky.js) and the PCG early exit
 * used before it (pcg.js `stagnationLimit`). The continuum solver falls back to the direct solve only when Jacobi
 * PCG fails; end to end that is checked by lafea-bucket-01-cantilever-check.mjs (KI-13, now passing).
 *  - exact on a 2-D Laplacian numbered at random; the RCM ordering recovers the natural bandwidth;
 *  - the same answer as a dense Cholesky on a random sparse SPD matrix;
 *  - disconnected parts are all ordered (the permutation is a permutation), and the ordering is deterministic;
 *  - fails closed: indefinite, singular, too large, bad input;
 *  - PCG with stagnationLimit gives up early on a stalled solve (and says so), and does not change a solve that
 *    converges.
 */
import assert from 'node:assert/strict';
import {
  factorEnvelopeCholesky,
  solveDeterministicJacobiPcg,
  solveEnvelopeCholesky,
} from '../src/core/lafea-linear-solve/index.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const codeOf = (fn) => { try { fn(); } catch (error) { return error.code; } return null; };
const maxDiff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

/** Symmetric matrix as lower-triangle Map rows, built from (i, j, value) additions. */
function builder(size) {
  const rows = Array.from({ length: size }, () => new Map());
  const add = (i, j, v) => { const [r, c] = i >= j ? [i, j] : [j, i]; rows[r].set(c, (rows[r].get(c) ?? 0) + v); };
  const multiply = (x) => {
    const y = new Array(size).fill(0);
    rows.forEach((row, r) => { for (const [c, v] of row) { y[r] += v * x[c]; if (c !== r) y[c] += v * x[r]; } });
    return y;
  };
  return { rows, add, multiply };
}
function shuffledLaplacian(n) {
  const N = n * n;
  const label = Array.from({ length: N }, (_, i) => (i * 7919) % N);
  const m = builder(N);
  for (let i = 0; i < N; i += 1) {
    m.add(label[i], label[i], 4.01);
    if (i % n < n - 1) m.add(label[i], label[i + 1], -1);
    if (i + n < N) m.add(label[i], label[i + n], -1);
  }
  return { N, ...m };
}

check('2-D Laplacian numbered at random: exact, and RCM recovers the natural bandwidth', () => {
  const { N, rows, multiply } = shuffledLaplacian(30);
  const exact = Array.from({ length: N }, (_, i) => Math.sin(i));
  const factor = factorEnvelopeCholesky(N, rows, { pivotTolerance: 1e-12 });
  assert.ok(maxDiff(solveEnvelopeCholesky(factor, multiply(exact)), exact) < 1e-12);
  assert.ok(factor.evidence.bandwidth <= 31, `bandwidth ${factor.evidence.bandwidth}`);
  assert.equal(factor.evidence.ordering, 'REVERSE_CUTHILL_MCKEE');
});

check('random sparse SPD matrix: same solution as a dense Cholesky', () => {
  const N = 60;
  const m = builder(N);
  let seed = 12345;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let k = 0; k < 200; k += 1) {
    const i = Math.floor(rand() * N); const j = Math.floor(rand() * N);
    if (i !== j) { const v = rand() - 0.5; m.add(i, j, v); m.add(i, i, Math.abs(v) + 0.1); m.add(j, j, Math.abs(v) + 0.1); }
  }
  for (let i = 0; i < N; i += 1) m.add(i, i, 1);
  const b = Array.from({ length: N }, (_, i) => Math.cos(i));
  const dense = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (__, j) => m.rows[Math.max(i, j)].get(Math.min(i, j)) ?? 0));
  const L = dense.map(() => new Array(N).fill(0));
  for (let i = 0; i < N; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      let s = dense[i][j];
      for (let k = 0; k < j; k += 1) s -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j];
    }
  }
  const y = new Array(N).fill(0);
  for (let i = 0; i < N; i += 1) { let s = b[i]; for (let k = 0; k < i; k += 1) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; }
  const x = new Array(N).fill(0);
  for (let i = N - 1; i >= 0; i -= 1) { let s = y[i]; for (let k = i + 1; k < N; k += 1) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; }
  const direct = solveEnvelopeCholesky(factorEnvelopeCholesky(N, m.rows, { pivotTolerance: 1e-12 }), b);
  assert.ok(maxDiff(direct, x) < 1e-12);
});

check('disconnected parts are all ordered, and the ordering is deterministic', () => {
  const m = builder(7);
  [[0, 1], [1, 2], [4, 5], [5, 6]].forEach(([i, j]) => m.add(i, j, -1));
  for (let i = 0; i < 7; i += 1) m.add(i, i, 3);
  const a = factorEnvelopeCholesky(7, m.rows, { pivotTolerance: 1e-12 });
  const b = factorEnvelopeCholesky(7, m.rows, { pivotTolerance: 1e-12 });
  assert.deepEqual([...a.permutation].sort((p, q) => p - q), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual([...a.permutation], [...b.permutation]);
  const exact = [1, 2, 3, 4, 5, 6, 7];
  assert.ok(maxDiff(solveEnvelopeCholesky(a, m.multiply(exact)), exact) < 1e-12);
});

check('fails closed: indefinite, singular, too large, bad input', () => {
  const indefinite = builder(2); indefinite.add(0, 0, 1); indefinite.add(1, 1, 1); indefinite.add(0, 1, 2);
  assert.equal(codeOf(() => factorEnvelopeCholesky(2, indefinite.rows, { pivotTolerance: 1e-12 })), 'ENVELOPE_NEGATIVE_PIVOT');
  const singular = builder(2); singular.add(0, 0, 1); singular.add(1, 1, 1); singular.add(0, 1, 1);
  assert.equal(codeOf(() => factorEnvelopeCholesky(2, singular.rows, { pivotTolerance: 1e-12 })), 'ENVELOPE_SMALL_PIVOT');
  const { N, rows } = shuffledLaplacian(10);
  assert.equal(codeOf(() => factorEnvelopeCholesky(N, rows, { pivotTolerance: 1e-12, maximumEntries: 100 })), 'ENVELOPE_TOO_LARGE');
  assert.equal(codeOf(() => factorEnvelopeCholesky(2, [new Map([[0, 1]]), new Map([[5, 1]])], { pivotTolerance: 0 })), 'INVALID_ENVELOPE_INPUT');
  assert.equal(codeOf(() => factorEnvelopeCholesky(2, singular.rows, {})), 'INVALID_ENVELOPE_INPUT');
});

check('PCG stagnationLimit: a stalled solve stops early and says so; a converging solve is unchanged', () => {
  // A Laplacian asked for a residual below double precision: PCG reaches its floating-point floor, then stalls.
  const floor = shuffledLaplacian(20);
  const stalled = () => ({
    size: floor.N, diagonal: floor.rows.map((r, i) => r.get(i)), rightHandSide: Array.from({ length: floor.N }, (_, i) => Math.sin(i)),
    multiply: floor.multiply, diagonalTolerance: 1e-12, residualTolerance: 1e-300,
  });
  const without = (() => { try { solveDeterministicJacobiPcg(stalled()); } catch (error) { return error; } return null; })();
  const withLimit = (() => { try { solveDeterministicJacobiPcg({ ...stalled(), stagnationLimit: 300 }); } catch (error) { return error; } return null; })();
  assert.equal(without?.code, 'PCG_DID_NOT_CONVERGE');
  assert.equal(withLimit?.code, 'PCG_DID_NOT_CONVERGE');
  assert.equal(withLimit.evidence.stagnated, true);
  assert.equal('stagnated' in without.evidence, false);
  assert.ok(withLimit.evidence.iterations < without.evidence.iterations, `${withLimit.evidence.iterations} vs ${without.evidence.iterations}`);
  const { N, rows, multiply } = shuffledLaplacian(12);
  const lap = { size: N, diagonal: rows.map((r, i) => r.get(i)), rightHandSide: Array.from({ length: N }, (_, i) => i % 4), multiply, diagonalTolerance: 1e-12, residualTolerance: 1e-8 };
  assert.deepEqual(solveDeterministicJacobiPcg({ ...lap, stagnationLimit: 2000 }), solveDeterministicJacobiPcg(lap));
  assert.equal(codeOf(() => solveDeterministicJacobiPcg({ ...lap, stagnationLimit: 5 })), 'INVALID_PCG_INPUT');
});

console.log(`lafea PL-08 direct solve: ${passed} checks passed`);
