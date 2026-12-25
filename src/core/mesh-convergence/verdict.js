/**
 * The one convergence verdict every FE tab shows beside its numbers (roadmap 1.1): PASS, NOT_CONVERGED or SINGULAR from
 * three meshes of the same model, or NOT_JUDGED when there are not three values to judge. Pure: no DOM.
 *
 * PASS needs all of these, with the core's own rules:
 *  1. a publishable trend (sequence.js; the list is runContinuumConvergenceStudy's publication policy);
 *  2. the core's acceptance limit on the change between the two finest meshes (mesh-convergence-framework.js, spec
 *     §10.4): 5 % weld structural stress, 3 % section (SCL) stress, 2 % strain energy, 1 % displacement;
 *  3. the grid convergence index (the estimated error left, GCI with the study's factor 1.25) within the same limit.
 *     A number that converges slowly can move little between two meshes and still be far from its limit value.
 * Or, since 2026-12-25 (the owner's decision), a small swing: a series that goes up and down between meshes passes when its
 * lowest and highest mesh are within SWING_LIMIT (2 %) of each other, or within the quantity's own limit where that is less
 * (1 % for a displacement). It has no trend to extrapolate, so it gets no Richardson value and no GCI, and it says so. The core
 * itself accepts monotonic histories only, and its own study is unchanged. A number that keeps moving one way without its
 * changes shrinking (DIVERGENT) is not a swing, however little it moves: nothing on three meshes says where it stops.
 *
 * kind says what the model's geometry allows:
 *  - SMOOTH: read where the exact stress is finite (a hot spot 0.4 t from the weld, a section, a displacement, a load);
 *    a growing series is "not converged", never "singular";
 *  - PEAK: the highest over an area that can hold a corner: SINGULAR when it grows at every step without slowing down;
 *  - CORNER: read at a sharp corner, where elastic stress has no finite value: SINGULAR when it grows at every step,
 *    and never PASS.
 */
import { canonicalQuantityHistory, qualifyConvergence } from '../lafea-meshing/mesh-convergence-framework.js';
import { classifySequence } from './sequence.js';

export const CONVERGENCE_VERDICTS = Object.freeze(['PASS', 'NOT_CONVERGED', 'SINGULAR', 'NOT_JUDGED']);
export const CONVERGENCE_KINDS = Object.freeze(['SMOOTH', 'PEAK', 'CORNER']);
export const VERDICT_WORDS = Object.freeze({ PASS: 'Pass', NOT_CONVERGED: 'Not converged', SINGULAR: 'Singular', NOT_JUDGED: 'Not judged' });

/** As LAFEA_CONTINUUM_CONVERGENCE_PUBLICATION_POLICY (the check holds the two together). */
export const SEQUENCE_RULES = Object.freeze({ gciSafetyFactor: 1.25, nearZeroAbsolute: 1e-12, orderStabilityRelativeTolerance: 0.2 });
export const PUBLISHABLE_TRENDS = Object.freeze(['ASYMPTOTIC', 'MONOTONIC_CONVERGING', 'NEAR_ZERO_FINE_DIFFERENCE']);

/** The most a number may go up and down in all over the meshes, as a share of the finest, and still pass (owner, 2026-12-25). */
export const SWING_LIMIT = 0.02;

export const QUANTITY_WORDS = Object.freeze({
  STRAIN_ENERGY: 'an energy ratio',
  SELECTED_DISPLACEMENT: 'a displacement or temperature',
  SCL_MEMBRANE_STRESS: 'a section membrane stress',
  SCL_MEMBRANE_PLUS_BENDING_STRESS: 'a section membrane + bending stress',
  WELD_STRUCTURAL_STRESS: 'a structural stress',
});
export const TREND_WORDS = Object.freeze({
  NEAR_ZERO_SCALE_LIMITED: 'zero on every mesh',
  NEAR_ZERO_FINE_DIFFERENCE: 'no change',
  OSCILLATORY: 'oscillating',
  DIVERGENT: 'diverging',
  PRE_ASYMPTOTIC: 'not settled',
  MONOTONIC_CONVERGING: 'converging',
  ASYMPTOTIC: 'converging',
});

/** Mesh sizes from the equation or element counts of two-dimensional meshes of one body: h ∝ N^(−1/2) (Celik et al. 2008, step 1). */
export const meshSizesFromCounts = (counts) => counts.map((count) => 1 / Math.sqrt(count));

/** A share as a percentage in words: 0.0004 is "under 0.1 %", not "0.0 %". */
export const percentWords = (x) => (x !== 0 && Math.abs(x) < 0.0005 ? 'under 0.1 %' : `${(Math.abs(x) * 100).toFixed(1)} %`);
const pc = percentWords;

/**
 * Judges one number. { values, meshSizes } coarsest first; quantity: one of the core's convergence quantities; kind.
 * Returns { verdict, word, trend, trendWords, kind, quantity, values, meshSizes, change (signed, finest step), swing,
 * limit, observedOrder, richardson, gci (fraction), reason }.
 */
