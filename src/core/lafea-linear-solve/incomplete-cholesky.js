import { LafeaLinearSolveError } from './errors.js';

export const INCOMPLETE_CHOLESKY_REVISION = 'SCALED_IC0_SHIFTED_V1';
const INITIAL_SHIFT = 1e-3;
const MAXIMUM_SHIFT_ATTEMPTS = 12;

/**
 * Incomplete Cholesky with zero fill, IC(0), as a preconditioner for the shared PCG.
 *
 * Input: a symmetric matrix stored as lower-triangle rows (`rows[i]` is a Map or iterable of
 * [column, value] with column <= i), the storage of `sparse-matrix.js`. The factor is built on the
 * symmetrically scaled matrix D^-1/2 A D^-1/2 (unit diagonal), which removes the size difference between
 * translational and rotational stiffness terms. If a pivot breaks down, the factorisation restarts on
 * (scaled A + shift·I) with the shift growing by 4 each time (Manteuffel's shifted IC). The shift changes
 * the preconditioner only: CG still solves A x = b to the caller's tolerance.
 *
 * Returns { kind, apply(residual), evidence }. `apply` returns M^-1 r for M = D^1/2 L L^T D^1/2.
 */
export function buildIncompleteCholesky(size, rows) {
  if (!Number.isInteger(size) || size < 1) invalid('size must be a positive integer');
  if (!Array.isArray(rows) && !(rows && typeof rows.length === 'number')) invalid('rows must be an array');
  if (rows.length !== size) invalid(`rows must contain ${size} rows`);

  const pointers = new Int32Array(size + 1);
  const columnList = [];
  const valueList = [];
  const diagonal = new Float64Array(size);
  for (let row = 0; row < size; row += 1) {
    const entries = [...rows[row]].filter(([column]) => column <= row).sort((a, b) => a[0] - b[0]);
    if (entries.length === 0 || entries.at(-1)[0] !== row) invalid(`row ${row} has no diagonal entry`);
    for (const [column, value] of entries) {
      if (!Number.isInteger(column) || column < 0 || !Number.isFinite(value)) invalid(`row ${row} has an invalid entry`);
      columnList.push(column);
      valueList.push(value);
    }
    diagonal[row] = entries.at(-1)[1];
    if (!(diagonal[row] > 0)) {
      throw new LafeaLinearSolveError('Incomplete Cholesky needs a positive diagonal.', 'IC_NON_POSITIVE_DIAGONAL', { row, value: diagonal[row] });
    }
    pointers[row + 1] = columnList.length;
  }
  const columns = Int32Array.from(columnList);
  const scale = new Float64Array(size);
  for (let row = 0; row < size; row += 1) scale[row] = 1 / Math.sqrt(diagonal[row]);
  const scaled = new Float64Array(valueList.length);
  for (let row = 0; row < size; row += 1) {
    for (let offset = pointers[row]; offset < pointers[row + 1]; offset += 1) {
      scaled[offset] = valueList[offset] * scale[row] * scale[columns[offset]];
    }
  }

  let shift = 0;
  let factor = null;
  let attempts = 0;
  while (factor === null) {
    attempts += 1;
    factor = factorize(size, pointers, columns, scaled, shift);
    if (factor === null) {
      if (attempts > MAXIMUM_SHIFT_ATTEMPTS) {
        throw new LafeaLinearSolveError('Incomplete Cholesky broke down at every diagonal shift tried.', 'IC_BREAKDOWN', { attempts, shift });
      }
      shift = shift === 0 ? INITIAL_SHIFT : shift * 4;
    }
  }

  const work = new Float64Array(size);
  function apply(residual) {
    // M^-1 r = D^-1/2 L^-T L^-1 D^-1/2 r
    for (let row = 0; row < size; row += 1) {
      let value = residual[row] * scale[row];
      const end = pointers[row + 1] - 1; // the diagonal is last in each row
      for (let offset = pointers[row]; offset < end; offset += 1) value -= factor[offset] * work[columns[offset]];
      work[row] = value / factor[end];
    }
    for (let row = size - 1; row >= 0; row -= 1) {
      const end = pointers[row + 1] - 1;
      const value = work[row] / factor[end];
      work[row] = value;
      for (let offset = pointers[row]; offset < end; offset += 1) work[columns[offset]] -= factor[offset] * value;
    }
    const output = new Array(size);
    for (let row = 0; row < size; row += 1) output[row] = work[row] * scale[row];
    return output;
  }

  return Object.freeze({
    kind: 'IC0',
    apply,
    evidence: Object.freeze({
      preconditioner: 'IC0',
      algorithmRevision: INCOMPLETE_CHOLESKY_REVISION,
      nonzeros: columns.length,
      diagonalShift: shift,
      factorAttempts: attempts,
    }),
  });
}

/** IC(0) on the pattern of the scaled lower triangle; null when a pivot is not positive. */
function factorize(size, pointers, columns, scaled, shift) {
  const factor = new Float64Array(scaled.length);
  const position = new Int32Array(size).fill(-1); // column -> offset in the current row
  for (let row = 0; row < size; row += 1) {
    const start = pointers[row];
    const end = pointers[row + 1] - 1;
    for (let offset = start; offset <= end; offset += 1) position[columns[offset]] = offset;
    for (let offset = start; offset < end; offset += 1) {
      const column = columns[offset];
      let value = scaled[offset];
      // subtract sum over k < column of L[row][k] * L[column][k], on the shared pattern
      const columnEnd = pointers[column + 1] - 1;
      for (let inner = pointers[column]; inner < columnEnd; inner += 1) {
        const at = position[columns[inner]];
        if (at >= 0 && at < offset) value -= factor[at] * factor[inner];
      }
      factor[offset] = value / factor[columnEnd];
    }
    let pivot = scaled[end] + shift;
    for (let offset = start; offset < end; offset += 1) pivot -= factor[offset] * factor[offset];
    for (let offset = start; offset <= end; offset += 1) position[columns[offset]] = -1;
    if (!(pivot > 1e-12) || !Number.isFinite(pivot)) return null;
    factor[end] = Math.sqrt(pivot);
  }
  return factor;
}

function invalid(message) {
  throw new LafeaLinearSolveError(message, 'INVALID_IC_INPUT');
}
