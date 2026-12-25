/**
 * Phase 7, step 7.2: the shell-FE field on the unrolled shell, next to the estimate (src/app/wrc/vessel-fe-map.js).
 *  1. Envelope: each element shows the larger surface over the load cases solved; coverage is counted.
 *  2. One colour scale: the estimate's bands; FE above its top is its own band; with no estimate, the FE's peak.
 *  3. Placement: x = station + x, angle = angle − s/Rm, a whole turn added across the cut.
 *  4. Direction: positive Vc pushes the shell (the reverse of the force typed, which acts on the pipe) along FE +s, against the way the angle grows, for every axes setting.
 *  5. The probe: a value inside an element, "inside" in the footprint, nothing outside every patch.
 *  6. The estimate drawing is unchanged by the new options.
 *  7. A real FE run (N2 of the example vessel): drawn, and the probe at its peak element reads the peak.
 */
import assert from 'node:assert/strict';
import { crossCheckWrc537 } from '../src/app/lafea/nozzle-shell.js';
import { feOptionsFor, vesselFeRuns } from '../src/app/wrc/vessel-fe.js';
import {
  feBand, feCoverageText, feFields, feMapLegendHtml, feMapPaths, feProbeAt, sharedScaleMax,
} from '../src/app/wrc/vessel-fe-map.js';
import { EXAMPLE_VESSELS, caseFor, checkVessel, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { BANDS, stressMap } from '../src/app/wrc/vessel-stressmap.js';
import { buildUnrolledHtml, positionOf, toScreen, unrolledLayout } from '../src/app/wrc/vessel-unrolled.js';
import { DIRECTIONS, cleanAxes, frameAt, toWrcLoads, zeroChoices } from '../src/app/wrc/vessel-axes.js';
import { shellLoads } from '../src/app/wrc/shell-loads.js';
import { UNIT_SYSTEMS } from '../src/app/wrc/wrc-units.js';

let passed = 0;
const ok = async (name, fn) => { await fn(); passed += 1; console.log(`  PASS ${name}`); };
const DEG = 180 / Math.PI;
const dot = (a, b) => a.reduce((t, v, k) => t + v * b[k], 0);
const vessel = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const cases = vessel.attachments.map((_, i) => caseFor(vessel, i));
const layout = unrolledLayout(cases);
const counts = vessel.attachments.map((a) => a.loadCases.length);
const tri = (s, x, u, l, size = 4) => ({ v: [s, x, s + size, x, s, x + size], u, l });
const fakeResult = (triangles, rm = 744) => ({ field: { attachmentRadius: 50, halfSize: 200, triangles }, geometry: { meanRadius: rm } });
const runFor = (index) => ({ index, reference: { geometry: { Rm: 744 } } });

await ok('envelope: the larger surface over the load cases solved, and the coverage', () => {
  const a = fakeResult([tri(60, 0, 10, 30), tri(0, 60, 50, 5)]);
  const b = fakeResult([tri(60, 0, 40, 1), tri(0, 60, 2, 3)]);
  const two = { ...vessel, attachments: vessel.attachments.map((x, i) => (i === 1 ? { ...x, loadCases: [x.loadCases[0], { ...x.loadCases[0], name: 'Second' }, { ...x.loadCases[0], name: 'Third' }] } : x)) };
  const twoCounts = two.attachments.map((x) => x.loadCases.length);
  const fields = feFields([{ index: 1, caseIndex: 2, run: runFor(1), result: b }, { index: 1, caseIndex: 0, run: runFor(1), result: a }], twoCounts);
  assert.equal(fields.length, 1);
  assert.deepEqual(fields[0].triangles.map((t) => t.value), [40, 50]);
  assert.deepEqual(fields[0].solved, [0, 2]);
  assert.equal(fields[0].total, 3);
  assert.equal(fields[0].max, 50);
  assert.equal(fields[0].rm, 744);
  const name = (i) => two.attachments[i].attachmentName;
  assert.equal(feCoverageText(fields, twoCounts, name), 'FE shown for N2 2 of 3 load cases. No FE yet for N1, L1.');
  const all = feFields([0, 1, 2].map((k) => ({ index: 1, caseIndex: k, run: runFor(1), result: a })), twoCounts);
  assert.match(feCoverageText(all, twoCounts, name), /^FE shown for N2 all 3 load cases\./u);
  assert.deepEqual(feFields([{ index: 0, caseIndex: 0, run: runFor(0), result: { field: null } }], counts), [], 'no field, no drawing');
});

await ok('one colour scale: the estimate\'s bands, FE above its top in its own band, the FE peak without an estimate', () => {
  const map = stressMap(cases, checkVessel(vessel).rows.map((r) => r.batch), layout);
  assert.ok(map.max > 0);
  assert.equal(sharedScaleMax(map, [{ max: 10 * map.max }]), map.max, 'the estimate sets the scale');
  assert.equal(sharedScaleMax(null, [{ max: 12 }, { max: 30 }]), 30);
  assert.equal(sharedScaleMax(null, []), null);
  const step = map.max / (BANDS + 1);
  assert.equal(feBand(0.99 * step, map.max), 0);
  assert.equal(feBand(1.01 * step, map.max), 1);
  assert.equal(feBand(map.max, map.max), BANDS);
  assert.equal(feBand(1.01 * map.max, map.max), 'over');
  const legend = feMapLegendHtml(100, [{ max: 130 }], UNIT_SYSTEMS.SI);
  assert.match(legend, /vmap__bover[^>]*><\/i>above 100 \(FE peak 130\)/u);
  assert.doesNotMatch(feMapLegendHtml(100, [{ max: 90 }], UNIT_SYSTEMS.SI), /vmap__bover/u);
});

await ok('placement: x = station + x, angle = angle − s/Rm, and a whole turn across the cut', () => {
  const field = feFields([{ index: 1, caseIndex: 0, run: runFor(1), result: fakeResult([tri(30, 20, 99, 0, 0.0001)]) }], counts);
  const p = positionOf(layout, cases[1]); // N2: 2400 mm along, 90° around
  const want = toScreen(layout, p.x + 20, p.y - (30 / 744) * DEG);
  const paths = feMapPaths(field, cases, layout, 100);
  const [mx, my] = paths[0].d.slice(1).split('L')[0].split(' ').map(Number);
  assert.ok(Math.abs(mx - want.px) < 0.02 && Math.abs(my - want.py) < 0.02, `${mx},${my} vs ${want.px},${want.py}`);
  // N1 is at 0°: an element at positive s is drawn a turn down, near 360°.
  const cut = feFields([{ index: 0, caseIndex: 0, run: runFor(0), result: fakeResult([tri(80, 0, 99, 0)]) }], counts);
  const y = Number(feMapPaths(cut, cases, layout, 100)[0].d.slice(1).split('L')[0].split(' ')[1]);
  assert.ok(y > layout.y0 + 350 * layout.sy && y <= layout.y0 + layout.plotH, `${y}`);
  assert.equal(feMapPaths(field, cases, layout, 500).length, 1);
  assert.deepEqual(feMapPaths(field, cases, layout, 1e6), [], 'under the lowest band: not drawn');
});

await ok('direction: FE +s, the way positive Vc pushes the shell, is against the way the angle grows, for every axes setting', () => {
  let tested = 0;
  for (const axis of DIRECTIONS) {
    for (const zero of zeroChoices(axis)) {
      const axes = cleanAxes({ up: 'Y', axis, zero });
      for (const angle of [0, 37, 90, 200]) {
        const f0 = frameAt(axes, angle);
        const f1 = frameAt(axes, angle + 1e-4);
        const d = f1.n.map((v, k) => v - f0.n[k]);
        const t = d.map((v) => v / Math.hypot(...d)); // the unit direction in which the angle increases
        const [Fx, Fy, Fz] = t;
        const w = toWrcLoads({ Fx, Fy, Fz, Mx: 0, My: 0, Mz: 0 }, f0);
        assert.ok(w.Vc > 0.99 && Math.abs(w.Vl) < 1e-6 && Math.abs(w.P) < 1e-3, `${axis} ${zero} ${angle}: ${JSON.stringify(w)}`);
        // That force acts on the pipe, so the shell is pushed the other way; the FE has it along its +s.
        const onShell = shellLoads(w); assert.ok(onShell.FC > 0.99 && dot(f0.c, t) < -0.99, 'FE +s is −θ');
        const alongL = toWrcLoads({ Fx: f0.L[0], Fy: f0.L[1], Fz: f0.L[2], Mx: 0, My: 0, Mz: 0 }, f0);
        assert.ok(alongL.Vl > 0.999 && shellLoads(alongL).FL < -0.999, 'positive Vl pushes the shell back towards the station end');
        tested += 1;
      }
    }
  }
  assert.ok(tested >= 48);
});

await ok('the probe: a value in an element, "inside" in the footprint, nothing outside every patch', () => {
  const fields = feFields([{ index: 1, caseIndex: 0, run: runFor(1), result: fakeResult([tri(60, 0, 77, 12, 20)]) }], counts);
  const p = positionOf(layout, cases[1]);
  const at = (s, x) => feProbeAt(fields, cases, layout, p.x + x, p.y - (s / 744) * DEG);
  assert.deepEqual(at(64, 4), { index: 1, inside: false, value: 77 });
  assert.deepEqual(at(0, 0), { index: 1, inside: true, value: null });
  assert.equal(at(300, 300), null);
});

await ok('the estimate drawing is unchanged by the new options', () => {
  const map = stressMap(cases, checkVessel(vessel).rows.map((r) => r.batch), layout);
  const base = buildUnrolledHtml(cases, 0, { layout, map });
  assert.equal(buildUnrolledHtml(cases, 0, { layout, map, fe: null, id: 'vunroll' }), base);
  assert.match(base, /data-view="unrolled"/u);
  assert.match(base, /clip-path="url\(#vunroll-clip\)"/u);
  const fe = buildUnrolledHtml(cases, 0, { layout, map, fe: { paths: [{ band: 3, d: 'M0 0L1 0L0 1Z' }] }, id: 'vunroll-fe', interactive: false });
  assert.match(fe, /data-view="unrolled-fe"/u);
  assert.match(fe, /<g class="vmap vmap--fe" data-role="fe-map" clip-path="url\(#vunroll-fe-clip\)"/u);
  assert.doesNotMatch(fe, /data-role="stress-map"|vunroll-clip\)|tabindex/u, 'no estimate, no shared clip id, nothing to move');
});

