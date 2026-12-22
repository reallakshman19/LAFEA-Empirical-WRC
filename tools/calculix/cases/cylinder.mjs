/**
 * Core check: a cylinder held round at its ends, under a pressure that varies as cos(nθ)·sin(πx/L). Thin-shell theory
 * has an exact answer (Sanders–Koiter equations, solved here in closed form), so this shows which code is right before
 * the real cases are compared. The app side is its shared shell core (src/core/local-shell), the one under the nozzle,
 * shoe, trunnion, branch and external-pressure models.
 */
import * as shell from '../../../src/core/local-shell/index.js';
import { qualificationProfile } from '../../../src/app/lafea/nozzle-shell.js';
import { runDeck, tablesOf } from '../lib/ccx.mjs';
import { ShellMesh } from '../lib/shell-mesh.mjs';

const E = 200000; const nu = 0.3;
const CYLINDERS = [{ n: 2, R: 500, t: 10, L: 1000 }, { n: 4, R: 1000, t: 10, L: 1000 }, { n: 8, R: 1000, t: 10, L: 1000 }];
const load = ({ n, L }) => ([x, y, z]) => Math.cos(n * Math.atan2(y, z)) * Math.sin((Math.PI * x) / L); // MPa, outward

export const title = 'Core check: cylinder under a cosine load (exact answer known)';
export const quantities = CYLINDERS.map((c) => ({ id: `n${c.n}`, quantity: `Largest radial movement, ${c.n} waves round, R ${c.R}, t ${c.t}, L ${c.L}`, unit: 'mm', known: exact(c), knownSource: 'Sanders–Koiter thin-shell equations, closed form' }));

/** Amplitude of the radial movement: the 3 × 3 system for u, v, w amplitudes, from strains and curvatures. */
export function exact({ n, R, t, L }) {
  const a = Math.PI / L;
  const C = (E * t) / (1 - nu * nu); const D = (E * t ** 3) / (12 * (1 - nu * nu));
  const ex = [-a, 0, 0]; const eh = [0, n / R, 1 / R]; const g = [-n / R, a, 0];
  const kx = [0, 0, a * a]; const kh = [0, n / R ** 2, (n * n) / R ** 2]; const kxh = [-n / (4 * R * R), (0.75 * a) / R, (a * n) / R];
  const pair = (p, q, i, j) => p[i] * q[j];
  const K = [0, 1, 2].map((i) => [0, 1, 2].map((j) => C * (pair(ex, ex, i, j) + pair(eh, eh, i, j) + nu * (pair(ex, eh, i, j) + pair(eh, ex, i, j)) + ((1 - nu) / 2) * pair(g, g, i, j))
    + D * (pair(kx, kx, i, j) + pair(kh, kh, i, j) + nu * (pair(kx, kh, i, j) + pair(kh, kx, i, j)) + 2 * (1 - nu) * pair(kxh, kxh, i, j))));
  const minor = (r, c) => { const [p, q] = [0, 1, 2].filter((k) => k !== r); const [u, v] = [0, 1, 2].filter((k) => k !== c); return K[p][u] * K[q][v] - K[p][v] * K[q][u]; };
  return minor(2, 2) / (K[0][0] * minor(0, 0) - K[0][1] * minor(0, 1) + K[0][2] * minor(0, 2));
}

/** The movement's share in the load's own shape (least squares over the nodes). */
function amplitude(cylinder, rows) {
  const shape = load(cylinder);
  let top = 0; let bottom = 0;
  for (const { p, uy, uz } of rows) { const s = shape(p); top += (s * (uy * p[1] + uz * p[2])) / cylinder.R; bottom += s * s; }
  return top / bottom;
}

