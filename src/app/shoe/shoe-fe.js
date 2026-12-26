/**
 * Decision 25, batch 5c1: a shell FE model of a pipe shoe, to set beside Kellogg (the owner's picks, 2026-12-18).
 * Solved with the LAFEA.4 shell core (CST + DKT triangles, 5 DOF per node); the shared solver is not changed.
 *
 * The model (x along the pipe, y across it, z up; the shoe on top, which for a linear model is the same as underneath):
 *  - the pipe: a cylindrical shell of mean radius Rm = (OD − t)/2, clamped at both ends, the shoe (or pad, if longer)
 *    length plus 2 × OD long, the shoe's footprint centred along it; a graded structured grid over the full
 *    circumference, fine at every plate foot, plate end, weld toe and pad edge;
 *  - each plate a flat shell standing from the pipe's mid-surface to the shoe's base (OD/2 + height above the axis):
 *    a web in the plane y = its y, a gusset in the plane x = its x, as in the 3D recipe (parallel plates, y flat);
 *  - the pad: the pipe shell under the pad made one shell of the pipe's and the pad's thickness, as Kellogg takes it;
 *  - joints: nodes of different shells at the same point (a plate's foot on the pipe, two plates crossing, all three)
 *    share three translations and three rotations through exact rigid links (no springs, no drilling stiffness);
 *  - the base: every plate's top edge tied to one rigid body, the shoe's base plate. The loads go in on it, at the
 *    centroid of the plates' centre lines (the weld group's centroid) at base height: W (towards the pipe), WL (along
 *    it), WC (across it), each a unit case of 1 kN, solved with one factorisation.
 *
 * What it gives: the IIW structural hot-spot stress at each weld toe (linear extrapolation to the toe from 0.4·T and
 * 1.0·T away from it, T the shell's thickness there), on the pipe's outside and inside, along and around the pipe:
 *  - at the shoe: beside each plate's sides and beyond its ends (the toe is the plate face plus the weld leg);
 *  - at the pad's edge (with a pad): beyond each pad edge plus the weld leg, T the pipe wall.
 * Each also with the pipe's own beam-bending stress taken away: the pipe as a clamped–clamped beam carrying the same
 * loads at the same point (exact for that beam), so what is left is the local stress Kellogg calculates. The beam
 * stress itself is given too. The highest element stress next to a plate corner is given as `cornerPeak`; it grows as
 * the mesh is refined (a sharp corner), so it is not used.
 *
 * Limits, stated with every result: linear elastic thin shells; no weld bead (the toe is placed, not modelled); the
 * pad as one shell with the pipe (no gap, no separate pad edge weld); the base rigid; no pressure.
 * Pure; no DOM. Units: mm, N, MPa.
 */
import { BASE_LIMITATIONS, CANONICAL_UNITS, DOFS, FORMULATION, MODEL_SCHEMA, RESULT_REQUEST, createCanonicalLocalShellModel } from '../../core/local-shell/index.js';
import { buildShellElementEvidence } from '../../core/local-shell/element.js';
import { recoverElement } from '../../core/local-shell/recovery.js';
import { generalizedTotals } from '../../core/local-shell/loads.js';
import { expandOffset, reduceElement } from '../../core/local-shell/offset-coupling.js';
import { assembleSparseSymmetric, factorEnvelopeCholesky, solveEnvelopeCholesky } from '../../core/lafea-linear-solve/index.js';
import { qualificationProfile } from '../lafea/nozzle-shell.js';
import { factorNestedDissection } from './shoe-fe-solve.js';
import { pipeToes, plateWeldToes, readPipeToe } from './shoe-weld-toes.js';

export const SHOE_FE_E = 200000;
export const SHOE_FE_NU = 0.3;
/** `weldLink`: the fillet weld as a piece of its own, rigid across each plate at every column, as the trunnion's, branch's and lug's are. */
export const SHOE_WELD_RIGID = 'RIGID';
/** Mesh levels for the mesh study: the element size at a toe, as a share of the thinnest shell, and the largest. */
export const SHOE_FE_LEVELS = Object.freeze([
  Object.freeze({ fine: 0.5, coarse: 1 / 5, growth: 1.3 }),
  Object.freeze({ fine: 0.25, coarse: 1 / 6, growth: 1.3 }),
  Object.freeze({ fine: 0.125, coarse: 1 / 7, growth: 1.3 }),
]);
/** The same with the weld on the mesh: there the first of the three above is too coarse for the plate's own bending to be told from the mesh. */
export const SHOE_WELD_LEVELS = Object.freeze([
  Object.freeze({ fine: 0.35, coarse: 1 / 5, growth: 1.3 }),
  Object.freeze({ fine: 0.25, coarse: 1 / 6, growth: 1.3 }),
  Object.freeze({ fine: 0.17, coarse: 1 / 7, growth: 1.3 }),
]);
/**
 * Where a web stands off the pipe's middle and a gusset crosses it, this model without the weld joins the two at the pipe and at the base only: their rows of
 * nodes stand at different heights in between. The arrangements it holds for, and what it does (docs/FATIGUE.md section 14; scripts/shoe-fe-check.mjs 1b).
 */
export const SHOE_FE_FOOT_ONLY = Object.freeze({
  types: Object.freeze(['B', 'D', 'F', 'G', 'H', 'J']),
  limits: Object.freeze([
    'Arrangements B, D, F, G, H and J: a web that stands off the pipe\'s middle is joined to a gusset that crosses it at the pipe and at the base only, not over the height between them. Against the same model joined all the way up, a 10" shoe\'s stresses under one load at a time read up to 30 % low because of it, and on a pad up to 58 % high. "Solve with the weld", below, joins them all the way up.',
  ]),
});
export const SHOE_FE_LIMITS = Object.freeze([
  'Linear elastic thin shells (CST + DKT triangles); no weld bead: the toe is placed at the plate face plus the weld leg.',
  'The pad is one shell with the pipe (their thicknesses added), as Kellogg takes it: no gap and no pad-edge weld of its own.',
  'A toe is read only when both read points lie on its own wall: a plate toe too near the pad\'s edge (closer than 1.0·T) is not read.',
  'The shoe base is rigid; the loads go in at the weld group\'s centroid at base height.',
  'The pipe is clamped at both ends; its beam bending there is taken away by beam theory (and shown).',
  'No pressure: compare with Kellogg\'s stresses without their pressure term.',
  ...SHOE_FE_FOOT_ONLY.limits,
]);

const UNIT = 1000; // 1 kN, in N
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** Points strictly inside (a, b): sizes from `fine` at both ends growing by `growth` to `coarse`. */
export function gradedPoints(a, b, fine, coarse, growth) {
  const D = b - a;
  if (!(D > fine * 1e-6)) return [];
  const size = (s) => Math.min(coarse, fine + (growth - 1) * Math.min(s, D - s));
  const N = 400;
  const cum = [0];
  for (let i = 0; i < N; i += 1) cum.push(cum[i] + (D / N) / size((i + 0.5) * D / N));
  const n = Math.max(1, Math.round(cum[N]));
  const out = [];
  for (let k = 1; k < n; k += 1) {
    const target = (k * cum[N]) / n;
    let i = 1;
    while (cum[i] < target) i += 1;
    out.push(a + ((i - 1 + (target - cum[i - 1]) / (cum[i] - cum[i - 1])) * D) / N);
  }
  return out;
}

/** A quad [q0, q1, q2, q3] (q0→q1 along the first grid direction) as two triangles: across q0–q2, or (flip) q1–q3. */
export const splitQuad = (q, flip) => (flip ? [[q[0], q[1], q[3]], [q[1], q[2], q[3]]] : [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]);

