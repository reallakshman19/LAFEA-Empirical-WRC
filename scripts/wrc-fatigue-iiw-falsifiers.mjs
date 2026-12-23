/**
 * Falsifiers for IIW structural hot-spot fatigue screening (Roadmap 3.2):
 *  - Any hot spot flagged `NOT_CONVERGED` or `SINGULAR` by step 1.1 receives NO fatigue verdict
 *    (`NO_VERDICT_CONVERGENCE`), null allowable cycles, and null usage.
 *  - Rendered HTML displays only the step 1.1 convergence flag and must not show "Pass" or
 *    "Needs detailed assessment" when convergence fails.
 *  - Proves the gate across direct core evaluation, rendered UI output, and all 5 model adapters
 *    (pipe shoe, pipe trunnion, branch connection, WRC nozzle, and WRC lug).
 */
import assert from 'node:assert/strict';
import { FATIGUE_VERDICTS, evaluateHotSpotFatigue } from '../src/core/fatigue/index.js';
import { defaultFatigueState } from '../src/app/fatigue/fatigue-state.js';
import {
  evaluateBranchFatigue,
  evaluateNozzleFatigue,
  evaluateShoeFatigue,
  evaluateTrunnionFatigue,
} from '../src/app/fatigue/hot-spots.js';
import { fatigueOutputHtml } from '../src/app/fatigue/fatigue-view.js';
import { DEFAULT_SHOE_CASE, normalizeShoeCase } from '../src/app/shoe/shoe-case.js';
import { feShoeFromCase } from '../src/app/shoe/shoe-fe-compare.js';
import { solveShoeFe } from '../src/app/shoe/shoe-fe.js';
import { DEFAULT_TRUNNION_CASE } from '../src/app/trunnion/trunnion-case.js';
import { feTrunnionInput } from '../src/app/trunnion/trunnion-compare.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { solveBranchFe } from '../src/app/branch/branch-fe.js';
import { branchFeSpec } from '../src/app/branch/branch-fe-spec.js';
import { DEFAULT_BRANCH_CASE } from '../src/app/branch/branch-case.js';
import { crossCheckWrc537 } from '../src/app/lafea/nozzle-shell.js';
import { crossCheckWrc537Rectangular } from '../src/app/lafea/lug-shell.js';
import { EXAMPLE_CASES, calculateWrc537, wrcFeReference } from '../src/app/wrc/wrc-calc.js';

function assertAllBlocked(ev, label) {
  assert.ok(ev.rows.length > 0, `${label}: expected rows`);
  for (const row of ev.rows) {
    assert.equal(row.fatigue.verdict, FATIGUE_VERDICTS.NO_VERDICT_CONVERGENCE, `${label} ${row.key}: expected NO_VERDICT_CONVERGENCE, got ${row.fatigue.verdict}`);
    assert.equal(row.fatigue.allowableCycles, null, `${label} ${row.key}: allowableCycles must be null`);
    assert.equal(row.fatigue.usage, null, `${label} ${row.key}: usage must be null`);
  }
  assert.equal(ev.summary.evaluated, 0, `${label}: evaluated count must be 0`);
  assert.equal(ev.summary.passed, 0, `${label}: passed count must be 0`);
  assert.equal(ev.summary.needsDetailed, 0, `${label}: needsDetailed count must be 0`);
  assert.equal(ev.summary.withheldConvergence, ev.rows.length, `${label}: all rows withheld`);
  const html = fatigueOutputHtml(ev);
  assert.doesNotMatch(html, />Pass</u, `${label}: HTML must not show a Pass verdict`);
  assert.doesNotMatch(html, /Needs detailed assessment/u, `${label}: HTML must not show Needs detailed assessment`);
  assert.match(html, /data-fatigue-verdict="NO_VERDICT_CONVERGENCE"/u, `${label}: HTML shows convergence gate`);
}

// 1. Direct core gate falsifiers for NOT_CONVERGED and SINGULAR (low & high stress).
for (const flag of ['NOT_CONVERGED', 'SINGULAR']) {
  for (const ds of [5, 250]) {
    const res = evaluateHotSpotFatigue({
      stressRangeMpa: ds,
      fat: 100,
      effectiveThicknessMm: 20,
      designCycles: 1e6,
      amplitude: 'CONSTANT',
      convergenceVerdict: flag,
    });
    assert.equal(res.verdict, FATIGUE_VERDICTS.NO_VERDICT_CONVERGENCE);
    assert.equal(res.allowableCycles, null);
    assert.equal(res.usage, null);
    assert.equal(res.convergenceVerdict, flag);
  }
}

