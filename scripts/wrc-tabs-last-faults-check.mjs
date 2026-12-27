/**
 * Empirical tabs 2 to 7, the five faults left open by the closure of the reviews (docs/TABS-2-TO-7-REVIEW.md, section 3).
 *
 *  L1. shoe (T2-09): a blank plate size gives a sentence in place of the plan, never NaN in a drawing, and the check waits for it.
 *  L2. trunnion (T3-09): with the pad's thickness blank the section through the weld is not drawn; with it, or without a pad, it is.
 *  L3. branch (T5-07): the example's 19.8 ksi shows as 136.55 and stays whole in the case; a number somebody typed is never rounded.
 *  L4. external pressure (T7-04): the boxes for a typed B are put away with a material table, and what they hold is kept and not used.
 *  L5. bare pipe (T4-01): a wall in metres is warned about, with the result unchanged; no pipe of the two standards is.
 */
import assert from 'node:assert/strict';
import { DEFAULT_BARE_PIPE_CASE, normalizeBarePipeCase, runBarePipeCase } from '../src/app/barepipe/barepipe-case.js';
import { buildBarePipeRecordHtml } from '../src/app/barepipe/barepipe-record.js';
import { DEFAULT_BRANCH_CASE, normalizeBranchCase } from '../src/app/branch/branch-case.js';
import { normalizeExtPressureCase } from '../src/app/extpressure/extpressure-case.js';
import { runUg28Case, usesTypedB } from '../src/app/extpressure/ug28-case.js';
import { jointDrawable } from '../src/app/joint/joint-view.js';
import { normalizeShoeCase, runShoeCase, shoePlates } from '../src/app/shoe/shoe-case.js';
import { planSvg, planView } from '../src/app/shoe/shoe-plan.js';
import { shoeSketchSvg } from '../src/app/shoe/shoe-sketch.js';
import { normalizeTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { feTrunnionInput } from '../src/app/trunnion/trunnion-compare.js';
import { trunnionJointSketch } from '../src/app/trunnion/trunnion-joint-view.js';
import { tidyNumber } from '../src/app/ui-kit/field-view.js';
import { THIN_WALL_RATIO, thinWallWarning } from '../src/app/ui-kit/possible-size.js';
import { PIPE_DIMENSIONS } from '../src/data/pipe-dimensions.js';

const ok = (name) => console.log(`  ok   ${name}`);

{
  const whole = normalizeShoeCase({});
  const svg = planSvg(shoePlates(whole.shoe), whole.pad);
  assert.match(svg, /^<svg class="shoe__plan"/u); assert.equal((svg.match(/data-plate-id/gu) ?? []).length, 3); assert.doesNotMatch(svg, /NaN/u);
  assert.equal(planSvg(shoePlates(whole.shoe), whole.pad, { view: planView(shoePlates(whole.shoe), whole.pad) }), svg, 'L1 the view given while dragging');
  for (const key of ['webLength', 'gussetLength', 'plateThickness']) {
    const c = normalizeShoeCase({ shoe: { ...whole.shoe, [key]: '' } });
    const drawn = planSvg(shoePlates(c.shoe), c.pad);
    assert.doesNotMatch(drawn, /NaN|<svg/u, `L1 ${key}`); assert.match(drawn, /cannot be drawn: a dimension is blank/u); assert.doesNotMatch(shoeSketchSvg(c), /NaN/u);
    assert.equal(runShoeCase(c).status, 'INPUT_REQUIRED', `L1 ${key} stops the check`);
  }
  const own = shoePlates(whole.shoe).map((p, i) => (i ? p : { ...p, x: NaN })); assert.doesNotMatch(planSvg(own, null), /NaN/u, 'L1 a plate of its own without a place');
  ok('L1 a blank plate size puts no NaN in the plan');
}

{
  const dims = (pad) => { const input = feTrunnionInput(normalizeTrunnionCase({ pad, weld: { leg: 7 } })); return { runWall: input.pipeWall, branchWall: input.trunnionWall, padThickness: input.pad?.thickness ?? 0, leg: 7 }; };
  const blank = dims({ on: true, thickness: '' });
  assert.match(trunnionJointSketch(blank), /NaN/u, 'L2 the fault: drawn all the same, it holds NaN'); assert.equal(jointDrawable(blank), false, 'L2 so it is not drawn');
  for (const pad of [{ on: true, thickness: 10 }, { on: false, thickness: '' }]) { assert.equal(jointDrawable(dims(pad)), true); assert.doesNotMatch(trunnionJointSketch(dims(pad)), /NaN/u); }
  for (const part of [{ runWall: NaN }, { branchWall: 0 }, { leg: NaN }]) assert.equal(jointDrawable({ ...dims({ on: false }), ...part }), false, 'L2 the walls and the leg as before');
  assert.equal(jointDrawable({ runWall: 3.4, branchWall: 3.05, leg: 3 }), true, 'L2 no pad named');
  ok('L2 the section through the weld waits for the pad\'s thickness');
}

{
  const S = normalizeBranchCase({}).run.S;
  assert.equal(S, (19.8 / 145) * 1000, 'L3 whole in the case'); assert.equal(DEFAULT_BRANCH_CASE.branch.S, S); assert.equal(tidyNumber(S), 136.55, 'L3 as shown');
  assert.equal(tidyNumber(1155450.123456789), 1155450.12, 'L3 the whole part stays'); assert.equal(tidyNumber(0.23 / 1200 / (30 / 1.8)), 0.0000115);
  for (const v of [136.55, 137.88, 323.85, 137.89514, 0.00001198, 200000, 5143.5, 26801141.4944, 3823.2588, 0, -15000, 123456.78901, '', '12', undefined, NaN]) assert.equal(tidyNumber(v), v, `L3 ${v} is shown as it is`);
  ok('L3 the tail of a converted number is not shown, and is kept');
}

{
  const c = (ug28) => { const base = normalizeExtPressureCase({}); return { ...base, ug28: { ...base.ug28, temperature: 150, ...ug28 } }; };
  assert.equal(usesTypedB(c({})), true); assert.equal(usesTypedB(c({ chart: '' })), true, 'L4 nothing chosen yet');
  for (const chart of ['CS-2', 'HA-5']) { assert.equal(usesTypedB(c({ chart })), false, `L4 ${chart}`); assert.deepEqual(runUg28Case(c({ chart, B: 40 })), runUg28Case(c({ chart, B: '' })), 'L4 a B left in the box is not used'); }
  ok('L4 a typed B has a box only while it is used');
}

{
  const bare = (wall, R = 161.9) => runBarePipeCase({ pipe: { ...DEFAULT_BARE_PIPE_CASE.pipe, outsideRadius: R, wall }, load: { F: 20000 } });
  const metres = bare(0.00953);
  assert.match(metres.warning, /^Check the wall: 0\.00953 mm is less than a thousandth of the outside diameter, 323\.8 mm/u); assert.equal(metres.status, 'CALCULATED', 'L5 a warning, not a refusal'); assert.ok(metres.hand.S > 1e6);
  assert.equal(bare(9.53).warning, ''); assert.equal(bare('').warning, undefined, 'L5 a blank is asked for');
  assert.equal(thinWallWarning(1000, 1), '', 'L5 exactly a thousandth'); assert.notEqual(thinWallWarning(1000, 0.99), '');
  let thinnest = 0; let n = 0;
  for (const { sizes } of Object.values(PIPE_DIMENSIONS)) for (const [nps, , D, walls] of sizes) for (const [, t] of walls) { n += 1; thinnest = Math.max(thinnest, D / t); assert.equal(thinWallWarning(D, t), '', `L5 NPS ${nps}, ${t}`); assert.notEqual(thinWallWarning(D, t / 1000), '', `L5 NPS ${nps}, ${t} in metres`); }
  assert.equal(Math.round(thinnest), 171, 'L5 the thinnest pipe, as the words say'); assert.ok(THIN_WALL_RATIO > 5 * thinnest);
  const record = (wall) => buildBarePipeRecordHtml(normalizeBarePipeCase({ pipe: { ...DEFAULT_BARE_PIPE_CASE.pipe, outsideRadius: 161.9, wall } }), { generatedAt: new Date(0) });
  assert.match(record(0.00953), /data-role="record-size-warning">Check the wall/u); assert.doesNotMatch(record(9.53), /record-size-warning/u);
  ok(`L5 a wall in metres is warned about, and none of the ${n} walls in the tables`);
}
console.log('wrc-tabs-last-faults: 5 checks passed');
