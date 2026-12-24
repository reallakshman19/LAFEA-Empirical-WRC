/**
 * The app's joint stresses against the solid model, size by size: beside a trunnion, at a trunnion's or a branch's fillet
 * weld (both joints the tabs compare, and the tabs' main run, which has no weld), and round the nozzle check's attachment.
 * See README.md.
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
import { DEFAULT_TRUNNION_CASE } from '../../../src/app/trunnion/trunnion-case.js';
import { feTrunnionInput } from '../../../src/app/trunnion/trunnion-compare.js';
import { buildTrunnionFe, solveTrunnionFe, weldToeRead } from '../../../src/app/trunnion/trunnion-fe.js';
import { ROUND_FE_OPTIONS } from '../../../src/app/wrc/vessel-fe.js';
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
 * pad: the pad's share of the whole wall; leg: the fillet's leg ÷ the pipe's wall.
 */
const cross = (radii, sizes, rest = {}) => radii.flatMap((radius) => sizes.map((size) => ({ radius, size, ...rest })));
/** The Trunnion tab's own example, on its pad, with two legs (mm): its trunnion's wall, and 20. The app holds no leg for it. */
const EXAMPLE = feTrunnionInput(DEFAULT_TRUNNION_CASE); const EXAMPLE_LEGS = [EXAMPLE.trunnionWall, 20];
function exampleSize(leg) {
  const { pipeOutsideDiameter: D, pipeWall: T, trunnionOutsideDiameter: d, trunnionWall, pad } = EXAMPLE; const whole = T + pad.thickness; const round = (v) => Number(v.toFixed(2));
  return { radius: round((D / 2 + pad.thickness - whole / 2) / whole), size: round(d / D), tube: round(trunnionWall / T), pad: round(pad.thickness / whole), leg: round(leg / T), example: leg };
}
const FAMILIES = {
  trunnion: [...cross([3, 5, 10, 20], [0.35, 0.55, 0.75], { tube: 0.5 }), { radius: 5, size: 0.55, tube: 1 }, { radius: 10, size: 0.55, tube: 1 }, { radius: 10, size: 0.75, tube: 1 },
    { radius: 5, size: 0.55, tube: 0.5, pad: 0.33 }, { radius: 10, size: 0.55, tube: 0.5, pad: 0.33 }, { radius: 10, size: 0.75, tube: 0.5, pad: 0.33 }],
  'trunnion-weld': [...[[3, 0.55], [5, 0.55], [5, 0.75], [10, 0.55], [10, 0.75], [20, 0.55], [20, 0.75]].map(([radius, size]) => ({ radius, size, tube: 0.5, leg: 0.5 })),
    { radius: 10, size: 0.55, tube: 1, leg: 0.5 }, { radius: 10, size: 0.55, tube: 0.5, leg: 0.25 }, { radius: 10, size: 0.55, tube: 0.5, leg: 1 }, { radius: 5, size: 0.75, tube: 0.5, leg: 1 }, ...EXAMPLE_LEGS.map(exampleSize)],
  'branch-weld': [[5, 0.55, 0.5], [10, 0.35, 0.5], [10, 0.55, 0.5], [10, 0.75, 0.5], [10, 0.75, 1], [20, 0.35, 0.5], [20, 0.55, 0.5], [20, 0.75, 0.5]].map(([radius, size, tube]) => ({ radius, size, tube, leg: 0.5 })),
  nozzle: [...cross([5, 10, 20, 40, 48, 60, 80], [0.2, 0.35, 0.5]), ...cross([30], [0.35, 0.5]), ...cross([100], [0.2, 0.35])],
};
const AGAIN = ['trunnion 10 0.55 0.5', 'trunnion 3 0.75 0.5', 'trunnion-weld 5 0.75 0.5', 'trunnion-weld 10 0.55 0.5', `trunnion-weld example leg ${EXAMPLE_LEGS[0]}`, 'branch-weld 10 0.55 0.5', 'nozzle 10 0.5', 'nozzle 40 0.5'];
const nameOf = (family, s) => (s.example ? `${family} example leg ${s.example}` : [family, s.radius, s.size, s.tube, s.pad && `pad ${s.pad}`, s.leg && s.leg !== 0.5 && `leg ${s.leg}`].filter(Boolean).join(' '));
const SIZES = Object.fromEntries(Object.entries(FAMILIES).flatMap(([family, list]) => list.map((s) => [nameOf(family, s), { family, ...s }])));