// Helper to scale all stress components of a solved object copy for 3-mesh non-convergent/oscillating triples.
const scaleShoe = (base, factor, unknowns) => {
  const copy = structuredClone(base);
  copy.mesh.unknowns = unknowns;
  for (const c of ['W', 'WL', 'WC']) {
    for (const st of copy.cases[c].stations) {
      for (const sf of ['out', 'in']) {
        for (const k of ['x', 'h', 'xh']) st[sf].total[k] *= factor;
      }
    }
  }
  return copy;
};

// 2. Pipe shoe falsifier (oscillating 3-mesh study -> step 1.1 NOT_CONVERGED -> no fatigue verdict).
{
  const shoeCase = normalizeShoeCase(DEFAULT_SHOE_CASE);
  const base = solveShoeFe(feShoeFromCase(shoeCase), { level: 0 });
  const failing = [scaleShoe(base, 1.0, 4000), scaleShoe(base, 1.5, 9000), scaleShoe(base, 0.9, 16000)];
  const ev = evaluateShoeFatigue({ results: failing, tabState: shoeCase, state: defaultFatigueState('shoe', { shoeCases: shoeCase.cases }) });
  assertAllBlocked(ev, 'shoe');
}

// 3. Pipe trunnion falsifier (diverging 3-mesh study -> step 1.1 NOT_CONVERGED -> no fatigue verdict).
const scaleTrunnion = (base, factor, unknowns) => {
  const copy = structuredClone(base);
  copy.mesh.unknowns = unknowns;
  for (const c of Object.values(copy.cases)) {
    for (const p of c.points) {
      p.totalLongitudinal *= factor;
      p.circumferential *= factor;
      p.shear *= factor;
    }
  }
  return copy;
};
{
  const tCase = DEFAULT_TRUNNION_CASE;
  const base = solveTrunnionFe(feTrunnionInput(tCase), { level: 0 });
  const failing = [scaleTrunnion(base, 1.0, 5000), scaleTrunnion(base, 1.3, 10000), scaleTrunnion(base, 1.8, 20000)];
  const ev = evaluateTrunnionFatigue({ results: failing, tabState: tCase, state: defaultFatigueState('trunnion', { trunnionLoads: tCase.loads }) });
  assertAllBlocked(ev, 'trunnion');
}

// 4. Branch connection falsifier (oscillating 3-mesh study -> no fatigue verdict).
{
  const bSpec = branchFeSpec(DEFAULT_BRANCH_CASE);
  const base = solveBranchFe(bSpec, { level: 0 });
  const failing = [scaleTrunnion(base, 1.0, 5000), scaleTrunnion(base, 1.4, 10000), scaleTrunnion(base, 1.1, 20000)];
  const ev = evaluateBranchFatigue({ results: failing, state: defaultFatigueState('branch') });
  assertAllBlocked(ev, 'branch');
}

// 5. Nozzle & Lug falsifiers (failed 3-mesh hotSpotStudy -> no fatigue verdict).
const scaleRingSpots = (spots, factor) => spots.map((s) => ({
  ...s,
  perp: s.perp * factor,
  para: s.para * factor,
  shear: s.shear * factor,
  circumferential: s.circumferential * factor,
  longitudinal: s.longitudinal * factor,
}));
{
  const c = structuredClone(EXAMPLE_CASES.GAMMA5_ORACLE);
  const ref = wrcFeReference(c);
  const r1 = crossCheckWrc537(ref, { patchDivisions: 12, rings: 8, plugFactor: 4 });
  const failingNozzle = {
    ...r1,
    hotSpotStudy: {
      thickness: r1.geometry.thickness,
      dofs: [6000, 10000, 22000],
      meshes: [scaleRingSpots(r1.hotSpots, 1.0), scaleRingSpots(r1.hotSpots, 1.35), scaleRingSpots(r1.hotSpots, 1.9)],
    },
  };
  assertAllBlocked(evaluateNozzleFatigue({ result1: failingNozzle, state: defaultFatigueState('nozzle') }), 'nozzle');

  const lugRef = wrcFeReference(structuredClone(EXAMPLE_CASES.LUG_200X100));
  const lug = crossCheckWrc537Rectangular(lugRef, { patchDivisions: 12, rings: 8, plugFactor: 4 });
  const failingLug = {
    ...lug,
    hotSpotStudy: {
      thickness: lug.geometry.thickness,
      dofs: [6000, 10000, 22000],
      meshes: [scaleRingSpots(lug.hotSpots, 1.0), scaleRingSpots(lug.hotSpots, 1.4), scaleRingSpots(lug.hotSpots, 1.05)],
    },
  };
  assertAllBlocked(evaluateNozzleFatigue({ result1: failingLug, state: defaultFatigueState('nozzle') }), 'lug');
}

// Sanity check that calculateWrc537 still runs cleanly.
assert.equal(calculateWrc537(EXAMPLE_CASES.CAESAR_GAMMA48).ok, true);
console.log('IIW fatigue falsifiers (NOT_CONVERGED & SINGULAR withheld across all 5 models): PASS');
