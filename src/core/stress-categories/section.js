/**
 * A section through a wall (roadmap 1.2): its membrane and bending stress, from shell section forces, from the stresses
 * at the two surfaces of a shell, or from the stresses across a solid wall. Pure; no DOM. Units: mm, N, MPa.
 *
 * Shell sections hold three in-plane components, in one order: around the shell, along it, shear. For section forces
 * N (N/mm) and moments M (N·mm per mm) on a wall t:
 *   membrane = N / t,  bending = 6·M / t²,  outside = membrane + bending,  inside = membrane − bending.
 * Solid (axisymmetric) sections hold [σr, σz, σθ, τrz] and are linearised across the wall:
 *   membrane = (1/t)·∫σ dr,  bending = (6/t²)·∫σ·(r − rm) dr.
 * The stress intensity is Tresca's, the largest difference of two principal stresses; for a shell the third is 0.
 * These are sections at the junction, not IIW hot spots: nothing here is extrapolated from read points off the weld.
 */

/** Tresca stress intensity of an in-plane stress state, the third principal stress 0. */
export function planeIntensity([a, b, shear]) {
  const c = (a + b) / 2;
  const r = Math.hypot((a - b) / 2, shear);
  return Math.max(2 * r, Math.abs(c + r), Math.abs(c - r));
}

/** Tresca stress intensity of an axisymmetric state [σr, σz, σθ, τrz]. */
export function axisymmetricIntensity([sr, sz, st, trz]) {
  const c = (sr + sz) / 2;
  const r = Math.hypot((sr - sz) / 2, trz);
  const p = [c + r, c - r, st];
  return Math.max(...p) - Math.min(...p);
}

const finite = (list, words) => {
  if (!Array.isArray(list) || list.length !== 3 || !list.every(Number.isFinite)) throw new RangeError(`${words}: three finite numbers are needed (around, along, shear)`);
};

/** A shell section from its forces and moments per unit length: N and M are [around, along, shear]. */
export function sectionFromForces({ N, M, t }) {
  finite(N, 'N');
  finite(M, 'M');
  if (!(t > 0)) throw new RangeError('A section needs a wall thickness above zero');
  const membrane = N.map((n) => n / t);
  const bending = M.map((m) => (6 * m) / (t * t));
  const outside = membrane.map((v, i) => v + bending[i]);
  const inside = membrane.map((v, i) => v - bending[i]);
  const [so, si] = [planeIntensity(outside), planeIntensity(inside)];
  return Object.freeze({
    t, N: Object.freeze([...N]), M: Object.freeze([...M]), membrane, bending, outside, inside,
    membraneIntensity: planeIntensity(membrane), surfaceIntensity: Math.max(so, si), surface: so >= si ? 'outside' : 'inside',
  });
}

/** The same section from the stresses at a shell's outside and inside surface (a shell's stress is linear through its wall). */
export function sectionFromSurfaces({ outside, inside, t }) {
  finite(outside, 'outside');
  finite(inside, 'inside');
  return sectionFromForces({
    N: outside.map((v, i) => ((v + inside[i]) / 2) * t),
    M: outside.map((v, i) => (((v - inside[i]) / 2) * t * t) / 6),
    t,
  });
}

/** A section with a membrane stress added (a pressure's thin-shell stress, which the shell FE does not carry). */
export function withMembrane(section, stress) {
  finite(stress, 'stress');
  return sectionFromForces({ N: section.N.map((n, i) => n + stress[i] * section.t), M: [...section.M], t: section.t });
}

/**
 * Linearises the stress across a solid axisymmetric wall. stresses: [σr, σz, σθ, τrz] at an odd number of points spread
 * evenly from r0 (inside) to r1 (outside); the integrals by Simpson's rule. The shear is taken as membrane only.
 */
export function lineariseWall(stresses, { r0, r1 }) {
  const n = stresses.length;
  if (n < 3 || n % 2 === 0) throw new RangeError('Linearising needs an odd number of points, three or more');
  if (!(r1 > r0)) throw new RangeError('The outside radius must be larger than the inside radius');
  const t = r1 - r0;
  const h = t / (n - 1);
  const integral = (f) => {
    let sum = f(0) + f(n - 1);
    for (let i = 1; i < n - 1; i += 1) sum += (i % 2 ? 4 : 2) * f(i);
    return (sum * h) / 3;
  };
  const membrane = [0, 1, 2, 3].map((c) => integral((i) => stresses[i][c]) / t);
  const bending = [0, 1, 2].map((c) => (6 / (t * t)) * integral((i) => stresses[i][c] * (i * h - t / 2)));
  bending.push(0);
  const outside = membrane.map((v, i) => v + bending[i]);
  const inside = membrane.map((v, i) => v - bending[i]);
  const [so, si] = [axisymmetricIntensity(outside), axisymmetricIntensity(inside)];
  return Object.freeze({
    t, membrane, bending, outside, inside,
    membraneIntensity: axisymmetricIntensity(membrane), surfaceIntensity: Math.max(so, si), surface: so >= si ? 'outside' : 'inside',
  });
}
