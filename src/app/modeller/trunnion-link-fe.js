/**
 * Roadmap 2.1: the Pipe trunnion tab's own shell FE for the trunnion in a model. The model's sizes go into the tab's
 * case, and from there on everything is the tab's: its FE input (wall less mill tolerance and corrosion, the pad less
 * its tolerance), its solver (trunnion-fe.js, in trunnion-worker.js), its comparison with Kellogg. No solver, mesh or
 * number of the modeller's own. Loaded on the first run. Pure; no DOM.
 */
import { mergeTrunnion, readTrunnion } from './trunnion-link.js';
import { missingInputs, runTrunnionCase } from '../trunnion/trunnion-case.js';
import { feCompareProblems, feTrunnionInput, trunnionFeComparison } from '../trunnion/trunnion-compare.js';
import { TRUNNION_FE_LIMITS } from '../trunnion/trunnion-fe.js';

export { TRUNNION_FE_LIMITS };
/** Meshes solved, coarse first: as the tab's run with "a finer mesh", and one more so the change can be seen to shrink. */
export const MODEL_FE_LEVELS = Object.freeze([0, 1, 2]);

/** What to run: { state: 'INPUT_REQUIRED' | 'NOT_AVAILABLE' | 'READY', reasons, case, input }. Throws as readTrunnion does. */
export function trunnionFePlan(features, prefix, tabCase) {
  const read = readTrunnion(features, prefix);
  const c = mergeTrunnion(tabCase, read);
  const missing = missingInputs(c);
  if (missing.length) return { state: 'INPUT_REQUIRED', reasons: missing, case: c, input: null };
  const problems = feCompareProblems(c);
  if (problems.length) return { state: 'NOT_AVAILABLE', reasons: problems, case: c, input: null };
  return { state: 'READY', reasons: [], case: c, input: feTrunnionInput(c), padFromTab: read.pad === undefined };
}

/** The numbers shown: the tab's hand checks and its FE comparison, plus each FE number on every mesh solved. */
export function trunnionFeView(c, results) {
  const { kellogg, wrc, allowable } = runTrunnionCase(c);
  const comparison = trunnionFeComparison(c, kellogg, results);
  const each = results.map((r) => trunnionFeComparison(c, kellogg, [r]));
  const places = new Map((kellogg.places ?? []).map((p) => [p.id, p]));
  const rows = comparison.rows.map((row, i) => {
    const p = places.get(row.place);
    return { ...row, byMesh: each.map((e) => e.rows[i].fe), kelloggWithPressure: i % 2 ? p.SC : p.SL, utilisation: (i % 2 ? p.SC : p.SL) / allowable.value };
  });
  const points = comparison.points.map((p, i) => ({ location: p.location, ...p.signed, byMesh: each.map((e) => e.points[i].signed.stressIntensity) }));
  return { kellogg, wrc, allowable, rows, points, governing: comparison.governing, unknowns: results.map((r) => r.mesh.unknowns) };
}
