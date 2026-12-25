/**
 * The hot spots round a rigid weld, on both sides of it (src/app/trunnion/toe-round.js, docs/FATIGUE.md section 9).
 *  R1. Statics, on the tube: the stresses read beside the weld carry the load. Through the wall and round the tube they add up to the pull, each bending
 *      moment and the torsion applied, the wall's own bending counted, within 5 % (the toe is not a flat cut through the tube: it follows the pipe).
 *  R2. On the pipe, the two columns either side of each axis point have that point's own reading (readPoints, which the CalculiX comparison
 *      judges) between them: within 2 % of the largest there.
 *  R3. Symmetry: a pull gives the same all four ways round; the two bending moments change sign across their own lines.
 *  R4. Exact: a made-up stress that is linear along the wall is carried to the toe and turned into its direction, on each of the three places.
 *  R5. Where it is given and where not: only a rigid weld has it; a solid trunnion has no side of its own; a mesh that ends short is not read.
 *  R6. The screen takes the largest over every place and both faces, with that place's wall and words.
 */
import assert from 'node:assert/strict';
import { BRANCH_PARTS, branchUnitRanges, roundToeRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { toeRange } from '../src/app/fatigue/hot-spot-range.js';
import { toeRound } from '../src/app/trunnion/toe-round.js';
import { buildTrunnionFe, solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { branchFeInput } from '../src/app/branch/branch-fe.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const rad = Math.PI / 180;
const input = { ...branchFeInput({ runOutsideDiameter: 254, runWall: 12, branchOutsideDiameter: 88.9, branchWall: 6, branchLength: 120, runLength: 990 }), weldLeg: 6, weldLink: 'RIGID' };
const result = solveTrunnionFe(input, { level: 0 });
const g = result.geometry;
const of = (load, place) => result.cases[load].round.filter((p) => p.place === place);

// R1.
{
  const columns = (load) => { const m = new Map(); for (const p of of(load, 'WELD_TUBE')) m.set(p.angle, { ...m.get(p.angle), [p.face]: p }); return [...m.entries()].map(([angle, faces]) => ({ angle: angle * rad, ...faces })).sort((a, b) => a.angle - b.angle); };
  const total = (load, f) => { const c = columns(load); return c.reduce((sum, v, i) => {
    const next = c[(i + 1) % c.length].angle + (i === c.length - 1 ? 2 * Math.PI : 0); const before = c[(i - 1 + c.length) % c.length].angle - (i === 0 ? 2 * Math.PI : 0);
    return sum + ((next - before) / 2) * g.rt * g.tw * f((v.outside.across + v.inside.across) / 2, (v.outside.shear + v.inside.shear) / 2, v.angle, (v.outside.across - v.inside.across) / 2, (v.outside.shear - v.inside.shear) / 2);
  }, 0); };
  const got = {
    FA: total('FA', (a) => a) / 1000, ML: -total('ML', (a, _, phi, bend) => (a * g.rt + (bend * g.tw) / 6) * Math.sin(phi)) / 1e6,
    MC: total('MC', (a, _, phi, bend) => (a * g.rt + (bend * g.tw) / 6) * Math.cos(phi)) / 1e6, MT: total('MT', (_, s, phi, bend, twist) => s * g.rt + (twist * g.tw) / 6) / 1e6,
  };
  console.log(`  carried on the tube's side, of 1 applied: ${Object.entries(got).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(', ')}`);
  for (const [load, v] of Object.entries(got)) assert.ok(Math.abs(v - 1) < 0.05, `R1 ${load}: ${v}`);
}
ok('R1. the stresses read on the tube carry the load applied');

// R2.
{
  let worst = 0;
  for (const load of ['FA', 'ML', 'MC', 'MT']) for (const [axis, angle] of [['A', -90], ['B', 90], ['C', 180], ['D', 0]]) for (const [suffix, face] of [['u', 'outside'], ['l', 'inside']]) {
    const point = result.cases[load].points.find((p) => p.place === 'WELD' && p.location === `${axis}${suffix}`);
    const gap = (p) => Math.abs(Math.atan2(Math.sin((p.angle - angle) * rad), Math.cos((p.angle - angle) * rad)));
    const near = of(load, 'WELD').filter((p) => p.face === face).sort((a, b) => gap(a) - gap(b)).slice(0, 2);
    const mean = (k) => (near[0][k] + near[1][k]) / 2;
    const [across, along] = 'AB'.includes(axis) ? [point.totalLongitudinal, point.circumferential] : [point.circumferential, point.totalLongitudinal];
    const size = Math.max(...of(load, 'WELD').map((p) => toeRange(p).range));
    for (const [a, b] of [[mean('across'), across], [mean('along'), along], [Math.abs(mean('shear')), Math.abs(point.shear)]]) worst = Math.max(worst, Math.abs(a - b) / size);
  }
  console.log(`  furthest from an axis point's own reading: ${(100 * worst).toFixed(2)} % of the largest`);
  assert.ok(worst < 0.02, `R2 ${worst}`);
}
ok('R2. on the pipe it agrees with the axis points');

// R3.
{
  const at = (load, place, face, angle) => { const list = of(load, place).filter((p) => p.face === face); const p = list.reduce((a, b) => (Math.abs(Math.atan2(Math.sin((b.angle - angle) * rad), Math.cos((b.angle - angle) * rad))) < Math.abs(Math.atan2(Math.sin((a.angle - angle) * rad), Math.cos((a.angle - angle) * rad))) ? b : a)); return p.across; };
  for (const place of ['WELD', 'WELD_TUBE']) for (const face of ['outside', 'inside']) {
    const start = of('FA', place).map((p) => p.angle).filter((a) => a > 10 && a < 80)[2];
    const four = (load) => [start, 180 - start, -start, start - 180].map((a) => at(load, place, face, a));
    const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.02 * Math.max(...of(what[0], place).map((p) => Math.abs(p.across))), `R3 ${what.join(' ')} ${place}: ${a} against ${b}`);
    const [fa, ml, mc] = ['FA', 'ML', 'MC'].map(four);
    for (const v of fa) near(v, fa[0], ['FA']);
    near(ml[1], ml[0], ['ML']); near(ml[2], -ml[0], ['ML']); near(ml[3], -ml[0], ['ML']);
    near(mc[1], -mc[0], ['MC']); near(mc[2], mc[0], ['MC']); near(mc[3], -mc[0], ['MC']);
  }
}
ok('R3. symmetric where the load is');

// R4. Stress in each direction: value0 + slope × the distance from the toe, so that the reading at the toe is value0 (by 1.67 and 0.67, 1.67 × 0.4 − 0.67 = −0.002 walls on).
{
  const Rm = 100; const [m, rt] = [8, 40];
  const phis = Array.from({ length: m }, (_, q) => (q + 0.5) * (2 * Math.PI / m) - Math.PI);
  const shape = { m, phis, Rm, rt, T: 8, Tpad: 14, tw: 5, solid: false, pad: { width: 60 }, toeWeld: 9, toePad: 60, weldRing: 1, weldLevel: 1, weld: { up: 12 }, offsets: [0, 9, 12, 16, 24, 40, 60, 64, 68, 80], tubeLevels: [0, 12, 14, 17, 21, 30], tubeHeight: (_, j) => shape.tubeLevels[j] };
  const middle = (list, k) => (list[k] + list[k + 1]) / 2;
  const element = (toe) => (value) => ({ out: { x: 30 + 2 * (value - toe), h: 10 - (value - toe), xh: 4 }, in: { x: -30, h: 7, xh: -3 } });
  const pipe = (id) => { const [part, k] = id.split(':'); assert.equal(part, 'RQ'); assert.ok(Number(k) >= 1, 'R4 no element of the rigid piece is read'); const d = middle(shape.offsets, Number(k)); return element(d > 60 ? 60 : 9)(d); };
  const tube = (id) => { const [part, , j] = id.split(':'); assert.equal(part, 'TQ'); assert.ok(Number(j) >= 1, 'R4 nor on the tube'); return element(12)(middle(shape.tubeLevels, Number(j))); };
  const points = toeRound(shape, { pipe, tube });
  assert.equal(points.length, m * 2 * 3, 'R4 three places, two faces, every column');
  for (const p of points) {
    const wall = { WELD: 14, WELD_TUBE: 5, PAD_EDGE: 8 }[p.place];
    const on = (0.4 * 1.67 - 0.67) * wall;
    const [x, h, xh] = p.face === 'outside' ? [30 + 2 * on, 10 - on, 4] : [-30, 7, -3];
    const flat = [Rm * Math.asin((rt * Math.cos(p.angle * rad)) / Rm), rt * Math.sin(p.angle * rad)];
    const turn = p.place === 'WELD_TUBE' ? Math.PI / 2 : Math.atan2(flat[1], flat[0]); // from round the pipe to the toe's perpendicular
    const [c2, s2] = [Math.cos(2 * turn), Math.sin(2 * turn)];
    const want = { across: (h + x) / 2 + ((h - x) / 2) * c2 + xh * s2, along: (h + x) / 2 - ((h - x) / 2) * c2 - xh * s2, shear: ((x - h) / 2) * s2 + xh * c2 };
    for (const k of ['across', 'along', 'shear']) assert.ok(Math.abs(p[k] - want[k]) < 1e-9, `R4 ${p.place} ${p.face} ${p.angle.toFixed(0)}° ${k}: ${p[k]} against ${want[k]}`);
  }
  // R5, on the same made-up shape.
  assert.deepEqual([...new Set(toeRound({ ...shape, solid: true }, { pipe, tube }).map((p) => p.place))], ['WELD', 'PAD_EDGE'], 'R5 a solid bar');
  assert.ok(toeRound({ ...shape, pad: null }, { pipe, tube }).every((p) => p.place !== 'PAD_EDGE'));
  const short = toeRound({ ...shape, tubeLevels: [0, 12, 13, 14], tubeHeight: (_, j) => [0, 12, 13, 14][j] }, { pipe, tube });
  assert.ok(short.filter((p) => p.place === 'WELD_TUBE').every((p) => Number.isNaN(p.across)) && short.filter((p) => p.place === 'WELD').every((p) => Number.isFinite(p.across)), 'R5 a tube that ends short');
}
ok('R4. a linear stress is carried to the toe and turned, exactly');

// R5.
{
  for (const more of [{ weldLink: 'LINE' }, { weldLeg: undefined, weldLink: undefined }]) assert.equal(solveTrunnionFe({ ...input, ...more }, { level: 0 }).cases.FA.round, undefined, 'R5 no rigid weld, no reading');
  const { geometry: built } = buildTrunnionFe(input, { level: 0 });
  assert.equal(built.tubeHeight(0, built.weldLevel), built.weld.up);
}
ok('R5. only a rigid weld is read, and nothing is made up');

// R6.
{
  const factors = { FA: 3, MC: -2, MT: 0.5 };
  const rows = roundToeRanges(result, factors, { signed: true, parts: BRANCH_PARTS });
  assert.deepEqual(rows.map((r) => [r.id, r.label, r.thickness]), [['fatigue-WELD', 'At the weld toe, on the run', 12], ['fatigue-WELD_TUBE', 'At the weld toe, on the branch', 6]]);
  for (const r of rows) {
    const all = of('FA', r.id.slice(8)).map((p, i) => { const [a, b, c] = ['FA', 'MC', 'MT'].map((l) => of(l, r.id.slice(8))[i]); const v = (k) => 3 * a[k] - 2 * b[k] + 0.5 * c[k]; return toeRange({ across: v('across'), along: v('along'), shear: v('shear') }).range; });
    assert.ok(Math.abs(r.range - Math.max(...all)) < 1e-9, `R6 ${r.id}`);
    assert.match(r.location, /^(outside|inside), /u);
  }
  for (const u of branchUnitRanges(result)) {
    const each = roundToeRanges(result, { [u.id.slice(5)]: 1 }, { parts: BRANCH_PARTS });
    assert.equal(u.range, Math.max(...each.map((r) => r.range)), `R6 ${u.id}`);
    assert.equal(u.spot, 'fatigue-WELD_TUBE', 'R6 on this branch, half as thick as the run, its own side governs');
    assert.match(u.location, /^At the weld toe, on the branch, /u); assert.equal(u.thickness, 6);
  }
  const gap = structuredClone({ geometry: g, cases: result.cases });
  gap.cases.ML.round.find((p) => p.place === 'WELD_TUBE').across = NaN;
  const [pipe, tube] = roundToeRanges(gap, { FA: 1 });
  assert.ok(tube.unread && Number.isNaN(tube.range) && pipe.range > 0, 'R6 a place with a gap has no largest range');
  assert.equal(branchUnitRanges(gap)[1].range, NaN, 'R6 nor has the moment');
}
ok('R6. the screen takes the largest of both sides, and says where');
console.log(`wrc-toe-round-check: ${checks} pass`);
