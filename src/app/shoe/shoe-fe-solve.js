/**
 * Decision 25, batch 5c1: the direct solve for the pipe-shoe shell model (shoe-fe.js). The shared LAFEA solvers are
 * not changed; this one is for models too big for their envelope (banded) factorisation.
 *
 *  - Ordering: nested dissection by coordinates. The unknowns come in blocks (a node's 5, or a rigid group's 6); each
 *    block has a place (x, s) on the unrolled pipe. Blocks named `last` (the pipe's seam, the shoe's base) go last;
 *    the rest is cut in two across its longer side again and again, the blocks touching the other half forming the
 *    separator, ordered after both halves. On a shell grid this keeps the fill near N·log N, against N^1.5 for a band.
 *  - Factorisation: up-looking sparse Cholesky (the elimination tree gives each row's pattern; Davis, "Direct Methods
 *    for Sparse Linear Systems", 2006, §4), exact apart from round-off, refusing a pivot at or below `pivotTolerance`.
 * Pure; no DOM.
 */

/**
 * Factorises the symmetric positive definite matrix whose lower triangle is `rows` (rows[i]: Map or iterable of
 * [j, value], j ≤ i). blocks: [{ dofs: [indices], at: [x, s], last?: true }] covering every unknown once.
 * Returns solve(b) → x, with solve.evidence.
 */
export function factorNestedDissection(size, rows, blocks, { pivotTolerance = 1e-13, leaf = 48 } = {}) {
  const perm = nestedDissection(size, rows, blocks, leaf);
  const inv = new Int32Array(size);
  perm.forEach((old, k) => { inv[old] = k; });
  // The permuted matrix, upper triangle by columns (CSC).
  const colCount = new Int32Array(size + 1);
  for (let i = 0; i < size; i += 1) for (const [j] of rows[i]) colCount[Math.max(inv[i], inv[j]) + 1] += 1;
  for (let k = 0; k < size; k += 1) colCount[k + 1] += colCount[k];
  const Ap = colCount.slice();
  const Ai = new Int32Array(Ap[size]);
  const Ax = new Float64Array(Ap[size]);
  const next = Ap.slice(0, size);
  for (let i = 0; i < size; i += 1) {
    for (const [j, v] of rows[i]) {
      const a = inv[i]; const b = inv[j];
      const col = Math.max(a, b);
      Ai[next[col]] = Math.min(a, b); Ax[next[col]++] = v;
    }
  }
  // The elimination tree.
  const parent = new Int32Array(size).fill(-1);
  const ancestor = new Int32Array(size).fill(-1);
  for (let k = 0; k < size; k += 1) {
    for (let p = Ap[k]; p < Ap[k + 1]; p += 1) {
      let i = Ai[p];
      while (i !== -1 && i < k) { const up = ancestor[i]; ancestor[i] = k; if (up === -1) parent[i] = k; i = up; }
    }
  }
  const stack = new Int32Array(size);
  const mark = new Int32Array(size).fill(-1);
  // Row k's pattern of L (columns < k), in topological order: stack[top..size-1].
  const reach = (k) => {
    let top = size;
    mark[k] = k;
    for (let p = Ap[k]; p < Ap[k + 1]; p += 1) {
      let i = Ai[p];
      if (i > k) continue;
      let len = 0;
      const path = [];
      for (; mark[i] !== k; i = parent[i]) { path.push(i); mark[i] = k; len += 1; }
      while (len > 0) stack[--top] = path[--len];
    }
    return top;
  };
  // Column counts (a symbolic pass), then the numeric factor.
  const count = new Int32Array(size).fill(1);
  for (let k = 0; k < size; k += 1) { const top = reach(k); for (let q = top; q < size; q += 1) count[stack[q]] += 1; }
  mark.fill(-1);
  const Lp = new Float64Array(size + 1);
  for (let k = 0; k < size; k += 1) Lp[k + 1] = Lp[k] + count[k];
  const nnz = Lp[size];
  const Li = new Int32Array(nnz);
  const Lx = new Float64Array(nnz);
  const fillAt = new Float64Array(size);
  for (let k = 0; k < size; k += 1) fillAt[k] = Lp[k];
  const x = new Float64Array(size);
  let flops = 0;
  for (let k = 0; k < size; k += 1) {
    const top = reach(k);
    x[k] = 0;
    for (let p = Ap[k]; p < Ap[k + 1]; p += 1) if (Ai[p] <= k) x[Ai[p]] = Ax[p];
    let d = x[k];
    x[k] = 0;
    for (let q = top; q < size; q += 1) {
      const i = stack[q];
      const lki = x[i] / Lx[Lp[i]];
      x[i] = 0;
      const end = fillAt[i];
      for (let p = Lp[i] + 1; p < end; p += 1) x[Li[p]] -= Lx[p] * lki;
      flops += end - Lp[i];
      d -= lki * lki;
      Li[fillAt[i]] = k; Lx[fillAt[i]++] = lki;
    }
    if (!(d > pivotTolerance)) throw new Error(`The shoe model's stiffness is not positive definite (pivot ${d} at unknown ${perm[k]}): a part of it is not held.`);
    Li[fillAt[k]] = k; Lx[fillAt[k]++] = Math.sqrt(d);
  }
  const solve = (b) => {
    const y = new Float64Array(size);
    for (let k = 0; k < size; k += 1) y[k] = b[perm[k]];
    for (let j = 0; j < size; j += 1) { // L y = b
      y[j] /= Lx[Lp[j]];
      for (let p = Lp[j] + 1; p < Lp[j + 1]; p += 1) y[Li[p]] -= Lx[p] * y[j];
    }
    for (let j = size - 1; j >= 0; j -= 1) { // Lᵀ x = y
      for (let p = Lp[j] + 1; p < Lp[j + 1]; p += 1) y[j] -= Lx[p] * y[Li[p]];
      y[j] /= Lx[Lp[j]];
    }
    const out = new Array(size);
    for (let k = 0; k < size; k += 1) out[perm[k]] = y[k];
    return out;
  };
  solve.evidence = { method: 'sparse Cholesky, nested dissection', unknowns: size, factorEntries: nnz, multiplyAdds: flops };
  return solve;
}

