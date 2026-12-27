/**
 * Sizes that cannot exist are refused by the hand checks of the shoe, branch, bare pipe and skirt tabs, and by the skirt's FE
 * (docs/TABS-2-TO-7-REVIEW.md; ADV/FEA-82). The cases are the reviews' own. Nothing else moves: the results recorded from
 * main d5c6140, before the change, are kept below to 9 figures.
 *  S1. A wall of half the outside diameter or more: branch (run and branch pipe), shoe (every check, the supports, the sizes
 *      and the allowable loads), bare pipe. Just under half still runs.
 *  S2. Branch: no wall left after tolerance and corrosion; a pad that does not reach past the branch; a pad of no thickness.
 *  S3. Shoe: a pad smaller than the shoe's weld lines; one that just covers them runs; every standard shoe runs.
 *  S4. Bare pipe: a pad smaller than its bearing, or of no size.
 *  S5. Skirt: one standing wholly in the vessel gets no shell stress, and its temperature and growth stay; one flush with
 *      a thinner shell runs. The FE refuses a wall as thick as the vessel's radius, which used to run out of memory.
 *  S6. The results of the examples and of the reviews' valid cases are those of d5c6140.
 */
import assert from 'node:assert/strict';
import { DEFAULT_BRANCH_CASE, runBranchCase } from '../src/app/branch/branch-case.js';
import { DEFAULT_BARE_PIPE_CASE, runBarePipeCase } from '../src/app/barepipe/barepipe-case.js';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, runShoeCase } from '../src/app/shoe/shoe-case.js';
import { kelloggShoeCheck } from '../src/app/shoe/shoe-kellogg.js';
import { shoeLimits } from '../src/app/shoe/shoe-limits.js';
import { shoeOutline, shoePreset } from '../src/app/shoe/shoe-model.js';
import { runSizes } from '../src/app/shoe/shoe-sizes.js';
import { runSupports } from '../src/app/shoe/shoe-supports.js';
import { standardShoe, tableClasses, tableSizes } from '../src/app/shoe/shoe-lookup.js';
import { applyStandardShoe } from '../src/app/shoe/shoe-standard.js';
import { DEFAULT_SKIRT_CASE, feSkirtInput, runSkirtCase } from '../src/app/skirt/skirt-case.js';
import { skirtFeSpec } from '../src/app/skirt/skirt-fe.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const close = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.abs(b), `${what}: ${a}, was ${b}`);
const NO_PIPE = /cannot exist: its wall, .* mm, is not less than half its outside diameter/u;

// The reviews' cases. Branch 5A: NPS 12 STD run, NPS 6 Sch 40 branch, A106 Gr.B at 150 °C, 2 MPa, 90 degrees, no pad.
const pipe = (outsideDiameter, wall) => ({ outsideDiameter, wall, S: 137.88, E: 1, W: 1, Y: 0.4, corrosionAllowance: 0, millPercent: 12.5 });
const branch = ({ run = {}, br = {}, pad = { on: false } } = {}) => runBranchCase({
  ...DEFAULT_BRANCH_CASE, design: { pressure: 2, angle: 90, temperature: 150 }, run: { ...pipe(323.8, 9.53), ...run }, branch: { ...pipe(168.3, 7.11), ...br }, pad,
});
// Shoe 2A: NPS 12 STD, no pad; bare pipe 4B: NPS 12 STD on 100 mm; skirt: ID 2400, walls 20, 20 and 12.
const shoe = ({ p = {}, pad = {}, s = {} } = {}) => normalizeShoeCase({
  ...DEFAULT_SHOE_CASE, pipe: { outsideDiameter: 323.8, wall: 9.53, corrosionAllowance: 1, millTolerance: { value: 12.5, unit: '%' }, ...p },
  pad: { ...DEFAULT_SHOE_CASE.pad, on: false, ...pad }, shoe: { ...DEFAULT_SHOE_CASE.shoe, webLength: 300, gussetLength: 183, plateThickness: 8, ...s },
});
const bare = ({ p = {}, pad = {} } = {}) => runBarePipeCase({
  ...DEFAULT_BARE_PIPE_CASE, pipe: { ...DEFAULT_BARE_PIPE_CASE.pipe, nps: '', schedule: '', outsideRadius: 161.9, wall: 9.53, ...p },
  pad: { ...DEFAULT_BARE_PIPE_CASE.pad, ...pad }, bearing: { length: 100, width: 4.826 }, load: { F: 20000 }, design: { temperature: 100, Sh: 137.9 },
});
const skirtCase = (vessel = {}, wall = 12) => ({
  ...DEFAULT_SKIRT_CASE, design: { topC: 200, ambientC: 30, S: 138 }, skirt: { ...DEFAULT_SKIRT_CASE.skirt, wall },
  vessel: { insideRadius: 1200, shellWall: 20, headWall: 20, skirtInsideRadius: 1220, junctionDepth: 12, ...vessel },
});

