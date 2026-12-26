/**
 * Decision 25, batch 5c2: the shell FE beside Kellogg (src/app/shoe/shoe-fe-compare.js).
 *  1. Like for like: the FE has Kellogg's walls (the pipe less mill tolerance and corrosion; the pad less its mill
 *     tolerance), the tab's plates, height, pad and weld leg.
 *  2. On the tab's default shoe (one level-0 solve): Kellogg is the tab's own Kellogg with exactly its pressure terms
 *     taken away (P·R/2T along, P·R/T around); SL sits beside the FE hot spot along the pipe and SC beside the one
 *     around it, the larger of the outside and inside; signs disregarded; FE ÷ Kellogg; the change between two meshes;
 *     a thermal case keeps Kellogg's thermal rule; nothing on the tab changes (SHOE-B5-AC3); refusals in plain words.
 *  3. SHOE-B5-AC2: the FE runs on the 10", 24" and 48" standard shoes (carbon steel, with their pads, from the database)
 *     and every FE ÷ Kellogg is held, so a change is seen. What they say is reported in HANDOVER §3.3zz6, unfitted.
 * SHOE_FE_QUICK=1 (the falsifiers) runs parts 1 and 2 only.
 */
import assert from 'node:assert/strict';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, prepareShoeCase, runShoeCase, shoePlates } from '../src/app/shoe/shoe-case.js';
import { kelloggShoeCheck, lessMillTolerance } from '../src/app/shoe/shoe-kellogg.js';
import { shoeFeHotSpots, solveShoeFe } from '../src/app/shoe/shoe-fe.js';
import { SHOE_FE_PAIRS, feShoeFromCase, shoeFeCompareProblems, shoeFeComparison } from '../src/app/shoe/shoe-fe-compare.js';
import { standardShoe } from '../src/app/shoe/shoe-lookup.js';
import { applyStandardShoe } from '../src/app/shoe/shoe-standard.js';

const QUICK = process.env.SHOE_FE_QUICK === '1';
const close = (a, b, what, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);

// 1. Like for like.
const base = normalizeShoeCase(structuredClone(DEFAULT_SHOE_CASE));
const shoe = feShoeFromCase(base);
const tc = base.pipe.wall * (1 - base.pipe.millTolerance.value / 100) - base.pipe.corrosionAllowance;
assert.equal(base.pipe.millTolerance.unit, '%');
close(shoe.wall, tc, 'the FE wall is Kellogg\'s: less mill tolerance and corrosion');
assert.equal(shoe.outsideDiameter, base.pipe.outsideDiameter);
assert.deepEqual(shoe.pad, { length: base.pad.length, width: base.pad.width, thickness: lessMillTolerance(base.pad.thickness, base.pad.millTolerance) }, 'the pad less its mill tolerance');
assert.deepEqual(shoe.plates, shoePlates(base.shoe).map(({ kind, x, y, length, thickness }) => ({ kind, x, y, length, thickness })), 'the tab\'s plates');
assert.equal(shoe.height, base.shoe.height); assert.equal(shoe.weldLeg, base.shoe.weldLeg);
const mm = feShoeFromCase({ ...base, pipe: { ...base.pipe, millTolerance: { value: 0.3, unit: 'mm' } }, pad: { ...base.pad, on: false } });
close(mm.wall, base.pipe.wall - 0.3 - base.pipe.corrosionAllowance, 'a mill tolerance in mm');
assert.equal(mm.pad, null, 'no pad: none in the FE');

