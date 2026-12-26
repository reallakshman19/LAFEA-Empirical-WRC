/**
 * Decision 25, batch 5c1: the pipe-shoe shell FE engine (src/app/shoe/shoe-fe.js), proven before its numbers are set
 * beside Kellogg (5c2). Runs everywhere, CI included (about two minutes).
 *
 *  1. Arrangements A, B, I and J without a pad, and E on its pad, solve; every unit case is in equilibrium (the clamped ends' reactions balance the load,
 *     force and moment) and its strain energy equals the work done.
 *  1b. The limit the tab states: in the arrangements it names, and in no other, a web and a gusset that cross are joined at the pipe and the base only (one row between
 *     them at most, where two happen to meet); with the weld they are joined at every row.
 *  2. The nested-dissection solve equals the shared envelope (banded) Cholesky.
 *  3. Closed form, away from the shoe: under WC (across the pipe) the torque at each ring (summed from element averages, so
 *     to 1 %) equals a uniform clamped–clamped beam's; under WL the axial force does. Under WC the bending moment obeys
 *     statics (its slope is the shear, to 1 %) and is the uniform beam's to 1 % of the beam's clamped-end moment F·L/8.
 *     Until 2026-12-22 it was held to 1 % of its own value at each ring; the inner ring is near where the moment crosses
 *     zero, so that was 0.26 % of F·L/8 there. With the repaired rotation rule the shoe's stretch of pipe is softer than a
 *     uniform beam and the clamped ends take a little more: both rings rise by the same 216 and 217 N·mm (0.18 % of
 *     F·L/8; 1.46 % of the inner ring's own value). CalculiX S8R on the same shoe puts the end moment 0.57 % of F·L/8
 *     above the uniform beam and the ring moments 0.51 to 0.53 % above it (2.1 % of the inner ring's own value at
 *     level 1); this FE now reads 0.24 to 0.42 %, 0.01 to 0.20 % before (docs/SHELL-NORMAL-ROTATION.md section 5). Under W the section moments obey
 *     statics (their slope is the shear, half the load). (Under W and WL a uniform beam does not hold: the web
 *     stiffens the pipe in vertical bending, which is why the beam stress taken away comes from the shell's own
 *     section forces.)
 *  4. The hot spots: each toe at the plate face plus the weld leg; read at 0.4·T and 1.0·T out, T the pipe and pad
 *     on the pad; local = total − the beam stress; type E is symmetric both ways; a load case adds the unit cases'
 *     sizes (signs disregarded) and scales with the loads.
 *  5. The mesh study (10" type E on its pad, three levels): each hot-spot maximum (across a toe) is classed by its
 *     last change: settled (≤ 3 %), within 10 %, or still moving; the classes are held, so a change is seen, and none
 *     at the shoe is still moving. Plate-end toes and the pad's end edge opposite a gusset tip settle slowest (a
 *     weld-less shell at a plate tip); 5c2 shows each FE number with its last change. The corner peak grows with the
 *     mesh, so it is not used.
 *     The table of docs/HANDOVER.md 3.3zz5 is reproduced to its last printed digit and judged (src/core/mesh-convergence).
 *  6. This engine's own level-0 numbers for that shoe, held so that any change is seen (re-recorded 2026-12-22 with the
 *     shell core's DISPLACEMENT rule: every hot spot now settles within 3 %; before, one was still moving).
 *  7. Refusals in plain words.
 */
import assert from 'node:assert/strict';
import { buildShoeFe, shoeFeHotSpots, shoeFeProblems, solveShoeFe, SHOE_FE_FOOT_ONLY, SHOE_FE_LEVELS, SHOE_FE_LIMITS, SHOE_WELD_RIGID } from '../src/app/shoe/shoe-fe.js';
import { modellerShoe } from '../src/app/modeller/pipe-shoe-source.js';
import { DEFAULT_SHOE_CASE } from '../src/app/shoe/shoe-case.js';
import { SHOE_TYPES } from '../src/app/shoe/shoe-model.js';
import { SWING_LIMIT, judgeConvergence, meshSizesFromCounts } from '../src/core/mesh-convergence/index.js';
import { SHOE_MESH_TABLE, SHOE_MESH_UNKNOWNS } from './lib/shoe-mesh-table.mjs';

const shoeOf = (over = {}, extra = {}) => ({ ...modellerShoe({ ...DEFAULT_SHOE_CASE, ...over }), wall: 9.27, weldLeg: 6, ...extra });
const rel = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);
const maxAbs = (r, place, sf, comp, kind = 'local') => Math.max(0, ...r.stations.filter((x) => x.place === place && x.across === comp).map((x) => Math.abs(x[sf][kind][comp])));

