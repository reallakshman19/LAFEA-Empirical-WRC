/**
 * Runs every LAFEA / EMP1 / WRC node check in scripts/ and reports a summary.
 *
 * Selected: *-check.mjs, *-self-test.mjs, *-source-guard.mjs, *-falsifiers.mjs, and the
 * independent WRC hand-calculation scripts (*-handcalc.mjs, *-refreeze.mjs), plus the scripts named in ALSO_RUN.
 * Checks listed in scripts/known-upstream-failures.json are skipped by default and reported as
 * KNOWN: each is a REAL_GAP (a real limitation, with the reason), SLOW (too long for this run) or
 * a HELPER (a script another check runs with arguments). Pass --include-known to run them anyway.
 * Checks that need a tool that is not installed (python3) are reported as SKIPPED with the reason;
 * CI (ubuntu-latest) has it, so they run there.
 * A check that exits with code 78 (SKIP_EXIT_CODE, from scripts/lib/private-benchmarks.mjs) is reported as SKIPPED
 * with the last line it printed as the reason: its private benchmarks are not on this machine (decision 25).
 *
 * Several checks run at once, each in its own process: three on a machine with four cores or more (--jobs=1 for one at
 * a time). So the lines come in the order the checks finish; the summary keeps the order of their names. A check that
 * measures its own speed runs alone, after the others (scripts/lib/check-pool.mjs).
 *
 * Usage: node scripts/run-all-checks.mjs [filter-substring] [--jobs=n] [--timeout=ms] [--include-known]
 *        [--shard=i/n] [--list]
 * --shard=1/2 runs one of two parts of the list (CI runs them as parallel jobs); --list only names what would run.
 * Writes reports/checks-summary.json. Exit code 1 if any non-known check fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ALONE, defaultJobs, runNode, runPool } from './lib/check-pool.mjs';
import { shardOf } from './lib/shard.mjs';

const args = process.argv.slice(2);
const filter = args.find((a) => !a.startsWith('--')) ?? '';
const timeout = Number(args.find((a) => a.startsWith('--timeout='))?.split('=')[1] ?? 300000); // a check shares the machine with others
const jobs = Number(args.find((a) => a.startsWith('--jobs='))?.split('=')[1] ?? defaultJobs());
const includeKnown = args.includes('--include-known');
const shard = args.find((a) => a.startsWith('--shard='))?.slice('--shard='.length);
const PATTERN = /(?:-check|-self-test|-source-guard|-falsifiers|-handcalc|-refreeze)\.mjs$/u;
const knownFile = JSON.parse(fs.readFileSync('scripts/known-upstream-failures.json', 'utf8'));
const known = new Map(knownFile.scripts.map((entry) => [entry.name, entry]));

// The B01 route checks were upstream qualification runs that refuse a dirty git tree. Here they
// are regression checks, so they run on a working tree too (the receipt records the override).
const SCRIPT_ARGS = {
  'lafea-b01-registered-route-check.mjs': ['--allow-dirty'],
  'lafea-b01-metamorphic-route-check.mjs': ['--allow-dirty'],
  'lafea-b01-negative-route-check.mjs': ['--allow-dirty'],
};
// The B01 meshes come from validation/lafea-benchmark-data/B01/mesh-generator.py.
const REQUIRES = {
  'lafea-b01-registered-route-check.mjs': 'python3',
  'lafea-b01-metamorphic-route-check.mjs': 'python3',
  'lafea-b01-negative-route-check.mjs': 'python3',
};
// About 2 minutes on an idle machine, close to the default limit; give it room on a busy one.
const SCRIPT_TIMEOUT = {
  // Batch 5c1: the pipe-shoe shell FE (five shoes and a three-level mesh study), about 2½ minutes alone; its falsifiers
  // run the quick part (about 15 s) once each.
  'shoe-fe-check.mjs': 900000,
  'shoe-fe-falsifiers.mjs': 1200000,
  // Batch 5c2: the FE beside Kellogg (one shoe, then the three standard shoes), about 2 minutes alone; its falsifiers
  // run the quick part (about 20 s) once each.
  'shoe-fe-compare-check.mjs': 900000,
  'shoe-fe-compare-falsifiers.mjs': 1200000,
  // The pipe trunnion's shell FE: six EPRI benchmark trunnions, the nozzle-model comparison and a three-level mesh
  // study, about 1¾ minutes alone.
  'wrc-pipe-trunnion-fe-check.mjs': 900000,
  'wrc-trunnion-toe-check.mjs': 600000,
  'wrc-trunnion-toe-falsifiers.mjs': 900000, // 17 runs of that check, side by side
  // The bare pipe's shell FE: three benchmarks and the workbook example on two meshes, about 1¾ minutes alone.
  'wrc-bare-pipe-fe-check.mjs': 900000,
  // The branch connection's shell FE: six EPRI TR-110996 models and the checks of the model, about 35 s alone.
  'wrc-branch-fe-check.mjs': 900000,
  // Where the branch's C is read and the flag on its weld-line peak: nine solves, about 1¼ minutes alone; its falsifiers
  // run the quick part (about 8 s) once each.
  'wrc-branch-peak-check.mjs': 900000,
  // One attachment on the in-browser mesh beside its own tab's model: fourteen solves, four at a time, about 3 minutes
  // alone; its falsifiers run the quick part (about 10 s) once each.
  'wrc-vessel-shell-check.mjs': 900000,
  'wrc-vessel-shell-falsifiers.mjs': 900000,
  'wrc-several-attachments-check.mjs': 900000,
  'wrc-several-attachments-falsifiers.mjs': 900000,
  'wrc-whole-shell-check.mjs': 900000,
  'wrc-whole-shell-falsifiers.mjs': 900000,
  'wrc-weld-run-falsifiers.mjs': 900000,
  'wrc-cross-check-direction-check.mjs': 600000, // four solves near an end, about 40 s alone; its falsifiers run it once each
  'wrc-cross-check-direction-falsifiers.mjs': 900000,
  'wrc-lug-pad-falsifiers.mjs': 900000, // 12 runs of the check of the lug on a pad (about 30 s), side by side
  // The lug with its weld: two meshes and the cross-check, about 90 s alone; its falsifiers run the quick part (about 8 s) once each.
  'wrc-lug-weld-check.mjs': 900000,
  'wrc-lug-weld-falsifiers.mjs': 900000,
  // A shoe with its weld: four coarse solves, about 25 s alone, once for each of 24 falsifiers, side by side.
  'wrc-shoe-plates-falsifiers.mjs': 900000,
  'wrc-branch-peak-falsifiers.mjs': 900000,
  // The weld-aware joint: eight coarse solves, about 25 s alone; its falsifiers run the quick part once each.
  'wrc-weld-link-falsifiers.mjs': 900000,
  // The pipe's buckling under external pressure: six benchmarks on the fine mesh, about 75 s alone; its falsifiers run
  // the quick part (about 25 s) once each, 14 of them.
  'wrc-ext-pressure-fe-check.mjs': 900000,
  'wrc-ext-pressure-fe-falsifiers.mjs': 1800000,
  'lafea-b02d-v2-governing-response-check.mjs': 600000,
  // The lug shell-FE checks took about 70 s alone when set; by 2026-12-16 about 140 s alone, and over 5 min inside a
  // busy full gate (both timed out there while passing alone).
  'wrc-lug-fe-check.mjs': 600000,
  'wrc-lug-fe-route-check.mjs': 600000,
  // Phase 8.1: three Kt studies, about 5 minutes alone.
  'lafea-plate-kt-study-check.mjs': 600000,
  // Phase 8.3: the plane-strain plate (two Kt-example studies and two closed-form solves), about 2½ minutes alone.
  'lafea-plate-plane-strain-check.mjs': 600000,
};
const available = new Map();
const hasTool = (tool) => {
  if (!available.has(tool)) {
    const probe = spawnSync(tool, ['--version'], { encoding: 'utf8' });
    available.set(tool, !probe.error && probe.status === 0);
  }
  return available.get(tool);
};

// Qualification scripts whose names the pattern does not match but which pass and guard numbers (ADV/FEA-29,
// 2026-12-21): before this list nothing ran them, so a wrong number would not have failed CI.
const ALSO_RUN = new Set([
  'emp1-a-zero-dp-wrc-load-producer-qualification.mjs',
  'emp1-workbench-product-run-qualification.mjs',
]);
const scripts = shardOf(fs.readdirSync('scripts')
  .filter((name) => (ALSO_RUN.has(name) || (PATTERN.test(name) && /lafea|emp1|wrc|shoe/iu.test(name))) && name.includes(filter))
  .sort(), shard);
if (args.includes('--list')) {
  console.log(scripts.join('\n'));
  process.exit(0);
}

const began = Date.now();
async function runCheck(name) {
  if (known.has(name) && !includeKnown) return { name, status: 'KNOWN', kind: known.get(name).kind };
  if (REQUIRES[name] && !hasTool(REQUIRES[name])) {
    process.stdout.write(`SKIPPED ${name} (needs ${REQUIRES[name]})\n`);
    return { name, status: 'SKIPPED', reason: `needs ${REQUIRES[name]} on PATH` };
  }
  const started = Date.now();
  const run = await runNode([path.join('scripts', name), ...(SCRIPT_ARGS[name] ?? [])], { timeout: Math.max(timeout, SCRIPT_TIMEOUT[name] ?? 0) });
  if (run.status === 78 && !run.error) {
    const reason = run.stdout.trim().split('\n').at(-1) || 'private benchmarks not here';
    process.stdout.write(`SKIPPED ${name} (${reason})\n`);
    return { name, status: 'SKIPPED', reason };
  }
  const status = run.error?.code === 'ETIMEDOUT' ? 'TIMEOUT' : run.status === 0 ? 'PASS' : 'FAIL';
  const errorLines = `${run.stderr}\n${run.stdout}`.split('\n')
    .filter((line) => /Error|ENOENT|assert|expected|missing|FAIL/iu.test(line)).slice(0, 3).join(' | ');
  process.stdout.write(`${status.padEnd(7)} ${name}\n`);
  // Retain the new actual coupled-solve numbers in existing CI logs, not only a green status.
  if (name === 'lafea-physical-shell-mechanics-check.mjs' && status === 'PASS') process.stdout.write(run.stdout);
  return {
    name, status, ms: Date.now() - started,
    ...(known.has(name) ? { knownKind: known.get(name).kind } : {}),
    ...(status === 'PASS' ? {} : { error: errorLines.slice(0, 500) }),
  };
}
// The long ones first, so none is left to run on its own at the end.
const results = await runPool(scripts, runCheck, { jobs, first: new Set(Object.keys(SCRIPT_TIMEOUT)), alone: ALONE });

const counts = results.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});
fs.mkdirSync('reports', { recursive: true });
fs.writeFileSync('reports/checks-summary.json', `${JSON.stringify({ counts, results }, null, 2)}\n`);
console.log(`\n${JSON.stringify(counts)}  (details: reports/checks-summary.json)\n${results.length} checks, ${jobs} at a time, in ${((Date.now() - began) / 60000).toFixed(1)} minutes`);
process.exit(results.some((r) => (r.status === 'FAIL' || r.status === 'TIMEOUT') && !r.knownKind) ? 1 : 0);
