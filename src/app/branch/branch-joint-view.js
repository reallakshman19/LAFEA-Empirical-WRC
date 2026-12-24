/**
 * Branch connection, the two joints side by side (branch-joint.js), through the shared view (src/app/joint/joint-view.js),
 * for the tab and for the record. Pure: HTML strings, no DOM.
 */
import { esc, fixed } from '../ui-kit/fields.js';
import { jointConvergenceTables, jointSketchSvg, movesText, pairTableHtml, placesText } from '../joint/joint-view.js';
import { HOT_SPOT_BASIS } from '../joint/joints.js';
import { AGAINST_SOLIDS } from '../fatigue/not-read.js';
import { WELD_LEG_BASIS, jointRows } from './branch-joint.js';

export const branchJointSketch = (dims) => jointSketchSvg(dims, { role: 'branch-joint-sketch', run: 'run', tube: 'branch' });

const viewRows = (line, rigid) => jointRows(line, rigid).map(({ quantity, key, ...row }) => ({
  ...row, id: `${quantity.id}-${key}`, group: quantity.id, title: quantity.name, digits: 2, place: quantity.id === 'hot' ? placesText(line?.hotAt[key], rigid?.hotAt[key]) : '',
}));

/** The answer in one line: how far each number moves from the weld-line joint to the rigid one, over the three moments. */
export const jointSummary = (line, rigid) => `Over the three moments, making the weld rigid moves ${movesText(viewRows(line, rigid), { k: 'k', C: 'C', hot: 'the hot spot' })}.`;

/** The table. line, rigid: jointNumbers() of the shown mesh (null while solving); studies: { line, rigid } or null. */
export const jointTableHtml = (line, rigid, studies = null, options = {}) => pairTableHtml(viewRows(line, rigid), { role: 'branch-joint-table', head: 'Moment on the branch', studies, ...options });

/** Against the solid models: the run's side by size (public/calculix/sizes.json, eight branches without a pad, each with its weld), and the branch's side, which
 * neither joint's hot spot reads (tools/calculix/solid/more.json, by fatigue/not-read.js). */
const { joint: SIDE } = AGAINST_SOLIDS;
export const JOINT_AGAINST_SOLIDS = `Neither hot spot is the highest stress at the weld: both are on the run's side only. The branch's own side is not in this table (the fatigue screen below reads it), and in solid models of ${SIDE.models} branches with half the run's wall it was ${SIDE.bare[0]} to ${SIDE.bare[1]} times what the rigid weld reads without a pad, and ${SIDE.padded[0]} to ${SIDE.padded[1]} times with one. On the run's side alone, for the moment around the run on eight branches without a pad, the weld-line joint read 20 to 40 % low and the rigid weld from 7 % low to 21 % high.`;
const noHotSpot = (numbers) => numbers && numbers.hot.inPlane === null;
export const jointNoteHtml = (leg, numbers) => `<p class="wrc__help" data-role="branch-joint-note">Weld leg ${fixed(leg)} mm: ${esc(WELD_LEG_BASIS)}. Hot spot: ${esc(HOT_SPOT_BASIS)}.${noHotSpot(numbers) ? ' <strong>No hot spot here:</strong> the pad is too narrow, so the outer reading point falls past its edge.' : ` ${esc(JOINT_AGAINST_SOLIDS)}`}</p>`;

/** The record's section: joint is the panel's finished run, { leg, dims, line, rigid, studies }. */
export function jointRecordHtml(joint) {
  return `<h2 data-role="record-joint">Shell FE: how much the joint matters</h2><div class="sketch">${branchJointSketch(joint.dims)}</div><p>${esc(jointSummary(joint.line, joint.rigid))}</p>${jointTableHtml(joint.line, joint.rigid, joint.studies, { words: true })}${jointNoteHtml(joint.leg, joint.line)}${jointConvergenceTables(joint.studies)}`;
}
