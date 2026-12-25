/**
 * The pipe with a tube on it as a solid: the trunnion (wall kept inside the tube) and the branch (open hole); cases/tee.mjs
 * has the shells. The tube's wall stands on the outside of the pipe, or of its pad. Half in y, whole in x. A tube
 * without a wall is a full round bar (the nozzle check's rigid attachment). `weldLeg` adds a fillet weld with equal legs round it; without it there is
 * no weld bead.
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
 * far off, a share of 0.55 radii; blend = the first step out from the rings, a share of the way to the grid; wall, pad, tube = elements through each.
 * Returns the cap's turns by load and, with `points`, each hot spot where the solid's own toe is and where the shells read,
 * and `surface`, both stresses there: 'load:place face:h' round the pipe, ':x' along it.
 * With `round`, also the outside's hot spot at every column of the mesh round the toe, for FA, ML, MC and MT, as
 * { angle (0 beside the tube, 90 along the pipe), across, along, shear } to the toe: `run` on the pipe or pad, `tube` on the tube, a
 * leg up it, from 0.4 and 1.0 of the tube's wall.
 */
export function solidTee(root, name, input, { L, E = 200000, nu, centred = false, points = false, round = false, mesh: options = {}, threads }) {
  const { side: n = 7, fine = 0.25, coarse = 1.1, blend: first = 0.2, wall = 2, pad = 1, tube = 2 } = options;
  const g = trunnionFeGeometry(input);
  const { Ro, Rm, T, ro, rt, tw } = g; const ri = g.solid ? ro : ro - tw; const leg = g.weld?.leg ?? 0; const tp = g.pad ? g.pad.thickness : 0; const Tp = T + tp;
  const width = g.pad ? g.pad.width : leg + 3 * T; const top = Ro + g.H;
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

  // Heights up the tube, as shares of its length: a weld's leg first, in the steps the weld is cut into.
  const share = (v) => v / (top - Rs); const CUTS = 4;
  const tubeRead = round && !g.solid ? [share(leg + 0.4 * tw), share(leg + tw)] : [];
  const up = [...(leg ? Array.from({ length: CUTS }, (_, i) => (share(leg) * i) / CUTS) : []), ...(tubeRead.length ? [share(leg), lerp(share(leg), tubeRead[0], 0.5), tubeRead[0], lerp(...tubeRead, 0.5)] : []), ...graded(tubeRead[1] ?? (leg ? share(leg) : 0), 1, { fine: share(fine * Math.min(Tp, 3 * (g.solid ? ro : tw))), coarse: 0.12 * coarse, growth: 1.5, at: 'start' })];
  /** The metal standing on the wall over a patch of its plan, (y, x). */
  const standing = (plan) => { for (let j = 0; j < up.length - 1; j += 1) both((u, v, w) => { const [y, x] = plan(u, v); return [x, y, lerp(Math.sqrt(Rs * Rs - y * y), top, lerp(up[j], up[j + 1], w))]; }); };

  if (!g.open) { // the wall inside the tube, and a full bar: a square core, then a blend to the bore, or to the bar's edge
    const c = 0.55 * ri; const flat = ([y, x]) => [Rs * Math.asin(y / Rs), x];
    const patch = (plan) => { onWall((u, v) => flat(plan(u, v)), true); if (g.solid) standing(plan); };
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) patch((u, v) => [(c * (i + u)) / n, (c * (j + v)) / n]);
    const square = (q) => (q <= n ? [c, (c * q) / n] : [(c * (m - q)) / n, c]);
    const cut = graded(0, 1, { fine: Math.min(0.3, (2 * fine * Tp) / (ri - c)), coarse: 0.34, growth: 1.6, at: 'end' });
    for (let k = 0; k < cut.length - 1; k += 1) for (let q = 0; q < m; q += 1) {
      patch((u, v) => { const p = phi(q + v); return mix(square(q + v), [ri * Math.cos(p), ri * Math.sin(p)], lerp(cut[k], cut[k + 1], u)); });
    }
  }
  const radii = layers(ri, ro, tube); // the tube, and the wall under it
  if (!g.solid) for (let k = 0; k < tube; k += 1) for (let q = 0; q < m; q += 1) {
    onWall((u, v) => foot(lerp(radii[k], radii[k + 1], u), phi(q + v)), true);
    standing((u, v) => { const r = lerp(radii[k], radii[k + 1], u); const p = phi(q + v); return [r * Math.cos(p), r * Math.sin(p)]; });
  }
  if (leg) { // the fillet: a triangle on both legs, cut into three quarters round its middle, each into four
    const onSurface = (p, a) => { const [t, x] = beyond(p, a * leg); return [x, Rs * Math.sin(t / Rs), Rs * Math.cos(t / Rs)]; };
    const onTube = (p, b) => { const y = ro * Math.cos(p); return [ro * Math.sin(p), y, lerp(Math.sqrt(Rs * Rs - y * y), top, share(leg) * b)]; };
    const point = (p, [a, b]) => { const [o, t] = [onSurface(p, 0), onTube(p, b)]; return onSurface(p, a).map((v, i) => v + t[i] - o[i]); };
    const middle = [1 / 3, 1 / 3]; const face = [0.5, 0.5]; const half = CUTS / 2;
    for (const [a, b, c, d] of [[[0, 0], [0.5, 0], middle, [0, 0.5]], [[0.5, 0], [1, 0], face, middle], [[0, 0.5], middle, face, [0, 1]]]) {
      for (let i = 0; i < half; i += 1) for (let j = 0; j < half; j += 1) for (let q = 0; q < m; q += 1) {
        both((u, v, w) => point(phi(q + v), mix(mix(a, b, (i + u) / half), mix(d, c, (i + u) / half), (j + w) / half)));
      }
    }
  }
  // Outward: rings with an edge on each read point and on the pad's edge, then a blend to a square, then a grid.
  const h = fine * Tp; const rings = leg ? Array.from({ length: CUTS + 1 }, (_, i) => (leg * i) / CUTS) : [0];
  for (const [a, b, small, large] of [[leg, leg + 0.4 * Tp, h, h], [leg + 0.4 * Tp, leg + Tp, h, 2 * h], [leg + Tp, width, 2 * h, 0.4 * Tp * coarse + h]]) rings.push(...graded(a, b, { fine: small, coarse: large, growth: 1.5, at: 'start' }).slice(1));
  if (width <= leg + Tp) throw new Error('The pad is narrower than the read distance.');
  for (let k = 0; k < rings.length - 1; k += 1) for (let q = 0; q < m; q += 1) onWall((u, v) => beyond(phi(q + v), lerp(rings[k], rings[k + 1], u)), true);
  const square = foot(ro, 0)[0] + width + Math.max(40, 1.2 * T);
  if (square > 0.8 * Math.PI * Rs) throw new Error('The rings reach too far round the pipe.');
  const edge = (q) => (q <= n ? [square, (square * q) / n] : [(square * (m - q)) / n, square]);
  const blend = graded(0, 1, { fine: first, coarse: 0.34, growth: 1.5, at: 'start' });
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
  const out = { elements: mesh.elements.length, cases: Object.fromEntries(['ML', 'MC', 'MT'].map((c) => [c, { cap: { rotation: turn(c) } }])), toe: {}, shellSpot: {}, surface: {} };
  if (!points) return out;
  if (round) {
    const columns = Array.from({ length: m + 1 }, (_, q) => phi(q));
    const extrapolate = (read) => { const [a, b] = read; return Object.fromEntries(Object.keys(a).map((k) => [k, hotSpot(a[k], b[k])])); };
    const run = (load) => columns.map((p) => {
      const f = foot(ro, p); const l = Math.hypot(...f); const [ns, nx] = f.map((v) => v / l); // across the toe, on the wall laid flat
      return { angle: (p * 180) / Math.PI, ...extrapolate([0.4 * Tp, Tp].map((d) => {
        const [t, x] = beyond(p, leg + d); const at = { x, angle: t / Rs, radius: Rs };
        const [h, along, s] = ['h', 'x', 's'].map((key) => pipeStress(mesh, solved[load], { ...at, key }));
        return { across: ns * ns * h + nx * nx * along + 2 * ns * nx * s, along: nx * nx * h + ns * ns * along - 2 * ns * nx * s, shear: (along - h) * ns * nx + s * (ns * ns - nx * nx) };
      })) };
    });
    const tubeSide = (load) => columns.map((p) => ({ angle: (p * 180) / Math.PI, ...extrapolate(tubeRead.map((height) => {
      const [x, y] = [ro * Math.sin(p), ro * Math.cos(p)]; const id = mesh.find([x, y, lerp(Math.sqrt(Rs * Rs - y * y), top, height)]);
      if (!id) throw new Error('A read point on the tube has no node.');
      const s = solved[load].stress(id); const [c, d] = [Math.cos(p), Math.sin(p)]; // round the tube: (c, -d) in (x, y)
      return { across: s[2], along: c * c * s[0] + d * d * s[1] - 2 * c * d * s[3], shear: c * s[5] - d * s[4] };
    })) }));
    const loads = ['FA', 'ML', 'MC', 'MT'];
    out.round = { run: Object.fromEntries(loads.map((load) => [load, run(load)])), ...(tubeRead.length ? { tube: Object.fromEntries(loads.map((load) => [load, tubeSide(load)])) } : {}) };
  }
  const through = [...inner.slice(0, -1), ...pipe, ...outer.slice(1)];
  /** The hot spot at the solid's own toe. place A: along the pipe; D: beside the tube. By symmetry C, at y < 0, has D's stress under FA. */
  const atToe = (load, place, radius, key) => hotSpot(...[0.4 * Tp, Tp].map((d) => { const [t, x] = beyond(place === 'A' ? Math.PI / 2 : 0, leg + d); return pipeStress(mesh, solved[load], { x: place === 'A' ? -x : x, angle: t / Rs, radius, key }); }));
  const sides = [['u', through.at(-1)], ['l', through[0]]];
  for (const [load, place] of [['FA', 'A'], ['FA', 'D'], ['ML', 'A'], ['MC', 'D']]) for (const [face, radius] of sides) for (const key of ['h', 'x']) out.surface[`${load}:${place}${face}:${key}`] = atToe(load, place, radius, key);
  for (const [load, place, key] of SPOTS) for (const [face, radius] of sides) {
    const id = `${load}:${place}${face}`;
    out.toe[id] = atToe(load, place === 'A' ? 'A' : 'D', radius, key);
    if (leg || g.solid) continue;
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
