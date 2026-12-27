/**
 * Lengths typed in metres on the external pressure tab (docs/EXTERNAL-PRESSURE.md, "Lengths in metres"; the owner, 2026-12-27).
 *
 *  N1. the ring spacing: warned about in metres for every pipe in the tables, and for none of the closely framed hulls and cylinders found.
 *  N2. the corrosion allowance, the head's radius and the stays' spacings: warned about in metres, not at the nearest real sizes.
 *  N3. the cone: each of its twelve lengths.
 *  N4. over altered cases, no length in metres that raises an allowable or turns a fail into a pass goes without a warning, and no case as it was gets one.
 *  N5. the record has the warnings beside the part they are about; the results are those of the numbers as typed.
 */
import assert from 'node:assert/strict';
import { runConeJunction } from '../src/app/extpressure/cone-junction-case.js';
import { normalizeExtPressureCase, runExtPressureCase } from '../src/app/extpressure/extpressure-case.js';
import { buildExtPressureRecordHtml } from '../src/app/extpressure/extpressure-record.js';
import { CLOSE_RINGS, THICK_HEAD_RATIO, closeRingsWarning, metresWarnings } from '../src/app/extpressure/metres-check.js';
import { runStayedPlate } from '../src/app/extpressure/stayed-plate-case.js';
import { runUg28Case } from '../src/app/extpressure/ug28-case.js';
import { TABLE_G_ROWS } from '../src/app/extpressure/ug28.js';
import { THIN_HEAD_RATIO } from '../src/app/ui-kit/possible-size.js';
import { PIPE_DIMENSIONS } from '../src/data/pipe-dimensions.js';

const ok = (name) => console.log(`  ok   ${name}`);
const start = normalizeExtPressureCase({});
/** A copy of the case with some of its values changed: { 'rings.spacing': 3 }. */
const set = (c, values) => { const next = structuredClone(c); for (const [path, value] of Object.entries(values)) { const [part, key] = path.split('.'); next[part][key] = value; } return next; };
const all = (c) => Object.values(metresWarnings(c)).flat();
const CS2 = { 'ug28.chart': 'CS-2' };

{
  assert.deepEqual(metresWarnings(start), { pipe: [], head: [], stays: [], cone: [] }, 'N1 the start as it is');
  assert.deepEqual(metresWarnings(set(start, { 'rings.spacing': 3 })).pipe, ['Check the length between the rings: 3 mm is less than a twentieth of the outside diameter, 610 mm. Was it typed in metres?']);
  assert.equal(runUg28Case(set(start, { ...CS2, 'rings.spacing': 3 })).shell.Pa.toFixed(3), '1.470', 'N1 what it warns about: 0.254 MPa read as 1.470');
  // The chart's own range: from a twentieth to fifty diameters, a thousandfold, so any length on it is caught in metres.
  assert.equal(CLOSE_RINGS.diameters * 1000, 50); assert.ok(TABLE_G_ROWS.length > 0);
  // Outside diameter, shell and frame spacing, mm. Hulls and test cylinders of a TU Delft thesis (Table A-1, mean diameter); the closest frames, thickest plate and
  // largest hull of each of seven design ranges (Oh and Koo, 2018); a test cylinder of an ANSYS example.
  const FRAMED = [[6026, 26, 650], [6228, 27, 625], [8436, 36, 800], [5622, 22, 360], [7028, 27, 450], [5626, 26, 600], [7032, 32, 750], [3098, 18, 375], [222.8, 2.7, 40], [243, 3, 50], [5080, 25.4, 762], [5400, 25, 730],
    [10000, 43, 705], [7800, 31, 525], [9000, 40, 660], [12500, 53, 850], [7600, 29, 505], [6200, 27, 440], [6800, 25, 405], [711.4, 1.034, 95.3]];
  for (const [D, t, L] of FRAMED) { assert.equal(closeRingsWarning('spacing', L, D, t), '', `N1 real: ${L} on ${D} by ${t}`); assert.notEqual(closeRingsWarning('spacing', L / 1000, D, t), '', `N1 in metres: ${L} on ${D}`); }
  assert.deepEqual([Math.min(...FRAMED.map(([D, , L]) => L / D)).toFixed(3), Math.min(...FRAMED.map(([, t, L]) => L / t)).toFixed(1)], ['0.060', '14.8'], 'N1 the nearest real ones, as the words say');
  let n = 0;
  for (const { sizes } of Object.values(PIPE_DIMENSIONS)) for (const [nps, , D, walls] of sizes) for (const [, t] of walls) for (const L of [D, 10 * D, 49.9 * D, 0.999 * Math.min(250 * D, 5000 * t)]) {
    n += 1; assert.notEqual(closeRingsWarning('spacing', L / 1000, D, t), '', `N1 NPS ${nps}, ${t}: ${L} in metres`); assert.equal(closeRingsWarning('spacing', L, D, t), '', `N1 NPS ${nps}, ${t}: ${L}`);
  }
  assert.match(closeRingsWarning('spacing', 12, 60.3, 3.91), /^Check the spacing: 12 mm is less than five walls of 3\.91 mm\./u, 'N1 12 m of NPS 2, past the chart');
  assert.equal(closeRingsWarning('spacing', 200, 610, 59.54), '', 'N1 a short, thick spool is not five walls long, and is real');
  for (const [L, D, t] of [['', 610, 6], [3, '', 6], [0, 610, 6], [-3, 610, 6]]) assert.equal(closeRingsWarning('spacing', L, D, t), '', 'N1 a blank or a zero is the check\'s to ask about');
  ok(`N1 the ring spacing in metres is warned about (${n} on the tables' pipes), and none of ${FRAMED.length} closely framed cylinders`);
}

