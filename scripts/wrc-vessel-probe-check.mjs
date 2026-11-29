/**
 * Roadmap stage B, step B4: the probe and overlapping zones on the estimated stress map
 * (src/app/wrc/vessel-stressmap.js: probeAt, probeText, overlapMessages).
 *
 * Checks:
 *  1. The worked vessel as given: no zones overlap (the nearest gap is 1141 mm).
 *  2. N2 moved next to L1: their zones overlap, the pair is listed once, and every overlap cell is a place where
 *     both estimates are at least one band above the far field; the drawing hatches it and the legend keys it.
 *  3. The probe: inside a footprint it points to the 8 WRC points; at an edge it reads the WRC 537 value and the
 *     attachment's governing case; in an overlap it names both zones; outside every zone it names none.
 *  4. The messages and the vessel report say WRC 537 does not cover overlaps and nothing is added; the panel's
 *     strings follow the units. No result changes.
 */
import assert from 'node:assert/strict';
import {
  BANDS, fieldAt, overlapMessages, probeAt, probeText, stressMap, stressMapNote,
} from '../src/app/wrc/vessel-stressmap.js';
import { buildUnrolledHtml, unrolledLayout } from '../src/app/wrc/vessel-unrolled.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';
import { EXAMPLE_VESSELS, checkVessel, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { UNIT_SYSTEMS } from '../src/app/wrc/wrc-units.js';

let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const worked = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const moved = (v, i, patch) => ({ ...v, attachments: v.attachments.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
const mapOf = (v, opts) => {
  const check = checkVessel(v);
  const cases = check.rows.map((r) => r.input);
  const layout = unrolledLayout(cases);
  return { check, cases, layout, map: stressMap(cases, check.rows.map((r) => r.batch), layout, opts) };
};
const close = moved(worked, 1, { attachmentStation: 2850, attachmentAngle: 170 });
const deg = (mm, f) => (mm / f.rm) * 180 / Math.PI;
const fmt = (check) => ({
  at: 'here', name: (i) => check.rows[i].name, stress: (v) => `${v.toFixed(1)} MPa`, length: (mm) => `${Math.round(mm)} mm`,
  governing: (i) => `${check.rows[i].governing.stressIntensity.toFixed(2)} MPa at ${check.rows[i].governing.location}, ${check.rows[i].governing.name}`,
});

// 1. No overlap as given.
ok(() => {
  const { map, cases } = mapOf(worked);
  assert.deepEqual(map.overlaps, []);
  assert.deepEqual(map.overlapRuns, []);
  assert.deepEqual(overlapMessages(cases, map), []);
}, 'the worked vessel as given: no zones overlap');

// 2. Overlap.
ok(() => {
  const { map, cases, layout } = mapOf(close, { cell: 1 });
  assert.deepEqual(map.overlaps, [{ a: 1, b: 2 }]);
  assert.ok(map.overlapRuns.length > 0);
  const step = (map.max - map.far) / (BANDS + 1);
  for (const run of map.overlapRuns) {
    for (let px = run.x; px < run.x + run.w; px += 1) {
      const x = (px + 0.5 - layout.x0) / layout.s;
      const a = (run.y + 0.5 - layout.y0) / layout.sy;
      for (const i of [1, 2]) assert.ok(fieldAt(map.fields[i], x, a) - map.far >= step, `cell (${px}, ${run.y}) is in ${cases[i].attachmentName}'s zone`);
    }
  }
  const html = buildUnrolledHtml(cases, 0, { layout, map, mapNote: stressMapNote(map, UNIT_SYSTEMS.SI) });
  assert.match(html, /<pattern id="vmap-hatch"/u);
  assert.match(html, /<g class="vmap__overlap" data-role="stress-map-overlap" clip-path="url\(#vunroll-clip\)" aria-hidden="true"><rect fill="url\(#vmap-hatch\)"/u);
  assert.match(html, /<i class="vmap__sw vmap__swhatch" aria-hidden="true"><\/i>two zones overlap<\/span>/u);
  const { map: plain, cases: c0, layout: l0 } = mapOf(worked);
  assert.doesNotMatch(buildUnrolledHtml(c0, 0, { layout: l0, map: plain, mapNote: stressMapNote(plain, UNIT_SYSTEMS.SI) }), /vmap-hatch|two zones overlap/u);
}, 'N2 next to L1: their zones overlap where both are a band above the far field; hatched and keyed');

// 3. The probe.
ok(() => {
  const { map, check } = mapOf(close);
  const l1 = map.fields[2];
  const n1 = map.fields[0];
  const inside = probeAt(map, l1.x, l1.angle);
  assert.deepEqual(inside, { inside: 2, value: null, from: null, gap: 0, zones: [] });
  assert.equal(probeText(inside, fmt(check)), "here: inside L1's footprint. Its stresses are the 8 WRC 537 points in its results.");
  const edge = probeAt(map, n1.x + n1.r + 0.001, n1.angle);
  assert.equal(edge.from, 0);
  near(edge.value, n1.ab, 1e-3, 'at N1\'s edge, along: the larger of A and B');
  near(edge.gap, 0.001, 1e-9, 'gap');
  assert.equal(probeText(edge, fmt(check)), `here: estimated ${n1.ab.toFixed(1)} MPa, from N1, 0 mm from its edge (its WRC 537 governing value: 69.49 MPa at Au, Operating). App's estimate, not WRC 537.`);
  // Between N2 and L1, around the shell from L1 towards N2.
  const between = probeAt(map, 2925, 175);
  assert.deepEqual(between.zones, [1, 2]);
  assert.equal(between.from, 2, 'L1 gives the larger estimate there');
  assert.match(probeText(between, fmt(check)), /Zones of N2 and L1 overlap here; the larger is shown, nothing is added\. App's estimate, not WRC 537\.$/u);
  const farAway = probeAt(map, 1000, 120);
  assert.equal(farAway.from, null);
  assert.deepEqual(farAway.zones, []);
  assert.equal(probeText(farAway, fmt(check)), `here: estimated ${farAway.value.toFixed(1)} MPa: outside every attachment's zone, so about the pressure stress. App's estimate, not WRC 537.`);
  assert.equal(probeAt(null, 0, 0), null);
  assert.equal(probeText(null, fmt(check)), '');
  // With pressure the far field is p·Rm/T and the probe never reads below it.
  const p = mapOf({ ...close, shell: { ...close.shell, designPressure: 1 } }).map;
  assert.ok(probeAt(p, 1000, 120).value >= 744 / 12 - 1e-9);
  // Off a field the larger estimate wins, as on the map: the probe agrees with fieldAt.
  near(between.value, Math.max(fieldAt(map.fields[1], 2925, 175), fieldAt(l1, 2925, 175)), 1e-9, 'probe = larger field');
  near(probeAt(map, l1.x, l1.angle + deg(l1.hs + 30, l1)).gap, 30, 1e-6, 'gap around the shell on Rm');
}, 'the probe: inside, at an edge, between two zones, and outside every zone');

// 4. Messages, report, nothing changed.
ok(() => {
  const { map, cases, check } = mapOf(close);
  const before = JSON.stringify(check.rows.map((r) => r.governing));
  assert.deepEqual(overlapMessages(cases, map), [{
    level: 'zone', attachments: [1, 2],
    text: 'N2 and L1: their estimated stress zones overlap (hatched on the stress map). WRC 537 does not cover this; each is checked on its own and nothing is added.',
  }]);
  const report = buildVesselReportHtml(close, { generatedAt: new Date('2026-11-29T00:00:00Z') });
  assert.match(report, /N2 and L1: their estimated stress zones overlap \(hatched on the stress map\)\./u);
  assert.match(report, /data-role="stress-map-overlap"/u);
  assert.equal(JSON.stringify(checkVessel(close).rows.map((r) => r.governing)), before, 'no result changed');
}, 'overlap messages and the report; no result changes');

console.log(`wrc vessel probe: ${passed} checks passed`);
