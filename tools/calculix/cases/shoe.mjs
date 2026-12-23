/**
 * Pipe shoe: the 10 in type E shoe (a web between two gussets) on its pad, as the frozen check has it
 * (scripts/shoe-fe-check.mjs), 1 kN at a time towards, along and across the pipe. The app's shell FE
 * (src/app/shoe/shoe-fe.js, mesh level 1) against CalculiX S8R on its own mesh: the shoe's movement under each load, and
 * hot-spot stresses at fixed weld toes (1.67·σ(0.4T) − 0.67·σ(1.0T)), the pipe's own bending included.
 */
import { SHOE_FE_E as E, SHOE_FE_NU as nu, solveShoeFe } from '../../../src/app/shoe/shoe-fe.js';
import { modellerShoe } from '../../../src/app/modeller/pipe-shoe-source.js';
import { DEFAULT_SHOE_CASE } from '../../../src/app/shoe/shoe-case.js';
import { runDeck } from '../lib/ccx.mjs';
import { ShellMesh, graded } from '../lib/shell-mesh.mjs';
import { perStep, pipeSurfaceStresses } from '../lib/read.mjs';

export const shoeOf = () => ({ ...modellerShoe(DEFAULT_SHOE_CASE), wall: 9.27, weldLeg: 6 });
const LOADS = { W: { dof: 3, value: -1000, label: 'W 1 kN (towards the pipe)' }, WL: { dof: 1, value: 1000, label: 'WL 1 kN (along)' }, WC: { dof: 2, value: 1000, label: 'WC 1 kN (across)' } };

/** Weld toes read, from the shoe's middle: place in the app's results, x and arc s of the toe, the way out, component. */
const SPOTS = [
  { id: 'gussetEnd', place: 'shoe', name: 'beyond a gusset\'s end', x: 150, s: -68.29, dir: [0, -1], key: 'h' },
  { id: 'webSide', place: 'shoe', name: 'beside the web, mid-length', x: 0, s: -11, dir: [0, -1], key: 'h' },
  { id: 'padEnd', place: 'padEdge', name: 'at the pad\'s end', x: 206, s: 0, dir: [1, 0], key: 'x' },
  { id: 'padSide', place: 'padEdge', name: 'at the pad\'s side, mid-length', x: 0, s: -150.91, dir: [0, -1], key: 'h' },
];
const READ = [['W', 'gussetEnd', 'out'], ['W', 'webSide', 'in'], ['W', 'padEnd', 'out'], ['WL', 'padEnd', 'out'], ['WC', 'gussetEnd', 'out'], ['WC', 'gussetEnd', 'in'], ['WC', 'webSide', 'out'], ['WC', 'padSide', 'out']];

export const title = 'Pipe shoe: 10 in type E on its pad';
export const quantities = [
  ...Object.entries(LOADS).map(([id, l]) => ({ id: `${id}:move`, quantity: `${l.label}: the shoe's movement`, unit: 'µm' })),
  ...READ.map(([load, spot, face]) => ({ id: `${load}:${spot}:${face}`, quantity: `${LOADS[load].label}: hot spot ${SPOTS.find((p) => p.id === spot).name}, ${face === 'out' ? 'outside' : 'inside'}`, unit: 'MPa' })),
];

/** For the results page: the model's sizes with their sources, and its sketch. */
export const about = (() => {
  const s = shoeOf(); const source = 'the Shoe tab\'s starting case (src/app/shoe/shoe-case.js)';
  const web = s.plates.find((p) => p.kind === 'web'); const gusset = s.plates.find((p) => p.kind !== 'web');
  return {
    compares: 'A web between two gussets on a pad, on a pipe clamped at both ends, 1 kN in each direction at the base: the shoe\'s movement and the hot-spot stress at fixed weld toes.',
    inputs: [{ label: 'Pipe outside diameter', value: s.outsideDiameter, unit: 'mm', source }, { label: 'Pipe wall', value: s.wall, unit: 'mm', source: 'scripts/shoe-fe-check.mjs' }, { label: 'Web length, thickness', value: `${web.length}, ${web.thickness}`, unit: 'mm', source }, { label: 'Gusset length, thickness', value: `${gusset.length}, ${gusset.thickness}`, unit: 'mm', source },
      { label: 'Height below the pipe', value: s.height, unit: 'mm', source }, { label: 'Pad length, width, thickness', value: `${s.pad.length}, ${s.pad.width}, ${s.pad.thickness}`, unit: 'mm', source }, { label: 'Weld leg', value: s.weldLeg, unit: 'mm', source: 'scripts/shoe-fe-check.mjs' }],
    sketch: { kind: 'pipe', D: s.outsideDiameter, L: 950, t: s.wall, attachment: { width: web.length, height: s.height, label: `web ${web.length}`, tall: `${s.height}` }, pad: s.pad.length, load: 'W, WL, WC', note: 'drawn base up, as modelled' },
  };
})();