{
  const ca = (v, wall = 6.35) => metresWarnings(set(start, { 'pipe.corrosionAllowance': v, 'pipe.wall': wall })).pipe;
  assert.deepEqual(ca(0.0015), ['Check the corrosion allowance: 0.0015 mm is less than a thousandth of the wall, 6.35 mm. Was it typed in metres?']);
  for (const v of [0, '', 0.5, 1, 3, 6]) assert.deepEqual(ca(v), [], `N2 ${v} mm`);
  assert.deepEqual(ca(0.5, 60), [], 'N2 half a millimetre on 60'); for (const v of [0.5, 1, 1.5, 3, 6.3]) assert.equal(ca(v / 1000).length, 1, `N2 ${v} in metres`);
  const head = (headRo, headT) => metresWarnings(set(start, { 'ug28.headRo': headRo, 'ug28.headT': headT })).head;
  assert.deepEqual(head(0.44845, 5), ['Check the head\'s outside radius: 0.4485 mm is less than three of its walls, 5 mm each. Was it typed in metres?']);
  assert.equal(THICK_HEAD_RATIO * 1000, THIN_HEAD_RATIO, 'N2 the two sides of one range');
  for (const [Ro, t] of [[448.45, 5], [77.3125, 2.8125], [72.625, 0.5], [300, 99], [3000, 1.01]]) { assert.deepEqual(head(Ro, t), [], `N2 ${Ro} by ${t}`); assert.equal(head(Ro / 1000, t).length, 1, `N2 ${Ro} by ${t} in metres`); }
  assert.deepEqual([head('', 5), head(448, '')], [[], []]);
  const stays = (values) => metresWarnings(set(start, Object.fromEntries(Object.entries(values).map(([key, v]) => [`stays.${key}`, v])))).stays;
  assert.deepEqual(stays({ p: 0.1524, h: 0.1524, v: 0.1524 }).map((s) => s.split(':')[0]), ['Check the maximum pitch', 'Check the spacing one way', 'Check the spacing the other way']);
  assert.match(stays({ p: 0.1524 })[0], /0\.1524 mm is less than the stay's own diameter, 12\.7 mm/u); assert.match(stays({ p: 0.1524, h: 0.1524, v: 0.1524, d: 0.0127 })[0], /less than a tenth of the plate's wall, 4\.166 mm/u, 'N2 the stay in metres as well');
  assert.deepEqual(stays({ p: 13, h: 13, v: 13 }), [], 'N2 stays that nearly touch'); assert.deepEqual(stays({ t: 200, d: 19, p: 25, h: 25, v: 25 }), [], 'N2 tubes that stay a thick tubesheet'); assert.deepEqual(stays({ t: 0.0042 }), [], 'N2 a wall in metres fails its check');
  ok('N2 the corrosion allowance, the head\'s radius and the stays\' spacings');
}

