/**
 * The stress beside the welds of a pipe shoe whose plates cross or meet, of a CalculiX solid against the Pipe shoe tab's own shells with their weld
 * (shoe-fe.js `weldLink`), under W, WL and WC of 1 kN at the top. shoe-plates.mjs has the shoes of one plate. See README.md.
 *   node tools/calculix/solid/shoes-crossed.mjs   every model; exit 1 on any failure. Needs CalculiX, and gmsh for Python (shoe-tets.py)
 *   --write   also write tools/calculix/solid/shoes-crossed.json   --app   keep the solids' numbers and run only the app's side again
 *   --out <folder> (default reports/calculix-solid/shoes-crossed, not committed)   --jobs <n> (default 2)
 * Not part of the gate and not run in CI. It judges nothing about the app; it fails when a finer mesh moves a solid's stress by more than MESH.
 *
 * The solid is a quarter of the shoe, ten-node tetrahedra, with a fillet weld along every foot of a plate, round its free corners and in the corners where two
 * plates meet. Its toes are read as the screen's are (toeRange), every STEP of a wall along them, from the stress 0.4 and 1.0 of the wall away, wherever both points are
 * clear of every weld: so on the pipe up to a wall's length from an inside corner, and on a plate as near a crossing one. `corner`: how much higher the solid
 * reads in the last wall or plate thickness before an inside corner, which the app does not read, than anywhere the app reads.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shoePlateRanges, shoeStationRanges } from '../../../src/app/fatigue/fatigue-ranges.js';
import { toeRange } from '../../../src/app/fatigue/hot-spot-range.js';
import { SHOE_WELD_RIGID, solveShoeFe } from '../../../src/app/shoe/shoe-fe.js';
import { ccxVersion } from '../lib/ccx.mjs';
import { hotSpot, lerp, solveRigidFaces } from './bricks.mjs';
import { answer, option, runJobs } from './jobs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)); const PAGE = join(HERE, 'shoes-crossed.json');
const MESH = 0.03; const RM = 120; const STEP = 0.1; const CASES = ['W', 'WL', 'WC']; const NU = 0.3; const E = 200000;
/** Mean radius ÷ wall, each plate { web or gusset, where it stands, its length: ÷ mean radius }, the plates' thickness and the weld's leg ÷ wall, the height ÷ mean radius. */
const web = (at, length) => ({ kind: 'web', at, length }); const gusset = (at, length) => ({ kind: 'gusset', at, length });
const LIST = [
  { name: 'one web 10', radius: 10, plates: [web(0, 0.8)], thickness: 0.8, leg: 0.6, height: 0.8 }, // shoe-plates.mjs has it as bricks
  { name: 'cross 10', radius: 10, plates: [web(0, 1), gusset(0, 0.9)], thickness: 0.8, leg: 0.6, height: 0.8 },
  { name: 'cross 20', radius: 20, plates: [web(0, 1.5), gusset(0, 0.8)], thickness: 1, leg: 0.6, height: 0.8 },
  { name: 'I 10', radius: 10, plates: [web(0, 1), gusset(-0.5, 0.9), gusset(0.5, 0.9)], thickness: 0.8, leg: 0.6, height: 0.8 },
  { name: 'box 10', radius: 10, plates: [web(-0.4, 1), web(0.4, 1), gusset(-0.5, 0.8), gusset(0.5, 0.8)], thickness: 0.8, leg: 0.6, height: 0.8 },
  { name: 'box 20', radius: 20, plates: [web(-0.4, 1.5), web(0.4, 1.5), gusset(-0.75, 0.8), gusset(0.75, 0.8)], thickness: 1, leg: 0.6, height: 0.8 },
];
const MODELS = Object.fromEntries(LIST.map((m) => [m.name, m]));
/** Solved again on a finer mesh. */
const AGAIN = ['cross 10', 'box 10'];
const FINE = [0.15, 0.11]; // the size at a toe, ÷ wall
const each = (f) => Object.fromEntries(CASES.map((l) => [l, f(l)]));

/** As the tab gives it to the app's shells; mm. */
export function shoeOf({ radius, plates, thickness, leg, height }) {
  const T = RM / radius;
  return { outsideDiameter: 2 * RM + T, wall: T, height: height * RM, pad: null, weldLeg: leg * T, plates: plates.map(({ kind, at, length }) => ({ kind, x: kind === 'web' ? 0 : at * RM, y: kind === 'web' ? at * RM : 0, length: length * RM, thickness: thickness * T })) };
}

