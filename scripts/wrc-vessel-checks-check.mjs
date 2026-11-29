/**
 * Canvas step A4: spacing and range checks on the vessel layout (src/app/wrc/vessel-checks.js).
 *
 * Checks:
 *  1. The limit is 2.5·√(Rm·T) from the calculator's own Rm and corroded T (owner decision 9).
 *  2. Edge gaps by hand: two circles, a circle and a rectangle, two rectangles, across the 0°/360° cut and
 *     the short way round; a pad is the footprint when fitted; touching and overlapping are a gap of 0.
 *  3. The worked vessel: gaps by hand, nothing too close; N2 moved next to L1 is too close to it, both flagged,
 *     each other's nearest.
 *  4. Range: an attachment the calculator refuses is flagged 'bad' with the calculator's reason, once.
 *  5. An attachment with no position along is not spacing-checked, and says so.
 *  6. Messages and the report sentence: SI and US, names escaped in HTML; nothing listed for one attachment.
 *  7. The view: flags colour the unrolled view and are named for screen readers. Checks never change the
 *     cases or the WRC 537 results.
 */
import assert from 'node:assert/strict';
import {
  SPACING_FACTOR, edgeGap, footprint, gapLabel, spacingLimit, spacingSentence, vesselChecks, vesselMessages,
} from '../src/app/wrc/vessel-checks.js';
import { buildUnrolledHtml } from '../src/app/wrc/vessel-unrolled.js';
import { EXAMPLE_VESSELS, caseFor, checkVessel, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { calculateWrc537Cases, deriveWrcGeometry } from '../src/app/wrc/wrc-calc.js';
import { UNIT_SYSTEMS, convertCaseUnits } from '../src/app/wrc/wrc-units.js';

let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

const worked = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const casesOf = (v) => v.attachments.map((_, i) => caseFor(v, i));
const moved = (v, i, patch) => ({ ...v, attachments: v.attachments.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
const Rm = 744; // (1500 − 12) / 2
const limit = 2.5 * Math.sqrt(744 * 12);

// 1. The limit.
ok(() => {
  assert.equal(SPACING_FACTOR, 2.5);
  const rule = spacingLimit(casesOf(worked)[0]);
  assert.equal(rule.Rm, deriveWrcGeometry(casesOf(worked)[0]).Rm);
  near(rule.limit, limit, 1e-9, '2.5·√(744·12)');
  near(rule.limit, 236.22, 0.01, 'about 236 mm');
  const corroded = spacingLimit({ ...casesOf(worked)[0], corrosionAllowance: 3 });
  near(corroded.limit, 2.5 * Math.sqrt(((1500 - 9) / 2) * 9), 1e-9, 'corroded wall: T = 9, Rm = 745.5');
  assert.equal(spacingLimit({ ...casesOf(worked)[0], shellThickness: '' }), null, 'no shell, no rule');
}, 'the limit is 2.5·√(Rm·T) on the corroded wall');

// 2. Edge gaps by hand.
ok(() => {
  const circle = (x, angle, d) => ({ x, angle, hx: 0, hs: 0, r: d / 2 });
  const rect = (x, angle, along, around) => ({ x, angle, hx: along / 2, hs: around / 2, r: 0 });
  near(edgeGap(circle(1000, 0, 200), circle(1500, 0, 100), Rm), 500 - 150, 1e-9, 'two circles along');
  const ds = (30 * Math.PI / 180) * Rm;
  near(edgeGap(circle(1000, 0, 200), circle(1000, 30, 100), Rm), ds - 150, 1e-9, 'two circles around, on the mean radius');
  near(edgeGap(circle(1000, 350, 200), circle(1000, 20, 100), Rm), ds - 150, 1e-9, 'across 0°: the short way round');
  near(edgeGap(circle(1000, 10, 200), circle(1000, 200, 100), Rm), (170 * Math.PI / 180) * Rm - 150, 1e-9, '190° apart is 170° the other way');
  near(edgeGap(rect(1000, 0, 200, 100), rect(1400, 0, 100, 100), Rm), 400 - 150, 1e-9, 'two rectangles along');
  near(edgeGap(rect(1000, 0, 200, 100), rect(1400, 30, 100, 100), Rm), Math.hypot(250, ds - 100), 1e-9, 'two rectangles corner to corner');
  near(edgeGap(rect(1000, 0, 200, 100), circle(1300, 30, 100), Rm), Math.hypot(200, ds - 50) - 50, 1e-9, 'rectangle corner to circle');
  near(edgeGap(rect(1000, 0, 200, 100), circle(1300, 0, 100), Rm), 150, 1e-9, 'rectangle side to circle');
  near(edgeGap(circle(1000, 0, 200), circle(1150, 0, 100), Rm), 0, 1e-9, 'touching');
  assert.ok(edgeGap(circle(1000, 0, 200), circle(1100, 0, 100), Rm) < 0, 'overlapping');
  // The pad is the footprint when fitted.
  const nozzle = casesOf(worked)[0];
  assert.equal(footprint(nozzle).r, 219.1 / 2);
  assert.equal(footprint({ ...nozzle, padOutsideDiameter: 400, padThickness: 12 }).r, 200, 'round pad');
  const lug = casesOf(worked)[2];
  assert.deepEqual([footprint(lug).hx, footprint(lug).hs, footprint(lug).r], [100, 50, 0], 'the lug: 200 along × 100 around');
  assert.deepEqual([footprint({ ...lug, padLength: 300, padWidth: 160, padThickness: 10 }).hx, footprint({ ...lug, padLength: 300, padWidth: 160, padThickness: 10 }).hs], [150, 80], 'rectangular pad');
}, 'edge gaps: circles, rectangles, across 0°, pads, touching and overlapping');

// 3. The worked vessel.
ok(() => {
  const cases = casesOf(worked);
  const c = vesselChecks(cases);
  const ds90 = (90 * Math.PI / 180) * Rm;
  const n1n2 = Math.hypot(1400, ds90) - 219.1 / 2 - 168.3 / 2;
  const n2l1 = Math.hypot(600 - 100, ds90 - 50) - 168.3 / 2;
  near(c.pairs.find((p) => p.a === 0 && p.b === 1).gap, n1n2, 1e-9, 'N1–N2');
  near(c.pairs.find((p) => p.a === 1 && p.b === 2).gap, n2l1, 1e-9, 'N2–L1');
  assert.deepEqual(c.close, []);
  assert.deepEqual(c.flags, [null, null, null]);
  assert.deepEqual(c.nearest.map((x) => x.other), [1, 2, 1]);
  assert.deepEqual(c.unplaced, []);

  // N2 moved next to L1: 2850 mm, 170°. By hand: 150 − 100 = 50 along, 10° · Rm − 50 around, less N2's radius.
  const v = moved(worked, 1, { attachmentStation: 2850, attachmentAngle: 170 });
  const d = vesselChecks(casesOf(v));
  const gap = Math.hypot(50, (10 * Math.PI / 180) * Rm - 50) - 168.3 / 2;
  near(gap, 10.06, 0.01, 'the hand value: √(50² + 79.85²) − 84.15');
  assert.equal(d.close.length, 1);
  near(d.close[0].gap, gap, 1e-9, 'N2–L1 gap');
  assert.deepEqual([d.close[0].a, d.close[0].b, d.close[0].overlap], [1, 2, false]);
  assert.deepEqual(d.flags, [null, 'close', 'close']);
  assert.deepEqual([d.nearest[1].other, d.nearest[2].other], [2, 1]);
  // Overlapping: on top of L1.
  const o = vesselChecks(casesOf(moved(worked, 1, { attachmentStation: 3000, attachmentAngle: 180 })));
  assert.deepEqual([o.close[0].overlap, o.close[0].gap], [true, 0]);
  // Just over the limit is fine; just under is not.
  const at = (x) => vesselChecks(casesOf(moved(worked, 1, { attachmentStation: x, attachmentAngle: 180 }))).close.length;
  const edge = 3000 - 100 - 168.3 / 2 - limit; // N2's centre when its edge is exactly the limit from L1's
  assert.equal(at(edge - 0.5), 0, 'over the limit');
  assert.equal(at(edge + 0.5), 1, 'under the limit');
}, 'the worked vessel: gaps by hand; moved next to L1, both flagged; overlap; either side of the limit');

// 4. Range.
ok(() => {
  const v = moved(worked, 0, { attachmentOutsideDiameter: 900 });
  const rows = checkVessel(v).rows;
  const c = vesselChecks(casesOf(v), rows.map((r) => r.batch));
  assert.equal(c.flags[0], 'bad');
  assert.equal(c.blocked[0].length, 1, 'the same reason in every load case is listed once');
  assert.match(c.blocked[0][0], /^β = 0\.875·r0\/Rm = 0\.529 is outside 0\.05–0\.5/u);
  assert.deepEqual(c.blocked.slice(1), [[], []]);
  // §4.5.2: a moment within 0.5·Rm of an end.
  const e = moved(worked, 1, { attachmentStation: 200 });
  const ce = vesselChecks(casesOf(e));
  assert.equal(ce.flags[1], 'bad');
  assert.match(ce.blocked[1][0], /WRC 537 §4\.5\.2 does not allow Mc or Ml there/u);
  // Not calculated outranks too close: N2 next to L1 and made too large for WRC 537.
  const both = moved(worked, 1, { attachmentStation: 2850, attachmentAngle: 170, attachmentOutsideDiameter: 900 });
  assert.deepEqual(vesselChecks(casesOf(both)).flags.slice(1), ['bad', 'close']);
  // Stage B2: a lug WRC 537 refuses only for limits the FE model has not got (here β1/β2 outside 0.25–4) is
  // "FE only", which also outranks too close.
  const wide = moved(moved(worked, 1, { attachmentStation: 2850, attachmentAngle: 170 }), 2, { attachmentWidth: 2000 });
  assert.deepEqual(vesselChecks(casesOf(wide)).flags.slice(1), ['close', 'fe']);
}, 'range: β, §4.5.2 end distance, reasons once, bad and FE only outrank close');

// 5. No position along.
ok(() => {
  const v = moved(worked, 2, { attachmentStation: '' });
  const c = vesselChecks(casesOf(v));
  assert.deepEqual(c.unplaced, [2]);
  assert.equal(c.pairs.length, 1, 'only N1–N2');
  assert.equal(c.nearest[2], null);
  const m = vesselMessages(casesOf(v), c);
  assert.ok(m.some((x) => x.level === 'note' && x.text === 'L1 has no position along the shell, so its spacing is not checked.'));
  const noLength = normalizeVessel({ ...worked, shell: { ...worked.shell, cylinderLength: '' } });
  const cn = vesselChecks(casesOf(noLength));
  assert.deepEqual(cn.unplaced, [0, 1, 2], 'with no length nothing is placed, as on the drawing');
  assert.match(vesselMessages(casesOf(noLength), cn)[0].text, /no cylinder length given/u);
}, 'no position along: not checked, and said');

// 6. Messages and the report sentence.
ok(() => {
  const cases = casesOf(moved(worked, 1, { attachmentStation: 2850, attachmentAngle: 170 }));
  const c = vesselChecks(cases);
  assert.deepEqual(vesselMessages(cases, c).map((m) => [m.level, m.text]), [
    ['close', 'N2 and L1 are 10 mm apart edge to edge, under 2.5·√(Rm·T) = 236 mm.'],
  ]);
  assert.deepEqual(vesselMessages(casesOf(worked), vesselChecks(casesOf(worked))).map((m) => [m.level, m.text]), [
    ['ok', 'Spacing: every pair of placed attachments has an edge gap at least 2.5·√(Rm·T) = 236 mm.'],
  ]);
  const us = cases.map((x) => convertCaseUnits(x, 'US'));
  assert.equal(vesselMessages(us, vesselChecks(us))[0].text, 'N2 and L1 are 0.4 in apart edge to edge, under 2.5·√(Rm·T) = 9.3 in.');
  assert.equal(gapLabel(25.4, UNIT_SYSTEMS.US), '1 in');
  assert.equal(spacingSentence(cases, c, 1), 'Spacing rule used by this app (WRC 537 has none): edge gap at least 2.5·√(Rm·T) = 236 mm. <b>N2 is 10 mm from the nearest attachment, L1: too close.</b>');
  assert.equal(spacingSentence(cases, c, 0), `Spacing rule used by this app (WRC 537 has none): edge gap at least 2.5·√(Rm·T) = 236 mm. N1 is ${Math.round(c.nearest[0].gap)} mm from the nearest attachment, N2.`);
  const odd = cases.map((x, i) => (i === 2 ? { ...x, attachmentName: '<L1>' } : x));
  assert.match(spacingSentence(odd, vesselChecks(odd), 1), /L1&gt;: too close/u, 'names are escaped');
  const one = [cases[0]];
  assert.deepEqual(vesselMessages(one, vesselChecks(one)), [], 'one attachment: nothing listed');
  assert.equal(spacingSentence(one, vesselChecks(one), 0), '');
  const blocked = [{ ...cases[0], attachmentOutsideDiameter: 900 }];
  assert.deepEqual(vesselMessages(blocked, vesselChecks(blocked)), [], 'one attachment not calculated: the results say so');
  assert.equal(vesselChecks(blocked).flags[0], 'bad', '…but it is still coloured');
}, 'messages in SI and US, the report sentence, escaping, one attachment');

// 7. The view, and nothing changed.
ok(() => {
  const cases = casesOf(moved(worked, 1, { attachmentStation: 2850, attachmentAngle: 170 }));
  const before = JSON.stringify(cases);
  const results = JSON.stringify(cases.map((c) => calculateWrc537Cases(c)));
  const c = vesselChecks(cases);
  assert.equal(JSON.stringify(cases), before, 'cases unchanged');
  assert.equal(JSON.stringify(cases.map((x) => calculateWrc537Cases(x))), results, 'WRC 537 results unchanged');
  const html = buildUnrolledHtml(cases, 0, { flags: c.flags });
  const atts = [...html.matchAll(/<g class="vunroll__att([^"]*)" data-move="(\d)"( data-flag="(\w+)")?[^>]*aria-label="([^"]*)"/gu)];
  assert.deepEqual(atts.map((m) => [m[1], m[4] ?? null]), [[' is-active', null], [' is-close', 'close'], [' is-close', 'close']]);
  assert.match(atts[1][5], /, too close to another attachment\. /u);
  const bad = buildUnrolledHtml(cases, 0, { flags: ['bad', null, null] });
  assert.match(bad, /class="vunroll__att is-active is-bad" data-move="0" data-flag="bad"[^>]*aria-label="N1: 1000 mm along, 0° around, selected, not calculated\./u);
  assert.doesNotMatch(buildUnrolledHtml(cases, 0), /data-flag/u, 'no flags passed: as before');
}, 'the view is coloured and named; cases and results unchanged');

console.log(`wrc-vessel-checks-check: ${passed} PASS`);
