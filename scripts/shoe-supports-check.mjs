/**
 * Decision 25, batch 6a (SHOE-B6-AC1, SHOE-B6-AC3): many supports at once.
 *
 *  1. The table equals the single checks run one by one: for every support, its verdict, worst ratio, where and case
 *     are those of runShoeCase on the shoe with that support's loads as its load cases, and the worst of each check is
 *     the worst of that check's items there (SHOE-B6-AC1).
 *  2. The paste reads a Support column (Tag, Node), a blank cell as the row above's support, a case name repeated
 *     across supports but not within one; kinds and pressures from the table, else from the shoe's load case of the same
 *     name, else Sustained and the design pressure; the problems are named (no Support column, a first row with no
 *     tag, a support column in the one-shoe paste, too many cases for one support) (SHOE-B6-AC3).
 *  3. Supports are kept in the case (and so the project file); a support with a bad load is not checked and says
 *     why, the rest still are; the counts add up.
 */
import assert from 'node:assert/strict';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, runShoeCase } from '../src/app/shoe/shoe-case.js';
import { parseShoeLoads } from '../src/app/shoe/shoe-loads.js';
import { runSupports, supportsFromPaste } from '../src/app/shoe/shoe-supports.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const base = clone(DEFAULT_SHOE_CASE);

// 2. Reading.
const TABLE = [
  'Node\tCase\tFx (N)\tFy (N)\tFz (N)',
  '100\tL1 (SUS)\t0\t-21000\t500',
  '\tL2 (EXP)\t-7000\t-20000\t3000',
  '\tThermal\t-1000\t-20000\t0',
  '110\tL1 (SUS)\t0\t-18000\t0',
  '\tL3 (OCC)\t30000\t-25000\t21000',
  '120\tL1 (SUS)\t0\t-9000\t0',
].join('\n');
const parsed = parseShoeLoads(TABLE, { supports: true });
assert.deepEqual(parsed.problems, []);
assert.deepEqual(parsed.rows.map((r) => r.support), ['100', '100', '100', '110', '110', '120'], 'a blank support is the row above\'s');
const own = clone(base.cases); own[1].pressure = 14;
const read = supportsFromPaste(parsed, own);
assert.deepEqual(read.problems, []);
assert.deepEqual(read.supports.map((s) => [s.tag, s.cases.length]), [['100', 3], ['110', 2], ['120', 1]]);
assert.deepEqual(read.supports[0].cases[2], { name: 'Thermal', kind: 'THERMAL', W: 20, WL: 1, WC: 0, pressure: 14 }, 'kind and pressure from the shoe\'s own case of the same name');
assert.equal(read.supports[0].cases[1].kind, 'THERMAL', 'a CAESAR II tag sets the kind');
assert.equal(read.supports[0].cases[1].pressure, '', 'no case of that name: the design pressure');
const plain = supportsFromPaste(parseShoeLoads('Tag\tCase\tW\tWL\tWC\nS1\tGravity\t5\t0\t0', { supports: true }), own);
assert.equal(plain.supports[0].cases[0].kind, 'SUSTAINED', 'no tag and no case of that name: Sustained');
const typed = supportsFromPaste(parseShoeLoads('Support\tCase\tType\tW\tWL\tWC\tP\nS1\tThermal\tOCC\t5\t1\t1\t3', { supports: true }), own);
assert.deepEqual([typed.supports[0].cases[0].kind, typed.supports[0].cases[0].pressure], ['OCCASIONAL', 3], 'the table\'s own type and pressure win');

const problems = (text, opts = { supports: true }) => parseShoeLoads(text, opts).problems.join(' ');
assert.match(problems('Case\tW\tWL\tWC\nA\t1\t2\t3'), /no Support column/u);
assert.match(problems('Support\tCase\tW\tWL\tWC\n\tA\t1\t2\t3'), /no support tag/u);
assert.match(problems('Support\tCase\tW\tWL\tWC\nS1\tA\t1\t2\t3\n\ta\t1\t2\t3'), /"a" of support "S1" is also on line 2/u);
assert.equal(problems('Support\tCase\tW\tWL\tWC\nS1\tA\t1\t2\t3\nS2\tA\t1\t2\t3'), '', 'one name in two supports is fine');
assert.match(problems('Node\tCase\tW\tWL\tWC\n1\tA\t1\t2\t3', {}), /Paste it under "Many supports"/u);
assert.match(problems(['Support\tCase\tW\tWL\tWC', ...Array.from({ length: 51 }, (_, i) => `S1\tC${i}\t1\t0\t0`)].join('\n')), /"S1" has 51 load cases/u);
assert.match(supportsFromPaste(parseShoeLoads('Support\tCase\tW\tWL\tWC', { supports: true })).problems.join(' '), /at least one row/u);
assert.equal(supportsFromPaste(parseShoeLoads('Support\tCase\tW\tWL', { supports: true })).supports, null, 'nothing read while there is a problem');

// 1. The table equals the single checks one by one.
const job = normalizeShoeCase({ ...base, supports: read.supports });
const r = runSupports(job);
assert.equal(r.count, 3);
r.supports.forEach((x, i) => {
  const single = runShoeCase({ ...job, cases: read.supports[i].cases });
  assert.equal(single.ok, true);
  assert.equal(x.pass, single.pass, `${x.tag}: the verdict`);
  assert.equal(x.worst.ratio, single.worst.ratio, `${x.tag}: the worst ratio`);
  assert.equal(x.worst.where, single.worst.where, `${x.tag}: where`);
  assert.equal(x.worst.caseName, single.worst.caseName, `${x.tag}: the case`);
  for (const check of ['Kellogg', 'Weld', 'Shoe section']) {
    const ratios = single.cases.flatMap((c) => c.items.filter((it) => it.check === check).map((it) => it.ratio));
    assert.equal(x.byCheck[check], Math.max(...ratios), `${x.tag}: the worst ${check}`);
  }
});
assert.equal(r.supports[1].pass, false, 'support 110 fails (30 kN WL, 21 kN WC)');
assert.equal(r.supports[0].pass, true);
assert.deepEqual([r.passing, r.failing, r.blocked], [2, 1, 0]);
assert.equal(r.worst.tag, '110', 'the worst support');

// 3. Kept, blocked, counted.
assert.deepEqual(normalizeShoeCase(clone(job)).supports, job.supports, 'kept through a save');
assert.deepEqual(normalizeShoeCase(clone(base)).supports, [], 'an older case has no supports');
const broken = clone(job); broken.supports[2].cases[0].WL = 'x';
const rb = runSupports(broken);
assert.equal(rb.supports[2].ok, false);
assert.match(rb.supports[2].problems.join(' '), /WL is not a number/u);
assert.deepEqual([rb.passing, rb.failing, rb.blocked, rb.count], [1, 1, 1, 3]);
assert.equal(rb.supports[0].worst.ratio, r.supports[0].worst.ratio, 'the others are still checked');
const none = clone(job); none.supports[0].cases = [];
assert.equal(runSupports(none).supports[0].ok, false, 'a support with no load cases is not checked');
console.log('PASS shoe-supports: each support equals the single check run one by one (verdict, worst ratio, where, case, the worst of each check), the paste reads tags (blank = above), kinds and pressures from the table or the shoe\'s own cases, names every problem; supports are kept, a bad one is not checked while the rest are');
