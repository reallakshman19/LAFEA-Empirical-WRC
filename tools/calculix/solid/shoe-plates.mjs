/**
 * The stress beside a shoe plate's weld, on the plate and on the pipe, of a CalculiX solid against the Pipe shoe tab's own shells (shoe-fe.js):
 * one web along the pipe or one gusset round it, with a fillet weld all round (lug-weld.mjs's block, as thin as the plate), its top held rigid as
 * the shoe's base, under W, WL and WC at the top. See README.md.
 *   node tools/calculix/solid/shoe-plates.mjs   every model; exit 1 on any failure
 *   --write   also write tools/calculix/solid/shoe-plates.json   --app   keep the solids' numbers and run only the app's side again
 *   --out <folder> (default reports/calculix-solid/shoe-plates, not committed)   --jobs <n> (default 2)
 * Not part of the gate and not run in CI. It judges nothing about the app; it fails when a finer mesh moves a solid's stress by more than MESH.
 *
 * For each load of 1 kN: the largest hot-spot range as the fatigue screen takes it (toeRange), MPa. The solid's the whole way round the toe; the
 * app's on its three meshes as the screen's rows have it, with the weld in the model: `pipe` (shoeStationRanges), `plate` a weld's leg up the plate (shoePlateRanges).
 * `line`: what the model without a weld read on its shown mesh until ADV/FEA-71 (docs/FATIGUE.md section 13), kept as the record; nothing solves it again.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shoePlateRanges, shoeStationRanges } from '../../../src/app/fatigue/fatigue-ranges.js';
import { toeRange } from '../../../src/app/fatigue/hot-spot-range.js';
import { SHOE_WELD_RIGID, solveShoeFe } from '../../../src/app/shoe/shoe-fe.js';
import { ccxVersion } from '../lib/ccx.mjs';
import { answer, option, runJobs } from './jobs.mjs';
import { solidWeldedLug } from './lug-weld.mjs';

const PAGE = join(dirname(fileURLToPath(import.meta.url)), 'shoe-plates.json');
const MESH = 0.03; const RM = 120; const LOADS = { W: ['FA', -1], WL: ['FL', 1], WC: ['FC', 1] };
const FINE = [{}, { fine: 0.17, wall: 3, side: 0.55, turn: 6, coarse: 0.8 }];
/** Mean radius ÷ wall, the plate's length ÷ mean radius, its thickness and the weld's leg ÷ wall, the shoe's height ÷ mean radius. */
const plate = (kind, radius, length, thickness, leg, height) => ({ kind, radius, length, thickness, leg, height });
const LIST = [
  plate('web', 10, 0.8, 0.8, 0.6, 0.8), plate('web', 10, 1, 0.5, 0.5, 0.8), plate('web', 14, 2.3, 1.1, 0.65, 1.5), plate('web', 20, 1, 1, 0.6, 0.8), plate('web', 20, 2, 1, 0.6, 0.8),
  plate('gusset', 10, 0.8, 0.8, 0.6, 0.8), plate('gusset', 14, 0.9, 1.1, 0.65, 1.5), plate('gusset', 20, 1, 1, 0.6, 0.8), plate('gusset', 20, 0.6, 1, 0.6, 0.8),
];
const nameOf = (p) => `${p.kind} ${p.radius} ${p.length} ${p.thickness} leg ${p.leg}`;
const MODELS = Object.fromEntries(LIST.map((p) => [nameOf(p), p]));
/** Solved again on a finer mesh. */
const AGAIN = ['web 10 0.8 0.8 leg 0.6', 'gusset 10 0.8 0.8 leg 0.6'];
const each = (f) => Object.fromEntries(Object.keys(LOADS).map((l) => [l, f(l)]));
const top = (list) => Math.max(...list.map((p) => toeRange(p).range));

