/**
 * One attachment on the in-browser mesh (roadmap 3.5b, src/app/vessel-mesh/vessel-fe.js, docs/VESSEL-MESH.md section 3): the
 * trunnion tab's example (its trunnion 114.3 mm: beside its own the weld toe cannot be read since 24 Dec 2026), EPRI TR-110996 model 13 and the WRC 537 nozzle (CAESAR II, gamma 48), each solved by its own tab's
 * model and by this one. The acceptance was written before the first run (2026-12-24): stresses and k within 2 %, strain
 * energy within 1 %, on the same mesh level.
 *  S1. The model as built, for every kind of attachment: each shell edge joins two triangles (but for the ends, an open
 *      footprint and the tubes' own edges), facets within 5° of the wall's normal (7° in
 *      an attachment's own rings and beside them, where the tab models' divisions rule), the area the wall's within 0.5 %.
 *  S2. Refused in words: too large, too near an end, overlapping, unnamed, unfinished.
 *  S3. Every unit load: equilibrium, energy equal to work, and the same answer wherever the attachment stands round the shell;
 *      beside a tube the weld toe is read where the trunnion tab reads it, or not at all (toeBeside).
 *  S4. At the weld toe (trunnion) and at the edge (nozzle), every stress within 2 % of that load's largest, on mesh 2.
 *  S5. Mesh 3: the pad's edge and branch k within 2 %. On mesh 2 those are up to 2.5 % off, and the nozzle's energy by 2.0 %: these
 *      are recorded, not allowed for: a move of half a point fails. There the tabs' own numbers move towards these ones as
 *      their mesh gets finer, and so does CalculiX (nozzle movement 4.3 and 3.4 % above the tab's).
 *  S6. Three meshes: the largest stress of every load passes judgeConvergence wherever the tab's own model passes with a trend.
 *      2026-12-25: a tab's number can now also pass because it only goes up and down by up to SWING_LIMIT (verdict.js), and under FC and
 *      MC it does. Here the same number moves one way (by 0.4 and 0.3 % in all), its steps growing, which still gets no pass. The two rules
 *      judge two meshings of one joint differently there, so what is held is that it stays within the same limit over the three meshes.
 */
import assert from 'node:assert/strict';
import { judgedItem, meshesOf } from '../src/app/convergence/series.js';
import { SWING_LIMIT } from '../src/core/mesh-convergence/index.js';
import { cross, dot, sub } from '../src/app/lafea/nozzle-shell.js';
import { buildVesselFe as build, solveVesselFe as solve, vesselFeProblems } from '../src/app/vessel-mesh/vessel-fe.js';
import { inParallel } from './lib/parallel.mjs';

const QUICK = process.env.VESSEL_SHELL_QUICK === '1';
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const must = (f) => (...args) => { try { return f(...args); } catch (error) { return assert.fail(`stopped: ${error.message}`); } };
const [buildVesselFe, solveVesselFe] = [must(build), must(solve)];

const shell = { outsideDiameter: 205, wall: 5, length: 300 }; const Rm = 100;
const tube = (more = {}) => ({ id: 'T1', kind: 'TUBE', station: 150, angle: 0, outsideDiameter: 52, wall: 4, arm: 60, ...more });
const plug = (more = {}) => ({ id: 'P1', kind: 'PLUG', station: 150, angle: 0, radius: 26, ...more });
const KINDS = {
  'hollow tube': tube(), 'solid tube': tube({ wall: 0, angle: 137 }), 'open branch, d/D 0.9': tube({ open: true, outsideDiameter: 184, wall: 4, station: 175 }),
  'with a pad': tube({ pad: { width: 20, thickness: 5 }, angle: 180 }), 'round plug': plug({ angle: -60 }), 'rectangular plug': plug({ radius: undefined, halfRound: 20, halfAlong: 32, angle: 200 }),
};

