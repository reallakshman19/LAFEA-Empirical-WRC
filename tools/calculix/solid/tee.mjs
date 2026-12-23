/**
 * The pipe with a tube on it as a solid: the trunnion (wall kept inside the tube) and the branch (open hole); cases/tee.mjs
 * has the shells. The tube's wall stands on the outside of the pipe, or of its pad. No weld bead. Half in y, whole in x.
 * `centred`: half the pad on each side of the pipe wall, as one shell of both thicknesses has it.
 */
import { trunnionFeGeometry } from '../../../src/app/trunnion/trunnion-fe.js';
import { graded } from '../lib/shell-mesh.mjs';
import { Bricks, hotSpot, layers, lerp, pipeStress, solveRigidFaces } from './bricks.mjs';

/** Hot spots: load, place round the tube (A: x < 0; D: beside it, y > 0), stress along (x) or round the pipe (h). */
const SPOTS = [['FA', 'C', 'h'], ['ML', 'A', 'x'], ['MC', 'D', 'h']];
const DOF = { FA: [2, 1000], ML: [4, 1e6], MC: [3, 1e6], MT: [5, 1e6] };

/**
 * mesh: side = elements on an eighth of the tube's round; fine = the size at the tube, a share of the wall; coarse = the size
 * far off, a share of 0.55 radii; wall, pad, tube = elements through each.
 * Returns the cap's turns by load and, with `points`, each hot spot where the solid's own toe is and where the shells read.
 */
