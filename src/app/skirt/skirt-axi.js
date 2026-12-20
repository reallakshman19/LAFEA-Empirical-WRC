/**
 * Axisymmetric (r, z) eight-node quadrilateral (Q8, serendipity) for two linear problems on one mesh:
 *
 *  1. Steady heat conduction:  ∇·(k ∇T) = 0 in the solid of revolution, with prescribed temperature on some
 *     nodes, convection q = h (T − T∞) on element edges, and every other surface adiabatic.
 *     K_e = ∫ k (∂N/∂r ∂N/∂r + ∂N/∂z ∂N/∂z) 2πr dA,  H_e = ∫ h N Nᵀ 2πr ds,  f_e = ∫ h T∞ N 2πr ds.
 *  2. Linear thermoelasticity, small strain, isotropic: strain [εr, εz, εθ, γrz], thermal strain α (T − Tref)
 *     on the three direct strains; f_e = ∫ Bᵀ D ε_th 2πr dA; stress σ = D (B u − ε_th).
 *
 * Everything is the total over the full circumference (2πr). Units: mm, N, MPa, °C; k in W/(mm·K) or any unit as
 * long as h uses the same (the temperatures depend on h / k only).
 *
 * New code for the vessel skirt check (ADV/FEA-24). It does not touch the planar local-continuum kernel or any
 * upstream solver; the linear solve is LAFEA's RCM envelope Cholesky (src/core/lafea-linear-solve). Pure; no DOM.
 */
import { factorEnvelopeCholesky, solveEnvelopeCholesky } from '../../core/lafea-linear-solve/envelope-cholesky.js';

/** Natural coordinates of the Q8 nodes: corners counter-clockwise, then mid-sides 4 (bottom), 5, 6, 7. */
export const Q8_NATURAL = Object.freeze([[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]]);
/** Element edges as [corner, mid-side, corner]. */
export const Q8_EDGES = Object.freeze([[0, 4, 1], [1, 5, 2], [2, 6, 3], [3, 7, 0]]);

const G3 = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]];
const G4 = (() => {
  const a = Math.sqrt(3 / 7 - (2 / 7) * Math.sqrt(6 / 5));
  const b = Math.sqrt(3 / 7 + (2 / 7) * Math.sqrt(6 / 5));
  const wa = (18 + Math.sqrt(30)) / 36;
  const wb = (18 - Math.sqrt(30)) / 36;
  return [[-b, wb], [-a, wa], [a, wa], [b, wb]];
})();

/** Q8 shape functions and their natural derivatives at (ξ, η). */
export function q8Shape(xi, eta) {
  const N = new Array(8);
  const dXi = new Array(8);
  const dEta = new Array(8);
  for (let i = 0; i < 4; i += 1) {
    const [a, b] = Q8_NATURAL[i];
    N[i] = 0.25 * (1 + a * xi) * (1 + b * eta) * (a * xi + b * eta - 1);
    dXi[i] = 0.25 * a * (1 + b * eta) * (2 * a * xi + b * eta);
    dEta[i] = 0.25 * b * (1 + a * xi) * (a * xi + 2 * b * eta);
  }
  for (const i of [4, 6]) {
    const b = Q8_NATURAL[i][1];
    N[i] = 0.5 * (1 - xi * xi) * (1 + b * eta);
    dXi[i] = -xi * (1 + b * eta);
    dEta[i] = 0.5 * b * (1 - xi * xi);
  }
  for (const i of [5, 7]) {
    const a = Q8_NATURAL[i][0];
    N[i] = 0.5 * (1 + a * xi) * (1 - eta * eta);
    dXi[i] = 0.5 * a * (1 - eta * eta);
    dEta[i] = -eta * (1 + a * xi);
  }
  return { N, dXi, dEta };
}

/** Maps (ξ, η) of element `e` to (r, z), the Jacobian determinant and the physical derivatives. */
export function q8Map(mesh, e, xi, eta) {
  const ids = mesh.elements[e];
  const { N, dXi, dEta } = q8Shape(xi, eta);
  let r = 0; let z = 0; let rXi = 0; let zXi = 0; let rEta = 0; let zEta = 0;
  for (let i = 0; i < 8; i += 1) {
    const nr = mesh.r[ids[i]];
    const nz = mesh.z[ids[i]];
    r += N[i] * nr; z += N[i] * nz;
    rXi += dXi[i] * nr; zXi += dXi[i] * nz; rEta += dEta[i] * nr; zEta += dEta[i] * nz;
  }
  const det = rXi * zEta - rEta * zXi;
  if (!(det > 0)) throw new Error(`Element ${e} is inverted or flat (Jacobian ${det}).`);
  const dr = new Array(8);
  const dz = new Array(8);
  for (let i = 0; i < 8; i += 1) {
    dr[i] = (zEta * dXi[i] - zXi * dEta[i]) / det;
    dz[i] = (-rEta * dXi[i] + rXi * dEta[i]) / det;
  }
  return { N, dr, dz, r, z, det };
}