// SHOE_FE_QUICK (the falsifiers set it): only the 10" type E shoe at level 0, parts 3, 4, 6 and 7 (about 15 s).
const QUICK = process.env.SHOE_FE_QUICK === '1';
// 1. Arrangements without a pad (each at level 0): one web, an L, the I (type E is below, on its pad), a cross, and
// five plates; every other arrangement is a mix of these joints.
for (const type of QUICK ? [] : ['A', 'B', 'E', 'I', 'J']) {
  void SHOE_TYPES[type];
  const r = solveShoeFe(shoeOf({ pad: { ...DEFAULT_SHOE_CASE.pad, on: false }, shoe: { ...DEFAULT_SHOE_CASE.shoe, type } }), { level: 0 });
  for (const [name, c] of Object.entries(r.cases)) {
    assert.ok(Math.max(...c.equilibrium.force.map(Math.abs)) < 1e-5, `${type} ${name}: the reactions balance the 1 kN load (${c.equilibrium.force})`);
    assert.ok(Math.max(...c.equilibrium.moment.map(Math.abs)) < 1e-2, `${type} ${name}: and its moment (${c.equilibrium.moment})`);
    assert.ok(rel(c.energy, c.work) < 1e-9, `${type} ${name}: strain energy is the work done`);
    assert.ok(c.stations.some((s) => s.place === 'shoe'), `${type}: hot spots are read`);
    assert.ok(!c.stations.some((s) => s.place === 'padEdge'), `${type}: no pad edge without a pad`);
  }
}

// 1b. Which plates that cross are one piece, in every arrangement, as the tab's limits say it.
{
  /** For each web and gusset that cross: how many of the web's rows there are joined to the gusset, and how many rows it has. */
  const crossings = (type, weldLink) => {
    const fe = buildShoeFe(shoeOf({ pad: { ...DEFAULT_SHOE_CASE.pad, on: false }, shoe: { ...DEFAULT_SHOE_CASE.shoe, type } }), { level: 0, weldLink });
    const plateOf = fe.nodes.map((n) => /^[WG]\d+(?=:)/u.exec(n.nodeId)?.[0] ?? null); const at = (i) => fe.nodes[i].position.slice(0, 2).map((v) => v.toFixed(3)).join();
    const own = new Map(); plateOf.forEach((p, i) => { if (p) own.set(p, [...(own.get(p) ?? []), i]); }); const group = new Map(); fe.groups.forEach((g, k) => g.forEach((i) => group.set(i, k)));
    const webs = [...own.keys()].filter((p) => p[0] === 'W'); const gussets = [...own.keys()].filter((p) => p[0] === 'G');
    return webs.flatMap((w) => gussets.flatMap((g) => {
      const there = new Set(own.get(g).map(at)); const line = own.get(w).filter((i) => there.has(at(i))); if (!line.length) return [];
      return [{ rows: line.length, joined: line.filter((i) => group.has(i) && own.get(g).some((k) => group.get(k) === group.get(i))).length }];
    }));
  };
  const footOnly = Object.keys(SHOE_TYPES).filter((type) => crossings(type, null).some((c) => c.joined <= 3 && c.rows > 10));
  assert.deepEqual(footOnly, [...SHOE_FE_FOOT_ONLY.types], '1b the arrangements the limit names');
  for (const type of Object.keys(SHOE_TYPES)) {
    if (!footOnly.includes(type)) for (const c of crossings(type, null)) assert.equal(c.joined, c.rows, `1b ${type}: joined at every row`);
    for (const c of crossings(type, SHOE_WELD_RIGID)) assert.equal(c.joined, c.rows, `1b ${type} with the weld: joined at every row`);
  }
  const said = SHOE_FE_LIMITS.filter((s) => /at the pipe and at the base only/u.test(s)); assert.equal(said.length, 1, '1b the tab says it once');
  assert.ok(said[0].startsWith(`Arrangements ${footOnly.slice(0, -1).join(', ')} and ${footOnly.at(-1)}:`), said[0]);
}

// 2. The two direct solves agree (a small shoe, so the banded one is quick).
if (!QUICK) {
  const shoe = shoeOf({ pad: { ...DEFAULT_SHOE_CASE.pad, on: false }, shoe: { ...DEFAULT_SHOE_CASE.shoe, type: 'A' } });
  const a = solveShoeFe(shoe, { level: 0 });
  const b = solveShoeFe(shoe, { level: 0, solver: 'envelope' });
  assert.match(a.solver.method, /nested dissection/);
  for (const name of ['W', 'WL', 'WC']) {
    a.cases[name].stations.forEach((s, k) => {
      const o = b.cases[name].stations[k];
      for (const comp of ['x', 'h']) assert.ok(Math.abs(s.out.local[comp] - o.out.local[comp]) < 1e-8, `${name} station ${k}: both solves agree`);
    });
  }
}