export function app({ level = 1 } = {}) {
  const r = solveShoeFe(shoeOf(), { level });
  const out = { elements: r.mesh.elements };
  // Under one force the movement of its point along it is twice the work over the force.
  for (const load of Object.keys(LOADS)) out[`${load}:move`] = (2 * r.cases[load].work * 1000) / 1000;
  for (const [load, id, face] of READ) {
    const spot = SPOTS.find((p) => p.id === id);
    const far = (st) => Math.hypot(st.toe[0] - r.geometry.L / 2 - spot.x, st.toe[1] - spot.s);
    const options = r.cases[load].stations.filter((st) => st.place === spot.place && st.across === spot.key);
    const station = options.reduce((a, b) => (far(b) < far(a) ? b : a));
    if (far(station) > 0.05 && !(id === 'padEnd' && far(station) < 6)) continue; // checked by the runner: a quantity without a number is an error
    out[`${load}:${id}:${face}`] = station[face].total[spot.key];
  }
  return out;
}

const unique = (values) => [...values].sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1] > 1e-6);
function gridThrough(keys, options) {
  const ks = unique(keys);
  return ks.slice(0, -1).flatMap((k, i) => graded(k, ks[i + 1], options).slice(0, -1)).concat(ks.at(-1));
}

export function shoeMesh(shoe, { fine = 0.3, coarse = 0.2, growth = 1.35 } = {}) {
  const Ro = shoe.outsideDiameter / 2;
  const t = shoe.wall;
  const Rm = Ro - t / 2;
  const top = Ro + shoe.height;
  const extent = (p, axis) => { const along = (p.kind === 'web') === (axis === 'x'); const half = (along ? p.length : p.thickness) / 2; return [p[axis] - half, p[axis] + half]; };
  const middle = (axis) => { const all = shoe.plates.flatMap((p) => extent(p, axis)); return (Math.min(...all) + Math.max(...all)) / 2; };
  const span = Math.max(Math.max(...shoe.plates.flatMap((p) => extent(p, 'x'))) - Math.min(...shoe.plates.flatMap((p) => extent(p, 'x'))), shoe.pad.length);
  const L = Math.ceil((span + 2 * shoe.outsideDiameter) / 10) * 10;
  const plates = shoe.plates.map((p) => ({ ...p, x: p.x - middle('x') + L / 2, y: p.y - middle('y') }));
  const arc = (y) => Rm * Math.asin(y / Rm);
  const padHalf = ((shoe.pad.width / 2) * Rm) / Ro;
  const pad = { x0: L / 2 - shoe.pad.length / 2, x1: L / 2 + shoe.pad.length / 2, s0: -padHalf, s1: padHalf };
  const options = { fine: fine * t, coarse: coarse * Rm, growth };
  const seam = Math.PI * Rm;
  const xs = gridThrough([0, L, pad.x0, pad.x1, ...plates.flatMap((p) => (p.kind === 'web' ? [p.x - p.length / 2, p.x + p.length / 2] : [p.x]))], options);
  const ss = gridThrough([-seam, seam, pad.s0, pad.s1, ...plates.flatMap((p) => (p.kind === 'web' ? [arc(p.y)] : [arc(p.y - p.length / 2), arc(p.y + p.length / 2)]))], options);
  const mesh = new ShellMesh();
  const lerp = (a, b, u) => a + (b - a) * u;
  const cells = [];
  for (let i = 0; i < ss.length - 1; i += 1) for (let j = 0; j < xs.length - 1; j += 1) {
    const [sc, xc] = [(ss[i] + ss[i + 1]) / 2, (xs[j] + xs[j + 1]) / 2];
    const onPad = xc > pad.x0 && xc < pad.x1 && sc > pad.s0 && sc < pad.s1;
    const e = mesh.quad((u, v) => { const a = lerp(ss[i], ss[i + 1], u) / Rm; return [lerp(xs[j], xs[j + 1], v), Rm * Math.sin(a), Rm * Math.cos(a)]; }, onPad ? 'PAD' : 'PIPE');
    cells.push({ id: e.id, s0: ss[i], s1: ss[i + 1], x0: xs[j], x1: xs[j + 1], thickness: onPad ? t + shoe.pad.thickness : t });
  }
  const up = graded(0, 1, { fine: options.fine / (top - Rm), coarse: Math.min(0.2, options.coarse / (top - Rm)), growth, at: 'start' });
  for (const p of plates) {
    const line = p.kind === 'web'
      ? xs.filter((x) => x > p.x - p.length / 2 - 1e-6 && x < p.x + p.length / 2 + 1e-6)
      : ss.filter((s) => s > arc(p.y - p.length / 2) - 1e-6 && s < arc(p.y + p.length / 2) + 1e-6);
    for (let k = 0; k < line.length - 1; k += 1) for (let m = 0; m < up.length - 1; m += 1) {
      mesh.quad((u, v) => {
        const a = lerp(line[k], line[k + 1], u);
        const [x, y] = p.kind === 'web' ? [a, p.y] : [p.x, Rm * Math.sin(a / Rm)];
        return [x, y, lerp(Math.sqrt(Rm * Rm - y * y), top, lerp(up[m], up[m + 1], v))];
      }, 'PLATE');
    }
  }
  const length = plates.reduce((sum, p) => sum + p.length, 0);
  const centroid = ['x', 'y'].map((axis) => plates.reduce((sum, p) => sum + p.length * p[axis], 0) / length);
  mesh.nodeSet('END0', (q) => Math.abs(q[0]) < 1e-6);
  mesh.nodeSet('ENDL', (q) => Math.abs(q[0] - L) < 1e-6);
  mesh.nodeSet('BASE', (q) => Math.abs(q[2] - top) < 1e-6);
  return { mesh, L, Rm, t, top, plates, centroid, cells };
}

