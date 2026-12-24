/**
 * Branch connection, the two joints side by side (branch-joint.js), through the shared view (src/app/joint/joint-view.js),
 * for the tab and for the record. Pure: HTML strings, no DOM.
 */
import { esc, fixed } from '../ui-kit/fields.js';
import { jointConvergenceTables, jointSketchSvg, movesText, pairTableHtml, placesText } from '../joint/joint-view.js';
import { HOT_SPOT_BASIS } from '../joint/joints.js';
import { WELD_LEG_BASIS, jointRows } from './branch-joint.js';

export const branchJointSketch = (dims) => jointSketchSvg(dims, { role: 'branch-joint-sketch', run: 'run', tube: 'branch' });

const viewRows = (line, rigid) => jointRows(line, rigid).map(({ quantity, key, ...row }) => ({
  ...row, id: `${quantity.id}-${key}`, group: quantity.id, title: quantity.name, digits: 2, place: quantity.id === 'hot' ? placesText(line?.hotAt[key], rigid?.hotAt[key]) : '',
}));

/** The answer in one line: how far each number moves from the weld-line joint to the rigid one, over the three moments. */
export const jointSummary = (line, rigid) => `Over the three moments, making the weld rigid moves ${movesText(viewRows(line, rigid), { k: 'k', C: 'C', hot: 'the hot spot' })}.`;

/** The table. line, rigid: jointNumbers() of the shown mesh (null while solving); studies: { line, rigid } or null. */
export const jointTableHtml = (line, rigid, studies = null, options = {}) => pairTableHtml(viewRows(line, rigid), { role: 'branch-joint-table', head: 'Moment on the branch', studies, ...options });

/** Against the solid models by size (public/calculix/sizes.json, eight branches without a pad, each with its weld): which joint's hot spot to use. */
export const JOINT_AGAINST_SOLIDS = 'Use the rigid-weld hot spot for moments along and around the run. Against a solid model of eight branches without a pad, the weld-line joint read 20 to 40 % low for the moment around the run; the rigid weld read from 7 % low to 21 % high. Torsion and pads were not compared.';
const noHotSpot = (numbers) => numbers && numbers.hot.inPlane === null;
export const jointNoteHtml = (leg, numbers) => `<p class="wrc__help" data-role="branch-joint-note">Weld leg ${fixed(leg)} mm: ${esc(WELD_LEG_BASIS)}. Hot spot: ${esc(HOT_SPOT_BASIS)}.${noHotSpot(numbers) ? ' <strong>No hot spot here:</strong> the pad is too narrow, so the outer reading point falls past its edge.' : ` ${esc(JOINT_AGAINST_SOLIDS)}`}</p>`;

/** The record's section: joint is the panel's finished run, { leg, dims, line, rigid, studies }. */
export function jointRecordHtml(joint) {
  return `<h2 data-role="record-joint">Shell FE: how much the joint matters</h2><div class="sketch">${branchJointSketch(joint.dims)}</div><p>${esc(jointSummary(joint.line, joint.rigid))}</p>${jointTableHtml(joint.line, joint.rigid, joint.studies, { words: true })}${jointNoteHtml(joint.leg, joint.line)}${jointConvergenceTables(joint.studies)}`;
}
