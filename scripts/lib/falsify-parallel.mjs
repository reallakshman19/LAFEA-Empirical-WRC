/**
 * runFalsifiers of falsify.mjs with the falsifiers side by side: the same falsify() for each, each in its own process,
 * the same verdicts and the same rule (exit code 1 unless every one is killed).
 */
import path from 'node:path';
import { inParallel } from './parallel.mjs';

export async function runFalsifiersInParallel(check, falsifiers) {
  const results = await inParallel(new URL('./falsify-worker.mjs', import.meta.url), falsifiers.map(({ mutations }) => ({ check, mutations })));
  const bad = [];
  falsifiers.forEach((f, i) => {
    const { outcome, detail } = results[i];
    const killed = outcome === 'killed';
    console.log(`  ${killed ? 'KILLED  ' : outcome.toUpperCase().padEnd(8)} ${f.name}${killed ? '' : `: ${detail}`}`);
    if (!killed) bad.push(`${f.name}: ${outcome}`);
  });
  const name = path.basename(check);
  console.log(bad.length ? `${name} falsifiers: ${bad.length} of ${falsifiers.length} not killed. FAIL` : `${name} falsifiers: all ${falsifiers.length} killed. PASS`);
  if (bad.length) process.exitCode = 1;
  return bad;
}
