/**
 * Bare pipe on a bearing, the shell-theory series (src/app/barepipe/barepipe-series.js): Bijlaard's double Fourier
 * series with Morley's equation, for radial loads on a cylinder held round at its ends by diaphragms.
 * Criteria set before the runs (2026-12-19, docs/BARE-PIPE.md), and the results:
 *  B2s. The pinched cylinder with end diaphragms (MacNeal and Harder 1985; reference 1.8248e-5, Belytschko et al. 1985,
 *       from Flügge's series): R 300, L 600, t 3, E 3e6, ν 0.3, P 1 at two opposite points. Within 3 %. Observed +0.06 %.
 *  B3.  A load all round a long cylinder (Timoshenko and Woinowsky-Krieger, the long cylinder under a load along a
 *       circular section, integrated over a band): bending stress and deflection at the centre within 1 %.
 *       Observed +0.14 % and +0.30 %.
 * Added after those (no tolerance set beforehand, so frozen at the observed values ±2 percentage points):
 *  W.   WRC 537's curves for a square patch (the calculator in this repo, rectangular attachment, radial load only,
 *       β1 = β2 = 0.1, γ 50): its stresses at point C (round the pipe) against the series at the patch's centre, on a
 *       cylinder 8 radii long. Observed: round the pipe +1.3 % (outside) and +3.4 % (inside), along it −4.0 % and
 *       +4.5 %. The series depends a little on the length (round the pipe, outside: 200.5, 206.5, 210.2 and 216.9 MPa
 *       for 4, 6, 8 and 30 radii); WRC 537 has no length.
 *  L.   The workbook example's stress at the bearing hardly depends on how far away the ends are: 2 to 40 outside
 *       diameters each side within 1 %.
 *  T.   The tab's term counts: doubling them changes the example's governing stress by under 0.1 %.
 */
import assert from 'node:assert/strict';
import { beamStress, cylinderSeries, longCylinderBand } from '../src/app/barepipe/barepipe-series.js';
import { barePipeFeSpec } from '../src/app/barepipe/barepipe-fe.js';
import { DEFAULT_BARE_PIPE_CASE, feBarePipeInput, seriesTerms, shellTheory } from '../src/app/barepipe/barepipe-case.js';
import { DEFAULT_CASE, calculateWrc537 } from '../src/app/wrc/wrc-calc.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const rel = (a, b) => a / b - 1;
const pct = (v) => `${(v * 100).toFixed(2)} %`;

// B2s. The pinched cylinder.
{
  const s = cylinderSeries({ R: 300, t: 3, Lp: 600, E: 3e6, nu: 0.3, loads: [{ x0: 300, theta0: 0, c1: 0, c2: 0, F: 1 }, { x0: 300, theta0: Math.PI, c1: 0, c2: 0, F: 1 }], points: [{ x: 300, theta: 0 }], m: 801, n: 800 })[0];
  const e = rel(s.w, 1.8248e-5);
  assert.ok(Math.abs(e) <= 0.03, `pinched cylinder ${pct(e)}`);
  assert.ok(Math.abs(e - 0.0006) < 0.001, `as observed: ${pct(e)}`);
  ok(`B2s pinched cylinder: ${s.w.toExponential(5)} against 1.8248e-5 (${pct(e)}; criterion 3 %)`);
}

// B3. A band all round a long cylinder.
{
  const R = 100; const t = 2; const E = 200000; const P = 10; const Lp = 2000;
  const c = 0.5 * Math.sqrt(R * t);
  const ex = longCylinderBand({ R, t, E, nu: 0.3, P, c });
  const s = cylinderSeries({ R, t, Lp, E, nu: 0.3, loads: [{ x0: Lp / 2, theta0: 0, c1: Math.PI * R, c2: c / 2, F: P * 2 * Math.PI * R }], points: [{ x: Lp / 2, theta: 0 }], m: 20000, n: 0 })[0];
  const eb = rel((s.in.x - s.out.x) / 2, ex.bending);
  const ew = rel(s.w, ex.w);
  assert.ok(Math.abs(eb) <= 0.01 && Math.abs(ew) <= 0.01, `band ${pct(eb)} ${pct(ew)}`);
  // The line-load limit gives the workbook's constant: σ = 6·(f/4β)/t² = 1.5/[3(1−ν²)]^¼ · f·√R/t^1.5.
  const line = longCylinderBand({ R, t, E, nu: 0.3, P, c: 1e-6 });
  assert.ok(Math.abs((6 * line.M) / t ** 2 / ((P * Math.sqrt(R)) / t ** 1.5) - 1.5 / (3 * 0.91) ** 0.25) < 1e-6);
  ok(`B3 band round a long cylinder: bending ${pct(eb)}, deflection ${pct(ew)} (criterion 1 %)`);
}

