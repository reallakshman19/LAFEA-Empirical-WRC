/**
 * The pipe's linear buckling under external pressure by shell FE (src/app/extpressure/extpressure-fe.js) against the
 * benchmarks set in docs/EXTERNAL-PRESSURE.md before the first run (2026-12-20), with their tolerances unchanged:
 *  B1 long pipe (Rm/t 50, L 40·Rm) against Bresse, 3 %, n = 2;
 *  B2 Rm/t 100, L = Rm, B3 Rm/t 50, L = 2·Rm, against Donnell's equation, 5 %, n within 1;
 *  B4 as B2 with the end thrust (hydrostatic), against Donnell with it, 5 %, n within 1;
 *  B5 B3 on the coarse and the fine mesh, within 3 % of each other;
 *  B6 B1 with the geometric stiffness alone (no follower load) against 4D/Rm³, 3 %.
 * Also: one half-wave along in every case; the static step's hoop stress at mid-length within 1 % of p·Rm/t; energy
 * equal to work; the mode's Rayleigh quotient equal to λ; the closed ends' thrust p·π·Rm² on the whole ring; the
 * buckled shape a smooth wave of its own number of lobes round the pipe and half-waves along it; one lobe tied round (cyclic) against the whole ring on the
 * same lines per lobe (1 %); the lobe search finding n = 5 on B3 from a start of 9 lobes.
 *
 * EXT_PRESSURE_QUICK=1 (the falsifiers): B1, B3, B4 and B6 on the coarse mesh, the search, no whole ring; same
 * tolerances. About 25 s; the full run about 90 s.
 */
import assert from 'node:assert/strict';
import { bressePressure, donnellPressure, flexuralRigidity } from '../src/app/extpressure/extpressure-theory.js';
import { extPressureFeSpec, findBucklingPressure, solveExtPressureFe } from '../src/app/extpressure/extpressure-fe.js';
import { DEFAULT_EXT_PRESSURE_CASE, runExtPressureCase } from '../src/app/extpressure/extpressure-case.js';

const QUICK = process.env.EXT_PRESSURE_QUICK === '1';
const FINE = QUICK ? 0 : 1;
const E = 200000;
const nu = 0.3;
const t = 10;
const caseOf = (rmt, lr, endLoad = false) => {
  const Rm = rmt * t;
  return { spec: extPressureFeSpec({ OD: 2 * Rm + t, t, L: lr * Rm, endLoad }), theory: { Rm, t, L: lr * Rm, E, nu, endLoad } };
};
const within = (a, b, tol, what) => assert.ok(Math.abs(a / b - 1) <= tol, `${what}: ${a.toFixed(4)} against ${b.toFixed(4)} (${((a / b - 1) * 100).toFixed(2)} %, limit ${tol * 100} %)`);
const lines = [];
function common(name, r) {
  assert.equal(r.halfWaves, 1, `${name}: one half-wave along`);
  within(r.checks.hoopStressMid, r.checks.hoopStressTheory, 0.01, `${name}: hoop stress before buckling`);
  assert.ok(r.checks.energyError < 1e-8, `${name}: energy equals work (${r.checks.energyError})`);
  if (r.geometry.endLoad) within(r.checks.endThrust, r.checks.endThrustTheory, 1e-9, `${name}: the closed ends' thrust on the whole ring`);
  // The shape that is drawn: round the pipe one wave of the lobes read, along it half a sine, and nothing else.
  const k = r.mode.ring.length;
  const span = r.model === 'ring' ? 2 * Math.PI : (2 * Math.PI) / r.modelLobes;
  let [c, s, all] = [0, 0, 0];
  r.mode.ring.forEach((w, i) => { const th = (span * i) / k; c += w * Math.cos(r.lobes * th); s += w * Math.sin(r.lobes * th); all += w * w; });
  const round = ((c * c + s * s) * 2) / (k * all);
  assert.ok(round > 0.99, `${name}: the shape round the pipe is a wave of ${r.lobes} lobes (${(round * 100).toFixed(1)} % of it)`);
  const top = Math.max(...r.mode.along.map(Math.abs));
  const jumps = r.mode.along.slice(1).filter((w, i) => Math.abs(w - r.mode.along[i]) > 0.5 * top).length;
  assert.equal(jumps, 0, `${name}: the shape along the pipe has no jumps`);
  assert.ok(r.checks.rayleighError < 1e-6, `${name}: Rayleigh quotient equals λ (${r.checks.rayleighError})`);
}

