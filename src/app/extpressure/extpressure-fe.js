/**
 * Pipe under external pressure, the FE: a linear buckling analysis (LBA) of a plain pipe between two rings that hold
 * it round, on the LAFEA shell core (CST + DKT triangles; the shared solver is not changed). docs/EXTERNAL-PRESSURE.md.
 *
 * The model (x along the pipe, its axis the x axis; s = Rm·θ round it):
 *  - a cylinder of mean radius Rm = (OD − t)/2 and length L between the rings, a structured grid of triangles: an odd
 *    number of lines round the pipe (an even number lets the shell core's triangles turn freely, as in the bare pipe
 *    model), enough for the lobes expected; along it, graded fine at each ring (the bending there before buckling);
 *  - each end ring held round (no movement in the ring's plane), free along the pipe and free to turn: the simply
 *    supported cylinder of the classical theory. One node held along the pipe;
 *  - step 1, before buckling: a linear static solve under a reference external pressure of 1 MPa on the barrel, as
 *    nodal forces (each triangle's p·area normal to it, a third to each node); with the end load, also the closed
 *    ends' axial thrust p·π·Rm² spread evenly on each end ring, pushing the ends together;
 *  - step 2, buckling: K φ = λ G φ, G = −(K_G + K_L). K_G is each triangle's geometric stiffness from its membrane
 *    forces (mean of the two surfaces' stresses × thickness), on all three displacement components, linear over the
 *    triangle. K_L is the pressure's load stiffness: the pressure stays normal to the moving wall (a follower load, as
 *    the classical tube results assume); made symmetric. λ, the lowest positive, is the buckling pressure in MPa,
 *    found by subspace iteration with the factorised K;
 *  - read: the buckling pressure, the lobes round the pipe n and the half-waves along it m from the mode shape, and
 *    the checks: the static step's hoop stress at mid-length against p·Rm/t, energy against work, and the mode's
 *    Rayleigh quotient against λ.
 * Pure; no DOM. Units: mm, N, MPa.
 */
import { BASE_LIMITATIONS, CANONICAL_UNITS, DOFS, FORMULATION, MODEL_SCHEMA, RESULT_REQUEST, createCanonicalLocalShellModel } from '../../core/local-shell/index.js';
import { buildShellElementEvidence } from '../../core/local-shell/element.js';
import { recoverElement } from '../../core/local-shell/recovery.js';
import { expandOffset, reduceElement } from '../../core/local-shell/offset-coupling.js';
import { assembleSparseSymmetric } from '../../core/lafea-linear-solve/index.js';
import { qualificationProfile } from '../lafea/nozzle-shell.js';
import { factorNestedDissection } from '../shoe/shoe-fe-solve.js';
import { gradedPoints, splitQuad } from '../shoe/shoe-fe.js';
import { donnellPressure } from './extpressure-theory.js';

export const EXT_PRESSURE_FE_E = 200000;
export const EXT_PRESSURE_FE_NU = 0.3;
/** Mesh levels: lines round the pipe per lobe (odd: an even count lets the shell core's triangles turn freely, as in
 * the bare pipe model), and for the whole ring (checks only) at least `around`. Both: elements
 * along the pipe between the rings, and the finest step along it at each ring as a share of √(Rm·t). The flat
 * triangles are stiff for the wall's bending into lobes: on Rm/t 50, L = 2Rm (n = 5), whole ring, 8 lines a lobe read
 * 20 % above the converged value, 16 about 5 %, 32 about 0.8 %, 48 about 0.4 % (docs/EXTERNAL-PRESSURE.md). */
