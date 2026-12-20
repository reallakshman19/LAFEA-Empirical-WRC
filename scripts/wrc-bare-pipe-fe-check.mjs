/**
 * Bare pipe on a bearing, the shell FE (src/app/barepipe/barepipe-fe.js).
 *  1. The model: the footprint's load adds up to the bearing load; support reactions balance it (1e-8); strain energy
 *     equals the work done (1e-8); an odd number of lines round the pipe (the shell core has a zero-stiffness mode with
 *     an even number, see the model's notes); the pad's elements carry the pad.
 *  Benchmarks, criteria set before the runs (2026-12-19, docs/BARE-PIPE.md). Misses are recorded, not refitted; each
 *  value is also frozen (±1 percentage point) so a change is seen.
 *  B1. A band all round a long cylinder (Timoshenko and Woinowsky-Krieger, exact): R 100, t 2, the band √(R·t)/2 wide.
 *      Bending stress and deflection at the centre within 3 %. Level 2: −2.2 % and −1.9 %, pass. Level 1: −3.7 % and
 *      −2.3 %, the bending a miss.
 *  B2. The pinched cylinder with end diaphragms (MacNeal and Harder 1985; 1.8248e-5): within 5 %. Level 1: −8.7 %,
 *      a miss (level 2 −8.1 %; 88,000 unknowns −7.4 %; it converges slowly).
 *  B4. A 20 × 20 mm patch on R 100, t 2, 600 mm long, against the series (barepipe-series.js, itself within 0.1 % of
 *      B2's reference): the bending stress at the patch's centre, round and along the pipe, within 10 %. Level 1:
 *      round −9.6 %, pass; along −15.6 %, a miss.
 *  E.  The CRF workbook's example (4 in, 3.05 wall, bearing 100 × 1.778, 1,000 N): level 0 and 1, the peak against the
 *      series (−4.6 % and −4.3 %), and the mesh change (under 1 %). No tolerance was set beforehand; frozen.
 */
import assert from 'node:assert/strict';
import { buildBarePipeFe, barePipeFeProblems, barePipeFeSpec, solveBarePipeFe } from '../src/app/barepipe/barepipe-fe.js';
import { cylinderSeries, longCylinderBand } from '../src/app/barepipe/barepipe-series.js';
import { DEFAULT_BARE_PIPE_CASE, feBarePipeInput, shellTheory } from '../src/app/barepipe/barepipe-case.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const rel = (a, b) => a / b - 1;
const pct = (v) => `${(v * 100).toFixed(1)} %`;
const frozen = (value, observed, what) => assert.ok(Math.abs(value - observed) <= 0.01, `${what}: ${pct(value)}, frozen at ${pct(observed)}`);

// 1. The model.
{
  const input = { ...feBarePipeInput(DEFAULT_BARE_PIPE_CASE), pad: { thickness: 6, length: 150, width: 60 } };
  assert.deepEqual(barePipeFeProblems(input), []);
  const spec = barePipeFeSpec(input);
  const fe = buildBarePipeFe(spec, { level: 0 });
  assert.equal(fe.ns % 2, 1, 'an odd number of lines round the pipe');
  const sizes = [...fe.nodal.values()].reduce((s, f) => s + Math.hypot(...f), 0);
  assert.ok(Math.abs(sizes - 1000) < 1e-9, `the nodal loads add up to the bearing load: ${sizes}`);
  assert.ok(fe.elements.some((e) => e.sourceReference === 'pad' && Math.abs(e.thickness - (spec.T + 6)) < 1e-12), 'pad elements');
  const r = solveBarePipeFe(spec, { level: 0 });
  assert.ok(r.checks.reactionError < 1e-8, `reactions ${r.checks.reactionError}`);
  assert.ok(r.checks.energyError < 1e-8, `energy ${r.checks.energyError}`);
  assert.ok(r.peakBeyondPad && r.peakBeyondPad.intensity < r.peak.intensity + 1e-9);
  assert.ok(barePipeFeProblems({ OD: 114.3, T: 3, length: 100, width: 2, load: 1, pad: { thickness: 6, length: 50, width: 60 } }).length === 1, 'a pad shorter than the bearing is refused');
  ok(`1 the model: load, reactions (${r.checks.reactionError.toExponential(1)}), energy, odd lines round, the pad`);
}

