/**
 * Pipe trunnion, the shell FE (src/app/trunnion/trunnion-fe.js).
 *  1. The model: the weld line lies on both mid-surfaces (the pipe's radius Rm, the tube's rt), the tube's foot nodes
 *     are the pipe's first-ring nodes, each joint and the cap are rigid groups; every unit case is in equilibrium
 *     (force to 1e-6 N, moment to 1e-3 N·mm per kN) and its strain energy equals the work done (1e-8). No tube
 *     element is longer than 0.1·d along the tube (the default since roadmap step 0.4).
 *  2. Benchmark, EPRI TR-110162 (1998), "Stress Indices for Straight Pipe with Trunnion Attachments", section 7: the
 *     regression of its shell FE flexibility factors k (in-plane, out-of-plane, torsion; D/T 19–49, d/D 0.34–0.85,
 *     d/t 9–49). Six trunnions on its 10 in pipe, 19.5 in from the trunnion to each clamped end, as its models.
 *     Criterion set before the run (2026-12-19): |k_FE / k_EPRI − 1| ≤ 15 % for each k. Result: 16 of 18 pass; E5
 *     (d/D 0.34, the range's lower end) misses in-plane (−20.7 %) and out-of-plane (−21.7 %). Reported as a miss, not
 *     refitted; CalculiX misses it too (docs/PIPE-TRUNNION.md). Every value is also frozen (±2 %) so a change is seen.
 *     Re-frozen 2026-12-22 twice: roadmap step 0.4 (default tube element at most 0.1·d: E5 −33.6 / −30.6 %, every
 *     other k under 1 % moved), then the shell core's DISPLACEMENT rule on top (docs/SHELL-NORMAL-ROTATION.md). Before
 *     both: E5 −36.6 / −31.7 %.
 *  3. Beside the existing nozzle cross-check (lafea/nozzle-shell.js, a rigid plug on a circle) at β 0.32, where the
 *     saddle hardly differs from the circle: a solid 4 in trunnion on a 12 in pipe of the same length, unit FA, MC, ML.
 *     The two read their points differently (the nozzle model extrapolates to the edge from two element rings, this one
 *     takes the IIW hot spot from 0.4·t and 1.0·t), so they are compared, not equated: observed 3.7 to 10.0 % apart,
 *     frozen ±2 percentage points. At C and D it was 0.1 to 2.1 % until 24 Dec 2026, when the toe there moved to where the two
 *     outside surfaces meet, nearer the trunnion: the nozzle model has its edge further round the pipe.
 *  4. Mesh study on the tab's example (d/D 0.74, β 0.73 on the FE's wall, past WRC 537): the three levels; from level 1 to 2 the
 *     flexibilities move under 3 % and the hot spots along the pipe under 10 %; the governing ones under 10 % on the same
 *     pipe with a 114.3 mm trunnion, as beside the example's own the toe cannot be read (scripts/wrc-trunnion-toe-check.mjs).
 */
import assert from 'node:assert/strict';
import { TRUNNION_FE_LIMITS, TRUNNION_TUBE_STEP, buildTrunnionFe, epriFlexibility, saddlePoint, solveTrunnionFe, trunnionFeProblems, trunnionFlexibility } from '../src/app/trunnion/trunnion-fe.js';
import { solveNozzleShell, wrcLoadsToShell } from '../src/app/lafea/nozzle-shell.js';
import { DEFAULT_TRUNNION_CASE } from '../src/app/trunnion/trunnion-case.js';
import { feTrunnionInput } from '../src/app/trunnion/trunnion-compare.js';

const IN = 25.4;
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const within = (a, b, rel, what) => assert.ok(Math.abs(a / b - 1) <= rel, `${what}: ${a} vs ${b} (${((a / b - 1) * 100).toFixed(2)} %)`);