/** The app's core on a regular mesh of its flat triangles (an odd number round, as its own models use). */
export function appCylinder(cylinder, { around = 129, along = 32 } = {}) {
  const { R, t, L } = cylinder;
  const nodes = []; const name = (i, j) => `N:${i % around}:${j}`;
  for (let i = 0; i < around; i += 1) for (let j = 0; j <= along; j += 1) {
    const a = (2 * Math.PI * i) / around; const [s, c] = [Math.sin(a), Math.cos(a)];
    nodes.push({ nodeId: name(i, j), position: [(L * j) / along, R * s, R * c], director: [0, s, c], rotationBasis1: [1, 0, 0], rotationBasis2: [0, c, -s], sourceReference: 'cylinder' });
  }
  const position = new Map(nodes.map((q) => [q.nodeId, q.position]));
  const elements = [];
  for (let i = 0; i < around; i += 1) for (let j = 0; j < along; j += 1) {
    const q = [name(i, j), name(i + 1, j), name(i + 1, j + 1), name(i, j + 1)];
    const halves = (i + j) % 2 ? [[q[0], q[3], q[1]], [q[1], q[3], q[2]]] : [[q[0], q[2], q[1]], [q[0], q[3], q[2]]];
    halves.forEach((ids, k) => elements.push({ elementId: `E:${i}:${j}:${k}`, nodeIds: ids, materialId: 'steel', thickness: t, sourceReference: 'cylinder' }));
  }
  const force = new Map(nodes.map((q) => [q.nodeId, [0, 0]]));
  const cell = (2 * R * Math.sin(Math.PI / around) * L) / along;
  const shape = load(cylinder);
  for (const e of elements) for (const id of e.nodeIds) { const p = position.get(id); const f = (shape(p) * cell) / 6; force.get(id)[0] += (f * p[1]) / R; force.get(id)[1] += (f * p[2]) / R; }
  const held = nodes.flatMap((q) => [...(q.position[0] === 0 || q.position[0] === L ? ['UY', 'UZ'] : []), ...(q.nodeId === 'N:0:0' ? ['UX'] : [])].map((dof) => ({ constraintId: `${q.nodeId}-${dof}`, nodeId: q.nodeId, dof, value: 0, sourceReference: 'end' })));
  const result = shell.calculateLocalShell(shell.createCanonicalLocalShellModel({
    schema: shell.MODEL_SCHEMA, modelIdentity: 'CALCULIX_CORE_CHECK', modelVersion: '1', sourceAncestry: ['calculix/core-check'], units: { ...shell.CANONICAL_UNITS }, formulation: shell.FORMULATION,
    nodes, elements, materials: [{ materialId: 'steel', elasticModulus: E, poissonRatio: nu, sourceReference: 'steel' }], constraints: held,
    loadCases: [{ loadCaseId: 'cosine', sourceReference: 'cosine', pressureLoads: [], nodalLoads: [...force].filter(([, f]) => Math.hypot(...f) > 1e-9).map(([nodeId, [fy, fz]]) => ({ loadId: nodeId, nodeId, fx: 0, fy, fz, m1: 0, m2: 0, sourceReference: 'cosine' })) }],
    resultRequests: { ...shell.RESULT_REQUEST, stressSurfaces: [...shell.RESULT_REQUEST.stressSurfaces] }, qualificationProfile: qualificationProfile(), limitations: [...shell.BASE_LIMITATIONS],
  }), { preconditioner: 'IC0' });
  if (!result.loadCaseResults) throw new Error(result.qualification.summary);
  return amplitude(cylinder, result.loadCaseResults[0].nodalDisplacements.map((u) => ({ p: position.get(u.nodeId), uy: u.uy, uz: u.uz })));
}

