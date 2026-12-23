/**
 * Shared per-hot-spot mesh-convergence evaluation and IIW provenance helpers. Pure: no DOM.
 */
import {
  FATIGUE_VERDICTS,
  IIW_DOCUMENT,
  IIW_SECTIONS,
  evaluateHotSpotFatigue,
  iiwHotSpotRangeFromTensor,
} from '../../core/fatigue/index.js';
import { judgeConvergence, meshSizesFromCounts } from '../../core/mesh-convergence/index.js';

export const NOZZLE_LOC_NAMES = Object.freeze({
  A: 'along −x',
  B: 'along +x',
  C: 'around −s',
  D: 'around +s',
});

export function buildBasis() {
  return {
    document: IIW_DOCUMENT,
    sections: { ...IIW_SECTIONS },
    meanStressStatement: 'As-welded joint: no mean stress correction applied (f(R) = 1.0, IIW-2259-15 §3.5.1 Category III).',
    safetyFactorNote: 'Partial safety factor γ_M from IIW-2259-15 §5.3 Table 5.1 (1.0–1.40; default 1.0 is a screening value).',
  };
}

export function summarizeRows(rows) {
  let evaluated = 0;
  let passed = 0;
  let needsDetailed = 0;
  let withheldConvergence = 0;
  let unreadable = 0;
  let worstRatio = null;
  for (const r of rows) {
    if (r.fatigue.verdict === FATIGUE_VERDICTS.UNREADABLE) { unreadable += 1; continue; }
    if (r.fatigue.verdict === FATIGUE_VERDICTS.NO_VERDICT_CONVERGENCE) { withheldConvergence += 1; continue; }
    evaluated += 1;
    if (r.fatigue.verdict === FATIGUE_VERDICTS.PASS) passed += 1;
    else needsDetailed += 1;
    const ratio = r.fatigue.usage / r.fatigue.damageLimit;
    if (worstRatio === null || ratio > worstRatio) worstRatio = ratio;
  }
  return { total: rows.length, evaluated, passed, needsDetailed, withheldConvergence, unreadable, worstRatio };
}

export function pointToTensor(point, label) {
  const alongAxis = label.startsWith('A') || label.startsWith('B');
  return {
    perp: alongAxis ? point.totalLongitudinal : point.circumferential,
    para: alongAxis ? point.circumferential : point.totalLongitudinal,
    shear: point.shear,
  };
}

export function evaluateRowAcrossMeshes({
  key,
  label,
  locationNote,
  surface,
  effectiveThicknessMm,
  tensorsByMesh,
  shownIndex,
  meshCounts,
  state,
  unreadableReason = null,
  forcedConvergence = null,
}) {
  const fat = Number(state.fatBySpot?.[key]) === 90 ? 90 : (state.defaultFat === 90 ? 90 : 100);
  if (unreadableReason) {
    return {
      key,
      label,
      locationNote,
      surface,
      effectiveThicknessMm,
      range: null,
      convergence: { verdict: 'NOT_JUDGED', word: 'Not judged', reason: unreadableReason, change: null, values: [] },
      fatigue: {
        fat,
        stressRangeMpa: null,
        thicknessFactor: null,
        gammaM: state.gammaM,
        designCycles: state.designCycles,
        amplitude: state.amplitude,
        meanStressCorrection: 'As-welded: no mean stress correction (f(R) = 1.0, IIW §3.5.1 Category III)',
        allowableCycles: null,
        usage: null,
        damageLimit: state.amplitude === 'VARIABLE' ? 0.5 : 1.0,
        convergenceVerdict: 'NOT_JUDGED',
        verdict: FATIGUE_VERDICTS.UNREADABLE,
        reason: unreadableReason,
      },
    };
  }

  const ranges = tensorsByMesh.map((t) => iiwHotSpotRangeFromTensor(t));
  const values = ranges.map((r) => r.deltaSigmaMpa);
  const shownRange = ranges[shownIndex];
  const sizes = meshSizesFromCounts(meshCounts);
  const convergence = forcedConvergence
    ?? judgeConvergence({ values, meshSizes: sizes, quantity: 'WELD_STRUCTURAL_STRESS', kind: 'SMOOTH' });

  const fatigue = evaluateHotSpotFatigue({
    stressRangeMpa: shownRange.deltaSigmaMpa,
    fat,
    effectiveThicknessMm,
    thicknessExponent: state.thicknessExponent,
    gammaM: state.gammaM,
    designCycles: state.designCycles,
    amplitude: state.amplitude,
    convergenceVerdict: convergence.verdict,
  });
  return {
    key,
    label,
    locationNote,
    surface,
    effectiveThicknessMm,
    range: shownRange,
    convergence,
    fatigue,
  };
}
