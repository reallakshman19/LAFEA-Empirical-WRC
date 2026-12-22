/**
 * Bare pipe on a bearing, the FE cross-check: the pipe as a thin shell (CST + DKT triangles, the LAFEA.4 shell core;
 * the shared solver is not changed), the bearing's load as a uniform radial pressure on its footprint (W round the
 * pipe by L along it), the pipe's ends held round by diaphragms. Beside the hand check, never changing it (decision 7).
 *
 * The model (x along the pipe, the pipe's axis the x axis; s = Rm·θ round it; z towards θ = 0):
 *  - a cylindrical shell of mean radius Rm = (OD − T)/2, T the corroded wall less mill tolerance, length Lp (by default
 *    the bearing's length plus 3 outside diameters each side);
 *  - a structured grid on the unrolled shell whose lines fall on every edge of a footprint and of the pad, graded fine
 *    at those edges, coarser away from them (gradedPoints, as the shoe model), split into triangles in a symmetric
 *    pattern; the pad (optional) one shell with the pipe, their thicknesses added, as the hand check takes it;
 *  - each end ring held round (no radial or round-the-pipe movement), free along the pipe and free to turn, one node
 *    held along the pipe: Bijlaard's simply supported cylinder, the basis of WRC 107, so the double series
 *    (barepipe-series.js) solves the same problem;
 *  - loads: a footprint's pressure as nodal forces (each grid cell's share split to its four corners, towards the
 *    pipe's axis), a point or line load as nodal forces;
 *  - read: the element stresses along and round the pipe at both surfaces, with the pipe's own beam bending between
 *    the diaphragms (statics, thin wall I = π·Rm³·T) taken away from the stress along the pipe, so what is left is the
 *    local stress the hand check estimates; the stress intensity (Tresca); the inward deflection under the load;
 *    the support reactions against the load, and strain energy against work.
 * Pure; no DOM. Units: mm, N, MPa.
 */
import { BASE_LIMITATIONS, CANONICAL_UNITS, DOFS, FORMULATION, MODEL_SCHEMA, RESULT_REQUEST, createCanonicalLocalShellModel } from '../../core/local-shell/index.js';
import { buildShellElementEvidence } from '../../core/local-shell/element.js';
import { recoverElement } from '../../core/local-shell/recovery.js';
import { expandOffset, reduceElement } from '../../core/local-shell/offset-coupling.js';
import { assembleSparseSymmetric } from '../../core/lafea-linear-solve/index.js';
import { qualificationProfile } from '../lafea/nozzle-shell.js';
import { factorNestedDissection } from '../shoe/shoe-fe-solve.js';
import { gradedPoints, splitQuad, tresca } from '../shoe/shoe-fe.js';
import { beamStress } from './barepipe-series.js';

export const BARE_PIPE_FE_E = 200000;
export const BARE_PIPE_FE_NU = 0.3;
/** Mesh levels: the finest element as a share of the smallest of the wall and the footprint's sizes, the growth away
 * from the edges, and the largest element round the pipe and along it as shares of √(Rm·T). The flat triangles need
 * the elements round the pipe narrow against √(Rm·T): with the shell core's rule before 2026-12-22, at 1.1·√(Rm·T) a load
 * all round the pipe read 11 % low, at 0.35·√(Rm·T) 2 to 3 % low (docs/BARE-PIPE.md). */
export const BARE_PIPE_FE_LEVELS = Object.freeze([
  Object.freeze({ fine: 0.5, growth: 1.3, hoop: 0.6, along: 1.2, around: 32 }),
  Object.freeze({ fine: 0.35, growth: 1.25, hoop: 0.4, along: 0.9, around: 48 }),
  Object.freeze({ fine: 0.25, growth: 1.2, hoop: 0.28, along: 0.6, around: 64 }),
]);
/** Pipe length each side of the bearing, in outside diameters, when none is given. */
export const BARE_PIPE_FE_SIDE_DIAMETERS = 3;
export const BARE_PIPE_FE_LIMITS = Object.freeze([
  'Linear elastic thin shells (CST + DKT triangles): no contact. The bearing\'s load is an even pressure on its footprint, W round the pipe by L along it; the real contact pressure is not even, and peaks at the footprint\'s ends.',
  'Thin-shell theory does not see through the wall: when the footprint is narrower than the wall (W below t), the stress right under it is a shell-theory value, not the true local contact stress.',
  'The pipe\'s ends are held round by diaphragms, free along the pipe and free to turn (Bijlaard\'s and WRC 107\'s cylinder), 3 outside diameters from the bearing by default. Real neighbouring supports, flanges or fittings would hold it differently.',
  'The pipe\'s own beam bending between the ends is worked out by statics and taken away from the stress along the pipe; its shear is left in (it is zero on the bearing\'s centre line).',
  'The pad (if any) is one shell with the pipe, their thicknesses added, as the hand check takes it: no gap and no pad weld of its own.',
  'No pressure, friction or axial load in the FE: the bearing load only.',
]);

