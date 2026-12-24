/**
 * The app's FE against CalculiX, case by case. See README.md.
 *   node tools/calculix/run.mjs                    every case; exit 1 on any failure of judge.mjs's rule
 *   node tools/calculix/run.mjs --case shoe,nozzle only these
 *   --write            also write public/calculix/results.json, the record the results page shows
 *   --out <folder>     decks, logs and the summary (default reports/calculix, not committed)
 *   --jobs <n>         cases side by side (default 3)
 * CCX: the CalculiX program (default ccx). FLANGE_DIR: an Advanced_Analysis checkout, for the flange.
 * No CalculiX, a case that cannot run or a missing number is a failure, never a skip.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBenchmarks } from '../../scripts/nc01-shell/benchmarks.mjs';
import { CCX, ccxVersion } from './lib/ccx.mjs';
import { LIMIT, judge } from './judge.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
/** The results page (public/ is copied into the built app as it is). */
const PAGE = join(HERE, '../../public/calculix');
/** In the order shown. */
export const CASES = ['cylinder', 'skirt-t1', 'buckling-b2', 'nozzle', 'shoe', 'trunnion', 'branch', 'pair', 'flange'];
/** The solid model's value of a quantity, where there is one: it is the judge there. */
export const solidOf = (rows, name, id) => { const row = rows.find((r) => r.case === name && r.id === id); return row ? { solid: row.solid } : {}; };
const option = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);

/** One half of one case, in this process: prints its numbers as the last line. */
async function half(name, side, root) {
  const module = await import(`./cases/${name}.mjs`);
  const values = side === 'both' ? module.both() : side === 'app' ? { app: module.app() } : { calculix: module.calculix(root) };
  console.log(`\n@@${JSON.stringify(values)}`);
}

function start(name, side, root) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--half', name, side, root], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => {
      const line = out.split('\n').findLast((l) => l.startsWith('@@'));
      if (code === 0 && line) done(JSON.parse(line.slice(2)));
      else done({ error: err.split('\n').find((l) => /Error/.test(l)) ?? `stopped with exit ${code}` });
    });
  });
}

/** The repository's NC01 shell benchmarks on this CalculiX: are its shell elements right on textbook cases? */
async function elementChecks(root) {
  const none = `sha256:${'0'.repeat(64)}`;
  const rows = await runBenchmarks({ solver: CCX, root, exactHeadSha: '0'.repeat(40), implementationHash: none, sourceProofHash: none });
  return rows.map((r) => ({ id: r.id, error: r.observedError, limit: r.acceptanceTolerance, ok: r.observedError <= r.acceptanceTolerance }));
}

async function main() {
  const root = resolve(option('--out', 'reports/calculix'));
  mkdirSync(root, { recursive: true });
  const version = ccxVersion();
  if (!version) { console.error(`CalculiX ("${CCX}") is not installed: nothing was checked.`); process.exit(1); }
  const names = option('--case') ? option('--case').split(',') : CASES;
  for (const n of names) if (!CASES.includes(n)) { console.error(`No case "${n}". Cases: ${CASES.join(', ')}.`); process.exit(1); }
  const { misses: recorded, shells } = JSON.parse(readFileSync(join(HERE, 'recorded-misses.json'), 'utf8'));
  const solids = JSON.parse(readFileSync(join(PAGE, 'solid.json'), 'utf8')).rows;
  console.log(`CalculiX ${version}`);
  const elements = await elementChecks(join(root, 'nc01'));
  for (const e of elements) console.log(`${e.ok ? 'PASS' : 'FAIL'}  ${e.id} error ${e.error.toExponential(2)}, limit ${e.limit}`);

  const queue = names.flatMap((n) => (n === 'flange' ? [[n, 'both']] : [[n, 'app'], [n, 'calculix']]));
  const got = Object.fromEntries(names.map((n) => [n, {}]));
  await Promise.all(Array.from({ length: Number(option('--jobs', '3')) }, async () => {
    while (queue.length) {
      const [name, side] = queue.shift();
      const r = await start(name, side, join(root, 'cases'));
      if (r.error) got[name].errors = [...(got[name].errors ?? []), `${side}: ${r.error}`];
      Object.assign(got[name], r);
    }
  }));

  let failures = elements.filter((e) => !e.ok).length;
  const cases = [];
  for (const name of names) {
    const { title, quantities, about } = await import(`./cases/${name}.mjs`);
    const g = got[name];
    const rows = quantities.map((q) => {
      const row = { id: q.id, quantity: q.quantity, unit: q.unit, ...(q.whole ? { whole: true } : {}), ...(q.known === undefined ? {} : { known: q.known, knownSource: q.knownSource }), app: g.app?.[q.id] ?? null, calculix: g.calculix?.[q.id] ?? null, ...solidOf(solids, name, q.id) };
      return { ...row, ...judge(row, recorded[name], shells[name]) };
    });
    failures += rows.filter((r) => r.gate === 'fail').length;
    cases.push({ id: name, title, about, rows, errors: g.errors ?? [], elements: { app: g.app?.elements ?? null, calculix: g.calculix?.elements ?? null } });
    console.log(`\n${title}`);
    for (const e of g.errors ?? []) console.log(`  ERROR ${e}`);
    for (const r of rows) {
      const show = (v) => (v === null ? 'none' : String(Number(v.toPrecision(5)))).padStart(10);
      console.log(`  ${r.gate === 'ok' ? '    ' : 'FAIL'} ${r.mark.padEnd(9)} ${r.quantity.padEnd(78)} app ${show(r.app)}  CalculiX ${show(r.calculix)}${r.solid === undefined ? ' '.repeat(18) : `  solid ${show(r.solid)}`} ${r.unit.padEnd(5)} ${r.difference === null ? '' : `${(r.difference * 100).toFixed(2)} %`}${r.gate === 'fail' ? `  ← ${r.why}` : ''}`);
    }
  }
  const all = cases.flatMap((c) => c.rows);
  const record = { schema: 'app-vs-calculix/2', date: new Date().toISOString().slice(0, 10), calculix: version, limit: LIMIT, elementChecks: elements, cases };
  writeFileSync(join(root, 'summary.json'), `${JSON.stringify(record, null, 2)}\n`);
  if (process.argv.includes('--write')) {
    if (names.length !== CASES.length) { console.error('--write needs every case.'); process.exit(1); }
    writeFileSync(join(PAGE, 'results.json'), `${JSON.stringify(record, null, 2)}\n`);
  }
  const count = (mark) => all.filter((r) => r.mark === mark).length;
  console.log(`\n${count('PASS')} of ${all.length} quantities within 3 %, ${count('MISS')} misses, ${count('NO NUMBER')} without a number. Gate: ${failures ? `FAIL (${failures})` : 'pass (no new miss, no recorded miss moved)'}`);
  process.exit(failures ? 1 : 0);
}

if (process.argv[2] === '--half') await half(...process.argv.slice(3, 6));
else if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