/** Points along edge `edge` (0..3) of an element as natural (ξ, η) for parameter s in [−1, 1]. */
function edgeNatural(edge, s) {
  if (edge === 0) return [s, -1];
  if (edge === 1) return [1, s];
  if (edge === 2) return [-s, 1];
  return [-1, -s];
}

/** Ring length element along an edge: |d(r,z)/ds| at s, and (r, z), N. */
function edgePoint(mesh, e, edge, s) {
  const [xi, eta] = edgeNatural(edge, s);
  const ids = mesh.elements[e];
  const { N, dXi, dEta } = q8Shape(xi, eta);
  const [dxs, des] = edge === 0 ? [1, 0] : edge === 1 ? [0, 1] : edge === 2 ? [-1, 0] : [0, -1];
  let r = 0; let z = 0; let rs = 0; let zs = 0;
  for (let i = 0; i < 8; i += 1) {
    const nr = mesh.r[ids[i]];
    const nz = mesh.z[ids[i]];
    r += N[i] * nr; z += N[i] * nz;
    const d = dXi[i] * dxs + dEta[i] * des;
    rs += d * nr; zs += d * nz;
  }
  return { N, r, z, ds: Math.hypot(rs, zs) };
}

/** A symmetric sparse matrix as rows of Map(column → value), lower triangle and full kept alike. */
function sparse(size) {
  const rows = Array.from({ length: size }, () => new Map());
  return {
    rows,
    add(i, j, v) { if (v !== 0) rows[i].set(j, (rows[i].get(j) ?? 0) + v); },
  };
}

/**
 * Solves K x = f with prescribed values `fixed` (Map dof → value). Returns { x, reaction } where reaction holds
 * (K x − f) at every dof (zero, to round-off, at free dofs), plus the residual of the free equations.
 */
function solvePrescribed(K, f, fixed) {
  const size = f.length;
  const free = [];
  const index = new Int32Array(size).fill(-1);
  for (let i = 0; i < size; i += 1) if (!fixed.has(i)) { index[i] = free.length; free.push(i); }
  const rhs = free.map((i) => f[i]);
  const rows = free.map(() => []);
  let scale = 0;
  free.forEach((i, a) => {
    for (const [j, v] of K.rows[i]) {
      if (fixed.has(j)) rhs[a] -= v * fixed.get(j);
      else if (index[j] <= a) rows[a].push([index[j], v]);
      if (i === j) scale = Math.max(scale, Math.abs(v));
    }
  });
  const factor = factorEnvelopeCholesky(free.length, rows, { pivotTolerance: 1e-13 * scale });
  const xf = solveEnvelopeCholesky(factor, rhs);
  const x = new Float64Array(size);
  for (const [i, v] of fixed) x[i] = v;
  free.forEach((i, a) => { x[i] = xf[a]; });
  const reaction = new Float64Array(size);
  for (let i = 0; i < size; i += 1) {
    let s = -f[i];
    for (const [j, v] of K.rows[i]) s += v * x[j];
    reaction[i] = s;
  }
  let residual = 0;
  let fNorm = 0;
  for (const i of free) { residual = Math.max(residual, Math.abs(reaction[i])); }
  for (let i = 0; i < size; i += 1) fNorm = Math.max(fNorm, Math.abs(f[i]), Math.abs(reaction[i]));
  return { x, reaction, residual: fNorm > 0 ? residual / fNorm : 0 };
}

/**
 * Steady heat conduction.
 * @param {object} mesh { r, z (Float64Array), elements (Int32Array[8][]) }
 * @param {object} p { k, fixed: Map(node → T), convection: [{ e, edge, h, ambient }] }
 * Returns { T, heatIn, heatOut, balance, residual, nodalHeat }: heatIn is the heat entering through the prescribed nodes, heatOut
 * the heat leaving by convection (both W if k, h are in W/mm/K and W/mm²/K), balance = |in − out| / in; nodalHeat
 * is the heat entering at each node (non-zero only at prescribed nodes).
 */
