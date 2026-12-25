/**
 * The rigid weld may twist round the joint (src/app/trunnion/trunnion-fe.js `twist`; docs/FATIGUE.md section 11).
 *  K1. Which nodes: every node of the weld but the two at the intersection, at every column, about its own leg; none without a rigid weld.
 *  K2. The reduced system: that turn is one more unknown at one node, in that node's rotations alone; the cross-section's own six are as they were.
 *  K3. What it is for: on three meshes the highest hot spot on each side of the weld moves by at most 2 % from one mesh to the next, under
 *      each load, on a joint where it moved by up to 14 % before. A finding, held; nothing was fitted.
 */
import assert from 'node:assert/strict';
import { branchFeInput } from '../src/app/branch/branch-fe.js';
import { roundToeRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { groupTransform } from '../src/app/shoe/shoe-fe.js';
import { buildTrunnionFe, solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
// The solids' nozzle with Rm/T 10, d/D 0.35 and half the shell's wall (tools/calculix/solid/more.json).
const T = 254 / 21; const d = 0.35 * 254;
const input = branchFeInput({ runOutsideDiameter: 254, runWall: T, branchOutsideDiameter: d, branchWall: T / 2, branchLength: 1.2 * d, runLength: 990.6, weldLeg: T / 2, weldLink: 'RIGID' });
const fe = buildTrunnionFe(input, { level: 0 });
const { m, weldRing, weldLevel } = fe.geometry;

// K1.
{
  assert.equal(fe.twist.size, m * (weldRing + weldLevel), 'K1 every node of the weld but the two at the intersection');
  assert.ok(weldRing >= 1 && weldLevel >= 1);
  for (const [foot, tubeFoot, ...rest] of fe.groups.slice(0, m)) {
    assert.ok(!fe.twist.has(foot) && !fe.twist.has(tubeFoot), 'K1 the two at the intersection are the cross-section\'s own');
    for (const i of rest) {
      const axis = fe.twist.get(i); const leg = fe.nodes[i].position.map((v, k) => v - fe.nodes[foot].position[k]);
      assert.ok(Math.abs(Math.hypot(...axis) - 1) < 1e-12 && Math.abs(dot(axis, fe.nodes[i].director)) < 1e-12, 'K1 a unit direction in the surface');
      assert.ok(dot(axis, leg) / Math.hypot(...leg) > 0.98, 'K1 along the leg');
    }
  }
  for (const more of [{ weldLink: 'LINE' }, { weldLeg: undefined, weldLink: undefined }]) assert.equal(buildTrunnionFe({ ...input, ...more }, { level: 0 }).twist.size, 0, 'K1 none without a rigid weld');
}
ok('K1. every node of the rigid weld away from the intersection may turn about its own leg, and no other');

// K2.
{
  const own = groupTransform(fe.nodes, fe.groups, fe.fixed, undefined, fe.twist); const plain = groupTransform(fe.nodes, fe.groups, fe.fixed);
  assert.equal(own.size, plain.size + fe.twist.size);
  for (const t of [own, plain]) assert.deepEqual(t.blocks.flatMap((b) => b.dofs).sort((a, b) => a - b), Array.from({ length: t.size }, (_, i) => i), 'K2 each unknown in one block');
  // A movement of every cross-section, the turns at none: every node moves as it did.
  const value = (row, q) => row.reduce((s, [i, v]) => s + v * q(i), 0);
  const free = new Set([...own.start.values()].flatMap((s) => [0, 1, 2, 3, 4, 5].map((k) => s + k)));
  const moved = (t) => { const q = new Map([...t.start].flatMap(([g, s]) => [0, 1, 2, 3, 4, 5].map((k) => [s + k, Math.sin(3 * g + k + 1)]))); return (row) => value(row, (i) => q.get(i) ?? 0); };
  const [a, b] = [moved(own), moved(plain)];
  own.rows.forEach((row, r) => assert.ok(Math.abs(a(row) - b(plain.rows[r])) < 1e-12, 'K2 the cross-section\'s own movement is as it was'));
  // One node's turn: about its axis, in its two rotations and nowhere else.
  const uses = new Map();
  own.rows.forEach((row, r) => row.forEach(([i, v]) => { if (!uses.has(i)) uses.set(i, []); uses.get(i).push([r, v]); }));
  let turns = 0;
  for (const [i, axis] of fe.twist) {
    const extra = own.rows[5 * i + 3].concat(own.rows[5 * i + 4]).map(([k]) => k).find((k) => !free.has(k));
    const n = fe.nodes[i];
    assert.ok(uses.get(extra).every(([r]) => r === 5 * i + 3 || r === 5 * i + 4), 'K2 in that node alone');
    const got = [3, 4].map((j) => uses.get(extra).find(([r]) => r === 5 * i + j)?.[1] ?? 0);
    assert.ok(Math.abs(got[0] - dot(axis, n.rotationBasis1)) < 1e-12 && Math.abs(got[1] - dot(axis, n.rotationBasis2)) < 1e-12, 'K2 about its own leg');
    turns += 1;
  }
  assert.equal(turns, fe.twist.size);
}
ok('K2. one more unknown for each, in its own rotations; the cross-section keeps its shape');

// K3.
{
  const meshes = [fe.level, 1, 2].map((level) => solveTrunnionFe(input, { level, poissonRatio: 0.3 }));
  for (const load of ['FA', 'ML', 'MC', 'MT']) {
    const ranges = meshes.map((r) => roundToeRanges(r, { [load]: 1 }, { signed: true }));
    ranges[0].forEach((row, i) => {
      const v = ranges.map((list) => list[i].range); const moves = [v[1] / v[0] - 1, v[2] / v[1] - 1];
      console.log(`  ${load} ${row.id.padEnd(18)} ${v.map((x) => x.toFixed(3)).join(' / ')}   ${moves.map((x) => `${(100 * x).toFixed(1)} %`).join(', ')}`);
      assert.ok(moves.every((x) => Math.abs(x) <= 0.02), `K3 ${load} ${row.id}: ${moves}`);
    });
  }
  ok('K3. on three meshes the highest hot spot on each side moves by 2 % or less');
}
console.log(`wrc-weld-twist-check: ${checks} checks passed`);