/** A sorted grid through every key (essential keys kept; a soft key closer than `merge` to another dropped). */
function grid(keys, fine, coarse, growth, merge) {
  const essential = [...new Set(keys.filter((k) => k.essential).map((k) => k.at))].sort((a, b) => a - b);
  // Soft keys near an essential one are dropped; soft keys near each other become their mean (so a symmetric set
  // of keys gives a symmetric grid).
  const soft = keys.filter((q) => !q.essential).map((q) => q.at).filter((v) => essential.every((e) => Math.abs(e - v) > merge)).sort((a, b) => a - b);
  const all = [...essential];
  for (let i = 0; i < soft.length;) {
    let j = i;
    while (j + 1 < soft.length && soft[j + 1] - soft[j] <= merge) j += 1;
    const cluster = soft.slice(i, j + 1);
    all.push(cluster.reduce((a, b) => a + b, 0) / cluster.length);
    i = j + 1;
  }
  all.sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < all.length - 1; i += 1) out.push(all[i], ...gradedPoints(all[i], all[i + 1], fine, coarse, growth));
  out.push(all[all.length - 1]);
  return out;
}

/** Problems that stop the model, as plain sentences. shoe: { outsideDiameter, wall, plates, height, pad, weldLeg }. */
export function shoeFeProblems(shoe) {
  const out = [];
  const od = num(shoe?.outsideDiameter);
  const t = num(shoe?.wall);
  if (!(od > 0) || !(t > 0) || t >= od / 2) out.push('The pipe needs an outside diameter and a wall more than 0, the wall less than half the diameter.');
  if (!(num(shoe?.height) > 0)) out.push('The shoe height must be more than 0.');
  if (!(num(shoe?.weldLeg) > 0)) out.push('The weld leg must be more than 0.');
  const plates = Array.isArray(shoe?.plates) ? shoe.plates : [];
  if (!plates.length) out.push('The shoe has no plates.');
  for (const [i, p] of plates.entries()) {
    if (!['web', 'gusset'].includes(p.kind) || !(num(p.length) > 0) || !(num(p.thickness) > 0) || !Number.isFinite(num(p.x)) || !Number.isFinite(num(p.y))) out.push(`Plate ${i + 1}: a web or gusset with a position, and a length and thickness more than 0.`);
  }
  if (shoe?.pad && !(num(shoe.pad.length) > 0 && num(shoe.pad.width) > 0 && num(shoe.pad.thickness) > 0)) out.push('The pad length, width and thickness must be more than 0.');
  if (out.length) return out;
  const Rm = (od - t) / 2;
  // Measured from the middle of the footprint, where the model centres the shoe.
  const fy = plates.flatMap((p) => (p.kind === 'web' ? [num(p.y) - num(p.thickness) / 2, num(p.y) + num(p.thickness) / 2] : [num(p.y) - num(p.length) / 2, num(p.y) + num(p.length) / 2]));
  const yc = (Math.min(...fy) + Math.max(...fy)) / 2;
  for (const [i, p] of plates.entries()) {
    const reach = p.kind === 'web' ? Math.abs(num(p.y) - yc) + num(p.thickness) / 2 : Math.abs(num(p.y) - yc) + num(p.length) / 2;
    if (reach >= 0.9 * Rm) out.push(`Plate ${i + 1} reaches too far round the pipe for this model (more than 0.9 of its radius from the middle).`);
  }
  return out;
}

/** The weld group's centroid: of the plates' centre lines, by length. */
export function lineCentroid(plates) {
  const L = plates.reduce((s, p) => s + num(p.length), 0);
  return [plates.reduce((s, p) => s + num(p.length) * num(p.x), 0) / L, plates.reduce((s, p) => s + num(p.length) * num(p.y), 0) / L];
}

