/**
 * The hot-spot stress ranges a fatigue screen needs (roadmap 3.2), from the shell FE results the tabs already solve.
 * Pure: no DOM. The range is the principal stress near the perpendicular to the toe (hot-spot-range.js), and the pipe's beam
 * stress is kept in: the structural hot-spot stress is the whole stress at the toe. By default each load cycles on its own,
 * so the worst of their signs is taken; `signed` keeps them, for the difference between two load states.
 *
 * Across the toe: at the four WRC axis points of a trunnion or branch, A and B lie on the pipe's axis, where the toe
 * runs around the pipe, so the stress across it is the one along the pipe; at C and D the toe runs along the pipe and
 * the stress across it is the one around. A shoe's stations say which way their toe runs (shoe-fe.js `across`).
 * Units: MPa, mm.
 */
import { judgeConvergence } from '../../core/mesh-convergence/index.js';
import { meshesOf } from '../convergence/series.js';
import { scaled, signedRange, worstSignRange } from './hot-spot-range.js';

const toeStress = (p) => (/^[AB]/u.test(p.location) ? { across: p.totalLongitudinal, along: p.circumferential, shear: p.shear } : { across: p.circumferential, along: p.totalLongitudinal, shear: p.shear });
const rangeOf = (terms, signed) => (signed ? signedRange : worstSignRange)(terms);
const PLACE_WORDS = Object.freeze({ WELD: 'At the weld toe', PAD_EDGE: 'At the pad\'s edge' });

/** The wall the crack would grow through at a place of a trunnion or branch model, the one the FE reads its hot spot on:
 * the pipe and pad together at the weld toe (Tpad is the pipe's wall where there is no pad), the pipe at the pad's edge. */
const wallAt = (g, place) => (place === 'WELD' ? g.Tpad : g.T);

/**
 * A trunnion or branch FE result (trunnion-fe.js) scaled by load factors ({ caseName: multiple of its unit load }):
 * for each place, the largest range over the 8 readings (4 axis points, outside and inside).
 * A place with a reading that is not a number (a toe that cannot be read) has no largest range: NaN, `unread`.
 * Returns [{ id, label, range, angle (degrees from the perpendicular to the toe), across, thickness, location }].
 */
export function axisPointRanges(result, factors, { signed = false } = {}) {
  const names = Object.keys(factors).filter((n) => result.cases[n] && factors[n]);
  const first = result.cases[Object.keys(result.cases)[0]].points;
  const out = new Map();
  first.forEach((p, i) => {
    const best = out.get(p.place);
    if (best?.unread) return;
    // Asked of the stresses, not of the range: the search for the worst signs passes over what is not a number.
    const read = Object.values(result.cases).every((c) => Object.values(toeStress(c.points[i])).every(Number.isFinite));
    const r = read ? rangeOf(names.map((n) => scaled(toeStress(result.cases[n].points[i]), factors[n])), signed) : { range: NaN, angle: NaN, across: NaN };
    const unread = read ? {} : { unread: true, location: 'beside the trunnion, at C and D, it cannot be read' };
    if (!best || !read || r.range > best.range) out.set(p.place, { id: `fatigue-${p.place}`, label: PLACE_WORDS[p.place] ?? p.place, ...r, thickness: wallAt(result.geometry, p.place), location: p.location, ...unread });
  });
  return [...out.values()];
}

/**
 * A shoe FE result (shoe-fe.js) for one load case, or the difference of two, { W, WL, WC } in kN: the largest range at each
 * place, beside a plate's or the pad's side and beyond its end apart, since their welds can have different classes.
 */
export function shoeStationRanges(result, kN, { signed = false } = {}) {
  const loads = Object.fromEntries(['W', 'WL', 'WC'].map((c) => [c, Number(kN[c]) || 0]));
  const out = new Map();
  const words = { shoe: { side: 'At the shoe\'s weld toes, beside the plates', end: 'At the shoe\'s weld toes, beyond the plates\' ends' }, padEdge: { side: 'At the pad\'s edge, beside it', end: 'At the pad\'s edge, beyond its end' } };
  const stress = (t, dir) => (dir === 'x' ? { across: t.x, along: t.h, shear: t.xh } : { across: t.h, along: t.x, shear: t.xh });
  result.cases.W.stations.forEach((st, k) => {
    for (const sf of ['out', 'in']) {
      const r = rangeOf(Object.keys(loads).map((c) => scaled(stress(result.cases[c].stations[k][sf].total, st.across), loads[c])), signed);
      const key = `${st.place}-${st.edge}`;
      const best = out.get(key);
      if (!best || r.range > best.range) out.set(key, { id: `fatigue-${key}`, label: words[st.place]?.[st.edge] ?? key, ...r, thickness: st.T, location: `${Number.isInteger(st.plate) ? `plate ${st.plate + 1}, ` : ''}${sf === 'out' ? 'outside' : 'inside'}` });
    }
  });
  return [...out.values()];
}

/**
 * The nozzle or lug FE's hot spots (ring-hot-spots.js, for the loads of one case together) as two rows, the toes along the
 * shell from the attachment (A, B) and round it (C, D). `other`: the hot spots of the second load state, or null for zero.
 */
export function ringSpotRanges(hotSpots, thickness, other = null) {
  const best = new Map();
  hotSpots.forEach((spot, i) => {
    const key = /^[AB]/u.test(spot.location) ? 'AB' : 'CD';
    const r = signedRange(other ? [spot, scaled(other[i], -1)] : [spot]);
    if (!best.has(key) || r.range > best.get(key).range) best.set(key, { id: `fatigue-${key}`, label: key === 'AB' ? 'At the toe along the shell (A, B)' : 'At the toe round the shell (C, D)', ...r, thickness, location: spot.location });
  });
  return [...best.values()];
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
    return { id: `unit-${id}`, spot: top.id, name, unit: 'kN·m', range: top.range, thickness: top.thickness, location: `${top.label}, ${top.location}` };
  });
}

/** The point stresses under the three unit moments, for a worker's message: what axisPointRanges needs of a branch result. */
export const branchCases = (result) => Object.fromEntries(BRANCH_UNIT_MOMENTS.map(({ id }) => [id, {
  points: result.cases[id].points.map(({ place, location, totalLongitudinal, circumferential, shear }) => ({ place, location, totalLongitudinal, circumferential, shear })),
}]));

/** The branch's per-unit ranges judged over the run's meshes (each result carries `fatigueUnit`, from the worker). */
export const judgedUnitRanges = (results, shown) => judgedRanges(results, (r) => r.fatigueUnit ?? [], shown);
