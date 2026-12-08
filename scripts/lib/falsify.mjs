/**
 * Modelling tool spec, core step C0: falsifiers.
 *
 * A check is only trusted if breaking the code it guards makes it fail. A falsifier is that break, written down:
 * one or more mutations { file, find, replace }, applied in memory while the check runs (mutate-register.mjs),
 * never on disk. Each falsifier names the acceptance criteria it covers (`covers`, see
 * docs/modelling-tool/work-packages.json).
 *
 * Outcomes:
 * - killed: the check failed with an assertion. This is the only good outcome;
 * - survived: the check still passed, so it does not guard what the falsifier broke;
 * - stale: a `find` does not occur exactly once, so the falsifier no longer applies (checked on disk before the
 *   run, and again while the check loads the file);
 * - crashed: the check failed some other way (a syntax error from the mutation, a missing file), which proves
 *   nothing about the check.
 *
 * A falsifier file (scripts/<check name>-falsifiers.mjs) exports CHECK and FALSIFIERS, and runs them when it is
 * run itself:
 *
 *   export const CHECK = 'scripts/wrc-sketch-history-check.mjs';
 *   export const FALSIFIERS = [{ name, covers: ['K2-AC1'], mutations: [{ file, find, replace }] }];
 *   if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REGISTER = pathToFileURL(fileURLToPath(new URL('./mutate-register.mjs', import.meta.url))).href;
const ASSERTION = /AssertionError|ERR_ASSERTION/u;

/** How many times `find` occurs in the file on disk (line endings compared as \n). */
export function occurrences(mutation, root = process.cwd()) {
  const file = path.resolve(root, mutation.file);
  if (!fs.existsSync(file)) return 0;
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/gu, '\n');
  return text.split(mutation.find.replace(/\r\n/gu, '\n')).length - 1;
}

/** Runs `check` with the mutations applied in memory, and says what happened. */
export function falsify(check, mutations, { root = process.cwd(), expect = ASSERTION, timeout = 180000 } = {}) {
  for (const m of mutations) {
    const n = occurrences(m, root);
    if (n !== 1) return { outcome: 'stale', detail: `"${m.find.slice(0, 60)}" occurs ${n} times in ${m.file}, not once` };
  }
  const run = spawnSync(process.execPath, ['--import', REGISTER, check], {
    cwd: root, encoding: 'utf8', timeout,
    env: { ...process.env, MUTATIONS: JSON.stringify(mutations), MUTATIONS_ROOT: root },
  });
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  if (run.status === 3) return { outcome: 'stale', detail: output.trim().split('\n').pop() };
  if (run.status === 0) return { outcome: 'survived', detail: 'the check still passed' };
  if (run.status === 1 && expect.test(output)) return { outcome: 'killed', detail: firstAssertion(output) };
  return { outcome: 'crashed', detail: `exit ${run.status ?? run.signal}: ${output.trim().split('\n').slice(-3).join(' | ').slice(0, 300)}` };
}

function firstAssertion(output) {
  const line = output.split('\n').find((l) => ASSERTION.test(l)) ?? '';
  return line.trim().slice(0, 200);
}

/** Runs every falsifier of a check; fails (exit code 1) unless every one is killed. */
export function runFalsifiers(check, falsifiers, options = {}) {
  const bad = [];
  for (const f of falsifiers) {
    const r = falsify(check, f.mutations, options);
    const covers = [].concat(f.covers ?? []).join(', ');
    console.log(`  ${r.outcome === 'killed' ? 'KILLED  ' : r.outcome.toUpperCase().padEnd(8)} ${f.name}${covers ? ` [${covers}]` : ''}${r.outcome === 'killed' ? '' : `: ${r.detail}`}`);
    if (r.outcome !== 'killed') bad.push(`${f.name}: ${r.outcome}`);
  }
  const name = path.basename(check);
  if (bad.length) {
    console.log(`${name} falsifiers: ${bad.length} of ${falsifiers.length} not killed. FAIL`);
    process.exitCode = 1;
  } else {
    console.log(`${name} falsifiers: all ${falsifiers.length} killed. PASS`);
  }
  return bad;
}

/** True when the module at `url` is the script node was started with. */
export function isMain(url) {
  if (!process.argv[1]) return false;
  const a = pathToFileURL(path.resolve(process.argv[1])).href;
  return process.platform === 'win32' ? a.toLowerCase() === url.toLowerCase() : a === url;
}
