/**
 * The 10 in type E shoe under W as a solid (cases/shoe.mjs has the shells). No weld beads. A quarter: x >= 0, y >= 0.
 * `centred`: half the pad on each side of the pipe wall, as one shell of both thicknesses has it, and read at the
 * shells' own spot. Otherwise the pad is outside and the toe is where the plate and its weld leg really end.
 */
import { SHOE_FE_E as E, SHOE_FE_NU as nu } from '../../../src/app/shoe/shoe-fe.js';
import { shoeOf } from '../cases/shoe.mjs';
import { graded } from '../lib/shell-mesh.mjs';
import { Bricks, hotSpot, layers, lerp, pipeStress, solveRigidFaces } from './bricks.mjs';

const LENGTH = 950; // the pipe length both shell models have

export function solidShoe(root, name, { centred = false, fine = 3, coarse = 20, wall = 3, pad = 3, threads } = {}) {
  const shoe = shoeOf(); const t = shoe.wall; const Ro = shoe.outsideDiameter / 2; const Rm = Ro - t / 2;
  const web = shoe.plates.find((p) => p.kind === 'web'); const gusset = shoe.plates.find((p) => p.kind === 'gusset');
  const across = shoe.plates.filter((p) => p.kind === 'gusset').map((p) => Math.abs(p.x - web.x));
  if (shoe.plates.length !== 3 || across.length !== 2 || across.some((d) => d !== web.length / 2)) throw new Error('A web between two gussets is expected.');
  const [gx, gy, half] = [web.length / 2, gusset.length / 2, web.thickness / 2];
  const T = t + shoe.pad.thickness; const top = Ro + shoe.height;
  const outer = centred ? layers(Ro, Ro + shoe.pad.thickness / 2, pad) : layers(Ro, Ro + shoe.pad.thickness, pad);
  const inner = centred ? layers(Ro - t - shoe.pad.thickness / 2, Ro - t, pad) : [];
  const pipe = layers(Ro - t, Ro, wall); const Rs = outer.at(-1);
  const angleOf = (y) => Math.asin(y / Rs);
  const toe = centred ? Math.asin(gy / Rm) + shoe.weldLeg / Rm : angleOf(gy) + shoe.weldLeg / Rs;
  const read = [0.4, 1].map((f) => toe + (f * T) / (centred ? Rm : Rs));
  const padAngle = shoe.pad.width / 2 / Ro; const padEnd = shoe.pad.length / 2;
  const through = (keys, scale) => keys.sort((a, b) => a - b).flatMap((k, i) => (i === keys.length - 1 ? [k] : graded(k, keys[i + 1], { fine: fine * scale, coarse: coarse * scale, growth: 1.5 }).slice(0, -1)));
  const xs = through([0, gx - half, gx, gx + half, padEnd, LENGTH / 2], 1);
  const as = through([0, angleOf(half), angleOf(gy), ...read, padAngle, Math.PI], 1 / Rs);
  const heights = graded(0, 1, { fine: fine / (top - Rs), coarse: 0.15, growth: 1.5, at: 'start' });
  const mesh = new Bricks();
  for (let i = 0; i < xs.length - 1; i += 1) for (let j = 0; j < as.length - 1; j += 1) {
    const x = (xs[i] + xs[i + 1]) / 2; const a = (as[j] + as[j + 1]) / 2;
    const at = (u, v) => [lerp(xs[i], xs[i + 1], u), lerp(as[j], as[j + 1], v)];
    for (const radii of x < padEnd && a < padAngle ? [pipe, outer, inner] : [pipe]) for (let k = 0; k < radii.length - 1; k += 1) {
      mesh.brick((u, v, w) => { const [px, b] = at(u, v); const R = lerp(radii[k], radii[k + 1], w); return [px, R * Math.sin(b), R * Math.cos(b)]; });
    }
    if (!((a < angleOf(half) && x < gx + half) || (Math.abs(x - gx) < half && a < angleOf(gy)))) continue;
    for (let k = 0; k < heights.length - 1; k += 1) {
      mesh.brick((u, v, w) => { const [px, b] = at(u, v); return [px, Rs * Math.sin(b), lerp(Rs * Math.cos(b), top, lerp(heights[k], heights[k + 1], w))]; });
    }
  }
  const near = (a, b) => Math.abs(a - b) < 1e-5;
  const held = [...mesh.where((q) => near(q[0], 0)).map((id) => [id, 1]), ...mesh.where((q) => near(q[1], 0)).map((id) => [id, 2]), ...mesh.where((q) => near(q[0], LENGTH / 2)).flatMap((id) => [[id, 1], [id, 2], [id, 3]])];
  const { W } = solveRigidFaces(root, name, mesh, { E, nu, held, faces: [{ nodes: mesh.where((q) => near(q[2], top)), about: [0, 0, top] }], dofs: [2], loads: { W: [2, -1000] }, parts: 4, threads });
  const [a, b] = read.map((angle) => pipeStress(mesh, W, { x: gx, angle, radius: Rs, key: 'h' }));
  return { 'W:move': -W.movement[2] * 1000, 'W:gussetEnd:out': hotSpot(a, b), elements: mesh.elements.length };
}
