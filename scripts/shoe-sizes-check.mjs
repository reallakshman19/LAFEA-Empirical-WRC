/**
 * Decision 25, batch 6b (SHOE-B6-AC1, SHOE-B6-AC4): one shoe over a list of pipe sizes.
 *
 *  1. Each size equals the shoe with that size's dimensions typed in by hand, run through runShoeCase: the verdict,
 *     worst ratio, where and case (SHOE-B6-AC1).
 *  2. The table reads Size, OD, Wall and the optional dimensions, in mm or "(in)"; a blank keeps the shoe's own; it
 *     names every problem (no Size or OD column, a size with no OD, a repeated size, a bad length, an unknown column or
 *     unit, too many cells, an empty table) (SHOE-B6-AC4).
 *  3. A shoe of its own plates keeps its plates: L1, L2 and Plate thickness do nothing there and are named; the input
 *     is never changed; sizes are kept in the case; a bad size is not checked while the rest are.
 *  4. The load factor of a size is the smallest factor of its load cases (shoe-limits.js on that size), 0 when the
 *     pressure alone fails.
 */
import assert from 'node:assert/strict';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, runShoeCase } from '../src/app/shoe/shoe-case.js';
import { shoeLimits } from '../src/app/shoe/shoe-limits.js';
import { caseForSize, ignoredForSize, parseShoeSizes, runSizes, sizeFactor } from '../src/app/shoe/shoe-sizes.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const base = normalizeShoeCase(clone(DEFAULT_SHOE_CASE));

// 2. Reading.
const TABLE = 'Size\tOD (in)\tWall (in)\tPad thickness\tL1\tHeight\tPad length\n4"\t4.5\t0.237\t6.02\t200\t\t\n10"\t10.75\t0.365\t\t\t150\t\n24"\t24\t0.375\t9.53\t500\t250\t540';
const read = parseShoeSizes(TABLE);
assert.deepEqual(read.problems, []);
assert.equal(read.sizes.length, 3);
assert.equal(read.sizes[0].outsideDiameter, 114.3, 'inches to mm');
assert.equal(read.sizes[0].wall, 6.0198);
assert.equal(read.sizes[0].padThickness, 6.02, 'mm with no unit');
assert.equal(read.sizes[1].padThickness, '', 'a blank keeps the shoe\'s own');
assert.equal(read.sizes[2].height, 250);
assert.equal(parseShoeSizes('nps;od;thk;pad t;weld leg\n2;60.3;3.91;4;5').sizes[0].weldLeg, 5, 'other spellings and semicolons');
const problems = (text) => parseShoeSizes(text).problems.join(' ');
assert.match(problems('OD\tWall\n100\t5'), /no Size column/u);
assert.match(problems('Size\tWall\nA\t5'), /no OD column/u);
assert.match(problems('Size\tOD\tWall\nA\t\t5'), /Line 2: no OD/u);
assert.match(problems('Size\tOD\nA\t100\na\t200'), /"a" is also on line 2/u);
assert.match(problems('Size\tOD\tWall\nA\t100\t-1'), /Wall is "-1"/u);
assert.match(problems('Size\tOD\tWall\nA\t100\tx'), /Wall is "x"/u);
assert.match(problems('Size\tOD\tSchedule\nA\t100\t40'), /"Schedule" is not a column/u);
assert.match(problems('Size\tOD (ft)\nA\t1'), /"ft" is not a length unit/u);
assert.match(problems('Size\tOD\nA\t100\t5'), /2 cells, but the header row has 1|3 cells/u);
assert.match(problems(''), /at least one size/u);
assert.match(problems('Size\tOD'), /at least one size/u);
assert.match(problems(['Size\tOD', ...Array.from({ length: 101 }, (_, i) => `S${i}\t100`)].join('\n')), /101 sizes/u);