// The theory, against Donnell's equation written in wavenumbers (kx = π/L along, kθ = n/Rm round), directly from
// D∇⁸w + (E·t/Rm²)·∂⁴w/∂x⁴ + ∇⁴(Nθ·∂²w/Rm²∂θ² + Nx·∂²w/∂x²) = 0 with Nθ = −p·Rm and, closed ends, Nx = −p·Rm/2.
{
  const donnellWave = (n, { Rm, t: tt, L, endLoad }) => {
    const kx = Math.PI / L; const kt = n / Rm; const k2 = kx * kx + kt * kt;
    const D = (E * tt ** 3) / (12 * (1 - nu * nu));
    return (D * k2 ** 4 + ((E * tt) / Rm ** 2) * kx ** 4) / (Rm * (kt * kt + (endLoad ? (kx * kx) / 2 : 0)) * k2 * k2);
  };
  for (const [rmt, lr, endLoad] of [[100, 1, false], [100, 1, true], [50, 2, false], [50, 40, true]]) {
    const { theory } = caseOf(rmt, lr, endLoad);
    const d = donnellPressure(theory);
    let best = Infinity;
    for (let n = 2; n <= 200; n += 1) best = Math.min(best, donnellWave(n, theory));
    within(d.p, best, 1e-12, `Donnell's equation, Rm/t ${rmt}, L/Rm ${lr}${endLoad ? ', closed ends' : ''}`);
  }
  within(bressePressure({ Rm: 500, t, E, nu }), (E * t ** 3) / (4 * (1 - nu * nu) * 500 ** 3), 1e-12, 'Bresse: E·t³ / 4(1 − ν²)Rm³');
}

// B1: the long pipe against Bresse.
{
  const { spec, theory } = caseOf(50, 40);
  const r = findBucklingPressure(spec, { level: FINE });
  common('B1', r);
  within(r.pressure, bressePressure(theory), 0.03, 'B1 against Bresse');
  assert.equal(r.lobes, 2, 'B1: two lobes');
  lines.push(`B1 ${r.pressure.toFixed(4)} / Bresse ${bressePressure(theory).toFixed(4)}`);
  // B6: the geometric stiffness alone gives the constant-direction ring result.
  const g = solveExtPressureFe(spec, { level: FINE, lobes: 2, stiffness: 'geometric' });
  within(g.pressure, (4 * flexuralRigidity(E, t, nu)) / theory.Rm ** 3, 0.03, 'B6 geometric stiffness alone against 4D/Rm³');
  lines.push(`B6 ${g.pressure.toFixed(4)}`);
}

// B2 to B4: against Donnell's equation.
const benches = QUICK ? [['B3', 50, 2, false], ['B4', 100, 1, true]] : [['B2', 100, 1, false], ['B3', 50, 2, false], ['B4', 100, 1, true]];
for (const [name, rmt, lr, endLoad] of benches) {
  const { spec, theory } = caseOf(rmt, lr, endLoad);
  const d = donnellPressure(theory);
  const r = findBucklingPressure(spec, { level: FINE });
  common(name, r);
  within(r.pressure, d.p, 0.05, `${name} against Donnell`);
  assert.ok(Math.abs(r.lobes - d.n) <= 1, `${name}: n ${r.lobes} against Donnell's ${d.n}`);
  assert.ok(r.tried.some((x) => x.lobes === r.lobes - 1) && r.tried.some((x) => x.lobes === r.lobes + 1), `${name}: both neighbours of the lowest were solved`);
  lines.push(`${name} ${r.pressure.toFixed(4)} / Donnell ${d.p.toFixed(4)}, n ${r.lobes}/${d.n}`);
  if (name === 'B3' && !QUICK) {
    // B5: the coarse mesh against the fine.
    const coarse = findBucklingPressure(spec, { level: 0 });
    within(coarse.pressure, r.pressure, 0.03, 'B5 coarse against fine');
    lines.push(`B5 coarse ${coarse.pressure.toFixed(4)}`);
    // One lobe tied round against the whole ring on the same lines per lobe.
    const lobe = solveExtPressureFe(spec, { level: 0, lobes: 5 });
    const ring = solveExtPressureFe(spec, { level: 0, lobes: 5, ring: true });
    within(lobe.pressure, ring.pressure, 0.01, 'one lobe tied round against the whole ring');
    assert.equal(ring.lobes, 5, 'the whole ring buckles into 5 lobes');
  }
}

// The search walks to the lowest from a poor start.
{
  const { spec } = caseOf(50, 2);
  const r = findBucklingPressure(spec, { level: 0, startLobes: 9 });
  assert.equal(r.lobes, 5, `the search from 9 lobes ends at 5 (it ended at ${r.lobes})`);
}

// The case: the wall less mill tolerance and corrosion; blank inputs stop it with a reason.
{
  const r = runExtPressureCase({ ...DEFAULT_EXT_PRESSURE_CASE, pipe: { outsideDiameter: 610, wall: 8, millTolerance: 12.5, corrosionAllowance: 1 } });
  assert.ok(Math.abs(r.spec.t - (8 * 0.875 - 1)) < 1e-12, 'the wall used is nominal less mill tolerance and corrosion');
  assert.ok(Math.abs(r.spec.Rm - (610 - r.spec.t) / 2) < 1e-12, 'the mean radius');
  const blank = runExtPressureCase({ ...DEFAULT_EXT_PRESSURE_CASE, rings: { spacing: '', endLoad: true } });
  assert.equal(blank.ok, false, 'no length between the rings: not calculated');
}

console.log(`wrc-ext-pressure-fe-check${QUICK ? ' (quick)' : ''}: ${lines.join('; ')}. PASS`);
