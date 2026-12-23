/**
 * Runs the node checks several at a time (scripts/run-all-checks.mjs). Each check is its own process, as before.
 * A check with a time limit of its own runs alone, after the others, so a busy machine cannot fail it (ALONE).
 */
import { spawn } from 'node:child_process';
import os from 'node:os';

/** The checks that fail when their own work takes too long. scripts/lafea-check-pool-check.mjs keeps this list complete. */
export const ALONE = new Set(['lafea-canvas-performance-check.mjs', 'lafea-mesher-speed-check.mjs']);

/** How many checks run at once unless --jobs says so: at most three, one core left free. */
export const defaultJobs = (cores = os.availableParallelism()) => Math.max(1, Math.min(3, cores - 1));

/**
 * Calls run(name) for every name, at most `jobs` at a time: `first` before the rest, `alone` one by one at the end.
 * Resolves to what each run returned, in the order of `names`. The first run that throws rejects it.
 */
export async function runPool(names, run, { jobs, first = new Set(), alone = new Set() }) {
  if (!(Number.isInteger(jobs) && jobs >= 1)) throw new Error('jobs must be a whole number, 1 or more.');
  const done = new Map();
  const drain = async (queue, workers) => {
    const left = [...queue];
    await Promise.all(Array.from({ length: workers }, async () => { while (left.length) { const name = left.shift(); done.set(name, await run(name)); } }));
  };
  const together = names.filter((n) => !alone.has(n));
  await drain([...together.filter((n) => first.has(n)), ...together.filter((n) => !first.has(n))], jobs);
  await drain(names.filter((n) => alone.has(n)), 1);
  return names.map((n) => done.get(n));
}

/** Runs node with `args`: { status, stdout, stderr, error }, as spawnSync gives. Past `timeout` ms it is killed and error.code is ETIMEDOUT. */
export function runNode(args, { timeout }) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = { stdout: [], stderr: [] };
    for (const key of ['stdout', 'stderr']) child[key].on('data', (chunk) => out[key].push(chunk));
    let error;
    const timer = setTimeout(() => {
      error = Object.assign(new Error(`stopped after ${timeout} ms`), { code: 'ETIMEDOUT' });
      child.kill('SIGKILL');
      // A process the check started may still hold its output open.
      for (const key of ['stdout', 'stderr']) child[key].destroy();
    }, timeout);
    const finish = (status) => { clearTimeout(timer); resolve({ status, stdout: Buffer.concat(out.stdout).toString('utf8'), stderr: Buffer.concat(out.stderr).toString('utf8'), error }); };
    child.on('error', (e) => { error = e; finish(null); });
    child.on('close', (code) => finish(code));
  });
}
