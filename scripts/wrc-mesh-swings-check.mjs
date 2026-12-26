/**
 * What the 2 % swing lets pass beside a weld (docs/MESH-SWINGS.md; the owner's decision of 2026-12-25), from tools/calculix/solid/settle.json:
 * 392 readings of 43 joints that have a solid model, each on three meshes.
 *  S1. The file's verdicts are the rule's, worked out again from its three values; the lugs' are those of lugs-weld.json too.
 *  S2. The counts the document gives. Nothing passes that swings by more than 2 % in all.
 *  S3. Where every place of a joint now passes under a load, and did not before, the highest stress of the two sides is not below the solid's.
 *  S4. One joint solved again gives the file's values.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roundToeRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { SWING_LIMIT, judgeConvergence } from '../src/core/mesh-convergence/index.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { meshesOf } from '../src/app/convergence/series.js';
import { weldInputs } from '../tools/calculix/solid/more.mjs';

const ok = (name) => console.log(`PASS ${name}`);
const read = (name) => JSON.parse(readFileSync(new URL(`../tools/calculix/solid/${name}`, import.meta.url), 'utf8'));
const rows = read('settle.json').rows.map(([name, load, place, meshes, verdict, trend, over]) => ({ name, load, place, meshes, verdict, trend, over }));
const LOADS = ['FA', 'ML', 'MC', 'MT'];
const swing = (r) => (Math.max(...r.meshes) - Math.min(...r.meshes)) / r.meshes[2];
const before = (r) => r.verdict === 'PASS' && r.trend !== 'OSCILLATORY';

// S1. A swing is judged from the values alone; a trend's verdict also needs the mesh sizes, so those are judged for the lugs, whose sizes are on file.
for (const r of rows) {
  const again = judgeConvergence({ values: r.meshes, meshSizes: [3, 2, 1], quantity: 'WELD_STRUCTURAL_STRESS' });
  if (r.trend === 'OSCILLATORY' || again.trend === 'OSCILLATORY') assert.deepEqual([again.trend, again.verdict], [r.trend, r.verdict], `S1 ${r.name} ${r.load} ${r.place}`);
}
for (const { name, app } of read('lugs-weld.json').rows) for (const l of LOADS) for (const place of ['pipe', 'lug']) {
  const row = rows.find((r) => r.name === `lug ${name}` && r.load === l && r.place === place); const { meshes, verdict } = app[place][l];
  const again = judgeConvergence({ values: meshes, meshSizes: meshesOf(app.unknowns).sizes, quantity: 'WELD_STRUCTURAL_STRESS' });
  assert.deepEqual([again.verdict, verdict, again.trend], [row.verdict, row.verdict, row.trend], `S1 lug ${name} ${l} ${place}`);
}
ok('S1 the file\'s verdicts are the rule\'s');

// S2.
{
  const count = (list) => [list.length, list.filter(before).length, list.filter((r) => r.verdict === 'PASS').length];
  const of = (kind) => count(rows.filter((r) => r.name.startsWith(kind)));
  assert.deepEqual({ all: count(rows), branch: of('branch'), trunnion: of('trunnion'), nozzle: of('nozzle'), lug: of('lug') },
    { all: [392, 244, 296], branch: [104, 58, 71], trunnion: [104, 46, 62], nozzle: [80, 61, 69], lug: [104, 79, 94] }, 'S2 the counts');
  for (const r of rows.filter((x) => x.trend === 'OSCILLATORY')) assert.equal(r.verdict === 'PASS', swing(r) <= SWING_LIMIT, `S2 ${r.name} ${r.load} ${r.place}`);
  assert.ok(rows.filter((r) => r.trend === 'DIVERGENT').every((r) => r.verdict !== 'PASS'), 'S2 a slow drift one way gets no pass');
}
ok('S2 what passes, before and now');

// S3.
{
  const fresh = [];
  for (const name of new Set(rows.map((r) => r.name))) for (const load of LOADS) {
    const all = rows.filter((r) => r.name === name && r.load === load);
    if (!all.every((r) => r.verdict === 'PASS') || all.every(before)) continue;
    const solids = all.filter((r) => r.over !== null); assert.equal(solids.length, 2, `S3 ${name} ${load}: both sides have a solid`);
    fresh.push({ name, load, over: Math.max(...solids.map((r) => r.meshes[1])) / Math.max(...solids.map((r) => r.meshes[1] / r.over)) });
  }
  assert.equal(fresh.length, 31);
  for (const { name, load, over } of fresh) assert.ok(over >= 1, `S3 ${name} ${load} passes and reads ${over} of the solid`);
  console.log(`  ${fresh.length} newly pass at every place: ${Math.min(...fresh.map((f) => f.over)).toFixed(2)} to ${Math.max(...fresh.map((f) => f.over)).toFixed(2)} of the solid`);
}
ok('S3 no joint that newly passes reads below its solid');

// S4.
{
  const name = 'nozzle 10 0.35 wall 0.5'; const run = solveTrunnionFe(weldInputs().find((m) => m.name === name).input, { level: 0, poissonRatio: 0.3 });
  for (const l of LOADS) for (const [id, place] of [['fatigue-WELD', 'round'], ['fatigue-WELD_TUBE', 'tube']]) {
    const now = roundToeRanges(run, { [l]: 1 }).find((r) => r.id === id).range; const [filed] = rows.find((r) => r.name === name && r.load === l && r.place === place).meshes;
    assert.ok(Math.abs(now / filed - 1) < 1e-3, `S4 ${l} ${place}: ${now} against ${filed}`);
  }
}
ok('S4 solved again, the first mesh gives the file\'s values');
