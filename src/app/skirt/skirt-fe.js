/**
 * Vessel skirt: the axisymmetric FE (skirt-axi.js) of the skirt, the bottom of the vessel shell and its 2:1 ellipsoidal
 * bottom head, for the skirt's temperature and the thermal stress where the skirt meets the vessel.
 *
 * The model (all axisymmetric, Q8 solids, r across, z up, z = 0 at the head's tangent line):
 *  - the vessel shell, inside radius Ri, wall ts, from z = 0 up to z = Ls (long enough that its top is free);
 *  - the attachment ring: one solid of depth w below the tangent line, from Ri out to the skirt's outside (the head's
 *    straight flange, the skirt's top and the weld between them, joined; w is the weld or contact depth);
 *  - the 2:1 ellipsoidal head below the ring (inside semi-axes Ri and Ri/2, wall th along the normal);
 *  - the skirt below the ring, inside radius Rsi (default the shell's outside: skirt ID = shell OD), wall tk, down to
 *    its base at z = −w − h.
 * Heat: the inside of the shell, ring and head at the vessel's temperature T0 (the fluid film is not modelled: the
 *   hottest case); the skirt's two faces lose heat by convection to the ambient Ta, the film split equally between
 *   them, sized from the workbook's K (h_c/k = m²·t, m from the fin fit of its chart, skirt-hand.js) or typed; every
 *   other surface adiabatic (vessel and head insulated, the crotch between head and skirt closed, the base not cooled).
 * Stress: the temperature above Ta, linear elastic, one E, ν and α everywhere; the skirt base held vertically only
 *   (free to slide radially); no pressure, weight or wind. So the stresses are the thermal (secondary) ones only.
 * Pure; no DOM. Units: mm, °C, MPa.
 */
import {
  addBlock, finishMesh, gradedBySize, locate, newBuilder, q8Shape, solveHeat, solveThermoelastic, stressIntensity, temperatureAt,
} from './skirt-axi.js';
import { filmOverConductivity, finM, finMean, shellSkirt } from './skirt-hand.js';

/** Elements through each wall for mesh levels 0, 1 and 2 (the last only judges convergence, roadmap 1.1). */
export const SKIRT_FE_LEVELS = Object.freeze([2, 4, 8]);

export const SKIRT_FE_LIMITS = Object.freeze([
  'Axisymmetric: the skirt has no openings (access, pipe or vent openings are not in the model) and the loads are the same all round.',
  'The attachment ring is one solid: the head\'s straight flange, the skirt\'s top and the weld, joined over the depth w, with sharp corners. Stress right at a sharp corner grows as the mesh gets finer; the linearised stress across the skirt\'s wall at its top is the number to use, not the corner peak.',
  'The vessel\'s inside is held at its design temperature: no fluid film, no hot box, no heat lost from the insulated vessel and head, and the base not cooled by the foundation.',
  'One film coefficient for both faces of the skirt, from K (or typed), constant with temperature; one conductivity, E, ν and α for the whole model.',
  'Thermal stress only (secondary stress, for a range check such as 3·S); pressure, weight, wind and earthquake are not included.',
]);

const near = (a, b, tol) => Math.abs(a - b) <= tol;