// 1. The model.
{
  const input = { pipeOutsideDiameter: 323.85, pipeWall: 9.525, trunnionOutsideDiameter: 219.1, trunnionWall: 8.18, arm: 438.2, pad: { width: 50, thickness: 9.525 } };
  const fe = buildTrunnionFe(input, { level: 0 });
  const g = fe.geometry;
  for (let q = 0; q < g.m; q += 1) {
    const [p, t] = fe.groups[q].map((i) => fe.nodes[i]);
    assert.ok(p.nodeId.startsWith('R:0:') && t.nodeId.startsWith('T:'), 'a joint is a pipe ring-0 node and a tube foot node');
    assert.ok(Math.hypot(p.position[1], p.position[2]) - g.Rm < 1e-9, 'on the pipe mid-surface');
    assert.ok(Math.abs(Math.hypot(t.position[0] - g.xc, t.position[1]) - g.rt) < 1e-9, 'on the tube mid-surface');
    assert.ok(Math.abs(p.position[0] - t.position[0]) + Math.abs(p.position[1] - t.position[1]) + Math.abs(p.position[2] - t.position[2]) < 1e-9);
  }
  const [s, x] = saddlePoint(g.Rm, g.rt, 0);
  assert.ok(Math.abs(s - g.Rm * Math.asin(g.rt / g.Rm)) < 1e-12 && Math.abs(x) < 1e-12, 'the saddle around the pipe is Rm·asin(rt/Rm)');
  assert.equal(fe.groups.at(-1).length, g.m, 'the cap is the tube\'s end ring');
  const r = solveTrunnionFe(input, { level: 0 });
  for (const [name, c] of Object.entries(r.cases)) {
    const scale = name.startsWith('F') ? 1000 : 1e6;
    assert.ok(Math.hypot(...c.equilibrium.force) <= 1e-6 * 1000, `${name}: force equilibrium ${c.equilibrium.force}`);
    assert.ok(Math.hypot(...c.equilibrium.moment) <= 1e-3 * scale, `${name}: moment equilibrium ${c.equilibrium.moment}`);
    assert.ok(Math.abs(c.energy / c.work - 1) <= 1e-8, `${name}: energy ${c.energy} vs work ${c.work}`);
  }
  assert.equal(r.cases.FA.points.length, 16, 'A–D outside and inside, at the weld and the pad\'s edge');
  assert.ok(trunnionFeProblems({ ...input, trunnionOutsideDiameter: 320 }).some((t) => t.includes('too large')), 'an equal-size trunnion is refused');
  assert.ok(trunnionFeProblems({ ...input, arm: 0 }).some((t) => t.includes('more than 0')), 'no arm is refused');
  assert.equal(TRUNNION_FE_LIMITS.length, 6);
  // The tube default (roadmap step 0.4): no tube element longer than 0.1·d along the tube (1 % for the graded last step).
  assert.equal(TRUNNION_TUBE_STEP, 0.1);
  for (let q = 0; q < g.m; q += 1) {
    const column = fe.nodes.filter((node) => node.nodeId.startsWith(`T:${q}:`)).map((node) => node.position[2]).sort((u, v) => u - v);
    const longestStep = Math.max(...column.slice(1).map((z, j) => z - column[j]));
    assert.ok(longestStep <= TRUNNION_TUBE_STEP * input.trunnionOutsideDiameter * 1.01, `tube column ${q}: step ${longestStep} mm over 0.1·d`);
  }
  ok('1. weld line on both mid-surfaces, rigid joints and cap, equilibrium and energy for all six unit cases; tube steps at most 0.1·d');
}

// 2. EPRI TR-110162 flexibility.
const EPRI_CASES = Object.freeze({
  // id: [pipe wall, trunnion OD, trunnion wall] in inches on the 10.00 in pipe; frozen k (in-plane, out-of-plane, torsion).
  // With the 0.1·d tube cap and the DISPLACEMENT rule (2026-12-22). With the cap alone (PR 124): E1 [4.542, 18.265,
  // 0.603], E2 [2.338, 8.613, 0.606], E3 [1.426, 4.155, 0.567], E4 [5.5, 23.327, 1.25], E5 [2.233, 6.365, 0.361],
  // E6 [5.939, 26.29, 1.062].
  E1: [0.25, 4.5, 0.237, [5.01, 19.617, 0.63]],
  E2: [0.365, 6.625, 0.28, [2.56, 9.298, 0.631]],
  E3: [0.5, 8.0, 0.322, [1.584, 4.539, 0.593]],
  E4: [0.25, 8.0, 0.5, [5.816, 24.541, 1.301]],
  E5: [0.365, 3.5, 0.216, [2.668, 7.185, 0.387]],
  E6: [0.25, 6.625, 0.432, [6.309, 27.664, 1.107]],
});
const KEYS = ['inPlane', 'outOfPlane', 'torsion'];
{
  const table = [];
  let pass = 0;
  for (const [id, [T, dO, t, frozen]] of Object.entries(EPRI_CASES)) {
    const r = solveTrunnionFe({ pipeOutsideDiameter: 10 * IN, pipeWall: T * IN, trunnionOutsideDiameter: dO * IN, trunnionWall: t * IN, arm: 14 * IN, pipeLength: 39 * IN }, { level: 1 });
    const fe = trunnionFlexibility(r).k;
    const ep = epriFlexibility({ D: 10 - T, T, d: dO - t, t });
    assert.ok(ep.inRange, `${id} inside the regression's range`);
    KEYS.forEach((k, i) => {
      within(fe[k], frozen[i], 0.02, `${id} ${k} frozen`);
      const diff = fe[k] / ep[k] - 1;
      const hit = Math.abs(diff) <= 0.15;
      if (hit) pass += 1;
      table.push(`${id} ${k.padEnd(10)} FE ${fe[k].toFixed(3).padStart(7)}  EPRI ${ep[k].toFixed(3).padStart(7)}  ${(diff * 100).toFixed(1).padStart(6)} %  ${hit ? 'pass' : 'MISS'}`);
      if (id !== 'E5' || k === 'torsion') assert.ok(hit, `${id} ${k} within 15 %: ${(diff * 100).toFixed(1)} %`);
      else assert.ok(!hit, `${id} ${k} is the recorded miss: if it now passes, update the record`);
    });
  }
  console.log(table.join('\n'));
  assert.equal(pass, 16, '16 of 18 within the pre-set 15 %');
  ok('2. EPRI TR-110162 flexibility: 16 of 18 within the pre-set 15 %, E5 (d/D 0.34) misses as recorded');
}