const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/**
 * The model's description from the tab's inputs (mm, N): OD, T (the FE's wall: corroded, less mill tolerance),
 * length (L, along the pipe), width (W, round it), load (the bearing's load), pad { thickness, length, width } or null,
 * pipeLength (optional). The bearing sits at θ = 0, its centre half way along.
 */
export function barePipeFeSpec(input) {
  const OD = num(input.OD);
  const T = num(input.T);
  const L = num(input.length);
  const W = num(input.width) || 0;
  const F = Math.abs(num(input.load));
  const Rm = (OD - T) / 2;
  const padIn = input.pad && num(input.pad.thickness) > 0 ? input.pad : null;
  const pad = padIn ? { thickness: num(padIn.thickness), b: num(padIn.length) / 2, c1: num(padIn.width) / 2 } : null;
  const reach = Math.max(L / 2, pad ? pad.b : 0);
  const Lp = Number.isFinite(num(input.pipeLength)) && num(input.pipeLength) > 2 * reach ? num(input.pipeLength) : 2 * reach + 2 * BARE_PIPE_FE_SIDE_DIAMETERS * OD;
  return {
    OD, Rm, T, Lp,
    loads: [{ x0: Lp / 2, theta0: 0, c1: W / 2, c2: L / 2, F }],
    pad: pad ? { x0: Lp / 2, theta0: 0, c1: pad.c1, c2: pad.b, thickness: pad.thickness } : null,
  };
}

/** Problems that stop the model, as sentences. */
export function barePipeFeProblems(input) {
  const out = [];
  const OD = num(input.OD);
  const T = num(input.T);
  if (!(OD > 0) || !(T > 0) || !(T < OD / 2)) out.push('The pipe needs an outside diameter and a wall (less corrosion and mill tolerance) more than 0, the wall less than half the diameter.');
  if (!(num(input.length) > 0)) out.push('The bearing needs a length along the pipe more than 0.');
  if (!(num(input.width) >= 0)) out.push('The bearing width round the pipe must be 0 or more.');
  if (!(Math.abs(num(input.load)) > 0)) out.push('Enter a bearing load other than 0.');
  if (out.length) return out;
  const Rm = (OD - T) / 2;
  if (num(input.width) / 2 >= Math.PI * Rm * 0.9) out.push('The bearing reaches nearly round the pipe: make it narrower.');
  if (input.pad && num(input.pad.thickness) > 0) {
    if (!(num(input.pad.length) >= num(input.length)) || !(num(input.pad.width) >= num(input.width))) out.push('The pad must be at least as long and as wide as the bearing for the FE model.');
    else if (num(input.pad.width) / 2 >= Math.PI * Rm * 0.9) out.push('The pad reaches nearly round the pipe: make it narrower.');
  }
  return out;
}

/** Points strictly between a and b, sized `fine` next to a fine end, growing by `growth` up to `coarse`. */
function gradedBetween(a, b, fineA, fineB, fine, coarse, growth) {
  if (fineA && fineB) return gradedPoints(a, b, fine, coarse, growth);
  if (!fineA && !fineB) {
    const n = Math.max(1, Math.ceil((b - a) / coarse - 1e-9));
    return Array.from({ length: n - 1 }, (_, k) => a + ((k + 1) * (b - a)) / n);
  }
  // One fine end: grade from it, then even steps.
  const D = b - a;
  const pts = [];
  let pos = 0;
  let step = fine;
  while (D - pos > 1.5 * step) {
    pos += step;
    pts.push(pos);
    step = Math.min(step * growth, coarse);
  }
  const out = pts.map((d) => (fineA ? a + d : b - d));
  return fineA ? out : out.reverse();
}