/** The elimination order: blocks by nested dissection, each block's unknowns together. */
function nestedDissection(size, rows, blocks, leaf) {
  const blockOf = new Int32Array(size).fill(-1);
  blocks.forEach((b, bi) => b.dofs.forEach((d) => { blockOf[d] = bi; }));
  if (blockOf.some((b) => b < 0)) throw new Error('Every unknown must be in one block.');
  const adj = blocks.map(() => new Set());
  for (let i = 0; i < size; i += 1) {
    for (const [j] of rows[i]) {
      const a = blockOf[i]; const b = blockOf[j];
      if (a !== b) { adj[a].add(b); adj[b].add(a); }
    }
  }
  const order = [];
  const lastOnes = blocks.map((b, i) => [b, i]).filter(([b]) => b.last).map(([, i]) => i);
  const rest = blocks.map((b, i) => [b, i]).filter(([b]) => !b.last).map(([, i]) => i);
  const inSet = new Int32Array(blocks.length).fill(-1);
  let tag = 0;
  const dissect = (set) => {
    if (set.length <= leaf) { order.push(...set); return; }
    const xs = set.map((i) => blocks[i].at[0]);
    const ss = set.map((i) => blocks[i].at[1]);
    const axis = Math.max(...xs) - Math.min(...xs) >= Math.max(...ss) - Math.min(...ss) ? 0 : 1;
    const sorted = [...set].sort((a, b) => blocks[a].at[axis] - blocks[b].at[axis] || a - b);
    const half = sorted.length >> 1;
    const cut = blocks[sorted[half]].at[axis];
    const left = sorted.filter((i) => blocks[i].at[axis] < cut);
    const right = sorted.filter((i) => blocks[i].at[axis] >= cut);
    if (!left.length || !right.length) { order.push(...set); return; }
    tag += 1;
    const rightTag = tag;
    for (const i of right) inSet[i] = rightTag;
    const sep = left.filter((i) => [...adj[i]].some((j) => inSet[j] === rightTag));
    const sepSet = new Set(sep);
    dissect(left.filter((i) => !sepSet.has(i)));
    dissect(right);
    order.push(...sep);
  };
  dissect(rest);
  order.push(...lastOnes);
  return order.flatMap((bi) => blocks[bi].dofs);
}
