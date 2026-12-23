/**
 * Running falsifiers side by side (scripts/lib/falsify-parallel.mjs) gives the verdicts of the one-by-one runner:
 *  1. a killed, a survived, a stale and a crashed falsifier each keep their own verdict and place;
 *  2. one that is not killed fails the run (exit code 1), and all killed does not;
 *  3. a job that throws, or a worker that stops, rejects instead of being dropped.
 */
import assert from 'node:assert/strict';
import { falsify } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';
import { inParallel } from './lib/parallel.mjs';

const CHECK = 'scripts/lib/fixtures/falsify-toy/toy-check.mjs';
const FILE = 'scripts/lib/fixtures/falsify-toy/toy.js';
const one = (name, find, replace) => ({ name, mutations: [{ file: FILE, find, replace }] });
const killed = one('killed', 'return a + b;', 'return a - b;');
const set = [killed, one('survived', 'return a + b;', 'return b + a;'), one('stale', 'no such text in the file', ''), one('crashed', 'return a + b;', 'return a +;')];

const alone = set.map((f) => falsify(CHECK, f.mutations).outcome);
assert.deepEqual(alone, ['killed', 'survived', 'stale', 'crashed']);
const bad = await runFalsifiersInParallel(CHECK, set);
assert.deepEqual(bad, ['survived: survived', 'stale: stale', 'crashed: crashed']);
assert.equal(process.exitCode, 1, 'a falsifier that is not killed fails the run');
process.exitCode = 0;
assert.deepEqual(await runFalsifiersInParallel(CHECK, [killed]), []);
assert.equal(process.exitCode, 0);
console.log('PASS 1, 2. the same verdicts as one by one, in order; one not killed fails the run');

const worker = (body) => new URL(`data:text/javascript,${encodeURIComponent(`import { parentPort } from 'node:worker_threads'; parentPort.on('message', (job) => { ${body} });`)}`);
assert.deepEqual(await inParallel(worker('parentPort.postMessage({ result: job * 2 });'), [1, 2, 3, 4, 5, 6]), [2, 4, 6, 8, 10, 12]);
await assert.rejects(inParallel(worker("parentPort.postMessage({ error: 'the job failed' });"), [1, 2]), /the job failed/u);
await assert.rejects(inParallel(worker('process.exit(0);'), [1, 2]), /stopped \(exit 0\) without an answer/u);
await assert.rejects(inParallel(worker("throw new Error('the worker broke');"), [1, 2]), /the worker broke/u);
console.log('PASS 3. a failed job or a stopped worker rejects');
