/**
 * Branch connection: how much the joint matters (roadmap 1.3, ADV/JNC-06). The shell FE solved twice on the same kind of
 * mesh, both with the fillet weld's two toes on it (trunnion-fe.js `weldLeg`), so only the joint differs:
 *  - LINE: the two shells joined where their mid-surfaces cross, and nowhere else: the joint that gives most. It is the
 *    page's own model;
 *  - RIGID: every node between the two toes tied into one rigid piece: the stiff case (owner, 2026-12-22).
 * Read from both: k as branch-fe.js; C just outside the weld's toes; and the hot spot, the run's surface stress carried in
 * a straight line from 0.4·t and 1.0·t beyond the toe to the toe, the run's own beam stress taken away, ÷ (M / Z).
 * The leg is the hand check's own least fillet, so there is no input and no number here without a source. Pure; no DOM.
 */
import { judgedItem, meshesOf } from '../convergence/series.js';
import { BRANCH_MOMENTS } from '../convergence/branch-series.js';

export const JOINTS = Object.freeze([
  Object.freeze({ id: 'line', link: 'LINE', name: 'Joined at the weld line' }),
  Object.freeze({ id: 'rigid', link: 'RIGID', name: 'Rigid over the weld leg' }),
]);
export const JOINT_QUANTITIES = Object.freeze([
  Object.freeze({ id: 'k', name: 'Flexibility k' }),
  Object.freeze({ id: 'C', name: 'Stress index C, just outside the weld toes' }),
  Object.freeze({ id: 'hot', name: 'Hot spot on the run ÷ (M/Z)' }),
]);
export const WELD_LEG_BASIS = 'the least branch fillet of ASME B31.3 328.5.4, as the reinforcement check above takes it: throat tc the lesser of 0.7·T̄b and 6 mm, leg tc·√2';
export const HOT_SPOT_BASIS = 'straight line to the toe from 0.4·t and 1.0·t beyond it, the points of the IIW fatigue design recommendations for the structural hot spot stress';
export const JOINT_LIMITS = Object.freeze([
  'A real weld is steel: stiffer than no weld, softer than rigid. So the k of this shell model with its real weld lies between the two. The stresses need not lie between them: they show how much the joint matters, not a limit.',
  'The least code fillet is used. A larger weld makes the rigid case stiffer still.',
  'C in the rigid case is read at a sharp corner, where the rigid piece ends: it never passes the convergence check. The hot spot is read further out.',
  'The hot spot is read on the run only, on the lines through the branch\'s centre along and across the run. It is a thin-shell result, not a fatigue check.',
  'The main shell FE above is unchanged and stays the page\'s result. No published test or model with this weld was found to compare with.',
]);

/** The weld leg (mm) from the reinforcement check's result, or null when that check could not be done. */
export const jointWeldLeg = (reinforcement) => (reinforcement?.ok ? reinforcement.tc * Math.SQRT2 : null);

/** One FE spec for each joint: the page's own (branchFeSpec) with the leg. */
export const jointSpecs = (spec, leg) => Object.fromEntries(JOINTS.map(({ id, link }) => [id, { ...spec, weldLeg: leg, weldLink: link }]));

const CASES = Object.freeze({ inPlane: 'ML', outOfPlane: 'MC', torsion: 'MT' });
const UNIT_MOMENT = 1e6; // N·mm: the model's unit moments, 1 kN·m

/** k, C and the hot spots of one solved joint (solveBranchFe's result with a weld leg). */
export function jointNumbers(result) {
  const g = result.geometry;
  // With a narrow pad the outer reading point falls past the pad's edge, on the thinner run: no hot spot then.
  const readable = !(g.Tpad > g.T) || g.toeWeld + g.Tpad <= g.toePad;
  const nominal = UNIT_MOMENT / result.branch.z;
  const hot = {};
  const hotAt = {};
  for (const [key, name] of Object.entries(CASES)) {
    const top = readable ? result.cases[name].points.filter((p) => p.place === 'WELD').reduce((a, b) => (b.stressIntensity > a.stressIntensity ? b : a)) : null;
    hot[key] = top ? top.stressIntensity / nominal : null;
    // The two ends of a line are equal by symmetry, so only the line is named.
    hotAt[key] = top ? `${'AB'.includes(top.location[0]) ? 'along' : 'across'} the run, ${top.location[1] === 'u' ? 'outside' : 'inside'}` : '';
  }
  return { k: result.branch.k, C: result.branch.C, hot, hotAt };
}

/** One joint's numbers over its meshes, judged. results: [{ mesh, joint: jointNumbers() }], coarsest first. */
export function jointConvergence(id, results) {
  const { sizes, ...run } = meshesOf(results.map((r) => r.mesh.unknowns));
  const item = (q, key, label) => judgedItem(sizes, {
    id: `${id}-${q.id}-${key}`, name: `${label}: ${q.id === 'hot' ? 'hot spot' : q.id}`, unit: '', digits: 2,
    values: results.map((r) => r.joint[q.id][key]),
    quantity: q.id === 'k' ? 'SELECTED_DISPLACEMENT' : 'WELD_STRUCTURAL_STRESS',
    kind: q.id === 'C' && id === 'rigid' ? 'CORNER' : 'SMOOTH', // the rigid piece ends in a corner at the toe
  });
  const shown = JOINT_QUANTITIES.filter((q) => results.every((r) => r.joint[q.id].inPlane !== null));
  return { ...run, items: shown.flatMap((q) => BRANCH_MOMENTS.map(([key, label]) => item(q, key, label))) };
}

/** The table's rows: { quantity, key, label, line, rigid, change }; change: the rigid joint's number against the other's. */
export function jointRows(line, rigid) {
  return JOINT_QUANTITIES.flatMap((quantity) => BRANCH_MOMENTS.map(([key, label]) => {
    const [a, b] = [line, rigid].map((n) => n?.[quantity.id][key] ?? null);
    return { quantity, key, label, line: a, rigid: b, change: a !== null && b !== null && a !== 0 ? b / a - 1 : null };
  }));
}