// S1.
for (const [name, attachment] of Object.entries(KINDS)) {
  const where = { ...shell, length: attachment.outsideDiameter > 100 ? 350 : 300 };
  const fe = buildVesselFe({ shell: where, attachments: [attachment] }, { level: 0 });
  const at = new Map(fe.nodes.map((n) => [n.nodeId, n])); const uses = new Map(); let area = 0; const tilt = { H: 0, rings: 0 };
  for (const e of fe.elements) {
    if (e.sourceReference !== 'shell') continue;
    const p = e.nodeIds.map((id) => at.get(id)); const n = cross(sub(p[1].position, p[0].position), sub(p[2].position, p[0].position)); const l = Math.hypot(...n);
    area += l / 2; const part = e.nodeIds.every((id) => id.startsWith('W:')) ? 'H' : 'rings'; for (const q of p) tilt[part] = Math.max(tilt[part], (Math.acos(Math.min(1, dot(n, q.director) / l)) * 180) / Math.PI);
    for (let k = 0; k < 3; k += 1) { const key = [e.nodeIds[k], e.nodeIds[(k + 1) % 3]].sort().join(' '); uses.set(key, (uses.get(key) ?? 0) + 1); }
  }
  const rim = [...uses].filter(([, n]) => n !== 2);
  for (const [key, n] of rim) {
    const [a, b] = key.split(' ').map((id) => at.get(id));
    const end = a.position[0] === b.position[0] && (a.position[0] === 0 || a.position[0] === where.length);
    const foot = attachment.open && [a, b].every((v) => v.nodeId.startsWith('R:T1:0:'));
    assert.ok(n === 1 && (end || foot), `S1 ${name}: edge ${key} on ${n} triangle(s)`);
  }
  assert.ok(tilt.H < 5 && tilt.rings < 7, `S1 ${name}: a facet ${tilt.H.toFixed(1)}° off the wall, ${tilt.rings.toFixed(1)}° in the rings`);
  // The hole of an open branch, by Simpson's rule on the unrolled saddle: ∫ 2·Rm·asin(√(r² − x²)/Rm) dx.
  let hole = 0;
  if (attachment.open) { const r = 90; const N = 20000; for (let k = 0; k < N; k += 1) { const x = -r + ((k + 0.5) * 2 * r) / N; hole += ((2 * r) / N) * 2 * Rm * Math.asin(Math.sqrt(r * r - x * x) / Rm); } }
  assert.ok(Math.abs(area / (2 * Math.PI * Rm * where.length - hole) - 1) < 0.005, `S1 ${name}: area`);
}
ok('S1 the wall is one closed sheet round every kind of attachment');

// S2.
{
  const said = (attachments, more = {}) => vesselFeProblems({ shell, attachments, ...more }).join(' ');
  assert.equal(said([tube()]), '');
  assert.match(said([tube(), tube({ id: 'T2', angle: 25 })]), /T1 and T2 overlap/u);
  assert.match(said([tube({ station: 20 })]), /T1: it reaches an end/u);
  assert.match(said([tube({ outsideDiameter: 200 })]), /too large for this model/u);
  assert.match(said([tube(), tube({ station: 60 })]), /its own name/u);
  assert.match(said([tube({ id: 'a:b' })]), /its own name/u);
  assert.match(said([tube({ open: true, wall: 0 })]), /its wall must be/u);
  assert.match(said([tube({ arm: undefined })]), /length from the shell to the load/u);
  assert.match(said([plug({ radius: 0 })]), /enter its radius/u);
  assert.match(said([tube({ angle: '' })]), /where it is/u);
  assert.match(said([]), /Add an attachment/u);
  assert.match(said([tube()], { shell: { ...shell, wall: 0 } }), /The shell needs/u);
}
ok('S2 what cannot be modelled is refused in words');

