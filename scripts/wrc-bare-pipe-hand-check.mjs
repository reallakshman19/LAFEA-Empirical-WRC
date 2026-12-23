/**
 * Bare pipe on a bearing, the hand check (src/app/barepipe/barepipe-hand.js, barepipe-case.js).
 *  1. The owner's CRF workbook "Bare Pipe - Local Loading" (CRF-4-1, Stress tool box, Pipe Shell Indentation), its
 *     example as cached in the .xls (read 2026-12-19; the file holds no readable formulas here): f = 4.9126530291418575
 *     N/mm, S = 8.15756066099691 MPa, 0.67·Sh = 92.46 MPa, "ACCEPTABLE". Exact (1e-12).
 *  2. Its table (nominal size → bearing width W and radius R) as cached in the workbook, all 19 rows; R is half the
 *     ASME B36.10 outside diameter for every size.
 *  3. The constant: 1.5 / [3(1 − ν²)]^¼ at ν 0.3 is 1.1669, the workbook's 1.17 to 0.3 %.
 *  4. Kellogg's 1.5 on a radial line load, the wall with tolerance, corrosion and pad, refusals with reasons.
 *  5. The case: sources (database, the workbook's example and table, typed), a new size, the starting case's run.
 */
import assert from 'node:assert/strict';
import { BARE_PIPE_TABLE, barePipeHandCheck, ringConstant, tableRow } from '../src/app/barepipe/barepipe-hand.js';
import { DEFAULT_BARE_PIPE_CASE, barePipeFieldStates, normalizeBarePipeCase, runBarePipeCase, withBarePipeInput } from '../src/app/barepipe/barepipe-case.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);

// 1. The workbook's example.
{
  const h = barePipeHandCheck({ R: 57.15, Tnom: 3.05, tolerance: 0, corrosion: 0, padThickness: 0, padTolerance: 0, length: 100, width: 1.778, load: 1000, Sh: 138 });
  assert.ok(h.ok);
  close(h.f, 4.9126530291418575, 1e-12, 'f');
  close(h.S, 8.15756066099691, 1e-12, 'S');
  close(h.allowable, 92.46000000000001, 1e-12, '0.67 Sh');
  assert.equal(h.pass, true, 'ACCEPTABLE');
  close(h.t, 3.05, 1e-12, 'effective wall');
  ok('1 the CRF workbook example: f, S, 0.67·Sh and the verdict exactly');
}

// 2. The table.
{
  const cached = [[1, 0.508, 16.7], [1.5, 0.762, 24.15], [2, 1.016, 30.15], [3, 1.27, 44.45], [4, 1.778, 57.15], [6, 2.54, 84.15], [8, 3.302, 109.55],
    [10, 3.81, 136.55], [12, 4.826, 161.9], [14, 5.588, 177.8], [16, 6.35, 203.2], [18, 7.112, 228.6], [20, 7.874, 254], [24, 9.398, 304.8],
    [28, 11, 355.6], [30, 11.938, 381], [34, 13.208, 431.8], [36, 14.224, 457.2], [42, 16.51, 533.4]];
  assert.equal(BARE_PIPE_TABLE.length, cached.length);
  cached.forEach(([nps, w, r], i) => { assert.deepEqual([BARE_PIPE_TABLE[i].nps, BARE_PIPE_TABLE[i].width, BARE_PIPE_TABLE[i].radius], [nps, w, r]); });
  // ASME B36.10 outside diameters (mm).
  const od = { 1: 33.4, 1.5: 48.3, 2: 60.3, 3: 88.9, 4: 114.3, 6: 168.3, 8: 219.1, 10: 273.1, 12: 323.8, 14: 355.6, 16: 406.4, 18: 457.2, 20: 508, 24: 609.6, 28: 711.2, 30: 762, 34: 863.6, 36: 914.4, 42: 1066.8 };
  for (const row of BARE_PIPE_TABLE) close(row.radius, od[row.nps] / 2, 1e-9, `R for ${row.nps} in`);
  assert.equal(tableRow(4).width, 1.778);
  assert.equal(tableRow(5), null, 'no 5 in row');
  ok('2 the workbook table, 19 rows; R = OD/2 for every size');
}

// 3. The constant.
{
  close(ringConstant(0.3), 1.16695, 1e-4, 'ring constant');
  assert.ok(Math.abs(1.17 / ringConstant(0.3) - 1) < 0.003, 'the workbook\'s 1.17 within 0.3 %');
  ok(`3 1.5/[3(1-nu^2)]^0.25 = ${ringConstant(0.3).toFixed(4)} at nu 0.3, the workbook's 1.17 to 0.3 %`);
}

// 4. Kellogg's factor, the wall, refusals.
{
  const h = barePipeHandCheck({ R: 161.9, Tnom: 9.53, tolerance: 1.19, corrosion: 3, padThickness: 6, padTolerance: 0.5, length: 150, width: 4.826, load: 20000, Sh: 138 });
  close(h.T, 9.53 - 1.19 - 3, 1e-12, 'pipe wall');
  close(h.t, 9.53 - 1.19 - 3 + 5.5, 1e-12, 'with the pad');
  close(h.kellogg.S, 1.5 * h.S, 1e-12, 'Kellogg 1.5');
  close(h.S, (1.17 * (20000 / (2 * (150 + 4.826))) * Math.sqrt(161.9)) / h.t ** 1.5, 1e-12, 'S by hand');
  assert.equal(barePipeHandCheck({ R: 57.15, Tnom: 3, tolerance: 2, corrosion: 1, length: 100, width: 1, load: 1, Sh: 1 }).ok, false, 'no wall left');
  const bad = barePipeHandCheck({ R: '', Tnom: 3, length: 0, width: 0, load: '', Sh: 0 });
  assert.equal(bad.ok, false);
  assert.ok(bad.reasons.length >= 4 && bad.reasons.every((r) => /\.$/u.test(r)), 'each reason a sentence');
  ok('4 Kellogg\'s 1.5, the wall with tolerance, corrosion and pad, refusals with reasons');
}

// 5. The case.
{
  const r = runBarePipeCase(DEFAULT_BARE_PIPE_CASE);
  close(r.hand.S, 8.15756066099691, 1e-12, 'starting case');
  const states = (c) => Object.fromEntries(Object.entries(barePipeFieldStates(c)).map(([path, s]) => [path, s.state]));
  assert.deepEqual(Object.keys(r.states).filter((p) => r.states[p].state === 'database'), ['pipe.outsideRadius', 'pipe.wall'], 'the workbook\'s 4 in pipe is NPS 4 Sch 10');
  assert.ok(Object.values(r.states).every((s) => s.state !== 'typed' && s.state !== 'override' && s.state !== 'required'));
  const c = withBarePipeInput(withBarePipeInput(normalizeBarePipeCase(), 'pipe.nps', '12'), 'pipe.wall', 9);
  assert.equal(c.pipe.outsideRadius, 161.9);
  assert.equal(c.bearing.width, 4.826);
  const s = states(c);
  assert.equal(s['pipe.outsideRadius'], 'database');
  assert.match(barePipeFieldStates(c)['bearing.width'].text, /CRF workbook's table for this size/u);
  assert.equal(s['pipe.wall'], 'typed');
  assert.equal(states(normalizeBarePipeCase({ bearing: { width: '' } }))['bearing.width'], 'required');
  assert.equal(runBarePipeCase({ pad: { on: true } }).shell.ok, false, 'no series with a pad');
  ok('5 the case: sources, a new size, the starting case');
}
console.log(`bare pipe hand check: ${checks} checks PASS`);