// 3. Beside the existing nozzle cross-check at β 0.32.
{
  const OD = 323.85; const T = 9.525; const d = 114.3;
  const tr = solveTrunnionFe({ pipeOutsideDiameter: OD, pipeWall: T, trunnionOutsideDiameter: d, trunnionWall: 0, arm: 228.6 }, { level: 1 });
  const L = tr.geometry.L;
  const nz = solveNozzleShell({ meanRadius: (OD - T) / 2, thickness: T, attachmentRadius: d / 2, length: L, station: L / 2 },
    { FA: wrcLoadsToShell({ P: -1000 }), MC: wrcLoadsToShell({ Mc: 1e6 }), ML: wrcLoadsToShell({ Ml: -1e6 }) },
    // A solid trunnion is compared, so the nozzle model keeps the stiff 20-wall plug it had as its default until
    // ADV/FEA-43. With the 10-wall default the rows would be 9.3, 10.1, 6.5, 6.3, -5.3 and -12.3 % apart.
    { plugFactor: 20 });
  const rows = [
    ['FA', 'Cu', 'circumferential', 'circumferential', 8.8], ['FA', 'Cl', 'circumferential', 'circumferential', 10.0],
    ['MC', 'Du', 'circumferential', 'circumferential', 6.1], ['MC', 'Dl', 'circumferential', 'circumferential', 6.7],
    ['ML', 'Au', 'longitudinal', 'totalLongitudinal', -3.7], ['ML', 'Al', 'longitudinal', 'totalLongitudinal', -5.9],
  ];
  for (const [name, loc, nk, tk, observed] of rows) {
    const n = nz.cases.find((c) => c.loadCaseId === name).points.find((p) => p.location === loc)[nk];
    const t = tr.cases[name].points.find((p) => p.place === 'WELD' && p.location === loc)[tk];
    const diff = (t / n - 1) * 100;
    console.log(`${name} ${loc}: nozzle model ${n.toFixed(2)}, trunnion model ${t.toFixed(2)} MPa per unit load, ${diff.toFixed(1)} %`);
    assert.ok(Math.sign(n) === Math.sign(t), `${name} ${loc}: same sign`);
    assert.ok(Math.abs(diff - observed) <= 2, `${name} ${loc}: ${diff.toFixed(1)} % vs the recorded ${observed} %`);
  }
  ok('3. beside the nozzle cross-check at β 0.32: same signs, 3.7 to 10.0 % apart as recorded');
}

// 4. Mesh study on the tab's example.
{
  const input = feTrunnionInput(DEFAULT_TRUNNION_CASE);
  const levels = [0, 1, 2].map((level) => solveTrunnionFe(input, { level }));
  const k = levels.map((r) => trunnionFlexibility(r).k);
  for (const key of KEYS) within(k[2][key], k[1][key], 0.03, `example ${key}: level 1 to 2`);
  const top = (r, name, at) => Math.max(...r.cases[name].points.filter((p) => p.place === 'WELD' && at.includes(p.location[0])).map((p) => p.stressIntensity));
  for (const name of ['FA', 'ML', 'MC']) within(top(levels[2], name, 'AB'), top(levels[1], name, 'AB'), 0.1, `example ${name} hot spot along the pipe: level 1 to 2`);
  const smaller = [1, 2].map((level) => solveTrunnionFe({ ...input, trunnionOutsideDiameter: 114.3 }, { level }));
  for (const name of ['FA', 'ML', 'MC']) within(top(smaller[1], name, 'ABCD'), top(smaller[0], name, 'ABCD'), 0.1, `114.3 mm trunnion, ${name} governing hot spot: level 1 to 2`);
  assert.ok(levels[2].geometry.beta > 0.5, 'past WRC 537\'s β');
  console.log(`example: β ${levels[2].geometry.beta.toFixed(3)}, unknowns ${levels.map((r) => r.mesh.unknowns).join(' / ')}`);
  ok('4. mesh study on the example (β 0.73): k within 3 %, hot spots within 10 % from level 1 to 2');
}

console.log(`wrc-pipe-trunnion-fe-check: ${checks} checks passed`);