/** Values at the corners and middles of the triangles on one flat face, read anywhere on it by a straight line across a quarter of a triangle. */
function flatField(triangles, at) {
  const cells = triangles.flatMap(([a, b, c, ab, bc, ca]) => [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]).map((ids) => ({ ids, p: ids.map(at) }));
  const size = 0.6 * Math.max(1, ...cells.slice(0, 400).map(({ p }) => Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]))); const grid = new Map();
  const key = (i, j) => `${i}:${j}`; const box = (p, k) => [Math.min(...p.map((q) => q[k])), Math.max(...p.map((q) => q[k]))].map((v) => Math.floor(v / size));
  for (const cell of cells) { const [i0, i1] = box(cell.p, 0); const [j0, j1] = box(cell.p, 1); for (let i = i0; i <= i1; i += 1) for (let j = j0; j <= j1; j += 1) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(cell); } }
  return ([u, v]) => {
    for (const { ids, p: [a, b, c] } of grid.get(key(Math.floor(u / size), Math.floor(v / size))) ?? []) {
      const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      const l = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1])) / det; const m = ((b[0] - a[0]) * (v - a[1]) - (u - a[0]) * (b[1] - a[1])) / det;
      if (l >= -1e-6 && m >= -1e-6 && l + m <= 1 + 1e-6) return [[ids[0], 1 - l - m], [ids[1], l], [ids[2], m]];
    }
    return null;
  };
}