const CONE = ['DL', 'Ds', 'Lc', 'tc', 'tsL', 'tsS', 'LL', 'Ls', 'tL', 'trL', 'tS', 'trS'];
{
  const whole = set(start, { 'cone.tL': 20, 'cone.trL': 22 }); assert.deepEqual(all(whole), [], 'N3 the example with its optional walls');
  const names = CONE.map((key) => { const said = metresWarnings(set(whole, { [`cone.${key}`]: whole.cone[key] / 1000 })).cone; assert.equal(said.length, 1, `N3 ${key}`); return said[0].slice(10).split(':')[0]; });
  assert.equal(new Set(names).size, CONE.length, 'N3 each by its own name');
  assert.deepEqual(metresWarnings(set(whole, { 'cone.tL': 0, 'cone.trL': '' })).cone, [], 'N3 a zero or a blank required wall');
  assert.equal(metresWarnings(set(whole, { 'cone.DL': whole.cone.DL / 1000, 'cone.Ds': whole.cone.Ds / 1000 })).cone.length, 2, 'N3 both diameters, which the check does not refuse');
  // A wall at a hundredth of the one used holds under a hundred-thousandth of its pressure (Donnell, on the starting pipe).
  const buckles = (wall) => runExtPressureCase(set(start, { 'pipe.wall': wall, 'pipe.millTolerance': 0 })).donnell.p; assert.ok(buckles(0.0635) < buckles(6.35) / 1e5);
  ok(`N3 the cone's ${CONE.length} lengths`);
}

{
  let seed = 11; const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const between = (a, b) => a * (b / a) ** random(); const pick = (list) => list[Math.floor(random() * list.length)];
  const PATHS = ['pipe.corrosionAllowance', 'rings.spacing', 'ug28.headRo', 'stays.p', 'stays.h', 'stays.v', ...CONE.map((key) => `cone.${key}`)];
  // What each check lets through: a higher allowable, or a pass.
  const read = (c) => { const u = runUg28Case(c); const s = runStayedPlate(c); const k = runConeJunction(c); return { Pa: u.shell?.Pa, head: u.head?.Pa, plate: s.plateOk, stay: s.stayOk, ...(k.ok ? { areaL: k.large.areaOk && k.large.areaKnown, areaS: k.small.areaOk && k.small.areaKnown, ringL: k.large.okIp === true, ringS: k.small.okIp === true } : {}) }; };
  const looser = (a, b) => Object.keys(a).filter((key) => (typeof a[key] === 'number' ? b[key] > a[key] * (1 + 1e-9) : a[key] === false && b[key] === true));
  const found = {};
  for (let i = 0; i < 500; i += 1) {
    const D = pick([60.3, 114.3, 219.1, 323.8, 610, 1200, 3000]); const t = D / between(12, 200); const Ro = D * between(0.5, 1); const d = between(8, 40); const p = d * between(4, 30);
    const DL = between(600, 6000); const Ds = DL * between(0.2, 0.85); const alphaDeg = between(10, 58); const tsL = DL / between(60, 300); const tsS = Ds / between(60, 300);
    const c = set(start, { ...CS2, 'pipe.outsideDiameter': D, 'pipe.wall': t, 'pipe.corrosionAllowance': pick([0.1, 0.2, 0.3]) * t, 'rings.spacing': D * between(0.3, 30), 'ug28.headRo': Ro, 'ug28.headT': Ro / between(20, 500),
      'stays.t': between(3, 30), 'stays.P': between(0.05, 2), 'stays.d': d, 'stays.p': p, 'stays.h': p, 'stays.v': p * pick([1, 0.7]),
      'cone.DL': DL, 'cone.Ds': Ds, 'cone.alphaDeg': alphaDeg, 'cone.Lc': (DL - Ds) / 2 / Math.sin((alphaDeg * Math.PI) / 180), 'cone.P': between(0.05, 1), 'cone.tc': tsL, 'cone.tsL': tsL, 'cone.tsS': tsS, 'cone.LL': DL * between(0.2, 3), 'cone.Ls': Ds * between(0.2, 3),
      'cone.f1': 0, 'cone.f2': 0, 'cone.tL': tsL * between(0.4, 0.95), 'cone.trL': tsL * between(0.4, 0.95), 'cone.tS': tsS * between(0.4, 0.95), 'cone.trS': tsL * between(0.4, 0.95), 'cone.temperature': 200, 'cone.IpL': between(1e5, 1e9), 'cone.IpS': between(1e4, 1e8) });
    assert.deepEqual(all(c), [], 'N4 a case as it is'); const as = read(c);
    for (const path of PATHS) {
      const [part, key] = path.split('.'); const wrong = set(c, { [path]: c[part][key] / 1000 }); const said = all(wrong);
      assert.equal(said.length, 1, `N4 ${path} in metres`); if (looser(as, read(wrong)).length) found[path] = (found[path] ?? 0) + 1;
    }
    // The other lengths on the tab stop or fail their check in metres, so they are not warned about here.
    for (const path of ['pipe.outsideDiameter', 'pipe.wall', 'ug28.headT', 'stays.t', 'stays.d']) { const [part, key] = path.split('.'); assert.deepEqual(looser(as, read(set(c, { [path]: c[part][key] / 1000 }))), [], `N4 ${path} lets nothing through`); }
  }
  for (const path of ['pipe.corrosionAllowance', 'rings.spacing', 'ug28.headRo', 'stays.p', 'stays.h', 'stays.v', 'cone.Ds', 'cone.LL', 'cone.Ls', 'cone.tL', 'cone.trL', 'cone.tS', 'cone.trS']) assert.ok(found[path] > 0, `N4 ${path} does let something through`);
  ok(`N4 no length in metres lets something through without a warning (${Object.keys(found).length} of ${PATHS.length} did)`);
}