export const EXT_PRESSURE_FE_LEVELS = Object.freeze([
  Object.freeze({ perLobe: 33, around: 65, along: 16, fine: 0.5, growth: 1.4 }),
  Object.freeze({ perLobe: 49, around: 97, along: 24, fine: 0.35, growth: 1.3 }),
  Object.freeze({ perLobe: 73, around: 145, along: 36, fine: 0.25, growth: 1.2 }),
]);
export const EXT_PRESSURE_FE_LIMITS = Object.freeze([
  'Linear buckling (LBA) of a perfect pipe: no out-of-roundness, no residual stress, no plasticity. Real pipes collapse below this pressure; a code applies its own reduction for that, which this FE does not.',
  'Linear elastic thin shells (CST + DKT triangles), E and ν as entered.',
  'Each end held round by a ring (stiffener, flange or end cap) that does not move in its own plane but lets the pipe turn and slide along: the simply supported cylinder of the classical theory. A ring that is itself flexible is not modelled.',
  'The pressure stays normal to the wall as it moves (a follower load). With the end load, the closed ends\' thrust is a fixed axial load on the end rings.',
  'A plain pipe of one wall thickness: no stiffeners between the rings, no nozzles or supports.',
]);

const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const skew = (a) => [[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]];

/** The model's description from the tab's inputs (mm): OD, t (the wall the FE uses), L (between the rings), endLoad. */
export function extPressureFeSpec(input) {
  const OD = num(input.OD);
  const t = num(input.t);
  return { OD, t, Rm: (OD - t) / 2, L: num(input.L), endLoad: !!input.endLoad };
}

/** Problems that stop the model, as sentences. */
export function extPressureFeProblems(input) {
  const s = extPressureFeSpec(input);
  const out = [];
  if (!(s.OD > 0) || !(s.t > 0) || !(s.t < s.OD / 2)) out.push('The pipe needs an outside diameter and a wall more than 0, the wall less than half the diameter.');
  if (!(s.L > 0)) out.push('Enter the length between the rings (more than 0).');
  if (out.length) return out;
  if (s.Rm / s.t < 5) out.push('The wall is too thick for thin-shell buckling (mean radius below 5 walls).');
  if (s.L / s.Rm > 200) out.push('The pipe is longer than 200 radii between the rings: use the long-tube result.');
  return out;
}

/** Lines along the pipe: graded fine at both rings, `count` coarse elements between. */
function linesAlong(L, fine, count, growth) {
  const coarse = L / count;
  if (fine >= coarse) return Array.from({ length: count + 1 }, (_, k) => (k * L) / count);
  return [0, ...gradedPoints(0, L, fine, coarse, growth), L];
}

/**
 * The mesh: nodes, triangles and the lines round and along the pipe. options.level 0, 1 or 2. options.lobes n: one
 * lobe, θ from 0 to 2π/n, its last line of nodes an image of the first, turned by 2π/n (the mode of a perfect round
 * pipe repeats round it, so one lobe repeated n times holds every mode of n lobes, and of 2n, 3n …).
 * options.ring: the whole ring instead, sized for options.lobes (checks only).
 */
