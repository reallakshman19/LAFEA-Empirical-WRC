/**
 * Branches and trunnions as thick as the pipe, with their weld, of a CalculiX solid against the app's shells with the rigid weld: what more.mjs, whose branches and
 * trunnions all have half the pipe's wall, leaves out. The same models, loads and readings; see README.md.
 *   node tools/calculix/solid/thick.mjs     every model, both codes; exit 1 on any failure
 *   --write   also write tools/calculix/solid/thick.json   --app   keep the solids' numbers in thick.json and run only the app's side again
 *   --out <folder> (default reports/calculix-solid/thick, not committed)   --jobs <n> (default 2)
 * Not part of the gate and not run in CI. It judges nothing about the app; it fails when a finer mesh moves a solid's stress by more than MESH.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ccxVersion } from '../lib/ccx.mjs';
import { answer, option, runJobs } from './jobs.mjs';
import { LOADS, MESH, PIPE, SIDES, each, joint, nameOf } from './more.mjs';

const PAGE = join(dirname(fileURLToPath(import.meta.url)), 'thick.json');
/** Mean radius ÷ the whole wall, d/D, and the pad's share of the whole wall. */
const SIZES = [[5, 0.55], [10, 0.35], [10, 0.55], [20, 0.55], [10, 0.55, 0.33]];
const LIST = ['branch', 'trunnion'].flatMap((family) => SIZES.map((s) => joint(family, s, { tube: 1 })));
const MODELS = Object.fromEntries(LIST.map((s) => [nameOf(s), s]));
/** Solved again on a finer mesh. */
const AGAIN = ['branch 10 0.55 wall 1', 'trunnion 10 0.55 wall 1'];

async function main() {
  const kept = process.argv.includes('--app') ? JSON.parse(readFileSync(PAGE, 'utf8')) : null;
  const version = kept?.calculix ?? ccxVersion();
  if (!version) { console.error('CalculiX is not installed: nothing was run.'); process.exit(1); }
  const names = Object.keys(MODELS); const root = resolve(option('--out', 'reports/calculix-solid/thick')); mkdirSync(root, { recursive: true });
  const folder = (name, mesh) => join(root, `${name.replaceAll(' ', '_')}-${mesh}`);
  const got = await runJobs(fileURLToPath(import.meta.url), [...(kept ? [] : [...AGAIN.map((n) => [n, 'solid', folder(n, 1), 1]), ...names.map((n) => [n, 'solid', folder(n, 0), 0])]), ...names.map((n) => [n, 'app', root, 0])], Number(option('--jobs', '2')));
  const find = (name, side, mesh = 0) => got.find(([a]) => a[0] === name && a[1] === side && a[3] === mesh)?.[1]; const problems = [];
  const rows = names.map((name) => {
    const was = kept?.rows.find((r) => r.name === name); const solid = was?.solid ?? find(name, 'solid'); const finer = find(name, 'solid', 1); const app = find(name, 'app');
    const moved = was?.finer ?? (finer && Object.fromEntries(['round', 'tube'].map((k) => [k, each((l) => finer[k][l] / solid[k][l] - 1)])));
    for (const [k, by] of Object.entries(moved ?? {})) for (const [l, v] of Object.entries(by)) if (!(Math.abs(v) <= MESH)) problems.push(`${name}, ${k}, ${l}: a finer mesh moves it by ${(100 * v).toFixed(1)} %.`);
    const sides = (r) => ({ round: r.round, tube: r.tube });
    return { name, ...MODELS[name], solid: sides(solid), app: sides(app), ...(moved ? { finer: moved } : {}) };
  });
  const row = (f) => LOADS.map((l) => f(l).toFixed(2)).join(' / ');
  for (const r of rows) console.log(`${r.name.padEnd(32)} pipe ${row((l) => r.app.round[l] / r.solid.round[l])}  own side ${row((l) => r.app.tube[l] / r.solid.tube[l])}  higher ${row((l) => Math.max(r.app.round[l], r.app.tube[l]) / Math.max(r.solid.round[l], r.solid.tube[l]))}`);
  console.log(`(the app's shown mesh over the solid; ${LOADS.join(' / ')})`);
  const record = { schema: 'solid-thick/1', date: kept?.date ?? new Date().toISOString().slice(0, 10), calculix: version, pipe: PIPE, rows };
  if (process.argv.includes('--write')) writeFileSync(PAGE, `${JSON.stringify(record, null, 1)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every solid that was solved again has settled.');
  if (problems.length) process.exit(1);
}

if (process.argv[2] === '--one') {
  const [name, side, root, mesh] = process.argv.slice(3);
  answer(SIDES[side](MODELS[name], root, Number(mesh)));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
