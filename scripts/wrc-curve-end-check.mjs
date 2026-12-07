/**
 * Step E5: checks the optional "hold at the last plotted point" mode (decision 20).
 *
 *  1. Off (the default): every example and every refusal is exactly as before, and an older file with no setting
 *     gives the same result; with the mode on, a case inside every curve is unchanged.
 *  2. Round attachment, β past 0.05–0.5: the curves are read at 0.05 or 0.5 and the formula keeps the real β, so a
 *     radial load gives the stresses of the β = 0.5 case and a moment those stresses × 0.5/β.
 *  3. γ past 5–300: the curves are read on the end row (the core's own ordinates at γ = 300).
 *  4. Rectangular: each term past the range is read at its curve's end; β1/β2 and torsion still refuse.
 *  5. Sphere: each chart curve is read at the end of its own U range; the nozzle chart grid still refuses.
 *  6. Labels: the tier, the method line, the first note, a pad's worse location, the vessel table; FE is unchanged.
 *  7. Files and reports: a shell key kept through the vessel file and a units switch; the report is byte-identical
 *     with the mode off and lists each held read with it on.
 */
import assert from 'node:assert/strict';
import {
  DEFAULT_CASE, EXAMPLE_CASES, WRC_CURVE_END, WRC_CURVE_END_TEXT, WRC_ML_FIGURES, WRC_TIER_TEXT,
  calculateWrc537, calculateWrc537Cases, calculateWrcAttachment, wrcFeReference, wrcTierText,
} from '../src/app/wrc/wrc-calc.js';
import {
  EMP1_WRC537_TABLE5_REQUIRED_FIGURES, buildEmp1Wrc537InterpolatedTable5Ordinates, evaluateEmp1Wrc537InterpolatedOrdinate,
} from '../src/core/emp1/emp1-wrc537-cylindrical-gamma-interpolation.js';
import { emp1Wrc537SphCurveRange, emp1Wrc537SphCurveValue } from '../src/core/emp1/emp1-wrc537-spherical.js';
import { attachmentMethod } from '../src/app/wrc/vessel-methods.js';
import { SHELL_KEYS, caseFor, normalizeCase, vesselFile, vesselFromCase, vesselFromFile } from '../src/app/wrc/vessel-model.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';
import { convertCaseUnits } from '../src/app/wrc/wrc-units.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`  ok  ${name}`); };
const close = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${label}: ${a} vs ${b}`);
const at = new Date('2026-12-07T00:00:00Z');
const hold = (c) => ({ ...c, curveEnd: 'HOLD' });
const withoutKey = (c) => { const x = { ...c }; delete x.curveEnd; return x; };
const strip = (r) => JSON.stringify(r, (k, v) => (k === 'input' ? undefined : v));
const BETA_DOMAIN = { basis: 'OWNER_DECLARED', minimum: 0.05, maximum: 0.5 };

// The default shell: OD 1000, t 12, so T = 12 and Rm = 494 (γ 41.2). β = 0.875·r0/Rm.
const shell = { ...DEFAULT_CASE };
const Rm = 494;
const odAtBeta = (beta) => 2 * beta * Rm / 0.875;
const only = (load, value) => ({ P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0, [load]: value });

// 1. Off -------------------------------------------------------------------------------------------------------------
check('off: every example and refusal as before; an older file the same; on, a case inside the curves unchanged', () => {
  assert.equal(DEFAULT_CASE.curveEnd, 'REFUSE');
  assert.deepEqual(Object.keys(WRC_CURVE_END), ['REFUSE', 'HOLD']);
  for (const [name, example] of Object.entries(EXAMPLE_CASES)) {
    const c = { ...DEFAULT_CASE, ...example };
    const now = strip(calculateWrc537Cases(c));
    assert.equal(now, strip(calculateWrc537Cases(withoutKey(c))), `${name}: an older file`);
    assert.equal(now, strip(calculateWrc537Cases(hold(c))), `${name}: inside every curve, the hold changes nothing`);
  }
  const refused = [
    { ...shell, attachmentOutsideDiameter: 700 },
    { ...shell, shellOutsideDiameter: 4000, shellThickness: 6, attachmentOutsideDiameter: 600 },
    { ...shell, attachmentType: 'RECTANGULAR', attachmentLength: 600, attachmentWidth: 500, loads: only('P', 1000) },
    { ...shell, shellType: 'SPHERE', attachmentType: 'TRUNNION', attachmentOutsideDiameter: 420 },
  ];
  for (const c of refused) {
    const r = calculateWrc537(c);
    assert.equal(r.ok, false);
    assert.ok(!('held' in r));
    assert.equal(strip(r), strip(calculateWrc537(withoutKey(c))));
  }
});

// 2. Round, β ------------------------------------------------------------------------------------------------------
check('round, β past 0.05–0.5: read at the end, the formula keeps the real β', () => {
  for (const [od, end] of [[700, 0.5], [40, 0.05]]) {
    const beta = 0.875 * (od / 2) / Rm;
    const ref = { ...shell, attachmentOutsideDiameter: odAtBeta(end) };
    const c = { ...shell, attachmentOutsideDiameter: od };
    // Radial load: σ = ordinate · P/(Rm·T) (membrane) or 6·ordinate·P/T² (bending), no β, so the β-end case exactly.
    const p = calculateWrc537(hold({ ...c, loads: only('P', -2000) }));
    const pRef = calculateWrc537({ ...ref, loads: only('P', -2000) });
    assert.equal(p.tier, 'HELD');
    assert.deepEqual(p.held.map((h) => [h.quantity, h.heldAt]), [['β', end]]);
    close(p.held[0].value, beta, 1e-12, 'β');
    p.rows.forEach((row, i) => {
      close(row.circumferential, pRef.rows[i].circumferential, 1e-12, `P σφ ${row.location}`);
      close(row.longitudinal, pRef.rows[i].longitudinal, 1e-12, `P σx ${row.location}`);
    });
    // A moment: σ = ordinate · M/(Rm²·β·T), so the β-end stresses × end/β.
    for (const load of ['Mc', 'Ml']) {
      const m = calculateWrc537(hold({ ...c, loads: only(load, 5e3) }));
      const mRef = calculateWrc537({ ...ref, loads: only(load, 5e3) });
      m.rows.forEach((row, i) => {
        close(row.circumferential, mRef.rows[i].circumferential * end / beta, 1e-12, `${load} σφ ${row.location}`);
        close(row.longitudinal, mRef.rows[i].longitudinal * end / beta, 1e-12, `${load} σx ${row.location}`);
      });
    }
  }
});

// 3. γ ------------------------------------------------------------------------------------------------------------
check('γ past 5–300: the curves are read on the end row', () => {
  const thin = { ...shell, shellOutsideDiameter: 4000, shellThickness: 6, attachmentOutsideDiameter: 600 };
  const r = calculateWrc537(hold(thin));
  assert.equal(r.ok, true);
  assert.equal(r.tier, 'HELD');
  assert.deepEqual(r.held.map((h) => [h.quantity, h.heldAt]), [['γ', 300]]);
  close(r.held[0].value, 1997 / 6, 1e-12, 'γ');
  assert.equal(r.gammaClass.exact, 300);
  const core = buildEmp1Wrc537InterpolatedTable5Ordinates({
    variant: 'ORIGINAL', gamma: 300, beta: r.geometry.beta, coordinate: 'LINEAR_GAMMA', betaDomain: BETA_DOMAIN, longitudinalMomentFigures: WRC_ML_FIGURES,
  });
  assert.deepEqual(r.ordinates, core.ordinates);
  const thick = calculateWrc537(hold({ ...shell, shellOutsideDiameter: 300, shellThickness: 40, attachmentOutsideDiameter: 60 }));
  assert.deepEqual(thick.held.map((h) => [h.quantity, h.heldAt]), [['γ', 5]]);
  assert.equal(thick.gammaClass.exact, 5);
});

// 4. Rectangular ---------------------------------------------------------------------------------------------------
check('rectangular: each term past the range at its curve end; β1/β2 and torsion still refuse', () => {
  const lug = { ...shell, attachmentType: 'RECTANGULAR', attachmentLength: 600, attachmentWidth: 500, loads: only('P', 1000) };
  for (const loads of [only('P', 1000), { ...only('Mc', 1e3), Ml: 1e3 }]) {
    const r = calculateWrc537(hold({ ...lug, loads }));
    assert.equal(r.ok, true);
    assert.equal(r.tier, 'HELD');
    let n = 0;
    for (const family of ['circ', 'long']) {
      for (const [key, p] of Object.entries(r.provenance[family])) {
        if (p.unused) continue;
        if (p.beta >= 0.05 && p.beta <= 0.5) { assert.ok(!('heldAt' in p), key); continue; }
        n += 1;
        assert.equal(p.heldAt, p.beta < 0.05 ? 0.05 : 0.5);
        const ev = evaluateEmp1Wrc537InterpolatedOrdinate({
          figure: p.figure, variant: 'ORIGINAL', gamma: r.geometry.gamma, beta: p.heldAt, coordinate: 'LINEAR_GAMMA',
          betaDomain: BETA_DOMAIN, figures: [...EMP1_WRC537_TABLE5_REQUIRED_FIGURES, WRC_ML_FIGURES.circumferential, WRC_ML_FIGURES.longitudinal],
        });
        assert.equal(p.y, ev.y, key);
        const magnitude = Math.abs(ev.y) * p.factor;
        close(r.ordinates[family][key], p.load === 'P' ? magnitude : magnitude / p.beta, 1e-12, `${family}.${key}: the real β`);
      }
    }
    assert.ok(n > 0);
    assert.ok(r.held.length > 0 && r.held.every((h) => h.quantity === 'β'));
  }
  const narrow = calculateWrc537(hold({ ...lug, attachmentWidth: 100 }));
  assert.equal(narrow.ok, false);
  assert.equal(narrow.reasons[0].kind, 'RATIO');
  const twisted = calculateWrc537(hold({ ...lug, loads: { ...only('P', 1000), Mt: 100 } }));
  assert.equal(twisted.ok, false);
  assert.equal(twisted.reasons[0].kind, 'TORSION');
});

// 5. Sphere ----------------------------------------------------------------------------------------------------------
check('sphere: each curve at the end of its own U range; the nozzle chart grid still refuses', () => {
  const sph = { ...shell, shellType: 'SPHERE', attachmentType: 'TRUNNION' };
  for (const od of [420, 3]) {
    const r = calculateWrc537(hold({ ...sph, attachmentOutsideDiameter: od }));
    assert.equal(r.ok, true);
    assert.equal(r.tier, 'HELD');
    assert.ok(r.tierText.endsWith(WRC_CURVE_END_TEXT));
    assert.equal(r.held.length, 8, 'P and M, four curves each');
    for (const h of r.held) {
      const range = emp1Wrc537SphCurveRange(h.figure, h.component);
      assert.equal(h.heldAt, r.geometry.U > range[1] ? range[1] : range[0]);
      const p = r.provenance.find((x) => x.parts.some((part) => part.figure === h.figure) && x.component === h.component);
      assert.equal(p.value, emp1Wrc537SphCurveValue(h.figure, h.component, h.heldAt));
    }
  }
  const nozzle = calculateWrc537(hold({ ...shell, shellType: 'SPHERE', attachmentType: 'ROUND', attachmentOutsideDiameter: 420, attachmentThickness: 12 }));
  assert.equal(nozzle.ok, false);
  assert.equal(nozzle.reasons[0].kind, 'NOZZLE_GRID');
});

// 6. Labels ------------------------------------------------------------------------------------------------------------
check('labels: the tier, the method line, the first note, a pad, the vessel table; FE unchanged', () => {
  const big = { ...shell, attachmentOutsideDiameter: 700 };
  const r = calculateWrc537(hold(big));
  assert.match(r.warnings[0], /^Held at the curve end: β = 0\.875·r0\/Rm = 0\.620 is above the plotted range 0\.05–0\.50, so every Table 5 curve was read at β = 0\.50, the last plotted point\./);
  assert.match(r.warnings[0], /the stress can be understated/);
  assert.equal(wrcTierText(r), `${WRC_TIER_TEXT.INTERPOLATED} ${WRC_TIER_TEXT.HELD}`);
  assert.equal(wrcTierText(calculateWrc537(big)), WRC_TIER_TEXT.BLOCKED);
  // A pad: only the pad edge is past 0.5, and the attachment takes the worse tier.
  const padded = hold({ ...shell, attachmentOutsideDiameter: 500, padOutsideDiameter: 700, padThickness: 10 });
  const a = calculateWrcAttachment(padded);
  assert.deepEqual(a.locations.map((l) => l.result.tier), ['INTERPOLATED', 'HELD']);
  assert.equal(a.tier, 'HELD');
  assert.match(wrcTierText(a), /Interpolated γ.*Past the end of a WRC 537 curve/);
  const method = attachmentMethod(hold(big), calculateWrc537Cases(hold(big)));
  assert.equal(method.tone, 'warn');
  assert.match(method.short, /a curve held at its end, judgement/);
  assert.equal(attachmentMethod(big, calculateWrc537Cases(big)).kind, 'NOT_CALCULATED');
  // FE stands for the curves as plotted: its reference ignores the hold.
  assert.equal(strip(wrcFeReference(hold(big))), strip(wrcFeReference(big)));
  assert.equal(strip(wrcFeReference(hold(padded))), strip(wrcFeReference(withoutKey(padded))));
});

// 7. Files and reports -------------------------------------------------------------------------------------------------
check('files and reports: a shell key, kept; byte-identical off; each held read listed on', () => {
  assert.ok(SHELL_KEYS.includes('curveEnd'));
  assert.equal(normalizeCase(withoutKey(shell)).curveEnd, 'REFUSE');
  const big = hold({ ...shell, attachmentOutsideDiameter: 700 });
  const reopened = caseFor(vesselFromFile(JSON.parse(JSON.stringify(vesselFile(vesselFromCase(big))))), 0);
  assert.equal(reopened.curveEnd, 'HOLD');
  assert.equal(convertCaseUnits(reopened, 'US').curveEnd, 'HOLD');
  const html = (c) => buildWrcReportHtml(calculateWrc537Cases(c), { generatedAt: at });
  const gamma5 = { ...DEFAULT_CASE, ...EXAMPLE_CASES.GAMMA5_ORACLE };
  assert.equal(html(gamma5), html(withoutKey(gamma5)));
  assert.equal(buildVesselReportHtml(vesselFromCase(gamma5), { generatedAt: at }), buildVesselReportHtml(vesselFromCase(withoutKey(gamma5)), { generatedAt: at }));
  const on = html(big);
  assert.match(on, /data-role="report-curve-end">Past the end of a curve: held at the last plotted point \(judgement\)/);
  assert.match(on, /<b>Held at the curve end \(step E5, judgement\):<\/b> β = 0\.875·r0\/Rm 0\.620, read at 0\.50\./);
  assert.match(on, /Held at the curve end: β = 0\.875·r0\/Rm = 0\.620/);
  assert.match(on, /Past the end of a WRC 537 curve: read at its last plotted point/);
  const lug = html(hold({ ...shell, attachmentType: 'RECTANGULAR', attachmentLength: 600, attachmentWidth: 500, loads: only('P', 1000) }));
  assert.match(lug, /\(read at 0\.50\)/);
  const sphere = html(hold({ ...shell, shellType: 'SPHERE', attachmentType: 'TRUNNION', attachmentOutsideDiameter: 420 }));
  assert.match(sphere, /8 curves past their plotted U range were read at the last plotted point/);
  assert.match(sphere, /held at U 2\.20/);
});

console.log(`wrc curve end: ${passed} checks passed`);