/** The trunnion model's input for a size; a nozzle's attachment is a full bar. */
function inputOf({ family, radius, size, tube = 0, pad = 0, leg = 0, example }) {
  if (example) return { ...EXAMPLE, weldLeg: example };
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

/** The stress across the toe, its size: along the pipe at A and B, round it at C and D. The tabs' hot spot, as a fatigue check takes it. */
const ACROSS = { FA: ['FA:Au:x', 'FA:Al:x', 'FA:Du:h', 'FA:Dl:h'], MC: ['MC:Du:h', 'MC:Dl:h'], ML: ['ML:Au:x', 'ML:Al:x'] };
const largestOf = (values) => Math.max(...values.map(Math.abs));

const SIDES = {
  solid(s, root, mesh) {
    const input = inputOf(s); const L = s.example ? buildTrunnionFe(EXAMPLE, { level: 1 }).geometry.L : PIPE.length;
    const { surface } = solidTee(root, 'size', input, { L, nu: NU, points: true, mesh: { ...FINE[mesh], ...(s.example ? { pad: FINE[mesh].pad + 1 } : {}) } }); // the example's pad is thick
    return { ...shownOf(s.family, surface), ...(s.leg ? { across: Object.fromEntries(Object.entries(ACROSS).map(([load, at]) => [load, largestOf(at.map((k) => surface[k]))])) } : {}) };
  },
  app(s) {
    if (s.family === 'nozzle') {
      const { pipeOutsideDiameter: D, pipeWall: T, trunnionOutsideDiameter: d } = inputOf(s);
      const r = solveNozzleShell({ meanRadius: (D - T) / 2, thickness: T, attachmentRadius: d / 2, length: PIPE.length, station: PIPE.length / 2 },
        { FA: wrcLoadsToShell({ P: -1000 }), MC: wrcLoadsToShell({ Mc: 1e6 }), ML: wrcLoadsToShell({ Ml: -1e6 }) }, { ...ROUND_FE_OPTIONS });
      return shownOf(s.family, surfaceOf((load, p) => r.cases.find((c) => c.loadCaseId === load).points.find((q) => q.location === p), 'longitudinal'));
    }
    const solve = (more) => solveTrunnionFe({ ...inputOf(s), ...more }, { level: 1, poissonRatio: NU });
    const read = (r) => shownOf(s.family, surfaceOf((load, p) => r.cases[load].points.find((q) => q.place === 'WELD' && q.location === p), 'totalLongitudinal'));
    /** Beside a large trunnion on a thick wall the app has no stress to read (toeBeside): null, under the loads whose largest needs it. */
    const known = (r, values) => (weldToeRead(r) ? values : Object.fromEntries(Object.entries(values).map(([load, v]) => [load, Number.isFinite(v) ? v : null])));
    if (!s.leg) { const r = solve(); return known(r, read(r)); }
    const across = (r) => Object.fromEntries(Object.keys(ACROSS).map((load) => [load, largestOf(r.cases[load].points.filter((q) => q.place === 'WELD').map((q) => (/^[AB]/.test(q.location) ? q.totalLongitudinal : q.circumferential)))]));
    const [line, rigid, main] = [solve({ weldLink: 'LINE' }), solve({ weldLink: 'RIGID' }), solve({ weldLeg: undefined })];
    return { line: known(line, read(line)), rigid: read(rigid), acrossMain: known(main, across(main)), acrossRigid: across(rigid) };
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
    const before = old?.rows.find((r) => r.name === name); const { across, ...solid } = appOnly ? { ...before.solid, across: before.across?.solid } : find(name, 'solid');
    const { across: finerAcross, ...finer } = find(name, 'solid', 1) ?? {}; const moves = (from, to) => Object.fromEntries(Object.keys(to).map((k) => [k, to[k] / from[k] - 1]));
    const moved = appOnly ? before.finer : finer.FA && { ...moves(solid, finer), ...(finerAcross ? Object.fromEntries(Object.entries(moves(across, finerAcross)).map(([k, v]) => [`${k} across`, v])) : {}) };
    const { acrossMain: main, acrossRigid: rigid, ...app } = find(name, 'app');
    return { name, ...SIZES[name], solid, app, ...(across ? { across: { solid: across, main, rigid } } : {}), ...(moved ? { finer: moved } : {}) };
  });
  const problems = rows.flatMap((r) => Object.entries(r.finer ?? {}).filter(([, v]) => !(Math.abs(v) <= MESH)).map(([k, v]) => `${r.name}, ${k}: a finer mesh moves it by ${(v * 100).toFixed(1)} %.`));
  const off = (from, to) => Object.keys(to).map((k) => `${k} ${from[k] === null ? 'none' : ((from[k] / to[k] - 1) * 100).toFixed(0).padStart(4)} %`).join('  ');
  for (const r of rows) console.log(`${r.name.padEnd(30)} ${r.leg ? `line ${off(r.app.line, r.solid)}   rigid ${off(r.app.rigid, r.solid)}` : off(r.app, r.solid)}`);
  console.log('\nAcross the toe, against the welded solid');
  for (const r of rows.filter((x) => x.across)) console.log(`${r.name.padEnd(38)} no weld ${off(r.across.main, r.across.solid)}   rigid ${off(r.across.rigid, r.across.solid)}`);
  const today = new Date().toISOString().slice(0, 10);
  const record = { schema: 'solid-sizes/1', date: old?.date ?? today, appDate: today, calculix: old?.calculix ?? version, pipe: PIPE, plate: ROUND_FE_OPTIONS.plugFactor, rows };
  writeFileSync(join(root, 'sizes.json'), `${JSON.stringify(record, null, 1)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every solid that was solved again has settled.');
  if (problems.length) process.exit(1);
  if (process.argv.includes('--write')) writeFileSync(PAGE, `${JSON.stringify(record, null, 1)}\n`);
}

if (process.argv[2] === '--one') {
  const [name, side, root, mesh] = process.argv.slice(3);
  const values = SIDES[side](SIZES[name], root, Number(mesh));
  for (const v of Object.values(values).flatMap((x) => (x && typeof x === 'object' ? Object.values(x) : [x]))) if (v !== null && !Number.isFinite(v)) throw new Error(`${name}, ${side}: a stress has no number.`);
  answer(values);
} else await main();