/** The mesh and everything the solve and the hot-spot reading need. */
export function buildShoeFe(shoe, { level = 1, weldLink = null } = {}) {
  const problems = shoeFeProblems(shoe);
  if (problems.length) throw new Error(problems.join(' '));
  const lv = (weldLink ? SHOE_WELD_LEVELS : SHOE_FE_LEVELS)[level];
  if (!lv) throw new Error(`Mesh level ${level} is not one of 0 to ${SHOE_FE_LEVELS.length - 1}.`);
  if (![null, SHOE_WELD_RIGID].includes(weldLink)) throw new Error(`Weld link ${weldLink} is not one this model has.`);
  const rigid = weldLink === SHOE_WELD_RIGID;
  const od = num(shoe.outsideDiameter);
  const t = num(shoe.wall);
  const Rm = (od - t) / 2;
  const leg = num(shoe.weldLeg);
  const pad = shoe.pad ? { length: num(shoe.pad.length), width: num(shoe.pad.width), thickness: num(shoe.pad.thickness) } : null;
  const raw = shoe.plates.map((p) => ({ kind: p.kind, x: num(p.x), y: num(p.y), length: num(p.length), thickness: num(p.thickness) }));
  // The footprint (flat) centred along the pipe, as in the 3D recipe; then the pipe's length and the shoe at its middle.
  const fx = raw.flatMap((p) => (p.kind === 'web' ? [p.x - p.length / 2, p.x + p.length / 2] : [p.x - p.thickness / 2, p.x + p.thickness / 2]));
  const fy = raw.flatMap((p) => (p.kind === 'web' ? [p.y - p.thickness / 2, p.y + p.thickness / 2] : [p.y - p.length / 2, p.y + p.length / 2]));
  const xc0 = (Math.min(...fx) + Math.max(...fx)) / 2;
  const yc0 = (Math.min(...fy) + Math.max(...fy)) / 2;
  const along = Math.max(Math.max(...fx) - Math.min(...fx), pad ? pad.length : 0);
  const L = Math.ceil((along + 2 * od) / 10) * 10;
  const plates = raw.map((p) => ({ ...p, x: p.x - xc0 + L / 2, y: p.y - yc0 }));
  const T = pad ? t + pad.thickness : t;
  const zTop = od / 2 + num(shoe.height);
  const fine = lv.fine * (rigid ? Math.min(t, ...plates.map((p) => p.thickness)) : t);
  const coarse = lv.coarse * Rm;
  const angle = (y) => Math.asin(y / Rm);
  // A toe's line: with the rigid weld the mesh has to have it, for that is where the weld lets go of the shell. Plates that share one keep one line.
  const toeLines = (keys, ...at) => { for (const v of at) keys.push({ at: v, weld: true }); };
  const faces = (keys, mid, thickness) => { if (rigid) toeLines(keys, mid - thickness / 2, mid + thickness / 2); }; // the plate's own faces, so that its end has columns of its own
  const settled = (keys) => {
    if (!rigid) return keys;
    const kept = [];
    for (const key of keys) if (!key.weld) kept.push(key);
    for (const key of keys) if (key.weld && !kept.some((k) => k.essential && Math.abs(k.at - key.at) < 1e-6 * Rm)) kept.push({ at: key.at, essential: true });
    return kept;
  };

  // Grid lines along the pipe (x) and around it (s = Rm·θ, θ from the top).
  // The ends, and the shoe's middle lines (so no cell straddles them: a symmetric shoe then has a symmetric mesh).
  const xKeys = [{ at: 0, essential: true }, { at: L, essential: true }, { at: L / 2, essential: true }];
  const sKeys = [{ at: 0, essential: true }];
  for (const p of plates) {
    if (p.kind === 'web') {
      xKeys.push({ at: p.x - p.length / 2, essential: true }, { at: p.x + p.length / 2, essential: true });
      toeLines(xKeys, p.x - p.length / 2 - leg, p.x + p.length / 2 + leg);
      const s = Rm * angle(p.y);
      sKeys.push({ at: s, essential: true });
      toeLines(sKeys, s - p.thickness / 2 - leg, s + p.thickness / 2 + leg); faces(sKeys, s, p.thickness);
    } else {
      xKeys.push({ at: p.x, essential: true });
      toeLines(xKeys, p.x - p.thickness / 2 - leg, p.x + p.thickness / 2 + leg); faces(xKeys, p.x, p.thickness);
      const s0 = Rm * angle(p.y - p.length / 2);
      const s1 = Rm * angle(p.y + p.length / 2);
      sKeys.push({ at: s0, essential: true }, { at: s1, essential: true });
      toeLines(sKeys, s0 - leg, s1 + leg);
    }
  }
  let padBox = null;
  if (pad) {
    const halfArc = (pad.width / 2) * (Rm / (od / 2)); // the pad's arc on the outside, at the mid-surface
    padBox = { x0: L / 2 - pad.length / 2, x1: L / 2 + pad.length / 2, s0: -halfArc, s1: halfArc };
    xKeys.push({ at: padBox.x0, essential: true }, { at: padBox.x1, essential: true }, { at: padBox.x0 - leg }, { at: padBox.x1 + leg });
    sKeys.push({ at: padBox.s0, essential: true }, { at: padBox.s1, essential: true }, { at: padBox.s0 - leg }, { at: padBox.s1 + leg });
  }
  const xs = grid(settled(xKeys), fine, coarse, lv.growth, fine / 2);
  // Around: from the bottom seam (s = −πRm) round to it again; the seam is one line.
  const seam = Math.PI * Rm;
  const sGrid = grid([...settled(sKeys), { at: -seam, essential: true }, { at: seam, essential: true }], fine, coarse, lv.growth, fine / 2);
  const ss = sGrid.slice(0, -1); // the last is the seam again
  const nx = xs.length;
  const ns = ss.length;

  const nodes = [];
  const index = new Map();
  const put = (nodeId, position, director, b1, part) => {
    index.set(nodeId, nodes.length);
    nodes.push({ nodeId, position, director, rotationBasis1: b1, rotationBasis2: cross(director, b1), sourceReference: part });
  };
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < ns; j += 1) {
      const th = ss[j] / Rm;
      put(`P:${i}:${j}`, [xs[i], Rm * Math.sin(th), Rm * Math.cos(th)], [0, Math.sin(th), Math.cos(th)], [1, 0, 0], 'pipe');
    }
  }
  const elements = [];
  const tri = (elementId, ids, part, thickness) => {
    const [a, b, c] = ids.map((id) => nodes[index.get(id)]);
    const n = cross(sub(b.position, a.position), sub(c.position, a.position));
    const d = add(add(a.director, b.director), c.director);
    elements.push({ elementId, nodeIds: dot(n, d) > 0 ? ids : [ids[0], ids[2], ids[1]], materialId: 'steel', thickness, sourceReference: part });
  };
  const onPad = (x, s) => padBox && x > padBox.x0 && x < padBox.x1 && s > padBox.s0 && s < padBox.s1;
  const pipeThickness = [];
  const pipeFlip = [];
  for (let i = 0; i < nx - 1; i += 1) {
    for (let j = 0; j < ns; j += 1) {
      const j1 = (j + 1) % ns;
      const sMid = j1 === 0 ? (ss[j] + seam) / 2 : (ss[j] + ss[j1]) / 2;
      const th = onPad((xs[i] + xs[i + 1]) / 2, sMid) ? T : t;
      pipeThickness.push(th);
      const q = [`P:${i}:${j}`, `P:${i + 1}:${j}`, `P:${i + 1}:${j1}`, `P:${i}:${j1}`];
      // Diagonals mirrored about the shoe's middle, so a symmetric shoe has a symmetric mesh.
      const flip = ((xs[i] + xs[i + 1]) / 2 - L / 2) * sMid < 0;
      pipeFlip.push(flip);
      const [ta, tb] = splitQuad(q, flip);
      tri(`PE:${i}:${j}:a`, ta, 'pipe', th);
      tri(`PE:${i}:${j}:b`, tb, 'pipe', th);
    }
  }
  // Plates: their own vertical levels (fine at the foot), their along or around nodes the pipe's.
  const levels = (z0) => {
    const pts = [0, ...gradedPoints(0, zTop - z0, fine, Math.max(coarse / 2, fine), lv.growth), zTop - z0];
    return pts.map((v) => v / (zTop - z0));
  };
  // With the rigid weld: rows from the pipe's middle up to the weld's toe on the plate, then up the plate. Every column has the same rows, each part drawn to
  // that column's own height, so that two crossing plates still meet node to node.
  const thickAt = (x, s) => (padBox && x > padBox.x0 && x < padBox.x1 && s > padBox.s0 && s < padBox.s1 ? T : t);
  const weldTop = (x, y) => Math.sqrt((Rm - t / 2 + thickAt(x, Rm * angle(y))) ** 2 - y ** 2) + leg - Math.sqrt(Rm ** 2 - y ** 2);
  const weldRows = [];
  if (rigid) {
    const up = t / 2 + leg; const H = zTop - Rm; const thin = Math.min(...plates.map((p) => p.thickness)); const wide = Math.max(...plates.map((p) => p.thickness));
    const row = (lv.fine / 2) * Math.min(t, thin); const read = up + 1.25 * wide;
    if (!(read < H)) throw new Error('The shoe is too low for its weld to be modelled: the plates have to stand 1.25 of their own thickness above it.');
    weldRows.push(0, ...gradedPoints(0, up, row, row, lv.growth), up); const weldLevel = weldRows.length - 1;
    weldRows.push(...gradedPoints(up, read, row, row, lv.growth), read, ...gradedPoints(read, H, row, Math.max(coarse / 2, row), lv.growth), H);
    weldRows.up = up; weldRows.level = weldLevel;
  }
  const rowsOf = (z0) => (rigid ? weldRows : levels(z0));
  const heightAt = (x, y, z0, m, sk) => {
    if (!rigid) return z0 + (zTop - z0) * sk;
    const up = weldTop(x, y);
    return m <= weldRows.level ? z0 + (up * sk) / weldRows.up : z0 + up + ((zTop - z0 - up) * (sk - weldRows.up)) / (weldRows.at(-1) - weldRows.up);
  };
  const top = [];
  const footOf = [];
  plates.forEach((p, k) => {
    const id = (a, b) => `${p.kind === 'web' ? 'W' : 'G'}${k}:${a}:${b}`;
    if (p.kind === 'web') {
      const th = angle(p.y);
      const z0 = Rm * Math.cos(th);
      const lev = rowsOf(z0); // with the weld the same rows as every other plate, so that two crossing plates meet node to node all the way up
      const cols = xs.map((x, i) => [x, i]).filter(([x]) => x >= p.x - p.length / 2 - 1e-9 && x <= p.x + p.length / 2 + 1e-9);
      for (const [x, i] of cols) for (const [m, sk] of lev.entries()) put(id(i, m), [x, p.y, heightAt(x, p.y, z0, m, sk)], [0, 1, 0], [1, 0, 0], `plate ${k + 1}`);
      for (let c = 0; c < cols.length - 1; c += 1) {
        for (let m = 0; m < lev.length - 1; m += 1) {
          const q = [id(cols[c][1], m), id(cols[c + 1][1], m), id(cols[c + 1][1], m + 1), id(cols[c][1], m + 1)];
          const [ta, tb] = splitQuad(q, (cols[c][0] + cols[c + 1][0]) / 2 < L / 2);
          tri(`${id(cols[c][1], m)}:a`, ta, `plate ${k + 1}`, p.thickness);
          tri(`${id(cols[c][1], m)}:b`, tb, `plate ${k + 1}`, p.thickness);
        }
      }
      for (const [, i] of cols) top.push(id(i, lev.length - 1));
      footOf.push({ k, nodes: cols.map(([, i]) => id(i, 0)), cols: cols.map(([, i]) => i), id });
    } else {
      const s0 = Rm * angle(p.y - p.length / 2) - 1e-9;
      const s1 = Rm * angle(p.y + p.length / 2) + 1e-9;
      const cols = ss.map((s, j) => [s, j]).filter(([s]) => s >= s0 && s <= s1);
      const lev = rowsOf(Rm); // from the pipe's top; each column scaled to its own foot
      for (const [s, j] of cols) {
        const th = s / Rm;
        const y = Rm * Math.sin(th);
        const z0 = Rm * Math.cos(th);
        for (const [m, sk] of lev.entries()) put(id(j, m), [p.x, y, heightAt(p.x, y, z0, m, sk)], [1, 0, 0], [0, 1, 0], `plate ${k + 1}`);
      }
      for (let c = 0; c < cols.length - 1; c += 1) {
        for (let m = 0; m < lev.length - 1; m += 1) {
          const q = [id(cols[c][1], m), id(cols[c + 1][1], m), id(cols[c + 1][1], m + 1), id(cols[c][1], m + 1)];
          const [ta, tb] = splitQuad(q, (cols[c][0] + cols[c + 1][0]) / 2 < 0);
          tri(`${id(cols[c][1], m)}:a`, ta, `plate ${k + 1}`, p.thickness);
          tri(`${id(cols[c][1], m)}:b`, tb, `plate ${k + 1}`, p.thickness);
        }
      }
      for (const [, j] of cols) top.push(id(j, lev.length - 1));
      footOf.push({ k, nodes: cols.map(([, j]) => id(j, 0)), cols: cols.map(([, j]) => j), id });
    }
  });

  // Joints: nodes of different shells at the same point, and the base (every top node), each one rigid group.
  const parent = nodes.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const union = (a, b) => { const ra = find(a); const rb = find(b); if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb); };
  const hash = new Map();
  const tol = 1e-6 * Math.max(1, od);
  for (const [i, n] of nodes.entries()) {
    const key = n.position.map((v) => Math.round(v / tol)).join(',');
    if (hash.has(key)) union(hash.get(key), i); else hash.set(key, i);
  }
  const twist = rigid ? rigidWeld({ plates, footOf, xs, ss, Rm, leg, rows: weldRows.level, nodes, index, union }) : null;
  for (const id of top.slice(1)) union(index.get(top[0]), index.get(id));
  const members = new Map();
  for (const i of nodes.keys()) { const r = find(i); if (!members.has(r)) members.set(r, []); members.get(r).push(i); }
  const groups = [...members.values()].filter((g) => g.length > 1);
  // A plate foot not on a pipe grid node would float: refuse rather than solve a loose shoe.
  for (const { k, nodes: foot } of footOf) {
    for (const id of foot) if (members.get(find(index.get(id))).length < 2) throw new Error(`Plate ${k + 1} does not meet the pipe at a mesh node.`);
  }
  const fixed = [];
  for (const i of [0, nx - 1]) for (let j = 0; j < ns; j += 1) fixed.push(`P:${i}:${j}`);
  const [cx, cy] = lineCentroid(plates);
  return {
    shoe, level, nodes, elements, groups, fixed, index, twist,
    geometry: { od, t, T, Rm, L, leg, zTop, plates, pad, padBox, xs, ss, nx, ns, seam, pipeThickness, pipeFlip, load: [cx, cy, zTop], baseGroup: find(index.get(top[0])), ...(rigid ? { weld: { link: weldLink, level: weldRows.level, plates: footOf.map(({ cols }) => cols) } } : {}) },
  };
}