// 3–6 on the 10" type E shoe on its pad, at three mesh levels.
const base = shoeOf();
const levels = QUICK ? [solveShoeFe(base, { level: 0 })] : SHOE_FE_LEVELS.map((_, level) => solveShoeFe(base, { level }));
const r0 = levels[0];
for (const c of Object.values(r0.cases)) assert.ok(Math.max(...c.equilibrium.force.map(Math.abs)) < 1e-5 && Math.abs(c.energy / c.work - 1) < 1e-9, 'E on its pad: in equilibrium, energy = work');

// 3. Closed form away from the shoe.
for (const side of ['left', 'right']) {
  for (const ring of r0.cases.WC.sections[side]) {
    const endMoment = (1000 * r0.geometry.L) / 8; // the uniform beam's clamped-end moment under 1 kN at mid-length
    assert.ok(Math.abs(r0.geometry.load[0] - r0.geometry.L / 2) < 1e-9, 'the shoe is at mid-length');
    assert.ok(Math.abs(ring.Mz - ring.uniformBeam.Mz) < 1e-2 * endMoment, `WC ${side} x ${ring.x.toFixed(0)}: bending moment ${ring.Mz.toFixed(0)} is the beam's ${ring.uniformBeam.Mz.toFixed(0)} to 1 % of F·L/8 (${endMoment.toFixed(0)})`);
    assert.ok(rel(ring.T, ring.uniformBeam.T) < 1e-2, `WC ${side}: torque ${ring.T.toFixed(0)} is the beam's ${ring.uniformBeam.T.toFixed(0)}`);
  }
  for (const ring of r0.cases.WL.sections[side]) assert.ok(rel(ring.N, ring.uniformBeam.N) < 1e-3, `WL ${side}: axial force ${ring.N.toFixed(1)} is the beam's ${ring.uniformBeam.N}`);
  const [p, q] = r0.cases.WC.sections[side];
  const across = Math.abs((q.Mz - p.Mz) / (q.x - p.x));
  assert.ok(rel(across, 500) < 1e-2, `WC ${side}: the moment changes at the shear, half the 1 kN (${across.toFixed(1)} N)`);
  const [a, b] = r0.cases.W.sections[side];
  const slope = Math.abs((b.My - a.My) / (b.x - a.x));
  assert.ok(rel(slope, 500) < 1e-2, `W ${side}: the moment changes at the shear, half the 1 kN (${slope.toFixed(1)} N)`);
}

