/** Jobs side by side, each in its own process: `node <script> --one <args>` prints its numbers as '@@' and JSON on its last line. */
import { spawn } from 'node:child_process';

export const option = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
export const answer = (values) => console.log(`\n@@${JSON.stringify(values)}`);

const start = (script, args) => new Promise((done) => {
  const child = spawn(process.execPath, [script, '--one', ...args.map(String)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; let err = '';
  child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { err += d; });
  child.on('close', (code) => {
    const line = out.split('\n').findLast((l) => l.startsWith('@@'));
    done(code === 0 && line ? JSON.parse(line.slice(2)) : { error: err.split('\n').find((l) => /Error/.test(l)) ?? `stopped with exit ${code}` });
  });
});

/** queue: argument lists. Returns [args, answer] pairs, in any order; stops the program when a job failed. */
export async function runJobs(script, queue, count) {
  const waiting = [...queue]; const got = []; const failed = [];
  await Promise.all(Array.from({ length: count }, async () => {
    while (waiting.length) {
      const args = waiting.shift(); const began = Date.now(); const r = await start(script, args); const name = args.slice(0, 2).join(' ');
      if (r.error) failed.push(`${name}: ${r.error}`); else got.push([args, r]);
      console.log(`${name.padEnd(34)} ${((Date.now() - began) / 1000).toFixed(0)} s${r.error ? `  ERROR ${r.error}` : ''}`);
    }
  }));
  if (failed.length) { console.error(failed.join('\n')); process.exit(1); }
  return got;
}
