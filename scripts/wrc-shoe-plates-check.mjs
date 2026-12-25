/**
 * The stress on a shoe's own plates beside the weld (docs/FATIGUE.md section 13; shoe-fe.js `plateToes`, fatigue-ranges.js `shoePlateRanges`,
 * tools/calculix/solid/shoe-plates.mjs and its .json).
 *  P1. By statics: read along one plate's weld toe, the stresses across the toe and the shear carry the whole load and its moments about the toe
 *      (1.67 and 0.67 add up to 1, so the extrapolated stress must carry them as the plate does): a web within 3 %, a gusset, whose toe runs
 *      down round the pipe, within 9 %.
 *  P2. Ends, sides and corners: a plate's end is its own row, the last leg and thickness before it is in neither, and nor is the line beside a crossing plate.
 *  P3. The rows: the largest range on the sides and at the ends apart, over the plates' own thickness, signs disregarded or kept; the tab shows them.
 *  P4. Solved again on the coarsest mesh, a web and a gusset give the file's numbers.
 *  P5. The file: every solid solved again has settled, and the figures the page and docs/FATIGUE.md give are the file's. While the screen reads low on either side, it gives no pass.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shoePlateRanges, shoeStationRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { AGAINST_SOLIDS, NOT_READ } from '../src/app/fatigue/not-read.js';
import { solveShoeFe } from '../src/app/shoe/shoe-fe.js';
import { shoeOf } from '../tools/calculix/solid/shoe-plates.mjs';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const close = (got, want, share, what) => assert.ok(Math.abs(got - want) <= share * Math.abs(want), `${what}: ${got}, wanted ${want}`);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const FILE = JSON.parse(read('tools/calculix/solid/shoe-plates.json')); const LOADS = ['W', 'WL', 'WC'];
const row = (name) => FILE.rows.find((r) => r.name === name) ?? assert.fail(`${name} is not in the file`);
const one = { web: row('web 10 0.8 0.8 leg 0.6'), gusset: row('gusset 10 0.8 0.8 leg 0.6') };
const solved = Object.fromEntries(Object.entries(one).map(([kind, r]) => [kind, solveShoeFe(shoeOf(r), { level: 0 })]));

// P1.
for (const [kind, r] of Object.entries(solved)) {
  const shoe = shoeOf(one[kind]); const [{ thickness: t, length }] = shoe.plates; const within = kind === 'web' ? 0.03 : 0.09;
  const lever = shoe.height - shoe.weldLeg; // from the toe at the pipe's top to the base
  const sum = (load, f) => {
    const [a, b] = ['+', '-'].map((face) => r.cases[load].plateToes.filter((x) => x.face === face).sort((p, q) => p.place - q.place));
    const v = a.map((x, i) => [x.place, f((x.across + b[i].across) / 2, (x.across - b[i].across) / 2, (x.shear + b[i].shear) / 2, x.place - length / 2)]);
    return v.slice(1).reduce((s, [at, y], i) => s + ((y + v[i][1]) / 2) * (at - v[i][0]), 0);
  };
  const [inPlane, outOfPlane] = kind === 'web' ? ['WL', 'WC'] : ['WC', 'WL'];
  close(sum('W', (m) => m * t), -1000, within, `P1 ${kind}: W presses the plate`);
  close(sum(inPlane, (m, b, s) => s * t), 1000, within, `P1 ${kind}: the shear is ${inPlane}`);
  close(sum(inPlane, (m, b, s, at) => m * t * at), -1000 * lever, kind === 'web' ? 0.08 : 0.09, `P1 ${kind}: ${inPlane} bends it in its plane`);
  close(sum(outOfPlane, (m, b) => (b * t * t) / 6), -1000 * lever, 0.02, `P1 ${kind}: ${outOfPlane} bends it across its plane`);
}
ok('P1 the stresses read along the toe carry the load, its shear and both moments');

// P2.
{
  const [near] = [solved.web.cases.W.plateToes]; const { length, thickness } = shoeOf(one.web).plates[0]; const clear = shoeOf(one.web).weldLeg + thickness;
  for (const x of near) { const toEnd = Math.min(x.place, length - x.place); assert.equal(x.edge, toEnd < 1e-6 ? 'end' : toEnd > clear ? 'side' : null, `P2 ${x.place} of ${length}`); assert.equal(x.T, thickness); }
  assert.equal(near.filter((x) => x.edge === 'end').length, 4, 'P2 two ends, two faces'); assert.ok(near.some((x) => x.edge === null));
  // A web with a gusset over its middle: each has no reading beside the other, and the web's own ends stay.
  const T = 12; const cross = { outsideDiameter: 252, wall: T, weldLeg: 7.2, height: 180, pad: null, plates: [{ kind: 'web', x: 0, y: 0, length: 200, thickness: 10 }, { kind: 'gusset', x: 0, y: 0, length: 120, thickness: 14 }] };
  const toes = solveShoeFe(cross, { level: 0 }).cases.W.plateToes;
  for (const x of toes) { const other = cross.plates[1 - x.plate].thickness; const off = Math.abs(x.place - cross.plates[x.plate].length / 2); if (off < other / 2 + 7.2 + cross.plates[x.plate].thickness - 1e-9) assert.equal(x.edge, null, `P2 plate ${x.plate}, ${off} from the crossing`); }
  for (const plate of [0, 1]) for (const edge of ['end', 'side', null]) assert.ok(toes.some((x) => x.plate === plate && x.edge === edge), `P2 plate ${plate} ${edge}`);
}
ok('P2 a plate\'s ends, its sides, and nothing beside a corner');

// P3.
{
  const toe = (across, more = {}) => ({ plate: 0, face: '+', place: 0, edge: 'side', T: 10, across, along: 0, shear: 0, ...more });
  const made = { cases: { W: { plateToes: [toe(10), toe(-4, { edge: 'end', plate: 1, T: 8 }), toe(900, { edge: null })] }, WL: { plateToes: [toe(-3), toe(2, { edge: 'end' }), toe(900, { edge: null })] }, WC: { plateToes: [toe(1), toe(0, { edge: 'end' }), toe(900, { edge: null })] } } };
  const rows = shoePlateRanges(made, { W: 2, WL: -1, WC: '3' }); assert.deepEqual(rows.map((r) => [r.id, r.range, r.thickness, r.location]), [['fatigue-plate-side', 26, 10, 'plate 1'], ['fatigue-plate-end', 10, 8, 'plate 2']], 'P3 signs disregarded');
  assert.deepEqual(shoePlateRanges(made, { W: 2, WL: 1, WC: 3 }, { signed: true }).map((r) => r.range), [20, 6], 'P3 signs kept');
  assert.match(rows[0].label, /on the plates, along them/u); assert.match(rows[1].label, /on the plates, at their ends/u);
  const panel = read('src/app/shoe/shoe-fe-panel.js'); assert.match(panel, /const rangesOf = \(\.\.\.args\) => \[\.\.\.shoeStationRanges\(\.\.\.args\), \.\.\.shoePlateRanges\(\.\.\.args\)\];/u); assert.equal(panel.match(/judgedRanges\(run\.results, \(r\) => rangesOf\(r, /gu)?.length, 2, 'P3 the tab reads the plates for a load case and between two');
}
ok('P3 the plates have rows of their own');

// P4.
for (const [kind, r] of Object.entries(solved)) for (const load of LOADS) for (const [side, rows] of [['pipe', shoeStationRanges], ['plate', shoePlateRanges]]) close(Math.max(...rows(r, { [load]: 1 }).map((x) => x.range)), one[kind].app[side][load][0], 1e-6, `P4 ${kind}, ${side}, ${load}`);
ok('P4 a web and a gusset give the file\'s numbers');

// P5.
{
  const again = FILE.rows.filter((r) => r.finer); assert.equal(again.length, 2);
  for (const r of again) for (const by of Object.values(r.finer)) for (const v of Object.values(by)) assert.ok(Math.abs(v) <= 0.03, `P5 ${r.name}: a finer solid moves by ${v}`);
  const S = AGAINST_SOLIDS.shoe; assert.equal(FILE.rows.length, S.models);
  const each = (f) => FILE.rows.flatMap((r) => LOADS.map((l) => f(r, l))); const low = (list) => Math.round(100 * (1 - Math.min(...list))); const high = (list) => Math.round(100 * (Math.max(...list) - 1));
  const ratio = (side) => each((r, l) => r.app[side][l][1] / r.solid[side][l]); const both = each((r, l) => Math.max(r.app.pipe[l][1], r.app.plate[l][1]) / Math.max(r.solid.pipe[l], r.solid.plate[l]));
  assert.deepEqual([low(ratio('pipe')), low(ratio('plate')), low(both), high(both)], [S.pipeLow, S.plateLow, S.low, S.high], 'P5 the figures on the page');
  assert.equal(NOT_READ.shoe.withhold, S.low > 0, 'P5 what reads low gets no pass'); assert.match(NOT_READ.shoe.title, /^No fatigue pass from this screen/u);
  const doc = read('docs/FATIGUE.md'); const three = (f) => LOADS.map((l) => f(l).toFixed(2)).join(' / ');
  for (const r of FILE.rows) { const top = (l) => Math.max(r.solid.pipe[l], r.solid.plate[l]); const cells = [`${r.kind}, ${r.radius}, ${r.length}, ${r.thickness}, ${r.leg}`, ...['pipe', 'plate'].map((side) => three((l) => r.app[side][l][1] / r.solid[side][l])), three((l) => Math.max(r.app.pipe[l][1], r.app.plate[l][1]) / top(l)), three((l) => r.app.pipe[l][1] / top(l))]; assert.ok(doc.includes(`| ${cells.join(' | ')} |`), `P5 the row of ${r.name} in docs/FATIGUE.md`); }
  for (const n of [S.models, S.low]) assert.ok(NOT_READ.shoe.text.includes(String(n)));
}
ok('P5 the page\'s figures are the file\'s, and the screen gives no pass');

console.log(`wrc-shoe-plates-check: ${checks} pass`);
