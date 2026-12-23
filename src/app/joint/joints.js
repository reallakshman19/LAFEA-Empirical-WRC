/**
 * How much a weld's joint matters (roadmap 1.3, ADV/JNC-06), shared by the Branch and the Pipe trunnion tabs. The shell FE
 * solved twice on the same kind of mesh, both with the fillet weld's two toes on it (trunnion-fe.js `weldLeg`), so only the
 * joint differs:
 *  - LINE: the two shells joined where their mid-surfaces cross, and nowhere else: the joint that gives most;
 *  - RIGID: every node between the two toes tied into one rigid piece: the stiff case (owner, 2026-12-22).
 * Pure; no DOM.
 */
export const JOINTS = Object.freeze([
  Object.freeze({ id: 'line', link: 'LINE', name: 'Joined at the weld line' }),
  Object.freeze({ id: 'rigid', link: 'RIGID', name: 'Rigid over the weld leg' }),
]);
export const HOT_SPOT_BASIS = 'straight line to the toe from 0.4·t and 1.0·t beyond it, the points of the IIW fatigue design recommendations for the structural hot spot stress';
/** What the comparison means, whatever is welded. */
export const REAL_WELD_LIMIT = 'A real weld is steel: stiffer than no weld, softer than rigid. So the k of this shell model with its real weld lies between the two. The stresses need not lie between them: they show how much the joint matters, not a limit.';

/** One FE spec for each joint: the page's own with the leg. */
export const jointSpecs = (spec, leg) => Object.fromEntries(JOINTS.map(({ id, link }) => [id, { ...spec, weldLeg: leg, weldLink: link }]));

/** With a narrow pad the hot spot's outer reading point falls past the pad's edge, on the thinner pipe: none is read then. */
export const hotSpotReadable = (g) => !(g.Tpad > g.T) || g.toeWeld + g.Tpad <= g.toePad;

/** The rigid joint's number against the other's; null where either is missing or there is nothing to compare with. */
export const changeOf = (line, rigid) => (Number.isFinite(line) && Number.isFinite(rigid) && line !== 0 ? rigid / line - 1 : null);
