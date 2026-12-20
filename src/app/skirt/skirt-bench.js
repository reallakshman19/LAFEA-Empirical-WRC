/**
 * Vessel skirt: the benchmark models of the axisymmetric FE (skirt-axi.js) and their closed forms. Used by
 * scripts/wrc-skirt-fe-check.mjs; the tolerances there were set before the first run (docs/SKIRT.md).
 *
 *  T1 radial conduction in a hollow cylinder: T = Ti + (To − Ti)·ln(r/a)/ln(b/a).
 *  T2 the skirt as a fin: a cylinder heated at its top edge, convection on both faces, base adiabatic:
 *     θ/θ0 = cosh(m(h − x))/cosh(m h), m² = h_c/(k t).
 *  T3 thermal stress in a long thick cylinder with the T1 temperature, free ends (Timoshenko and Goodier, Theory of
 *     Elasticity, §150, generalised plane strain): σr, σθ, σz in closed form.
 *  T4 a thin cylinder with an imposed axial temperature e^(−m x), its top held at R·α·θ0 with no rotation, against
 *     shell theory (skirt-hand.js shellSkirt, profile 'exp').
 * Pure; no DOM. Units: mm, °C, MPa.
 */
import { addBlock, finishMesh, gradedBySize, locate, newBuilder, q8Shape, solveHeat, solveThermoelastic, temperatureAt } from './skirt-axi.js';
import { boundaryEdges, linearise } from './skirt-fe.js';
import { finFraction, finMean, shellSkirt } from './skirt-hand.js';

const linspace = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => (i === n ? b : a + ((b - a) * i) / n));

/** T1: max nodal error / (Ti − To). */
export function benchT1({ a, b, length = 50, nr = 4, nz = 2, Ti = 100, To = 0 }) {
  const builder = newBuilder();
  addBlock(builder, linspace(a, b, nr), linspace(0, length, nz), (u, v) => ({ r: u, z: v }));
  const mesh = finishMesh(builder);
  const fixed = new Map();
  for (let i = 0; i < mesh.r.length; i += 1) {
    if (Math.abs(mesh.r[i] - a) < 1e-9) fixed.set(i, Ti);
    if (Math.abs(mesh.r[i] - b) < 1e-9) fixed.set(i, To);
  }
  const heat = solveHeat(mesh, { k: 1, fixed });
  let err = 0;
  for (let i = 0; i < mesh.r.length; i += 1) {
    const exact = Ti + ((To - Ti) * Math.log(mesh.r[i] / a)) / Math.log(b / a);
    err = Math.max(err, Math.abs(heat.T[i] - exact));
  }
  // Heat entering through the inside face (k = 1).
  let heatIn = 0;
  for (let i = 0; i < mesh.r.length; i += 1) if (Math.abs(mesh.r[i] - a) < 1e-9) heatIn += heat.nodalHeat[i];
  const exactQ = (2 * Math.PI * length * (Ti - To)) / Math.log(b / a);
  return { error: err / Math.abs(Ti - To), heatIn, exactHeat: exactQ, heatError: Math.abs(heatIn - exactQ) / exactQ, residual: heat.residual };
}

/** The skirt-only cylinder mesh used by T2 and T4: top at z = 0, x = −z down to the base. */
function cylinder({ rm, t, height, nT, first, max, growth = 1.15 }) {
  const builder = newBuilder();
  addBlock(builder, linspace(rm - t / 2, rm + t / 2, nT), gradedBySize(0, height, first, max, growth), (u, v) => ({ r: u, z: -v }));
  return finishMesh(builder);
}

/** T2: max |θ_FE − θ_fin| / θ0 along the mid-surface, and the mean fraction F. */
export function benchT2({ rm = 1000, t = 18, height = 3250, m, nT = 4 }) {
  const mesh = cylinder({ rm, t, height, nT, first: t / nT, max: height / 40 });
  const hk = m * m * t;
  const fixed = new Map();
  for (let i = 0; i < mesh.r.length; i += 1) if (Math.abs(mesh.z[i]) < 1e-9) fixed.set(i, 100);
  const convection = [];
  for (const be of boundaryEdges(mesh)) {
    const rs = be.nodes.map((id) => mesh.r[id]);
    if (rs.every((r) => Math.abs(r - (rm - t / 2)) < 1e-6) || rs.every((r) => Math.abs(r - (rm + t / 2)) < 1e-6)) {
      convection.push({ e: be.e, edge: be.edge, h: hk / 2, ambient: 0 });
    }
  }
  const heat = solveHeat(mesh, { k: 1, fixed, convection });
  let err = 0;
  let mean = 0;
  const n = 400;
  let prev = null;
  for (let i = 0; i <= n; i += 1) {
    const x = Math.min(Math.max((height * i) / n, 1e-9), height - 1e-9);
    const at = locate(mesh, rm, -x);
    const T = temperatureAt(mesh, heat.T, at.e, at.xi, at.eta);
    err = Math.max(err, Math.abs(T / 100 - finFraction(m, height, x)));
    if (prev !== null) mean += (prev + T) / 2;
    prev = T;
  }
  mean /= n * 100;
  const Ffin = finMean(m, height);
  return { error: err, F: mean, Ffin, Ferror: Math.abs(mean - Ffin) / Ffin, balance: heat.balance, residual: heat.residual };
}