/**
 * The weld as a piece of its own: at every column of a plate, the pipe between the two toes and the plate up to its own toe move as one, and the weld round
 * a plate's end goes with its last column. Where two plates cross, the columns share nodes and become one block. As the lug of the vessel model and
 * the trunnion have it (docs/FATIGUE.md section 11), a node away from the plate's line turns freely about its own leg; not round an end, nor in a block.
 * Joins the nodes with `union`; returns { node index: that axis }.
 */
function rigidWeld({ plates, footOf, xs, ss, Rm, leg, rows, nodes, index, union }) {
  const near = 1e-6 * Rm; const claims = new Map(); const columns = [];
  footOf.forEach(({ k, cols, id }) => {
    const p = plates[k]; const web = p.kind === 'web'; const box = footBox(p, Rm);
    const [along, across] = web ? [xs, ss] : [ss, xs]; const [a0, a1, b0, b1] = web ? [box.x0, box.x1, box.s0, box.s1] : [box.s0, box.s1, box.x0, box.x1];
    const wide = across.map((v, i) => [v, i]).filter(([v]) => v >= b0 - leg - near && v <= b1 + leg + near).map(([, i]) => i);
    const pipe = (a, b) => index.get(web ? `P:${a}:${b}` : `P:${b}:${a}`);
    const line = wide.reduce((best, i) => (Math.abs(across[i] - (b0 + b1) / 2) < Math.abs(across[best] - (b0 + b1) / 2) ? i : best), wide[0]);
    cols.forEach((c, n) => {
      const mid = pipe(c, line); const own = wide.filter((b) => b !== line).map((b) => pipe(c, b)); const round = [];
      if (n === 0 || n === cols.length - 1) along.forEach((v, a) => { if (n === 0 ? v < a0 - near && v >= a0 - leg - near : v > a1 + near && v <= a1 + leg + near) round.push(...wide.map((b) => pipe(a, b))); });
      const plate = Array.from({ length: rows }, (_, m) => index.get(id(c, m + 1)));
      for (const i of [index.get(id(c, 0)), ...own, ...round, ...plate]) union(mid, i);
      for (const i of [mid, ...own, ...round]) { if (!claims.has(i)) claims.set(i, new Set()); claims.get(i).add(k); }
      columns.push({ mid, own: n > 0 && n < cols.length - 1 ? own : [], plate });
    });
  });
  const twist = new Map(); const block = (i) => claims.get(i).size > 1;
  for (const { mid, own, plate } of columns) if (!block(mid)) for (const i of [...own.filter((v) => !block(v)), ...plate]) twist.set(i, legDirection(nodes[mid], nodes[i]));
  return twist;
}

/** The direction, in the shell's own plane at `node`, of the leg of the weld from `from` to it. */
export function legDirection(from, node) {
  const arm = sub(node.position, from.position);
  const out = dot(arm, node.director);
  const flat = arm.map((v, k) => v - out * node.director[k]);
  return flat.map((v) => v / Math.hypot(...flat));
}

/**
 * The reduced system: each rigid group 6 unknowns (3 translations, 3 rotations), each free node 5, fixed none.
 * `twist` (optional, node index to unit axis) gives a node of a group one more unknown: its own turn about that axis, on
 * top of the group's (docs/FATIGUE.md section 11).
 */
export function groupTransform(nodes, groups, fixedIds, place = () => ({ at: [0, 0] }), twist = null) {
  const fixed = new Set(fixedIds);
  const groupOf = new Map();
  groups.forEach((g, gi) => g.forEach((i) => groupOf.set(i, gi)));
  const start = new Map();
  const ref = groups.map((g) => nodes[g[0]].position);
  const rows = Array.from({ length: 5 * nodes.length }, () => []);
  const blocks = [];
  const blockOf = new Map();
  let size = 0;
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const [i, n] of nodes.entries()) {
    if (fixed.has(n.nodeId)) continue;
    if (groupOf.has(i)) {
      const gi = groupOf.get(i);
      if (!start.has(gi)) {
        start.set(gi, size);
        blocks.push({ dofs: [0, 1, 2, 3, 4, 5].map((k) => size + k), ...place(groups[gi].map((m) => nodes[m]), gi) });
        blockOf.set(gi, blocks.at(-1));
        size += 6;
      }
      const s = start.get(gi);
      const d = sub(n.position, ref[gi]);
      for (let j = 0; j < 3; j += 1) rows[5 * i + j] = [[s + j, 1], ...axes.map((a, k) => [s + 3 + k, cross(a, d)[j]])].filter(([, v]) => v !== 0);
      rows[5 * i + 3] = n.rotationBasis1.map((v, k) => [s + 3 + k, v]).filter(([, v]) => v !== 0);
      rows[5 * i + 4] = n.rotationBasis2.map((v, k) => [s + 3 + k, v]).filter(([, v]) => v !== 0);
      const axis = twist?.get(i);
      if (axis) {
        for (const [j, basis] of [[3, n.rotationBasis1], [4, n.rotationBasis2]]) {
          const c = basis[0] * axis[0] + basis[1] * axis[1] + basis[2] * axis[2];
          if (c !== 0) rows[5 * i + j].push([size, c]);
        }
        blockOf.get(gi).dofs.push(size);
        size += 1;
      }
    } else {
      blocks.push({ dofs: [0, 1, 2, 3, 4].map((k) => size + k), ...place([n], null) });
      for (let j = 0; j < 5; j += 1) rows[5 * i + j] = [[size++, 1]];
    }
  }
  return { size, rows, start, ref, blocks };
}

