/**
 * The pipe shoe solved with its weld, for the fatigue screen (docs/FATIGUE.md sections 13 and 14; shoe-fe.js `weldLink`, shoe-weld-toes.js, shoe-weld-run.js,
 * fatigue-ranges.js `shoeStationRanges` and `shoePlateRanges`, not-read.js `shoeNotRead`, tools/calculix/solid/shoe-plates.mjs, shoes-crossed.mjs and their .json).
 *  P1. By statics: read along one plate's weld toe, the stresses across the toe and the shear carry the whole load and its moments about the toe
 *      (1.67 and 0.67 add up to 1, so the extrapolated stress must carry them as the plate does).
 *  P2. Where it is read. On the plate: every column and both ends, nothing beside a plate that crosses it; an end, a free edge, has no stress along it and no shear.
 *      On the pipe: along the plate's whole length on both sides and beyond both ends, from the weld's toe.
 *  P3. The rows: the largest range on the sides and at the ends apart, over the plates' own thickness, signs disregarded or kept.
 *  P4. Solved again on the coarsest mesh, a web and a gusset give the file's numbers.
 *  P5. The files: every solid solved again has settled, and the figures the page and docs/FATIGUE.md give are the files'. The screen gives a pass only where it reads high.
 *  P6. The mesh: the pipe from toe to toe and the plate up to its toe are one piece at every column; the nodes away from the plate's line turn about their own leg; two
 *      plates that cross are joined at every row up to the base; the plain model has no weld and no plate stresses.
 *  P7. Which shoes get a pass: one plate, or plates that cross; not a plate that ends on another one, nor a shoe on a pad. The run: what it needs, its key, its words.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shoePlateRanges, shoeStationRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { AGAINST_SOLIDS, NOT_READ, shoeNotRead } from '../src/app/fatigue/not-read.js';
import { DEFAULT_SHOE_CASE } from '../src/app/shoe/shoe-case.js';
import { SHOE_WELD_RIGID, buildShoeFe, solveShoeFe } from '../src/app/shoe/shoe-fe.js';
import { SHOE_TYPES, shoePreset } from '../src/app/shoe/shoe-model.js';
import { shoeWeldBoxHtml, shoeWeldModel, shoeWeldProblem, shoeWeldRanges } from '../src/app/shoe/shoe-weld-run.js';
import { createWeldRun } from '../src/app/wrc/wrc-weld-run.js';
import { shoeOf } from '../tools/calculix/solid/shoe-plates.mjs';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const close = (got, want, share, what) => assert.ok(Math.abs(got - want) <= share * Math.abs(want), `${what}: ${got}, wanted ${want}`);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const FILE = JSON.parse(read('tools/calculix/solid/shoe-plates.json')); const CROSSED = JSON.parse(read('tools/calculix/solid/shoes-crossed.json')); const LOADS = ['W', 'WL', 'WC'];
const row = (name) => FILE.rows.find((r) => r.name === name) ?? assert.fail(`${name} is not in the file`);
const one = { web: row('web 10 0.8 0.8 leg 0.6'), gusset: row('gusset 10 0.8 0.8 leg 0.6') }; const WELD = { level: 0, weldLink: SHOE_WELD_RIGID };
const T = 12; const cross = { outsideDiameter: 252, wall: T, weldLeg: 7.2, height: 90, pad: null, plates: [{ kind: 'web', x: 0, y: 0, length: 130, thickness: 10 }, { kind: 'gusset', x: 0, y: 0, length: 120, thickness: 14 }] };

// What needs no solve first, so that a break there is seen at once.
// P3.
{
  const toe = (across, more = {}) => ({ plate: 0, face: '+', place: 0, edge: 'side', T: 10, across, along: 0, shear: 0, ...more });
  const list = (a, b) => [toe(a), toe(b, { edge: 'end', plate: 1, T: 8 }), toe(900, { edge: null })];
  const made = { cases: { W: { plateToes: list(10, -4) }, WL: { plateToes: list(-3, 2) }, WC: { plateToes: list(1, 0) } } };
  const rows = shoePlateRanges(made, { W: 2, WL: -1, WC: '3' }); assert.deepEqual(rows.map((r) => [r.id, r.range, r.thickness, r.location]), [['fatigue-plate-side', 26, 10, 'plate 1'], ['fatigue-plate-end', 10, 8, 'plate 2']], 'P3 signs disregarded');
  assert.deepEqual(shoePlateRanges(made, { W: 2, WL: 1, WC: 3 }, { signed: true }).map((r) => r.range), [20, 6], 'P3 signs kept');
  assert.match(rows[0].label, /on the plates, along them/u); assert.match(rows[1].label, /on the plates, at their ends/u);
}
ok('P3 the plates have rows of their own');

// P5.
{
  for (const r of [...FILE.rows, ...CROSSED.rows]) for (const by of Object.values(r.finer ?? {})) for (const v of Object.values(by)) assert.ok(Math.abs(v) <= 0.03, `P5 ${r.name}: a finer solid moves by ${v}`);
  for (const file of [FILE, CROSSED]) assert.equal(file.rows.filter((r) => r.finer).length, 2);
  const S = AGAINST_SOLIDS.shoe; const side = (r, k, l) => r.app[k][l][1] / r.solid[k][l]; const higher = (r, l) => Math.max(r.app.pipe[l][1], r.app.plate[l][1]) / Math.max(r.solid.pipe[l], r.solid.plate[l]);
  const pct = (v) => Math.round(100 * (v - 1)); const kinds = (r) => new Set(r.plates.map((p) => p.kind)).size; const passed = CROSSED.rows.filter((r) => r.name.startsWith('cross')); const met = CROSSED.rows.filter((r) => kinds(r) === 2 && !passed.includes(r));
  assert.deepEqual([FILE.rows.length, passed.length, met.length], [S.single, S.crossed, S.meet.models]);
  const all = [...FILE.rows, ...passed].flatMap((r) => LOADS.map((l) => higher(r, l))); assert.deepEqual([pct(Math.min(...all)), pct(Math.max(...all))], S.high, 'P5 the figures on the page'); assert.ok(S.high[0] > 0, 'P5 a pass only where it reads high');
  assert.ok(passed.every((r) => LOADS.every((l) => r.solid.corner[l] <= 0)), 'P5 beside a crossing\'s corners the solid is no higher');
  const meets = met.flatMap((r) => LOADS.map((l) => higher(r, l))); assert.equal(-pct(Math.min(...meets)), S.meet.low); assert.equal(10 * Math.round(10 * Math.max(...met.flatMap((r) => LOADS.map((l) => r.solid.corner[l])))), S.meet.corner);
  // The bricks and the tetrahedra have one shoe in common.
  const brick = one.web.solid; const tet = CROSSED.rows.find((r) => r.name === 'one web 10').solid; for (const k of ['pipe', 'plate']) for (const l of LOADS) assert.ok(Math.abs(tet[k][l] / brick[k][l] - 1) < 0.07, `P5 two solids of one shoe, ${k} ${l}: ${tet[k][l]} and ${brick[k][l]}`);
  const doc = read('docs/FATIGUE.md'); const three = (f) => LOADS.map((l) => f(l).toFixed(2)).join(' / ');
  for (const r of FILE.rows) {
    const top = (l) => Math.max(r.solid.pipe[l], r.solid.plate[l]);
    const before = `| ${r.kind}, ${r.radius}, ${r.length}, ${r.thickness}, ${r.leg} | ${three((l) => r.line.pipe[l] / r.solid.pipe[l])} | ${three((l) => r.line.plate[l] / r.solid.plate[l])} | ${three((l) => Math.max(r.line.pipe[l], r.line.plate[l]) / top(l))} |`;
    const now = `| ${r.kind}, ${r.radius}, ${r.length}, ${r.thickness}, ${r.leg} | ${three((l) => side(r, 'pipe', l))} | ${three((l) => side(r, 'plate', l))} | ${three((l) => higher(r, l))} |`;
    assert.ok(doc.includes(before), `P5 section 13: ${before}`); assert.ok(doc.includes(now), `P5 section 14: ${now}`);
  }
  for (const r of CROSSED.rows) { const line = `| ${r.name} | ${three((l) => side(r, 'pipe', l))} | ${three((l) => side(r, 'plate', l))} | ${three((l) => higher(r, l))} | ${three((l) => 1 + r.solid.corner[l])} |`; assert.ok(doc.includes(line), `P5 section 14: ${line}`); }
}
ok('P5 the page\'s figures are the files\'');

// P6.
{
  for (const shoe of [shoeOf(one.web), shoeOf(one.gusset)]) {
    const fe = buildShoeFe(shoe, WELD); const g = fe.geometry; const [p] = g.plates; const web = p.kind === 'web'; const half = p.thickness / 2 + g.leg; const name = web ? 'W0' : 'G0'; const cols = g.weld.plates[0];
    const at = (n) => n.position; const flat = (n) => [at(n)[0] - p.x, g.Rm * Math.atan2(at(n)[1], at(n)[2])]; const own = fe.groups.filter((m) => m.some((i) => fe.nodes[i].nodeId.startsWith(`${name}:`) && fe.nodes[i].nodeId.endsWith(':0')));
    assert.equal(own.length, cols.length, 'P6 a piece at every column');
    cols.forEach((c, n) => {
      const piece = own.find((m) => m.some((i) => fe.nodes[i].nodeId === `${name}:${c}:0`)); const pipe = piece.filter((i) => fe.nodes[i].nodeId.startsWith('P:')).map((i) => flat(fe.nodes[i])[web ? 1 : 0]);
      close(Math.max(...pipe), half, 1e-6, 'P6 to one toe'); close(Math.min(...pipe), -half, 1e-6, 'P6 to the other');
      const plate = piece.filter((i) => fe.nodes[i].nodeId.startsWith(`${name}:`)); assert.equal(plate.length, g.weld.level + 1, 'P6 the plate up to its toe');
      const top = Math.max(...plate.map((i) => at(fe.nodes[i])[2])); const y = at(fe.nodes[plate[0]])[1]; close(top, Math.sqrt((g.od / 2) ** 2 - y ** 2) + g.leg, 1e-9, 'P6 a leg above the pipe');
      const turned = piece.filter((i) => fe.twist.has(i)); const inner = n > 0 && n < cols.length - 1; assert.equal(turned.length, inner ? piece.length - 2 : plate.length - 1, 'P6 all but the plate\'s line turn; round an end only the plate\'s do');
      for (const i of turned) { const axis = fe.twist.get(i); const node = fe.nodes[i]; close(Math.hypot(...axis), 1, 1e-12, 'P6 an axis'); assert.ok(Math.abs(axis.reduce((s, v, k) => s + v * node.director[k], 0)) < 1e-9, 'P6 in the shell\'s own surface'); }
    });
  }
  const offset = { ...cross, plates: [{ kind: 'web', x: 0, y: -40, length: 130, thickness: 10 }, { kind: 'web', x: 0, y: 40, length: 130, thickness: 10 }, { kind: 'gusset', x: 0, y: 0, length: 110, thickness: 10 }] };
  {
    const fe = buildShoeFe(offset, WELD); const id = (i) => fe.nodes[i].nodeId; const count = (k) => fe.nodes.filter((n) => n.nodeId.startsWith(k)).length / new Set(fe.nodes.filter((n) => n.nodeId.startsWith(k)).map((n) => n.nodeId.split(':')[1])).size;
    for (const w of ['W0', 'W1']) { const joined = fe.nodes.filter((n) => n.nodeId.startsWith(`${w}:`) && Math.abs(n.position[0] - fe.geometry.plates[2].x) < 1e-9); assert.equal(joined.length, count(`${w}:`)); for (const n of joined) { const i = fe.index.get(n.nodeId); assert.ok(fe.groups.some((m) => m.includes(i) && m.some((k) => id(k).startsWith('G2:') && Math.hypot(...fe.nodes[k].position.map((v, c) => v - n.position[c])) < 1e-6)), `P6 ${w} and the gusset meet at ${n.position[2]}`); } }
  }
  assert.throws(() => buildShoeFe(shoeOf(one.web), { level: 0, weldLink: 'LINE' }), /not one this model has/u); assert.throws(() => buildShoeFe({ ...shoeOf(one.web), height: 12 }, WELD), /too low for its weld/u);
}
ok('P6 the weld is one piece at every column, and crossing plates meet at every row');

// P7.
{
  const S = shoeOf(one.web); const make = (type) => ({ ...S, plates: shoePreset(type, { webLength: 200, gussetLength: 120, thickness: 10 }) });
  assert.deepEqual(Object.keys(SHOE_TYPES).filter((type) => shoeNotRead(make(type)) === NOT_READ.shoe), ['A', 'I'], 'P7 of the eleven arrangements, one web and the cross'); for (const type of ['C', 'E', 'G']) assert.equal(shoeNotRead(make(type)), NOT_READ.shoeMeet);
  assert.equal(shoeNotRead({ ...S, pad: { length: 200, width: 150, thickness: 8 } }), NOT_READ.shoePad); assert.equal(shoeNotRead({ ...S, plates: [{ kind: 'web', x: 0, y: -40, length: 100, thickness: 10 }, { kind: 'web', x: 0, y: 40, length: 100, thickness: 10 }] }), NOT_READ.shoe);
  const at = (x) => shoeNotRead({ ...cross, plates: [cross.plates[0], { ...cross.plates[1], x }] }); assert.equal(at(35), NOT_READ.shoe); assert.equal(at(55), NOT_READ.shoeMeet, 'P7 too near the end'); assert.equal(at(100), NOT_READ.shoe, 'P7 clear of it');
  for (const [key, held] of [['shoe', false], ['shoeMeet', true], ['shoePad', true]]) assert.equal(NOT_READ[key].withhold, held);
  const model = shoeWeldModel(DEFAULT_SHOE_CASE); assert.equal(model.needs.length, 0); assert.ok(model.input.plates.length); const more = structuredClone(DEFAULT_SHOE_CASE); more.cases[0].W = 99; assert.equal(shoeWeldModel(more).key, model.key, 'P7 a load is not in the key'); more.shoe.weldLeg = 9; assert.notEqual(shoeWeldModel(more).key, model.key); more.shoe.weldLeg = ''; assert.equal(shoeWeldModel(more).input, null);
  const posted = []; const run = createWeldRun({ startWorker: () => ({ postMessage: (m) => posted.push(m), terminate() {} }), modelOf: shoeWeldModel, wordsOf: (text) => text }); assert.match(shoeWeldProblem(run.runOf(DEFAULT_SHOE_CASE)), /Press "Solve with the weld"/u); run.start(DEFAULT_SHOE_CASE); assert.deepEqual(posted, [{ input: model.input, level: 0 }]); assert.match(shoeWeldProblem(run.runOf(DEFAULT_SHOE_CASE)), /still solving/u); assert.match(shoeWeldBoxHtml(run.runOf(DEFAULT_SHOE_CASE)), /0 of 3 meshes.*|data-act="weldStop"/u);
  assert.match(shoeWeldBoxHtml({ state: 'none', needs: [] }), /data-act="weldRun"/u); assert.doesNotMatch(shoeWeldBoxHtml({ state: 'done', needs: [] }), /<button/u); assert.equal(shoeWeldProblem({ state: 'done', needs: [] }), null); assert.match(shoeWeldBoxHtml({ state: 'none', needs: ['Weld leg.'] }), /Weld leg/u);
  const panel = read('src/app/shoe/shoe-fe-panel.js'); assert.match(panel, /judgedRanges\(run\.results, \(r\) => shoeWeldRanges\(r, loads, options\), shown\)/u); assert.match(panel, /return input && shoeNotRead\(input\);/u); assert.match(read('src/app/shoe/shoe-weld-worker.js'), /solveShoeFe\(input, \{ level, weldLink: SHOE_WELD_RIGID \}\)/u);
}
ok('P7 a pass for the shoes the solids have, and the run\'s own words');

const solved = Object.fromEntries(Object.entries(one).map(([kind, r]) => [kind, solveShoeFe(shoeOf(r), WELD)]));
// P1. Across a toe that slopes, as a gusset's does over the pipe, the shear and the stress along the plate carry their part too; its ends are
// lower, so nearer the base, and its bending is a little less than the whole lever's.
for (const [kind, r] of Object.entries(solved)) {
  const shoe = shoeOf(one[kind]); const [{ thickness: t, length }] = shoe.plates; const R = shoe.outsideDiameter / 2;
  const lever = shoe.height - shoe.weldLeg; // from the toe at the pipe's top to the base
  const sum = (load, f) => {
    const [a, b] = ['+', '-'].map((face) => r.cases[load].plateToes.filter((x) => x.face === face).sort((p, q) => p.place - q.place));
    const v = a.map((x, i) => {
      const at = x.place - length / 2; const drop = kind === 'web' ? 0 : R - Math.sqrt(R * R - at * at); const slope = kind === 'web' ? 0 : at / (R - drop);
      const mid = (k) => (x[k] + b[i][k]) / 2; const up = mid('across') + mid('shear') * slope; const along = mid('shear') + mid('along') * slope;
      return [x.place, f({ up, along, bend: (x.across - b[i].across) / 2, at, height: lever - drop })];
    });
    return v.slice(1).reduce((s, [at, y], i) => s + ((y + v[i][1]) / 2) * (at - v[i][0]), 0);
  };
  const [inPlane, outOfPlane] = kind === 'web' ? ['WL', 'WC'] : ['WC', 'WL'];
  close(sum('W', (v) => v.up * t), -1000, 0.06, `P1 ${kind}: W presses the plate`);
  close(sum(inPlane, (v) => v.along * t), 1000, 0.06, `P1 ${kind}: the shear is ${inPlane}`);
  close(sum(inPlane, (v) => t * (v.up * v.at + v.along * (lever - v.height))), -1000 * lever, 0.1, `P1 ${kind}: ${inPlane} bends it in its plane`);
  close(sum(outOfPlane, (v) => (v.bend * t * t) / 6), -1000 * lever, kind === 'web' ? 0.02 : 0.07, `P1 ${kind}: ${outOfPlane} bends it across its plane`);
}
ok('P1 the stresses read along the toe carry the load, its shear and both moments');

// P2.
const crossed = solveShoeFe(cross, WELD);
{
  for (const [kind, r] of Object.entries(solved)) {
    const shoe = shoeOf(one[kind]); const [{ length, thickness }] = shoe.plates; const toes = r.cases.WL.plateToes;
    assert.deepEqual([...new Set(toes.filter((x) => x.edge === 'end').map((x) => Math.round(x.place)))].sort((a, b) => a - b), [0, Math.round(length)], `P2 ${kind}: read at both ends`);
    assert.ok(toes.every((x) => x.edge && x.T === thickness)); for (const x of toes) if (x.edge === 'end') assert.deepEqual([x.along, x.shear], [0, 0], 'P2 a free edge');
    const pipe = r.cases.W.stations; const half = kind === 'web' ? shoe.weldLeg + thickness / 2 : null; const L = r.geometry.L;
    assert.equal(new Set(pipe.map((s) => `${s.edge}${s.toe.map((v, i) => (s.across === (i ? 'h' : 'x') ? v.toFixed(3) : '')).join()}`)).size, 4, `P2 ${kind}: two sides and two ends, each along one line`);
    if (kind === 'web') {
      const sides = pipe.filter((s) => s.edge === 'side'); assert.ok(sides.every((s) => Math.abs(Math.abs(s.toe[1]) - half) < 1e-6), 'P2 from the weld\'s toe');
      const along = sides.map((s) => s.toe[0]); close(Math.min(...along), L / 2 - length / 2, 1e-9, 'P2 from the plate\'s end'); close(Math.max(...along), L / 2 + length / 2, 1e-9, 'P2 to its other end');
      assert.ok(pipe.filter((s) => s.edge === 'end').every((s) => Math.abs(Math.abs(s.toe[0] - L / 2) - length / 2 - shoe.weldLeg) < 1e-6 && Math.abs(s.toe[1]) < half));
    }
  }
  for (const x of crossed.cases.W.plateToes) {
    const other = cross.plates[1 - x.plate].thickness; const off = Math.abs(x.place - cross.plates[x.plate].length / 2); assert.equal(x.edge === null, off < other / 2 + 7.2 + cross.plates[x.plate].thickness - 1e-9, `P2 plate ${x.plate} at ${x.place}`);
  }
  for (const s of crossed.cases.W.stations) { const o = cross.plates[1 - s.plate]; const [a, b] = s.plate === 0 ? [s.toe[0] - crossed.geometry.L / 2, o.thickness] : [s.toe[1], o.thickness]; if (s.edge === 'side') assert.ok(Math.abs(a) >= b / 2 + 7.2 + T - 1e-6, 'P2 nothing beside the inside corner on the pipe'); }
}
ok('P2 read along each plate and at its ends, on both sides of the weld, and nothing beside a corner');

// P4.
for (const [kind, r] of Object.entries(solved)) for (const load of LOADS) for (const [side, rows] of [['pipe', shoeStationRanges], ['plate', shoePlateRanges]]) close(Math.max(...rows(r, { [load]: 1 }).map((x) => x.range)), one[kind].app[side][load][0], 1e-6, `P4 ${kind}, ${side}, ${load}`);
assert.deepEqual(shoeWeldRanges(solved.web, { W: 1 }).map((r) => r.id), ['fatigue-shoe-side', 'fatigue-shoe-end', 'fatigue-plate-end', 'fatigue-plate-side'], 'P4 the screen has both sides of the weld');
{ const plain = solveShoeFe(shoeOf(one.web), { level: 0 }); assert.equal(plain.weldLink, undefined); assert.equal(plain.cases.W.plateToes, undefined); assert.equal(solved.web.weldLink, SHOE_WELD_RIGID); }
ok('P4 a web and a gusset give the file\'s numbers');

console.log(`wrc-shoe-plates-check: ${checks} pass`);