/** The plate's own middle is the pipe's top; mm. */
export function shoeOf({ kind, radius, length, thickness, leg, height }) {
  const T = RM / radius;
  return { outsideDiameter: 2 * RM + T, wall: T, plates: [{ kind, x: 0, y: 0, length: length * RM, thickness: thickness * T }], height: height * RM, pad: null, weldLeg: leg * T };
}
const SIDES = {
  solid(p, root, mesh) {
    const shoe = shoeOf(p); const { length, thickness, kind } = shoe.plates[0]; const Ro = shoe.outsideDiameter / 2; const [round, along] = kind === 'web' ? [thickness, length] : [length, thickness];
    const L = Math.ceil(((kind === 'web' ? length : thickness) + 4 * Ro) / 10) * 10; // the app's own pipe length (buildShoeFe)
    const r = solidWeldedLug(root, `${nameOf(p).replaceAll(' ', '_')}-${mesh}`, { Rm: RM, T: shoe.wall, halfRound: RM * Math.asin(round / 2 / Ro), halfAlong: along / 2, leg: shoe.weldLeg, corner: 0.2 * thickness, height: shoe.height, L }, { nu: 0.3, mesh: FINE[mesh] });
    return { elements: r.elements, pipe: each((l) => top(r.run[LOADS[l][0]])), plate: each((l) => top(r.lug[LOADS[l][0]])) };
  },
  app(p) {
    const results = [0, 1, 2].map((level) => solveShoeFe(shoeOf(p), { level, weldLink: SHOE_WELD_RIGID }));
    const read = (rows, l) => results.map((r) => Math.max(...rows(r, { [l]: 1 }).map((x) => x.range)));
    return { unknowns: results.map((r) => r.mesh.unknowns), pipe: each((l) => read(shoeStationRanges, l)), plate: each((l) => read(shoePlateRanges, l)) };
  },
};

async function main() {
  const again = process.argv.includes('--app'); const kept = again ? JSON.parse(readFileSync(PAGE, 'utf8')) : null;
  const version = again ? kept.calculix : ccxVersion();
  if (!version) { console.error('CalculiX is not installed: nothing was run.'); process.exit(1); }
  const root = resolve(option('--out', 'reports/calculix-solid/shoe-plates')); mkdirSync(root, { recursive: true });
  const names = Object.keys(MODELS);
  const got = await runJobs(fileURLToPath(import.meta.url), [...(again ? [] : [...AGAIN.map((n) => [n, 'solid', root, 1]), ...names.map((n) => [n, 'solid', root, 0])]), ...names.map((n) => [n, 'app', root, 0])], Number(option('--jobs', '2')));
  const find = (name, side, mesh = 0) => got.find(([a]) => a[0] === name && a[1] === side && a[3] === mesh)?.[1];
  const problems = [];
  const rows = names.map((name) => {
    const old = kept?.rows.find((r) => r.name === name); const solid = old?.solid ?? find(name, 'solid'); const finer = find(name, 'solid', 1);
    const moved = old?.finer ?? (finer && Object.fromEntries(['pipe', 'plate'].map((k) => [k, each((l) => finer[k][l] / solid[k][l] - 1)])));
    for (const [k, by] of Object.entries(moved ?? {})) for (const [l, v] of Object.entries(by)) if (!(Math.abs(v) <= MESH)) problems.push(`${name}, ${k}, ${l}: a finer mesh moves it by ${(100 * v).toFixed(1)} %.`);
    return { name, ...MODELS[name], solid, app: find(name, 'app'), ...(old?.line ? { line: old.line } : {}), ...(moved ? { finer: moved } : {}) };
  });
  for (const r of rows) console.log(`${r.name.padEnd(28)} ${['pipe', 'plate'].map((k) => `${k} ${Object.keys(LOADS).map((l) => `${l} ${(r.app[k][l][1] / r.solid[k][l]).toFixed(2)}`).join(' ')}`).join('  ')}  plate/pipe in the solid ${Object.keys(LOADS).map((l) => (r.solid.plate[l] / r.solid.pipe[l]).toFixed(1)).join(' ')}`);
  console.log('(the app\'s shown mesh over the solid)');
  const record = { schema: 'solid-shoe-plates/1', date: kept?.date ?? new Date().toISOString().slice(0, 10), calculix: version, rows };
  if (process.argv.includes('--write')) writeFileSync(PAGE, `${JSON.stringify(record, null, 1)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every solid that was solved again has settled.');
  if (problems.length) process.exit(1);
}

if (process.argv[2] === '--one') {
  const [name, side, root, mesh] = process.argv.slice(3);
  answer(SIDES[side](MODELS[name], root, Number(mesh)));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