/** Fills defaults and checks the junction geometry; returns the spec or throws a plain sentence. */
export function skirtFeSpec(input) {
  const s = {
    insideRadius: input.insideRadius,
    shellWall: input.shellWall,
    headWall: input.headWall ?? input.shellWall,
    skirtWall: input.skirtWall,
    skirtHeight: input.skirtHeight,
    skirtInsideRadius: input.skirtInsideRadius ?? input.insideRadius + input.shellWall,
    junctionDepth: input.junctionDepth ?? input.skirtWall,
    topC: input.topC,
    ambientC: input.ambientC,
    K: input.K,
    filmOverK: input.filmOverK ?? null,
    E: input.E ?? 200000,
    nu: input.nu ?? 0.3,
    alpha: input.alpha,
  };
  for (const [key, label] of [['insideRadius', 'Vessel inside radius'], ['shellWall', 'Shell wall'], ['headWall', 'Head wall'], ['skirtWall', 'Skirt wall'], ['skirtHeight', 'Skirt height'], ['junctionDepth', 'Attachment depth'], ['E', 'E'], ['alpha', 'Expansion coefficient']]) {
    if (!(Number.isFinite(s[key]) && s[key] > 0)) throw new Error(`${label} must be a number above zero.`);
  }
  for (const [key, label] of [['shellWall', 'shell wall'], ['headWall', 'head wall']]) {
    if (s[key] >= s.insideRadius) throw new Error(`The ${label}, ${s[key]} mm, is not less than the vessel's inside radius, ${s.insideRadius} mm: check both numbers and their unit.`);
  }
  if (!(s.topC > s.ambientC)) throw new Error('The vessel must be hotter than ambient.');
  if (!(s.nu > 0 && s.nu < 0.45)) throw new Error('Poisson\'s ratio must be between 0 and 0.45.');
  if (s.filmOverK == null && !(s.K > 0)) throw new Error('K must be above zero (or give the film coefficient over conductivity).');
  if (s.insideRadius + s.headWall > s.skirtInsideRadius + 1e-9) {
    throw new Error('The head\'s wall reaches past the skirt\'s inside at the tangent line: make the skirt\'s inside radius at least the inside radius plus the head wall.');
  }
  if (s.skirtInsideRadius > s.insideRadius + s.shellWall + 2 * s.skirtWall) throw new Error('The skirt stands too far out from the shell for this model (more than two skirt walls).');
  if (s.skirtHeight < 4 * s.skirtWall) throw new Error('The skirt must be at least four walls high.');
  const rm = s.insideRadius + s.shellWall / 2;
  s.shellLength = input.shellLength ?? Math.max(6 * Math.sqrt(rm * s.shellWall), 4 * s.shellWall);
  return s;
}

/** h_c / k (1/mm, both faces) used by the model. */
export const skirtFilmOverK = (s) => s.filmOverK ?? filmOverConductivity(s.K, s.skirtWall);

/** Radial grid of the attachment ring: block edges kept exactly, subdivided to about `size`. */
function radialGrid(points, size) {
  const sorted = [...new Set(points.map((p) => +p.toFixed(9)))].sort((a, b) => a - b);
  const out = [sorted[0]];
  for (let i = 1; i < sorted.length; i += 1) {
    const a = sorted[i - 1];
    const b = sorted[i];
    const n = Math.max(1, Math.round((b - a) / size));
    for (let k = 1; k <= n; k += 1) out.push(k === n ? b : a + ((b - a) * k) / n);
  }
  return out;
}

/** Inner-ellipse arc length table for the head: φ → s. */
function ellipseArc(a, b, steps = 2000) {
  const phi = [0];
  const arc = [0];
  for (let i = 1; i <= steps; i += 1) {
    const p0 = ((i - 1) / steps) * (Math.PI / 2);
    const p1 = (i / steps) * (Math.PI / 2);
    const pm = (p0 + p1) / 2;
    const ds = Math.hypot(a * Math.sin(pm), b * Math.cos(pm)) * (p1 - p0);
    phi.push(p1);
    arc.push(arc.at(-1) + ds);
  }
  return {
    total: arc.at(-1),
    phiAt(sv) {
      if (sv <= 0) return 0;
      if (sv >= arc.at(-1)) return Math.PI / 2;
      let lo = 0; let hi = arc.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (arc[mid] <= sv) lo = mid; else hi = mid; }
      return phi[lo] + ((sv - arc[lo]) / (arc[hi] - arc[lo])) * (phi[hi] - phi[lo]);
    },
  };
}