// 4. The hot spots.
{
  const c = r0.cases.W;
  const { Rm } = r0.geometry;
  const T = r0.geometry.T;
  const web = c.stations.filter((s) => s.place === 'shoe' && s.plate === 0 && s.edge === 'side');
  const sWeb = 0; // type E's web is on the middle line
  assert.ok(web.length > 0);
  for (const s of web) {
    assert.ok(Math.abs(Math.abs(s.toe[1] - sWeb) - (10 / 2 + 6)) < 1e-9, 'a web\'s side toe is its face plus the weld leg out');
    assert.equal(s.T, T, 'on the pad the toe\'s thickness is the pipe and the pad');
    for (const sf of ['out', 'in']) assert.ok(Math.abs(s[sf].local.x - (s[sf].total.x - s[sf].beamX)) < 1e-12, 'local is total less the beam stress');
  }
  const pad = c.stations.filter((s) => s.place === 'padEdge');
  assert.ok(pad.length > 0 && pad.every((s) => s.T === r0.geometry.t), 'beyond the pad the thickness is the pipe wall');
  // Both read points on the toe's own wall (5c2): a pad 350 mm long puts the gussets' outer toes 14 mm from its ends,
  // closer than 1.0·T (18.5 mm), so those toes are not read; their inner toes are.
  const short = solveShoeFe({ ...base, pad: { ...base.pad, length: 350 } }, { level: 0 });
  const onPad = (x, s, g) => x > g.L / 2 - 175 && x < g.L / 2 + 175 && Math.abs(s) < base.pad.width / 2 * short.geometry.Rm / (base.outsideDiameter / 2);
  const gSides = short.cases.W.stations.filter((s) => s.place === 'shoe' && s.edge === 'side' && s.plate > 0);
  assert.ok(gSides.length > 0 && gSides.every((s) => Math.abs(s.toe[0] - short.geometry.L / 2) < 150), 'only the gussets\' inner side toes are read');
  for (const s of short.cases.W.stations) {
    const T0 = s.T === short.geometry.T;
    assert.ok(s.points.every(([x, y]) => onPad(x, y, short.geometry) === T0), `both read points on the toe's own wall (${s.place} ${s.edge} at ${s.toe.map((v) => v.toFixed(1))})`);
    for (const sf of ['out', 'in']) for (const k of ['x', 'h']) assert.ok(Number.isFinite(s[sf].local[k]), 'every station reads a number');
  }
  void Rm;
  // Type E on its pad is symmetric along and across the pipe: under W each hot spot has its mirror.
  const L = r0.geometry.L;
  const key = (s) => `${s.place}:${s.toe[0].toFixed(6)}:${s.toe[1].toFixed(6)}`;
  const byPlace = new Map(c.stations.map((s) => [key(s), s]));
  let mirrored = 0;
  for (const s of c.stations) {
    for (const m of [[L - s.toe[0], s.toe[1]], [s.toe[0], -s.toe[1]]]) {
      const o = byPlace.get(`${s.place}:${m[0].toFixed(6)}:${(m[1] + 0).toFixed(6)}`);
      if (!o) continue;
      mirrored += 1;
      for (const sf of ['out', 'in']) for (const comp of ['x', 'h']) assert.ok(Math.abs(s[sf].local[comp] - o[sf].local[comp]) < 1e-6 * maxAbs(c, s.place, sf, comp), `symmetric under W: ${key(s)}`);
    }
  }
  assert.ok(mirrored > c.stations.length, `the mirror stations are found (${mirrored})`);
  // A load case: the unit cases' sizes added, and twice the loads twice the stress.
  const one = shoeFeHotSpots(r0, { W: 20, WL: -6, WC: 4 });
  const two = shoeFeHotSpots(r0, { W: 40, WL: 12, WC: -8 });
  for (const place of ['shoe', 'padEdge']) for (const [k, v] of Object.entries(one.places[place])) assert.ok(rel(two.places[place][k].value, 2 * v.value) < 1e-12, `${place} ${k}: linear, signs disregarded`);
  const w = shoeFeHotSpots(r0, { W: 1 });
  assert.ok(rel(w.places.shoe.aroundOutside.value, maxAbs(c, 'shoe', 'out', 'h')) < 1e-12, 'one kN of W is the W case');
}

// 5. The mesh study.
const study = {};
const classes = {};
for (const name of ['W', 'WL', 'WC']) {
  if (QUICK) {
    for (const place of ['shoe', 'padEdge']) for (const sf of ['out', 'in']) for (const comp of ['x', 'h']) study[`${name} ${place} ${sf} ${comp}`] = [maxAbs(r0.cases[name], place, sf, comp)];
    continue;
  }
  for (const place of ['shoe', 'padEdge']) {
    for (const sf of ['out', 'in']) {
      for (const comp of ['x', 'h']) {
        const v = levels.map((r) => maxAbs(r.cases[name], place, sf, comp));
        study[`${name} ${place} ${sf} ${comp}`] = v;
        const last = Math.abs(v[2] - v[1]) / v[2];
        classes[`${name} ${place} ${sf} ${comp}`] = last <= 0.03 ? 'settled' : last <= 0.10 ? 'within 10%' : 'moving';
        if (place === 'shoe') assert.ok(last <= 0.10, `${name} at the shoe ${sf} ${comp}: within 10 % (${v.map((x) => x.toFixed(4)).join(' → ')})`);
      }
    }
  }
  const peaks = levels.map((r) => r.cases[name].cornerPeak);
  assert.ok(peaks[0] < peaks[1] && peaks[1] < peaks[2], `${name}: the corner peak grows with the mesh (${peaks.map((x) => x.toFixed(3)).join(' → ')}), so it is not used`);
}