function directSolver(size, rows) {
  const factor = factorEnvelopeCholesky(size, rows, { pivotTolerance: 1e-13 });
  const solve = (b) => solveEnvelopeCholesky(factor, b);
  solve.evidence = { method: 'envelope Cholesky (RCM)' };
  return solve;
}

/** The pipe as a clamped–clamped beam: the axial strain and the curvatures at x for a force F at point A (EA = EI = 1). */
export function beamResponse(L, A, F) {
  const a = A[0];
  const b = L - a;
  const M = cross([0, A[1], A[2]], F); // the moment about the pipe axis at x = a
  // Axial: the left part takes F·b/L in tension, the right F·a/L in compression.
  const axial = (x) => (x < a ? (F[0] * b) / L : (-F[0] * a) / L);
  // Bending (two Hermite elements, ends fixed): the deflection and slope at a under a force P and a generalised moment Q.
  const plane = (P, Q) => {
    const k = [[12 / a ** 3 + 12 / b ** 3, -6 / a ** 2 + 6 / b ** 2], [-6 / a ** 2 + 6 / b ** 2, 4 / a + 4 / b]];
    const det = k[0][0] * k[1][1] - k[0][1] * k[1][0];
    const w = (P * k[1][1] - Q * k[0][1]) / det;
    const th = (Q * k[0][0] - P * k[1][0]) / det;
    return (x) => {
      if (x < a) { const e = x / a; return (w * (6 - 12 * e) + th * a * (-2 + 6 * e)) / a ** 2; }
      const e = (x - a) / b;
      return (w * (-6 + 12 * e) + th * b * (-4 + 6 * e)) / b ** 2;
    };
  };
  const v2 = plane(F[1], M[2]); // in y: the rotation about z is v'
  const w2 = plane(F[2], -M[1]); // in z: the rotation about y is −w'
  return { axial, v2, w2, F };
}

/** A uniform clamped–clamped beam's section forces at x (EA = EI = GJ = 1): N, My (= −w''), Mz (= v''), and T. */
function uniformAt(g, beam, F, x) {
  const a = g.load[0];
  const Tq = cross([0, g.load[1], g.load[2]], F)[0];
  return { N: beam.axial(x), My: -beam.w2(x), Mz: beam.v2(x), T: x < a ? (Tq * (g.L - a)) / g.L : (-Tq * a) / g.L };
}

/** Solves the three unit cases (W, WL, WC of 1 kN) and reads the hot spots. */
export function solveShoeFe(shoe, options = {}) {
  const fe = buildShoeFe(shoe, options);
  const { nodes, elements, groups, fixed, geometry: g } = fe;
  const source = {
    schema: MODEL_SCHEMA, modelIdentity: 'PIPE_SHOE_SHELL', modelVersion: '1', sourceAncestry: ['pipe-shoe/5c1'], units: { ...CANONICAL_UNITS }, formulation: FORMULATION,
    nodes, elements, materials: [{ materialId: 'steel', elasticModulus: SHOE_FE_E, poissonRatio: SHOE_FE_NU, sourceReference: 'steel' }],
    constraints: fixed.flatMap((nodeId) => DOFS.map((dof) => ({ constraintId: `${nodeId}-${dof}`, nodeId, dof, value: 0, sourceReference: 'clamped pipe end' }))),
    loadCases: [{ loadCaseId: 'unit', sourceReference: 'unit', pressureLoads: [], nodalLoads: [] }],
    resultRequests: { ...RESULT_REQUEST, stressSurfaces: [...RESULT_REQUEST.stressSurfaces] }, qualificationProfile: qualificationProfile(), limitations: [...BASE_LIMITATIONS],
  };
  const model = createCanonicalLocalShellModel(source);
  const evidence = buildShellElementEvidence(model);
  const nodeAt = new Map(model.nodes.map((n, i) => [n.nodeId, i]));
  // The canonical model may reorder nodes: groups and fixed nodes go by id.
  const mNodes = model.nodes;
  const mGroups = groups.map((grp) => grp.map((i) => nodeAt.get(nodes[i].nodeId)));
  const baseIndex = mGroups.findIndex((grp) => grp.includes(nodeAt.get(nodes[g.baseGroup].nodeId)));
  // Where each block of unknowns is, on the unrolled pipe; the seam (the bottom line) and the base go last.
  const place = (members, gi) => {
    const p = members[0].position;
    return { at: [p[0], g.Rm * Math.atan2(p[1], p[2])], last: gi === baseIndex || members.some((m) => m.nodeId.startsWith('P:') && m.nodeId.endsWith(':0')) };
  };
  const mTwist = fe.twist && new Map([...fe.twist].map(([i, axis]) => [nodeAt.get(nodes[i].nodeId), axis]));
  const transform = groupTransform(mNodes, mGroups, fixed, place, mTwist);
  const dofIndex = new Map(mNodes.flatMap((n, i) => DOFS.map((d, j) => [`${n.nodeId}:${d}`, 5 * i + j])));
  const contributions = evidence.map((e) => reduceElement(transform, e.globalDofOrdering.map((d) => dofIndex.get(d)), e.globalStiffness)).filter((c) => c.indices.length);
  const K = assembleSparseSymmetric(transform.size, contributions);
  const diagonal = K.rows.map((r, i) => r.get(i) ?? 0);
  if (diagonal.some((v) => !(v > 0))) throw new Error('The shoe model has a part that nothing holds (a zero stiffness).');
  const sc = diagonal.map((v) => 1 / Math.sqrt(v));
  const scaled = K.rows.map((r, i) => new Map([...r].map(([j, v]) => [j, v * sc[i] * sc[j]])));
  // The banded (envelope) solve is kept only to cross-check the nested-dissection one on small meshes.
  const solve = options.solver === 'envelope' ? directSolver(K.size, scaled) : factorNestedDissection(K.size, scaled, transform.blocks);

  const baseStart = transform.start.get(baseIndex);
  const baseRef = transform.ref[baseIndex];
  const unitCases = { W: [0, 0, -UNIT], WL: [UNIT, 0, 0], WC: [0, UNIT, 0] };
  const pipeElements = new Map(evidence.filter((e) => e.elementId.startsWith('PE:')).map((e) => [e.elementId, e]));
  const plateElements = evidence.filter((e) => !e.elementId.startsWith('PE:'));
  const positions = new Map(mNodes.map((n) => [n.nodeId, n.position]));
  const out = {};
  for (const [name, F] of Object.entries(unitCases)) {
    const f = Array(transform.size).fill(0);
    const M = cross(sub(g.load, baseRef), F);
    for (let j = 0; j < 3; j += 1) { f[baseStart + j] += F[j]; f[baseStart + 3 + j] += M[j]; }
    const q = solve(f.map((v, i) => v * sc[i])).map((v, i) => v * sc[i]);
    const u = expandOffset(transform, q);
    // Reactions at the clamped ends, and equilibrium with the load.
    const full = Array(u.length).fill(0);
    let energy = 0;
    for (const e of evidence) {
      const ids = e.globalDofOrdering.map((d) => dofIndex.get(d));
      for (let a = 0; a < ids.length; a += 1) {
        let s = 0;
        for (let b = 0; b < ids.length; b += 1) s += e.globalStiffness[a][b] * u[ids[b]];
        full[ids[a]] += s;
        energy += 0.5 * u[ids[a]] * s;
      }
    }
    const fixedSet = new Set(fixed);
    const support = full.map((v, i) => (fixedSet.has(mNodes[Math.floor(i / 5)].nodeId) ? v : 0));
    const totals = generalizedTotals(mNodes, support);
    const work = 0.5 * q.reduce((s, v, i) => s + v * f[i], 0);
    const appliedMoment = cross(g.load, F);
    // Stresses on the pipe: element averages on each surface, along (x) and around (θ), then averaged to the nodes.
    const assembly = { dofIndex };
    const elementStress = new Map();
    let cornerPeak = 0;
    for (const [id, e] of pipeElements) {
      const r = recoverElement(e, assembly, u, { loadCaseId: name });
      const centroid = elementCentroid(fe, id, positions);
      const th = Math.atan2(centroid[1], centroid[2]);
      const hoop = [0, Math.cos(th), -Math.sin(th)];
      const value = {};
      for (const [key, surface] of [['out', 'TOP'], ['in', 'BOTTOM']]) {
        const s = averageSurface(r, surface);
        const [la, lb] = inPlane([1, 0, 0], e.localFrame);
        const [ca, cb] = inPlane(hoop, e.localFrame);
        value[key] = { x: project(s, la, lb), h: project(s, ca, cb), xh: la * ca * s.sigmaX + lb * cb * s.sigmaY + (la * cb + lb * ca) * s.tauXY };
      }
      elementStress.set(id, value);
    }
    out[name] = { F, totals, appliedMoment, energy, work, elementStress };
    if (g.weld) { const values = plateValues(plateElements, (e) => recoverElement(e, assembly, u, { loadCaseId: name })); out[name].plateToes = plateWeldToes(fe, (p) => crossings(g, p), (id) => values.get(id)); }
    // The corner peak: the largest element stress intensity in the pipe beside any plate foot.
    for (const [id, v] of elementStress) {
      if (!nearFoot(fe, id)) continue;
      for (const k of ['out', 'in']) cornerPeak = Math.max(cornerPeak, tresca(v[k].x, v[k].h, v[k].xh));
    }
    out[name].cornerPeak = cornerPeak;
  }
  const uniform = Object.fromEntries(Object.entries(unitCases).map(([name, F]) => [name, beamResponse(g.L, g.load, F)]));
  const beam = Object.fromEntries(Object.keys(unitCases).map((name) => [name, beamFromSections(fe, out[name].elementStress)]));
  const field = nodalField(fe, out);
  const stations = g.weld ? [...pipeToes(fe, g.plates.map((p) => footBox(p, g.Rm))), ...hotSpotStations(fe).filter((st) => st.place === 'padEdge')] : hotSpotStations(fe);
  const results = {};
  for (const name of Object.keys(unitCases)) {
    results[name] = {
      equilibrium: { force: add(out[name].F, out[name].totals.force), moment: add(out[name].appliedMoment, out[name].totals.moment) },
      energy: out[name].energy, work: out[name].work, cornerPeak: out[name].cornerPeak,
      // The section forces either side, and what a uniform clamped–clamped beam would have there (closed form).
      sections: Object.fromEntries(Object.entries(beam[name].sides).map(([side, rings]) => [side, rings.map((r) => ({ ...r, uniformBeam: uniformAt(g, uniform[name], unitCases[name], r.x) }))])),
      stations: stations.map((st) => (st.rows ? readWeldStation(fe, (id) => out[name].elementStress.get(id), beam[name], st) : readStation(fe, field[name], beam[name], st))),
      ...(g.weld ? { plateToes: out[name].plateToes } : {}),
    };
  }
  return {
    level: fe.level, solver: solve.evidence, mesh: { nodes: nodes.length, elements: elements.length, unknowns: transform.size, groups: groups.length, alongPipe: g.nx, aroundPipe: g.ns, pipeLength: g.L },
    geometry: { Rm: g.Rm, t: g.t, T: g.T, L: g.L, load: g.load }, units: 'MPa per kN', cases: results, limits: [...SHOE_FE_LIMITS], ...(g.weld ? { weldLink: g.weld.link } : {}),
  };
}