export function calculix(root, opts = {}) {
  const shoe = shoeOf();
  if (new Set(shoe.plates.map((p) => p.thickness)).size !== 1) throw new Error('One plate thickness is expected.');
  const { mesh, L, Rm, t, top, centroid, cells } = shoeMesh(shoe, opts.mesh);
  const T = t + shoe.pad.thickness;
  // Each read point, and the element it is in.
  const points = SPOTS.map((spot) => {
    const wall = spot.place === 'shoe' ? T : t;
    return { ...spot, at: [0.4, 1].map((f) => {
      const [x, s] = [L / 2 + spot.x + spot.dir[0] * f * wall, spot.s + spot.dir[1] * f * wall];
      const inside = cells.filter((c) => c.thickness === wall && x >= c.x0 - 1e-9 && x <= c.x1 + 1e-9 && s >= c.s0 - 1e-9 && s <= c.s1 + 1e-9);
      if (!inside.length) throw new Error(`${spot.id}: a read point is not on its own wall.`);
      return { x, s, inside };
    }) };
  });
  const read = [...new Set(points.flatMap((p) => p.at.flatMap((a) => a.inside.map((c) => c.id))))];
  const ref = mesh.node([...centroid, top + 1e-3]);
  const rot = mesh.node([...centroid, top + 2e-3]);
  const deck = [...mesh.header('Pipe shoe, type E on its pad', { E, nu, thickness: { PIPE: t, PAD: T, PLATE: shoe.plates[0].thickness } }),
    '*NSET, NSET=REF', `${ref},`, '*ELSET, ELSET=READ', ...read.map((e) => `${e},`), `*RIGID BODY, NSET=BASE, REF NODE=${ref}, ROT NODE=${rot}`,
    '*BOUNDARY', 'END0, 1, 6, 0.', 'ENDL, 1, 6, 0.',
    ...Object.values(LOADS).flatMap((l) => ['*STEP', '*STATIC', '*CLOAD, OP=NEW', `${ref}, ${l.dof}, ${l.value}`, '*NODE PRINT, NSET=REF', 'U',
      '*EL PRINT, ELSET=READ, GLOBAL=YES', 'S', '*EL PRINT, ELSET=READ', 'COORD', '*END STEP']), ''].join('\n');
  const { dat } = runDeck(root, 'shoe', deck, opts.run);
  const moves = perStep(dat, /^displacements/i);
  const stress = perStep(dat, /^stresses/i);
  const coords = perStep(dat, /coordinates/i);
  const out = { nodes: mesh.nodes.length, elements: mesh.elements.length };
  const byLoad = Object.fromEntries(Object.entries(LOADS).map(([load, l], step) => {
    out[`${load}:move`] = moves[step][0][l.dof] * Math.sign(l.value) * 1000;
    return [load, pipeSurfaceStresses(stress[step], coords[step])];
  }));
  /** Bilinear through an element's four in-plane points, averaged over the elements that share the read point. */
  const valueAt = (load, { x, s, inside }, face, key) => inside.reduce((sum, cell) => sum + byLoad[load].filter((p) => p.element === cell.id).reduce((v, p) => {
    const g = 1 / Math.sqrt(3);
    const param = (value, a, b) => (2 * value - a - b) / (b - a);
    const sign = [Math.sign(param(p.position[0], cell.x0, cell.x1)), Math.sign(param(Rm * Math.atan2(p.position[1], p.position[2]), cell.s0, cell.s1))];
    const weight = ((1 + (sign[0] * param(x, cell.x0, cell.x1)) / g) * (1 + (sign[1] * param(s, cell.s0, cell.s1)) / g)) / 4;
    return v + weight * p[face][key];
  }, 0), 0) / inside.length;
  for (const [load, id, face] of READ) {
    const spot = points.find((p) => p.id === id);
    out[`${load}:${id}:${face}`] = 1.67 * valueAt(load, spot.at[0], face, spot.key) - 0.67 * valueAt(load, spot.at[1], face, spot.key);
  }
  return out;
}
