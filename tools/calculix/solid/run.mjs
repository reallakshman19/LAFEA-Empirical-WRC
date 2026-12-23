/**
 * The solid model: which shell code is nearer on the shell cases that miss, or are on walls too thick for a shell? See README.md.
 *   node tools/calculix/solid/run.mjs           every model on two meshes, and a thin-wall control; exit 1 on any failure
 *   --write     also write public/calculix/solid.json, which the results page shows
 *   --out <folder> (default reports/calculix-solid, not committed)   --jobs <n> (default 3)
 * Not part of the gate and not run in CI: it changes no mark. Fails when a finer mesh moves a value by more than MESH, or
 * when, on thin walls, its bending flexibility is not the CalculiX shells' within CONTROL.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { feTrunnionInput } from '../../../src/app/trunnion/trunnion-compare.js';
import { DEFAULT_TRUNNION_CASE } from '../../../src/app/trunnion/trunnion-case.js';
import { buildTrunnionFe, solveTrunnionFe, trunnionFlexibility } from '../../../src/app/trunnion/trunnion-fe.js';
import { branchFeInput, branchIndices } from '../../../src/app/branch/branch-fe.js';
import * as branch from '../cases/branch.mjs';
import { solveTee } from '../cases/tee.mjs';
import * as trunnion from '../cases/trunnion.mjs';
import { ccxVersion } from '../lib/ccx.mjs';
import { solidShoe } from './shoe.mjs';
import { solidTee } from './tee.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = join(HERE, '../../../public/calculix/solid.json');
const MESH = 0.03; const CONTROL = 0.01;
/** The control's walls, as a share of the example's: the pipe with its pad is then 4 mm on a 113 mm mean radius. */
const THIN = 0.1;
const KEYS = ['inPlane', 'outOfPlane', 'torsion'];
const SPOTS = { Cu: ['FA:Cu', 'FA', 'circumferential'], Cl: ['FA:Cl', 'FA', 'circumferential'], Au: ['ML:Au', 'ML', 'totalLongitudinal'], Al: ['ML:Al', 'ML', 'totalLongitudinal'], Du: ['MC:Du', 'MC', 'circumferential'], Dl: ['MC:Dl', 'MC', 'circumferential'] };
const FLEX = [{ side: 5, fine: 0.35, coarse: 1.5 }, { side: 7, fine: 0.25, coarse: 1.1 }];
const STRESS = [{ side: 5, wall: 3, pad: 1, fine: 0.2, coarse: 1.5 }, { side: 6, wall: 4, pad: 2, fine: 0.12, coarse: 1.5 }];

const example = (f = 1) => {
  const i = feTrunnionInput(DEFAULT_TRUNNION_CASE);
  return { ...i, pipeWall: i.pipeWall * f, trunnionWall: i.trunnionWall * f, pad: { ...i.pad, thickness: i.pad.thickness * f } };
};
const lengthOf = (input) => buildTrunnionFe(input, { level: 1 }).geometry.L;
const named = (id, k) => Object.fromEntries(KEYS.map((key) => [`${id}:${key}`, k[key]]));
const spots = (id, from) => Object.fromEntries(Object.entries(SPOTS).map(([p, [key, load]]) => [`${id}:${load}:${p}`, from[key]]));

/** Each job gives { rows: { id: value } } in the comparison's own row ids; mesh 0 is the coarser, 1 the one recorded. */
const JOBS = {
  ...Object.fromEntries(Object.entries(trunnion.EPRI).map(([id, dims]) => [`trunnion ${id}`, (root, mesh) => {
    const input = trunnion.inputOf(dims);
    return named(id, trunnion.flexibility(input, input.pipeLength, solidTee(root, id, input, { L: input.pipeLength, nu: 0.3, mesh: FLEX[mesh] }).cases));
  }])),
  'trunnion EX': (root, mesh) => {
    const input = example(); const L = lengthOf(input);
    const r = solidTee(root, 'EX', input, { L, nu: 0.3, points: true, mesh: STRESS[mesh] });
    return { ...named('EX', trunnion.flexibility(input, L, r.cases)), ...spots('EX', r.toe) };
  },
  ...Object.fromEntries(branch.MODELS.map((id) => [`branch ${id}`, (root, mesh) => {
    const spec = branch.specOf(id); const none = { tube: { stressIntensity: 0 }, pipe: { stressIntensity: 0 } };
    const r = solidTee(root, `B${id}`, branchFeInput(spec), { L: spec.runLength, nu: branch.NU, mesh: FLEX[mesh] });
    const cases = Object.fromEntries(Object.entries(r.cases).map(([c, v]) => [c, { ...v, junction: none }]));
    return named(id, branchIndices({ geometry: { H: spec.branchLength, L: spec.runLength, runEnds: 'one' }, cases }, spec).k);
  }])),
  'shoe toe': (root, mesh) => pickShoe(solidShoe(root, 'shoe', mesh ? {} : { fine: 5, coarse: 30, wall: 2, pad: 2 })),
  'shoe shellSpot': (root, mesh) => pickShoe(solidShoe(root, 'shoe-centred', { centred: true, ...(mesh ? { pad: 2 } : { fine: 5, coarse: 30, wall: 2, pad: 2 }) })),
  'control solid': (root, mesh) => {
    const input = example(THIN); const L = lengthOf(input);
    const r = solidTee(root, 'thin', input, { L, nu: 0.3, centred: true, points: true, mesh: { side: mesh ? 8 : 6, wall: 1, pad: 1, tube: 1, fine: mesh ? 0.2 : 0.35, coarse: 1.5 } });
    return { ...named('EX', trunnion.flexibility(input, L, r.cases)), ...spots('EX', r.shellSpot) };
  },
  // A finer shell mesh than the comparison's: on walls this thin that one is too coarse inside the tube (-1.1 % on out-of-plane k).
  'control calculix': (root) => {
    const input = example(THIN); const L = lengthOf(input);
    const r = solveTee(root, 'thin-shell', input, { L, nu: 0.3, cases: ['ML', 'MC', 'MT', 'FA'], points: true, mesh: { saddle: { side: 14, coarse: 0.35, inner: 8 }, run: { threads: 1 } } });
    return { ...named('EX', trunnion.flexibility(input, L, r.cases)), ...Object.fromEntries(Object.entries(SPOTS).map(([p, [, load, key]]) => [`EX:${load}:${p}`, r.cases[load].points[`WELD:${p}:${key}`]])) };
  },
  'control app': () => {
    const r = solveTrunnionFe(example(THIN), { level: 1 });
    return { ...named('EX', trunnionFlexibility(r).k), ...Object.fromEntries(Object.entries(SPOTS).map(([p, [, load, key]]) => [`EX:${load}:${p}`, r.cases[load].points.find((q) => q.place === 'WELD' && q.location === p)[key]])) };
  },
};
function pickShoe({ 'W:gussetEnd:out': stress }) { return { 'W:gussetEnd:out': stress }; }