function elementCentroid(fe, id, positions) {
  const [, i, j, half] = id.split(':');
  const { ns } = fe.geometry;
  const a = Number(i); const b = Number(j); const j1 = (b + 1) % ns;
  const q = [`P:${a}:${b}`, `P:${a + 1}:${b}`, `P:${a + 1}:${j1}`, `P:${a}:${j1}`];
  const tri = splitQuad(q, fe.geometry.pipeFlip[a * ns + b])[half === 'a' ? 0 : 1];
  return [0, 1, 2].map((k) => tri.reduce((s, n) => s + positions.get(n)[k], 0) / 3);
}

function nearFoot(fe, id) {
  const [, i, j] = id.split(':').map(Number);
  const { xs, ss, plates, Rm, ns } = fe.geometry;
  const x = (xs[i] + xs[i + 1]) / 2;
  const s = (ss[j] + (j + 1 < ns ? ss[j + 1] : Math.PI * Rm)) / 2;
  const h = Math.max(xs[i + 1] - xs[i], (j + 1 < ns ? ss[j + 1] : Math.PI * Rm) - ss[j]);
  return plates.some((p) => {
    const box = footBox(p, Rm);
    return x > box.x0 - h && x < box.x1 + h && s > box.s0 - h && s < box.s1 + h;
  });
}

/** A plate's foot on the pipe as a box in (x, s): its centre line with its thickness. */
function footBox(p, Rm) {
  const asinS = (y) => Rm * Math.asin(y / Rm);
  return p.kind === 'web'
    ? { x0: p.x - p.length / 2, x1: p.x + p.length / 2, s0: asinS(p.y) - p.thickness / 2, s1: asinS(p.y) + p.thickness / 2 }
    : { x0: p.x - p.thickness / 2, x1: p.x + p.thickness / 2, s0: asinS(p.y - p.length / 2), s1: asinS(p.y + p.length / 2) };
}

function averageSurface(r, surface) {
  const sum = { sigmaX: 0, sigmaY: 0, tauXY: 0 };
  for (const p of r.integrationPoints) {
    const s = p.surfaces.find((row) => row.surface === surface).combinedStress;
    sum.sigmaX += s.sigmaX; sum.sigmaY += s.sigmaY; sum.tauXY += s.tauXY;
  }
  const n = r.integrationPoints.length;
  return { sigmaX: sum.sigmaX / n, sigmaY: sum.sigmaY / n, tauXY: sum.tauXY / n };
}
function inPlane(v, frame) {
  const a = dot(v, frame.ex);
  const b = dot(v, frame.ey);
  const l = Math.hypot(a, b);
  return [a / l, b / l];
}
const project = (s, a, b) => a * a * s.sigmaX + b * b * s.sigmaY + 2 * a * b * s.tauXY;
/** Tresca stress intensity of a plane stress state (the third principal stress 0). */
export function tresca(sx, sy, txy) {
  const c = (sx + sy) / 2;
  const r = Math.hypot((sx - sy) / 2, txy);
  return Math.max(2 * r, Math.abs(c + r), Math.abs(c - r));
}

