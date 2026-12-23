/**
 * The app's joint stresses against the solid model, size by size: beside a trunnion, at a trunnion's or a branch's fillet
 * weld, and round the nozzle check's attachment. See README.md.
 *   node tools/calculix/solid/sizes.mjs     every size, both codes; exit 1 on any failure
 *   --app     only the app's side again, beside the solids already in public/calculix/sizes.json: after a change to the app
 *   --write   also write public/calculix/sizes.json, which the results page shows
 *   --out <folder> (default reports/calculix-solid/sizes, not committed)   --jobs <n> (default 3)
 * Not part of the gate and not run in CI. It judges nothing about the app; it fails when a finer mesh moves a solid's stress by more than MESH.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { branchFeInput } from '../../../src/app/branch/branch-fe.js';
import { solveNozzleShell, wrcLoadsToShell } from '../../../src/app/lafea/nozzle-shell.js';
import { solveTrunnionFe } from '../../../src/app/trunnion/trunnion-fe.js';
import { VESSEL_FE_OPTIONS } from '../../../src/app/wrc/vessel-fe.js';
import { ccxVersion } from '../lib/ccx.mjs';
import { answer, option, runJobs } from './jobs.mjs';
import { solidTee } from './tee.mjs';

const PAGE = join(dirname(fileURLToPath(import.meta.url)), '../../../public/calculix/sizes.json');
const MESH = 0.03;
/** One pipe outside diameter and length for every size: only the ratios matter. mm. */
const PIPE = { outsideDiameter: 254, length: 990.6 }; const ARM = 355.6;
const NU = 0.3;
const FINE = [{ side: 6, wall: 3, pad: 1, tube: 2, fine: 0.15, coarse: 1.5, blend: 0.12 }, { side: 8, wall: 4, pad: 2, tube: 2, fine: 0.1, coarse: 1.3, blend: 0.12 }];

/**
 * radius: the pipe's mean radius ÷ its whole wall (with the pad); size: d/D, or for a nozzle r0/Rm; tube: the tube's wall ÷ the pipe's;
 * pad: the pad's share of the whole wall; leg: the fillet's leg ÷ the pipe's wall; again: also solved on the finer mesh.
 */
const cross = (radii, sizes, rest = {}) => radii.flatMap((radius) => sizes.map((size) => ({ radius, size, ...rest })));
const FAMILIES = {
  trunnion: [...cross([3, 5, 10, 20], [0.35, 0.55, 0.75], { tube: 0.5 }), { radius: 5, size: 0.55, tube: 1 }, { radius: 10, size: 0.55, tube: 1 }, { radius: 10, size: 0.75, tube: 1 },
    { radius: 5, size: 0.55, tube: 0.5, pad: 0.33 }, { radius: 10, size: 0.55, tube: 0.5, pad: 0.33 }, { radius: 10, size: 0.75, tube: 0.5, pad: 0.33 }],
  'trunnion-weld': [[10, 0.55], [10, 0.75], [20, 0.55]].map(([radius, size]) => ({ radius, size, tube: 0.5, leg: 0.5 })),
  'branch-weld': [[5, 0.55, 0.5], [10, 0.35, 0.5], [10, 0.55, 0.5], [10, 0.75, 0.5], [10, 0.75, 1], [20, 0.35, 0.5], [20, 0.55, 0.5], [20, 0.75, 0.5]].map(([radius, size, tube]) => ({ radius, size, tube, leg: 0.5 })),
  nozzle: [...cross([5, 10, 20, 40, 48, 60, 80], [0.2, 0.35, 0.5]), ...cross([30], [0.35, 0.5]), ...cross([100], [0.2, 0.35])],
};
const AGAIN = ['trunnion 10 0.55 0.5', 'trunnion 3 0.75 0.5', 'trunnion-weld 10 0.55 0.5', 'branch-weld 10 0.55 0.5', 'nozzle 10 0.5', 'nozzle 40 0.5'];
const nameOf = (family, s) => [family, s.radius, s.size, s.tube, s.pad && `pad ${s.pad}`].filter(Boolean).join(' ');
const SIZES = Object.fromEntries(Object.entries(FAMILIES).flatMap(([family, list]) => list.map((s) => [nameOf(family, s), { family, ...s }])));

/** The trunnion model's input for a size; a nozzle's attachment is a full bar. */
function inputOf({ family, radius, size, tube = 0, pad = 0, leg = 0 }) {
  const D = PIPE.outsideDiameter; const whole = D / 2 / (radius + 0.5); const T = whole * (1 - pad);
  const base = { pipeOutsideDiameter: D, pipeWall: T, pipeLength: PIPE.length };
  if (family === 'nozzle') { const r0 = size * (D - T) / 2; return { ...base, trunnionOutsideDiameter: 2 * r0, trunnionWall: 0, arm: 1.5 * r0 }; }
  const d = size * D;
  if (family === 'branch-weld') return { ...branchFeInput({ runOutsideDiameter: D, runWall: T, branchOutsideDiameter: d, branchWall: T * tube, branchLength: 1.2 * d, runLength: PIPE.length }), weldLeg: leg * T };
  return { ...base, trunnionOutsideDiameter: d, trunnionWall: T * tube, arm: ARM, ...(pad ? { pad: { width: 1.6 * whole + 20, thickness: whole * pad } } : {}), ...(leg ? { weldLeg: leg * T } : {}) };
}

