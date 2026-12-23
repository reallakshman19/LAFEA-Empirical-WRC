/**
 * The hot-spot stress ranges a fatigue screen needs (roadmap 3.2), from the shell FE results the tabs already solve.
 * Pure: no DOM. Each load's stress across the weld toe is added as its size (iiw-fatigue.js says why), and the pipe's
 * beam stress is kept in: the structural hot-spot stress is the whole stress at the toe.
 *
 * Across the toe: at the four WRC axis points of a trunnion or branch, A and B lie on the pipe's axis, where the toe
 * runs around the pipe, so the stress across it is the one along the pipe; at C and D the toe runs along the pipe and
 * the stress across it is the one around. A shoe's stations say which way their toe runs (shoe-fe.js `across`).
 * Units: MPa, mm.
 */
import { judgeConvergence } from '../../core/mesh-convergence/index.js';
import { meshesOf } from '../convergence/series.js';

const across = (p) => (/^[AB]/u.test(p.location) ? p.totalLongitudinal : p.circumferential);
const PLACE_WORDS = Object.freeze({ WELD: 'At the weld toe', PAD_EDGE: 'At the pad\'s edge' });

/** The wall the crack would grow through at a place of a trunnion or branch model, the one the FE reads its hot spot on:
 * the pipe and pad together at the weld toe (Tpad is the pipe's wall where there is no pad), the pipe at the pad's edge. */
const wallAt = (g, place) => (place === 'WELD' ? g.Tpad : g.T);

/**
 * A trunnion or branch FE result (trunnion-fe.js) scaled by load factors ({ caseName: multiple of its unit load }):
 * for each place, the largest range across the toe over the 8 readings (4 axis points, outside and inside).
 * Returns [{ id, label, range, thickness, location }].
 */
export function axisPointRanges(result, factors) {
  const names = Object.keys(factors).filter((n) => result.cases[n] && factors[n]);
  const first = result.cases[Object.keys(result.cases)[0]].points;
  const out = new Map();
  first.forEach((p, i) => {
    const range = names.reduce((s, n) => s + Math.abs(factors[n]) * Math.abs(across(result.cases[n].points[i])), 0);
    const best = out.get(p.place);
    if (!best || range > best.range) out.set(p.place, { id: `fatigue-${p.place}`, label: PLACE_WORDS[p.place] ?? p.place, range, thickness: wallAt(result.geometry, p.place), location: p.location });
  });
  return [...out.values()];
}

/** A shoe FE result (shoe-fe.js) for one load case { W, WL, WC } in kN: the largest range across a toe at each place. */
export function shoeStationRanges(result, kN) {
  const loads = Object.fromEntries(['W', 'WL', 'WC'].map((c) => [c, Math.abs(Number(kN[c]) || 0)]));
  const out = new Map();
  const words = { shoe: 'At the shoe\'s weld toes', padEdge: 'At the pad\'s edge' };
  result.cases.W.stations.forEach((st, k) => {
    for (const sf of ['out', 'in']) {
      const range = Object.keys(loads).reduce((s, c) => s + loads[c] * Math.abs(result.cases[c].stations[k][sf].total[st.across]), 0);
      const best = out.get(st.place);
      if (!best || range > best.range) out.set(st.place, { id: `fatigue-${st.place}`, label: words[st.place] ?? st.place, range, thickness: st.T, location: `${st.plate ?? ''} ${st.edge ?? ''}`.trim() });
    }
  });
  return [...out.values()];
}

/**
 * Each range judged over the run's meshes (roadmap 1.1): rangesOf(result) gives one mesh's rows, results are the
 * meshes coarsest first, `shown` the index of the mesh whose numbers are shown. The rows of the shown mesh, each with
 * its verdict (PASS, NOT_CONVERGED, SINGULAR, NOT_JUDGED) and the judged series.
 */
export function judgedRanges(results, rangesOf, shown, counts = results.map((r) => r.mesh.unknowns)) {
  const each = results.map(rangesOf);
  const { sizes } = meshesOf(counts);
  return each[shown].map((row) => {
    const values = each.map((rows) => rows.find((r) => r.id === row.id)?.range ?? null);
    const judged = judgeConvergence({ values, meshSizes: sizes, quantity: 'WELD_STRUCTURAL_STRESS' });
    return { ...row, verdict: judged.verdict, judged };
  });
}

/** The branch's three unit moments (1 kN·m each, trunnion-fe.js), as the branch tab names them. */
export const BRANCH_UNIT_MOMENTS = Object.freeze([
  Object.freeze({ id: 'ML', name: 'In-plane moment' }),
  Object.freeze({ id: 'MC', name: 'Out-of-plane moment' }),
  Object.freeze({ id: 'MT', name: 'Torsion' }),
]);

/**
 * A branch FE result: for each unit moment alone, the largest hot-spot range across a toe on the run (MPa per kN·m),
 * at the weld toe or the pad's edge, with that place's wall. [{ id, name, unit, range, thickness, location }].
 */
export function branchUnitRanges(result) {
  return BRANCH_UNIT_MOMENTS.map(({ id, name }) => {
    const top = axisPointRanges(result, { [id]: 1 }).reduce((a, b) => (b.range > a.range ? b : a));
    return { id: `unit-${id}`, name, unit: 'kN·m', range: top.range, thickness: top.thickness, location: `${top.label}, ${top.location}` };
  });
}

/** The branch's per-unit ranges judged over the run's meshes (each result carries `fatigueUnit`, from the worker). */
export const judgedUnitRanges = (results, shown) => judgedRanges(results, (r) => r.fatigueUnit ?? [], shown);