export function solidTee(root, name, input, { L, E = 200000, nu, centred = false, points = false, mesh: options = {}, threads }) {
  const { side: n = 7, fine = 0.25, coarse = 1.1, wall = 2, pad = 1, tube = 2 } = options;
  const g = trunnionFeGeometry(input);
  if (g.solid) throw new Error('Only hollow tubes are built here.');
  const { Ro, Rm, T, ro, rt, tw } = g; const ri = ro - tw; const tp = g.pad ? g.pad.thickness : 0; const Tp = T + tp;
  const width = g.pad ? g.pad.width : 3 * T; const top = Ro + g.H;
  const pipe = layers(Ro - T, Ro, wall);
  const outer = tp ? layers(Ro, Ro + (centred ? tp / 2 : tp), pad) : [];
  const inner = tp && centred ? layers(Ro - T - tp / 2, Ro - T, pad) : [];
  const Rs = tp ? outer.at(-1) : Ro;
  const mesh = new Bricks(); const m = 2 * n;
  /** Both halves along the pipe from the one that is described. */
  const both = (map) => { mesh.brick(map); mesh.brick((u, v, w) => { const [x, y, z] = map(u, v, w); return [-x, y, z]; }); };
  // The surface is laid out flat: s round the outside from the top, x along. phi 0: beside the tube; 90°: along the pipe.
  const onWall = (flat, padded) => {
    for (const radii of padded ? [pipe, outer, inner] : [pipe]) for (let k = 0; k < radii.length - 1; k += 1) {
      both((u, v, w) => { const [s, x] = flat(u, v); const R = lerp(radii[k], radii[k + 1], w); return [x, R * Math.sin(s / Rs), R * Math.cos(s / Rs)]; });
    }
  };
  const phi = (q) => ((Math.PI / 2) * q) / m;
  const foot = (r, p) => [Rs * Math.asin((r * Math.cos(p)) / Rs), r * Math.sin(p)];
  const beyond = (p, d) => { const f = foot(ro, p); const h = Math.hypot(...f); return f.map((v) => v + (d * v) / h); };
  const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

  if (!g.open) { // the wall inside the tube: a square core, then a blend to the bore
    const c = 0.55 * ri; const flat = ([y, x]) => [Rs * Math.asin(y / Rs), x];
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) onWall((u, v) => flat([(c * (i + u)) / n, (c * (j + v)) / n]), true);
    const square = (q) => (q <= n ? [c, (c * q) / n] : [(c * (m - q)) / n, c]);
    const cut = graded(0, 1, { fine: Math.min(0.3, (2 * fine * Tp) / (ri - c)), coarse: 0.34, growth: 1.6, at: 'end' });
    for (let k = 0; k < cut.length - 1; k += 1) for (let q = 0; q < m; q += 1) {
      onWall((u, v) => { const p = phi(q + v); return flat(mix(square(q + v), [ri * Math.cos(p), ri * Math.sin(p)], lerp(cut[k], cut[k + 1], u))); }, true);
    }
  }
  const radii = layers(ri, ro, tube); // the tube, and the wall under it
  const up = graded(0, 1, { fine: (fine * Math.min(Tp, 3 * tw)) / (top - Rs), coarse: 0.12 * coarse, growth: 1.5, at: 'start' });
  for (let k = 0; k < tube; k += 1) for (let q = 0; q < m; q += 1) {
    onWall((u, v) => foot(lerp(radii[k], radii[k + 1], u), phi(q + v)), true);
    for (let j = 0; j < up.length - 1; j += 1) both((u, v, w) => {
      const r = lerp(radii[k], radii[k + 1], u); const p = phi(q + v); const y = r * Math.cos(p);
      return [r * Math.sin(p), y, lerp(Math.sqrt(Rs * Rs - y * y), top, lerp(up[j], up[j + 1], w))];
    });
  }
  // Outward: rings with an edge on each read point and on the pad's edge, then a blend to a square, then a grid.
  const h = fine * Tp; const rings = [0];
  for (const [a, b, small, large] of [[0, 0.4 * Tp, h, h], [0.4 * Tp, Tp, h, 2 * h], [Tp, width, 2 * h, 0.4 * Tp * coarse + h]]) rings.push(...graded(a, b, { fine: small, coarse: large, growth: 1.5, at: 'start' }).slice(1));
  if (width <= Tp) throw new Error('The pad is narrower than the read distance.');
  for (let k = 0; k < rings.length - 1; k += 1) for (let q = 0; q < m; q += 1) onWall((u, v) => beyond(phi(q + v), lerp(rings[k], rings[k + 1], u)), true);
  const square = foot(ro, 0)[0] + width + Math.max(40, 1.2 * T);
  if (square > 0.8 * Math.PI * Rs) throw new Error('The rings reach too far round the pipe.');
  const edge = (q) => (q <= n ? [square, (square * q) / n] : [(square * (m - q)) / n, square]);
  const blend = graded(0, 1, { fine: 0.2, coarse: 0.34, growth: 1.5, at: 'start' });
  for (let k = 0; k < blend.length - 1; k += 1) for (let q = 0; q < m; q += 1) onWall((u, v) => mix(beyond(phi(q + v), width), edge(q + v), lerp(blend[k], blend[k + 1], u)), false);
  const line = (end) => [...Array.from({ length: n }, (_, i) => (square * i) / n), ...graded(square, end, { fine: (1.3 * square) / n, coarse: Math.max(square / n, 0.55 * Rm * coarse), growth: 1.5, at: 'start' })];
  const ss = line(Math.PI * Rs); const xs = line(L / 2);
  for (let i = 0; i < ss.length - 1; i += 1) for (let j = 0; j < xs.length - 1; j += 1) if (i >= n || j >= n) onWall((u, v) => [lerp(ss[i], ss[i + 1], u), lerp(xs[j], xs[j + 1], v)], false);

  const near = (a, b) => Math.abs(a - b) < 1e-5; const one = g.runEnds === 'one';
  const end = (x) => mesh.where((q) => near(q[0], x)); const cut = mesh.where((q) => near(q[1], 0));
  const clamp = [...end(-L / 2), ...(one ? [] : end(L / 2))].flatMap((id) => [[id, 1], [id, 2], [id, 3]]);
  const faces = [{ nodes: mesh.where((q) => near(q[2], top)), about: [0, 0, top] }, ...(one ? [{ nodes: end(L / 2), about: [L / 2, 0, 0] }] : [])];
  const pick = (names) => Object.fromEntries(names.map((c) => [c, DOF[c]]));
  const solved = {
    ...solveRigidFaces(root, `${name}-even`, mesh, { E, nu, held: [...clamp, ...cut.map((id) => [id, 2])], faces, dofs: [0, 2, 4], loads: pick(['FA', 'ML']), threads }),
    ...solveRigidFaces(root, `${name}-odd`, mesh, { E, nu, held: [...clamp, ...cut.flatMap((id) => [[id, 1], [id, 3]])], faces, dofs: [1, 3, 5], loads: pick(['MC', 'MT']), threads }),
  };
  const turn = (c) => [3, 4, 5].map((d) => solved[c].movement[d] ?? 0);
  const out = { elements: mesh.elements.length, cases: Object.fromEntries(['ML', 'MC', 'MT'].map((c) => [c, { cap: { rotation: turn(c) } }])), toe: {}, shellSpot: {} };
  if (!points) return out;
  const through = [...inner.slice(0, -1), ...pipe, ...outer.slice(1)];
  for (const [load, place, key] of SPOTS) for (const [face, radius] of [['u', through.at(-1)], ['l', through[0]]]) {
    // By symmetry C, at y < 0, has D's stress under FA.
    const own = (d) => { const [s, x] = beyond(place === 'A' ? Math.PI / 2 : 0, d); return pipeStress(mesh, solved[load], { x: place === 'A' ? -x : x, angle: s / Rs, radius, key }); };
    const id = `${load}:${place}${face}`;
    out.toe[id] = hotSpot(own(0.4 * Tp), own(Tp));
    if (place === 'A') { out.shellSpot[id] = out.toe[id]; continue; }
    // The shells' toe is laid out on the mid-surface: a line through the nodes at x = 0 gives the stress there.
    const line2 = mesh.where((q) => near(q[0], 0) && near(Math.hypot(q[1], q[2]), radius)).map((node) => Math.atan2(mesh.nodes[node - 1][1], mesh.nodes[node - 1][2])).sort((a, b) => a - b);
    const at = (d) => {
      const angle = (Rm * Math.asin(rt / Rm) + (ro - rt) + d) / Rm; const k = line2.findIndex((a) => a > angle);
      const [a, b] = [line2[k - 1], line2[k]].map((v) => [v, pipeStress(mesh, solved[load], { x: 0, angle: v, radius, key })]);
      return lerp(a[1], b[1], (angle - a[0]) / (b[0] - a[0]));
    };
    out.shellSpot[id] = hotSpot(at(0.4 * Tp), at(Tp));
  }
  return out;
}