await ok('a real FE run: drawn on the shell, and the probe at the peak element reads the peak', () => {
  const [run] = vesselFeRuns(vessel, { only: 1 }).runs;
  const result = crossCheckWrc537(run.reference, { ...feOptionsFor(run.reference) });
  const fields = feFields([{ index: 1, caseIndex: 0, run, result }], counts);
  const map = stressMap(cases, checkVessel(vessel).rows.map((r) => r.batch), layout);
  const max = sharedScaleMax(map, fields);
  const paths = feMapPaths(fields, cases, layout, max);
  assert.ok(paths.length >= 3, 'several bands drawn');
  const peak = fields[0].triangles.reduce((a, b) => (b.value > a.value ? b : a));
  const s = (peak.v[0] + peak.v[2] + peak.v[4]) / 3;
  const x = (peak.v[1] + peak.v[3] + peak.v[5]) / 3;
  const p = positionOf(layout, cases[1]);
  const read = feProbeAt(fields, cases, layout, p.x + x, p.y - (s / fields[0].rm) * DEG);
  assert.equal(read.index, 1);
  assert.equal(read.value, fields[0].max);
  console.log(`    N2 FE field: ${fields[0].triangles.length} elements, peak ${fields[0].max.toFixed(2)} MPa (governing at the 8 points ${result.feGoverning.fe.toFixed(2)}); estimate top ${map.max.toFixed(2)} MPa; ${paths.length} bands drawn`);
});

console.log(`wrc-vessel-fe-map-check: ${passed} checks passed`);