/** T3 closed form (T&G §150): stresses for θ = ΔT·ln(b/r)/ln(b/a) above the stress-free state, free ends. */
export function thickCylinderThermal({ a, b, E, nu, alpha, dT }, r) {
  const L = Math.log(b / a);
  const k = (alpha * E * dT) / (2 * (1 - nu) * L);
  const c = (a * a) / (b * b - a * a);
  return {
    sr: k * (-Math.log(b / r) - c * (1 - (b * b) / (r * r)) * L),
    st: k * (1 - Math.log(b / r) - c * (1 + (b * b) / (r * r)) * L),
    sz: k * (1 - 2 * Math.log(b / r) - 2 * c * L),
  };
}

/** T3: FE at the symmetry plane z = 0 of a cylinder 2·length long, against the closed form. */
export function benchT3({ a = 100, b = 200, length = 1000, nr = 8, E = 200000, nu = 0.3, alpha = 1.2e-5, dT = 100 }) {
  const builder = newBuilder();
  addBlock(builder, linspace(a, b, nr), gradedBySize(0, length, (b - a) / nr, (b - a) / 2, 1.2), (u, v) => ({ r: u, z: v }));
  const mesh = finishMesh(builder);
  const T = Array.from(mesh.r, (r) => (dT * Math.log(b / r)) / Math.log(b / a));
  const fixed = new Map();
  for (let i = 0; i < mesh.r.length; i += 1) if (Math.abs(mesh.z[i]) < 1e-9) fixed.set(2 * i + 1, 0);
  const el = solveThermoelastic(mesh, { E, nu, alpha, Tref: 0, T, fixed });
  const at = (r) => {
    const p = locate(mesh, Math.min(Math.max(r, a + 1e-9), b - 1e-9), 1e-9);
    const [sr, sz, st] = el.stressAt(p.e, p.xi, p.eta);
    return { sr, sz, st };
  };
  const rel = (fe, ex) => Math.abs(fe - ex) / Math.abs(ex);
  const inner = at(a); const outer = at(b);
  const exIn = thickCylinderThermal({ a, b, E, nu, alpha, dT }, a);
  const exOut = thickCylinderThermal({ a, b, E, nu, alpha, dT }, b);
  // σr peak: sample across the wall.
  let feMin = 0; let exMin = 0;
  for (let i = 1; i < 100; i += 1) {
    const r = a + ((b - a) * i) / 100;
    feMin = Math.min(feMin, at(r).sr);
    exMin = Math.min(exMin, thickCylinderThermal({ a, b, E, nu, alpha, dT }, r).sr);
  }
  return {
    hoopInner: rel(inner.st, exIn.st), hoopOuter: rel(outer.st, exOut.st),
    axialInner: rel(inner.sz, exIn.sz), axialOuter: rel(outer.sz, exOut.sz),
    radialPeak: rel(feMin, exMin),
    values: { inner, outer, exIn, exOut, feMin, exMin },
    residual: el.residual,
  };
}

/** T4: thin cylinder, imposed θ0·e^(−m x), top: UZ = 0 on the whole face, UR = R α θ0 at mid-wall. */
export function benchT4({ rm = 1000, t = 10, m, E = 200000, nu = 0.3, alpha = 1.2e-5, theta0 = 100, nT = 4 }) {
  const shell = shellSkirt({ radius: rm, thickness: t, E, nu, alpha, theta0, m, profile: 'exp' });
  const length = Math.max(8 / shell.beta, 6 / m);
  const mesh = cylinder({ rm, t, height: length, nT, first: t / nT, max: Math.min(t, 0.25 / shell.beta), growth: 1.1 });
  const T = Array.from(mesh.z, (z) => theta0 * Math.exp(m * z));
  const fixed = new Map();
  for (let i = 0; i < mesh.r.length; i += 1) {
    if (Math.abs(mesh.z[i]) < 1e-9) {
      fixed.set(2 * i + 1, 0);
      if (Math.abs(mesh.r[i] - rm) < 1e-9) fixed.set(2 * i, rm * alpha * theta0);
    }
  }
  const el = solveThermoelastic(mesh, { E, nu, alpha, Tref: 0, T, fixed });
  const ref = rm * alpha * theta0;
  let wErr = 0;
  for (let i = 0; i <= 200; i += 1) {
    const x = Math.max((4 / shell.beta) * (i / 200), 1e-9);
    const p = locate(mesh, rm, -x);
    const ids = mesh.elements[p.e];
    const { N } = q8Shape(p.xi, p.eta);
    const w = ids.reduce((acc, id, k) => acc + N[k] * el.u[2 * id], 0);
    wErr = Math.max(wErr, Math.abs(w - shell.w(x)));
  }
  const lin = linearise(mesh, el, rm - t / 2, rm + t / 2, -t);
  const pm = locate(mesh, rm, -t);
  const hoopMid = el.stressAt(pm.e, pm.xi, pm.eta)[2];
  const shellHoop = shell.hoopMembrane(t);
  return {
    wError: wErr / ref,
    bending: { fe: lin.axial.bending, shell: shell.bendingStress(t), error: Math.abs(lin.axial.bending - shell.bendingStress(t)) / Math.abs(shell.bendingStress(t)) },
    hoop: { fe: hoopMid, shell: shellHoop, error: Math.abs(hoopMid - shellHoop) / Math.abs(shellHoop) },
    beta: shell.beta, m, residual: el.residual,
  };
}