export function buildExtPressureMesh(spec, options = {}) {
  const level = options.level ?? 1;
  const lv = EXT_PRESSURE_FE_LEVELS[level];
  if (!lv) throw new Error(`Mesh level ${level} is not one of 0 to ${EXT_PRESSURE_FE_LEVELS.length - 1}.`);
  const { Rm, t, L } = spec;
  const lobes = options.lobes ?? donnellPressure({ Rm, t, L, E: EXT_PRESSURE_FE_E, nu: EXT_PRESSURE_FE_NU, endLoad: spec.endLoad }).n;
  if (!(Number.isInteger(lobes) && lobes >= 2)) throw new Error('The number of lobes must be a whole number, 2 or more.');
  const ring = !!options.ring;
  let count = ring ? Math.max(lv.around, Math.ceil(lv.perLobe * lobes)) : lv.perLobe;
  if (count % 2 === 0) count += 1;
  const span = ring ? 2 * Math.PI : (2 * Math.PI) / lobes;
  const thetas = Array.from({ length: ring ? count : count + 1 }, (_, i) => (span * i) / count);
  const ns = thetas.length;
  const xLines = linesAlong(L, lv.fine * Math.sqrt(Rm * t), lv.along, lv.growth);
  const nx = xLines.length;
  const nodes = [];
  const id = (i, j) => `N:${ring ? (i + ns) % ns : i}:${j}`;
  for (let i = 0; i < ns; i += 1) {
    const th = thetas[i];
    const director = [0, Math.sin(th), Math.cos(th)];
    for (let j = 0; j < nx; j += 1) {
      nodes.push({ nodeId: id(i, j), position: [xLines[j], Rm * Math.sin(th), Rm * Math.cos(th)], director, rotationBasis1: [1, 0, 0], rotationBasis2: cross(director, [1, 0, 0]), sourceReference: 'pipe', i, j, theta: th, image: !ring && i === ns - 1, edge: !ring && (i === 0 || i === ns - 1) });
    }
  }
  const index = new Map(nodes.map((n, k) => [n.nodeId, k]));
  const elements = [];
  for (let i = 0; i < (ring ? ns : ns - 1); i += 1) {
    for (let j = 0; j < nx - 1; j += 1) {
      const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
      splitQuad(q, (i + j) % 2 === 1).forEach((ids, h) => {
        const [a, b, c] = ids.map((k) => nodes[index.get(k)]);
        const normal = cross(sub(b.position, a.position), sub(c.position, a.position));
        const order = dot(normal, a.director) > 0 ? ids : [ids[0], ids[2], ids[1]];
        elements.push({ elementId: `Q:${i}:${j}:${h}`, nodeIds: order, materialId: 'steel', thickness: t, sourceReference: 'pipe' });
      });
    }
  }
  return { spec, level, nodes, elements, index, xLines, thetas, ns, nx, lobes, ring, span };
}

/** y = A x for a symmetric matrix kept as its lower triangle (assembleSparseSymmetric's rows). */
function symMul(A, x) {
  const y = new Float64Array(x.length);
  A.rows.forEach((row, r) => {
    for (const [c, v] of row) {
      y[r] += v * x[c];
      if (c !== r) y[c] += v * x[r];
    }
  });
  return y;
}
const vdot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 1) s += a[i] * b[i]; return s; };

