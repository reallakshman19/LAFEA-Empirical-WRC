/**
 * The fatigue screen on the WRC 537 tab (roadmap 3.2, docs/FATIGUE.md section 7): the IIW hot spots of the nozzle or lug
 * shell FE, for one load case from zero, or between two of the attachment's load cases. Beside the shell FE cross-check:
 * no WRC 537 number, and no row of that comparison, changes (FE and empirical apart). Loaded with the first FE result.
 *
 * The FE is solved for a case's six loads together, so their signs are kept: the loads of a case cycle together.
 */
import { NOZZLE_SHOWN } from '../convergence/nozzle-series.js';
import { mountFatigue } from '../fatigue/fatigue-card.js';
import { judgedRanges, ringSpotRanges } from '../fatigue/fatigue-ranges.js';
import { NOT_READ } from '../fatigue/not-read.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const WRC_FATIGUE_LIMITS = Object.freeze([
  'The attachment is a stiff plug or plate with no weld of its own: the toe is at its edge (the pad\'s edge where there is a pad). Against solid models of a full bar on 25 pipes, this FE\'s stress intensity at the edge read from 15 % low to 12 % high where the shell\'s radius is 30 walls or more, and up to 85 % high on thicker ones.',
  'Read only on the lines along and round the shell through the attachment\'s middle. The corners of a rectangular footprint are not read: the stress there keeps growing as the mesh is refined.',
  'Where the element ring nearest the edge is centred past 0.4 of a wall, the stress there is carried in from the two nearest rings.',
]);
const NO_LOAD = 'zero';

/** The three meshes' hot spots of a result, coarsest first, or the shown one alone while the others are solved. */
const meshesOf = (result) => (result.hotSpotMeshes ? { meshes: result.hotSpotMeshes, shown: NOZZLE_SHOWN } : { meshes: [{ mesh: { unknowns: result.mesh.dofs }, hotSpots: result.hotSpots }], shown: 0 });

/**
 * The screen's data. run: { name, result } of the case shown, or null before its FE; cases: [{ id, name, result or null }],
 * the attachment's load cases, each with its FE result where it has been solved; settings: the screen's, with 'B.case'.
 */
export function wrcFatigueData(runs, settings = {}) {
  const { run } = runs;
  if (!run) return { problem: 'No fatigue result: run the shell FE cross-check for this case first.' };
  const a = meshesOf(run.result);
  let other = null;
  let title = `${run.name}, from zero, its loads cycling together`;
  if (settings.mode === 'STATES') {
    const chosen = settings['B.case'];
    let found = null;
    if (chosen !== NO_LOAD) {
      found = runs.cases.find((c) => c.id === chosen);
      if (!found) return { problem: 'Input required: choose the second load state.' };
      if (!found.result) return { problem: `No fatigue result: "${found.name}" has no shell FE result on these inputs. Select that case and run the cross-check, then come back to this one.` };
      other = meshesOf(found.result);
      if (other.meshes.length !== a.meshes.length) return { problem: 'No fatigue result yet: one of the two cases is still being solved on its other meshes.' };
    }
    title = `Between ${run.name} and ${found?.name ?? 'no load'}`;
  }
  const all = [...a.meshes, ...(other?.meshes ?? [])];
  if (!all.every((m) => m.hotSpots?.every((h) => h.readable))) return { problem: 'No fatigue result: the mesh round the attachment does not reach one wall out from its edge, so the hot spot cannot be read.' };
  const paired = a.meshes.map((m, i) => ({ ...m, other: other?.meshes[i].hotSpots ?? null }));
  return { groups: [{ title, rows: judgedRanges(paired, (m) => ringSpotRanges(m.hotSpots, run.result.geometry.thickness, m.other), a.shown) }] };
}

/** What the screen misses, by the shape of the attachment solved: a lug's shell FE has a half width (lug-shell.js), a nozzle's a radius. */
export const wrcNotRead = ({ run }) => (!run ? null : 'halfWidth' in run.result.geometry ? NOT_READ.lug : NOT_READ.nozzle);

/** Mounts the screen; getRuns gives wrcFatigueData's first argument. */
export const mountWrcFatigue = (host, { getRuns }) => mountFatigue(host, {
  name: 'wrc',
  notRead: () => wrcNotRead(getRuns()),
  intro: 'From the shell FE cross-check above, at the edge of the attachment, or of its pad: the structural hot spot read 0.4 and 1.0 walls out, at the loads of the case shown. In MPa and mm, whatever the units above.',
  zeroWords: 'From zero to the case shown, its loads cycling together',
  limits: WRC_FATIGUE_LIMITS,
  statesHtml: (s) => `<p class="wrc__help">State A: the load case shown.</p><label class="wrc__row"><span>State B</span><select data-fatigue="B.case"><option value="">Choose…</option><option value="${NO_LOAD}"${s['B.case'] === NO_LOAD ? ' selected' : ''}>No load</option>${getRuns().cases.map((c) => `<option value="${esc(c.id)}"${s['B.case'] === c.id ? ' selected' : ''}>${esc(c.name)}${c.result ? '' : ' (no FE result yet)'}</option>`).join('')}</select></label>`,
  rowsOf: (settings) => wrcFatigueData(getRuns(), settings),
});