// B1. A band all round a long cylinder.
{
  const R = 100; const t = 2; const E = 200000; const P = 10; const Lp = 600;
  const c = 0.5 * Math.sqrt(R * t);
  const ex = longCylinderBand({ R, t, E, nu: 0.3, P, c });
  const spec = { Rm: R, T: t, Lp, loads: [{ x0: Lp / 2, theta0: 0, c1: Math.PI * R, c2: c / 2, F: P * 2 * Math.PI * R }], pad: null };
  const out = {};
  for (const level of [1, 2]) {
    const r = solveBarePipeFe(spec, { level });
    out[level] = { b: rel((r.centre.in.x - r.centre.out.x) / 2, ex.bending), w: rel(r.centre.inwardDeflection, ex.w), m: (r.centre.in.x + r.centre.out.x) / 2 };
    assert.ok(Math.abs(out[level].m) < 0.05 * ex.bending, 'no stress along the pipe but bending (the beam part is zero for a band)');
  }
  assert.ok(Math.abs(out[2].b) <= 0.03 && Math.abs(out[2].w) <= 0.03, 'B1 passes at level 2');
  frozen(out[2].b, -0.0218, 'B1 bending, level 2'); frozen(out[2].w, -0.0187, 'B1 deflection, level 2');
  frozen(out[1].b, -0.0371, 'B1 bending, level 1'); frozen(out[1].w, -0.0228, 'B1 deflection, level 1');
  ok(`B1 band round a long cylinder (criterion 3 %): level 2 bending ${pct(out[2].b)}, deflection ${pct(out[2].w)}, pass; level 1 ${pct(out[1].b)}, ${pct(out[1].w)}`);
}

// B2. The pinched cylinder.
{
  const r = solveBarePipeFe({ Rm: 300, T: 3, Lp: 600, loads: [{ x0: 300, theta0: 0, c1: 0, c2: 0, F: 1 }, { x0: 300, theta0: Math.PI, c1: 0, c2: 0, F: 1 }], pad: null }, { level: 1, elasticModulus: 3e6 });
  const e = rel(r.centre.inwardDeflection, 1.8248e-5);
  assert.ok(!(Math.abs(e) <= 0.05), 'B2 is a recorded miss: if it passes now, update docs/BARE-PIPE.md');
  frozen(e, -0.0867, 'B2 level 1');
  ok(`B2 pinched cylinder (criterion 5 %): level 1 ${pct(e)}, a recorded miss`);
}

// B4. A patch against the series.
{
  const R = 100; const t = 2; const Lp = 600;
  const ld = { x0: 300, theta0: 0, c1: 10, c2: 10, F: 1000 };
  const s = cylinderSeries({ R, t, Lp, E: 200000, nu: 0.3, loads: [ld], points: [{ x: 300, theta: 0 }], m: 1500, n: 1500 })[0];
  const r = solveBarePipeFe({ Rm: R, T: t, Lp, loads: [ld], pad: null }, { level: 1 });
  const bh = rel((r.centre.in.h - r.centre.out.h) / 2, (s.in.h - s.out.h) / 2);
  const bx = rel((r.centre.in.x - r.centre.out.x) / 2, (s.in.x - s.out.x) / 2);
  assert.ok(Math.abs(bh) <= 0.10, 'B4 round the pipe passes');
  assert.ok(!(Math.abs(bx) <= 0.10), 'B4 along the pipe is a recorded miss: if it passes now, update docs/BARE-PIPE.md');
  frozen(bh, -0.096, 'B4 round'); frozen(bx, -0.156, 'B4 along');
  ok(`B4 patch against the series (criterion 10 %): bending round ${pct(bh)}, pass; along ${pct(bx)}, a recorded miss`);
}

// E. The workbook example.
{
  const spec = barePipeFeSpec(feBarePipeInput(DEFAULT_BARE_PIPE_CASE));
  const series = shellTheory(DEFAULT_BARE_PIPE_CASE).governing.intensity;
  const [r0, r1] = [0, 1].map((level) => solveBarePipeFe(spec, { level }));
  const e0 = rel(r0.peak.intensity, series);
  const e1 = rel(r1.peak.intensity, series);
  frozen(e0, -0.046, 'example level 0'); frozen(e1, -0.043, 'example level 1');
  assert.ok(Math.abs(rel(r1.peak.intensity, r0.peak.intensity)) < 0.01, 'mesh change under 1 %');
  assert.ok(Math.abs(r1.peak.along) < 2 && Math.abs(r1.peak.around) < 2 && r1.peak.surface === 'outside', 'the peak under the bearing\'s centre, outside');
  ok(`E the workbook example: FE ${r0.peak.intensity.toFixed(2)} / ${r1.peak.intensity.toFixed(2)} MPa (levels 0, 1) against the series ${series.toFixed(2)} (${pct(e0)}, ${pct(e1)})`);
}
console.log(`bare pipe FE: ${checks} checks PASS`);
