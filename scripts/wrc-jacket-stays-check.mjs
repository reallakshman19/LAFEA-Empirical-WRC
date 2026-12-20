/**
 * Half-pipe jacket (Appendix EE) and stayed plate (UG-47, UG-50) checks (src/app/extpressure/jacket-stays.js) against
 * the benchmarks set in docs/EXTERNAL-PRESSURE-MORE.md before the first run (2026-12-20), tolerances unchanged:
 *  J1 the public external pressure example, half-pipe jacket at 30 psi (its page 24);
 *  J2 the same at 45 psi in the jacket and the vessel (its page 30);
 *  J3 its weld rule;
 *  S1 its stayed plate at 30 psi (page 26); S2 UG-47's formula both ways.
 * The example has known slips elsewhere (docs/EXTERNAL-PRESSURE-MORE.md), so these cross-check, not prove.
 * Pure arithmetic, under a second.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { halfPipeJacket, stayedPlate } from '../src/app/extpressure/jacket-stays.js';
import { JACKET_DEFAULTS, JACKET_STAYS_LIMITS, STAYS_DEFAULTS, runJacketStays } from '../src/app/extpressure/jacket-stays-case.js';
import { DEFAULT_EXT_PRESSURE_CASE, normalizeExtPressureCase } from '../src/app/extpressure/extpressure-case.js';

const within = (a, b, tol, what) =>
  assert.ok(Math.abs(a / b - 1) <= tol, `${what}: ${a.toPrecision(6)} against ${b.toPrecision(6)} (${((a / b - 1) * 100).toFixed(3)} %, limit ${tol * 100} %)`);
const lines = [];

// The example, in its own units (in, psi).
const jacket = { Do: 48, tv: 0.188, Sv: 18350, E: 0.7, Dp: 3.5, tp: 0.189, Sp: 17100, K: 105, ws: 0.313 };

// J1: 30 psi in the jacket, none in the vessel.
{
  const r = halfPipeJacket({ ...jacket, P: 0, P1: 30 });
  within(r.R, 23.812, 0.001, 'J1 R');
  within(r.F, 27525, 0.001, 'J1 F');
  within(r.Pallow, 262, 0.005, 'J1 P′');
  assert.ok(r.pipeT >= 0.0025 && r.pipeT < 0.0035, `J1 half-pipe wall ${r.pipeT} (0.003 printed)`);
  assert.equal(r.jacketOk, true);
  assert.equal(r.shellOk, null, 'J1 no vessel pressure: no shell line');
  const doubleK = halfPipeJacket({ ...jacket, K: 210, P: 0, P1: 30 });
  assert.ok(Math.abs(doubleK.Pallow * 2 - r.Pallow) < 1e-9, 'J1 P′ = F / K: twice K, half P′');
  lines.push(`J1 F ${r.F.toFixed(0)} psi, P′ ${r.Pallow.toFixed(1)} psi (262), half-pipe t ${r.pipeT.toFixed(4)} in`);
}

// J2: 45 psi in both.
{
  const r = halfPipeJacket({ ...jacket, P: 45, P1: 45 });
  within(r.Sprime, 2850, 0.001, 'J2 S′');
  within(r.F, 24675, 0.001, 'J2 F');
  within(r.Pallow, 235, 0.005, 'J2 P′');
  assert.ok(r.shellT >= 0.0835 && r.shellT < 0.0845, `J2 shell wall ${r.shellT} (0.084 printed)`);
  assert.ok(r.pipeT >= 0.0045 && r.pipeT < 0.0055, `J2 half-pipe wall ${r.pipeT} (0.005 printed)`);
  lines.push(`J2 S′ ${r.Sprime.toFixed(0)}, F ${r.F.toFixed(0)}, P′ ${r.Pallow.toFixed(1)} psi (235), shell t ${r.shellT.toFixed(4)} in`);
}

// J3: the weld rule; and S′ is never negative, F never above 1.5·S.
{
  const r = halfPipeJacket({ ...jacket, P: 0, P1: 30 });
  within(r.wsMin, 0.266, 0.005, 'J3 weld leg');
  assert.equal(r.weldOk, true);
  const pulled = halfPipeJacket({ ...jacket, P: 0, Sextra: -5000, P1: 30 });
  assert.equal(pulled.Sprime, 0, 'J3 S′ compressive taken as 0');
  assert.equal(pulled.F, 1.5 * 18350, 'J3 F not above 1.5·S');
  lines.push(`J3 weld leg ${r.wsMin.toFixed(4)} in (0.266)`);
}

// S1, S2: the stayed plate.
{
  const r = stayedPlate({ t: 0.164, P: 30, S: 18350, C: 2.2, p: 6, h: 6, v: 6, d: 0.5, Sstay: 18350 });
  within(r.pMax, 6.016, 0.001, 'S1 largest pitch');
  assert.equal(r.load, 1080, 'S1 pin load');
  within(r.stress, 5500, 0.001, 'S1 pin stress');
  assert.equal(r.plateOk, true);
  const back = stayedPlate({ t: r.tRequired, P: 30, S: 18350, C: 2.2, p: 6, h: 6, v: 6, d: 0.5 });
  assert.ok(Math.abs(back.pMax - 6) < 1e-12, 'S2 t from p, then p from that t');
  assert.equal(back.stayOk, null, 'S2 no stay allowable: no stay verdict');
  lines.push(`S1 pitch ${r.pMax.toFixed(3)} in (6.016), load ${r.load} lb, stress ${r.stress.toFixed(0)} psi`);
}

// The tab's case: the example in mm and MPa gives the same answers; nothing read from the pipe, UG-28 or the FE.
{
  for (const f of ['jacket-stays.js', 'jacket-stays-case.js']) {
    const src = readFileSync(new URL(`../src/app/extpressure/${f}`, import.meta.url), 'utf8');
    assert.ok(!/from '\.\/(extpressure-(fe|case|theory|worker)|ug28)/u.test(src), `${f} imports nothing from the FE, the theory or UG-28`);
  }
  const c = normalizeExtPressureCase(DEFAULT_EXT_PRESSURE_CASE);
  assert.deepEqual(c.jacket, { ...JACKET_DEFAULTS }, 'the case holds the jacket inputs');
  assert.deepEqual(c.stays, { ...STAYS_DEFAULTS }, 'the case holds the stayed plate inputs');
  const old = normalizeExtPressureCase({ pipe: { outsideDiameter: 500 } });
  assert.deepEqual(old.jacket, { ...JACKET_DEFAULTS }, 'a case saved before these checks opens with the example');
  const r = runJacketStays(c);
  assert.equal(r.jacket.ok, true);
  assert.equal(r.jacket.needsK, true, 'K blank in the example: asked for');
  assert.ok(Number.isNaN(r.jacket.Pallow));
  const withK = runJacketStays({ ...c, jacket: { ...c.jacket, K: 105 } });
  within(withK.jacket.Pallow / 0.0068948, 262, 0.005, 'the tab: P′ in MPa');
  within(r.stays.pMax / 25.4, 6.016, 0.001, 'the tab: largest pitch in mm');
  within(r.stays.stress / 0.0068948, 5500, 0.002, 'the tab: pin stress in MPa');
  const bad = runJacketStays({ ...c, jacket: { ...c.jacket, tv: '' }, stays: { ...c.stays, C: 0 } });
  assert.equal(bad.jacket.ok, false);
  assert.match(bad.jacket.problems[0], /Shell wall used/u, 'a missing input named in words');
  assert.match(bad.stays.problems[0], /Factor C/u);
  assert.ok(JACKET_STAYS_LIMITS.some((s) => /Appendix 1-8/u.test(s)), 'the cone junction named as not built');
  lines.push('the tab\'s case');
}

console.log(`wrc-jacket-stays-check: ${lines.join('; ')}. PASS`);
