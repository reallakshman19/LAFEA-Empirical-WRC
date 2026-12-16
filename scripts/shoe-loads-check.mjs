/**
 * Decision 25, batch 3c (SHOE-B3-AC5, SHOE-B3-AC6): pasting loads into a shoe, and its allowable loads.
 *
 *  1. The paste reads the shoe's own columns (W WL WC) and global ones (Fx Fy Fz, sizes along the axes chosen),
 *     units in headers (N, kN, lbf, kip) or chosen with the paste, kinds from a Type column or a CAESAR II tag, and
 *     a case's own pressure; every row lands in kN.
 *  2. Problems are named and nothing is applied: no Case column, mixed axes, a missing load column, a blank or
 *     non-number, an unknown kind or unit, a repeated name, the same axis twice.
 *  3. Merge updates by name (case ignored) and keeps what the table leaves out; Replace makes the table the list; the
 *     input is never changed.
 *  4. The limits are exact: at the factor the worst ratio is 1 (to 1e-9) and a hair more fails; each load's largest
 *     size gives ratio 1 with the others as they are; a negative load counts by its size; a case with no loads has no
 *     factor; a pressure that fails alone gives PRESSURE_FAILS; others that fail give OTHERS_FAIL; a factor under 1
 *     for a failing case.
 */
import assert from 'node:assert/strict';
import { DEFAULT_SHOE_CASE, checkLoadCase, normalizeShoeCase, prepareShoeCase } from '../src/app/shoe/shoe-case.js';
import { PASTE_FORCE_UNITS, parseShoeLoads, planShoePaste, shoePasteSummary } from '../src/app/shoe/shoe-loads.js';
import { shoeLimits } from '../src/app/shoe/shoe-limits.js';
import { shoeWeldCheck } from '../src/app/shoe/shoe-weld.js';
import { shoePreset } from '../src/app/shoe/shoe-model.js';

const close = (a, b, what, rel = 1e-12) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
const clone = (v) => JSON.parse(JSON.stringify(v));