/** surface: 'load:place face:h or x' to stress. What the page shows of it, by load. */
function shownOf(family, surface) {
  if (family === 'trunnion') return { FA: surface['FA:Du:h'], MC: surface['MC:Du:h'] }; // round the pipe beside the trunnion, outside
  const intensity = (at) => { const [h, x] = [surface[`${at}:h`], surface[`${at}:x`]]; return Math.max(Math.abs(h), Math.abs(x), Math.abs(h - x)); };
  const largest = (load, places) => Math.max(...places.flatMap((p) => [`${load}:${p}u`, `${load}:${p}l`]).map(intensity));
  return { FA: largest('FA', ['A', 'D']), MC: largest('MC', ['D']), ML: largest('ML', ['A']) };
}
const PLACES = [['FA', 'A'], ['FA', 'D'], ['ML', 'A'], ['MC', 'D']].flatMap(([load, p]) => [[load, `${p}u`], [load, `${p}l`]]);
const surfaceOf = (point, along) => Object.fromEntries(PLACES.flatMap(([load, p]) => [[`${load}:${p}:h`, point(load, p).circumferential], [`${load}:${p}:x`, point(load, p)[along]]]));

const SIDES = {
  solid: (s, root, mesh) => shownOf(s.family, solidTee(root, 'size', inputOf(s), { L: PIPE.length, nu: NU, points: true, mesh: FINE[mesh] }).surface),
  app(s) {
    if (s.family === 'nozzle') {
      const { pipeOutsideDiameter: D, pipeWall: T, trunnionOutsideDiameter: d } = inputOf(s);
      const r = solveNozzleShell({ meanRadius: (D - T) / 2, thickness: T, attachmentRadius: d / 2, length: PIPE.length, station: PIPE.length / 2 },
        { FA: wrcLoadsToShell({ P: -1000 }), MC: wrcLoadsToShell({ Mc: 1e6 }), ML: wrcLoadsToShell({ Ml: -1e6 }) }, { ...VESSEL_FE_OPTIONS });
      return shownOf(s.family, surfaceOf((load, p) => r.cases.find((c) => c.loadCaseId === load).points.find((q) => q.location === p), 'longitudinal'));
    }
    const read = (weldLink) => {
      const r = solveTrunnionFe({ ...inputOf(s), ...(s.leg ? { weldLink } : {}) }, { level: 1, poissonRatio: NU });
      return shownOf(s.family, surfaceOf((load, p) => r.cases[load].points.find((q) => q.place === 'WELD' && q.location === p), 'totalLongitudinal'));
    };
    return s.leg ? { line: read('LINE'), rigid: read('RIGID') } : read();
  },
};

async function main() {
  const root = resolve(option('--out', 'reports/calculix-solid/sizes')); mkdirSync(root, { recursive: true });
  const appOnly = process.argv.includes('--app'); const version = ccxVersion();
  if (!version && !appOnly) { console.error('CalculiX is not installed: nothing was run.'); process.exit(1); }
  const names = Object.keys(SIZES); const folder = (name, mesh) => join(root, `${name.replaceAll(' ', '_')}-${mesh}`);
  const old = appOnly ? JSON.parse(readFileSync(PAGE, 'utf8')) : null;
  const queue = [...(appOnly ? [] : [...AGAIN.map((n) => [n, 'solid', folder(n, 1), 1]), ...names.map((n) => [n, 'solid', folder(n, 0), 0])]), ...names.map((n) => [n, 'app', root, 0])];
  const got = await runJobs(fileURLToPath(import.meta.url), queue, Number(option('--jobs', '3')));
  const find = (name, side, mesh = 0) => got.find(([a]) => a[0] === name && a[1] === side && a[3] === mesh)?.[1];
  const rows = names.map((name) => {
    const before = old?.rows.find((r) => r.name === name); const solid = before?.solid ?? find(name, 'solid'); const finer = find(name, 'solid', 1);
    return { name, ...SIZES[name], solid, app: find(name, 'app'), ...(before?.finer ? { finer: before.finer } : finer ? { finer: Object.fromEntries(Object.keys(solid).map((k) => [k, finer[k] / solid[k] - 1])) } : {}) };
  });
  const problems = rows.flatMap((r) => Object.entries(r.finer ?? {}).filter(([, v]) => !(Math.abs(v) <= MESH)).map(([k, v]) => `${r.name}, ${k}: a finer mesh moves it by ${(v * 100).toFixed(1)} %.`));
  const off = (from, to) => Object.keys(to).map((k) => `${k} ${((from[k] / to[k] - 1) * 100).toFixed(0).padStart(4)} %`).join('  ');
  for (const r of rows) console.log(`${r.name.padEnd(30)} ${r.leg ? `line ${off(r.app.line, r.solid)}   rigid ${off(r.app.rigid, r.solid)}` : off(r.app, r.solid)}`);
  const today = new Date().toISOString().slice(0, 10);
  const record = { schema: 'solid-sizes/1', date: old?.date ?? today, appDate: today, calculix: old?.calculix ?? version, pipe: PIPE, plate: VESSEL_FE_OPTIONS.plugFactor, rows };
  writeFileSync(join(root, 'sizes.json'), `${JSON.stringify(record, null, 1)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every solid that was solved again has settled.');
  if (problems.length) process.exit(1);
  if (process.argv.includes('--write')) writeFileSync(PAGE, `${JSON.stringify(record, null, 1)}\n`);
}

if (process.argv[2] === '--one') {
  const [name, side, root, mesh] = process.argv.slice(3);
  const values = SIDES[side](SIZES[name], root, Number(mesh));
  for (const v of Object.values(values).flatMap((x) => (typeof x === 'object' ? Object.values(x) : [x]))) if (!Number.isFinite(v)) throw new Error(`${name}, ${side}: a stress has no number.`);
  answer(values);
} else await main();