/**
 * Sorted lines through the keys ([{ at, fine }]), graded between them: fine at a fine key, `coarse` far from any.
 * Periodic: lo..hi wraps (the first key repeats at its value + (hi − lo)).
 */
function gridLines(keys, lo, hi, fine, coarse, growth, periodic) {
  const tol = 1e-9 * (hi - lo);
  const sorted = [...keys].sort((p, q) => p.at - q.at).reduce((acc, k) => {
    const last = acc.at(-1);
    if (last && k.at - last.at <= tol) last.fine ||= k.fine; else acc.push({ ...k });
    return acc;
  }, []);
  const ends = periodic ? [...sorted, { at: sorted[0].at + (hi - lo), fine: sorted[0].fine }] : sorted;
  const out = [];
  for (let i = 0; i < ends.length - 1; i += 1) {
    out.push(ends[i].at, ...gradedBetween(ends[i].at, ends[i + 1].at, ends[i].fine, ends[i + 1].fine, fine, coarse, growth));
  }
  if (!periodic) out.push(ends.at(-1).at);
  return out;
}

/**
 * The mesh. spec: { Rm, T, Lp, loads: [{ x0, theta0, c1, c2, F }], pad: { x0, theta0, c1, c2, thickness } | null }
 * (c1 half the width round the pipe on the mid-surface, c2 half the length along it; 0 for a line or a point).
 * options: level (0 to 2); for studies only, levelOverride (fields of a level) and flipAll (every cell split the same
 * way, true or false, instead of alternating).
 */