export function solveHeat(mesh, { k, fixed, convection = [] }) {
  const n = mesh.r.length;
  const K = sparse(n);
  const f = new Float64Array(n);
  mesh.elements.forEach((ids, e) => {
    for (const [xi, wx] of G3) {
      for (const [eta, we] of G3) {
        const { dr, dz, r, det } = q8Map(mesh, e, xi, eta);
        const m = 2 * Math.PI * r * det * wx * we * k;
        for (let a = 0; a < 8; a += 1) {
          for (let b = 0; b < 8; b += 1) K.add(ids[a], ids[b], m * (dr[a] * dr[b] + dz[a] * dz[b]));
        }
      }
    }
  });
  for (const { e, edge, h, ambient } of convection) {
    const ids = mesh.elements[e];
    const local = Q8_EDGES[edge];
    for (const [s, w] of G4) {
      const { N, r, ds } = edgePoint(mesh, e, edge, s);
      const m = 2 * Math.PI * r * ds * w * h;
      for (const a of local) {
        f[ids[a]] += m * N[a] * ambient;
        for (const b of local) K.add(ids[a], ids[b], m * N[a] * N[b]);
      }
    }
  }
  const { x: T, reaction, residual } = solvePrescribed(K, f, fixed);
  let heatIn = 0;
  for (const node of fixed.keys()) heatIn += reaction[node];
  let heatOut = 0;
  for (const { e, edge, h, ambient } of convection) {
    const ids = mesh.elements[e];
    for (const [s, w] of G4) {
      const { N, r, ds } = edgePoint(mesh, e, edge, s);
      let t = 0;
      for (let a = 0; a < 8; a += 1) t += N[a] * T[ids[a]];
      heatOut += 2 * Math.PI * r * ds * w * h * (t - ambient);
    }
  }
  const balance = Math.abs(heatIn) > 0 ? Math.abs(heatIn - heatOut) / Math.abs(heatIn) : Math.abs(heatOut);
  return { T, heatIn, heatOut, balance, residual, nodalHeat: reaction };
}

/** The isotropic axisymmetric D matrix for [εr, εz, εθ, γrz]. */
export function dMatrix(E, nu) {
  const f = E / ((1 + nu) * (1 - 2 * nu));
  const d = f * (1 - nu);
  const l = f * nu;
  const g = E / (2 * (1 + nu));
  return [[d, l, l, 0], [l, d, l, 0], [l, l, d, 0], [0, 0, 0, g]];
}

function bMatrix(map) {
  const B = [new Array(16).fill(0), new Array(16).fill(0), new Array(16).fill(0), new Array(16).fill(0)];
  for (let i = 0; i < 8; i += 1) {
    B[0][2 * i] = map.dr[i];
    B[1][2 * i + 1] = map.dz[i];
    B[2][2 * i] = map.N[i] / map.r;
    B[3][2 * i] = map.dz[i];
    B[3][2 * i + 1] = map.dr[i];
  }
  return B;
}

/**
 * Linear thermoelastic solve.
 * @param {object} p { E, nu, alpha, Tref, T (nodal temperatures), fixed: Map(dof → value) with dof = 2·node (UR) or
 *   2·node + 1 (UZ) }. Nodes on the axis (r = 0) get UR = 0 automatically.
 * Returns { u, residual, reaction, stressAt(e, xi, eta), sumReactionZ }.
 */
