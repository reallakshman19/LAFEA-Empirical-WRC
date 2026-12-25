/**
 * Roadmap 2.1: the Pipe trunnion tab's own shell FE for the trunnion in a model. The model's sizes go into the tab's
 * case, and from there on everything is the tab's: its FE input (wall less mill tolerance and corrosion, the pad less
 * its tolerance), its solver (trunnion-fe.js, in trunnion-worker.js), its comparison with Kellogg, the mesh it shows and
 * its convergence verdicts (roadmap 1.1). No solver, mesh, number or verdict of the modeller's own. Loaded on the first
 * run. Pure; no DOM.
 */
import { mergeTrunnion, readTrunnion } from './trunnion-link.js';
import { missingInputs, runTrunnionCase } from '../trunnion/trunnion-case.js';
import { feCompareProblems, feTrunnionInput, trunnionFeComparison } from '../trunnion/trunnion-compare.js';
import { TRUNNION_FE_LIMITS } from '../trunnion/trunnion-fe.js';
import { FE_LEVELS, shownResults } from '../convergence/convergence-view.js';
import { trunnionConvergence } from '../convergence/trunnion-series.js';

export { FE_LEVELS, TRUNNION_FE_LIMITS, shownResults };

/** What to run: { state: 'INPUT_REQUIRED' | 'NOT_AVAILABLE' | 'READY', reasons, case, input }. Throws as readTrunnion does. */
export function trunnionFePlan(features, id, tabCase) {
  const read = readTrunnion(features, id);
  const c = mergeTrunnion(tabCase, read);
  const missing = missingInputs(c);
  if (missing.length) return { state: 'INPUT_REQUIRED', reasons: missing, case: c, input: null };
  const problems = feCompareProblems(c);
  if (problems.length) return { state: 'NOT_AVAILABLE', reasons: problems, case: c, input: null };
  return { state: 'READY', reasons: [], case: c, input: feTrunnionInput(c), padFromTab: read.pad === undefined };
}

/** The numbers shown, as on the tab: its hand checks, its FE comparison on the mesh it shows, and its convergence study. */
export function trunnionFeView(c, results) {
  const { kellogg, wrc, allowable } = runTrunnionCase(c);
  const comparison = trunnionFeComparison(c, kellogg, shownResults(results));
  const places = new Map((kellogg.places ?? []).map((p) => [p.id, p]));
  const rows = comparison.rows.map((row, i) => {
    const p = places.get(row.place);
    return { ...row, utilisation: (i % 2 ? p.SC : p.SL) / allowable.value };
  });
  return { kellogg, wrc, allowable, rows, governing: comparison.governing, notes: comparison.notes, study: trunnionConvergence(c, kellogg, results) };
}
