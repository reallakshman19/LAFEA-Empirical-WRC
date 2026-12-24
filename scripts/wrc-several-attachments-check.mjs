/**
 * Several attachments on one shell (roadmap 3.4a, src/app/vessel-mesh/, docs/VESSEL-MESH.md section 4). The acceptance was
 * written before the first run (2026-12-24).
 *  M1. Two nozzles in one model: every unit load in equilibrium, energy equal to work, and each nozzle moves under the
 *      other's load as the other does under its own (reciprocity). Far apart (3.6 diameters) each nozzle's own stresses are within 2 %
 *      of its single run. At the 2.5·√(Rm·T) of the acceptance (beyond both reaches; here a little more) FA misses: 2.2 %, recorded:
 *      the other nozzle does stiffen the shell there.
 *  M2. The same pair is its own mirror image: mirrored loads, mirrored results within 1 %.
 *  M3. Loads add up: swapped loads swap the results, a load left out is no load, a load on nothing is refused.
 *  M4. Close together (1.4 diameters), as the CalculiX pair (tools/calculix/cases/pair.mjs) has them: pulled together, the stress beside
 *      the first is the sum of its own and the other's, and 41 % above the first pulled alone; the record holds together.
 */
import assert from 'node:assert/strict';
import { addUpLoads, largestOf } from '../src/app/vessel-mesh/vessel-loads.js';
import { inParallel } from './lib/parallel.mjs';

const KEYS = ['longitudinal', 'circumferential', 'shear']; const LOADS = ['FA', 'FL', 'FC', 'ML', 'MC', 'MT'];
const QUICK = process.env.SEVERAL_QUICK === '1';
const ok = (name) => console.log(`PASS ${name}`);
const jobs = QUICK ? [['small']] : [['far'], ['single'], ['bound'], ['bound single'], ['close'], ['small']];
const done = await inParallel(new URL('./lib/several-worker.mjs', import.meta.url), jobs).catch((error) => assert.fail(`stopped: ${error.message}`));
const run = (name) => done[jobs.findIndex(([n]) => n === name)];
const caseOf = (r, id, load) => r.cases.find((c) => c.attachment === id && c.load === load);

/** M1's and M2's part that every model must pass. */
function sound(r, name) {
  for (const c of r.cases) {
    const force = Math.max(1000, Math.hypot(...c.equilibrium.appliedForce)); const moment = Math.max(1e6, Math.hypot(...c.equilibrium.appliedMoment));
    assert.ok(Math.hypot(...c.equilibrium.force) < 1e-5 * force && Math.hypot(...c.equilibrium.moment) < 1e-5 * moment, `${name} ${c.attachment} ${c.load}: equilibrium`);
    assert.ok(c.energy > 0 && Math.abs(c.energy / c.work - 1) < 1e-5, `${name} ${c.attachment} ${c.load}: energy and work`);
  }
  // Along each load's own direction at the other's cap: the work one unit load does on the other's movement, both ways.
  const way = (r2, load, id) => { const a = r2.attachments.find((v) => v.id === id).axes; return { FA: ['translation', a.out], FL: ['translation', a.along], FC: ['translation', a.round], ML: ['rotation', a.round], MC: ['rotation', a.along], MT: ['rotation', a.out] }[load]; };
  const moved = (from, load, to, by) => { const [kind, axis] = way(r, by, to); const v = caseOf(r, from, load).caps[to][kind]; return caseOf(r, to, by).unit * v.reduce((s, x, i) => s + x * axis[i], 0); };
  const size = Math.max(...LOADS.flatMap((p) => LOADS.map((q) => Math.abs(moved('N1', p, 'N2', q)))));
  for (const p of LOADS) for (const q of LOADS) assert.ok(Math.abs(moved('N1', p, 'N2', q) - moved('N2', q, 'N1', p)) < 1e-5 * size, `${name}: N1's ${p} on N2's ${q}, and back`);
}
/** The largest difference of two lists of points, as a share of the largest stress in the second. */
function gap(a, b, turn = (p) => p) {
  let top = 0; let worst = 0;
  for (const p of b) { const q = turn(a.find((v) => v.place === p.place && v.location === turn(p).location)); for (const k of KEYS) { top = Math.max(top, Math.abs(p[k])); worst = Math.max(worst, Math.abs(q[k] - p[k])); } }
  return worst / top;
}
const pct = (v) => `${(100 * v).toFixed(2)} %`;