// 1. Each size equals the shoe set by hand.
const job = normalizeShoeCase({ ...clone(base), sizes: read.sizes });
const r = runSizes(job);
const byHand = [
  { pipe: { outsideDiameter: 114.3, wall: 6.0198 }, pad: { thickness: 6.02 }, shoe: { webLength: 200 } },
  { pipe: { outsideDiameter: 273.05, wall: 9.271 }, pad: {}, shoe: { height: 150 } },
  { pipe: { outsideDiameter: 609.6, wall: 9.525 }, pad: { thickness: 9.53, length: 540 }, shoe: { webLength: 500, height: 250 } },
];
r.sizes.forEach((x, i) => {
  const h = byHand[i];
  const typed = { ...clone(base), pipe: { ...base.pipe, ...h.pipe }, pad: { ...base.pad, ...h.pad }, shoe: { ...base.shoe, ...h.shoe } };
  assert.deepEqual(caseForSize(job, job.sizes[i]).pipe, normalizeShoeCase(typed).pipe, `${x.label}: the pipe`);
  const single = runShoeCase(typed);
  assert.equal(x.ok, true);
  assert.equal(x.pass, single.pass, `${x.label}: the verdict`);
  assert.equal(x.worst.ratio, single.worst.ratio, `${x.label}: the worst ratio`);
  assert.equal(x.worst.where, single.worst.where, `${x.label}: where`);
  assert.equal(x.worst.caseName, single.worst.caseName, `${x.label}: the case`);
  for (const check of ['Kellogg', 'Weld', 'Shoe section']) {
    assert.equal(x.byCheck[check], Math.max(...single.cases.flatMap((c) => c.items.filter((it) => it.check === check).map((it) => it.ratio))), `${x.label}: ${check}`);
  }
});
assert.deepEqual([r.passing, r.failing, r.blocked, r.count], [r.sizes.filter((s) => s.pass).length, r.sizes.filter((s) => !s.pass).length, 0, 3]);
assert.ok(r.sizes.some((s) => s.pass) && r.sizes.some((s) => !s.pass), 'the table has a pass and a fail');
// A size whose web is longer than the pad kept from the shoe is refused by itself, with the reason (docs/TABS-2-TO-7-REVIEW.md).
const short = runSizes(normalizeShoeCase({ ...clone(base), sizes: read.sizes.map((s) => ({ ...s, padLength: '' })) }));
assert.deepEqual(short.sizes.map((s) => s.ok), [true, true, false]); assert.match(short.sizes[2].problems.join(' '), /400 mm along the pipe .* is smaller than the shoe on it/u);
const weak = normalizeShoeCase({ ...clone(job), materials: { ...job.materials, shoeS: 2 }, shoe: { ...job.shoe, weldLeg: 0.5 } });
const rw = runSizes(weak);
rw.sizes.forEach((x, i) => {
  const single = runShoeCase(caseForSize(weak, weak.sizes[i]));
  assert.equal(x.worst.check, 'Weld', `${x.label}: a small weld on a weak material, so the weld governs`);
  assert.equal(x.worst.ratio, single.worst.ratio, `${x.label}: the weld's ratio as the single check`);
  assert.equal(x.worst.where, single.worst.where);
});

// 3. Own plates, the input, keeping, a bad size.
const before = JSON.stringify(job);
caseForSize(job, job.sizes[2]);
assert.equal(JSON.stringify(job), before, 'the input is never changed');
const plates = [{ id: 'w', kind: 'web', x: 0, y: 0, length: 300, thickness: 10, faces: 'line' }, { id: 'g', kind: 'gusset', x: 0, y: 0, length: 120, thickness: 10, faces: 'line' }];
const own = normalizeShoeCase({ ...clone(job), shoe: { ...job.shoe, plates } });
const ownSized = caseForSize(own, own.sizes[2]);
assert.equal(ownSized.shoe.webLength, own.shoe.webLength, 'own plates: L1 does nothing');
assert.equal(ownSized.shoe.height, 250, 'own plates: the height still applies');
assert.deepEqual(ignoredForSize(own.shoe, own.sizes[2]), ['L1']);
assert.deepEqual(ignoredForSize(job.shoe, job.sizes[2]), []);
assert.deepEqual(normalizeShoeCase(clone(job)).sizes, job.sizes, 'kept through a save');
assert.deepEqual(normalizeShoeCase(clone(DEFAULT_SHOE_CASE)).sizes, []);
const broken = clone(job); broken.sizes[1].wall = 'x';
const rb = runSizes(broken);
assert.equal(rb.sizes[1].ok, false);
assert.match(rb.sizes[1].problems.join(' '), /pipe wall/u);
assert.equal(rb.blocked, 1);
assert.equal(rb.sizes[0].worst.ratio, r.sizes[0].worst.ratio, 'the others are still checked');

// 4. The load factor.
for (const s of job.sizes) {
  const f = sizeFactor(job, s);
  const limits = shoeLimits(caseForSize(job, s));
  const least = Math.min(...limits.cases.map((x) => x.factor));
  assert.equal(f.factor, least, `${s.label}: the smallest factor`);
  assert.equal(f.caseName, limits.cases.find((x) => x.factor === least).name);
}
assert.equal(sizeFactor({ ...job, pressure: 600 }, job.sizes[0]).factor, 0, 'the pressure alone fails: 0');
assert.equal(sizeFactor({ ...job, cases: [{ name: 'none', kind: 'SUSTAINED', W: 0, WL: 0, WC: 0, pressure: '' }] }, job.sizes[0]).factor, null, 'no loads: no factor');
console.log('PASS shoe-sizes: each size equals the shoe typed in by hand (verdict, worst ratio, where, case, each check), the table reads mm and inches and names every problem, own plates keep their sizes, the input is never changed, sizes are kept, a bad size is not checked while the rest are, the load factor is the smallest of the cases');
