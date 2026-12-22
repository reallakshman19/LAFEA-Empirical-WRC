/**
 * Cone-to-cylinder junction under external pressure, ASME VIII-1 Appendix 1-8 (src/app/extpressure/cone-junction.js,
 * cone-junction-case.js) against the benchmarks set in docs/EXTERNAL-PRESSURE-MORE.md part 2 before the first run
 * (2026-12-22), tolerances unchanged:
 *  K1 the code's Appendix L example, large end (as a Bentley verification manual reruns it): Q_L, Δ, A_rL, F_L, A_TL, B;
 *  K2 its small end: Q_s, A_rs, A_es, F_s, A_Ts, B (N and A_Ts are the agent's reading, judgement);
 *  K3 the large end's I′_s with the manual's A, and the example's verdict;
 *  K4 the app's own A from CS-2 against the manual's chart reading;
 *  K5 Table 1-8.1; K6 A from B and back; K7 the small end's verdict.
 * Pure arithmetic, about a second.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TABLE_1_8_1, deltaLargeEnd, largeEnd, requiredInertia, smallEnd } from '../src/app/extpressure/cone-junction.js';
import { CONE_DEFAULTS, CONE_LIMITS, runConeJunction } from '../src/app/extpressure/cone-junction-case.js';
import { CS2_TABLE } from '../src/app/extpressure/ug28-tables-more.js';
import { factorAFromB, factorB } from '../src/app/extpressure/ug28.js';
import { DEFAULT_EXT_PRESSURE_CASE, normalizeExtPressureCase } from '../src/app/extpressure/extpressure-case.js';

const rel = (a, b) => a / b - 1;
const within = (a, b, tol, what) =>
  assert.ok(Math.abs(rel(a, b)) <= tol, `${what}: ${a.toPrecision(7)} against ${b.toPrecision(7)} (${(rel(a, b) * 100).toFixed(3)} %, limit ${tol * 100} %)`);
const lines = [];
const PSI = 0.0068948;
const T650F = (650 - 32) / 1.8;

// The example, in its own units (in, psi, lbf/in).
const g = { DL: 202.5, Ds: 50.75, alphaDeg: 29.98, Lc: 150.522, P: 50, Ss: 17500, k: 1, tc: 1.25 };
const L = largeEnd({ ...g, E1: 0.85, f1: 249.901, ts: 1.25, t: 0, tr: 0, LL: 250 });
const S = smallEnd({ ...g, E1: 1, f2: 62.518, ts: 0.375, t: 0.325, tr: 1.017, Ls: 75 });

// K1: the large end.
{
  within(L.Q, 2781.151, 0.001, 'K1 Q_L');
  assert.ok(Math.abs(L.delta - 5.91) <= 0.01, `K1 Δ ${L.delta}`);
  assert.equal(L.needsArea, true, 'K1 Δ below α: area needed');
  within(L.Ar, 10.48, 0.005, 'K1 A_rL');
  within(L.F, 7675.12, 0.001, 'K1 F_L');
  within(L.AT, 250.327, 0.001, 'K1 A_TL');
  within(L.B, 4656.55, 0.001, 'K1 B');
  lines.push(`K1 Q_L ${L.Q.toFixed(3)}, Δ ${L.delta.toFixed(3)}°, A_rL ${L.Ar.toFixed(3)}, F_L ${L.F.toFixed(2)}, A_TL ${L.AT.toFixed(3)}, B ${L.B.toFixed(2)}`);
}

// K2: the small end.
{
  within(S.Q, 696.893, 0.001, 'K2 Q_s');
  within(S.Ar, 0.583, 0.005, 'K2 A_rs');
  within(S.Ae, 0.765, 0.005, 'K2 A_es');
  within(S.F, 7745, 0.001, 'K2 F_s');
  within(S.AT, 108.139, 0.001, 'K2 A_Ts');
  within(S.B, 2726.46, 0.001, 'K2 B');
  assert.equal(S.areaOk, true, 'K2 A_es above A_rs');
  lines.push(`K2 Q_s ${S.Q.toFixed(3)}, A_rs ${S.Ar.toFixed(4)}, A_es ${S.Ae.toFixed(4)}, F_s ${S.F.toFixed(1)}, A_Ts ${S.AT.toFixed(3)}, B ${S.B.toFixed(2)}`);
}

// K3: the manual's A, its I′_s and the example's verdict.
{
  const req = requiredInertia(0.000368, 202.5, L.AT);
  within(req.IsPrime, 346.49, 0.002, 'K3 I′_s');
  within(req.Is, (0.000368 * 202.5 ** 2 * L.AT) / 14, 1e-12, 'K3 I_s');
  assert.ok(64.39 < req.IsPrime, 'K3 the example\'s I′ 64.39 in⁴ fails');
  lines.push(`K3 I′_s ${req.IsPrime.toFixed(2)} in⁴ (346.49); FAIL with 64.39`);
}

// K4: the app's own A from CS-2 at 650 °F.
let K4A;
{
  const fa = factorAFromB('CS-2', T650F, L.B * PSI);
  assert.equal(fa.error, undefined);
  K4A = fa.A;
  within(fa.A, 0.000368, 0.05, 'K4 A from CS-2');
  lines.push(`K4 A ${fa.A.toExponential(4)} (manual 3.68e-4, ${(rel(fa.A, 0.000368) * 100).toFixed(1)} %)`);
}

// K5: Table 1-8.1.
{
  for (const [x, d] of TABLE_1_8_1) assert.equal(deltaLargeEnd(x), d, `K5 row ${x}`);
  assert.equal(deltaLargeEnd(0.0035), 5 + (0.0015 / 0.003) * 2, 'K5 linear between rows');
  assert.equal(deltaLargeEnd(0.5), 60, 'K5 60° from 0.35 on');
  for (let i = 1; i < TABLE_1_8_1.length; i += 1) assert.ok(TABLE_1_8_1[i][1] > TABLE_1_8_1[i - 1][1], 'K5 Δ rises');
  assert.throws(() => deltaLargeEnd(-0.1), /0 or more/u);
  lines.push('K5 Table 1-8.1');
}

// K6: A from B and back, on every CS-2 curve and between curves; above the top refused; left of the curve 2B/E.
{
  for (const T of [...CS2_TABLE.temps.map((r) => r.t), 200, 315, 450]) {
    for (const A of [0.00001, 0.0002, 0.0008, 0.002, 0.01]) {
      const B = factorB('CS-2', T, A).B;
      const back = factorAFromB('CS-2', T, B);
      assert.ok(Math.abs(rel(factorB('CS-2', T, back.A).B, B)) < 1e-9, `K6 CS-2 ${T} °C A ${A}`);
    }
  }
  assert.match(factorAFromB('CS-2', 150, 500).error, /above the top/u, 'K6 B above the chart refused');
  const left = factorAFromB('CS-2', 150, 1);
  assert.ok(left.elastic && Math.abs(rel(left.A, 2 / 200000)) < 1e-9, 'K6 left of the curve: A = 2B/E');
  lines.push('K6 A from B round trip');
}

// K7: the small end's line of support fails with the example's I′ 1.17 in⁴.
{
  const fa = factorAFromB('CS-2', T650F, S.B * PSI);
  const req = requiredInertia(fa.A, 50.75, S.AT);
  assert.ok(req.IsPrime > 1.17, `K7 small end I′_s ${req.IsPrime} above 1.17`);
  lines.push(`K7 small end I′_s ${req.IsPrime.toFixed(2)} in⁴ > 1.17: FAIL as the example`);
}

// The tab's case: the example in mm and MPa gives the same, apart from the FE and the pipe above.
{
  for (const f of ['cone-junction.js', 'cone-junction-case.js']) {
    const src = readFileSync(new URL(`../src/app/extpressure/${f}`, import.meta.url), 'utf8');
    assert.ok(!/from '\.\/extpressure-(fe|case|theory|worker)/u.test(src), `${f} imports nothing from the FE or the theory`);
  }
  const c = normalizeExtPressureCase(DEFAULT_EXT_PRESSURE_CASE);
  assert.deepEqual(c.cone, { ...CONE_DEFAULTS });
  assert.deepEqual(normalizeExtPressureCase({ pipe: {} }).cone, { ...CONE_DEFAULTS }, 'an older case opens with the example');
  const r = runConeJunction(c);
  assert.equal(r.ok, true);
  within(r.large.B / PSI, L.B, 0.001, 'the tab: large end B in MPa');
  within(r.large.A, K4A, 0.002, 'the tab: large end A');
  within(r.large.IsPrime / 25.4 ** 4, requiredInertia(K4A, 202.5, L.AT).IsPrime, 0.003, 'the tab: I′_s in mm⁴');
  assert.equal(r.large.okIp, false, 'the tab: the example fails at the large end');
  assert.equal(r.small.okIp, false, 'the tab: and at the small end');
  assert.equal(r.large.areaKnown, false, 'the tab: large end walls t and t_r blank, the area asked for');
  assert.equal(r.small.areaOk, true);
  const neg = runConeJunction({ ...c, cone: { ...c.cone, f1: -1e6 } });
  assert.equal(neg.ok, true, `a negative F: the case runs (${neg.problems})`);
  assert.match(neg.large.stopped, /not positive/u, 'a negative F stopped, not passed');
  assert.equal(neg.large.okIp, undefined);
  assert.match(runConeJunction({ ...c, cone: { ...c.cone, alphaDeg: 65 } }).problems[0], /above 60/u);
  assert.match(runConeJunction({ ...c, cone: { ...c.cone, Lc: '' } }).problems[0], /Cone slant length/u);
  const small = runConeJunction({ ...c, cone: { ...c.cone, IpL: 1e12 } });
  assert.equal(small.large.okIp, true, 'a large enough I′ passes');
  assert.ok(CONE_LIMITS.some((x) => /Judgement/u.test(x)), 'the small-end reading labelled as judgement');
  lines.push('the tab\'s case');
}

console.log(`wrc-cone-junction-check: ${lines.join('; ')}. PASS`);