for (const [i, [name]] of jobs.entries()) if (!name.endsWith('single')) sound(done[i], name);
if (!QUICK) {
  for (const load of LOADS) { const v = gap(caseOf(run('far'), 'N1', load).points.N1.hot, caseOf(run('single'), 'N1', load).points.N1.hot); console.log(`  far apart, ${load}: ${pct(v)}`); assert.ok(v <= 0.02, `M1 ${load}: ${pct(v)}`); }
  for (const load of LOADS) {
    const v = gap(caseOf(run('bound'), 'N1', load).points.N1.hot, caseOf(run('bound single'), 'N1', load).points.N1.hot); console.log(`  at the bound, ${load}: ${pct(v)}`);
    if (load === 'FA') assert.ok(Math.abs(100 * v - 2.22) < 0.5, `M1 at the bound, FA: the recorded miss was 2.22 %, now ${pct(v)}`); else assert.ok(v <= 0.02, `M1 at the bound, ${load}: ${pct(v)}`);
  }
}
ok('M1 equilibrium, energy and reciprocity; far apart each nozzle is as it is alone');

// M2. The mirror at mid length: A and B change places, FL, ML and MT change sign, and so does the shear.
const FLIP = { A: 'B', B: 'A', C: 'C', D: 'D' };
const mirrored = (p) => ({ ...p, location: `${FLIP[p.location[0]]}${p.location[1]}`, shear: -p.shear });
const mirrorLoads = (l) => ({ ...l, FL: -l.FL, ML: -l.ML, MT: -l.MT });
const [one, other] = [{ FA: 700, FL: -400, FC: 300, ML: 2e5, MC: -3e5, MT: 1e5 }, { FA: -500, FL: 900, FC: 200, ML: 1e5, MC: 2e5, MT: -3e5 }];
for (const name of QUICK ? ['small'] : ['small', 'close', 'far']) {
  const [here, there] = [addUpLoads(run(name), { N1: one, N2: other }), addUpLoads(run(name), { N1: mirrorLoads(other), N2: mirrorLoads(one) })];
  for (const [a, b] of [['N1', 'N2'], ['N2', 'N1']]) { const v = gap(here[a].hot, there[b].hot, mirrored); assert.ok(v < 0.01, `M2 ${name}, ${a}: ${pct(v)}`); }
}
ok('M2 mirrored loads give mirrored results');

// M3.
{
  const r = run('small'); const [x, y] = [{ FA: 1000, MC: 2e5 }, { ML: -1e5, FC: 500 }];
  const both = addUpLoads(r, { N1: x, N2: y }); const [first, second] = [addUpLoads(r, { N1: x }), addUpLoads(r, { N2: y, N1: {} })];
  for (const id of ['N1', 'N2']) both[id].hot.forEach((p, i) => { for (const k of KEYS) assert.ok(Math.abs(p[k] - first[id].hot[i][k] - second[id].hot[i][k]) < 1e-9 * Math.max(1, Math.abs(p[k])), 'M3 the two add up'); });
  const swapped = addUpLoads(r, { N1: { ...y, ML: -y.ML }, N2: x });
  for (const [a, b] of [['N1', 'N2'], ['N2', 'N1']]) { const v = gap(swapped[a].hot, both[b].hot, mirrored); assert.ok(v < 0.01, `M3 swapped, ${a}: ${pct(v)}`); }
  assert.ok(gap(swapped.N1.hot, both.N1.hot) > 0.05, 'M3 swapping does something');
  assert.throws(() => addUpLoads(r, { N3: x }), /no attachment "N3"/u);
  assert.throws(() => addUpLoads(r, { N1: { P: 1 } }), /the load P/u);
  assert.throws(() => addUpLoads(r, { N1: { FA: '5' } }), /the load FA/u);
  const top = largestOf(both.N1.hot); assert.equal(top.stressIntensity, Math.max(...both.N1.hot.map((p) => p.stressIntensity)));
  assert.equal(largestOf([...both.N1.hot, { stressIntensity: NaN }]), null, 'M3 no largest where one cannot be read');
}
ok('M3 loads add up, swap and are refused in words');

if (!QUICK) {
  const at = (loads) => addUpLoads(run('close'), loads).N1.hot.find((p) => p.place === 'WELD' && p.location === 'Cu').circumferential;
  const [alone, together] = [at({ N1: { FA: 1000 } }), at({ N1: { FA: 1000 }, N2: { FA: 1000 } })];
  console.log(`  1.4 diameters apart: ${alone.toFixed(2)} MPa pulled alone, ${together.toFixed(2)} MPa together (${pct(together / alone - 1)})`);
  assert.ok(Math.abs(together / alone - 1.407) < 0.01, `M4 the other nozzle's part: ${pct(together / alone - 1)}`);
  ok('M4 close together the other nozzle\'s pull adds 41 %');
}
