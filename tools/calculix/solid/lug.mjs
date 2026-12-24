/**
 * A rectangular lug on a pipe as a solid (src/app/lafea/lug-shell.js has the app's shells): a block as wide as the footprint, welded over all of
 * it, no weld bead. Half in y, whole in x. The pipe laid out by its angle and x, so every brick follows one grid.
 */
import { graded } from '../lib/shell-mesh.mjs';
import { Bricks, hotSpot, layers, lerp, pipeStress, solveRigidFaces } from './bricks.mjs';

/**
 * input: { Rm, T, halfRound (on the mean surface), halfAlong, height, L }. mesh: fine (the size at the toe, a share of the wall), coarse (far off, a share
 * of Rm), wall (elements through it). Returns the outside's hot spot (0.4 and 1.0 walls out from the block's face), per unit load, as
 * { place, at (0 at the middle of the side, 1 at its corner), across, along, shear }: `end` at the side towards +x, `side` at the side towards +y.
 */
export function solidLug(root, name, { Rm, T, halfRound, halfAlong, height, L }, { E = 200000, nu, mesh: options = {}, threads } = {}) {
  const { fine = 0.2, coarse = 0.5, wall = 3 } = options;
  const Ro = Rm + T / 2; const top = Ro + height; const c = halfRound / Rm; const y0 = Ro * Math.sin(c); const h = fine * T;
  const steps = (keys, scale) => keys.flatMap((k, i) => (i === keys.length - 1 ? [k] : graded(k, keys[i + 1], { fine: h * scale, coarse: coarse * Rm * scale, growth: 1.5, at: i === 0 ? 'end' : i === keys.length - 2 ? 'start' : 'both' }).slice(0, -1)));
  const read = [0.4 * T, T];
  const half = steps([0, halfAlong, ...read.map((d) => halfAlong + d), L / 2], 1); const xs = [...half.slice(1).map((v) => -v).reverse(), ...half];
  const as = steps([0, c, ...read.map((d) => c + d / Ro), Math.PI], 1 / Ro);
  const pipe = layers(Ro - T, Ro, wall); const up = graded(0, 1, { fine: h / height, coarse: 0.2, growth: 1.5, at: 'start' });
  const mesh = new Bricks();
  for (let i = 0; i < xs.length - 1; i += 1) for (let j = 0; j < as.length - 1; j += 1) {
    const at = (u, v) => [lerp(xs[i], xs[i + 1], u), lerp(as[j], as[j + 1], v)];
    for (let k = 0; k < wall; k += 1) mesh.brick((u, v, w) => { const [x, a] = at(u, v); const R = lerp(pipe[k], pipe[k + 1], w); return [x, R * Math.sin(a), R * Math.cos(a)]; });
    if (Math.abs(xs[i] + xs[i + 1]) / 2 > halfAlong || as[j + 1] > c + 1e-9) continue;
    for (let k = 0; k < up.length - 1; k += 1) mesh.brick((u, v, w) => { const [x, a] = at(u, v); return [x, Ro * Math.sin(a), lerp(Ro * Math.cos(a), top, lerp(up[k], up[k + 1], w))]; });
  }
  const near = (a, b) => Math.abs(a - b) < 1e-5; const cut = mesh.where((q) => near(q[1], 0));
  const clamp = mesh.where((q) => near(Math.abs(q[0]), L / 2)).flatMap((id) => [[id, 1], [id, 2], [id, 3]]);
  const faces = [{ nodes: mesh.where((q) => near(q[2], top)), about: [0, 0, top] }];
  const solved = {
    ...solveRigidFaces(root, `${name}-even`, mesh, { E, nu, held: [...clamp, ...cut.map((id) => [id, 2])], faces, dofs: [0, 2, 4], loads: { FA: [2, 1000], ML: [4, 1e6] }, threads }),
    ...solveRigidFaces(root, `${name}-odd`, mesh, { E, nu, held: [...clamp, ...cut.flatMap((id) => [[id, 1], [id, 3]])], faces, dofs: [1, 3, 5], loads: { MC: [3, 1e6], MT: [5, 1e6] }, threads }),
  };
  const spot = (load, of, put) => { const [a, b] = read.map((d) => pipeStress(mesh, solved[load], { ...put(d), radius: Ro, key: of })); return hotSpot(a, b); };
  const lines = { end: as.filter((a) => a < c + 1e-9).map((a) => [a / c, (d) => ({ x: halfAlong + d, angle: a })]), side: half.filter((x) => x < halfAlong + 1e-6).map((x) => [x / halfAlong, (d) => ({ x, angle: c + d / Ro })]) };
  return {
    elements: mesh.elements.length, blockWidth: y0,
    points: Object.fromEntries(Object.keys(solved).map((load) => [load, Object.entries(lines).flatMap(([place, list]) => list.map(([at, put]) => {
      const [round, along, shear] = ['h', 'x', 's'].map((key) => spot(load, key, put));
      return { place, at, across: place === 'end' ? along : round, along: place === 'end' ? round : along, shear };
    }))])),
  };
}
