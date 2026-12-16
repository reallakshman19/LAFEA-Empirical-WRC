/**
 * Decision 25, batch 1 (SHOE-B1-AC3): the private-benchmark harness itself, runnable anywhere (CI too).
 *
 * 1. With no oracle, a check that needs it exits 78 and prints the reason, and the check runner reports that as
 *    SKIPPED, not PASS or FAIL.
 * 2. validateShoeOracle accepts a complete made-up oracle and names each fault in a broken one (a missing case, a
 *    repeated case, a case whose cells do not hold its inputs, a weld case likewise). The made-up oracle has no
 *    workbook numbers in it.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LOAD_CASES, SKIP_EXIT_CODE, loadShoeOracle, validateShoeOracle } from './lib/private-benchmarks.mjs';

// 1. No oracle: exit 78 with the reason; the runner calls it SKIPPED.
{
  const missing = path.join(os.tmpdir(), 'no-such-shoe-oracle.json');
  const run = spawnSync(process.execPath, ['scripts/shoe-private-benchmarks-check.mjs'], { encoding: 'utf8', env: { ...process.env, SHOE_ORACLE: missing } });
  assert.equal(run.status, SKIP_EXIT_CODE, 'a missing oracle is a skip');
  assert.match(run.stdout.trim().split('\n').at(-1), /private benchmarks not here/u);
  assert.equal(loadShoeOracle(missing).available, false);
  const runner = fs.readFileSync('scripts/run-all-checks.mjs', 'utf8');
  assert.match(runner, /run\.status === 78 && !run\.error/u, 'the runner turns exit 78 into SKIPPED');
  assert.match(runner, /status: 'SKIPPED', reason/u);
}

// 2. A made-up oracle: two sizes per material, every pad and load case.
const made = () => {
  const block = (first) => ({ [`CK${first}`]: 2, [`CK${first + 1}`]: 4, [`CK${first - 1}`]: 'NPS' });
  const localStress = [];
  for (const material of ['CS', 'SS']) for (const nps of [2, 4]) for (const pad of ['Y', 'N']) for (const loadCase of LOAD_CASES) {
    localStress.push({ inputs: { material, nps, pad, loadCase }, cells: { N14: material, N16: nps, N19: pad, AH22: loadCase, BS35: 'PASS' } });
  }
  const weld = [{ inputs: { shoeLoad: 'Standard', material: 'CS', nps: 2 }, cells: { K21: 'Standard', K22: 'CS', K24: 2 } }];
  return { localStress, weld, templates: { localStressCS: block(46), localStressSS: block(84) } };
};
assert.deepEqual(validateShoeOracle(made()), [], 'a complete oracle has no problems');
{
  const o = made(); o.localStress.pop();
  assert.match(validateShoeOracle(o).join('\n'), /missing local case SS 4 N Blast/u);
}
{
  const o = made(); o.localStress.push(o.localStress[0]);
  assert.match(validateShoeOracle(o).join('\n'), /is repeated/u);
}
{
  const o = made(); o.localStress[3].cells.N16 = 99;
  assert.match(validateShoeOracle(o).join('\n'), /did not recalculate/u);
}
{
  const o = made(); o.weld[0].cells.K22 = 'SS';
  assert.match(validateShoeOracle(o).join('\n'), /weld case 0/u);
}
assert.match(validateShoeOracle({}).join('\n'), /no localStress or weld list/u);

console.log('PASS shoe-private-benchmarks-harness: a missing oracle is SKIPPED (exit 78), and the validator names every fault in a made-up oracle');