function solid(model, root, fineness) {
  const shoe = shoeOf(model); const { wall: T, weldLeg: leg, height: H } = shoe; const Ro = shoe.outsideDiameter / 2; const top = Ro + H;
  const flatS = (y) => Ro * Math.asin(Math.max(-1, Math.min(1, y / Ro)));
  // A plate's sides on the flat drawing: along the pipe as they are, round it by the arc on the outside. The thickness of a web is kept across it.
  const boxes = shoe.plates.map((p) => (p.kind === 'web' ? [p.x - p.length / 2, p.x + p.length / 2, flatS(p.y) - p.thickness / 2, flatS(p.y) + p.thickness / 2] : [p.x - p.thickness / 2, p.x + p.thickness / 2, flatS(-p.length / 2), flatS(p.length / 2)]));
  const along = Math.max(...boxes.map((b) => b[1])); const X = Math.ceil((2 * along + 4 * Ro) / 10) * 5; // the app's own pipe length (buildShoeFe)
  const name = `${model.name.replaceAll(' ', '_')}-${fineness}`; const dir = resolve(root, name); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'spec.json'), JSON.stringify({ T, half: [X, Math.PI * Ro], height: H, leg, plates: boxes, fine: FINE[fineness] * T, coarse: 0.3 * RM }));
  const made = spawnSync('python3', [join(HERE, 'shoe-tets.py'), join(dir, 'spec.json'), join(dir, 'mesh.json')], { encoding: 'utf8' });
  if (made.status !== 0) throw new Error(`${name}: no mesh. ${made.stderr ?? made.error}`);
  const { nodes: flat, elements } = JSON.parse(readFileSync(join(dir, 'mesh.json'), 'utf8'));
  const rolled = flat.map(([x, s, h]) => { const [c, d] = [Math.cos(s / Ro), Math.sin(s / Ro)]; return h <= 0 ? [x, (Ro + h) * d, (Ro + h) * c] : [x, Ro * d, lerp(Ro * c, top, h / H)]; });
  const mesh = { type: 'C3D10', nodes: rolled, elements }; const near = (a, b) => Math.abs(a - b) < 1e-6;
  const used = new Set(elements.flat()); const where = (f) => flat.flatMap((q, i) => (used.has(i + 1) && f(q) ? [i + 1] : []));
  const hold = (ids, dofs) => ids.flatMap((id) => dofs.map((d) => [id, d]));
  const clamp = hold(where((q) => near(q[0], X)), [1, 2, 3]); const [midX, midS, below] = [where((q) => near(q[0], 0)), where((q) => near(q[1], 0)), where((q) => near(q[1], Math.PI * Ro))];
  const faces = [{ nodes: where((q) => near(q[2], H)), about: [0, 0, top] }]; const common = { E, nu: NU, faces, parts: 4, threads: 2 };
  const run = (tag, acrossX, acrossY, dofs, loads) => solveRigidFaces(root, `${name}-${tag}`, mesh, { ...common, held: [...clamp, ...hold(midX, acrossX), ...hold([...midS, ...below], acrossY)], dofs, loads });
  const solved = { ...run('W', [1], [2], [2], { W: [2, -1000] }), ...run('WL', [2, 3], [2], [0, 4], { WL: [0, 1000] }), ...run('WC', [1], [1, 3], [1, 3], { WC: [1, 1000] }) };

  // The triangles of the outside, by the flat face they lie on: the pipe's, and each plate's own four sides.
  const FACES = [[0, 1, 2, 4, 5, 6], [0, 1, 3, 4, 8, 7], [1, 2, 3, 5, 9, 8], [0, 2, 3, 6, 9, 7]]; const at = (i) => flat[i - 1];
  const on = (axis, value) => elements.flatMap((n) => FACES.map((f) => f.map((k) => n[k])).filter((ids) => ids.every((i) => near(at(i)[axis], value))));
  const stress = (load, weights) => { const list = weights.map(([id, w]) => solved[load].stress(id).map((v) => w * v)); return list.reduce((a, b) => a.map((v, i) => v + b[i])); };
  /** The tensor's part for two directions of the pipe's or the plate's own. */
  const part = (s, [a, b, c], [d, e, f]) => a * d * s[0] + b * e * s[1] + c * f * s[2] + (a * e + b * d) * s[3] + (b * f + c * e) * s[4] + (a * f + c * d) * s[5];
  const outOf = (box, [x, s]) => Math.max(box[0] - x, x - box[1], box[2] - s, s - box[3]);
  const out = { pipe: each(() => []), plate: each(() => []) };
  const take = (side, clearOf, points, dirs, find) => {
    const spots = points.map(find); if (spots.some((w) => !w)) return;
    for (const load of CASES) {
      const [p, q] = spots.map((w, i) => { const s = stress(load, w); const [n, t] = dirs[i]; return [part(s, n, n), part(s, t, t), part(s, n, t)]; }); const [across, along2, shear] = p.map((v, i) => hotSpot(v, q[i]));
      out[side][load].push({ range: toeRange({ across, along: along2, shear }).range, clearOf });
    }
  };
  // On the pipe: along the toe of each side of each plate that is in the quarter, and round a free corner by its two sides' own ends.
  const pipe = flatField(on(2, 0), (i) => at(i).slice(0, 2)); const cut = STEP * T;
  boxes.forEach((b, k) => {
    for (const [run2, off] of [[0, 1], [1, 0]]) for (const sign of [-1, 1]) {
      const toe = (sign < 0 ? b[2 * off] : b[2 * off + 1]) + sign * leg; const [from, to] = [Math.max(0, b[2 * run2]), b[2 * run2 + 1]];
      for (let v = from + cut / 2; v < to; v += cut) {
        const point = (d) => { const q = [0, 0]; q[run2] = v; q[off] = toe + sign * d; return q; };
        const others = boxes.filter((_, m) => m !== k); const clear = Math.min(...[0.4, 1].flatMap((f) => others.map((o) => outOf(o, point(f * T)) - leg)), Infinity);
        if (toe * sign < 0 && point(0)[off] < 0) continue; if (clear <= 0 || point(T)[off] < 0) continue;
        const dirs = [0.4, 1].map((f) => { const a = point(f * T)[1] / Ro; const axes = [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)]]; return [axes[off], axes[run2]]; });
        take('pipe', clear >= T, [0.4, 1].map((f) => point(f * T)), dirs, pipe);
      }
    }
  });
  // On each plate's two broad faces, a leg up; the end of a plate is read at the end of its faces.
  boxes.forEach((b, k) => {
    const isWeb = shoe.plates[k].kind === 'web'; const [run2, off] = isWeb ? [0, 1] : [1, 0]; const t = shoe.plates[k].thickness;
    for (const value of [b[2 * off], b[2 * off + 1]]) {
      if (value < 1e-6) continue; const read = flatField(on(off, value), (i) => [at(i)[run2], at(i)[2]]);
      for (let v = Math.max(0, b[2 * run2]) + 1e-4; v <= b[2 * run2 + 1]; v += Math.min(cut, Math.max(1e-3, b[2 * run2 + 1] - 1e-4 - v) || cut)) {
        const y = isWeb ? value : v; const rise = (top - Ro * Math.cos(y / Ro)) / H; // the drawing's heights are drawn out so that the top is level
        const others = boxes.filter((_, m) => m !== k); const clear = Math.min(...others.map((o) => { const q = [0, 0]; q[run2] = v; q[off] = value; return outOf(o, q); }).map((d) => d - leg), Infinity);
        if (clear <= 0) continue;
        const dirs = isWeb ? [[0, 0, 1], [1, 0, 0]] : [[0, 0, 1], [0, 1, 0]];
        take('plate', clear >= t, [0.4, 1].map((f) => [v, leg + (f * t) / rise]), [dirs, dirs], read);
      }
    }
  });
  const highest = (side, load, keep) => Math.max(...out[side][load].filter(keep).map((r) => r.range));
  const result = Object.fromEntries(['pipe', 'plate'].map((side) => [side, each((l) => highest(side, l, (r) => r.clearOf))]));
  const corner = each((l) => Math.max(...['pipe', 'plate'].map((side) => highest(side, l, () => true))) / Math.max(result.pipe[l], result.plate[l]) - 1);
  return { elements: elements.length, ...result, corner };
}

