/**
 * Pipe trunnion: how much the weld's joint matters (roadmap 1.3, ADV/JNC-06), the two joints of src/app/joint/joints.js.
 * The weld leg is the one typed under "Weld at the pipe": the app holds no leg for a trunnion, so a blank one stops the
 * comparison (Input required) and nothing is filled in. Read from both joints:
 *  - k, the local flexibility as EPRI TR-110162 defines it (trunnion-fe.js trunnionFlexibility); it does not depend on the
 *    loads. Not given for a solid trunnion: that report is on pipe trunnions;
 *  - the hot spots at the loads typed, put together as the shell FE table above does (trunnion-compare.js combineFe), but
 *    from the weld's own toe, at the end of the leg.
 * Pure; no DOM. MPa.
 */
import { judgedItem, meshesOf } from '../convergence/series.js';
import { REAL_WELD_LIMIT, changeOf, hotSpotReadable } from '../joint/joints.js';
import { inputRequiredText, isBlank, missingInputs } from '../ui-kit/fields.js';
import { TRUNNION_FIELDS, normalizeTrunnionCase } from './trunnion-case.js';
import { combineFe, feCompareProblems, feTrunnionInput } from './trunnion-compare.js';
import { WELD_LINK, trunnionFeProblems, trunnionFlexibility, weldToeRead } from './trunnion-fe.js';

export const TRUNNION_JOINT_LIMITS = Object.freeze([
  REAL_WELD_LIMIT,
  'On a thick pipe k is close to 0, so a small change in the joint is a large percentage of it.',
  'The weld leg is the one typed under "Weld at the pipe", the same all round. A larger weld makes the rigid case stiffer still.',
  'The hot spots here are read from the weld\'s toe, at the end of its leg. The table above has no weld, so its toe is at the trunnion\'s outside surface: its numbers differ from both columns here.',
  'The stresses follow the loads typed, without pressure and with the pipe\'s own beam stress taken away, as in the table above.',
  'The shell FE above is unchanged and stays the cross-check. No published test or model with this weld was found to compare with.',
]);

const LEG = TRUNNION_FIELDS.weld.find(([path]) => path === 'weld.leg');
const GROUPS = Object.freeze({ k: 'Local flexibility k', hot: 'Hot spots at the loads typed, MPa' });
const ROWS = Object.freeze([
  ['k-inPlane', 'k', 'Bending along the pipe (ML)'],
  ['k-outOfPlane', 'k', 'Bending around the pipe (MC)'],
  ['k-torsion', 'k', 'Torsion (MT)'],
  ['weld-along', 'hot', 'Weld toe, along the pipe'],
  ['weld-around', 'hot', 'Weld toe, around the pipe'],
  ['weld-signed', 'hot', 'Weld toe, stress intensity'],
  ['pad-along', 'hot', 'Pad\'s edge, along the pipe'],
  ['pad-around', 'hot', 'Pad\'s edge, around the pipe'],
]);

/** The leg typed (mm); NaN when blank. */
export const trunnionJointLeg = (c) => (isBlank(c.weld.leg) ? NaN : Number(c.weld.leg));
/** The loads left blank, by name: the stresses wait for them, k does not. */
export const jointLoadsMissing = (c) => missingInputs(TRUNNION_FIELDS.loads, c);

/** What stops the comparison, as sentences: what stops the shell FE, a blank leg, or a leg this trunnion cannot have. */
export function trunnionJointProblems(raw) {
  const c = normalizeTrunnionCase(raw);
  const leg = trunnionJointLeg(c);
  const out = feCompareProblems(c);
  if (isBlank(c.weld.leg)) return [...out, inputRequiredText([LEG[1]])];
  if (!(leg > 0)) return [...out, 'The weld leg must be more than 0.'];
  return out.length ? out : trunnionFeProblems({ ...feTrunnionInput(c), weldLeg: leg, weldLink: WELD_LINK.RIGID });
}

/** The numbers of one solved joint for the case: { values: { row id: number or null }, at: { row id: where }, solid, narrow,
 * unread (the toe beside the trunnion cannot be read), padded }. */
export function trunnionJointNumbers(result, raw) {
  const c = normalizeTrunnionCase(raw);
  const g = result.geometry;
  const padded = g.Tpad > g.T;
  const wide = hotSpotReadable(g);
  const readable = wide && weldToeRead(result);
  const k = g.solid ? null : trunnionFlexibility(result).k;
  const fe = jointLoadsMissing(c).length ? null : combineFe(result, c);
  const values = Object.fromEntries(['inPlane', 'outOfPlane', 'torsion'].map((key) => [`k-${key}`, k?.[key] ?? null]));
  const at = {};
  const read = (id, from) => { values[id] = from?.value ?? null; at[id] = from?.location ?? ''; };
  const weld = readable ? fe?.places.WELD : null;
  read('weld-along', weld?.along);
  read('weld-around', weld?.around);
  read('weld-signed', readable && fe?.governing ? { value: fe.governing.signed.stressIntensity, location: fe.governing.location } : null);
  if (padded) {
    read('pad-along', fe?.places.PAD_EDGE.along);
    read('pad-around', fe?.places.PAD_EDGE.around);
  }
  return { values, at, solid: g.solid, narrow: !wide, unread: wide && !readable, padded };
}

/** The table's rows: { id, group, title, label, line, rigid, change, at }; the pad's only with a pad. */
export function trunnionJointRows(line, rigid) {
  const padded = Boolean((line ?? rigid)?.padded);
  return ROWS.filter(([id]) => padded || !id.startsWith('pad-')).map(([id, group, label]) => {
    const [a, b] = [line, rigid].map((n) => n?.values[id] ?? null);
    return { id, group, title: GROUPS[group], label, line: a, rigid: b, change: changeOf(a, b), at: [line?.at[id] ?? '', rigid?.at[id] ?? ''] };
  });
}

/** One joint's numbers over its meshes, judged. results: [{ mesh, joint: trunnionJointNumbers() }], coarsest first. */
export function trunnionJointConvergence(id, results) {
  const { sizes, ...run } = meshesOf(results.map((r) => r.mesh.unknowns));
  const items = ROWS.filter(([row]) => results.every((r) => Number.isFinite(r.joint.values[row]))).map(([row, group, label]) => judgedItem(sizes, {
    id: `${id}-${row}`, name: group === 'k' ? `k, ${label}` : label, values: results.map((r) => r.joint.values[row]),
    ...(group === 'k' ? { quantity: 'SELECTED_DISPLACEMENT', unit: '', digits: 2 } : { quantity: 'WELD_STRUCTURAL_STRESS' }),
  }));
  return { ...run, items };
}
