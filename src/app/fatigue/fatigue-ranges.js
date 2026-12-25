/**
 * The hot-spot stress ranges a fatigue screen needs (roadmap 3.2), from the shell FE results the tabs already solve.
 * Pure: no DOM. The range is the principal stress near the perpendicular to the toe (hot-spot-range.js), and the pipe's beam
 * stress is kept in: the structural hot-spot stress is the whole stress at the toe. By default each load cycles on its own,
 * so the worst of their signs is taken; `signed` keeps them, for the difference between two load states.
 *
 * A trunnion or branch is read the whole way round its weld, on the pipe and on the tube (trunnion/toe-round.js), which gives each
 * stress in its toe's own direction. A shoe's stations say which way their toe runs (shoe-fe.js `across`).
 * Units: MPa, mm.
 */
import { judgeConvergence } from '../../core/mesh-convergence/index.js';
import { meshesOf } from '../convergence/series.js';
import { scaled, signedRange, worstSignRange } from './hot-spot-range.js';

const rangeOf = (terms, signed) => (signed ? signedRange : worstSignRange)(terms);
const PLACE_WORDS = Object.freeze({
  WELD: ({ pipe }) => `At the weld toe, on the ${pipe}`, WELD_TUBE: ({ tube }) => `At the weld toe, on the ${tube}`, PAD_EDGE: () => 'At the pad\'s edge',
});
/** What is welded, in the tab's words. */
export const TRUNNION_PARTS = Object.freeze({ pipe: 'pipe', tube: 'trunnion' });
export const BRANCH_PARTS = Object.freeze({ pipe: 'run', tube: 'branch' });

/** The wall the crack would grow through: the pipe and pad together at the weld toe (Tpad is the pipe's wall where there is no pad), the tube's
 * on its side, the pipe at the pad's edge. */
const wallAt = (g, place) => ({ WELD: g.Tpad, WELD_TUBE: g.tw, PAD_EDGE: g.T })[place];

/** An angle round the tube as words: from the side (0, C or D) to the line along the pipe (90, A or B). */
const roundWords = (angle, { pipe }) => {
  const turned = Math.round(Math.abs((Math.asin(Math.sin((angle * Math.PI) / 180)) * 180) / Math.PI));
  return turned === 0 ? `beside it, round the ${pipe}` : turned === 90 ? `in line with the ${pipe}` : `${turned}° round from beside it towards the line of the ${pipe}`;
};

/**
 * A trunnion, branch or lug FE result with its rigid weld (trunnion-fe.js or wrc/lug-weld.js, cases' `round`; a lug's points say in words where they
 * are, `where`) scaled by load factors ({ caseName: multiple of its unit load }): for each place, the largest range over every reading round the weld, outside and inside. A place with a reading that is not a number has no
 * largest range: NaN, `unread`. Returns [{ id, label, range, angle (degrees from the perpendicular to the toe), across, thickness, location }].
 */
export function roundToeRanges(result, factors, { signed = false, parts = TRUNNION_PARTS } = {}) {
  const names = Object.keys(factors).filter((n) => result.cases[n] && factors[n]);
  const all = Object.values(result.cases);
  const out = new Map();
  all[0].round.forEach((p, i) => {
    const best = out.get(p.place);
    if (best?.unread) return;
    // Asked of the stresses, not of the range: the search for the worst signs passes over what is not a number.
    const read = all.every((c) => [c.round[i].across, c.round[i].along, c.round[i].shear].every(Number.isFinite));
    const r = read ? rangeOf(names.map((n) => scaled(result.cases[n].round[i], factors[n])), signed) : { range: NaN, angle: NaN, across: NaN };
    if (best && read && r.range <= best.range) return;
    out.set(p.place, {
      id: `fatigue-${p.place}`, label: PLACE_WORDS[p.place](parts), ...r, thickness: wallAt(result.geometry, p.place),
      ...(read ? { location: p.where ?? `${p.face}, ${roundWords(p.angle, parts)}` } : { unread: true, location: 'it cannot be read: the mesh ends too near the weld' }),
    });
  });
  return Object.keys(PLACE_WORDS).flatMap((place) => out.get(place) ?? []);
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

/** The same on the shoe's own plates, a weld's leg up them (shoe-fe.js `plateToes`): the largest range along them and at their ends. */
export function shoePlateRanges(result, kN, { signed = false } = {}) {
  const loads = Object.entries(kN).filter(([c]) => ['W', 'WL', 'WC'].includes(c)).map(([c, v]) => [c, Number(v) || 0]); const out = new Map();
  const words = { side: 'At the weld toe on the plates, along them', end: 'At the weld toe on the plates, at their ends' };
  result.cases.W.plateToes.forEach((toe, k) => {
    if (!toe.edge) return;
    const r = rangeOf(loads.map(([c, v]) => scaled(result.cases[c].plateToes[k], v)), signed); const id = `fatigue-plate-${toe.edge}`;
    if (!out.has(id) || r.range > out.get(id).range) out.set(id, { id, label: words[toe.edge], ...r, thickness: toe.T, location: `plate ${toe.plate + 1}` });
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
 * A branch FE result with its rigid weld: for each unit moment alone, the largest hot-spot range round the weld (MPa per kN·m), on the run or the
 * branch, or at the pad's edge, with that place's wall. [{ id, name, unit, range, thickness, location }].
 */
export function branchUnitRanges(result) {
  return BRANCH_UNIT_MOMENTS.map(({ id, name }) => {
    const top = roundToeRanges(result, { [id]: 1 }, { parts: BRANCH_PARTS }).reduce((a, b) => (b.range > a.range || b.unread ? b : a));
    return { id: `unit-${id}`, spot: top.id, name, unit: 'kN·m', range: top.range, angle: top.angle, thickness: top.thickness, location: `${top.label}, ${top.location}` };
  });
}

/** The stresses round the weld under the three unit moments, for a worker's message: what roundToeRanges needs of a branch result. */
export const branchCases = (result) => Object.fromEntries(BRANCH_UNIT_MOMENTS.map(({ id }) => [id, { round: result.cases[id].round }]));

/** The branch's per-unit ranges judged over the run's meshes (each result carries `fatigueUnit`, from the worker). */
export const judgedUnitRanges = (results, shown) => judgedRanges(results, (r) => r.fatigueUnit ?? [], shown);