/** Builds the junction mesh. Returns { mesh, regions: Int8Array per element (0 shell, 1 ring, 2 head, 3 skirt), geometry }. */
export function buildSkirtMesh(s, level = 1) {
  const nT = SKIRT_FE_LEVELS[level] ?? SKIRT_FE_LEVELS[1];
  const Ri = s.insideRadius;
  const Ro = Ri + s.shellWall;
  const Rhi = Ri + s.headWall;
  const Rsi = s.skirtInsideRadius;
  const Rso = Rsi + s.skirtWall;
  const w = s.junctionDepth;
  const size = Math.min(s.shellWall, s.headWall, s.skirtWall) / nT;
  const Rmax = Math.max(Ro, Rso);
  // Keep the walls' own through-thickness divisions; snap block edges closer than a third of an element.
  let edges = [Ri, Ro, Rhi, Rsi, Rso, Rmax].sort((a, b) => a - b);
  const snapped = [edges[0]];
  for (const e of edges.slice(1)) if (e - snapped.at(-1) > size / 3) snapped.push(e);
  const snap = (v) => snapped.reduce((best, e) => (Math.abs(e - v) < Math.abs(best - v) ? e : best), snapped[0]);
  const geometry = { Ri, Ro: snap(Ro), Rhi: snap(Rhi), Rsi: snap(Rsi), Rso: snap(Rso), w, size, nT };
  edges = snapped;
  const cols = radialGrid(edges, size);
  const within = (a, b) => cols.filter((c) => c >= a - 1e-9 && c <= b + 1e-9);
  const builder = newBuilder();
  const regions = [];
  const tag = (list, region) => { for (const { e } of list) regions[e] = region; };
  // Attachment ring.
  const ringRows = gradedBySize(-w, 0, size, size, 1);
  tag(addBlock(builder, cols, ringRows, (u, v) => ({ r: u, z: v })), 1);
  // Shell, fine at the ring, growing upward.
  const shellRows = gradedBySize(0, s.shellLength, size, Math.max(size, s.shellLength / 12), 1.18);
  tag(addBlock(builder, within(Ri, geometry.Ro), shellRows, (u, v) => ({ r: u, z: v })), 0);
  // Skirt, fine at the ring, growing downward (v is the depth below the ring).
  const skirtRows = gradedBySize(0, s.skirtHeight, size, Math.max(size, s.skirtHeight / 25), 1.15);
  tag(addBlock(builder, within(geometry.Rsi, geometry.Rso), skirtRows, (u, v) => ({ r: u, z: -w - v })), 3);
  // Head: u = through-wall fraction (the ring's own columns), v = arc length along the inside ellipse.
  const a = Ri;
  const b = Ri / 2;
  const th = geometry.Rhi - Ri;
  const arc = ellipseArc(a, b);
  const headRows = gradedBySize(0, arc.total, size, Math.max(size, arc.total / 16), 1.15);
  const fractions = within(Ri, geometry.Rhi).map((c) => (c - Ri) / th);
  tag(addBlock(builder, fractions, headRows, (f, sv) => {
    const phi = arc.phiAt(sv);
    const ri = a * Math.cos(phi);
    const zi = -w - b * Math.sin(phi);
    const nr = Math.cos(phi) / a;
    const nz = Math.sin(phi) / b;
    const nl = Math.hypot(nr, nz);
    return { r: ri + f * th * (nr / nl), z: zi - f * th * (nz / nl) };
  }), 2);
  const mesh = finishMesh(builder);
  return { mesh, regions: Int8Array.from(regions), geometry };
}

/** Boundary edges: [{ e, edge, nodes: [a, mid, b] }] for edges used by one element only. */
export function boundaryEdges(mesh) {
  const EDGES = [[0, 4, 1], [1, 5, 2], [2, 6, 3], [3, 7, 0]];
  const count = new Map();
  const list = [];
  mesh.elements.forEach((ids, e) => {
    EDGES.forEach((loc, edge) => {
      const nodes = loc.map((i) => ids[i]);
      const key = [nodes[0], nodes[2]].sort((x, y) => x - y).join('|');
      count.set(key, (count.get(key) ?? 0) + 1);
      list.push({ e, edge, nodes, key });
    });
  });
  return list.filter((x) => count.get(x.key) === 1);
}

