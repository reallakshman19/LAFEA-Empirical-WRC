/**
 * Pipe trunnion, the two joints side by side (trunnion-joint.js), through the shared view (src/app/joint/joint-view.js),
 * for the tab and for the record. Pure: HTML strings, no DOM.
 */
import { esc, fixed, inputRequiredText } from '../ui-kit/fields.js';
import { jointConvergenceTables, jointSketchSvg, movesText, pairTableHtml, placesText } from '../joint/joint-view.js';
import { HOT_SPOT_BASIS } from '../joint/joints.js';
import { normalizeTrunnionCase } from './trunnion-case.js';
import { TRUNNION_JOINT_LIMITS, jointLoadsMissing, trunnionJointRows } from './trunnion-joint.js';

export const trunnionJointSketch = (dims) => jointSketchSvg(dims, { role: 'trunnion-joint-sketch', run: 'pipe', tube: 'trunnion' });
const viewRows = (line, rigid) => trunnionJointRows(line, rigid).map((row) => ({ ...row, digits: row.group === 'k' ? 2 : 1, place: row.group === 'hot' ? `${row.id === 'weld-signed' ? 'with signs, ' : ''}at ${placesText(...row.at)}` : '' }));

/** The answer in one line. */
export function trunnionJointSummary(line, rigid) {
  const moves = movesText(viewRows(line, rigid), { k: 'k', hot: 'the hot spots at these loads' });
  return moves ? `Making the weld rigid moves ${moves}.` : 'Nothing to compare for these inputs.';
}

export const trunnionJointTable = (line, rigid, studies = null, options = {}) => pairTableHtml(viewRows(line, rigid), { role: 'trunnion-joint-table', head: 'What', studies, ...options });

/** Where the numbers come from, and what is not read and why. */
export function trunnionJointNote(leg, numbers, raw) {
  const missing = jointLoadsMissing(normalizeTrunnionCase(raw));
  return `<p class="wrc__help" data-role="trunnion-joint-note">Weld leg ${fixed(leg)} mm, as typed. k: (φ_FE − φ_beam)·E·It / (M·do), EPRI TR-110162 eq. 6-4. Hot spot: ${esc(HOT_SPOT_BASIS)}; along and around the pipe, each load's stress added as its size, the larger of outside and inside; the stress intensity with signs, the largest of the 8 points. A and B are along the pipe from the trunnion, C and D around it; u outside, l inside.`
    + `${missing.length ? ` <strong>${esc(inputRequiredText(missing))}</strong> The stresses wait for it.` : ''}`
    + `${numbers?.solid ? ' <strong>No k for a solid trunnion:</strong> that report is on pipe trunnions.' : ''}`
    + `${numbers?.narrow ? ' <strong>No hot spot at the weld:</strong> the pad is too narrow, so the outer reading point falls past its edge.' : ''}`
    + `${numbers?.unread ? ' <strong>No hot spot at the weld for the weld-line joint:</strong> beside the trunnion the toe is too close to the shells\' own weld line to read.' : ''}`
    + `${numbers?.padded ? ' <strong>With a pad</strong> the rigid weld has been checked on one trunnion only, the tab\'s example: under the moment around the pipe it read 11 to 15 % low.' : ''}</p>`;
}

/** The record's section. joint: the panel's finished run, { leg, dims, line, rigid, studies }. */
export function trunnionJointRecord(joint, raw, title) {
  const both = (group) => ['line', 'rigid'].map((side, i) => `${['joined at the weld line', 'rigid over the weld leg'][i]}: ${viewRows(joint.line, joint.rigid).filter((r) => r.group === group).map((r) => `${r.label} ${fixed(r[side], r.digits)}`).join('; ')}`).join('<br>');
  const step = (what, equation, numbers, source) => `<tr><td>${esc(what)}</td><td>${esc(equation)}</td><td>${numbers}</td><td>${esc(source)}</td></tr>`;
  return `<h2 data-role="record-joint">${esc(title)}</h2>
${joint.line.solid ? '' : `<div data-role="record-joint-sketch">${trunnionJointSketch(joint.dims)}</div>`}
<table data-role="record-joint-steps"><tr><th>What</th><th>Equation</th><th>Numbers</th><th>Source</th></tr>
${step('Fillet weld leg in the shell FE', 'as typed', `${fixed(joint.leg)} mm`, 'Typed (Weld at the pipe)')}
${joint.line.solid ? '' : step('Local flexibility k, both joints', 'k = (φ_FE − φ_beam)·E·It / (M·do)', both('k'), 'This app\'s shell FE; k as EPRI TR-110162 defines it, eq. 6-4')}
${step('Hot spots at the loads typed, both joints, MPa', '1.67·σ(0.4t) − 0.67·σ(1.0t)', both('hot'), 'This app\'s shell FE; reading points of the IIW fatigue design recommendations (structural hot spot stress)')}
</table>
<p>${esc(trunnionJointSummary(joint.line, joint.rigid))}</p>${trunnionJointTable(joint.line, joint.rigid, joint.studies, { words: true })}${trunnionJointNote(joint.leg, joint.line, raw)}${jointConvergenceTables(joint.studies)}
<h3>Limits of the comparison</h3><ol data-role="record-joint-limits">${TRUNNION_JOINT_LIMITS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
}