export function solveThermoelastic(mesh, { E, nu, alpha, Tref, T, fixed }) {
  const n = mesh.r.length;
  const D = dMatrix(E, nu);
  const K = sparse(2 * n);
  const f = new Float64Array(2 * n);
  const bc = new Map(fixed);
  for (let i = 0; i < n; i += 1) if (mesh.r[i] === 0) bc.set(2 * i, 0);
  mesh.elements.forEach((ids, e) => {
    const dofs = ids.flatMap((id) => [2 * id, 2 * id + 1]);
    for (const [xi, wx] of G3) {
      for (const [eta, we] of G3) {
        const map = q8Map(mesh, e, xi, eta);
        const m = 2 * Math.PI * map.r * map.det * wx * we;
        const B = bMatrix(map);
        let t = 0;
        for (let a = 0; a < 8; a += 1) t += map.N[a] * T[ids[a]];
        const eth = alpha * (t - Tref);
        const sth = [D[0][0] * eth + D[0][1] * eth + D[0][2] * eth, D[1][0] * eth + D[1][1] * eth + D[1][2] * eth, D[2][0] * eth + D[2][1] * eth + D[2][2] * eth, 0];
        const DB = D.map((row) => B[0].map((_, c) => row[0] * B[0][c] + row[1] * B[1][c] + row[2] * B[2][c] + row[3] * B[3][c]));
        for (let a = 0; a < 16; a += 1) {
          f[dofs[a]] += m * (B[0][a] * sth[0] + B[1][a] * sth[1] + B[2][a] * sth[2]);
          for (let b = 0; b < 16; b += 1) {
            K.add(dofs[a], dofs[b], m * (B[0][a] * DB[0][b] + B[1][a] * DB[1][b] + B[2][a] * DB[2][b] + B[3][a] * DB[3][b]));
          }
        }
      }
    }
  });
  const { x: u, reaction, residual } = solvePrescribed(K, f, bc);
  let sumReactionZ = 0;
  for (const [dof] of bc) if (dof % 2 === 1) sumReactionZ += reaction[dof];
  /** Stress [σr, σz, σθ, τrz] (MPa) at natural (ξ, η) of element e, from the element's own field. */
  function stressAt(e, xi, eta) {
    const ids = mesh.elements[e];
    const map = q8Map(mesh, e, xi, eta);
    const r = Math.max(map.r, 1e-9);
    const eps = [0, 0, 0, 0];
    let t = 0;
    for (let a = 0; a < 8; a += 1) {
      const ur = u[2 * ids[a]];
      const uz = u[2 * ids[a] + 1];
      eps[0] += map.dr[a] * ur;
      eps[1] += map.dz[a] * uz;
      eps[2] += map.r > 1e-9 ? (map.N[a] * ur) / r : map.dr[a] * ur;
      eps[3] += map.dz[a] * ur + map.dr[a] * uz;
      t += map.N[a] * T[ids[a]];
    }
    const eth = alpha * (t - Tref);
    const m = [eps[0] - eth, eps[1] - eth, eps[2] - eth, eps[3]];
    return D.map((row) => row[0] * m[0] + row[1] * m[1] + row[2] * m[2] + row[3] * m[3]);
  }
  return { u, residual, reaction, stressAt, sumReactionZ };
}

/** Tresca stress intensity of [σr, σz, σθ, τrz]. */
export function stressIntensity([sr, sz, st, trz]) {
  const c = (sr + sz) / 2;
  const rad = Math.hypot((sr - sz) / 2, trz);
  const p = [c + rad, c - rad, st];
  return Math.max(...p) - Math.min(...p);
}

/**
 * Finds (element, ξ, η) holding the point (r, z), by Newton on each element whose box holds the point.
 * Returns null when no element holds it.
 */
export function locate(mesh, r, z, candidates = null) {
  const list = candidates ?? mesh.elements.map((_, e) => e);
  for (const e of list) {
    const ids = mesh.elements[e];
    let rMin = Infinity; let rMax = -Infinity; let zMin = Infinity; let zMax = -Infinity;
    for (const id of ids) {
      rMin = Math.min(rMin, mesh.r[id]); rMax = Math.max(rMax, mesh.r[id]);
      zMin = Math.min(zMin, mesh.z[id]); zMax = Math.max(zMax, mesh.z[id]);
    }
    const tol = 1e-9 * Math.max(1, Math.abs(r), Math.abs(z));
    if (r < rMin - tol || r > rMax + tol || z < zMin - tol || z > zMax + tol) continue;
    let xi = 0; let eta = 0;
    for (let it = 0; it < 30; it += 1) {
      const { N, dXi, dEta } = q8Shape(xi, eta);
      let pr = 0; let pz = 0; let rXi = 0; let zXi = 0; let rEta = 0; let zEta = 0;
      for (let i = 0; i < 8; i += 1) {
        pr += N[i] * mesh.r[ids[i]]; pz += N[i] * mesh.z[ids[i]];
        rXi += dXi[i] * mesh.r[ids[i]]; zXi += dXi[i] * mesh.z[ids[i]];
        rEta += dEta[i] * mesh.r[ids[i]]; zEta += dEta[i] * mesh.z[ids[i]];
      }
      const det = rXi * zEta - rEta * zXi;
      const er = r - pr;
      const ez = z - pz;
      const dxi = (zEta * er - rEta * ez) / det;
      const deta = (-zXi * er + rXi * ez) / det;
      xi += dxi; eta += deta;
      if (Math.abs(dxi) + Math.abs(deta) < 1e-12) break;
    }
    if (Math.abs(xi) <= 1 + 1e-7 && Math.abs(eta) <= 1 + 1e-7) return { e, xi: Math.max(-1, Math.min(1, xi)), eta: Math.max(-1, Math.min(1, eta)) };
  }
  return null;
}