export function judgeConvergence({ values, meshSizes, quantity, kind = 'SMOOTH' }) {
  if (!CONVERGENCE_KINDS.includes(kind)) throw new RangeError(`Unknown convergence kind ${kind}`);
  const list = Array.from(values, (value) => (Number.isFinite(value) ? value : null));
  const sizes = Array.from(meshSizes);
  const base = {
    trend: null, trendWords: null, kind, quantity, values: list, meshSizes: sizes, change: null, swing: null,
    limit: null, observedOrder: null, richardson: null, gci: null,
  };
  const done = (verdict, reason, more = {}) => Object.freeze({ ...base, ...more, verdict, word: VERDICT_WORDS[verdict], reason });
  if (list.length < 3) return done('NOT_JUDGED', `Convergence needs three meshes; this run has ${list.length}.`);
  const missing = list.findIndex((value) => value === null);
  if (missing >= 0) return done('NOT_JUDGED', `Mesh ${missing + 1} gave no value here.`);
  if (sizes.length !== list.length || sizes.some((h, i) => !(h > 0) || (i > 0 && !(h < sizes[i - 1])))) {
    return done('NOT_JUDGED', 'The meshes are not each finer than the one before.');
  }
  const sequence = classifySequence(list, sizes, SEQUENCE_RULES);
  const core = qualifyConvergence(canonicalQuantityHistory(quantity, list));
  const [medium, fine] = list.slice(-2);
  const scale = Math.abs(fine);
  const change = scale > 0 ? (fine - medium) / scale : null;
  const swing = scale > 0 ? (Math.max(...list) - Math.min(...list)) / scale : null;
  const gci = sequence.gciFineAbsolute !== null && scale > 0 ? sequence.gciFineAbsolute / scale : null;
  const more = {
    trend: sequence.classification, trendWords: TREND_WORDS[sequence.classification], change, swing, limit: core.limit,
    observedOrder: sequence.observedOrder, richardson: sequence.richardsonExtrapolatedValue, gci,
  };
  if (sequence.classification === 'NEAR_ZERO_SCALE_LIMITED') return done('NOT_JUDGED', 'Zero on every mesh: nothing to judge.', more);
  const grows = list.every((value, i) => i === 0 || Math.abs(value) > Math.abs(list[i - 1]));
  if (grows && (kind === 'CORNER' || (kind === 'PEAK' && sequence.classification === 'DIVERGENT'))) {
    return done('SINGULAR', `${kind === 'CORNER' ? 'Read at a sharp corner, and it' : 'It'} grows on every finer mesh (${pc(change)} on the last): it has no finite value to converge to. Do not use it against a limit.`, more);
  }
  if (kind === 'CORNER') return done('NOT_CONVERGED', 'Read at a sharp corner, where elastic stress has no finite value: do not use it against a limit.', more);
  const limitWords = `the ${pc(core.limit)} limit for ${QUANTITY_WORDS[quantity] ?? 'this quantity'}`;
  if (sequence.classification === 'OSCILLATORY') {
    const allowed = Math.min(SWING_LIMIT, core.limit); const inAll = `it goes up and down between meshes, within ${pc(swing)} in all`;
    return swing !== null && swing <= allowed
      ? done('PASS', `Settled to a small swing: ${inAll}, inside the ${pc(allowed)} allowed. There is no trend, so the error left is not estimated.`, more)
      : done('NOT_CONVERGED', `Oscillating: ${inAll}, over the ${pc(allowed)} allowed. There is no trend to extrapolate.`, more);
  }
  if (sequence.classification === 'DIVERGENT') return done('NOT_CONVERGED', `Diverging: its changes do not shrink as the mesh gets finer (${pc(change)} on the last).`, more);
  if (!PUBLISHABLE_TRENDS.includes(sequence.classification)) return done('NOT_CONVERGED', 'Its rate of convergence has not settled yet.', more);
  if (Math.abs(change) > core.limit || !core.accepted) return done('NOT_CONVERGED', `Converging, but it still moves ${pc(change)} on the last mesh, over ${limitWords}.`, more);
  if (gci !== null && gci > core.limit) return done('NOT_CONVERGED', `Converging slowly: ${pc(change)} on the last mesh, but the estimated error left (GCI) is ${pc(gci)}, over ${limitWords}.`, more);
  return done('PASS', gci === null
    ? `No change on the last mesh, within ${limitWords}.`
    : `Converging: ${pc(change)} on the last mesh and an estimated error left (GCI) of ${pc(gci)}, both within ${limitWords}.`, more);
}

/** The worst of several verdicts, for one line over a table: SINGULAR numbers are listed apart, as they are never used. */
export function summarizeVerdicts(judged) {
  const count = Object.fromEntries(CONVERGENCE_VERDICTS.map((v) => [v, judged.filter((j) => j.verdict === v).length]));
  const usable = judged.length - count.SINGULAR;
  const verdict = usable > 0 && count.PASS === usable ? 'PASS' : count.NOT_CONVERGED ? 'NOT_CONVERGED' : count.NOT_JUDGED || !judged.length ? 'NOT_JUDGED' : 'SINGULAR';
  return Object.freeze({ verdict, word: VERDICT_WORDS[verdict], total: judged.length, ...count });
}