export function buildBarePipeFe(spec, options = {}) {
  const level = options.level ?? 1;
  const lv = { ...BARE_PIPE_FE_LEVELS[level], ...(options.levelOverride ?? {}) };
  if (!BARE_PIPE_FE_LEVELS[level]) throw new Error(`Mesh level ${level} is not one of 0 to ${BARE_PIPE_FE_LEVELS.length - 1}.`);
  const { Rm, T, Lp, loads, pad } = spec;
  const C = Math.PI * Rm;
  const wrap = (s) => { let v = s; while (v < -C) v += 2 * C; while (v >= C - 1e-9 * C) v -= 2 * C; return v; };
  const sizes = [T];
  const sKeys = [{ at: -C, fine: false }];
  const xKeys = [{ at: 0, fine: false }, { at: Lp, fine: false }];
  const key = (at) => ({ at, fine: true });
  const footprints = [...loads, ...(pad ? [pad] : [])];
  for (const p of footprints) {
    const s0 = Rm * p.theta0;
    if (p.c1 > 0 && p.c1 < C * (1 - 1e-9)) { sKeys.push(key(wrap(s0 - p.c1)), key(wrap(s0 + p.c1))); sizes.push(2 * p.c1); }
    if (p.c2 > 0) { xKeys.push(key(p.x0 - p.c2), key(p.x0 + p.c2)); sizes.push(2 * p.c2); }
    // The centre lines too (the centre is read there; a point or line load needs them).
    if (!(p.c1 >= C * (1 - 1e-9))) sKeys.push(key(wrap(s0)));
    xKeys.push(key(p.x0));
  }
  const fine = lv.fine * Math.min(...sizes);
  const root = Math.sqrt(Rm * T);
  const coarseS = Math.min((2 * C) / lv.around, lv.hoop * root);
  const coarseX = Math.max(fine, lv.along * root);
  const sLines = gridLines(sKeys, -C, C, fine, coarseS, lv.growth, true);
  // An odd number of lines round the pipe, kept so that the meshes stay as benchmarked. It was needed with the shell core's
  // NODAL_FIT rule (the default before 2026-12-22): with an even number its triangles (whose nodal rotations are
  // taken in each node's own tangent plane) admit a mode of zero stiffness, every column of nodes turning about the
  // round-the-pipe axis opposite to its neighbours; an odd count cannot close it round the pipe. Split the widest gap.
  if (sLines.length % 2 === 0) {
    let k = 0;
    for (let i = 1; i < sLines.length; i += 1) if (sLines[i] - sLines[i - 1] > sLines[k + 1] - sLines[k]) k = i - 1;
    const lastGap = C - sLines.at(-1) + (sLines[0] + C);
    if (lastGap > sLines[k + 1] - sLines[k]) sLines.push((sLines.at(-1) + C + sLines[0] + C) / 2 - C);
    else sLines.splice(k + 1, 0, (sLines[k] + sLines[k + 1]) / 2);
  }
  const xLines = gridLines(xKeys.filter((k) => k.at >= 0 && k.at <= Lp), 0, Lp, fine, coarseX, lv.growth, false);
  const ns = sLines.length;
  const nx = xLines.length;
  const nodes = [];
  const id = (i, j) => `N:${(i + ns) % ns}:${j}`;
  for (let i = 0; i < ns; i += 1) {
    const th = sLines[i] / Rm;
    const director = [0, Math.sin(th), Math.cos(th)];
    for (let j = 0; j < nx; j += 1) {
      nodes.push({ nodeId: id(i, j), position: [xLines[j], Rm * Math.sin(th), Rm * Math.cos(th)], director, rotationBasis1: [1, 0, 0], rotationBasis2: cross(director, [1, 0, 0]), sourceReference: 'pipe', i, j });
    }
  }
  const index = new Map(nodes.map((n, k) => [n.nodeId, k]));
  const sNext = (i) => (i + 1 < ns ? sLines[i + 1] : C);
  const inRect = (p, s, x, tol = 1e-9 * Rm) => Math.abs(wrap(s - Rm * p.theta0)) < p.c1 + tol && Math.abs(x - p.x0) < p.c2 + tol;
  const elements = [];
  for (let i = 0; i < ns; i += 1) {
    for (let j = 0; j < nx - 1; j += 1) {
      const sc = (sLines[i] + sNext(i)) / 2;
      const xm = (xLines[j] + xLines[j + 1]) / 2;
      const onPad = pad && inRect(pad, sc, xm);
      const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
      const tris = splitQuad(q, options.flipAll ?? ((i + j) % 2 === 1));
      tris.forEach((ids, h) => {
        const [a, b, c] = ids.map((k) => nodes[index.get(k)]);
        const normal = cross(sub(b.position, a.position), sub(c.position, a.position));
        const order = dot(normal, a.director) > 0 ? ids : [ids[0], ids[2], ids[1]];
        elements.push({ elementId: `Q:${i}:${j}:${h}`, nodeIds: order, materialId: 'steel', thickness: onPad ? T + pad.thickness : T, sourceReference: onPad ? 'pad' : 'pipe', cell: [i, j] });
      });
    }
  }
  // Loads: nodal forces towards the axis.
  const nodal = new Map();
  const push = (nodeId, F) => {
    const n = nodes[index.get(nodeId)];
    const prev = nodal.get(nodeId) ?? [0, 0, 0];
    nodal.set(nodeId, prev.map((v, k) => v - F * n.director[k]));
  };
  const near = (lines, v) => lines.reduce((best, w, k) => (Math.abs(w - v) < Math.abs(lines[best] - v) ? k : best), 0);
  for (const ld of loads) {
    const s0 = wrap(Rm * ld.theta0);
    if (ld.c1 > 0 && ld.c2 > 0) {
      const cells = [];
      let area = 0;
      for (let i = 0; i < ns; i += 1) {
        const ds = sNext(i) - sLines[i];
        for (let j = 0; j < nx - 1; j += 1) {
          if (!inRect(ld, (sLines[i] + sNext(i)) / 2, (xLines[j] + xLines[j + 1]) / 2)) continue;
          const a = ds * (xLines[j + 1] - xLines[j]);
          cells.push([i, j, a]);
          area += a;
        }
      }
      if (!cells.length) throw new Error('The bearing footprint has no element under it.');
      for (const [i, j, a] of cells) for (const k of [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]) push(k, (ld.F * a) / area / 4);
    } else if (ld.c2 > 0) { // a line along the pipe at s0
      const i = near(sLines, s0);
      const js = xLines.map((x, j) => j).filter((j) => xLines[j] >= ld.x0 - ld.c2 - 1e-9 && xLines[j] <= ld.x0 + ld.c2 + 1e-9);
      for (let k = 0; k < js.length - 1; k += 1) { const share = (ld.F * (xLines[js[k + 1]] - xLines[js[k]])) / (2 * ld.c2) / 2; push(id(i, js[k]), share); push(id(i, js[k + 1]), share); }
    } else if (ld.c1 > 0) { // a line round the pipe at x0
      const j = near(xLines, ld.x0);
      for (let i = 0; i < ns; i += 1) {
        const s1 = sLines[i]; const s2 = sNext(i);
        if (!inRect({ ...ld, c2: 1 }, (s1 + s2) / 2, ld.x0)) continue;
        const share = (ld.F * (s2 - s1)) / Math.min(2 * ld.c1, 2 * C) / 2;
        push(id(i, j), share); push(id(i + 1, j), share);
      }
    } else push(id(near(sLines, s0), near(xLines, ld.x0)), ld.F);
  }
  return { spec, level, nodes, elements, index, nodal, sLines, xLines, ns, nx, fine };
}