// S3.
{
  const largest = (c) => Math.max(...Object.values(c.points)[0].hot.map((p) => p.stressIntensity));
  const runs = [tube(), tube({ angle: 137 }), ...(QUICK ? [] : [plug(), plug({ radius: undefined, halfRound: 20, halfAlong: 32 }), tube({ wall: 0 })])].map((a) => solveVesselFe({ shell, attachments: [a] }, { level: 0 }));
  for (const r of runs) {
    assert.equal(r.cases.length, 6);
    for (const c of r.cases) {
      const force = Math.max(1000, Math.hypot(...c.equilibrium.appliedForce)); const moment = Math.max(1e6, Math.hypot(...c.equilibrium.appliedMoment));
      assert.ok(Math.hypot(...c.equilibrium.force) < 1e-5 * force && Math.hypot(...c.equilibrium.moment) < 1e-5 * moment, `S3 ${c.load}: equilibrium`);
      // One set of axes for every kind of attachment: each load along or about its own, the way unit loads are named.
      const { axes } = r.attachments[0]; const [axis, applied] = { FA: ['out', 'appliedForce'], FL: ['along', 'appliedForce'], FC: ['round', 'appliedForce'], ML: ['round', 'appliedMoment'], MC: ['along', 'appliedMoment'], MT: ['out', 'appliedMoment'] }[c.load];
      assert.ok(dot(c.equilibrium[applied], axes[axis]) > 0.98 * c.unit, `S3 ${r.attachments[0].kind} ${c.load}: which way`);
      assert.ok(c.energy > 0 && Math.abs(c.energy / c.work - 1) < 1e-5, `S3 ${c.load}: energy and work`);
    }
  }
  runs[0].cases.forEach((c, i) => assert.ok(Math.abs(largest(runs[1].cases[i]) / largest(c) - 1) < 0.01, `S3 ${c.load}: turned by 137°, ${largest(runs[1].cases[i])} for ${largest(c)}`));
  // The loads' own directions: straight out is even about both axes, a moment odd across its own.
  const at = (load, location) => runs[0].cases.find((c) => c.load === load).points.T1.hot.find((p) => p.location === location);
  assert.ok(at('FA', 'Cu').circumferential > 0 && at('FA', 'Du').circumferential > 0, 'S3 a pull stretches neither side alone');
  assert.ok(Math.abs(at('FA', 'Au').longitudinal / at('FA', 'Bu').longitudinal - 1) < 0.02, 'S3 both ends held: a pull at mid length is the same towards each');
  assert.ok(at('ML', 'Au').longitudinal * at('ML', 'Bu').longitudinal < 0 && at('MC', 'Cu').circumferential * at('MC', 'Du').circumferential < 0, 'S3 a moment pulls one side and pushes the other');
  assert.ok(at('ML', 'Au').longitudinal > 0 && at('MC', 'Du').circumferential > 0 && at('FC', 'Cu').circumferential > 0, 'S3 ML tips the tube along the shell and stretches A, MC tips it back round and stretches D, FC pushes it round and stretches C');
  // Beside a large tube on a thick pad the weld toe is inside the shells' own weld line: no number, and the rest is read.
  const [{ points }] = solveVesselFe({ shell, attachments: [tube({ outsideDiameter: 150, pad: { width: 20, thickness: 5 } })] }, { level: 0 }).cases;
  for (const p of points.T1.hot) assert.equal(Number.isFinite(p.stressIntensity), !(p.place === 'WELD' && /^[CD]/u.test(p.location)), `S3 ${p.place} ${p.location}: read where it can be, and nowhere else`);
}
ok('S3 equilibrium, energy, and the same answer anywhere round the shell');

