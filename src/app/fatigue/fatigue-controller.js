/**
 * Lazy-loaded tab controllers wrapping `createFatiguePanel` for each of the 5 shell-FE models
 * so panels stay concise (<= 300 lines) and WRC/Nozzle initial load adds 0 fatigue bytes.
 */
import { createFatiguePanel } from './fatigue-panel.js';
import {
  evaluateBranchFatigue,
  evaluateNozzleFatigue,
  evaluateShoeFatigue,
  evaluateTrunnionFatigue,
} from './hot-spots.js';
import { DEFAULT_LOAD_MAPS } from './fatigue-state.js';

export function createShoeFatigueController() {
  return createFatiguePanel('shoe', {
    evaluate: (state, ctx) => evaluateShoeFatigue({ results: ctx.results, tabState: ctx.tabState, state }),
  });
}

export function createTrunnionFatigueController() {
  return createFatiguePanel('trunnion', {
    evaluate: (state, ctx) => evaluateTrunnionFatigue({ results: ctx.results, tabState: ctx.tabState, state }),
  });
}

export function createBranchFatigueController() {
  return createFatiguePanel('branch', {
    evaluate: (state, ctx) => evaluateBranchFatigue({ results: ctx.results, state }),
  });
}

export function createNozzleFatigueController({ onSolveState2 } = {}) {
  return createFatiguePanel('nozzle', {
    evaluate: (state, ctx) => {
      const s2 = ctx.resolveState2?.(state) ?? { result2: null, pending: false, label2: 'Zero (shut-down)' };
      const activeName = ctx.wrcCases?.[state.case1Idx]?.name ?? 'Active case';
      if (s2.blocked) {
        return {
          model: ctx.result1?.rectangular ? 'lug' : 'nozzle',
          title: ctx.result1?.rectangular ? 'Lug (rectangular attachment)' : 'Nozzle',
          statePair: { label1: activeName, label2: s2.label2 },
          error: s2.blocked,
          rows: [],
          summary: { total: 0, evaluated: 0, passed: 0, needsDetailed: 0, withheldConvergence: 0, unreadable: 0, worstRatio: null },
        };
      }
      return evaluateNozzleFatigue({
        result1: ctx.result1,
        result2: s2.result2,
        state2Pending: s2.pending,
        label1: activeName,
        label2: s2.label2,
        state,
      });
    },
    onSolveState2,
  });
}

/** Resolve State 2 display-unit loads object for WRC Nozzle / Lug. */
export function wrcState2Loads(fatigueState, wrcCases = []) {
  if (fatigueState.state2Mode === 'ZERO') return null;
  if (fatigueState.state2Mode === 'CASE') return wrcCases[fatigueState.case2Idx]?.loads ?? DEFAULT_LOAD_MAPS.nozzle;
  return fatigueState.state2Custom;
}
