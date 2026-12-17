/**
 * Decision 25, batch 1 (SHOE-B1-AC2): the private pipe-shoe benchmarks are complete and real.
 *
 * Needs the private oracle (scripts/lib/private-benchmarks.mjs); without it this check is SKIPPED, never passed.
 * With it: every template size × CS/SS × pad yes/no × the five load cases is there once, and every case's own
 * inputs are in its cells, so Excel recalculated each one. Prints counts only: the numbers stay private.
 */
import assert from 'node:assert/strict';
import { requireShoeOracle, validateShoeOracle } from './lib/private-benchmarks.mjs';

const data = requireShoeOracle();
const problems = validateShoeOracle(data);
assert.deepEqual(problems, [], `the private benchmarks are incomplete:\n${problems.slice(0, 10).join('\n')}`);
const verdicts = data.localStress.reduce((n, r) => ({ ...n, [/PASS/u.test(r.cells.BS35) ? 'pass' : 'fail']: (n[/PASS/u.test(r.cells.BS35) ? 'pass' : 'fail'] ?? 0) + 1 }), {});
console.log(`PASS shoe-private-benchmarks: ${data.localStress.length} local-stress cases (${verdicts.pass ?? 0} pass, ${verdicts.fail ?? 0} fail in the workbook), ${data.weld.length} weld cases, each recalculated with its own inputs`);
