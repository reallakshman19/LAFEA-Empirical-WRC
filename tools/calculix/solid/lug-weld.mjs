/**
 * A rectangular lug on a pipe with a fillet weld all round it, as a solid: a block standing on the outside of the pipe and the weld's
 * equal legs on both. lug.mjs has the block without a weld. Half in y, whole in x. The columns of the mesh run round the block's outline,
 * whose corners have a small radius, so the weld's toe is a rectangle with round corners.
 */
import { graded } from '../lib/shell-mesh.mjs';
import { Bricks, hotSpot, layers, lerp, pipeStress, solveRigidFaces } from './bricks.mjs';

const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const LOADS = { FA: [2, 1000], FL: [0, 1000], FC: [1, 1000], ML: [4, 1e6], MC: [3, 1e6], MT: [5, 1e6] };

/**
 * input: { Rm, T, halfRound (on the mean surface, as the app's shells have it), halfAlong, leg, corner (the block's corner radius), height, L }.
 * mesh: fine (the size at the toe, a share of the wall), wall (elements through it), side (the size along the sides, a share of the wall),
 * turn (elements round a corner), coarse (far off, a share of 0.55 radii).
 * Returns, per unit load, the outside's hot spot at every column from the middle of the long side (along the pipe) round the corner to the middle of the other, as
 * { at: [round, along] of the toe from the lug's middle, normal, across, along, shear } to the toe: `run` on the pipe from 0.4 and 1.0 of its wall, `lug` up the
 * block from 0.4 and 1.0 of its own smaller width.
 * pad: { width, thickness }: a plate of that thickness on the pipe, one piece with it, reaching `width` past the weld's toe all round; the lug stands on it, `run` is then read on the
 * pad over both thicknesses, and `edge` on the pipe past the pad's edge.
 */