// 5b. The mesh table of docs/HANDOVER.md 3.3zz5, reproduced to its last printed digit, and the app's verdict on each
// solved row (roadmap 1.1): the corner peak is singular in every load case, no growing hot spot passes, and an oscillating one only when it swings by no more than 2 % in all.
const verdicts = {};
if (!QUICK) {
  assert.deepEqual(levels.map((r) => r.mesh.unknowns), [...SHOE_MESH_UNKNOWNS], 'the three meshes are the table\'s');
  assert.equal(SHOE_MESH_TABLE.length, 24, 'the table has every case, place, surface and direction');
  const meshSizes = meshSizesFromCounts(SHOE_MESH_UNKNOWNS);
  for (const row of SHOE_MESH_TABLE) {
    const v = study[row.key];
    assert.deepEqual(v.map((x) => x.toFixed(3)), row.values.map((x) => x.toFixed(3)), `${row.name}: the table's values`);
    const j = judgeConvergence({ values: v, meshSizes, quantity: 'WELD_STRUCTURAL_STRESS' });
    assert.equal((Math.abs(j.change) * 100).toFixed(1), row.lastChange.toFixed(1), `${row.name}: the table's last change`);
    if ((j.trend === 'OSCILLATORY' && j.swing > SWING_LIMIT) || j.trend === 'DIVERGENT' || row.lastChange > 5) assert.equal(j.verdict, 'NOT_CONVERGED', `${row.name}: not converged`);
    verdicts[row.name] = `${j.verdict} (${j.trendWords})`;
  }
  for (const name of ['W', 'WL', 'WC']) {
    const corner = judgeConvergence({ values: levels.map((r) => r.cases[name].cornerPeak), meshSizes, quantity: 'WELD_STRUCTURAL_STRESS', kind: 'CORNER' });
    assert.equal(corner.verdict, 'SINGULAR', `${name}: the corner peak is singular`);
  }
  console.log(Object.entries(verdicts).map(([k, v]) => `  ${k}: ${v}`).join('\n'));
}

// 6. This engine's own level-0 numbers (MPa per kN), held.
const HELD = {"W shoe out x":0.385467,"W shoe out h":0.728675,"W shoe in x":0.353193,"W shoe in h":0.588913,"W padEdge out x":0.447779,"W padEdge out h":0.377511,"W padEdge in x":0.135242,"W padEdge in h":0.523515,"WL shoe out x":0.619561,"WL shoe out h":0.63044,"WL shoe in x":0.519234,"WL shoe in h":0.312658,"WL padEdge out x":0.738215,"WL padEdge out h":0.497612,"WL padEdge in x":0.047969,"WL padEdge in h":0.678413,"WC shoe out x":1.423847,"WC shoe out h":3.167542,"WC shoe in x":1.08708,"WC shoe in h":1.647915,"WC padEdge out x":1.148727,"WC padEdge out h":1.076904,"WC padEdge in x":0.474521,"WC padEdge in h":1.087238};
const HELD_CLASSES = {"W shoe out x":"settled","W shoe out h":"settled","W shoe in x":"settled","W shoe in h":"settled","W padEdge out x":"settled","W padEdge out h":"settled","W padEdge in x":"settled","W padEdge in h":"settled","WL shoe out x":"settled","WL shoe out h":"settled","WL shoe in x":"settled","WL shoe in h":"settled","WL padEdge out x":"settled","WL padEdge out h":"settled","WL padEdge in x":"settled","WL padEdge in h":"settled","WC shoe out x":"settled","WC shoe out h":"settled","WC shoe in x":"settled","WC shoe in h":"settled","WC padEdge out x":"settled","WC padEdge out h":"settled","WC padEdge in x":"settled","WC padEdge in h":"settled"};
const now = Object.fromEntries(Object.entries(study).map(([k, v]) => [k, Number(v[0].toFixed(6))]));
if (!QUICK) assert.deepEqual(classes, HELD_CLASSES, 'the mesh study\'s classes are the held ones');
for (const [k, v] of Object.entries(HELD)) assert.ok(Math.abs(now[k] - v) <= 2e-6 * Math.max(1, Math.abs(v)), `${k}: ${now[k]} is the held ${v}`);

// 7. Refusals.
const refuses = (shoe, re) => assert.ok(shoeFeProblems(shoe).some((p) => re.test(p)), `refused: ${re}`);
refuses({ ...base, wall: 200 }, /wall less than half the diameter/);
refuses({ ...base, plates: [] }, /no plates/);
refuses({ ...base, weldLeg: 0 }, /weld leg must be more than 0/);
refuses({ ...base, plates: [{ kind: 'gusset', x: 0, y: 0, length: 260, thickness: 10 }] }, /reaches too far round the pipe/);
assert.throws(() => solveShoeFe(base, { level: 3 }), /Mesh level 3/);

console.log(QUICK ? 'PASS shoe-fe (quick): the 10" type E shoe on its pad at level 0' : `PASS shoe-fe: 5 arrangements solve in equilibrium (energy = work); the nested-dissection solve equals the banded one; away from the shoe the pipe is the closed-form beam (WC moment and torque, WL force) and W's moments obey statics; hot spots placed, read and combined as stated, symmetric; the mesh study (${levels.map((r) => r.mesh.unknowns).join(', ')} unknowns) classed as held, none at the shoe still moving; the corner peak grows`);