{
  for (const [name, r] of [['run', branch({ run: { wall: 200 } })], ['branch', branch({ br: { wall: 100 } })], ['run in metres', branch({ run: { outsideDiameter: 0.3238 } })]]) {
    assert.equal(r.reinforcement.ok, false, `S1 ${name}`); assert.match(r.reinforcement.reasons.join(' '), NO_PIPE); assert.equal(r.status, 'NOT_CALCULATED');
    assert.deepEqual([r.d300, r.epri], [null, null], `S1 ${name}: no i or k either`);
  }
  assert.equal(branch({ run: { wall: 161.9 } }).reinforcement.ok, false, 'S1 exactly half'); assert.equal(branch({ run: { wall: 161.8 } }).reinforcement.ok, true, 'S1 just under half');
  const thick = shoe({ p: { wall: 200 } }); const r = runShoeCase(thick);
  assert.equal(r.ok, false, 'S1 shoe'); assert.equal(r.problems.length, 1); assert.match(r.problems[0], NO_PIPE); assert.match(r.problems[0], /200 mm.*323\.8 mm/u);
  assert.equal(runShoeCase(shoe({ p: { outsideDiameter: 0.3238 } })).ok, false, 'S1 shoe in metres'); assert.equal(runShoeCase(shoe({ p: { wall: 161.8 } })).ok, true);
  assert.equal(shoeLimits(thick).ok, false, 'S1 no allowable loads');
  assert.equal(runSupports({ ...thick, supports: [{ tag: 'S-1', cases: thick.cases }] }).blocked, 1, 'S1 no support passes on it');
  assert.equal(runSizes({ ...shoe(), sizes: [{ label: 'x', wall: 200 }, { label: 'y', wall: 9.53 }] }).blocked, 1, 'S1 nor a size');
  const plates = shoePreset('E', { webLength: 300, gussetLength: 183 });
  const alone = kelloggShoeCheck({ pipe: { outsideDiameter: 323.8, wall: 200 }, outline: shoeOutline(plates), height: 200, loads: { W: 40000 }, allowable: 137 });
  assert.equal(alone.ok, false, 'S1 Kellogg on its own'); assert.match(alone.reasons.join(' '), NO_PIPE);
  for (const p of [{ wall: 200 }, { outsideRadius: 0.1619 }]) { const b = bare({ p }); assert.equal(b.hand.ok, false, 'S1 bare pipe'); assert.match(b.hand.reasons.join(' '), NO_PIPE); assert.equal(b.check.ok, false); }
  ok('S1 no result for a pipe whose wall is half its diameter or more');
}
{
  for (const [part, words] of [['run', 'run'], ['br', 'branch']]) {
    const r = branch({ [part]: { corrosionAllowance: 12 } }).reinforcement;
    assert.equal(r.ok, false, `S2 ${words} corroded away`); assert.match(r.reasons.join(' '), new RegExp(`The ${words} pipe has no wall left`, 'u'));
  }
  const small = branch({ pad: { on: true, outsideDiameter: 150, thickness: 9.53 } }).reinforcement;
  assert.equal(small.ok, false, 'S2 pad 150 on a 168.3 branch'); assert.match(small.reasons.join(' '), /pad cannot exist: its outside diameter, 150 mm, does not reach past the branch, which is 168\.3 mm/u);
  assert.equal(branch({ pad: { on: true, outsideDiameter: 168.3, thickness: 9.53 } }).reinforcement.ok, false, 'S2 a pad exactly the branch');
  assert.match(branch({ pad: { on: true, outsideDiameter: 300, thickness: 0 } }).reinforcement.reasons?.join(' ') ?? '', /thickness more than 0/u);
  const slant = { ...DEFAULT_BRANCH_CASE, pad: { on: true, outsideDiameter: 160, thickness: 3.4 } };
  assert.match(runBranchCase(slant).reinforcement.reasons?.join(' ') ?? '', /161\.6 mm long on the run/u, 'S2 a slanted branch is longer on the run');
  assert.ok(branch({ pad: { on: true, outsideDiameter: 170, thickness: 9.53 } }).reinforcement.areas.padArea > 0, 'S2 never a negative pad');
  ok('S2 no branch result without a wall, or with a pad inside the branch');
}
{
  const small = runShoeCase(shoe({ pad: { on: true, width: 100, length: 100 } }));
  assert.equal(small.ok, false, 'S3 a 100 × 100 pad under a 300 mm shoe'); assert.match(small.problems.join(' '), /100 mm along the pipe and 100 mm around it, is smaller than the shoe on it: the shoe's welds take 300 by 183 mm/u);
  assert.equal(runShoeCase(shoe({ pad: { on: true, width: 300, length: 299 } })).ok, false); assert.equal(runShoeCase(shoe({ pad: { on: true, width: 182, length: 400 } })).ok, false);
  assert.equal(runShoeCase(shoe({ pad: { on: true, width: 183, length: 300 } })).ok, true, 'S3 a pad that just covers the welds');
  assert.equal(runShoeCase(shoe({ pad: { on: false, width: 100, length: 100 } })).ok, true, 'S3 no pad, no question');
  let n = 0;
  for (const table of ['weld', 'localStress']) for (const cls of tableClasses(table)) for (const nps of tableSizes(table, cls)) {
    const std = standardShoe({ table, cls, nps, pad: true, pressure: 10, tempC: 100 }); if (!std.fields) continue;
    const r = runShoeCase(applyStandardShoe(normalizeShoeCase(DEFAULT_SHOE_CASE), std)); n += 1;
    assert.ok(r.ok || r.status === 'INPUT_REQUIRED', `S3 ${table} ${cls} NPS ${nps}: ${r.problems?.join(' ')}`);
  }
  assert.ok(n > 150, `S3 every standard shoe (${n})`);
  ok(`S3 no shoe result on a pad smaller than its welds; none of the ${n} standard shoes is refused`);
}
{
  for (const pad of [{ length: 50, width: 60 }, { length: 150, width: 0 }, { length: 0, width: 60 }, { length: 150, width: 4 }]) assert.match(bare({ pad: { on: true, ...pad } }).hand.reasons?.join(' ') ?? '', /at least as long and as wide as the bearing/u, `S4 ${JSON.stringify(pad)}`);
  assert.match(bare({ pad: { on: true, thickness: 0 } }).hand.reasons?.join(' ') ?? '', /thickness more than 0/u); assert.equal(bare({ pad: { on: true } }).hand.ok, true);
  ok('S4 no bare pipe figure on a pad smaller than the bearing');
}
{
  const valid = runSkirtCase(skirtCase());
  for (const Rsi of [1018, 900, 1188]) {
    const r = runSkirtCase(skirtCase({ skirtInsideRadius: Rsi }));
    assert.equal(r.shell, null, `S5 ${Rsi}`); assert.match(r.shellReasons.join(' '), new RegExp(`outside radius, ${Rsi + 12} mm, is within the vessel's inside radius, 1200 mm`, 'u'));
    assert.deepEqual([r.ok, r.workbook, r.fin], [true, valid.workbook, valid.fin], 'S5 the temperature and growth do not depend on the radius');
  }
  assert.ok(runSkirtCase(skirtCase({ skirtInsideRadius: 1195 }, 25)).shell, 'S5 a 25 mm skirt flush with the outside of a 20 mm shell'); assert.ok(runSkirtCase(skirtCase({ insideRadius: '' })).shell, 'S5 Ri is the FE\'s input: a blank one stops nothing here');
  for (const [key, words] of [['shellWall', 'shell wall'], ['headWall', 'head wall']]) for (const wall of [1500, 1200]) assert.throws(() => skirtFeSpec(feSkirtInput(skirtCase({ [key]: wall, skirtInsideRadius: 2700 }))), new RegExp(`The ${words}, ${wall} mm, is not less than the vessel's inside radius, 1200 mm`, 'u'), `S5 ${key}`);
  assert.ok(skirtFeSpec(feSkirtInput(skirtCase())));
  ok('S5 no shell stress for a skirt inside the vessel; the FE refuses a wall as thick as the radius');
}
{
  const RECORDED = {
    branch5A: 0.3189202966911381,
    branch5B: 0.15572048063695035,
    branchExample: 0.062159571533797156,
    shoe2A: 1.4168346312119773,
    shoePad: 0.5477280176588424,
    shoeExample: 0.9943312177718467,
    bare4B: 213.22453635264424,
    bare4BWorkbook: 48.27262558462289,
    barePad: 23.205080984970515,
    bareExample: 53.279889592085546,
    skirt: 128.00952058733515,
    skirtExample: 38.24501550410229,
    skirtGrowth: 0.92129375,
  };
  const now = {
    branch5A: branch().reinforcement.ratio, branch5B: branch({ pad: { on: true, outsideDiameter: 300, thickness: 9.53 } }).reinforcement.ratio, branchExample: runBranchCase(DEFAULT_BRANCH_CASE).reinforcement.ratio,
    shoe2A: runShoeCase(shoe()).worst.ratio, shoePad: runShoeCase(shoe({ pad: { on: true, width: 350, length: 340, thickness: 9.53 } })).worst.ratio, shoeExample: runShoeCase(DEFAULT_SHOE_CASE).worst.ratio,
    bare4B: bare().check.stress, bare4BWorkbook: bare().hand.S, barePad: bare({ pad: { on: true } }).hand.S, bareExample: runBarePipeCase(DEFAULT_BARE_PIPE_CASE).check.stress,
    skirt: runSkirtCase(skirtCase()).shell.topBending, skirtExample: runSkirtCase(DEFAULT_SKIRT_CASE).shell.topBending, skirtGrowth: runSkirtCase(skirtCase()).workbook.growthMm,
  };
  assert.deepEqual(Object.keys(now), Object.keys(RECORDED));
  for (const [name, was] of Object.entries(RECORDED)) close(now[name], was, `S6 ${name}`);
  ok('S6 every result recorded before the change is the same');
}
console.log(`wrc-possible-sizes-check: ${checks} checks passed`);