// 2. The comparison, on the tab's default shoe.
const c = normalizeShoeCase({ ...structuredClone(base), cases: [
  { name: 'Sustained', kind: 'SUSTAINED', W: 20, WL: 4, WC: 6, pressure: '' },
  { name: 'Thermal', kind: 'THERMAL', W: 20, WL: 4, WC: 6, pressure: '' },
  { name: 'Lift', kind: 'SUSTAINED', W: -20, WL: -4, WC: -6, pressure: '' },
] });
const before = structuredClone(c);
const tabBefore = runShoeCase(c);
const r0 = solveShoeFe(feShoeFromCase(c), { level: 0 });
const cmp = shoeFeComparison(c, r0);
assert.deepEqual(c, before, 'the case is not changed by the comparison');
assert.deepEqual(runShoeCase(c), tabBefore, 'SHOE-B5-AC3: every number on the tab is as it was');
const prepared = prepareShoeCase(c);
const R = c.pipe.outsideDiameter / 2;
const P = c.pressure * 0.1;
cmp.forEach((lc, n) => {
  const tab = tabBefore.cases[n].kellogg;
  const own = kelloggShoeCheck({ ...prepared, outline: prepared.outline, loads: { W: lc.loads.W * 1000, WL: lc.loads.WL * 1000, WC: lc.loads.WC * 1000 }, pressure: 0, allowable: 1, thermal: lc.kind === 'THERMAL' });
  const fe = shoeFeHotSpots(r0, lc.loads);
  assert.equal(lc.rows.length, 4, `${lc.name}: SL and SC at the shoe and at the pad's edge`);
  for (const row of lc.rows) {
    const tp = tab.places.find((p) => p.id === row.place);
    const pressure = row.stress === 'SL' ? (P * R) / (2 * tp.T) : (P * R) / tp.T;
    close(row.kellogg, tp[row.stress] - pressure, `${lc.name} ${row.label}: the tab's Kellogg less exactly its pressure term`);
    close(row.kellogg, own.places.find((p) => p.id === row.place)[row.stress], `${lc.name} ${row.label}: Kellogg with no pressure`);
    const pair = SHOE_FE_PAIRS.find((x) => x.kellogg === row.stress);
    assert.equal(pair.fe, row.stress === 'SL' ? 'along' : 'around', 'SL beside along the pipe, SC beside around it (Kellogg 3810 pp. 1–2)');
    const at = fe.places[row.place === 'SHOE' ? 'shoe' : 'padEdge'];
    const o = at[`${pair.fe}Outside`].value;
    const i = at[`${pair.fe}Inside`].value;
    close(row.fe, Math.max(o, i), `${lc.name} ${row.label}: the larger surface`);
    assert.equal(row.surface, o >= i ? 'outside' : 'inside');
    close(row.ratio, row.fe / row.kellogg, `${lc.name} ${row.label}: FE ÷ Kellogg`);
    assert.equal(row.change, null, 'one mesh: no change');
  }
});
const sl = (name, label) => cmp.find((x) => x.name === name).rows.find((r) => r.label === label);
for (const row of cmp[0].rows) {
  close(sl('Lift', row.label).fe, row.fe, `signs disregarded: ${row.label} (FE)`);
  close(sl('Lift', row.label).kellogg, row.kellogg, `signs disregarded: ${row.label} (Kellogg)`);
}
assert.ok(sl('Thermal', "At the shoe, SC, around the pipe").kellogg < sl('Sustained', "At the shoe, SC, around the pipe").kellogg, 'a thermal case keeps Kellogg\'s thermal rule (fC without the 1.5)');
close(sl('Thermal', "At the shoe, SC, around the pipe").fe, sl('Sustained', "At the shoe, SC, around the pipe").fe, 'the FE is the same for the same loads');
// Two meshes: the later one shown, with its change.
const doubled = structuredClone(r0);
for (const name of ['W', 'WL', 'WC']) for (const st of doubled.cases[name].stations) for (const sf of ['out', 'in']) for (const k of ['x', 'h', 'xh']) st[sf].local[k] *= 2;
const two = shoeFeComparison(c, [r0, doubled]);
for (const row of two[0].rows) { close(row.fe, 2 * sl('Sustained', row.label).fe, `two meshes: the last shown (${row.label})`); close(row.change, 0.5, `and its change (${row.label})`); }
// Refusals.
assert.deepEqual(shoeFeCompareProblems(c), []);
assert.deepEqual(shoeFeCompareProblems({ ...c, pipe: { ...c.pipe, millTolerance: { value: -5, unit: '%' } } }), ['The pipe mill tolerance must be 0 or more.'], 'the tab\'s own problem first (the FE alone would take a thicker wall)');
assert.match(shoeFeCompareProblems({ ...c, shoe: { ...c.shoe, gussetLength: 400 } }).join(' '), /./u, 'a shoe the FE cannot take is refused in words');

// 3. SHOE-B5-AC2: the 10", 24" and 48" standard shoes. The 48" one, with webs off the pipe's middle, was 0.494256, 1.31883, 1.14646 and 0.925287 until 2026-12-26, with
// those webs joined to its gussets at the foot only (shoe-fe-check.mjs 1b).
const HELD = {"10 SHOE SL":1.300654,"10 SHOE SC":0.562748,"10 PAD_EDGE SL":1.925919,"10 PAD_EDGE SC":0.997153,"24 SHOE SL":0.972158,"24 SHOE SC":1.537509,"24 PAD_EDGE SL":1.777389,"24 PAD_EDGE SC":0.995912,"48 SHOE SL":0.490296,"48 SHOE SC":1.302765,"48 PAD_EDGE SL":1.131134,"48 PAD_EDGE SC":0.917006};
let benchmarks = '';
if (!QUICK) {
  const now = {};
  for (const nps of [10, 24, 48]) {
    const s = normalizeShoeCase(applyStandardShoe(DEFAULT_SHOE_CASE, standardShoe({ table: 'localStress', cls: 'CS', nps, pad: true, pressure: 19.6, tempC: 300 })));
    const r = solveShoeFe(feShoeFromCase(s), { level: 0 });
    for (const e of Object.values(r.cases)) assert.ok(Math.max(...e.equilibrium.force.map(Math.abs)) < 1e-5, `${nps}": in equilibrium`);
    const row = shoeFeComparison(s, r)[0];
    for (const x of row.rows) now[`${nps} ${x.place} ${x.stress}`] = Number(x.ratio.toFixed(6));
  }
  assert.deepEqual(now, HELD, 'the benchmark shoes\' FE ÷ Kellogg are the held ones');
  benchmarks = `; the 10", 24" and 48" standard shoes run, FE ÷ Kellogg ${Math.min(...Object.values(now)).toFixed(2)}–${Math.max(...Object.values(now)).toFixed(2)}, held`;
}
console.log(`PASS shoe-fe-compare${QUICK ? ' (quick)' : ''}: the FE has Kellogg's walls and the tab's shoe; Kellogg less exactly its pressure terms; SL beside along, SC beside around, the larger surface, signs disregarded, the change between meshes; the tab unchanged${benchmarks}`);