export function solidWeldedLug(root, name, { Rm, T, halfRound, halfAlong, leg, corner, height, L, pad = null }, { E = 200000, nu, mesh: options = {}, threads } = {}) {
  const { fine = 0.25, wall = 2, side = 0.8, turn = 4, coarse = 1 } = options;
  const tp = pad?.thickness ?? 0; const Tp = T + tp; const Ro = Rm + T / 2 + tp; const top = Ro + height; const a = (Ro - tp) * Math.sin(halfRound / Rm); const b = halfAlong; const rc = corner;
  const lugWall = 2 * Math.min(a, b); const past = pad ? leg + pad.width : 0; const width = pad ? past + 3 * T : leg + 3 * T; const h = fine * T;
  const line = (length) => { const step = side * T; return graded(0, length, { fine: Math.min(length, 0.35 * step), coarse: step, growth: 1.4, at: 'end' }); };
  // The quarter's outline from (a, 0): up the side along the pipe, round the corner, and back to (0, b). [plan point (y, x), its outward normal]
  const up1 = line(b - rc); const back = line(a - rc).reverse(); const half = Math.PI / 2;
  const outline = [
    ...up1.slice(0, -1).map((x) => [[a, x], [1, 0]]),
    ...Array.from({ length: turn + 1 }, (_, i) => { const p = (half * i) / turn; const n = [i === turn ? 0 : Math.cos(p), i === 0 ? 0 : Math.sin(p)]; return [[a - rc + rc * n[0], b - rc + rc * n[1]], n]; }),
    ...back.slice(1).map((y) => [[y, b], [0, 1]]),
  ];
  const m = outline.length - 1; const bend = up1.length - 1 + turn / 2; // the column that goes to a rectangle's corner
  /** Between two columns the outline is straight, or the arc round the corner. */
  const at = (q) => {
    const k = Math.min(m - 1, Math.floor(q + 1e-9)); const u = q - k; if (u < 1e-9) return outline[k];
    const i = k - (up1.length - 1);
    if (i >= 0 && i < turn) { const p = (half * (i + u)) / turn; const n = [Math.cos(p), Math.sin(p)]; return [[a - rc + rc * n[0], b - rc + rc * n[1]], n]; }
    return [mix(outline[k][0], outline[k + 1][0], u), outline[k][1]];
  };
  const flat = ([y, x]) => [Ro * Math.asin(y / Ro), x];
  const beyond = (q, d) => { const [p, n] = at(q); return flat(p).map((v, i) => v + d * n[i]); };
  /** The same columns round a rectangle of half sizes p by r. */
  const share = (q) => { const [y, x] = at(q)[0]; const [yb, xb] = at(bend)[0]; return q <= bend ? [1, 0.5 * (x / xb) + (0.5 * q) / bend] : [0.5 * (y / yb) + (0.5 * (m - q)) / (m - bend), 1]; };
  const frame = (p, r) => (q) => { const [k, l] = [Math.floor(q + 1e-9), Math.ceil(q - 1e-9)]; const [s, t] = mix(share(k), share(l), q - k); return [p * s, r * t]; };

  const mesh = new Bricks(); const pipe = layers(Ro - Tp, Ro - tp, wall); const plate = pad ? layers(Ro - tp, Ro, Math.max(1, Math.round((wall * tp) / T))) : []; const CUTS = 4;
  if (pad && !(pad.width > 1.1 * Tp)) throw new Error('The pad is narrower than the read distance.');
  const both = (map) => { mesh.brick(map); mesh.brick((u, v, w) => { const [x, y, z] = map(u, v, w); return [-x, y, z]; }); };
  const onWall = (f, padded = false) => { for (const radii of padded ? [pipe, plate] : [pipe]) for (let k = 0; k < radii.length - 1; k += 1) both((u, v, w) => { const [s, x] = f(u, v); const R = lerp(radii[k], radii[k + 1], w); return [x, R * Math.sin(s / Ro), R * Math.cos(s / Ro)]; }); };
  const z = (v) => v / height; const lugRead = [0.4 * lugWall, lugWall].map((d) => leg + d); const step = Math.min(h, 0.15 * lugWall);
  const up = [...layers(0, leg, CUTS).slice(0, -1), ...graded(leg, lugRead[0], { fine: step, coarse: 0.3 * lugWall, growth: 1.5, at: 'start' }).slice(0, -1), ...graded(lugRead[0], lugRead[1], { fine: 0.2 * lugWall, coarse: 0.3 * lugWall, growth: 1.5, at: 'start' }).slice(0, -1), ...graded(lugRead[1], height, { fine: 0.25 * lugWall, coarse: 0.5 * lugWall, growth: 1.5, at: 'start' })].map(z);
  const standing = (plan) => { for (let j = 0; j < up.length - 1; j += 1) both((u, v, w) => { const [y, x] = plan(u, v); return [x, y, lerp(Math.sqrt(Ro * Ro - y * y), top, lerp(up[j], up[j + 1], w))]; }); };
  const patch = (plan) => { onWall((u, v) => flat(plan(u, v)), Boolean(pad)); standing(plan); };

  // The block: a rectangular core, then a blend to its outline.
  const inset = 0.45 * Math.min(a, b); const core = frame(a - inset, b - inset);
  const xs0 = Array.from({ length: bend + 1 }, (_, q) => core(q)[1]); const ys0 = Array.from({ length: m - bend + 1 }, (_, i) => core(m - i)[0]);
  for (let i = 0; i < ys0.length - 1; i += 1) for (let j = 0; j < xs0.length - 1; j += 1) patch((u, v) => [lerp(ys0[i], ys0[i + 1], u), lerp(xs0[j], xs0[j + 1], v)]);
  const cut = graded(0, 1, { fine: Math.min(0.3, (1.5 * h) / inset), coarse: 0.34, growth: 1.6, at: 'end' });
  for (let k = 0; k < cut.length - 1; k += 1) for (let q = 0; q < m; q += 1) patch((u, v) => mix(core(q + v), at(q + v)[0], lerp(cut[k], cut[k + 1], u)));
  { // the fillet, cut as tee.mjs cuts it
    const place = ([s, x]) => [x, Ro * Math.sin(s / Ro), Ro * Math.cos(s / Ro)];
    const onLug = (q, t) => { const [y, x] = at(q)[0]; return [x, y, lerp(Math.sqrt(Ro * Ro - y * y), top, z(leg) * t)]; };
    const point = (q, [p, t]) => { const [o, v] = [place(beyond(q, 0)), onLug(q, t)]; return place(beyond(q, p * leg)).map((c, i) => c + v[i] - o[i]); };
    const middle = [1 / 3, 1 / 3]; const face = [0.5, 0.5]; const n = CUTS / 2;
    for (const [p, r, c, d] of [[[0, 0], [0.5, 0], middle, [0, 0.5]], [[0.5, 0], [1, 0], face, middle], [[0, 0.5], middle, face, [0, 1]]]) {
      for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) for (let q = 0; q < m; q += 1) both((u, v, w) => point(q + v, mix(mix(p, r, (i + u) / n), mix(d, c, (i + u) / n), (j + w) / n)));
    }
  }
  // Outward: rings with an edge on each read point, a blend to a rectangle, then a grid.
  const rings = layers(0, leg, CUTS);
  const reads = pad ? [[leg, leg + 0.4 * Tp, h, h], [leg + 0.4 * Tp, leg + Tp, h, 2 * h], [leg + Tp, past, h, 0.4 * T * coarse + h, 'end'], [past, past + 0.4 * T, h, h], [past + 0.4 * T, past + T, h, 2 * h], [past + T, width, 2 * h, 0.4 * T * coarse + h]]
    : [[leg, leg + 0.4 * T, h, h], [leg + 0.4 * T, leg + T, h, 2 * h], [leg + T, width, 2 * h, 0.4 * T * coarse + h]];
  for (const [p, r, small, large, at = 'start'] of reads) rings.push(...graded(p, r, { fine: small, coarse: large, growth: 1.5, at }).slice(1));
  for (let k = 0; k < rings.length - 1; k += 1) for (let q = 0; q < m; q += 1) onWall((u, v) => beyond(q + v, lerp(rings[k], rings[k + 1], u)), rings[k + 1] <= past + 1e-9);
  const margin = width + Math.max(30, 2 * T); const [S, X] = [flat([a, 0])[0] + margin, b + margin]; const far = frame(S, X);
  if (S > 0.8 * Math.PI * Ro || X > 0.45 * L) throw new Error('The rings reach too far on the pipe.');
  const blend = graded(0, 1, { fine: 0.2, coarse: 0.34, growth: 1.5, at: 'start' });
  for (let k = 0; k < blend.length - 1; k += 1) for (let q = 0; q < m; q += 1) onWall((u, v) => mix(beyond(q + v, width), far(q + v), lerp(blend[k], blend[k + 1], u)));
  const beside = [Array.from({ length: m - bend + 1 }, (_, i) => far(m - i)[0]), Array.from({ length: bend + 1 }, (_, q) => far(q)[1])];
  const [ss, xs] = beside.map((v, i) => [...v, ...graded(v.at(-1), i ? L / 2 : Math.PI * Ro, { fine: 1.3 * (margin / 4), coarse: Math.max(margin / 3, 0.55 * Rm * coarse), growth: 1.5, at: 'start' }).slice(1)]);
  for (let i = 0; i < ss.length - 1; i += 1) for (let j = 0; j < xs.length - 1; j += 1) if (i >= m - bend || j >= bend) onWall((u, v) => [lerp(ss[i], ss[i + 1], u), lerp(xs[j], xs[j + 1], v)]);

  const near = (p, q) => Math.abs(p - q) < 1e-5; const middle = mesh.where((q) => near(q[1], 0));
  const clamp = mesh.where((q) => near(Math.abs(q[0]), L / 2)).flatMap((id) => [[id, 1], [id, 2], [id, 3]]);
  const faces = [{ nodes: mesh.where((q) => near(q[2], top)), about: [0, 0, top] }]; const pick = (names) => Object.fromEntries(names.map((c) => [c, LOADS[c]]));
  const solved = {
    ...solveRigidFaces(root, `${name}-even`, mesh, { E, nu, held: [...clamp, ...middle.map((id) => [id, 2])], faces, dofs: [0, 2, 4], loads: pick(['FA', 'FL', 'ML']), threads }),
    ...solveRigidFaces(root, `${name}-odd`, mesh, { E, nu, held: [...clamp, ...middle.flatMap((id) => [[id, 1], [id, 3]])], faces, dofs: [1, 3, 5], loads: pick(['FC', 'MC', 'MT']), threads }),
  };
  const extrapolate = ([p, r]) => Object.fromEntries(Object.keys(p).map((k) => [k, hotSpot(p[k], r[k])]));
  const columns = outline.map(([, normal], q) => ({ q, normal, at: beyond(q, leg) }));
  const runAt = (from, t, radius) => (load) => columns.map(({ q, normal: [ns, nx] }) => ({ at: beyond(q, from), normal: [ns, nx], ...extrapolate([0.4 * t, t].map((d) => {
    const [s, x] = beyond(q, from + d); const [hoop, along, shear] = ['h', 'x', 's'].map((key) => pipeStress(mesh, solved[load], { x, angle: s / Ro, radius, key }));
    return { across: ns * ns * hoop + nx * nx * along + 2 * ns * nx * shear, along: nx * nx * hoop + ns * ns * along - 2 * ns * nx * shear, shear: (along - hoop) * ns * nx + shear * (ns * ns - nx * nx) };
  })) }));
  const run = runAt(leg, Tp, Ro); // on the pipe, or its pad
  const lug = (load) => columns.map(({ q, normal: [c, d], at: toe }) => ({ at: toe, normal: [c, d], ...extrapolate(lugRead.map((v) => {
    const [y, x] = at(q)[0]; const id = mesh.find([x, y, lerp(Math.sqrt(Ro * Ro - y * y), top, z(v))]);
    if (!id) throw new Error('A read point on the lug has no node.');
    const s = solved[load].stress(id); // round the lug: (c, -d) in (x, y)
    return { across: s[2], along: c * c * s[0] + d * d * s[1] - 2 * c * d * s[3], shear: c * s[5] - d * s[4] };
  })) }));
  const all = (f) => Object.fromEntries(Object.keys(LOADS).map((load) => [load, f(load)]));
  return { elements: mesh.elements.length, columns: m, lugWall, run: all(run), lug: all(lug), ...(pad ? { edge: all(runAt(past, T, Ro - tp)) } : {}), turn: Object.fromEntries(['ML', 'MC', 'MT'].map((c) => [c, solved[c].movement[LOADS[c][0]]])) };
}
