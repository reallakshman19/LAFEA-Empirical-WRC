/**
 * Solid models for CalculiX: 20-node bricks (C3D20R), rigid faces moved by unit amounts, and the nodal stress.
 * Points are [x along the pipe, y across, z up]; mm, N, MPa. Used by tee.mjs and shoe.mjs.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { datTables, runDeck } from '../lib/ccx.mjs';

export const lerp = (a, b, t) => a + (b - a) * t;
/** k equal layers from radius a to b: k + 1 radii. */
export const layers = (a, b, k) => Array.from({ length: k + 1 }, (_, i) => lerp(a, b, i / k));

const CORNERS = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const BRICK = [...CORNERS, ...EDGES.map(([a, b]) => CORNERS[a].map((v, i) => (v + CORNERS[b][i]) / 2))];
/** The same brick turned inside out: used when a map's own directions are left-handed. */
const TURNED = [4, 5, 6, 7, 0, 1, 2, 3, 12, 13, 14, 15, 8, 9, 10, 11, 16, 17, 18, 19];
const GRID = 1e-4; const SAME = 2e-5; // mm: nodes closer than SAME are one node

export class Bricks {
  constructor() { this.nodes = []; this.elements = []; this.places = new Map(); }

  /** The node at a point, or 0. */
  find(q) {
    const key = q.map((v) => Math.round(v / GRID));
    for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) for (let c = -1; c <= 1; c += 1) {
      const id = this.places.get(`${key[0] + a},${key[1] + b},${key[2] + c}`);
      if (id && Math.hypot(...this.nodes[id - 1].map((v, i) => v - q[i])) < SAME) return id;
    }
    return 0;
  }

  node(q) {
    const known = this.find(q);
    if (known) return known;
    this.nodes.push(q);
    this.places.set(q.map((v) => Math.round(v / GRID)).join(','), this.nodes.length);
    return this.nodes.length;
  }

  /** One brick from a map of the unit cube, so its mid-side nodes lie on the true surface. */
  brick(map) {
    let q = BRICK.map((r) => map(...r));
    const [a, b, c] = [1, 3, 4].map((j) => q[j].map((v, k) => v - q[0][k]));
    const volume = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    if (volume < 0) q = TURNED.map((i) => q[i]);
    const ids = q.map((p) => this.node(p));
    if (new Set(ids).size !== 20) throw new Error('A brick has collapsed.');
    this.elements.push(ids);
  }

  where(test) { return this.nodes.flatMap((q, i) => (test(q) ? [i + 1] : [])); }
}

/** The movement of a rigid face: a shift and a turn about a point, as [node, dof, value]. */
const rigid = (mesh, { nodes, about }, shift, turn) => nodes.flatMap((id) => {
  const [x, y, z] = mesh.nodes[id - 1].map((v, k) => v - about[k]);
  return [[id, 1, shift[0] + turn[1] * z - turn[2] * y], [id, 2, shift[1] + turn[2] * x - turn[0] * z], [id, 3, shift[2] + turn[0] * y - turn[1] * x]];
});

function linear(matrix, right) {
  const n = right.length; const a = matrix.map((r, i) => [...r, right[i]]);
  for (let i = 0; i < n; i += 1) {
    let p = i;
    for (let k = i; k < n; k += 1) if (Math.abs(a[k][i]) > Math.abs(a[p][i])) p = k;
    [a[i], a[p]] = [a[p], a[i]];
    for (let k = 0; k < n; k += 1) if (k !== i) { const f = a[k][i] / a[i][i]; for (let j = i; j <= n; j += 1) a[k][j] -= f * a[i][j]; }
  }
  return a.map((r, i) => r[n] / r[i]);
}

/** Nodal stresses [xx, yy, zz, xy, yz, zx] of each step in a .frd file (fixed columns). */
export function nodalStress(file) {
  const steps = []; let now = null;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (line.startsWith(' -4')) { now = /STRESS/.test(line) ? new Map() : null; if (now) steps.push(now); }
    else if (line.startsWith(' -3')) now = null;
    else if (now && line.startsWith(' -1')) now.set(Number(line.slice(3, 13)), [0, 1, 2, 3, 4, 5].map((i) => Number(line.slice(13 + 12 * i, 25 + 12 * i))));
  }
  return steps;
}

/**
 * Solves a half (y >= 0) or a quarter (x >= 0 too) of a structure whose loads enter through rigid faces. Each allowed movement of each face (dofs 0 to 5:
 * three shifts, three turns) is one step; the wanted loads are then the sum of steps whose reactions give them.
 *   held     [[node, dof]] kept at 0;  faces [{ nodes, about }], the loaded one first, no net load on the others
 *   loads    { name: [dof, value] } on the whole structure;  parts: 2 for a half, 4 for a quarter
 * Returns { name: { movement: { dof: value }, stress(node) } }.
 */
