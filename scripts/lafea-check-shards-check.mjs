/**
 * The node checks run in CI as parallel jobs (2026-12-23). This holds that nothing is lost by it: the parts together are
 * the whole list, each check once; the runner takes its list from them; and CI starts every part, on its own time limit,
 * without one part's failure stopping another. It also holds that the browser tests stop before their job's time limit, so that a stuck test is named.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { shardOf } from './lib/shard.mjs';

// 1. The parts: every name once, whatever the length; nearly equal; no part is the whole list.
for (const length of [0, 1, 2, 7, 541]) {
  const names = Array.from({ length }, (_, i) => `check-${i}`);
  assert.deepEqual(shardOf(names), names);
  for (const n of [1, 2, 3, 5]) {
    const parts = Array.from({ length: n }, (_, i) => shardOf(names, `${i + 1}/${n}`));
    assert.deepEqual(parts.flat().sort(), [...names].sort(), `${length} names in ${n} parts`);
    assert.ok(Math.max(...parts.map((p) => p.length)) - Math.min(...parts.map((p) => p.length)) <= 1, 'nearly equal');
  }
}
assert.deepEqual(shardOf(['a', 'a-falsifiers', 'b', 'b-falsifiers'], '1/2'), ['a', 'b'], 'a check and its falsifiers in different parts');
// A slip in the workflow must stop the run, not quietly run nothing or everything.
for (const part of ['', '0/2', '3/2', '1', '1/0', '/2', '1/2/3', 'x', ' ']) assert.throws(() => shardOf(['a'], part), RangeError, part);

// 2. CI: the matrix holds the parts 1 … n of the n it passes to the runner.
const ci = fs.readFileSync('.github/workflows/ci.yml', 'utf8').replace(/\r\n/gu, '\n');
const job = ci.slice(ci.indexOf('\n  checks:'), ci.indexOf('\n  e2e:'));
const count = Number(/npm run check:all -- --shard=\$\{\{ matrix\.part \}\}\/(\d+)/u.exec(job)?.[1]);
assert.ok(count > 0, 'CI passes the runner its part');
const parts = /^ +part: \[([^\]]*)\]/mu.exec(job)?.[1].split(',').map(Number);
assert.deepEqual(parts, Array.from({ length: count }, (_, i) => i + 1), 'CI starts every part');
assert.match(job, /fail-fast: false/u, 'a failure in one part does not stop another');
assert.match(job, /timeout-minutes: \d+/u);
assert.ok(!/continue-on-error/u.test(job), 'a failed part fails CI');

// The browser tests: Playwright's own limit ends a run at least eight minutes before the job is cancelled (installing and the short runs after it take about three).
const minutes = Number(/globalTimeout: process\.env\.CI \? (\d+) \* 60_000 : 0/u.exec(fs.readFileSync('playwright.config.js', 'utf8'))?.[1]);
const e2e = Number(/timeout-minutes: (\d+)/u.exec(ci.slice(ci.indexOf('\n  e2e:')))?.[1]);
assert.ok(minutes >= 30 && e2e >= minutes + 8, `browser tests: ${minutes} minutes in a job of ${e2e}`);

// 3. The runner itself, listing what it would run: the parts are its own whole list.
const listed = (...args) => {
  const run = spawnSync(process.execPath, ['scripts/run-all-checks.mjs', '--list', ...args], { encoding: 'utf8' });
  return { status: run.status, names: run.stdout.split('\n').filter(Boolean) };
};
const whole = listed().names;
assert.ok(whole.length > 500 && whole.includes('lafea-check-shards-check.mjs'), `${whole.length} checks listed`);
assert.deepEqual(parts.flatMap((i) => listed(`--shard=${i}/${count}`).names).sort(), [...whole].sort());
assert.notEqual(listed(`--shard=${count + 1}/${count}`).status, 0);
console.log(`CI's ${count} parts run the ${whole.length} node checks, each once. PASS`);
