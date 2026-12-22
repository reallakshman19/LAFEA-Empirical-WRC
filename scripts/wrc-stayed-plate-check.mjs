/**
 * Stayed plate check (UG-47(a), UG-50; src/app/extpressure/stayed-plate.js) against the benchmarks set in
 * docs/EXTERNAL-PRESSURE-MORE.md before the first run (2026-12-20), tolerances unchanged:
 *  S1 the public external pressure example's stayed plate at 30 psi (its page 26); S2 UG-47's formula both ways.
 * The example has known slips elsewhere (docs/EXTERNAL-PRESSURE-MORE.md), so this cross-checks, not proves.
 * Pure arithmetic, under a second.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stayedPlate } from '../src/app/extpressure/stayed-plate.js';
import { STAYS_DEFAULTS, STAYS_LIMITS, runStayedPlate } from '../src/app/extpressure/stayed-plate-case.js';
import { DEFAULT_EXT_PRESSURE_CASE, normalizeExtPressureCase } from '../src/app/extpressure/extpressure-case.js';

const within = (a, b, tol, what) =>
  assert.ok(Math.abs(a / b - 1) <= tol, `${what}: ${a.toPrecision(6)} against ${b.toPrecision(6)} (${((a / b - 1) * 100).toFixed(3)} %, limit ${tol * 100} %)`);
const lines = [];

// S1, S2: the example, in its own units (in, psi).
{
  const r = stayedPlate({ t: 0.164, P: 30, S: 18350, C: 2.2, p: 6, h: 6, v: 6, d: 0.5, Sstay: 18350 });
  within(r.pMax, 6.016, 0.001, 'S1 largest pitch');
  assert.equal(r.load, 1080, 'S1 pin load');
  within(r.stress, 5500, 0.001, 'S1 pin stress');
  assert.equal(r.plateOk, true);
  assert.equal(r.stayOk, true);
  const back = stayedPlate({ t: r.tRequired, P: 30, S: 18350, C: 2.2, p: 6, h: 6, v: 6, d: 0.5 });
  assert.ok(Math.abs(back.pMax - 6) < 1e-12, 'S2 t from p, then p from that t');
  assert.equal(back.stayOk, null, 'S2 no stay allowable: no stay verdict');
  const wide = stayedPlate({ t: 0.164, P: 30, S: 18350, C: 2.2, p: 6.1, h: 6, v: 6, d: 0.5 });
  assert.equal(wide.plateOk, false, 'S2 a pitch above the largest fails');
  lines.push(`S1 pitch ${r.pMax.toFixed(3)} in (6.016), load ${r.load} lb, stress ${r.stress.toFixed(0)} psi`);
}

// The tab's case: the example in mm and MPa gives the same answers; nothing read from the pipe, UG-28 or the FE.
{
  for (const f of ['stayed-plate.js', 'stayed-plate-case.js']) {
    const src = readFileSync(new URL(`../src/app/extpressure/${f}`, import.meta.url), 'utf8');
    assert.ok(!/from '\.\/(extpressure-(fe|case|theory|worker)|ug28)/u.test(src), `${f} imports nothing from the FE, the theory or UG-28`);
  }
  const c = normalizeExtPressureCase(DEFAULT_EXT_PRESSURE_CASE);
  assert.deepEqual(c.stays, { ...STAYS_DEFAULTS }, 'the case holds the stayed plate inputs');
  const old = normalizeExtPressureCase({ pipe: { outsideDiameter: 500 } });
  assert.deepEqual(old.stays, { ...STAYS_DEFAULTS }, 'a case saved before this check opens with the example');
  assert.equal('jacket' in c, false, 'no half-pipe jacket inputs (dropped on the owner\'s word, 2026-12-20)');
  const r = runStayedPlate(c);
  assert.equal(r.ok, true);
  within(r.pMax / 25.4, 6.016, 0.001, 'the tab: largest pitch in mm');
  within(r.stress / 0.0068948, 5500, 0.002, 'the tab: pin stress in MPa');
  const bad = runStayedPlate({ ...c, stays: { ...c.stays, C: 0 } });
  assert.equal(bad.ok, false);
  assert.match(bad.problems[0], /Factor C/u, 'a missing input named in words');
  assert.ok(STAYS_LIMITS.some((s) => /Appendix 1-8/u.test(s)), 'the cone junction named as not built');
  lines.push('the tab\'s case');
}

console.log(`wrc-stayed-plate-check: ${lines.join('; ')}. PASS`);