/** Solves heat then stress on the junction model. */
export function solveSkirtFe(spec, { level = 1 } = {}) {
  const s = spec;
  const { mesh, regions, geometry } = buildSkirtMesh(s, level);
  const { Ri, Rsi, Rso, w } = geometry;
  const tol = 1e-6;
  const n = mesh.r.length;
  // Prescribed temperature on the vessel's inside: shell and ring at r = Ri, and the head's inside ellipse.
  const fixed = new Map();
  for (let i = 0; i < n; i += 1) {
    const r = mesh.r[i];
    const z = mesh.z[i];
    const onWall = near(r, Ri, tol) && z >= -w - tol;
    const onHead = z <= -w + tol && near((r / Ri) ** 2 + ((z + w) / (Ri / 2)) ** 2, 1, 1e-9);
    if (onWall || onHead) fixed.set(i, s.topC);
  }
  const hk = skirtFilmOverK(s);
  const convection = [];
  for (const be of boundaryEdges(mesh)) {
    const rs = be.nodes.map((id) => mesh.r[id]);
    const zs = be.nodes.map((id) => mesh.z[id]);
    if (Math.max(...zs) > -w + tol) continue;
    if (rs.every((r) => near(r, Rso, tol)) || rs.every((r) => near(r, Rsi, tol))) {
      if (regions[be.e] === 3) convection.push({ e: be.e, edge: be.edge, h: hk / 2, ambient: s.ambientC });
    }
  }
  const heat = solveHeat(mesh, { k: 1, fixed, convection });
  // Stress: base held vertically.
  const base = -w - s.skirtHeight;
  const bc = new Map();
  for (let i = 0; i < n; i += 1) if (near(mesh.z[i], base, tol)) bc.set(2 * i + 1, 0);
  const elastic = solveThermoelastic(mesh, { E: s.E, nu: s.nu, alpha: s.alpha, Tref: s.ambientC, T: heat.T, fixed: bc });
  return summarise(s, { mesh, regions, geometry, heat, elastic, level, filmOverK: hk });
}

/** Linearised stresses across a horizontal section of a vertical wall from r0 to r1 at height z. */
export function linearise(mesh, elastic, r0, r1, z, candidates) {
  const nPts = 41;
  const t = r1 - r0;
  const rm = (r0 + r1) / 2;
  const samples = [];
  for (let i = 0; i < nPts; i += 1) {
    const r = r0 + (t * i) / (nPts - 1);
    const at = locate(mesh, Math.min(Math.max(r, r0 + 1e-7 * t), r1 - 1e-7 * t), z, candidates);
    if (!at) throw new Error(`No element at r ${r}, z ${z}.`);
    samples.push({ r, s: elastic.stressAt(at.e, at.xi, at.eta) });
  }
  const simpson = (f) => {
    const h = t / (nPts - 1);
    let acc = f(0) + f(nPts - 1);
    for (let i = 1; i < nPts - 1; i += 1) acc += (i % 2 ? 4 : 2) * f(i);
    return (acc * h) / 3;
  };
  const comp = (c) => {
    const membrane = simpson((i) => samples[i].s[c]) / t;
    const bending = (6 / (t * t)) * simpson((i) => samples[i].s[c] * (samples[i].r - rm));
    return { membrane, bending };
  };
  const sz = comp(1);
  const st = comp(2);
  const sr = comp(0);
  const tr = comp(3);
  const outer = [sr.membrane + sr.bending, sz.membrane + sz.bending, st.membrane + st.bending, tr.membrane];
  const inner = [sr.membrane - sr.bending, sz.membrane - sz.bending, st.membrane - st.bending, tr.membrane];
  const membrane = [sr.membrane, sz.membrane, st.membrane, tr.membrane];
  return {
    axial: sz, hoop: st,
    membraneIntensity: stressIntensity(membrane),
    membranePlusBending: Math.max(stressIntensity(outer), stressIntensity(inner)),
    peakIntensity: Math.max(...samples.map((p) => stressIntensity(p.s))),
  };
}