/** Temperature at (ξ, η) of element e. */
export function temperatureAt(mesh, T, e, xi, eta) {
  const { N } = q8Shape(xi, eta);
  return mesh.elements[e].reduce((s, id, a) => s + N[a] * T[id], 0);
}

/**
 * Builds a structured Q8 block on a (u, v) grid: `us` and `vs` are the element-edge parameters (ascending), `map(u, v)`
 * gives { r, z }. Nodes are merged with nodes already in `builder` at the same position (to 1e-6 mm), so blocks that
 * share an edge with the same parameters join. Elements are oriented counter-clockwise in (r, z).
 * Returns the element ids added, with their grid position: [{ e, i, j }].
 */
export function addBlock(builder, us, vs, map) {
  const node = (u, v) => {
    const { r, z } = map(u, v);
    const rr = Math.abs(r) < 1e-9 ? 0 : r;
    const key = `${Math.round(rr * 1e6)}|${Math.round(z * 1e6)}`;
    if (!builder.index.has(key)) { builder.index.set(key, builder.r.length); builder.r.push(rr); builder.z.push(z); }
    return builder.index.get(key);
  };
  const added = [];
  for (let j = 0; j < vs.length - 1; j += 1) {
    for (let i = 0; i < us.length - 1; i += 1) {
      const [u0, u1, v0, v1] = [us[i], us[i + 1], vs[j], vs[j + 1]];
      const um = (u0 + u1) / 2;
      const vm = (v0 + v1) / 2;
      let ids = [node(u0, v0), node(u1, v0), node(u1, v1), node(u0, v1), node(um, v0), node(u1, vm), node(um, v1), node(u0, vm)];
      // Orientation: signed area of the corner quadrilateral.
      const c = ids.slice(0, 4).map((id) => [builder.r[id], builder.z[id]]);
      let area = 0;
      for (let k = 0; k < 4; k += 1) area += c[k][0] * c[(k + 1) % 4][1] - c[(k + 1) % 4][0] * c[k][1];
      let flipped = false;
      if (area < 0) {
        // Mirror in u: corners 0↔1, 3↔2, mid-sides 5↔7.
        ids = [ids[1], ids[0], ids[3], ids[2], ids[4], ids[7], ids[6], ids[5]];
        flipped = true;
      }
      builder.elements.push(ids);
      added.push({ e: builder.elements.length - 1, i, j, flipped });
    }
  }
  return added;
}

export function newBuilder() {
  return { r: [], z: [], elements: [], index: new Map() };
}

export function finishMesh(builder) {
  return { r: Float64Array.from(builder.r), z: Float64Array.from(builder.z), elements: builder.elements };
}

/** Edge-parameter list from a to b with n elements, geometric growth `ratio` (last / first), finest at a. */
export function graded(a, b, n, ratio = 1) {
  if (n < 1) throw new Error('At least one element is needed.');
  const q = n > 1 ? ratio ** (1 / (n - 1)) : 1;
  const sizes = Array.from({ length: n }, (_, i) => q ** i);
  const total = sizes.reduce((s, v) => s + v, 0);
  const out = [a];
  let acc = 0;
  for (const s of sizes) { acc += s; out.push(a + ((b - a) * acc) / total); }
  out[n] = b;
  return out;
}

/** Number of elements for a graded run from `first` size growing by `ratio` up to `maxSize` over `length`. */
export function gradedBySize(a, b, first, maxSize, growth = 1.15) {
  const length = Math.abs(b - a);
  const sizes = [];
  let s = Math.min(first, length);
  let acc = 0;
  while (acc < length - 1e-9) {
    sizes.push(s);
    acc += s;
    s = Math.min(maxSize, s * growth);
  }
  const scale = length / acc;
  const out = [a];
  let pos = 0;
  const sign = b >= a ? 1 : -1;
  for (const size of sizes) { pos += size * scale; out.push(a + sign * pos); }
  out[out.length - 1] = b;
  return out;
}