/** Node values of the pipe's stresses, per thickness: a node takes the average of its elements of that thickness. */
function nodalField(fe, out) {
  const { nx, ns, pipeThickness } = fe.geometry;
  const field = {};
  for (const [name, o] of Object.entries(out)) {
    const acc = new Map();
    for (let i = 0; i < nx - 1; i += 1) {
      for (let j = 0; j < ns; j += 1) {
        const th = pipeThickness[i * ns + j];
        const j1 = (j + 1) % ns;
        for (const half of ['a', 'b']) {
          const v = o.elementStress.get(`PE:${i}:${j}:${half}`);
          const corners = splitQuad([[i, j], [i + 1, j], [i + 1, j1], [i, j1]], fe.geometry.pipeFlip[i * ns + j])[half === 'a' ? 0 : 1];
          for (const [a, b] of corners) {
            const key = `${a}:${b}:${th}`;
            if (!acc.has(key)) acc.set(key, { n: 0, out: { x: 0, h: 0, xh: 0 }, in: { x: 0, h: 0, xh: 0 } });
            const r = acc.get(key);
            r.n += 1;
            for (const s of ['out', 'in']) for (const c of ['x', 'h', 'xh']) r[s][c] += v[s][c];
          }
        }
      }
    }
    for (const r of acc.values()) for (const s of ['out', 'in']) for (const c of ['x', 'h', 'xh']) r[s][c] /= r.n;
    field[name] = acc;
  }
  return field;
}

/** The weld toes where hot spots are read: each with its point, the way out from the plate, the thickness there and its place. */
function hotSpotStations(fe) {
  const { plates, leg, Rm, xs, ss, padBox, t, T } = fe.geometry;
  const boxes = plates.map((p) => footBox(p, Rm));
  const thick = (x, s) => (padBox && x > padBox.x0 && x < padBox.x1 && s > padBox.s0 && s < padBox.s1 ? T : t);
  // Read points stay 1.0·T beyond every plate's toe line: where two plates' toes meet (a re-entrant corner) the shell's
  // stress is singular too.
  const clear = (x, s, th) => boxes.every((b) => x < b.x0 - leg - th || x > b.x1 + leg + th || s < b.s0 - leg - th || s > b.s1 + leg + th);
  const clearOf = (b, pts, th) => pts.every(([x, s]) => x < b.x0 - leg - th || x > b.x1 + leg + th || s < b.s0 - leg - th || s > b.s1 + leg + th);
  const out = [];
  const push = (place, plate, edge, x, s, dir) => {
    const th = thick(x - dir[0] * 1e-6, s - dir[1] * 1e-6);
    const pts = [0.4, 1.0].map((f) => [x + dir[0] * f * th, s + dir[1] * f * th]);
    // Both read points on the wall the toe is on (IIW): a toe whose 1.0·T point would cross the pad's edge is not read.
    if (!pts.every(([px, ps]) => thick(px, ps) === th)) return;
    if (place === 'shoe' && !pts.every(([px, ps]) => clear(px, ps, 0)) ) return;
    if (place === 'shoe' && !boxes.every((bx, k) => k === plate || clearOf(bx, pts, th))) return;
    out.push({ place, plate, edge, toe: [x, s], dir, T: th, points: pts });
  };
  // Side stations only on the straight run, the weld leg plus 1.0·T clear of each end: a plate's corners are
  // singular in a shell model, so a hot spot read beside one never settles (its end has a station of its own).
  const run = (lo, hi, th) => (v) => v > lo + leg + th && v < hi - leg - th;
  plates.forEach((p, k) => {
    const b = boxes[k];
    if (p.kind === 'web') {
      for (const x of xs.filter(run(b.x0, b.x1, thick((b.x0 + b.x1) / 2, (b.s0 + b.s1) / 2)))) {
        push('shoe', k, 'side', x, b.s0 - leg, [0, -1]);
        push('shoe', k, 'side', x, b.s1 + leg, [0, 1]);
      }
      const sMid = (b.s0 + b.s1) / 2;
      push('shoe', k, 'end', b.x0 - leg, sMid, [-1, 0]);
      push('shoe', k, 'end', b.x1 + leg, sMid, [1, 0]);
    } else {
      for (const s of ss.filter(run(b.s0, b.s1, thick((b.x0 + b.x1) / 2, (b.s0 + b.s1) / 2)))) {
        push('shoe', k, 'side', b.x0 - leg, s, [-1, 0]);
        push('shoe', k, 'side', b.x1 + leg, s, [1, 0]);
      }
      const xMid = (b.x0 + b.x1) / 2;
      push('shoe', k, 'end', xMid, b.s0 - leg, [0, -1]);
      push('shoe', k, 'end', xMid, b.s1 + leg, [0, 1]);
    }
  });
  if (padBox) {
    for (const x of xs.filter(run(padBox.x0, padBox.x1, t))) {
      push('padEdge', null, 'side', x, padBox.s0 - leg, [0, -1]);
      push('padEdge', null, 'side', x, padBox.s1 + leg, [0, 1]);
    }
    for (const s of ss.filter(run(padBox.s0, padBox.s1, t))) {
      push('padEdge', null, 'end', padBox.x0 - leg, s, [-1, 0]);
      push('padEdge', null, 'end', padBox.x1 + leg, s, [1, 0]);
    }
  }
  return out;
}

/** Each plate element's own stresses on each face, in the plate's plane: up it (z), along it (a, x or y) and the shear between the two. */
function plateValues(plateElements, recover) {
  return new Map(plateElements.map((e) => {
    const r = recover(e); const along = e.elementId.startsWith('W') ? [1, 0, 0] : [0, 1, 0];
    const [ua, ub] = inPlane([0, 0, 1], e.localFrame); const [la, lb] = inPlane(along, e.localFrame);
    // The face towards + (y of a web, x of a gusset) is the element's top where its normal points that way.
    const plus = dot(cross(e.localFrame.ex, e.localFrame.ey), e.elementId.startsWith('W') ? [0, 1, 0] : [1, 0, 0]) > 0;
    return [e.elementId, Object.fromEntries([['+', plus ? 'TOP' : 'BOTTOM'], ['-', plus ? 'BOTTOM' : 'TOP']].map(([face, surface]) => {
      const s = averageSurface(r, surface);
      return [face, [project(s, ua, ub), project(s, la, lb), ua * la * s.sigmaX + ub * lb * s.sigmaY + (ua * lb + ub * la) * s.tauXY]];
    }))];
  }));
}

/** Where other plates meet plate `p`: { place } along it from its start and the { reach } to keep clear of, where that one's middle plane reaches this one. */
function crossings({ plates, leg }, p) {
  const start = p.kind === 'web' ? p.x - p.length / 2 : p.y - p.length / 2;
  return plates.filter((o) => o.kind !== p.kind).flatMap((o) => {
    const [mine, its, across, own] = p.kind === 'web' ? [o.x, o.y, p.y, p.x] : [o.y, o.x, p.x, p.y]; const reach = o.thickness / 2 + leg + p.thickness;
    return Math.abs(its - across) <= o.length / 2 + p.thickness / 2 && Math.abs(mine - own) <= p.length / 2 + o.thickness / 2 ? [{ place: mine - start, reach }] : [];
  });
}

/** The value of the node field at (x, s) on the pipe, of the given thickness: bilinear in its grid cell. */
function fieldAt(fe, field, x, s, th) {
  const { xs, ss, ns, Rm } = fe.geometry;
  let i = 0;
  while (i < xs.length - 2 && xs[i + 1] < x) i += 1;
  const seam = Math.PI * Rm;
  const sw = s < -seam ? s + 2 * seam : s >= seam ? s - 2 * seam : s;
  let j = 0;
  while (j < ns - 1 && ss[j + 1] <= sw) j += 1;
  const j1 = (j + 1) % ns;
  const sNext = j1 === 0 ? seam : ss[j1];
  const fx = (x - xs[i]) / (xs[i + 1] - xs[i]);
  const fs = (sw - ss[j]) / (sNext - ss[j]);
  const at = (a, b) => field.get(`${a}:${b}:${th}`);
  const c = [[i, j, (1 - fx) * (1 - fs)], [i + 1, j, fx * (1 - fs)], [i + 1, j1, fx * fs], [i, j1, (1 - fx) * fs]];
  const out = { out: { x: 0, h: 0, xh: 0 }, in: { x: 0, h: 0, xh: 0 } };
  let wsum = 0;
  for (const [a, b, w] of c) {
    const v = at(a, b);
    if (!v) continue;
    wsum += w;
    for (const sf of ['out', 'in']) for (const k of ['x', 'h', 'xh']) out[sf][k] += w * v[sf][k];
  }
  for (const sf of ['out', 'in']) for (const k of ['x', 'h', 'xh']) out[sf][k] /= wsum;
  return out;
}