const option = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const start = (name, mesh, root) => new Promise((done) => {
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--one', name, String(mesh), root], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; let err = '';
  child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { err += d; });
  child.on('close', (code) => {
    const line = out.split('\n').findLast((l) => l.startsWith('@@'));
    done(code === 0 && line ? JSON.parse(line.slice(2)) : { error: err.split('\n').find((l) => /Error/.test(l)) ?? `stopped with exit ${code}` });
  });
});

async function main() {
  const root = resolve(option('--out', 'reports/calculix-solid')); mkdirSync(root, { recursive: true });
  const version = ccxVersion();
  if (!version) { console.error('CalculiX is not installed: nothing was run.'); process.exit(1); }
  const queue = Object.keys(JOBS).flatMap((name) => (/control (app|calculix)/.test(name) ? [[name, 1]] : [[name, 1], [name, 0]])).sort((a, b) => b[1] - a[1]);
  const got = {}; const problems = [];
  await Promise.all(Array.from({ length: Number(option('--jobs', '3')) }, async () => {
    while (queue.length) {
      const [name, mesh] = queue.shift(); const began = Date.now();
      const r = await start(name, mesh, join(root, `mesh-${mesh}`));
      if (r.error) problems.push(`${name}, mesh ${mesh}: ${r.error}`);
      (got[name] ??= [])[mesh] = r;
      console.log(`${name.padEnd(18)} mesh ${mesh}  ${((Date.now() - began) / 1000).toFixed(0)} s${r.error ? `  ERROR ${r.error}` : ''}`);
    }
  }));
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  const moved = (name, id) => got[name][1][id] / got[name][0][id] - 1;
  const rows = Object.keys(JOBS).filter((n) => /^(trunnion|branch)/.test(n) || n === 'shoe toe').flatMap((name) => Object.entries(got[name][1]).map(([id, solid]) => ({
    case: name.split(' ')[0], id, solid, finer: moved(name, id),
    ...(name === 'shoe toe' ? { shellSpot: got['shoe shellSpot'][1][id] } : {}),
  })));
  const control = Object.entries(got['control solid'][1]).map(([id, solid]) => ({ id, solid, app: got['control app'][1][id], calculix: got['control calculix'][1][id], finer: moved('control solid', id) }));
  for (const r of [...rows, ...control]) {
    console.log(`${(r.case ?? 'control').padEnd(9)} ${r.id.padEnd(16)} ${r.solid.toPrecision(5).padStart(10)}  finer mesh ${(r.finer * 100).toFixed(2)} %${r.app === undefined ? '' : `  app ${((r.app / r.solid - 1) * 100).toFixed(1)} %  shells ${((r.calculix / r.solid - 1) * 100).toFixed(1)} %`}`);
    if (!(Math.abs(r.finer) <= MESH)) problems.push(`${r.id}: a finer mesh moves it by ${(r.finer * 100).toFixed(1)} %.`);
  }
  if (!(Math.abs(moved('shoe shellSpot', 'W:gussetEnd:out')) <= MESH)) problems.push('The shoe at the shells\' spot has not settled.');
  for (const r of control.filter((c) => /(inPlane|outOfPlane)$/.test(c.id))) if (!(Math.abs(r.calculix / r.solid - 1) <= CONTROL)) problems.push(`Control, ${r.id}: the shells are ${((r.calculix / r.solid - 1) * 100).toFixed(1)} % off on thin walls.`);
  const record = { schema: 'solid-vs-shells/1', date: new Date().toISOString().slice(0, 10), calculix: version, thin: THIN, rows, control };
  writeFileSync(join(root, 'solid.json'), `${JSON.stringify(record, null, 2)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every value has settled, and the thin-wall control holds.');
  if (problems.length) process.exit(1);
  if (process.argv.includes('--write')) writeFileSync(PAGE, `${JSON.stringify(record, null, 2)}\n`);
}

if (process.argv[2] === '--one') {
  const [name, mesh, root] = process.argv.slice(3);
  const values = JOBS[name](root, Number(mesh));
  for (const [id, v] of Object.entries(values)) if (!Number.isFinite(v)) throw new Error(`${id} has no number.`);
  console.log(`\n@@${JSON.stringify(values)}`);
} else await main();