/** Eigenvalues and vectors of a small symmetric matrix (cyclic Jacobi). */
export function jacobiEigen(A) {
  const n = A.length;
  const a = A.map((r) => [...r]);
  const v = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep += 1) {
    let off = 0;
    for (let p = 0; p < n; p += 1) for (let q = p + 1; q < n; q += 1) off += a[p][q] ** 2;
    if (off < 1e-30) break;
    for (let p = 0; p < n; p += 1) {
      for (let q = p + 1; q < n; q += 1) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const tt = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(tt * tt + 1);
        const s = tt * c;
        for (let k = 0; k < n; k += 1) {
          const akp = a[k][p]; const akq = a[k][q];
          a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k += 1) {
          const apk = a[p][k]; const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k += 1) {
          const vkp = v[k][p]; const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  return { values: a.map((r, i) => r[i]), vectors: v };
}

/** Cholesky of a small symmetric positive definite matrix: L (lower). */
function cholesky(A) {
  const n = A.length;
  const L = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      let s = A[i][j];
      for (let k = 0; k < j; k += 1) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (!(s > 0)) throw new Error('The buckling search lost its directions (a matrix that is not positive).');
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  }
  return L;
}

/** A small deterministic random number source, so a run is repeatable. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 - 0.5; };
}

/**
 * The lowest positive λ of K φ = λ G φ (K positive definite and factorised as `solve`, G symmetric): subspace
 * iteration with `q` vectors. Returns { lambda, vector, iterations, change }.
 */
export function lowestBuckling(size, solve, G, { q = 12, maxIterations = 200, tolerance = 1e-7 } = {}) {
  const rnd = seeded(12345);
  let X = Array.from({ length: Math.min(q, size) }, () => Float64Array.from({ length: size }, rnd));
  let last = NaN;
  let change = Infinity;
  for (let it = 1; it <= maxIterations; it += 1) {
    const W = X.map((x) => symMul(G, x));
    const Y = W.map((w) => solve(w));
    const m = Y.length;
    // Rayleigh–Ritz: Kr = Yᵀ K Y = Yᵀ W, Gr = Yᵀ G Y; solve Gr z = θ Kr z, θ = 1/λ.
    const GY = Y.map((y) => symMul(G, y));
    const Kr = Array.from({ length: m }, (_, a) => Array.from({ length: m }, (__, b) => (vdot(Y[a], W[b]) + vdot(Y[b], W[a])) / 2));
    const Gr = Array.from({ length: m }, (_, a) => Array.from({ length: m }, (__, b) => (vdot(Y[a], GY[b]) + vdot(Y[b], GY[a])) / 2));
    const Lc = cholesky(Kr);
    // M = L⁻¹ Gr L⁻ᵀ.
    const inv = Array.from({ length: m }, () => Array(m).fill(0));
    for (let c = 0; c < m; c += 1) {
      for (let i = 0; i < m; i += 1) {
        let s = i === c ? 1 : 0;
        for (let k = 0; k < i; k += 1) s -= Lc[i][k] * inv[k][c];
        inv[i][c] = s / Lc[i][i];
      }
    }
    const M = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (__, j) => {
      let s = 0;
      for (let a = 0; a < m; a += 1) for (let b = 0; b < m; b += 1) s += inv[i][a] * Gr[a][b] * inv[j][b];
      return s;
    }));
    const { values, vectors } = jacobiEigen(M);
    const order = values.map((v, i) => [v, i]).sort((u, v) => v[0] - u[0]).map(([, i]) => i);
    // z = L⁻ᵀ w for each Ritz vector, then X = Y Z.
    X = order.map((k) => {
      const w = vectors.map((row) => row[k]);
      const z = Array(m).fill(0);
      for (let i = m - 1; i >= 0; i -= 1) {
        let s = w[i];
        for (let r = i + 1; r < m; r += 1) s -= Lc[r][i] * z[r];
        z[i] = s / Lc[i][i];
      }
      const x = new Float64Array(size);
      for (let a = 0; a < m; a += 1) if (z[a]) for (let g = 0; g < size; g += 1) x[g] += z[a] * Y[a][g];
      const norm = Math.sqrt(vdot(x, x)) || 1;
      for (let g = 0; g < size; g += 1) x[g] /= norm;
      return x;
    });
    const theta = values[order[0]];
    if (!(theta > 0)) throw new Error('The pipe does not buckle under this load (no positive buckling pressure).');
    change = Math.abs(theta - last) / Math.abs(theta);
    last = theta;
    if (change < tolerance && it > 3) return { lambda: 1 / theta, vector: X[0], iterations: it, change };
  }
  return { lambda: 1 / last, vector: X[0], iterations: maxIterations, change };
}

/** Each triangle's geometric stiffness and pressure load stiffness (per 1 MPa), on UX, UY, UZ of its three nodes. */
export function triangleStabilityMatrices(points, local, N, p = 1) {
  const [[x1, y1], [x2, y2], [x3, y3]] = local;
  const twoA = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
  const A = twoA / 2;
  const bx = [(y2 - y3) / twoA, (y3 - y1) / twoA, (y1 - y2) / twoA];
  const cy = [(x3 - x2) / twoA, (x1 - x3) / twoA, (x2 - x1) / twoA];
  const Kg = Array.from({ length: 9 }, () => Array(9).fill(0));
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      const s = A * (N.x * bx[i] * bx[j] + N.y * cy[i] * cy[j] + N.xy * (bx[i] * cy[j] + cy[i] * bx[j]));
      for (let c = 0; c < 3; c += 1) Kg[3 * i + c][3 * j + c] = s;
    }
  }
  // Follower pressure: each node carries f = −(p/6)(b × c), b = x2 − x1, c = x3 − x1 (outward normal); the load
  // stiffness is −∂f/∂x = (p/6)[[c]× − [b]×, −[c]×, [b]×] in every node's rows, then made symmetric.
  const b = sub(points[1], points[0]);
  const c = sub(points[2], points[0]);
  const cols = [skew(c).map((r, k) => r.map((v, l) => v - skew(b)[k][l])), skew(c).map((r) => r.map((v) => -v)), skew(b)];
  const Kl = Array.from({ length: 9 }, () => Array(9).fill(0));
  for (let i = 0; i < 3; i += 1) for (let r = 0; r < 3; r += 1) for (let j = 0; j < 3; j += 1) for (let k = 0; k < 3; k += 1) Kl[3 * i + r][3 * j + k] = (p / 6) * cols[j][r][k];
  const KlSym = Kl.map((row, a) => row.map((v, bIdx) => (v + Kl[bIdx][a]) / 2));
  return { Kg, Kl: KlSym };
}