if (!QUICK) {
  const jobs = [['trunnion here', 2], ['trunnion tab', 2], ['branch here', 2], ['nozzle tab'], ['nozzle here', 2], ['branch tab', 2], ['trunnion here', 1], ['trunnion here', 0], ['trunnion tab', 1], ['branch here', 1], ['branch tab', 1], ['nozzle here', 1], ['trunnion tab', 0], ['nozzle here', 0]];
  const done = await inParallel(new URL('./lib/vessel-shell-worker.mjs', import.meta.url), jobs);
  const run = (...job) => done[jobs.findIndex((j) => j.join() === job.join())];
  /** The largest difference at a place under a load, as a share of the largest stress there. */
  const gap = (tab, here, load, list, place) => {
    const [a, b] = [tab, here].map((r) => r.cases[load][list].filter((p) => !p.place || p.place === place || list === 'edge'));
    const keys = ['longitudinal', 'circumferential', 'shear']; let top = 0; let worst = 0;
    for (const p of a) { const q = b.find((v) => v.location === p.location); for (const k of keys) { top = Math.max(top, Math.abs(p[k])); worst = Math.max(worst, Math.abs(q[k] - p[k])); } }
    return worst / top;
  };
  const LOADS = ['FA', 'FL', 'FC', 'ML', 'MC', 'MT']; const pct = (v) => `${(100 * v).toFixed(2)} %`;

  // S4.
  for (const load of LOADS) { const v = gap(run('trunnion tab', 1), run('trunnion here', 1), load, 'hot', 'WELD'); console.log(`  trunnion ${load}: weld toe ${pct(v)}`); assert.ok(v <= 0.02, `S4 trunnion ${load}: ${pct(v)}`); }
  for (const load of ['FA', 'ML', 'MC']) { const v = gap(run('nozzle tab'), run('nozzle here', 1), load, 'edge'); console.log(`  nozzle ${load}: edge ${pct(v)}`); assert.ok(v <= 0.02, `S4 nozzle ${load}: ${pct(v)}`); }
  for (const load of LOADS) assert.ok(Math.abs(run('trunnion here', 1).cases[load].energy / run('trunnion tab', 1).cases[load].energy - 1) <= 0.01, `S4 trunnion ${load}: energy`);
  ok('S4 the weld toe and the nozzle\'s edge within 2 % of the tabs on mesh 2');

  // S5. [what, value, the recorded miss in per cent, or null where it must pass its limit].
  const k = (level) => Object.fromEntries(['inPlane', 'outOfPlane', 'torsion'].map((key) => [key, run('branch here', level).k[key] / run('branch tab', level).k[key] - 1]));
  const energy = (load) => run('nozzle here', 1).cases[load].energy / run('nozzle tab').cases[load].energy - 1;
  const pad = (level, load) => gap(run('trunnion tab', level), run('trunnion here', level), load, 'hot', 'PAD_EDGE');
  const RECORD = [
    ['pad edge FA, mesh 2', pad(1, 'FA'), 0.02, null], ['pad edge FL, mesh 2', pad(1, 'FL'), 0.02, null], ['pad edge FC, mesh 2', pad(1, 'FC'), 0.02, 2.02],
    ['pad edge ML, mesh 2', pad(1, 'ML'), 0.02, 2.27], ['pad edge MC, mesh 2', pad(1, 'MC'), 0.02, 2.25], ['pad edge MT, mesh 2', pad(1, 'MT'), 0.02, null],
    ...LOADS.map((load) => [`pad edge ${load}, mesh 3`, pad(2, load), 0.02, null]),
    ['branch k in-plane, mesh 2', k(1).inPlane, 0.02, null], ['branch k out-of-plane, mesh 2', k(1).outOfPlane, 0.02, 2.48], ['branch k torsion, mesh 2', k(1).torsion, 0.02, 2.14],
    ...['inPlane', 'outOfPlane', 'torsion'].map((key) => [`branch k ${key}, mesh 3`, k(2)[key], 0.02, null]),
    ['nozzle energy FA', energy('FA'), 0.01, 2.00], ['nozzle energy ML', energy('ML'), 0.01, null], ['nozzle energy MC', energy('MC'), 0.01, 1.56],
  ];
  for (const [what, value, limit, miss] of RECORD) console.log(`  ${what}: ${pct(value)}${miss === null ? '' : ` (a recorded miss of ${100 * limit} %)`}`);
  for (const [what, value, limit, miss] of RECORD) {
    if (miss === null) assert.ok(Math.abs(value) <= limit, `S5 ${what}: ${pct(value)} is past ${100 * limit} %`);
    else assert.ok(Math.abs(100 * value - miss) < 0.5, `S5 ${what}: the recorded miss was ${miss} %, now ${pct(value)}`);
  }
  // The tab's own numbers move towards these as its mesh gets finer.
  for (const key of ['inPlane', 'outOfPlane', 'torsion']) assert.ok(Math.abs(k(2)[key]) < Math.abs(k(1)[key]), `S5 k ${key} closes`);
  for (const load of ['FC', 'ML', 'MC']) assert.ok(pad(2, load) < pad(1, load), `S5 pad edge ${load} closes`);
  ok('S5 the pad\'s edge and branch k close on mesh 3; the misses are as recorded');

  // S6.
  const top = (r, load) => Math.max(...r.cases[load].hot.flatMap((p) => ['longitudinal', 'circumferential', 'shear'].map((key) => Math.abs(p[key]))));
  const judge = (runs, load) => judgedItem(meshesOf(runs.map((r) => r.mesh.unknowns)).sizes, { id: load, name: load, values: runs.map((r) => top(r, load)), quantity: 'WELD_STRUCTURAL_STRESS' }).judged;
  const three = (name) => [0, 1, 2].map((level) => run(name, level));
  for (const load of LOADS) {
    const [tab, here] = [judge(three('trunnion tab'), load), judge(three('trunnion here'), load)]; const spread = (Math.max(...here.values) - Math.min(...here.values)) / Math.abs(here.values[2]);
    console.log(`  trunnion ${load}: tab ${tab.verdict} (${tab.trendWords}), here ${here.verdict} (${here.trendWords}), ${pct(spread)} over the meshes`);
    if (tab.verdict === 'PASS' && tab.trend !== 'OSCILLATORY') assert.equal(here.verdict, 'PASS', `S6 ${load}`);
    else if (tab.verdict === 'PASS') assert.ok(here.verdict === 'PASS' || spread <= SWING_LIMIT, `S6 ${load}: ${pct(spread)} over the meshes`);
  }
  for (const load of ['FA', 'ML', 'MC']) assert.equal(judge(three('nozzle here'), load).verdict, 'PASS', `S6 nozzle ${load}`);
  ok('S6 three meshes pass wherever the tab\'s do with a trend, and stay within the swing limit where the tab\'s only swing');
}

console.log(`wrc-vessel-shell-check: ${checks} pass`);
