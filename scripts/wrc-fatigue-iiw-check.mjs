/**
 * IIW structural hot-spot fatigue verification (Roadmap 3.2):
 *  1. Hand-calculation checks at FAT 90 and FAT 100 for >= 3 stress ranges on each side of the 1e7 knee,
 *     exact to 1e-9 against N = 2e6 * (FAT_d / deltaSigma)^3 (m = 3 to 1e7), CA horizontal cut-off,
 *     and VA modified Palmgren-Miner slope m2 = 5 (D <= 0.5) beyond 1e7 (IIW-2259-15 2016).
 *  2. Thickness reduction f(t) = (25/t_eff)^n (Table 3.6), safety factor gamma_M (Table 5.1),
 *     as-welded mean stress f(R) = 1.0 (Section 3.5.1), and Section 2.2.3.1 (Fig. 2.2-9) +-60 deg rule.
 *  3. Real shell-FE checks on all 5 models (pipe shoe, trunnion, branch, nozzle, lug), verifying
 *     separation from step 1.2 stress categories and empirical checks, with zero frozen drift.
 *
 * Published worked example audit note: ASME VIII-2 (2004), DNV-RP-C203 (2010), CAESAR II CAUx (2018),
 * and IIW-1823-07 / IIW-2259-15 (2016) were searched; no complete published IIW structural hot-spot
 * worked numerical example with verifiable primary geometry/loads and cycle count was found in the local
 * references, so none is invented here.
 */