/** One toe's hot spot: 1.67·σ(0.4T) − 0.67·σ(1.0T), each component and surface; with and without the beam stress.
 * `section` (roadmap 1.2) is the stress at the toe itself, on the wall beyond it, the beam stress taken away: for the
 * stress categories, not a hot spot. */
function readStation(fe, field, beam, st) {
  const { Rm } = fe.geometry;
  const values = st.points.map(([x, s]) => fieldAt(fe, field, x, s, st.T));
  const point = (x, s, r) => [x, r * Math.sin(s / Rm), r * Math.cos(s / Rm)];
  const hs = (a, b) => 1.67 * a - 0.67 * b;
  // The hot spot proper is the stress across the toe line: along the pipe (x) when read along it, else around (h).
  const res = { place: st.place, plate: st.plate, edge: st.edge, toe: st.toe, T: st.T, across: st.dir[0] !== 0 ? 'x' : 'h', points: st.points };
  const toe = fieldAt(fe, field, st.toe[0] + st.dir[0] * 1e-6, st.toe[1] + st.dir[1] * 1e-6, st.T);
  for (const [sf, r] of [['out', Rm + st.T / 2], ['in', Rm - st.T / 2]]) {
    const bx = st.points.map(([x, s]) => beam.stress(...point(x, s, r)));
    const total = { x: hs(values[0][sf].x, values[1][sf].x), h: hs(values[0][sf].h, values[1][sf].h), xh: hs(values[0][sf].xh, values[1][sf].xh) };
    const beamX = hs(bx[0], bx[1]);
    res[sf] = { total, beamX, local: { x: total.x - beamX, h: total.h, xh: total.xh }, section: { x: toe[sf].x - beam.stress(...point(st.toe[0], st.toe[1], r)), h: toe[sf].h, xh: toe[sf].xh } };
  }
  return res;
}

/** One toe beside the rigid weld (shoe-weld-toes.js), in readStation's own shape. The stress categories are not read from this model. */
function readWeldStation(fe, value, beam, st) {
  const { Rm } = fe.geometry; const read = readPipeToe(st, value);
  const res = { place: st.place, plate: st.plate, edge: st.edge, toe: st.toe, T: st.T, across: st.dir[0] !== 0 ? 'x' : 'h' };
  for (const [sf, r] of [['out', Rm + st.T / 2], ['in', Rm - st.T / 2]]) {
    const [near, far] = [0.4, 1].map((f) => { const [x, s] = st.toe.map((v, i) => v + f * st.T * st.dir[i]); return beam.stress(x, r * Math.sin(s / Rm), r * Math.cos(s / Rm)); });
    const beamX = 1.67 * near - 0.67 * far; const total = read[sf]; const none = { x: NaN, h: NaN, xh: NaN };
    res[sf] = { total, beamX, local: { ...total, x: total.x - beamX }, section: none };
  }
  return res;
}

/** The pipe's section forces on the ring of elements at x-interval i: N, My = ∫σ·z, Mz = −∫σ·y, T = −∫τ·Rm (each ∫ over t·ds). */
export function ringForces(fe, elementStress, i) {
  const { xs, ss, ns, Rm, pipeThickness } = fe.geometry;
  const r = { x: (xs[i] + xs[i + 1]) / 2, N: 0, My: 0, Mz: 0, T: 0 };
  for (let j = 0; j < ns; j += 1) {
    const sNext = j + 1 < ns ? ss[j + 1] : Math.PI * Rm;
    const ds = (sNext - ss[j]) / 2; // the cell's two triangles, each counted over half its width
    const th = (ss[j] + sNext) / (2 * Rm);
    const t = pipeThickness[i * ns + j];
    for (const half of ['a', 'b']) {
      const v = elementStress.get(`PE:${i}:${j}:${half}`);
      const sx = (v.out.x + v.in.x) / 2;
      const txh = (v.out.xh + v.in.xh) / 2;
      r.N += sx * t * ds; r.My += sx * t * Rm * Math.cos(th) * ds; r.Mz -= sx * t * Rm * Math.sin(th) * ds; r.T -= txh * t * Rm * ds;
    }
  }
  return r;
}

/**
 * The pipe's own beam stress, from the shell's own section forces: N and the two moments are read on two rings in
 * each unloaded span (between the shoe and a clamped end), where statics makes them linear in x, and carried on to
 * x as a beam would; left of the load point from the left span, right of it from the right. σ = N/A + (z·My − y·Mz)/I.
 */
function beamFromSections(fe, elementStress) {
  const { xs, L, plates, pad, load, Rm, t } = fe.geometry;
  const right = Math.max(...plates.map((p) => (p.kind === 'web' ? p.x + p.length / 2 : p.x + p.thickness / 2)), pad ? L / 2 + pad.length / 2 : 0);
  const left = Math.min(...plates.map((p) => (p.kind === 'web' ? p.x - p.length / 2 : p.x - p.thickness / 2)), pad ? L / 2 - pad.length / 2 : L);
  const at = (x) => { let i = 0; while (i < xs.length - 2 && xs[i + 1] < x) i += 1; return i; };
  const pair = (a, b) => [ringForces(fe, elementStress, at(a)), ringForces(fe, elementStress, at(b))];
  const sides = { left: pair(left / 3, (2 * left) / 3), right: pair(right + (L - right) / 3, right + (2 * (L - right)) / 3) };
  const line = ([r1, r2], k, x) => r1[k] + ((r2[k] - r1[k]) * (x - r1.x)) / (r2.x - r1.x);
  const A = 2 * Math.PI * Rm * t;
  const I = Math.PI * Rm ** 3 * t;
  const stress = (x, y, z) => {
    const side = x < load[0] ? sides.left : sides.right;
    return line(side, 'N', x) / A + (z * line(side, 'My', x) - y * line(side, 'Mz', x)) / I;
  };
  return { stress, sides };
}

/**
 * A load case's hot spots, signs disregarded as Kellogg does (each unit case's stress added as its size): for each
 * place ('shoe', 'padEdge'), the largest local hot-spot stress across a toe, on each surface: `along` from toes
 * across the pipe's length (gusset sides, web ends, the pad's ends), `around` from toes along it (web sides, gusset
 * ends, the pad's sides); where it is, and the beam stress taken away there. Loads in kN; stresses in MPa.
 */
export function shoeFeHotSpots(result, { W = 0, WL = 0, WC = 0 }) {
  const loads = { W: Math.abs(num(W) || 0), WL: Math.abs(num(WL) || 0), WC: Math.abs(num(WC) || 0) };
  const out = {};
  const n = result.cases.W.stations.length;
  for (let k = 0; k < n; k += 1) {
    const st = Object.fromEntries(Object.keys(loads).map((c) => [c, result.cases[c].stations[k]]));
    const { place, plate, edge, toe } = st.W;
    out[place] ??= {};
    for (const sf of ['out', 'in']) {
      for (const [key, comp] of [['along', 'x'], ['around', 'h']]) {
        if (st.W.across !== comp) continue;
        const value = Object.keys(loads).reduce((s, c) => s + loads[c] * Math.abs(st[c][sf].local[comp]), 0);
        const name = `${key}${sf === 'out' ? 'Outside' : 'Inside'}`;
        if (!out[place][name] || value > out[place][name].value) {
          const beam = comp === 'x' ? Object.keys(loads).reduce((s, c) => s + loads[c] * Math.abs(st[c][sf].beamX), 0) : 0;
          out[place][name] = { value, beam, plate, edge, toe };
        }
      }
    }
  }
  const cornerPeak = Object.keys(loads).reduce((s, c) => s + loads[c] * result.cases[c].cornerPeak, 0);
  return { places: out, cornerPeak, units: 'MPa' };
}
