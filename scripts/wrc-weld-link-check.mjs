/**
 * The weld-aware joint of the trunnion and branch shell FE (roadmap 1.3; docs/BRANCH.md section 3): a fillet weld's
 * legs put on the mesh (`weldLeg`), and the shells joined over them as one rigid piece (`weldLink: 'RIGID'`). It is the
 * stiff end of a sensitivity (owner, 2026-12-22: "Use as stiff case"), off by default; that nothing changes without it
 * is guarded by the frozen values in wrc-branch-fe-check.mjs and wrc-pipe-trunnion-fe-check.mjs.
 *  1. Without a leg, a joint is the two feet only. With one, both toes are mesh nodes: the leg along the pipe from the
 *     trunnion's outside surface, and up the trunnion from the pipe's (or pad's) outside surface; RIGID ties every node
 *     between them and none beyond, at every column.
 *  2. What a weld cannot be is refused in words.
 *  3. A branch: putting the toes on the mesh moves k by under 1 %; tying them can only stiffen (the same mesh with more
 *     constraints), and a longer leg stiffens more; equilibrium, and energy equal to work; no reading at EPRI's points,
 *     whose models have no weld leg. Values frozen to 2 %.
 *  4. A trunnion on a pad: the same.
 * WELD_LINK_QUICK=1 (the falsifiers) leaves out the longer leg and part 4.
 */
import assert from 'node:assert/strict';
import { WELD_LINK, buildTrunnionFe, solveTrunnionFe, trunnionFeProblems } from '../src/app/trunnion/trunnion-fe.js';
import { branchFeInput, solveBranchFe } from '../src/app/branch/branch-fe.js';

const QUICK = process.env.WELD_LINK_QUICK === '1';
const IN = 25.4;
const KEYS = ['inPlane', 'outOfPlane', 'torsion'];
// EPRI TR-110996 model 13 (dimensions only: its own models have no weld leg) with a leg as long as the branch's wall.
const LEG = 0.275 * IN;
const spec = { runOutsideDiameter: 10 * IN, runWall: 0.29 * IN, branchOutsideDiameter: 5.22 * IN, branchWall: 0.275 * IN, branchLength: 14.5 * IN, runLength: 39 * IN, runEnds: 'one' };
const trunnion = { pipeOutsideDiameter: 273.1, pipeWall: 9.27, trunnionOutsideDiameter: 114.3, trunnionWall: 6.02, arm: 300, pad: { width: 50, thickness: 9 } };
// k then C (in-plane, out-of-plane, torsion) with the rigid leg, mesh level 0, as run on 2026-12-23.
// With the shell core's DISPLACEMENT rule (2026-12-22, docs/SHELL-NORMAL-ROTATION.md); before: [2.985, 10.922, 0.814, 4.06,
// 11.38, 1.71]. Recorded again on 2026-12-25, when the rigid weld was let twist round the joint (docs/FATIGUE.md section 11);
// before: [3.216, 11.582, 0.868, 4.27, 11.36, 1.841].
const FROZEN_RIGID = [3.269, 11.749, 0.967, 4.277, 10.948, 1.795];
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };

// 1. The mesh and the joints.
for (const [name, input, outside] of [['branch', branchFeInput(spec), 0.29 * IN], ['trunnion on a pad', trunnion, 9.27 + 9]]) {
  const plain = buildTrunnionFe(input, { level: 0 });
  const isJoint = (fe) => fe.groups.slice(0, fe.geometry.m);
  assert.ok(isJoint(plain).every((g) => g.length === 2), `${name}: without a leg, the two feet only`);
  const line = buildTrunnionFe({ ...input, weldLeg: LEG }, { level: 0 });
  assert.ok(isJoint(line).every((g) => g.length === 2), `${name}: a leg alone ties nothing more`);
  const fe = buildTrunnionFe({ ...input, weldLeg: LEG, weldLink: WELD_LINK.RIGID }, { level: 0 });
  assert.equal(fe.nodes.length, line.nodes.length, 'the same mesh for both links');
  const { Rm, ro, rt, m, xc } = fe.geometry;
  const along = ro - rt + LEG;
  const up = outside / 2 + LEG;
  const tied = new Set(isJoint(fe).flat());
  for (let q = 0; q < m; q += 1) {
    const nodes = fe.groups[q].map((i) => fe.nodes[i]);
    const foot = nodes[0].position;
    const at = (p) => [Rm * Math.atan2(p[1], p[2]), p[0] - xc]; // on the unrolled pipe
    const run = nodes.filter((n) => n.sourceReference === 'pipe').map((n) => Math.hypot(at(n.position)[0] - at(foot)[0], at(n.position)[1] - at(foot)[1]));
    const rise = nodes.filter((n) => n.sourceReference === 'trunnion').map((n) => n.position[2] - foot[2]);
    assert.ok(Math.abs(Math.max(...run) - along) < 1e-6, `${name} column ${q}: the toe on the pipe at ${Math.max(...run)} mm, not ${along}`);
    assert.ok(Math.abs(Math.max(...rise) - up) < 1e-6, `${name} column ${q}: the toe on the trunnion at ${Math.max(...rise)} mm, not ${up}`);
    const between = fe.nodes.filter((n, i) => n.nodeId.startsWith(`T:${q}:`) && n.position[2] - foot[2] <= up + 1e-6 && !tied.has(i));
    assert.equal(between.length, 0, `${name} column ${q}: every trunnion node up to the toe is tied`);
  }
  assert.equal(tied.size, isJoint(fe).flat().length, 'no node in two joints');
}
ok('1. both toes on the mesh at every column; RIGID ties every node between them and none beyond; nothing without a leg');