/** For the results page: the model's sizes with their sources, and its sketch. */
export const about = {
  compares: 'The radial movement of a cylinder held round at both ends, under a pressure that varies as cos(nθ)·sin(πx/L). Thin-shell theory has an exact answer, so this shows which code to believe.',
  inputs: [
    ...CYLINDERS.map((c) => ({ label: `Cylinder with ${c.n} waves round: R, t, L`, value: `${c.R}, ${c.t}, ${c.L}`, unit: 'mm', source: 'chosen for this check' })),
    { label: 'E, ν', value: `${E}, ${nu}`, unit: 'MPa, –', source: 'chosen for this check' }],
  sketch: { kind: 'pipe', D: 2000, L: 1000, t: 10 },
};

export const app = (mesh = {}) => ({ elements: 2 * (mesh.around ?? 129) * (mesh.along ?? 32), ...Object.fromEntries(CYLINDERS.filter((c) => !mesh.only || c.n === mesh.only).map((c) => [`n${c.n}`, appCylinder(c, mesh)])) });

export function calculixCylinder(root, cylinder, { around = Math.max(32, 8 * cylinder.n), along = 16 } = {}) {
  const { R, t, L } = cylinder;
  const mesh = new ShellMesh();
  const shape = load(cylinder);
  const force = new Map();
  // Consistent nodal forces of the varying pressure, by 3 × 3 Gauss points on each element.
  const gauss = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]];
  for (let i = 0; i < around; i += 1) for (let j = 0; j < along; j += 1) {
    const at = (u, v) => { const a = (2 * Math.PI * (i + u)) / around; return [(L * (j + v)) / along, R * Math.sin(a), R * Math.cos(a)]; };
    const e = mesh.quad(at, 'PIPE');
    for (const [r, wr] of gauss) for (const [s, ws] of gauss) {
      const p = at((1 + r) / 2, (1 + s) / 2);
      const f = shape(p) * ((2 * Math.PI * R) / around / 2) * (L / along / 2) * wr * ws;
      const N = [((1 - r) * (1 - s) * (-r - s - 1)) / 4, ((1 + r) * (1 - s) * (r - s - 1)) / 4, ((1 + r) * (1 + s) * (r + s - 1)) / 4, ((1 - r) * (1 + s) * (s - r - 1)) / 4,
        ((1 - r * r) * (1 - s)) / 2, ((1 + r) * (1 - s * s)) / 2, ((1 - r * r) * (1 + s)) / 2, ((1 - r) * (1 - s * s)) / 2];
      e.nodes.forEach((id, k) => { const v = force.get(id) ?? [0, 0]; v[0] += (N[k] * f * p[1]) / R; v[1] += (N[k] * f * p[2]) / R; force.set(id, v); });
    }
  }
  mesh.nodeSet('RINGS', (p) => Math.abs(p[0]) < 1e-6 || Math.abs(p[0] - L) < 1e-6);
  mesh.nodeSet('ONE', (p) => Math.abs(p[0]) < 1e-6 && Math.abs(p[1]) < 1e-6 && p[2] > 0);
  const deck = [...mesh.header('Cylinder under a cosine load', { E, nu, thickness: { PIPE: t } }), '*BOUNDARY', 'RINGS, 2, 3, 0.', 'ONE, 1, 1, 0.', '*STEP', '*STATIC', '*CLOAD',
    ...[...force].flatMap(([id, [y, z]]) => [`${id}, 2, ${y.toExponential(9)}`, `${id}, 3, ${z.toExponential(9)}`]), '*NODE PRINT, NSET=NALL', 'U', '*END STEP', ''].join('\n');
  const rows = tablesOf(runDeck(root, `cylinder-${cylinder.n}`, deck).dat, /^displacements/i).at(-1).rows;
  return amplitude(cylinder, rows.map(([id, , uy, uz]) => ({ p: mesh.nodes[id - 1], uy, uz })));
}

export const calculix = (root, mesh = {}) => ({ ...(mesh.around ? { elements: mesh.around * (mesh.along ?? 16) } : {}), ...Object.fromEntries(CYLINDERS.filter((c) => !mesh.only || c.n === mesh.only).map((c) => [`n${c.n}`, calculixCylinder(root, c, mesh)])) });
