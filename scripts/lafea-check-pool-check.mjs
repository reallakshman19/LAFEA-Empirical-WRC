/**
 * The check runner runs several checks at once (scripts/lib/check-pool.mjs, scripts/run-all-checks.mjs) and still runs
 * every one, truthfully.
 *
 *  1. Every check runs once, never more than `jobs` at a time and as many as that when there is work; the long ones
 *     start first; the results keep the names' order; a run that breaks is not lost.
 *  2. The checks marked ALONE run after the others, one at a time.
 *  3. A process is reported as it ended: its exit code and output, and a time limit as a timeout, also when something it
 *     started is still running.
 *  4. Every check that both reads the clock and fails on it is in ALONE.
 *  5. The runner itself, on real scripts: each selected check is in the summary; a failing or missing one fails the run.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALONE, defaultJobs, runNode, runPool } from './lib/check-pool.mjs';

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// 1 and 2. The pool.
{
  const names = Array.from({ length: 12 }, (_, i) => `check-${i}`);
  const [first, alone] = [new Set(['check-7', 'check-9']), new Set(['check-2', 'check-5'])];
  const [started, running] = [[], new Set()];
  let most = 0;
  const run = async (name) => {
    started.push(name); running.add(name); most = Math.max(most, running.size);
    if (alone.has(name)) { assert.equal(running.size, 1, `${name} runs alone`); assert.ok(started.length > 10, `${name} runs after the others`); }
    await wait(name === 'check-0' ? 40 : 5);
    if (alone.has(name)) assert.equal(running.size, 1, `${name} ran alone`);
    running.delete(name);
    return `result of ${name}`;
  };
  const results = await runPool(names, run, { jobs: 3, first, alone });
  assert.deepEqual([...started].sort(), [...names].sort(), 'every check once');
  assert.equal(most, 3, 'three at a time');
  assert.deepEqual(started.slice(0, 2), ['check-7', 'check-9'], 'the long ones first');
  assert.deepEqual(results, names.map((n) => `result of ${n}`), 'in the names\' order');
  most = 0; started.length = 0;
  await runPool(names, run, { jobs: 1, first, alone });
  assert.equal(most, 1, 'one at a time when asked');
  await assert.rejects(runPool(names, async (n) => { if (n === 'check-4') throw new Error('broken'); }, { jobs: 3 }), /broken/u);
  await assert.rejects(runPool(names, run, { jobs: Number('three') }), /whole number/u);
  assert.deepEqual([1, 2, 4, 64].map((cores) => defaultJobs(cores)), [1, 1, 3, 3]);
}

// 3. One process.
{
  const good = await runNode(['-e', 'console.log("out"); console.error("err")'], { timeout: 60000 });
  assert.deepEqual(good, { status: 0, stdout: 'out\n', stderr: 'err\n', error: undefined });
  for (const code of [1, 78]) assert.equal((await runNode(['-e', `process.exit(${code})`], { timeout: 60000 })).status, code);
  const child = 'require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], { stdio: "inherit" }); setTimeout(() => {}, 60000);';
  const began = Date.now();
  const late = await runNode(['-e', child], { timeout: 1000 });
  assert.equal(late.error?.code, 'ETIMEDOUT');
  assert.notEqual(late.status, 0, 'a timeout is no pass');
  assert.ok(Date.now() - began < 4500, 'it does not wait for what the check left running');
}

// 4. Checks that read the clock. Those that only print the time they took are named here, with nothing to fail on.
{
  const PRINTS_ONLY = new Set(['lafea-modeller-maturity-check.mjs', 'lafea-modeller-stage25-check.mjs', 'lafea-plate-kt-study-check.mjs']);
  const self = path.basename(fileURLToPath(import.meta.url));
  const clock = fs.readdirSync('scripts').filter((n) => /-(?:check|self-test)\.mjs$/u.test(n) && n !== self)
    .filter((n) => /(?:Date|performance)\.now\(\)|process\.hrtime/u.test(fs.readFileSync(path.join('scripts', n), 'utf8')));
  assert.deepEqual(clock.filter((n) => !PRINTS_ONLY.has(n)).sort(), [...ALONE].sort(), 'a check with a time limit of its own runs alone: add it to ALONE');
}

// 5. The runner, in a folder of made-up checks.
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-pool-'));
  try {
    fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
    for (const file of ['run-all-checks.mjs', 'lib/check-pool.mjs', 'lib/shard.mjs']) fs.copyFileSync(path.join('scripts', file), path.join(root, 'scripts', file));
    fs.writeFileSync(path.join(root, 'scripts/known-upstream-failures.json'), JSON.stringify({ scripts: [{ name: 'lafea-known-check.mjs', kind: 'REAL_GAP' }] }));
    const add = (name, code) => fs.writeFileSync(path.join(root, 'scripts', name), code);
    add('lafea-a-check.mjs', 'console.log("fine")');
    add('lafea-b-check.mjs', 'console.log("private benchmarks not here"); process.exit(78)');
    add('lafea-known-check.mjs', 'process.exit(1)');
    add('lafea-mesher-speed-check.mjs', '');
    const go = (...args) => {
      const run = spawnSync(process.execPath, ['scripts/run-all-checks.mjs', ...args], { cwd: root, encoding: 'utf8' });
      const { counts, results } = JSON.parse(fs.readFileSync(path.join(root, 'reports/checks-summary.json'), 'utf8'));
      return { exit: run.status, counts, statuses: results.map((r) => `${r.name.slice(6, -10)} ${r.status}`) };
    };
    assert.deepEqual(go(), { exit: 0, counts: { PASS: 2, SKIPPED: 1, KNOWN: 1 }, statuses: ['a PASS', 'b SKIPPED', 'known KNOWN', 'mesher-speed PASS'] });
    add('lafea-c-check.mjs', 'throw new Error("wrong number")');
    assert.deepEqual(go('--jobs=2'), { exit: 1, counts: { PASS: 2, SKIPPED: 1, FAIL: 1, KNOWN: 1 }, statuses: ['a PASS', 'b SKIPPED', 'c FAIL', 'known KNOWN', 'mesher-speed PASS'] });
    // CI's two parts (scripts/lib/shard.mjs), each several at a time: together all of them, and the failure still fails.
    assert.deepEqual([go('--shard=1/2'), go('--shard=2/2')].map((r) => [r.exit, r.statuses]), [[1, ['a PASS', 'c FAIL', 'mesher-speed PASS']], [0, ['b SKIPPED', 'known KNOWN']]]);
    add('lafea-c-check.mjs', 'setTimeout(() => {}, 30000)');
    const late = go('lafea-c', '--timeout=500');
    assert.deepEqual([late.exit, late.statuses], [1, ['c TIMEOUT']], 'a check over its time limit fails the run');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

console.log('The check runner, several at a time: PASS');