// 2. Refusals.
{
  const said = (extra) => trunnionFeProblems({ ...trunnion, ...extra }).join(' ');
  assert.equal(said({ weldLeg: 8, weldLink: 'RIGID' }), '');
  assert.match(said({ weldLink: 'RIGID' }), /needs its leg/u);
  assert.match(said({ weldLeg: -3 }), /more than 0/u);
  assert.match(said({ weldLeg: 8, weldLink: 'SPRING' }), /must be one of/u);
  assert.match(said({ weldLeg: 50 }), /shorter than the pad/u);
  assert.match(trunnionFeProblems({ ...trunnion, pad: null, weldLeg: 300 }).join(' '), /shorter than the trunnion/u);
  ok('2. a rigid weld without a leg, a leg below 0, an unknown link and a leg past the pad or the trunnion are refused');
}

const balanced = (r, name) => {
  for (const [id, c] of Object.entries(r.cases)) {
    const scale = id.startsWith('F') ? 1000 : 1e6;
    assert.ok(Math.hypot(...c.equilibrium.force) <= 1e-3 && Math.hypot(...c.equilibrium.moment) <= 1e-3 * scale, `${name} ${id}: equilibrium`);
    assert.ok(Math.abs(c.energy / c.work - 1) <= 1e-6, `${name} ${id}: energy and work`);
  }
};

// 3. A branch.
{
  const solve = (extra) => { const r = solveBranchFe({ ...spec, ...extra }, { level: 0, poissonRatio: 0.28 }); balanced(r, JSON.stringify(extra)); return r.branch; };
  const none = solve({});
  const line = solve({ weldLeg: LEG });
  const rigid = solve({ weldLeg: LEG, weldLink: 'RIGID' });
  for (const k of KEYS) {
    assert.ok(Math.abs(line.k[k] / none.k[k] - 1) < 0.01, `${k}: the toes on the mesh move k from ${none.k[k]} to ${line.k[k]}`);
    assert.ok(rigid.k[k] < line.k[k], `${k}: tying the leg cannot make it more flexible`);
  }
  assert.deepEqual([none.readAt, line.readAt, rigid.readAt], ['EPRI', 'WELD_TOE', 'WELD_TOE'], 'EPRI\'s points are for a branch without a weld leg');
  const got = [...KEYS.map((k) => rigid.k[k]), ...KEYS.map((k) => rigid.C[k])];
  FROZEN_RIGID.forEach((v, i) => assert.ok(Math.abs(got[i] / v - 1) <= 0.02, `rigid value ${i}: ${got[i]} vs frozen ${v}`));
  if (!QUICK) {
    const longer = solve({ weldLeg: 1.4 * LEG, weldLink: 'RIGID' });
    for (const k of KEYS) assert.ok(longer.k[k] < rigid.k[k], `${k}: a longer leg is stiffer`);
  }
  console.log(`  k, no weld / toes on the mesh / rigid: ${KEYS.map((k) => `${none.k[k].toFixed(2)} / ${line.k[k].toFixed(2)} / ${rigid.k[k].toFixed(2)}`).join('; ')}`);
  ok('3. a branch: the toes move k under 1 %, the rigid leg lowers it, a longer one more; equilibrium and energy');
}

// 4. A trunnion on a pad.
if (!QUICK) {
  const turn = (extra) => { const r = solveTrunnionFe({ ...trunnion, ...extra }, { level: 0 }); balanced(r, 'trunnion'); return [r.cases.ML.cap.rotation[1], r.cases.MC.cap.rotation[0], r.cases.MT.cap.rotation[2]].map(Math.abs); };
  const line = turn({ weldLeg: LEG });
  const rigid = turn({ weldLeg: LEG, weldLink: 'RIGID' });
  rigid.forEach((v, i) => assert.ok(v < line[i], `trunnion rotation ${i}: ${v} against ${line[i]}`));
  ok('4. a trunnion on a pad: solved, balanced, and stiffer with the rigid leg');
}
console.log(`wrc-weld-link-check${QUICK ? ' (quick)' : ''}: ${checks} checks passed`);