export function solveRigidFaces(root, name, mesh, { E, nu, held, faces, dofs, loads, parts: share = 2, threads = 1 }) {
  const UNIT = 1e-3;
  const moved = new Set(faces.flatMap((f) => f.nodes));
  const fixed = [...new Set(held.filter(([id]) => !moved.has(id)).map(([id, dof]) => `${id}, ${dof}, ${dof}, `))];
  const steps = faces.flatMap((_, face) => dofs.map((dof) => faces.flatMap((f, i) => {
    const v = [0, 0, 0, 0, 0, 0]; if (i === face) v[dof] = UNIT;
    return rigid(mesh, f, v.slice(0, 3), v.slice(3));
  })));
  const value = (v) => (Math.abs(v) < 1e-15 ? '0.' : String(Number(v.toPrecision(9)))); // ccx reads 20 characters
  const deck = ['*NODE, NSET=NALL', ...mesh.nodes.map((q, i) => `${i + 1}, ${q.map((v) => (Math.abs(v) < 1e-10 ? 0 : Number(v.toPrecision(12)))).join(', ')}`),
    `*ELEMENT, TYPE=${mesh.type ?? 'C3D20R'}, ELSET=ALL`, ...mesh.elements.map((n, i) => (n.length > 15 ? `${i + 1}, ${n.slice(0, 15).join(', ')},\n${n.slice(15).join(', ')}` : `${i + 1}, ${n.join(', ')}`)),
    '*NSET, NSET=FACES', ...[...moved].map((n) => `${n},`), '*MATERIAL, NAME=STEEL', '*ELASTIC', `${E}, ${nu}`, '*SOLID SECTION, ELSET=ALL, MATERIAL=STEEL',
    '*BOUNDARY', ...fixed.map((l) => `${l}0.`),
    ...steps.flatMap((s) => ['*STEP', '*STATIC', '*BOUNDARY', ...s.map(([n, d, v]) => `${n}, ${d}, ${d}, ${value(v)}`), '*NODE PRINT, NSET=FACES', 'RF', '*EL FILE', 'S', '*END STEP']), ''].join('\n');
  const { dir, dat } = runDeck(root, name, deck, { threads });
  const reactions = datTables(dat).filter((t) => /^forces/i.test(t.title)).map((t) => new Map(t.rows.map(([n, ...f]) => [n, f])));
  if (reactions.length !== steps.length) throw new Error(`${name}: ${reactions.length} of ${steps.length} steps have reactions.`);
  // Net load on each face, all parts together: only the parts that the symmetry allows are kept.
  const net = (table) => faces.flatMap(({ nodes, about }) => {
    const t = [0, 0, 0, 0, 0, 0];
    for (const id of nodes) {
      const [a, b, c] = table.get(id); const [x, y, z] = mesh.nodes[id - 1].map((v, k) => v - about[k]);
      [a, b, c, y * c - z * b, z * a - x * c, x * b - y * a].forEach((v, i) => { t[i] += share * v; });
    }
    return dofs.map((dof) => t[dof]);
  });
  const columns = reactions.map(net); const n = columns.length;
  const stiffness = columns.map((_, i) => columns.map((c) => c[i]));
  // Reciprocity: a shift's reaction to a turn is the turn's reaction to the shift. A bad model or a misread table breaks it.
  for (let i = 0; i < n; i += 1) for (let j = 0; j < i; j += 1) {
    if (Math.abs(stiffness[i][j] - stiffness[j][i]) > 1e-5 * Math.sqrt(Math.abs(stiffness[i][i] * stiffness[j][j]))) throw new Error(`${name}: the reactions are not reciprocal.`);
  }
  const stresses = nodalStress(join(dir, 'model.frd'));
  return Object.fromEntries(Object.entries(loads).map(([load, [dof, size]]) => {
    const parts = linear(stiffness, columns.map((_, i) => (i === dofs.indexOf(dof) ? size : 0)));
    return [load, {
      movement: Object.fromEntries(dofs.map((d, i) => [d, parts[i] * UNIT])),
      stress: (id) => [0, 1, 2, 3, 4, 5].map((k) => parts.reduce((sum, p, s) => sum + p * stresses[s].get(id)[k], 0)),
    }];
  }));
}

/** Stress along the pipe (x), round it (h) or the shear between the two (s) at a point: an angle from the top, x and a radius. A node must be there. */
export function pipeStress(mesh, solved, { x, angle, radius, key }) {
  const id = mesh.find([x, radius * Math.sin(angle), radius * Math.cos(angle)]);
  if (!id) throw new Error('A read point has no node.');
  const s = solved.stress(id); const [c, d] = [Math.cos(angle), Math.sin(angle)];
  if (key === 's') return c * s[3] - d * s[5];
  return key === 'x' ? s[0] : c * c * s[1] + d * d * s[2] - 2 * c * d * s[4];
}

/** The IIW hot spot from its two read points. */
export const hotSpot = (near, far) => 1.67 * near - 0.67 * far;