// W. WRC 537's square patch.
{
  const R = 100; const t = 2; const Lp = 8 * R;
  const wrc = calculateWrc537({ ...DEFAULT_CASE, shellOutsideDiameter: 2 * R + t, shellThickness: t, attachmentType: 'RECTANGULAR', attachmentLength: 20, attachmentWidth: 20, attachmentOutsideDiameter: '', cylinderLength: Lp, attachmentStation: Lp / 2, loads: { P: -1000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } });
  assert.ok(wrc.ok);
  const at = (loc) => wrc.rows.find((r) => r.location === loc);
  const s = cylinderSeries({ R, t, Lp, E: 200000, nu: 0.3, loads: [{ x0: Lp / 2, theta0: 0, c1: 10, c2: 10, F: 1000 }], points: [{ x: Lp / 2, theta: 0 }], m: 1000, n: 1500 })[0];
  const b = beamStress({ R, t, Lp, loads: [{ x0: Lp / 2, theta0: 0, c1: 10, c2: 10, F: 1000 }] }, Lp / 2, 0);
  // WRC 537's sign for an inward load is the opposite of the series': compare sizes.
  const pairs = [['round, outside', Math.abs(s.out.h), Math.abs(at('Cu').circumferential), 0.013], ['round, inside', Math.abs(s.in.h), Math.abs(at('Cl').circumferential), 0.034],
    ['along, outside', Math.abs(s.out.x - b), Math.abs(at('Cu').longitudinal), 0.040], ['along, inside', Math.abs(s.in.x - b), Math.abs(at('Cl').longitudinal), 0.045]];
  for (const [what, series, w, observed] of pairs) {
    const e = Math.abs(rel(series, w));
    assert.ok(Math.abs(e - observed) <= 0.02, `${what}: ${series} vs WRC 537 ${w} (${pct(e)})`);
  }
  ok(`W WRC 537 square patch β 0.1, γ 50: ${pairs.map(([w, s1, w1]) => `${w} ${pct(rel(s1, w1))}`).join(', ')}`);
}

// L. The ends' distance, and T. the term counts, on the workbook example.
{
  const input = feBarePipeInput(DEFAULT_BARE_PIPE_CASE);
  const value = (side, mult = 1) => {
    const spec = barePipeFeSpec({ ...input, pipeLength: input.length + 2 * side * input.OD });
    const ld = spec.loads[0];
    const terms = seriesTerms(spec);
    const s = cylinderSeries({ R: spec.Rm, t: spec.T, Lp: spec.Lp, E: 200000, nu: 0.3, loads: spec.loads, points: [{ x: ld.x0, theta: 0 }], m: terms.m * mult, n: terms.n * mult })[0];
    return Math.abs(s.out.h);
  };
  const base = shellTheory(DEFAULT_BARE_PIPE_CASE).governing.intensity;
  for (const side of [2, 5, 10, 20, 40]) assert.ok(Math.abs(rel(value(side), base)) < 0.01, `ends ${side} OD away`);
  assert.ok(Math.abs(rel(value(3, 2), base)) < 0.001, 'doubled terms');
  assert.ok(Math.abs(base - 53.28) < 0.05, `the example at the bearing: ${base}`);
  ok(`L, T the example: ${base.toFixed(2)} MPa at the bearing, within 1 % for ends 2 to 40 OD away, and with doubled terms`);
}
console.log(`bare pipe series: ${checks} checks PASS`);
