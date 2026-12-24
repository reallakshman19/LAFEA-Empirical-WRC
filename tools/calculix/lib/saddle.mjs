/**
 * Mesh for a round part on a pipe, in quadratic shells: the pipe (x along it, z up at the part), and on it a tube
 * whose axis is z, a plug, or an open hole. Its own construction, written from the geometry alone:
 *  - the weld line is the true meeting of the two mid-surfaces: s = Rm·asin(r·cos φ / Rm), x = r·sin φ, s along the arc;
 *  - around it, bands of elements at set offsets (so thickness changes and read points fall on element edges), then a
 *    blend to a square on the unrolled pipe, then a graded grid over the rest of the pipe;
 *  - inside it, circles shrinking to a point (none when the hole is open).
 */
import { ShellMesh, graded } from './shell-mesh.mjs';

const lerp = (a, b, t) => a + (b - a) * t;
const lerp2 = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];

/**
 * spec: { Rm, L, r (weld-line radius on the tube's mid-surface), flat (true: the weld line is a circle on the unrolled
 * pipe), offsets: [{ to, set }] thickness bands out from the weld line, inside: set name or null, fine, tubeTop (z of the
 * tube's end; null: no tube), pair: two equal parts in a row along the pipe, their squares side by side, the row's middle at
 * L/2, square: the square's half width (default by the part's size) }. mesh: { n elements per quarter-side pair, ... }.
 */
export function saddleMesh(spec, { side = 6, growth = 1.45, coarse = 0.5, inner = 4, tubeCoarse = 0.5 } = {}) {
  const { Rm, L, r, flat = false, offsets, inside, fine, tubeTop = null, pair = false } = spec;
  const mesh = new ShellMesh();
  const m = 8 * side; // elements round the weld line
  const weld = (phi, k = 1) => (flat ? [k * r * Math.cos(phi), k * r * Math.sin(phi)] : [Rm * Math.asin((k * r * Math.cos(phi)) / Rm), k * r * Math.sin(phi)]);
  const reach = offsets.at(-1).to;
  const edge = weld(0)[0];
  const half = spec.square ?? Math.min(Math.max(2.2 * edge, 1.6 * (edge + reach)), 0.8 * Math.PI * Rm);
  const centres = pair ? [L / 2 - half, L / 2 + half] : [L / 2]; const [xc] = centres;
  if (!(half > 1.05 * (edge + reach)) || !(half * centres.length < 0.45 * L)) throw new Error('The square round the part does not fit the pipe.');
  // The square's edge at angle φ (φ from +s towards +x), with corners at element edges: m is a multiple of 8.
  const square = (phi) => {
    // Even steps along each side: tan spaced, so the square's nodes match the grid outside it.
    const quarter = Math.round(phi / (Math.PI / 2));
    const local = phi - (quarter * Math.PI) / 2;
    const run = half * (local / (Math.PI / 4));
    return [[half, run], [-run, half], [-half, -run], [run, -half]][((quarter % 4) + 4) % 4];
  };
  // φ of element edge q (q may be fractional): even angles; the weld line and the square share it.
  const phiOf = (q) => (2 * Math.PI * q) / m;
  const outward = (phi) => { const [s, x] = weld(phi); const h = Math.hypot(s, x); return [s / h, x / h]; };
  const at = ([s, x], xm = xc) => [xm + x, Rm * Math.sin(s / Rm), Rm * Math.cos(s / Rm)];
  const offsetPoint = (phi, d) => { const w = weld(phi); const u = outward(phi); return [w[0] + d * u[0], w[1] + d * u[1]]; };

  centres.forEach((xm, of) => {
    // Bands at set offsets.
    let from = 0;
    for (const { to, set, coarse: bandCoarse } of offsets) {
      const ds = graded(from, to, { fine, coarse: bandCoarse ?? 2 * fine, growth });
      for (let k = 0; k < ds.length - 1; k += 1) for (let q = 0; q < m; q += 1) {
        mesh.quad((u, v) => at(offsetPoint(phiOf(q + v), lerp(ds[k], ds[k + 1], u)), xm), set, { band: 'ring', k, q, of });
      }
      from = to;
    }
    // The blend to the square: steps growing from the last band's.
    const span = half - edge - reach;
    const steps = graded(0, 1, { fine: Math.min(0.34, (2 * fine) / span), coarse: 0.34, growth, at: 'start' });
    for (let k = 0; k < steps.length - 1; k += 1) for (let q = 0; q < m; q += 1) {
      mesh.quad((u, v) => { const phi = phiOf(q + v); return at(lerp2(offsetPoint(phi, reach), square(phi), lerp(steps[k], steps[k + 1], u)), xm); }, 'PIPE', { band: 'blend' });
    }
    // Inside the weld line.
    if (inside) {
      for (let k = 0; k < inner; k += 1) for (let q = 0; q < m; q += 1) {
        mesh.quad((u, v) => at(weld(phiOf(q + (k === 0 && u === 0 ? 0 : v)), (k + u) / inner), xm), inside, { band: 'inside', k });
      }
    }
  });
  // The rest of the pipe: a grid that shares the square's nodes (side × 2 elements per side).
  const n = 2 * side;
  const h0 = (2 * half) / n;
  const far = { fine: h0 * growth, coarse: Math.max(h0, coarse * Rm), growth };
  const patch = Array.from({ length: n + 1 }, (_, i) => -half + i * h0);
  const seam = Math.PI * Rm;
  const right = graded(half, seam, { ...far, at: 'start' });
  const ss = [...right.map((v) => -v).reverse().slice(0, -1), ...patch, ...right.slice(1)];
  const xr = graded(half * centres.length, L / 2, { ...far, at: 'start' });
  const row = pair ? [...patch.map((v) => v - half), ...patch.slice(1).map((v) => v + half)] : patch;
  const xs = [...xr.map((v) => -v).reverse().slice(0, -1), ...row, ...xr.slice(1)];
  for (let i = 0; i < ss.length - 1; i += 1) for (let j = 0; j < xs.length - 1; j += 1) {
    if (Math.abs(ss[i] + ss[i + 1]) / 2 < half && Math.abs(xs[j] + xs[j + 1]) / 2 < half * centres.length) continue;
    mesh.quad((u, v) => at([lerp(ss[i], ss[i + 1], u), lerp(xs[j], xs[j + 1], v)], L / 2), 'PIPE', { band: 'grid', i, j });
  }
  // The tube: from the weld line up to its end.
  if (tubeTop !== null) {
    centres.forEach((xm, of) => {
      const foot = (phi) => at(weld(phi), xm);
      const height = tubeTop - Rm;
      const levels = graded(0, 1, { fine: fine / height, coarse: Math.min(0.2, (tubeCoarse * r) / height), growth, at: 'start' });
      for (let j = 0; j < levels.length - 1; j += 1) for (let q = 0; q < m; q += 1) {
        mesh.quad((u, v) => { const p = foot(phiOf(q + u)); return [p[0], p[1], lerp(p[2], tubeTop, lerp(levels[j], levels[j + 1], v))]; }, 'TUBE', { band: 'tube', j });
      }
      mesh.nodeSet(of ? 'CAP2' : 'CAP', (p) => Math.abs(p[2] - tubeTop) < 1e-6 && Math.hypot(p[0] - xm, p[1]) < 1.01 * r);
    });
  }
  mesh.nodeSet('END0', (p) => Math.abs(p[0]) < 1e-6);
  mesh.nodeSet('ENDL', (p) => Math.abs(p[0] - L) < 1e-6);
  return { mesh, m, xc, centres, half, weld, outward, offsetPoint, at };
}