{
  const record = (c) => buildExtPressureRecordHtml(c, { generatedAt: new Date(0) });
  const wrong = set(start, { ...CS2, 'pipe.corrosionAllowance': 0.0015, 'rings.spacing': 3, 'ug28.headRo': 0.44845, 'ug28.headT': 5, 'stays.p': 0.1524, 'cone.Ds': 1.28905 });
  const html = record(wrong);
  assert.match(html, /<p class="fail" data-role="record-pipe-metres"><strong>Check the length between the rings: 3 mm.*<br>Check the corrosion allowance: 0\.0015 mm.*<\/strong> The results here are for the numbers as typed\.<\/p>/u);
  for (const [part, words] of [['head', 'Check the head&#39;s outside radius'], ['stays', 'Check the maximum pitch'], ['cone', 'Check the small end&#39;s outside diameter']]) assert.ok(html.includes(`data-role="record-${part}-metres"><strong>${words}`), `N5 ${part}`);
  assert.ok(html.indexOf('record-head-metres') > html.indexOf('The head or sphere</h3>') && html.indexOf('record-stays-metres') > html.indexOf('4. Stayed flat plate') && html.indexOf('record-cone-metres') > html.indexOf('5. Cone-to-cylinder junction'), 'N5 each beside its part');
  assert.doesNotMatch(record(set(start, { ...CS2, 'ug28.headRo': 448.45, 'ug28.headT': 5, 'stays.p': 150, 'cone.k': 1.5 })), /-metres/u);
  assert.match(record(set(start, { 'rings.spacing': 3, 'pipe.wall': '' })), /data-role="record-pipe-metres"><strong>Check the length between the rings: 3 mm[^<]*<\/strong><\/p>/u, 'N5 no results to speak of');
  assert.equal(runExtPressureCase(wrong).ok, true, 'N5 nothing is refused'); assert.equal(runUg28Case(wrong).shell.lOverDo, 3 / 610, 'N5 calculated as typed');
  ok('N5 the record has them, and the results are as typed');
}
console.log('wrc-ext-pressure-lengths: 5 checks passed');
