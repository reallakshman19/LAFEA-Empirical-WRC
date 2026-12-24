/**
 * A rectangular lug on a pipe: CalculiX solids (lug.mjs) against the app's shells with the footprint solid (lafea/lug-shell.js). See README.md.
 *   node tools/calculix/solid/lugs.mjs     every size, both codes; exit 1 on any failure
 *   --write   also write tools/calculix/solid/lugs.json   --out <folder> (default reports/calculix-solid/lugs, not committed)   --jobs <n> (default 2)
 * Not part of the gate and not run in CI. It judges nothing about the app; it fails when a finer mesh moves a solid's stress by more than MESH.
 *
 * For each load: the largest hot-spot range across the toe (hot-spot-range.js toeRange), MPa per 1 kN (FA) or 1 kN·m. `mid`: the larger of the
 * middles of the two sides, which is all the app reads; `all`: the largest anywhere along both sides, where it is, and how far along (1: the corner).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toeRange } from '../../../src/app/fatigue/hot-spot-range.js';
import { solveLugShell } from '../../../src/app/lafea/lug-shell.js';
import { ccxVersion } from '../lib/ccx.mjs';
import { answer, option, runJobs } from './jobs.mjs';
import { solidLug } from './lug.mjs';

const PAGE = join(dirname(fileURLToPath(import.meta.url)), 'lugs.json');
const MESH = 0.03; const NU = 0.3; const RM = 120; const LOADS = ['FA', 'ML', 'MC', 'MT'];
const FINE = [{}, { fine: 0.13, wall: 4, coarse: 0.35 }];
/** Mean radius ÷ wall, and the lug's half width round the pipe and half length along it ÷ mean radius. */
const MODELS = Object.fromEntries([[10, 0.1, 0.25], [20, 0.1, 0.25], [20, 0.25, 0.1], [20, 0.2, 0.2]].map(([radius, round, along]) => [`${radius} ${round} ${along}`, { radius, round, along }]));
/** Solved again on a finer mesh. */
const AGAIN = ['10 0.1 0.25', '20 0.2 0.2'];
const each = (f) => Object.fromEntries(LOADS.map((load) => [load, f(load)]));

const SIDES = {
  solid({ radius, round, along }, root, mesh) {
    const { points } = solidLug(root, `lug-${radius}-${round}-${along}-${mesh}`, { Rm: RM, T: RM / radius, halfRound: round * RM, halfAlong: along * RM, height: 80, L: 8 * RM }, { nu: NU, mesh: FINE[mesh] });
    return each((l) => {
      const list = points[l].map((p) => ({ place: p.place, at: p.at, range: toeRange(p).range })); const top = (some) => some.reduce((a, b) => (b.range > a.range ? b : a));
      const all = top(list); return { mid: top(list.filter((p) => p.at < 1e-6)).range, all: all.range, place: all.place, at: all.at };
    });
  },
  app({ radius, round, along }) {
    const r = solveLugShell({ meanRadius: RM, thickness: RM / radius, halfWidth: round * RM, halfLength: along * RM, length: 8 * RM, station: 4 * RM }, { FA: { P: 1000 }, ML: { Ml: 1e6 }, MC: { Mc: 1e6 }, MT: { Mt: 1e6 } }, { plugFactor: 4 });
    return each((l) => ({ mid: Math.max(...r.cases.find((c) => c.loadCaseId === l).hotSpots.filter((p) => ['Bu', 'Du'].includes(p.location)).map((p) => toeRange(p).range)) }));
  },
};

async function main() {
  const version = ccxVersion();
  if (!version) { console.error('CalculiX is not installed: nothing was run.'); process.exit(1); }
  const root = resolve(option('--out', 'reports/calculix-solid/lugs')); mkdirSync(root, { recursive: true });
  const names = Object.keys(MODELS);
  const got = await runJobs(fileURLToPath(import.meta.url), [...AGAIN.map((n) => [n, 'solid', root, 1]), ...names.map((n) => [n, 'solid', root, 0]), ...names.map((n) => [n, 'app', root, 0])], Number(option('--jobs', '2')));
  const find = (name, side, mesh = 0) => got.find(([a]) => a[0] === name && a[1] === side && a[3] === mesh)?.[1];
  const problems = [];
  const rows = names.map((name) => {
    const [solid, app, finer] = [find(name, 'solid'), find(name, 'app'), find(name, 'solid', 1)];
    const moved = finer && Object.fromEntries(['mid', 'all'].map((k) => [k, each((l) => finer[l][k] / solid[l][k] - 1)]));
    for (const [k, by] of Object.entries(moved ?? {})) for (const [l, v] of Object.entries(by)) if (!(Math.abs(v) <= MESH)) problems.push(`${name}, ${k}, ${l}: a finer mesh moves it by ${(100 * v).toFixed(1)} %.`);
    return { name, ...MODELS[name], solid, app, ...(moved ? { finer: moved } : {}) };
  });
  const pct = (a, b) => `${((a / b - 1) * 100).toFixed(0)}`.padStart(5);
  for (const r of rows) console.log(`${r.name.padEnd(14)} app at the middles against the solid there ${LOADS.map((l) => pct(r.app[l].mid, r.solid[l].mid)).join('')}  against the largest anywhere ${LOADS.map((l) => pct(r.app[l].mid, r.solid[l].all)).join('')}`);
  const record = { schema: 'solid-lugs/1', date: new Date().toISOString().slice(0, 10), calculix: version, rows };
  if (process.argv.includes('--write')) writeFileSync(PAGE, `${JSON.stringify(record, null, 1)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every solid that was solved again has settled.');
  if (problems.length) process.exit(1);
}

if (process.argv[2] === '--one') {
  const [name, side, root, mesh] = process.argv.slice(3);
  answer(SIDES[side](MODELS[name], root, Number(mesh)));
} else await main();
