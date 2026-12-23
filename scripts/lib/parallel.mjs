/**
 * Runs independent jobs of a check side by side, one worker thread per free processor, and returns their results in the
 * order of the jobs. A job that throws, or a worker that stops without an answer, rejects: nothing is dropped.
 *
 *   const results = await inParallel(new URL('./my-worker.mjs', import.meta.url), jobs);
 *
 * The worker file calls serveJobs(async (job) => result). Jobs and results are copied, so plain data only.
 */
import { availableParallelism } from 'node:os';
import { parentPort, Worker } from 'node:worker_threads';

export async function inParallel(file, jobs, workers = Math.min(4, availableParallelism())) {
  const results = new Array(jobs.length);
  let next = 0;
  const work = async () => {
    const worker = new Worker(file);
    try {
      while (next < jobs.length) {
        const index = next;
        next += 1;
        results[index] = await answer(worker, jobs[index]);
      }
    } finally {
      await worker.terminate();
    }
  };
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, work));
  return results;
}

function answer(worker, job) {
  return new Promise((resolve, reject) => {
    const stopped = (code) => reject(new Error(`a worker stopped (exit ${code}) without an answer`));
    worker.once('error', reject);
    worker.once('exit', stopped);
    worker.once('message', ({ error, result }) => {
      worker.off('error', reject);
      worker.off('exit', stopped);
      if (error) reject(new Error(error));
      else resolve(result);
    });
    worker.postMessage(job);
  });
}

export function serveJobs(run) {
  parentPort.on('message', async (job) => {
    try {
      parentPort.postMessage({ result: await run(job) });
    } catch (error) {
      parentPort.postMessage({ error: error.stack ?? String(error) });
    }
  });
}