/**
 * Solves the buckling of the pipe. options: level (0 or 1), elasticModulus, poissonRatio, nExpected (lines round
 * the pipe sized for it; by default Donnell's n), stiffness: 'full' (K_G + K_L, the default), 'geometric' (K_G only:
 * the pressure keeps its direction; for the checks only).
 */
export function solveExtPressureFe(spec, options = {}) {
  const E = options.elasticModulus ?? EXT_PRESSURE_FE_E;
  const nu = options.poissonRatio ?? EXT_PRESSURE_FE_NU;
  const fe = buildExtPressureMesh(spec, options);
  const { nodes, elements, ns, nx, xLines } = fe;
  const { Rm, t, L } = spec;
  const source = {
    schema: MODEL_SCHEMA, modelIdentity: 'PIPE_EXTERNAL_PRESSURE_SHELL', modelVersion: '1', sourceAncestry: ['ext-pressure/1'], units: { ...CANONICAL_UNITS }, formulation: FORMULATION,
    nodes: nodes.map((n) => ({ nodeId: n.nodeId, position: n.position, director: n.director, rotationBasis1: n.rotationBasis1, rotationBasis2: n.rotationBasis2, sourceReference: n.sourceReference })), elements,
    materials: [{ materialId: 'steel', elasticModulus: E, poissonRatio: nu, sourceReference: 'steel' }],
    constraints: [], loadCases: [{ loadCaseId: 'pressure', sourceReference: 'pressure', pressureLoads: [], nodalLoads: [] }],
    resultRequests: { ...RESULT_REQUEST, stressSurfaces: [...RESULT_REQUEST.stressSurfaces] }, qualificationProfile: qualificationProfile(), limitations: [...BASE_LIMITATIONS],
  };
  const model = createCanonicalLocalShellModel(source);
  const evidence = buildShellElementEvidence(model);
  const mNodes = model.nodes;
  const meta = new Map(nodes.map((n) => [n.nodeId, n]));
  // Held: the end rings' movement in their plane (UY, UZ), and UX at one end node. One lobe: the image line's nodes
  // move as the first line's, turned by the lobe's angle α (cylindrical components equal); no unknowns of their own.
  const rows = Array.from({ length: 5 * mNodes.length }, () => []);
  const blocks = [];
  let size = 0;
  const alpha = fe.span;
  const [ca, sa] = [Math.cos(alpha), Math.sin(alpha)];
  const kOf = new Map(mNodes.map((node, k) => [node.nodeId, k]));
  mNodes.forEach((node, k) => {
    const n = meta.get(node.nodeId);
    if (n.image) {
      const m0 = 5 * kOf.get(`N:0:${n.j}`);
      const comb = (pairs) => pairs.flatMap(([d, c]) => rows[m0 + d].map(([r, v]) => [r, c * v])).filter(([, v]) => v !== 0);
      rows[5 * k] = comb([[0, 1]]);
      rows[5 * k + 1] = comb([[1, ca], [2, sa]]);
      rows[5 * k + 2] = comb([[1, -sa], [2, ca]]);
      rows[5 * k + 3] = comb([[3, 1]]);
      rows[5 * k + 4] = comb([[4, 1]]);
      return;
    }
    const end = n.j === 0 || n.j === nx - 1;
    const dofs = [];
    for (let d = 0; d < 5; d += 1) {
      if (end && (d === 1 || d === 2)) continue;
      if (d === 0 && n.i === 0 && n.j === 0) continue;
      rows[5 * k + d] = [[size, 1]];
      dofs.push(size);
      size += 1;
    }
    blocks.push({ dofs, at: [node.position[0], Rm * n.theta], last: n.i === 0 });
  });
  const transform = { size, rows };
  const dofIndex = new Map(mNodes.flatMap((node, i) => DOFS.map((dof, j) => [`${node.nodeId}:${dof}`, 5 * i + j])));
  const elementDofs = evidence.map((e) => e.globalDofOrdering.map((d) => dofIndex.get(d)));
  const K = assembleSparseSymmetric(size, evidence.map((e, k) => reduceElement(transform, elementDofs[k], e.globalStiffness)).filter((c) => c.indices.length));
  const diagonal = K.rows.map((row, i) => row.get(i) ?? 0);
  if (diagonal.some((v) => !(v > 0))) throw new Error('The pipe model has a part that nothing holds (a zero stiffness).');
  const sc = diagonal.map((v) => 1 / Math.sqrt(v));
  const scaled = K.rows.map((row, i) => new Map([...row].map(([j, v]) => [j, v * sc[i] * sc[j]])));
  // The lower triangle only is kept; the factor takes each entry once.
  const factor = factorNestedDissection(size, scaled, blocks);
  const solve = (f) => { const y = factor(Array.from(f, (v, i) => v * sc[i])); return Float64Array.from(y, (v, i) => v * sc[i]); };

  // Step 1: the stress before buckling, at 1 MPa.
  const position = new Map(mNodes.map((n) => [n.nodeId, n.position]));
  const fullLoad = new Float64Array(5 * mNodes.length);
  const nodeAt = new Map(mNodes.map((n, i) => [n.nodeId, i]));
  for (const e of model.elements) {
    const [p1, p2, p3] = e.nodeIds.map((id) => position.get(id));
    const area = cross(sub(p2, p1), sub(p3, p1));
    for (const id of e.nodeIds) for (let d = 0; d < 3; d += 1) fullLoad[5 * nodeAt.get(id) + d] -= area[d] / 6;
  }
  if (spec.endLoad) {
    // The closed ends' thrust, p·π·Rm² on the whole ring, shared by arc (a sector's edge nodes take half a step).
    const step = fe.span / (fe.ring ? ns : ns - 1);
    for (const n of nodes) {
      const share = (Math.PI * Rm * Rm * step * (n.edge ? 0.5 : 1)) / (2 * Math.PI);
      if (n.j === 0) fullLoad[5 * nodeAt.get(n.nodeId)] += share;
      if (n.j === nx - 1) fullLoad[5 * nodeAt.get(n.nodeId)] -= share;
    }
  }
  // What one end carries, for the check: p·π·Rm² over the lobes (1 MPa here).
  const endThrust = spec.endLoad ? nodes.reduce((s, n) => s + (n.j === 0 ? fullLoad[5 * nodeAt.get(n.nodeId)] : 0), 0) * (fe.ring ? 1 : fe.lobes) : 0;
  const f = new Float64Array(size);
  fullLoad.forEach((v, g) => { for (const [r, c] of rows[g]) f[r] += c * v; });
  const q = solve(f);
  const u = expandOffset(transform, q);
  const work = 0.5 * fullLoad.reduce((s, v, i) => s + v * u[i], 0);
  const energy = 0.5 * vdot(q, symMul(K, q));

  // Membrane forces and the stability matrices.
  const stabilityContributions = [];
  let hoopMid = 0;
  let hoopCount = 0;
  const mid = L / 2;
  const midBand = Math.max(...xLines.map((x, j) => (j ? x - xLines[j - 1] : 0)));
  evidence.forEach((e, k) => {
    const r = recoverElement(e, { dofIndex }, u, { loadCaseId: 'pressure' });
    const mem = { x: 0, y: 0, xy: 0 };
    for (const pt of r.integrationPoints) {
      for (const surface of ['TOP', 'BOTTOM']) {
        const s = pt.surfaces.find((row) => row.surface === surface).combinedStress;
        mem.x += s.sigmaX; mem.y += s.sigmaY; mem.xy += s.tauXY;
      }
    }
    const share = t / (2 * r.integrationPoints.length);
    const N = { x: mem.x * share, y: mem.y * share, xy: mem.xy * share };
    const pts = e.nodeIds.map((id) => position.get(id));
    const centroid = [0, 1, 2].map((d) => (pts[0][d] + pts[1][d] + pts[2][d]) / 3);
    if (Math.abs(centroid[0] - mid) <= midBand) {
      // The hoop direction at the centroid, in the element's plane.
      const th = Math.atan2(centroid[1], centroid[2]);
      const hoop = [0, Math.cos(th), -Math.sin(th)];
      const a = dot(hoop, e.localFrame.ex); const b = dot(hoop, e.localFrame.ey); const l = Math.hypot(a, b);
      hoopMid += ((a / l) ** 2 * N.x + (b / l) ** 2 * N.y + 2 * (a / l) * (b / l) * N.xy) / t;
      hoopCount += 1;
    }
    const { Kg, Kl } = triangleStabilityMatrices(pts, e.localCoordinates, N);
    const useLoad = options.stiffness !== 'geometric';
    // G = −(K_G + K_L), on the element's 15 DOFs (UX, UY, UZ of each node; no rotations).
    const G = Array.from({ length: 15 }, () => Array(15).fill(0));
    for (let i = 0; i < 3; i += 1) for (let a = 0; a < 3; a += 1) for (let j = 0; j < 3; j += 1) for (let b = 0; b < 3; b += 1) {
      G[5 * i + a][5 * j + b] = -(Kg[3 * i + a][3 * j + b] + (useLoad ? Kl[3 * i + a][3 * j + b] : 0));
    }
    stabilityContributions.push(reduceElement(transform, elementDofs[k], G));
  });
  const G = assembleSparseSymmetric(size, stabilityContributions.filter((c) => c.indices.length));

  // Step 2: buckling.
  const eig = lowestBuckling(size, solve, G, options.eigen);
  const phi = eig.vector;
  const rayleigh = vdot(phi, symMul(K, phi)) / vdot(phi, symMul(G, phi));
  const modeFull = expandOffset(transform, Array.from(phi));
  // By the model's own node order: it sorts the nodes by name, so it is not the order the mesh was built in.
  const radial = new Map(mNodes.map((node, k) => [node.nodeId, dot([modeFull[5 * k], modeFull[5 * k + 1], modeFull[5 * k + 2]], meta.get(node.nodeId).director)]));
  // Lobes round the pipe: the strongest harmonic of the radial movement on the ring of largest movement.
  let jPeak = 0;
  let peak = -1;
  for (let j = 0; j < nx; j += 1) {
    let s = 0;
    for (let i = 0; i < ns; i += 1) s += radial.get(`N:${i}:${j}`) ** 2;
    if (s > peak) { peak = s; jPeak = j; }
  }
  const ringValues = Array.from({ length: fe.ring ? ns : ns - 1 }, (_, i) => radial.get(`N:${i}:${jPeak}`));
  // The strongest of cos(h·θ) and sin(h·θ) over the nodes (whole ring: h = 0 … ns/2; sector: h = n, 2n, 3n …).
  const candidates = fe.ring ? Array.from({ length: (ns + 1) / 2 }, (_, h) => h) : Array.from({ length: Math.floor((ns - 1) / 2) }, (_, k) => (k + 1) * fe.lobes);
  let n = candidates[0];
  let best = -1;
  for (const h of candidates) {
    let c = 0; let sn = 0;
    ringValues.forEach((w, i) => { c += w * Math.cos(h * fe.thetas[i]); sn += w * Math.sin(h * fe.thetas[i]); });
    const amp = Math.hypot(c, sn);
    if (amp > best) { best = amp; n = h; }
  }
  const ring = ringValues;
  // Half-waves along: sign changes of the radial movement along the line of largest movement.
  const iPeak = ring.reduce((bIdx, w, i) => (Math.abs(w) > Math.abs(ring[bIdx]) ? i : bIdx), 0);
  const line = Array.from({ length: nx }, (_, j) => radial.get(`N:${iPeak}:${j}`));
  const top = Math.max(...line.map(Math.abs));
  const signs = line.filter((w) => Math.abs(w) > 0.05 * top).map(Math.sign);
  const m = 1 + signs.reduce((acc, sgn, k) => acc + (k && sgn !== signs[k - 1] ? 1 : 0), 0);
  return {
    level: fe.level,
    pressure: eig.lambda,
    lobes: n,
    halfWaves: m,
    model: fe.ring ? 'ring' : 'lobe',
    modelLobes: fe.lobes,
    mode: { ring, along: line, xLines: [...xLines] },
    mesh: { nodes: nodes.length, elements: elements.length, unknowns: size, around: ns, along: nx, nExpected: fe.nExpected },
    geometry: { Rm, t, L, OD: spec.OD, endLoad: spec.endLoad },
    checks: {
      hoopStressMid: hoopMid / Math.max(hoopCount, 1), hoopStressTheory: -Rm / t,
      energy, work, energyError: Math.abs(energy - work) / Math.max(Math.abs(work), 1e-300),
      endThrust, endThrustTheory: spec.endLoad ? Math.PI * Rm * Rm : 0,
      rayleigh, rayleighError: Math.abs(rayleigh - eig.lambda) / eig.lambda,
      iterations: eig.iterations, convergence: eig.change,
    },
    limits: [...EXT_PRESSURE_FE_LIMITS],
  };
}

