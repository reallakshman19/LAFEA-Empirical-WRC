import { LafeaLinearSolveError } from './errors.js';

export const ENVELOPE_CHOLESKY_REVISION = 'RCM_ENVELOPE_CHOLESKY_V1';
/** Largest envelope (stored factor entries) the direct solve accepts: 3e7 doubles, about 240 MB. */
export const ENVELOPE_MAXIMUM_ENTRIES = 30_000_000;

/**
 * Sparse direct Cholesky for SPD systems (PL-08 step 2): reverse Cuthill-McKee ordering, then a row-oriented
 * envelope (skyline) factorisation, so fill stays inside each row's profile. Exact apart from round-off, so it
 * does not stall where an iterative solve meets its floating-point floor (KI-13). For the local/patch-scale 2-D
 * models this package serves, the RCM envelope is small; ENVELOPE_MAXIMUM_ENTRIES bounds memory, and a larger
 * envelope is refused before anything is allocated.
 *
 * Input: `rows[i]` is an iterable of [column, value] for row i, either the full symmetric row or only its lower
 * triangle (only column <= i is read; the pattern is mirrored). Fails closed on a pivot at or below
 * `pivotTolerance` (no shifting, skipping or regularising).
 */
export function factorEnvelopeCholesky(size, rows, { pivotTolerance, maximumEntries = ENVELOPE_MAXIMUM_ENTRIES } = {}) {
  if (!Number.isInteger(size) || size < 1) invalid('size must be a positive integer');
  if (!rows || rows.length !== size) invalid(`rows must contain ${size} rows`);
  if (!Number.isFinite(pivotTolerance) || pivotTolerance < 0) invalid('pivotTolerance must be finite and non-negative');

  const lower = Array.from({ length: size }, () => []);
  const neighbours = Array.from({ length: size }, () => []);
  for (let row = 0; row < size; row += 1) {
    for (const [column, value] of rows[row]) {
      if (!Number.isInteger(column) || column < 0 || column >= size || !Number.isFinite(value)) invalid(`row ${row} has an invalid entry`);
      if (column > row || value === 0) continue;
      lower[row].push([column, value]);
      if (column !== row) { neighbours[row].push(column); neighbours[column].push(row); }
    }
  }
  const permutation = reverseCuthillMcKee(size, neighbours);
  const inverse = new Int32Array(size);
  permutation.forEach((old, position) => { inverse[old] = position; });

  // Row k of the permuted matrix holds columns first[k] … k.
  const first = Int32Array.from({ length: size }, (_, k) => k);
  for (let old = 0; old < size; old += 1) {
    for (const [column] of lower[old]) {
      const [r, c] = [inverse[old], inverse[column]];
      const [high, low] = r >= c ? [r, c] : [c, r];
      if (low < first[high]) first[high] = low;
    }
  }
  const pointers = new Float64Array(size + 1);
  for (let k = 0; k < size; k += 1) pointers[k + 1] = pointers[k] + (k - first[k] + 1);
  const entries = pointers[size];
  if (entries > maximumEntries) {
    throw new LafeaLinearSolveError('Envelope is too large for the direct solve.', 'ENVELOPE_TOO_LARGE', { entries, maximumEntries, size });
  }
  const values = new Float64Array(entries);
  const at = (k, column) => pointers[k] + (column - first[k]);
  for (let old = 0; old < size; old += 1) {
    for (const [column, value] of lower[old]) {
      const [r, c] = [inverse[old], inverse[column]];
      const [high, low] = r >= c ? [r, c] : [c, r];
      values[at(high, low)] += value;
    }
  }

  const pivots = new Float64Array(size);
  for (let k = 0; k < size; k += 1) {
    const rowStart = pointers[k];
    const fk = first[k];
    for (let j = fk; j < k; j += 1) {
      const fj = first[j];
      const from = fk > fj ? fk : fj;
      let sum = values[rowStart + (j - fk)];
      const kBase = rowStart - fk;
      const jBase = pointers[j] - fj;
      for (let t = from; t < j; t += 1) sum -= values[kBase + t] * values[jBase + t];
      values[rowStart + (j - fk)] = sum / values[pointers[j] + (j - fj)];
    }
    let pivot = values[rowStart + (k - fk)];
    for (let t = rowStart; t < rowStart + (k - fk); t += 1) pivot -= values[t] * values[t];
    if (!(pivot > pivotTolerance) || !Number.isFinite(pivot)) {
      throw new LafeaLinearSolveError(
        `Cholesky pivot ${pivot} at row ${permutation[k]} does not exceed ${pivotTolerance}.`,
        pivot < -pivotTolerance ? 'ENVELOPE_NEGATIVE_PIVOT' : 'ENVELOPE_SMALL_PIVOT',
        { row: permutation[k], pivot, pivotTolerance },
      );
    }
    pivots[k] = pivot;
    values[rowStart + (k - fk)] = Math.sqrt(pivot);
  }

  return Object.freeze({
    size,
    permutation,
    inverse,
    first,
    pointers,
    values,
    pivots,
    evidence: Object.freeze({
      algorithmRevision: ENVELOPE_CHOLESKY_REVISION,
      ordering: 'REVERSE_CUTHILL_MCKEE',
      envelopeEntries: entries,
      bandwidth: Math.max(...Array.from(first, (f, k) => k - f)),
    }),
  });
}