const SIDES = {
  solid,
  app(model) {
    const results = [0, 1, 2].map((level) => solveShoeFe(shoeOf(model), { level, weldLink: SHOE_WELD_RIGID }));
    const read = (rows, l) => results.map((r) => Math.max(...rows(r, { [l]: 1 }).map((x) => x.range)));
    return { unknowns: results.map((r) => r.mesh.unknowns), pipe: each((l) => read(shoeStationRanges, l)), plate: each((l) => read(shoePlateRanges, l)) };
  },
};

async function main() {
  const again = process.argv.includes('--app'); const kept = again ? JSON.parse(readFileSync(PAGE, 'utf8')) : null;
  const version = again ? kept.calculix : ccxVersion();
  if (!version) { console.error('CalculiX is not installed: nothing was run.'); process.exit(1); }
  const root = resolve(option('--out', 'reports/calculix-solid/shoes-crossed')); mkdirSync(root, { recursive: true });
  const names = Object.keys(MODELS);
  const got = await runJobs(fileURLToPath(import.meta.url), [...(again ? [] : [...AGAIN.map((n) => [n, 'solid', root, 1]), ...names.map((n) => [n, 'solid', root, 0])]), ...names.map((n) => [n, 'app', root, 0])], Number(option('--jobs', '2')));
  const find = (name, side, mesh = 0) => got.find(([a]) => a[0] === name && a[1] === side && a[3] === mesh)?.[1];
  const problems = [];
  const rows = names.map((name) => {
    const old = kept?.rows.find((r) => r.name === name); const own = old?.solid ?? find(name, 'solid'); const finer = find(name, 'solid', 1);
    const moved = old?.finer ?? (finer && Object.fromEntries(['pipe', 'plate'].map((k) => [k, each((l) => finer[k][l] / own[k][l] - 1)])));
    for (const [k, by] of Object.entries(moved ?? {})) for (const [l, v] of Object.entries(by)) if (!(Math.abs(v) <= MESH)) problems.push(`${name}, ${k}, ${l}: a finer mesh moves it by ${(100 * v).toFixed(1)} %.`);
    return { ...MODELS[name], solid: own, app: find(name, 'app'), ...(moved ? { finer: moved } : {}) };
  });
  const three = (f) => CASES.map((l) => `${l} ${f(l).toFixed(2)}`).join(' ');
  for (const r of rows) console.log(`${r.name.padEnd(12)} ${['pipe', 'plate'].map((k) => `${k} ${three((l) => r.app[k][l][1] / r.solid[k][l])}`).join('  ')}  higher ${three((l) => Math.max(r.app.pipe[l][1], r.app.plate[l][1]) / Math.max(r.solid.pipe[l], r.solid.plate[l]))}  corner ${three((l) => r.solid.corner[l])}`);
  console.log('(the app\'s shown mesh over the solid; corner: the solid beside an inside corner, over its highest elsewhere, less one)');
  const record = { schema: 'solid-shoes-crossed/1', date: kept?.date ?? new Date().toISOString().slice(0, 10), calculix: version, rows };
  if (process.argv.includes('--write')) writeFileSync(PAGE, `${JSON.stringify(record, null, 1)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every solid that was solved again has settled.');
  if (problems.length) process.exit(1);
}

if (process.argv[2] === '--one') {
  const [name, side, root, mesh] = process.argv.slice(3);
  answer(SIDES[side](MODELS[name], root, Number(mesh)));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