function summarise(s, { mesh, regions, geometry, heat, elastic, level, filmOverK }) {
  const { Rsi, Rso, w } = geometry;
  const rm = (Rsi + Rso) / 2;
  const skirtEls = [];
  regions.forEach((reg, e) => { if (reg === 3) skirtEls.push(e); });
  const tempAt = (x) => {
    const at = locate(mesh, rm, -w - Math.min(Math.max(x, 1e-9), s.skirtHeight - 1e-9), skirtEls);
    return temperatureAt(mesh, heat.T, at.e, at.xi, at.eta);
  };
  const nProfile = 200;
  const profile = Array.from({ length: nProfile + 1 }, (_, i) => {
    const x = (s.skirtHeight * i) / nProfile;
    return { x, tempC: tempAt(x) };
  });
  let mean = 0;
  for (let i = 0; i < nProfile; i += 1) mean += (profile[i].tempC + profile[i + 1].tempC) / 2;
  mean /= nProfile;
  const theta0 = s.topC - s.ambientC;
  const F = (mean - s.ambientC) / theta0;
  // Growth of the skirt: UZ at the skirt's top (mid-wall, ring's bottom) above the base.
  const topAt = locate(mesh, rm, -w, skirtEls);
  const ids = mesh.elements[topAt.e];
  const { N } = shapeAt(topAt);
  const growth = ids.reduce((acc, id, k) => acc + N[k] * elastic.u[2 * id + 1], 0);
  // Sections across the skirt below the ring.
  const sections = [0, 0.5, 1, 2, 4].map((mult) => {
    const x = Math.max(mult * s.skirtWall, 1e-6 * s.skirtWall);
    return { x, ...linearise(mesh, elastic, Rsi, Rso, -w - x, skirtEls) };
  });
  // Peak stress intensity at Gauss-like points per region.
  const peak = [0, 0, 0, 0];
  const where = [null, null, null, null];
  const pts = [-0.774596669241483, 0, 0.774596669241483];
  mesh.elements.forEach((idsE, e) => {
    for (const xi of pts) for (const eta of pts) {
      const si = stressIntensity(elastic.stressAt(e, xi, eta));
      if (si > peak[regions[e]]) { peak[regions[e]] = si; where[regions[e]] = { e, xi, eta }; }
    }
  });
  const place = (p) => {
    if (!p) return null;
    const { N: Nn } = shapeAt(p);
    const idsE = mesh.elements[p.e];
    return { r: idsE.reduce((a, id, k) => a + Nn[k] * mesh.r[id], 0), z: idsE.reduce((a, id, k) => a + Nn[k] * mesh.z[id], 0) };
  };
  const m = Math.sqrt(filmOverK / s.skirtWall);
  const shell = shellSkirt({ radius: rm, thickness: s.skirtWall, E: s.E, nu: s.nu, alpha: s.alpha, theta0, m, height: s.skirtHeight });
  return {
    level,
    nodes: mesh.r.length,
    elements: mesh.elements.length,
    geometry,
    filmOverK,
    m,
    heat: { heatIn: heat.heatIn, heatOut: heat.heatOut, balance: heat.balance, residual: heat.residual },
    elasticResidual: elastic.residual,
    baseReaction: elastic.sumReactionZ,
    skirtTopC: profile[0].tempC,
    profile,
    meanC: mean,
    F,
    finF: finMean(m, s.skirtHeight),
    growthMm: growth,
    growthFromMean: s.skirtHeight * s.alpha * (mean - s.ambientC),
    sections,
    peak: { shell: peak[0], ring: peak[1], head: peak[2], skirt: peak[3] },
    peakAt: { shell: place(where[0]), ring: place(where[1]), head: place(where[2]), skirt: place(where[3]) },
    shellTheory: { topBending: shell.topBending, topHoop: shell.topHoop, beta: shell.beta },
    // For drawing: the mesh and nodal temperatures.
    drawing: { r: Array.from(mesh.r), z: Array.from(mesh.z), elements: mesh.elements.map((x) => x.slice(0, 4)), T: Array.from(heat.T), regions: Array.from(regions) },
  };
}

function shapeAt({ xi, eta }) {
  return q8Shape(xi, eta);
}

export { finM };