/** Solve A x = b with a factor from factorEnvelopeCholesky; b and x are in the caller's original order. */
export function solveEnvelopeCholesky(factor, rightHandSide) {
  const { size, permutation, first, pointers, values } = factor;
  if (!rightHandSide || rightHandSide.length !== size) invalid(`rightHandSide must contain ${size} values`);
  const y = new Float64Array(size);
  for (let k = 0; k < size; k += 1) {
    let value = rightHandSide[permutation[k]];
    const base = pointers[k] - first[k];
    for (let t = first[k]; t < k; t += 1) value -= values[base + t] * y[t];
    y[k] = value / values[base + k];
  }
  for (let k = size - 1; k >= 0; k -= 1) {
    const base = pointers[k] - first[k];
    const value = y[k] / values[base + k];
    y[k] = value;
    for (let t = first[k]; t < k; t += 1) y[t] -= values[base + t] * value;
  }
  const x = new Array(size);
  for (let k = 0; k < size; k += 1) x[permutation[k]] = y[k];
  return x;
}

/**
 * Reverse Cuthill-McKee: breadth-first from a pseudo-peripheral node of each connected component, neighbours
 * in increasing degree (ties by index, so the order is deterministic), then reversed.
 */
export function reverseCuthillMcKee(size, neighbours) {
  const degree = neighbours.map((list) => new Set(list).size);
  const adjacency = neighbours.map((list) => [...new Set(list)].sort((a, b) => degree[a] - degree[b] || a - b));
  const visited = new Uint8Array(size);
  const order = [];
  const byDegree = Array.from({ length: size }, (_, i) => i).sort((a, b) => degree[a] - degree[b] || a - b);
  for (const seed of byDegree) {
    if (visited[seed]) continue;
    const start = pseudoPeripheral(seed, adjacency, degree);
    visited[start] = 1;
    const queue = [start];
    for (let head = 0; head < queue.length; head += 1) {
      const node = queue[head];
      order.push(node);
      for (const next of adjacency[node]) {
        if (!visited[next]) { visited[next] = 1; queue.push(next); }
      }
    }
  }
  return Int32Array.from(order.reverse());
}

function pseudoPeripheral(seed, adjacency, degree) {
  let node = seed;
  let eccentricity = -1;
  for (let pass = 0; pass < 8; pass += 1) {
    const levels = levelStructure(node, adjacency);
    if (levels.length - 1 <= eccentricity) break;
    eccentricity = levels.length - 1;
    const last = levels.at(-1);
    const next = last.reduce((best, n) => (degree[n] < degree[best] || (degree[n] === degree[best] && n < best) ? n : best), last[0]);
    if (next === node) break;
    node = next;
  }
  return node;
}

function levelStructure(root, adjacency) {
  const seen = new Map([[root, 0]]);
  const levels = [[root]];
  while (true) {
    const nextLevel = [];
    for (const node of levels.at(-1)) {
      for (const next of adjacency[node]) {
        if (!seen.has(next)) { seen.set(next, levels.length); nextLevel.push(next); }
      }
    }
    if (nextLevel.length === 0) return levels;
    levels.push(nextLevel);
  }
}

function invalid(message) {
  throw new LafeaLinearSolveError(message, 'INVALID_ENVELOPE_INPUT');
}