// 1. Reading.
{
  const own = parseShoeLoads('Case\tType\tW\tWL\tWC\tP (bar)\nOp\tEXP\t20\t6\t4\t\nTest\thydrotest\t30\t0\t0\t15');
  assert.deepEqual(own.problems, []); assert.equal(own.axes, 'SHOE');
  assert.deepEqual(own.rows.map((r) => [r.name, r.kind, r.W, r.WL, r.WC, r.pressure]), [['Op', 'THERMAL', 20, 6, 4, undefined], ['Test', 'HYDROTEST', 30, 0, 0, 15]]);
  const glob = parseShoeLoads('Case;Fx (N);Fy (lbf);Fz\nL1 (SUS);-1000;-4500;2', { forceUnit: 'kip', vertical: 'Y', pipeAxis: 'Z' });
  assert.deepEqual(glob.problems, []); assert.equal(glob.axes, 'GLOBAL');
  const r = glob.rows[0];
  assert.equal(r.kind, 'SUSTAINED', 'a CAESAR II tag sets the kind');
  close(r.W, 4500 * PASTE_FORCE_UNITS.lbf, 'W: the size of Fy (vertical) in lbf → kN');
  close(r.WL, 2 * PASTE_FORCE_UNITS.kip, 'WL: Fz (along the pipe), in the unit chosen (kip)');
  close(r.WC, 1, 'WC: |Fx| (the other axis), N → kN');
  const spaces = parseShoeLoads('case w wl wc\nA 1 2 3', { forceUnit: 'N' });
  assert.deepEqual([spaces.rows[0].W, spaces.rows[0].WL, spaces.rows[0].WC], [0.001, 0.002, 0.003]);
  assert.deepEqual(parseShoeLoads('').rows, []);
  assert.equal(parseShoeLoads('Case,W,WL,WC\nWind,1,2,3').rows[0].WC, 3, 'commas split cells');
  assert.match(parseShoeLoads('Case,W,WL,WC\n"Wind, east",1,2,3').problems.join(' '), /5 cells, but the header row has 4/u, 'a comma inside a name is reported, not misread');
}
// 2. Problems.
{
  const p = (text, opts) => parseShoeLoads(text, opts).problems.join(' ');
  assert.match(p('W\tWL\tWC\n1\t2\t3'), /no Case column/u);
  assert.match(p('Case\tW\tFx\tWL\tWC\nA\t1\t1\t2\t3'), /mixes the shoe's loads/u);
  assert.match(p('Case\tW\tWL\nA\t1\t2'), /no WC column/u);
  assert.match(p('Case\tW\tWL\tWC\nA\t1\t\t3'), /WL is blank/u);
  assert.match(p('Case\tW\tWL\tWC\nA\t1\tx\t3'), /WL is "x"/u);
  assert.match(p('Case\tType\tW\tWL\tWC\nA\tseismic\t1\t2\t3'), /"seismic" is not a kind/u);
  assert.match(p('Case\tW (tonnes)\tWL\tWC\nA\t1\t2\t3'), /"tonnes" is not a force unit/u);
  assert.match(p('Case\tW\tWL\tWC\nA\t1\t2\t3\na\t1\t2\t3'), /also on line 2/u);
  assert.match(p('Case\tFx\tFy\tFz\nA\t1\t2\t3', { vertical: 'X', pipeAxis: 'X' }), /two different axes/u);
  assert.match(p('Case\tWeight\tWL\tWC\nA\t1\t2\t3'), /"Weight" is not a column/u);
  assert.match(p('Case\tW\tWL\tWC\tP (psi)\nA\t1\t2\t3\t4'), /pressure in bar/u);
  assert.match(planShoePaste([], parseShoeLoads('Case\tW\tWL\tWC')).problems.join(' '), /at least one load case/u);
  const bad = planShoePaste([{ name: 'x' }], parseShoeLoads('Case\tW\tWL\nA\t1\t2'));
  assert.equal(bad.cases, null, 'nothing is applied while there is a problem');
}
// 3. Merge and replace.
{
  const cases = clone(normalizeShoeCase(DEFAULT_SHOE_CASE).cases);
  cases[1].pressure = 12;
  const before = JSON.stringify(cases);
  const parsed = parseShoeLoads('Case\tW\tWL\tWC\nthermal\t50\t10\t5\nNew one\t1\t2\t3');
  const merged = planShoePaste(cases, parsed, { mode: 'MERGE' });
  assert.equal(JSON.stringify(cases), before, 'the input is never changed');
  assert.equal(merged.cases.length, 4);
  assert.deepEqual(merged.cases[1], { name: 'thermal', kind: 'THERMAL', W: 50, WL: 10, WC: 5, pressure: 12 }, 'updated by name: kind and pressure kept');
  assert.deepEqual(merged.cases[3], { name: 'New one', kind: 'SUSTAINED', W: 1, WL: 2, WC: 3, pressure: '' });
  assert.deepEqual(merged.changes.map((c) => c.action), ['update', 'add']);
  assert.equal(shoePasteSummary(merged.changes, 'MERGE'), '1 load case updated, 1 added.');
  const replaced = planShoePaste(cases, parsed, { mode: 'REPLACE' });
  assert.deepEqual(replaced.cases.map((c) => c.name), ['thermal', 'New one']);
  assert.equal(replaced.cases[0].pressure, '', 'replace keeps nothing of the old list');
}
// 4. Limits.
{
  const c = normalizeShoeCase({ ...clone(DEFAULT_SHOE_CASE), cases: [
    { name: 'Light', kind: 'SUSTAINED', W: 10, WL: 2, WC: 1, pressure: '' },
    { name: 'Heavy', kind: 'OCCASIONAL', W: 60, WL: 40, WC: 30, pressure: '' },
    { name: 'Reversed', kind: 'SUSTAINED', W: -10, WL: -2, WC: -1, pressure: '' },
    { name: 'None', kind: 'SUSTAINED', W: 0, WL: 0, WC: 0, pressure: '' },
  ] });
  const prepared = prepareShoeCase(c);
  const ratio = (lc) => checkLoadCase(prepared, lc, { wrc: false }).worst.ratio;
  const r = shoeLimits(c);
  assert.equal(r.ok, true);
  const [light, heavy, reversed, none] = r.cases;
  for (const [x, lc] of [[light, c.cases[0]], [heavy, c.cases[1]]]) {
    assert.equal(x.status, 'OK');
    const at = (k) => ratio({ ...lc, W: lc.W * k, WL: lc.WL * k, WC: lc.WC * k });
    close(at(x.factor), 1, `${lc.name}: the worst ratio is 1 at the factor`, 1e-9);
    assert.ok(at(x.factor) <= 1, `${lc.name}: the factor itself passes (it is on the passing side)`);
    assert.ok(at(x.factor * (1 + 1e-7)) > 1, `${lc.name}: a hair more fails`);
    for (const key of ['W', 'WL', 'WC']) {
      const l = x.limits[key];
      if (l.status === 'OTHERS_FAIL') {
        assert.ok(ratio({ ...lc, [key]: 0 }) > 1, `${lc.name}: OTHERS_FAIL for ${key} only when the others fail with no ${key}`);
        continue;
      }
      assert.equal(l.status, 'OK', `${lc.name} ${key}`);
      close(ratio({ ...lc, [key]: l.value }), 1, `${lc.name}: the largest ${key} gives ratio 1`, 1e-9);
      assert.ok(ratio({ ...lc, [key]: l.value }) <= 1, `${lc.name}: the largest ${key} itself passes`);
      assert.ok(ratio({ ...lc, [key]: l.value * (1 + 1e-7) }) > 1, `${lc.name}: a hair more ${key} fails`);
    }
  }
  assert.ok(light.factor > 1 && heavy.factor < 1, 'a passing case has a factor over 1, a failing one under 1');
  assert.ok(Object.values(light.limits).every((l) => l.status === 'OK'), 'a light case has every limit');
  assert.equal(checkLoadCase(prepared, c.cases[1], { wrc: false }).pass, false);
  close(reversed.factor, light.factor, 'a reversed load counts by its size', 1e-9);
  const plates = shoePreset('E', { webLength: 300, gussetLength: 120 });
  const weldOf = (loads) => shoeWeldCheck({ plates, weldLeg: 6, height: 200, loads, allowable: 100 });
  const up = weldOf({ W: 9000, WL: 3000, WC: 2000 }); const down = weldOf({ W: -9000, WL: -3000, WC: -2000 });
  for (const part of ['weld', 'section']) for (const k of ['longitudinal', 'circumferential', 'SA', 'maxWL', 'maxWC']) close(down[part][k], up[part][k], `uplift: the ${part} ${k} is the same as for the same push`);
  assert.equal(none.status, 'NO_LOADS'); assert.equal(none.factor, null);
  assert.equal(none.limits.W.status, 'OK', 'a case with no loads still has a largest W');

  const highP = shoeLimits({ ...c, pressure: 600 });
  assert.ok(highP.cases.every((x) => x.status === 'PRESSURE_FAILS'), 'the pressure alone fails');
  const others = shoeLimits({ ...c, cases: [{ name: 'Big WL', kind: 'SUSTAINED', W: 1, WL: 500, WC: 0, pressure: '' }] });
  assert.equal(others.cases[0].limits.W.status, 'OTHERS_FAIL', 'with WL as it is, no W passes');
  assert.equal(others.cases[0].limits.WL.status, 'OK');
  const strong = shoeLimits({ ...c, materials: { Sc: 1e9, Sh: 1e9, shoeS: 1e9 }, cases: [c.cases[0]] });
  assert.equal(strong.cases[0].status, 'NO_LIMIT');
  assert.match(String(shoeLimits({ ...c, pipe: { ...c.pipe, wall: 0 } }).problems), /pipe wall/u);
}
console.log('PASS shoe-loads: the paste reads shoe and global columns, units, kinds and pressures, names every problem, merges or replaces without changing its input; the limits are exact (ratio 1 at the factor and at each largest load), sizes for reversed loads, and every status');
