/**
 * Roadmap stage B, step B3: the estimated stress map (src/app/wrc/vessel-stressmap.js), owner decision 11.
 *
 * The map is this app's estimate between the 8 WRC 537 points, so these checks hold it to what it claims:
 *  1. At each attachment's edge it equals the WRC 537 values: along the axis the larger of A and B, around it the
 *     larger of C and D (both surfaces, every load case), and its peak is the attachment's governing SI.
 *  2. Between the axes it blends by direction (cos²ψ), and it is symmetric about the attachment, across 0°/360°.
 *  3. It decays as exp(−d/√(Rm·T)) to the pressure membrane stress intensity p·Rm/T.
 *  4. Inside a footprint there is no value; with a pad it starts at the pad edge, from the pad-edge points.
 *  5. Where two zones meet it shows the larger estimate, never the sum.
 *  6. Attachments not calculated, or FE only, have no map; with none left there is no map at all.
 *  7. The drawing and the report: bands, legend, caption and the report's limitation line; results unchanged.
 */
import assert from 'node:assert/strict';
import {
  BANDS, MAP_CAPTION, attachmentField, bandEdges, fieldAt, stressMap, stressMapNote,
} from '../src/app/wrc/vessel-stressmap.js';
import { buildUnrolledHtml, unrolledLayout } from '../src/app/wrc/vessel-unrolled.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';
import { EXAMPLE_VESSELS, checkVessel, normalizeCase, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { EXAMPLE_CASES, calculateWrc537Cases } from '../src/app/wrc/wrc-calc.js';
import { UNIT_SYSTEMS } from '../src/app/wrc/wrc-units.js';

let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const worked = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG);
const moved = (v, i, patch) => ({ ...v, attachments: v.attachments.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
const parts = (v) => { const c = checkVessel(v); return { check: c, cases: c.rows.map((r) => r.input), batches: c.rows.map((r) => r.batch) }; };
const deg = (mm, f) => (mm / f.rm) * 180 / Math.PI; // arc length on Rm → degrees
const RM = 744;
const DECAY = Math.sqrt(744 * 12); // 94.49 mm

// 1. The edge is WRC 537.
ok(() => {
  const { check, cases, batches } = parts(worked);
  check.rows.forEach((row, i) => {
    const f = attachmentField(cases[i], batches[i]);
    const rows = row.batch.cases.flatMap((x) => x.result.locations[0].result.rows);
    const top = (s) => Math.max(...rows.filter((r) => s.includes(r.location[0])).map((r) => r.stressIntensity));
    assert.equal(f.ab, top('AB'), `${row.name} A/B`);
    assert.equal(f.cd, top('CD'), `${row.name} C/D`);
    assert.equal(Math.max(f.ab, f.cd), row.governing.stressIntensity, `${row.name}: peak = governing SI`);
    near(fieldAt(f, f.x + f.hx + f.r + 1e-9, f.angle), f.ab, 1e-6, `${row.name} at the edge along`);
    near(fieldAt(f, f.x, f.angle + deg(f.hs + f.r + 1e-9, f)), f.cd, 1e-6, `${row.name} at the edge around`);
    assert.equal(f.rm, RM);
    near(f.decay, DECAY, 1e-9, '√(Rm·T)');
  });
  const map = stressMap(cases, batches, unrolledLayout(cases));
  assert.equal(map.max, Math.max(...check.rows.map((r) => r.governing.stressIntensity)), 'the scale ends at the highest governing SI');
}, 'at each edge the map is the WRC 537 values; its peak is the governing SI');

// 2. Blend and symmetry.
ok(() => {
  const { cases, batches } = parts(worked);
  const f = attachmentField(cases[0], batches[0]); // N1, round: r = 109.55, at 0°
  const d = 50;
  const R = f.r + d; // a point R from the centre in direction ψ is d from the edge
  const at = (psi) => fieldAt(f, f.x + R * Math.cos(psi), f.angle + deg(R * Math.sin(psi), f));
  const k = Math.exp(-d / f.decay);
  near(at(0), f.ab * k, 1e-9, 'along');
  near(at(Math.PI / 2), f.cd * k, 1e-9, 'around');
  near(at(Math.PI / 4), ((f.ab + f.cd) / 2) * k, 1e-9, '45°: the mean');
  near(at(Math.PI), at(0), 1e-9, 'both sides along');
  near(at(-Math.PI / 2), at(Math.PI / 2), 1e-9, 'both sides around, across 0°/360°');
  near(fieldAt(f, f.x, 360 - deg(R, f)), at(Math.PI / 2), 1e-9, 'an angle near 360° is near 0°');
}, 'between the axes it blends by direction, symmetric about the attachment and across 0°/360°');

// 3. Decay to the pressure stress.
ok(() => {
  const v = { ...worked, shell: { ...worked.shell, designPressure: 1 } };
  const { cases, batches } = parts(v);
  const f = attachmentField(cases[0], batches[0]);
  near(f.far, RM / 12, 1e-9, 'p·Rm/T, the hoop stress, is the far-field intensity');
  for (const d of [0.001, DECAY, 2 * DECAY, 2.5 * DECAY]) {
    near(fieldAt(f, f.x + f.r + d, f.angle), f.far + (f.ab - f.far) * Math.exp(-d / DECAY), 1e-9, `d = ${d}`);
  }
  near(fieldAt(f, f.x + f.r + DECAY, f.angle) - f.far, (f.ab - f.far) / Math.E, 1e-9, 'one decay length: 1/e of the excess');
  const map = stressMap(cases, batches, unrolledLayout(cases));
  near(map.far, RM / 12, 1e-9);
}, 'it decays as exp(−d/√(Rm·T)) to the pressure stress p·Rm/T');

// 4. Inside a footprint, and pads.
ok(() => {
  const { cases, batches } = parts(worked);
  const lug = attachmentField(cases[2], batches[2]);
  assert.equal(fieldAt(lug, lug.x, lug.angle), null, 'the centre');
  assert.equal(fieldAt(lug, lug.x + lug.hx - 1, lug.angle + deg(lug.hs - 1, lug)), null, 'just inside a corner');
  const pad = normalizeCase(EXAMPLE_CASES.PAD_36IN);
  const padCase = { ...pad, cylinderLength: 6000, attachmentStation: 3000 };
  const batch = calculateWrc537Cases(padCase);
  const f = attachmentField(padCase, batch);
  assert.equal(f.r, 1064.4 / 2, 'the footprint is the pad');
  const edge = batch.cases[0].result.locations.find((l) => l.id === 'PAD_EDGE').result.rows;
  assert.equal(f.ab, Math.max(...edge.filter((r) => 'AB'.includes(r.location[0])).map((r) => r.stressIntensity)), 'from the pad-edge points');
  assert.equal(fieldAt(f, f.x + 914.4 / 2 + 10, f.angle), null, 'between the nozzle and the pad edge: no value');
}, 'no value inside a footprint; with a pad the map starts at the pad edge');

// 5. The larger, never the sum.
ok(() => {
  const v = moved(worked, 1, { attachmentStation: 2850, attachmentAngle: 170 });
  const { cases, batches } = parts(v);
  const layout = unrolledLayout(cases);
  const map = stressMap(cases, batches, layout, { cell: 1 });
  const n2 = map.fields[1];
  const l1 = map.fields[2];
  // A cell between them where both estimates are large.
  let checked = 0;
  for (const run of map.runs) {
    for (let px = run.x; px < run.x + run.w; px += 1) {
      const x = (px + 0.5 - layout.x0) / layout.s;
      const a = (run.y + 0.5 - layout.y0) / layout.sy;
      const v2 = fieldAt(n2, x, a);
      const v3 = fieldAt(l1, x, a);
      if (v2 === null || v3 === null || v2 < 0.15 * map.max || v3 < 0.15 * map.max) continue;
      assert.equal(run.band, Math.min(BANDS, Math.floor((Math.max(v2, v3, map.far) / map.max) * (BANDS + 1))), 'the larger');
      checked += 1;
    }
  }
  assert.ok(checked > 10, `cells where both zones are strong: ${checked}`);
}, 'where two zones meet the map shows the larger estimate, not the sum');

// 6. Nothing to map.
ok(() => {
  const torsion = moved(worked, 2, { loadCases: [{ name: 'T', loads: { P: -5000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 300 } }] });
  const big = moved(torsion, 0, { attachmentOutsideDiameter: 900 });
  const { cases, batches } = parts(big);
  const map = stressMap(cases, batches, unrolledLayout(cases));
  assert.deepEqual(map.mapped, [1], 'only N2: N1 not calculated, L1 FE only');
  const none = moved(big, 1, { attachmentOutsideDiameter: 900 });
  const p = parts(none);
  assert.equal(stressMap(p.cases, p.batches, unrolledLayout(p.cases)), null);
  const unplaced = moved(worked, 0, { attachmentStation: '' });
  const q = parts(unplaced);
  assert.equal(attachmentField(q.cases[0], q.batches[0]), null, 'no position along: no map');
}, 'not calculated, FE only or unplaced: no map for that attachment');

// 7. Drawing and report.
ok(() => {
  const { check, cases, batches } = parts(worked);
  const layout = unrolledLayout(cases);
  const map = stressMap(cases, batches, layout);
  const before = JSON.stringify(check.rows.map((r) => r.governing));
  const html = buildUnrolledHtml(cases, 0, { layout, map, mapNote: stressMapNote(map, UNIT_SYSTEMS.SI) });
  assert.match(html, /<svg class="vunroll__svg vunroll__svg--map"/u);
  assert.match(html, /<g class="vmap" data-role="stress-map" clip-path="url\(#vunroll-clip\)" aria-hidden="true"><rect class="vmap__b\d"/u);
  assert.equal((html.match(/<rect class="vmap__b/gu) ?? []).length, map.runs.length);
  assert.ok(map.runs.every((r) => r.band >= 1 && r.band <= BANDS));
  assert.match(html, /<b>Estimated stress intensity \(MPa\)<\/b> <span class="vmap__key"><i class="vmap__sw vmap__b0" aria-hidden="true"><\/i>under 19<\/span>/u);
  assert.equal((html.match(/class="vmap__sw vmap__b[1-7]"/gu) ?? []).length, BANDS);
  assert.ok(html.includes(MAP_CAPTION));
  assert.match(MAP_CAPTION, /^Stress map: this app's estimate, not WRC 537/u);
  assert.deepEqual(bandEdges(80).slice(0, 3), [0, 10, 20]);
  const us = stressMapNote(map, UNIT_SYSTEMS.US);
  assert.match(us, /Estimated stress intensity \(psi\)/u);
  assert.doesNotMatch(buildUnrolledHtml(cases, 0, { layout }), /vmap|stress-map/u, 'no map passed: as before');
  const report = buildVesselReportHtml(worked, { generatedAt: new Date('2026-11-29T00:00:00Z') });
  assert.match(report, /data-role="stress-map"/u);
  assert.match(report, /data-role="stress-map-legend"/u);
  assert.match(report, /The stress map in the layout is this app's estimate between the eight WRC 537 points/u);
  assert.equal(JSON.stringify(check.rows.map((r) => r.governing)), before, 'no result changed');
}, 'the drawing and the report carry the map, its legend and what it is');

console.log(`wrc vessel stress map: ${passed} checks passed`);