import assert from 'node:assert/strict';
import {
  FATIGUE_VERDICTS,
  IIW_DOCUMENT,
  IIW_SECTIONS,
  evaluateHotSpotFatigue,
  iiwHotSpotRangeFromTensor,
  iiwHotSpotStressRange,
  snAllowableCycles,
  snKneeStress,
  thicknessCorrectionFactor,
} from '../src/core/fatigue/index.js';
import { defaultFatigueState } from '../src/app/fatigue/fatigue-state.js';
import {
  evaluateBranchFatigue,
  evaluateNozzleFatigue,
  evaluateShoeFatigue,
  evaluateTrunnionFatigue,
} from '../src/app/fatigue/hot-spots.js';
import { crossCheckWrc537 } from '../src/app/lafea/nozzle-shell.js';
import { crossCheckWrc537Rectangular } from '../src/app/lafea/lug-shell.js';
import { solveOnThreeMeshes } from '../src/app/convergence/nozzle-series.js';
import { EXAMPLE_CASES, calculateWrc537, wrcFeReference } from '../src/app/wrc/wrc-calc.js';
import { normalizeShoeCase } from '../src/app/shoe/shoe-case.js';
import { feShoeFromCase, shoeFeComparison } from '../src/app/shoe/shoe-fe-compare.js';
import { solveShoeFe } from '../src/app/shoe/shoe-fe.js';
import { DEFAULT_TRUNNION_CASE, runTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { feTrunnionInput, trunnionFeComparison } from '../src/app/trunnion/trunnion-compare.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { BRANCH_FE_MAX_RATIO, solveBranchFe } from '../src/app/branch/branch-fe.js';
import { branchFeSpec } from '../src/app/branch/branch-fe-spec.js';
import { DEFAULT_BRANCH_CASE } from '../src/app/branch/branch-case.js';
import { shoeCategories } from '../src/app/stress-categories/shoe-categories.js';
import { trunnionCategories } from '../src/app/stress-categories/trunnion-categories.js';

const relClose = (a, b, label) => {
  const err = Math.abs(a - b) / Math.max(1, Math.abs(b));
  assert.ok(err <= 1e-9, `${label}: expected ${b}, got ${a} (rel err ${err})`);
};

// 1. Exact 1e-9 S-N hand-calculation checks for FAT 90 & FAT 100 on both sides of 1e7 knee.
const ABOVE_KNEE = Object.freeze({
  90: [200, 120, 70],
  100: [220, 140, 80],
});
const BELOW_KNEE = Object.freeze({
  90: [45, 35, 25],
  100: [50, 40, 30],
});

for (const fat of [90, 100]) {
  const kneeExact = fat * (2e6 / 1e7) ** (1 / 3);
  relClose(snKneeStress(fat), kneeExact, `FAT ${fat} knee stress`);

  // Above knee (N < 1e7): exact m1 = 3 for both CA and VA.
  for (const ds of ABOVE_KNEE[fat]) {
    assert.ok(ds > kneeExact, `FAT ${fat} ${ds} MPa must lie above knee ${kneeExact}`);
    const expectedN = 2e6 * (fat / ds) ** 3;
    const ca = snAllowableCycles({ deltaSigmaMpa: ds, fat, amplitude: 'CONSTANT', thicknessFactor: 1, gammaM: 1 });
    const va = snAllowableCycles({ deltaSigmaMpa: ds, fat, amplitude: 'VARIABLE', thicknessFactor: 1, gammaM: 1 });
    assert.equal(ca.slopeUsed, 3);
    assert.equal(va.slopeUsed, 3);
    assert.equal(ca.belowKnee, false);
    assert.equal(va.belowKnee, false);
    assert.ok(Math.abs(ca.allowableCycles - expectedN) <= 1e-9, `FAT ${fat} CA @ ${ds} abs error`);
    assert.ok(Math.abs(va.allowableCycles - expectedN) <= 1e-9, `FAT ${fat} VA @ ${ds} abs error`);
  }

  // Exact knee boundary: N = 1e7 cycles.
  const atKnee = snAllowableCycles({ deltaSigmaMpa: kneeExact, fat, amplitude: 'CONSTANT', thicknessFactor: 1, gammaM: 1 });
  relClose(atKnee.allowableCycles, 1e7, `FAT ${fat} exact knee cycles`);

  // Below knee (N > 1e7): CA stops at CAFL cut-off; VA extends at m2 = 2*3 - 1 = 5.
  for (const ds of BELOW_KNEE[fat]) {
    assert.ok(ds < kneeExact, `FAT ${fat} ${ds} MPa must lie below knee ${kneeExact}`);
    const ca = snAllowableCycles({ deltaSigmaMpa: ds, fat, amplitude: 'CONSTANT', thicknessFactor: 1, gammaM: 1 });
    assert.equal(ca.allowableCycles, Infinity);
    assert.equal(ca.belowCutOff, true);
    assert.equal(ca.belowKnee, true);
    assert.equal(ca.slopeUsed, null);

    const va = snAllowableCycles({ deltaSigmaMpa: ds, fat, amplitude: 'VARIABLE', thicknessFactor: 1, gammaM: 1 });
    const expectedVa = 1e7 * (kneeExact / ds) ** 5;
    assert.equal(va.slopeUsed, 5);
    assert.equal(va.belowCutOff, false);
    assert.equal(va.belowKnee, true);
    relClose(va.allowableCycles, expectedVa, `FAT ${fat} VA @ ${ds} m2=5`);
  }
}

// 2. Thickness reduction, safety factor gamma_M, VA damage sum D <= 0.5, mean stress & doc provenance.
assert.equal(thicknessCorrectionFactor(15, 0.3), 1);
assert.equal(thicknessCorrectionFactor(25, 0.3), 1);
relClose(thicknessCorrectionFactor(50, 0.3), 0.5 ** 0.3, 't=50 n=0.3');
relClose(thicknessCorrectionFactor(50, 0.2), 0.5 ** 0.2, 't=50 n=0.2');
relClose(thicknessCorrectionFactor(50, 0.1), 0.5 ** 0.1, 't=50 n=0.1');

{
  const fT = 0.5 ** 0.3;
  const gM = 1.25;
  const ds = 100;
  const fatD = (90 * fT) / gM;
  const expectedN = 2e6 * (fatD / ds) ** 3;
  const res = evaluateHotSpotFatigue({
    stressRangeMpa: ds,
    fat: 90,
    effectiveThicknessMm: 50,
    thicknessExponent: 0.3,
    gammaM: gM,
    designCycles: 1e5,
    amplitude: 'CONSTANT',
    convergenceVerdict: 'PASS',
  });
  relClose(res.thicknessFactor, fT, 'combined thicknessFactor');
  relClose(res.allowableCycles, expectedN, 'combined allowableCycles');
  relClose(res.usage, 1e5 / expectedN, 'combined usage');
  assert.match(res.meanStressCorrection, /as-welded.*no mean stress.*f\(R\)\s*=\s*1\.0/iu);
  assert.equal(res.verdict, FATIGUE_VERDICTS.PASS);

  const over = evaluateHotSpotFatigue({
    stressRangeMpa: ds,
    fat: 90,
    effectiveThicknessMm: 50,
    thicknessExponent: 0.3,
    gammaM: gM,
    designCycles: expectedN * 1.05,
    amplitude: 'CONSTANT',
    convergenceVerdict: 'PASS',
  });
  assert.equal(over.verdict, FATIGUE_VERDICTS.NEEDS_DETAILED_ASSESSMENT);

  // Variable amplitude: IIW Table 4.1 limits Miner damage sum to D <= 0.5.
  const vaLow = evaluateHotSpotFatigue({
    stressRangeMpa: 45,
    fat: 90,
    effectiveThicknessMm: 20,
    gammaM: 1.0,
    designCycles: 0.6 * 1e7 * ((90 * (0.2 ** (1 / 3))) / 45) ** 5,
    amplitude: 'VARIABLE',
    convergenceVerdict: 'PASS',
  });
  assert.equal(vaLow.damageLimit, 0.5);
  assert.equal(vaLow.verdict, FATIGUE_VERDICTS.NEEDS_DETAILED_ASSESSMENT);
}

// 3. IIW §2.2.3.1 (Fig. 2.2-9) two-state principal stress & +-60 degree cutoff + swap symmetry.
{
  const s1 = { perp: 90, para: 20, shear: 15 };
  const s2 = { perp: 10, para: -5, shear: -5 };
  const forward = iiwHotSpotStressRange(s1, s2);
  const reverse = iiwHotSpotStressRange(s2, s1);
  relClose(forward.deltaSigmaMpa, reverse.deltaSigmaMpa, 'swap symmetry Δσ');
  assert.equal(forward.within60, true);
  assert.equal(forward.method, 'PRINCIPAL_WITHIN_60');

  // Principal axis outside +-60 deg -> falls back to |Δσ_⊥| per Fig. 2.2-9(b).
  const gt60 = iiwHotSpotRangeFromTensor({ perp: 20, para: 120, shear: 10 });
  assert.equal(gt60.within60, false);
  assert.equal(gt60.method, 'NORMAL_FALLBACK_GT_60');
  assert.equal(gt60.deltaSigmaMpa, 20);
}

// 4. All 5 shell-FE models end-to-end (Nozzle, Lug, Pipe shoe, Pipe trunnion, Branch).
// Model 4a: WRC Nozzle (GAMMA5_ORACLE 3-mesh real solve + State 2 check)
{
  const c = structuredClone(EXAMPLE_CASES.GAMMA5_ORACLE);
  const ref = wrcFeReference(c);
  const r1 = solveOnThreeMeshes((o) => crossCheckWrc537(ref, { plugFactor: 4, ...o }), {}, () => {});
  assert.equal(r1.hotSpots.length, 8);
  assert.equal(r1.rows.length, 8);
  assert.equal(r1.hotSpotStudy.meshes.length, 3);
  assert.ok(r1.hotSpots.every((h) => h.readable && Number.isFinite(h.perp) && Number.isFinite(h.para)));
  const r2 = crossCheckWrc537(wrcFeReference({ ...c, loads: { P: 1000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } }), { plugFactor: 4 });
  const ev = evaluateNozzleFatigue({
    result1: r1,
    result2: r2,
    state: defaultFatigueState('nozzle'),
    label1: 'Operating',
    label2: 'Partial',
  });
  assert.equal(ev.model, 'nozzle');
  assert.equal(ev.rows.length, 8);
  assert.equal(ev.basis.document, IIW_DOCUMENT);
  assert.ok(ev.basis.sections.sn && ev.basis.sections.safetyFactor);
  // Check empirical WRC 537 calc unaffected.
  assert.equal(calculateWrc537(c).ok, true);
}

// Model 4b: WRC Lug (rectangular attachment LUG_200X100)
{
  const lugCase = structuredClone(EXAMPLE_CASES.LUG_200X100);
  const rectRef = wrcFeReference(lugCase);
  const lugRes = crossCheckWrc537Rectangular(rectRef, { patchDivisions: 12, rings: 8, plugFactor: 4 });
  assert.equal(lugRes.rectangular, true);
  assert.equal(lugRes.hotSpots.length, 8);
  const ev = evaluateNozzleFatigue({
    result1: lugRes,
    state: defaultFatigueState('nozzle'),
    label1: 'Lug operating',
    label2: 'Zero',
  });
  assert.equal(ev.model, 'lug');
  assert.equal(ev.rows.length, 8);
}

// Model 4c: Pipe shoe (signed total stress range, Kellogg/categories untouched)
{
  const shoeCase = normalizeShoeCase();
  const res = solveShoeFe(feShoeFromCase(shoeCase), { level: 0 });
  const cmpBefore = shoeFeComparison(shoeCase, [res]);
  const catsBefore = shoeCategories(shoeCase, res);
  const st = defaultFatigueState('shoe', { shoeCases: shoeCase.cases });
  const ev = evaluateShoeFatigue({ results: [res], tabState: shoeCase, state: st });
  assert.equal(ev.model, 'shoe');
  assert.ok(ev.rows.length >= 4);
  // Per-hot-spot FAT 90 vs 100 toggles only that row.
  const row0 = ev.rows[0];
  const st90 = { ...st, fatBySpot: { [row0.key]: 90 } };
  const ev90 = evaluateShoeFatigue({ results: [res], tabState: shoeCase, state: st90 });
  assert.equal(ev90.rows[0].fatigue.fat, 90);
  if (ev90.rows.length > 1) assert.equal(ev90.rows[1].fatigue.fat, 100);
  // Unchanged empirical/FE comparison and step 1.2 categories.
  assert.deepEqual(shoeFeComparison(shoeCase, [res]), cmpBefore);
  assert.deepEqual(shoeCategories(shoeCase, res), catsBefore);
}

// Model 4d: Pipe trunnion (beam bending retained in totalLongitudinal)
{
  const tCase = DEFAULT_TRUNNION_CASE;
  const hand = runTrunnionCase(tCase);
  const res = solveTrunnionFe(feTrunnionInput(tCase), { level: 0 });
  const cmpBefore = trunnionFeComparison(tCase, hand.kellogg, [res]);
  const catsBefore = trunnionCategories(tCase, res);
  const st = defaultFatigueState('trunnion', { trunnionLoads: tCase.loads });
  const ev = evaluateTrunnionFatigue({ results: [res], tabState: tCase, state: st });
  assert.equal(ev.model, 'trunnion');
  assert.equal(ev.rows.length, res.cases.FA.points.length);
  assert.deepEqual(trunnionFeComparison(tCase, hand.kellogg, [res]), cmpBefore);
  assert.deepEqual(trunnionCategories(tCase, res), catsBefore);
}

// Model 4e: Branch connection (unit ML/MC/MT kN*m basis, k & C unchanged)
{
  const bSpec = branchFeSpec(DEFAULT_BRANCH_CASE);
  assert.ok(bSpec.runOutsideDiameter > 0 && BRANCH_FE_MAX_RATIO === 0.95);
  const res = solveBranchFe(bSpec, { level: 0 });
  const kSnapshot = structuredClone(res.branch.k);
  const cSnapshot = structuredClone(res.branch.C);
  const st = defaultFatigueState('branch');
  const ev = evaluateBranchFatigue({ results: [res], state: { ...st, state1Custom: { ML: 10, MC: 0, MT: 0 } } });
  assert.equal(ev.model, 'branch');
  assert.equal(ev.rows.length, res.cases.ML.points.length);
  assert.deepEqual(res.branch.k, kSnapshot);
  assert.deepEqual(res.branch.C, cSnapshot);
}

console.log('IIW fatigue checks (1e-9 S-N hand calcs + all 5 shell-FE models + IIW clauses): PASS');