/**
 * The buckling pressure of the pipe: the one-lobe model solved for n lobes, starting at Donnell's n and stepping to
 * fewer or more lobes while the pressure falls, so the lowest is a true minimum over n (each solve also holds 2n,
 * 3n …). options: level, elasticModulus, poissonRatio, startLobes (instead of Donnell's n; for the checks),
 * onStep (called with each solve). Returns the lowest solve with
 * `tried`: [{ lobes, pressure }] for every n solved.
 */
export function findBucklingPressure(spec, options = {}) {
  const E = options.elasticModulus ?? EXT_PRESSURE_FE_E;
  const nu = options.poissonRatio ?? EXT_PRESSURE_FE_NU;
  const start = options.startLobes ?? donnellPressure({ Rm: spec.Rm, t: spec.t, L: spec.L, E, nu, endLoad: spec.endLoad }).n;
  const done = new Map();
  const at = (n) => {
    if (!done.has(n)) {
      const r = solveExtPressureFe(spec, { ...options, lobes: n });
      done.set(n, r);
      options.onStep?.(r);
    }
    return done.get(n);
  };
  let n = start;
  at(n);
  for (const step of [-1, 1]) {
    while (n + step >= 2 && at(n + step).pressure < at(n).pressure) n += step;
  }
  if (n > 2) at(n - 1);
  at(n + 1);
  const best = [...done.values()].reduce((a, b) => (b.pressure < a.pressure ? b : a));
  return { ...best, tried: [...done.entries()].sort((a, b) => a[0] - b[0]).map(([lobes, r]) => ({ lobes, pressure: r.pressure, modeLobes: r.lobes })) };
}