/** Solves one load case and reads the stresses. */
export function solveBarePipeFe(spec, options = {}) {
  const E = options.elasticModulus ?? BARE_PIPE_FE_E;
  const nu = options.poissonRatio ?? BARE_PIPE_FE_NU;
  const fe = buildBarePipeFe(spec, options);
  const { nodes, elements, nodal, sLines, xLines, nx } = fe;
  const { Rm, T, Lp, loads } = spec;
  const C = Math.PI * Rm;
  const source = {
    schema: MODEL_SCHEMA, modelIdentity: 'BARE_PIPE_BEARING_SHELL', modelVersion: '1', sourceAncestry: ['bare-pipe/1'], units: { ...CANONICAL_UNITS }, formulation: FORMULATION,
    nodes: nodes.map(({ i, j, ...n }) => n), elements: elements.map(({ cell, ...e }) => e),
    materials: [{ materialId: 'steel', elasticModulus: E, poissonRatio: nu, sourceReference: 'steel' }],
    constraints: [], loadCases: [{ loadCaseId: 'bearing', sourceReference: 'bearing', pressureLoads: [], nodalLoads: [] }],
    resultRequests: { ...RESULT_REQUEST, stressSurfaces: [...RESULT_REQUEST.stressSurfaces] }, qualificationProfile: qualificationProfile(), limitations: [...BASE_LIMITATIONS],
  };
  const model = createCanonicalLocalShellModel(source);
  const evidence = buildShellElementEvidence(model, options.normalRotation ? { normalRotation: options.normalRotation } : {});
  const mNodes = model.nodes;
  const meta = new Map(nodes.map((n) => [n.nodeId, n]));
  // The reduced unknowns: every DOF but the diaphragms' UY, UZ at both ends and UX at one end node.
  const held = (n, k) => (n.j === 0 || n.j === nx - 1 ? k === 1 || k === 2 || (k === 0 && n.j === 0 && n.i === 0) : false);
  const rows = Array.from({ length: 5 * mNodes.length }, () => []);
  const blocks = [];
  let size = 0;
  const heldDofs = [];
  mNodes.forEach((node, k) => {
    const n = meta.get(node.nodeId);
    const dofs = [];
    for (let d = 0; d < 5; d += 1) {
      if (held(n, d)) { heldDofs.push(5 * k + d); continue; }
      rows[5 * k + d] = [[size, 1]];
      dofs.push(size);
      size += 1;
    }
    blocks.push({ dofs, at: [node.position[0], sLines[n.i]], last: n.i === 0 });
  });
  const transform = { size, rows };
  const dofIndex = new Map(mNodes.flatMap((node, i) => DOFS.map((dof, j) => [`${node.nodeId}:${dof}`, 5 * i + j])));
  const contributions = evidence.map((e) => reduceElement(transform, e.globalDofOrdering.map((d) => dofIndex.get(d)), e.globalStiffness)).filter((c) => c.indices.length);
  const K = assembleSparseSymmetric(size, contributions);
  const diagonal = K.rows.map((row, i) => row.get(i) ?? 0);
  if (diagonal.some((v) => !(v > 0))) throw new Error('The bare pipe model has a part that nothing holds (a zero stiffness).');
  const sc = diagonal.map((v) => 1 / Math.sqrt(v));
  const scaled = K.rows.map((row, i) => new Map([...row].map(([j, v]) => [j, v * sc[i] * sc[j]])));
  const solve = factorNestedDissection(size, scaled, blocks);
  const f = Array(size).fill(0);
  const fullLoad = Array(5 * mNodes.length).fill(0);
  const nodeAt = new Map(mNodes.map((n, i) => [n.nodeId, i]));
  const applied = [0, 0, 0];
  for (const [nodeId, F] of nodal) {
    const k = nodeAt.get(nodeId);
    for (let d = 0; d < 3; d += 1) {
      fullLoad[5 * k + d] += F[d];
      applied[d] += F[d];
      const r = rows[5 * k + d];
      if (r.length) f[r[0][0]] += F[d];
    }
  }
  const q = solve(f.map((v, i) => v * sc[i])).map((v, i) => v * sc[i]);
  const u = expandOffset(transform, q);
  const internal = Array(u.length).fill(0);
  let energy = 0;
  for (const e of evidence) {
    const ids = e.globalDofOrdering.map((d) => dofIndex.get(d));
    for (let i = 0; i < ids.length; i += 1) {
      let s = 0;
      for (let k = 0; k < ids.length; k += 1) s += e.globalStiffness[i][k] * u[ids[k]];
      internal[ids[i]] += s;
      energy += 0.5 * u[ids[i]] * s;
    }
  }
  const work = 0.5 * fullLoad.reduce((s, v, i) => s + v * u[i], 0);
  const support = [0, 0, 0];
  for (const g of heldDofs) support[g % 5] += internal[g] - fullLoad[g];
  const heldSet = new Set(heldDofs);
  let residual = 0;
  for (let g = 0; g < internal.length; g += 1) if (!heldSet.has(g)) residual = Math.max(residual, Math.abs(internal[g] - fullLoad[g]));
  const Fmag = loads.reduce((sum, ld) => sum + Math.abs(ld.F), 0) || 1;

  // Stresses at every element's centroid, outside (TOP) and inside (BOTTOM), along (x) and round (h) the pipe.
  const positions = new Map(mNodes.map((n) => [n.nodeId, n.position]));
  const elementNodes = new Map(model.elements.map((e) => [e.elementId, e.nodeIds]));
  const cellOf = new Map(elements.map((e) => [e.elementId, e]));
  const beamSpec = { R: Rm, t: T, Lp, loads };
  const ref = loads[0];
  const s0 = Rm * ref.theta0;
  const rel = (s) => { let v = s - s0; while (v < -C) v += 2 * C; while (v >= C) v -= 2 * C; return v; };
  const stress = evidence.map((e) => {
    const r = recoverElement(e, { dofIndex }, u, { loadCaseId: 'bearing' });
    const ids = elementNodes.get(e.elementId);
    const c = [0, 1, 2].map((k) => ids.reduce((sum, nid) => sum + positions.get(nid)[k], 0) / ids.length);
    const th = Math.atan2(c[1], c[2]);
    const hoop = [0, Math.cos(th), -Math.sin(th)];
    const beam = beamStress(beamSpec, c[0], th);
    const value = { id: e.elementId, x: c[0], s: Rm * th, dx: c[0] - ref.x0, ds: rel(Rm * th), beam, onPad: cellOf.get(e.elementId).sourceReference === 'pad' };
    for (const [key, surface] of [['out', 'TOP'], ['in', 'BOTTOM']]) {
      const sv = averageSurface(r, surface);
      const [la, lb] = inPlane([1, 0, 0], e.localFrame);
      const [ca, cb] = inPlane(hoop, e.localFrame);
      const x = la * la * sv.sigmaX + lb * lb * sv.sigmaY + 2 * la * lb * sv.tauXY;
      const h = ca * ca * sv.sigmaX + cb * cb * sv.sigmaY + 2 * ca * cb * sv.tauXY;
      const xh = la * ca * sv.sigmaX + lb * cb * sv.sigmaY + (la * cb + lb * ca) * sv.tauXY;
      value[key] = { x: x - beam, h, xh, totalX: x, intensity: tresca(x - beam, h, xh) };
    }
    return value;
  });
  const peak = (list) => {
    let best = null;
    for (const v of list) for (const sf of ['out', 'in']) if (!best || v[sf].intensity > best.intensity) best = { intensity: v[sf].intensity, surface: sf, value: v };
    if (!best) return null;
    const v = best.value;
    return {
      intensity: best.intensity, surface: best.surface === 'out' ? 'outside' : 'inside', along: v.dx, around: v.ds, onPad: v.onPad,
      longitudinal: v[best.surface].x, circumferential: v[best.surface].h, shear: v[best.surface].xh,
      membrane: { x: (v.out.x + v.in.x) / 2, h: (v.out.h + v.in.h) / 2 }, bending: { x: Math.abs(v.out.x - v.in.x) / 2, h: Math.abs(v.out.h - v.in.h) / 2 },
    };
  };
  const maxAbs = (key) => {
    let best = null;
    for (const v of stress) for (const sf of ['out', 'in']) if (!best || Math.abs(v[sf][key]) > Math.abs(best.v)) best = { v: v[sf][key], surface: sf === 'out' ? 'outside' : 'inside', along: v.dx, around: v.ds };
    return best;
  };
  // The centre of the first load: the elements touching its centre (the mean of their values).
  const touching = stress.filter((v) => Math.abs(v.dx) <= 2 * fe.fine && Math.abs(v.ds) <= 2 * fe.fine);
  const nearest = touching.length ? touching : [stress.reduce((b, v) => (Math.hypot(v.dx, v.ds) < Math.hypot(b.dx, b.ds) ? v : b))];
  const minD = Math.min(...nearest.map((v) => Math.hypot(v.dx, v.ds)));
  const core = nearest.filter((v) => Math.hypot(v.dx, v.ds) <= minD * 1.0001 + 1e-12);
  const mean = (sf, key) => core.reduce((s, v) => s + v[sf][key], 0) / core.length;
  const centreNode = mNodes.reduce((b, n, k) => {
    const d = Math.hypot(n.position[0] - ref.x0, rel(Rm * Math.atan2(n.position[1], n.position[2])));
    return d < b.d ? { k, d } : b;
  }, { k: 0, d: Infinity });
  const cn = mNodes[centreNode.k];
  const inward = -dot([u[5 * centreNode.k], u[5 * centreNode.k + 1], u[5 * centreNode.k + 2]], cn.director);
  const beyondPad = spec.pad ? stress.filter((v) => !v.onPad) : null;
  return {
    level: fe.level, solver: solve.evidence,
    mesh: { nodes: nodes.length, elements: elements.length, unknowns: size, around: sLines.length, along: xLines.length, finest: fe.fine },
    geometry: { Rm, T, Lp, OD: spec.OD ?? 2 * Rm + T },
    checks: { residual, appliedForce: applied, supportForce: support, reactionError: Math.hypot(...support.map((v, k) => v + applied[k])) / Fmag, energy, work, energyError: Math.abs(energy - work) / Math.max(Math.abs(work), 1e-300) },
    centre: { inwardDeflection: inward, out: { x: mean('out', 'x'), h: mean('out', 'h') }, in: { x: mean('in', 'x'), h: mean('in', 'h') }, beam: core[0].beam, elements: core.length },
    peak: peak(stress),
    peakBeyondPad: beyondPad ? peak(beyondPad) : null,
    maxLongitudinal: maxAbs('x'), maxCircumferential: maxAbs('h'),
    limits: [...BARE_PIPE_FE_LIMITS],
    ...(options.keepField ? { field: stress } : {}),
  };
}

function averageSurface(r, surface) {
  const sum = { sigmaX: 0, sigmaY: 0, tauXY: 0 };
  for (const p of r.integrationPoints) {
    const s = p.surfaces.find((row) => row.surface === surface).combinedStress;
    sum.sigmaX += s.sigmaX; sum.sigmaY += s.sigmaY; sum.tauXY += s.tauXY;
  }
  const k = r.integrationPoints.length;
  return { sigmaX: sum.sigmaX / k, sigmaY: sum.sigmaY / k, tauXY: sum.tauXY / k };
}
function inPlane(v, frame) {
  const a = dot(v, frame.ex);
  const b = dot(v, frame.ey);
  const l = Math.hypot(a, b);
  return [a / l, b / l];
}
