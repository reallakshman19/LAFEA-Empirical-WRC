/**
 * The fatigue screen on the WRC 537 tab (roadmap 3.2, docs/FATIGUE.md section 7): the IIW hot spots of the nozzle or lug
 * shell FE, for one load case from zero, or between two of the attachment's load cases. Beside the shell FE cross-check:
 * no WRC 537 number, and no row of that comparison, changes (FE and empirical apart). Loaded with the first FE result.
 *
 * The FE is solved for a case's six loads together, so their signs are kept: the loads of a case cycle together.
 *
 * A nozzle, a pipe trunnion or a lug has a second source, which is used as soon as it is there: the run with the weld (wrc-weld-run.js, docs/FATIGUE.md
 * sections 10 and 12), read on both sides of the weld and the whole way round it. Only that one can give a pass. A solid bar has the cross-check alone.
 */
import { NOZZLE_SHOWN } from '../convergence/nozzle-series.js';
import { mountFatigue } from '../fatigue/fatigue-card.js';
import { judgedRanges, ringSpotRanges, roundToeRanges } from '../fatigue/fatigue-ranges.js';
import { LUG_TORSION_HELD, LUG_TORSION_WALLS, NOT_READ, NOZZLE_TORSION_HELD, TRUNNION_TORSION_HELD } from '../fatigue/not-read.js';
import { rigidRunProblem } from '../fatigue/rigid-run.js';
import { FE_LEVELS, SHOWN_MESHES } from '../convergence/convergence-view.js';
import { isRectangular } from './wrc-calc.js';
import { createWeldRun, hasWeldRun, weldParts, weldRunFactors } from './wrc-weld-run.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const WRC_FATIGUE_LIMITS = Object.freeze([
  'Solved with its weld, a nozzle or pipe trunnion is a tube of its own wall, 1.2 diameters long, joined to the shell (and pad) by a rigid piece over the weld\'s leg. The shell\'s ends are clamped, and no other attachment is on it.',
  'Solved with its weld, a lug is a solid plate as thick as its smaller width, on the shell, with a rigid piece over the weld\'s leg all round it. The width and length typed are taken to the weld\'s outer edges, so the lug itself is a leg narrower on every side. A pad is one piece with the shell, their thicknesses added, and reaches as far past the weld all round as the one typed does where it reaches least.',
  'From the cross-check, without the weld: the attachment is a stiff plug or plate with no weld of its own: the toe is at its edge (the pad\'s edge where there is a pad). Against solid models of a full bar on 25 pipes, this FE\'s stress intensity at the edge read from 15 % low to 12 % high where the shell\'s radius is 30 walls or more, and up to 85 % high on thicker ones.',
  'From the cross-check: read only on the lines along and round the shell through the attachment\'s middle. The corners of a rectangular footprint are not read: the stress there keeps growing as the mesh is refined.',
  'Where the element ring nearest the edge is centred past 0.4 of a wall, the stress there is carried in from the two nearest rings.',
]);
const NO_LOAD = 'zero';

/** The three meshes' hot spots of a result, coarsest first, or the shown one alone while the others are solved. */
const meshesOf = (result) => (result.hotSpotMeshes ? { meshes: result.hotSpotMeshes, shown: NOZZLE_SHOWN } : { meshes: [{ mesh: { unknowns: result.mesh.dofs }, hotSpots: result.hotSpots }], shown: 0 });

/** Whether the attachment has been solved with its weld: then that run is read, and nothing of the cross-check. */
export const readsWeld = ({ weld }) => weld?.run?.state === 'done';

/** Why torsion gets no pass on what was solved, or nothing where it is judged. */
const torsionHeld = ({ lug, open, tw, T }) => (lug ? (tw <= LUG_TORSION_WALLS * T * (1 + 1e-9) ? {} : { held: LUG_TORSION_HELD }) : { held: open ? NOZZLE_TORSION_HELD : TRUNNION_TORSION_HELD });

/** The data from the run with the weld, at the loads of the case shown. A range with torsion in it gets no pass, as on the Branch and Trunnion tabs,
 * but for a lug's up to LUG_TORSION_WALLS shell walls thick (docs/FATIGUE.md section 12). */
function weldData({ weld, cases }, settings) {
  const problem = rigidRunProblem(weld.run);
  if (problem) return { problem };
  const { results } = weld.run;
  const factorsOf = (loads) => weldRunFactors(loads, results[0].geometry.H);
  const missing = (loads) => !Object.values(factorsOf(loads)).every(Number.isFinite);
  let change = factorsOf(weld.loads);
  if (missing(weld.loads)) return { problem: `Input required: every load of ${weld.name}. Type 0 for none.` };
  let title = `${weld.name}, from zero, its loads cycling together`;
  if (settings.mode === 'STATES') {
    const chosen = settings['B.case'];
    const found = chosen === NO_LOAD ? { name: 'no load', loads: {} } : cases.find((c) => c.id === chosen);
    if (!found) return { problem: 'Input required: choose the second load state.' };
    if (missing(found.loads)) return { problem: `Input required: every load of ${found.name}. Type 0 for none.` };
    const other = factorsOf(found.loads);
    change = Object.fromEntries(Object.keys(change).map((k) => [k, change[k] - other[k]]));
    title = `Between ${weld.name} and ${found.name}`;
  }
  const rows = judgedRanges(results, (r) => roundToeRanges(r, change, { signed: true, parts: weld.parts }), Math.min(results.length, SHOWN_MESHES) - 1);
  return { groups: [{ title, rows, ...(change.MT === 0 ? {} : torsionHeld(results[0].geometry)) }] };
}

/**
 * The screen's data. weld: { run, parts, loads, name } for a nozzle, pipe trunnion or lug (wrc-weld-run.js), its run as runOf gives it and the loads of the case
 * shown, or null; cases then carry their loads too. run: { name, result } of the case shown, or null before its FE; cases: [{ id, name, result or null }],
 * the attachment's load cases, each with its FE result where it has been solved; settings: the screen's, with 'B.case'.
 */
export function wrcFatigueData(runs, settings = {}) {
  const { run } = runs;
  if (readsWeld(runs)) return weldData(runs, settings);
  if (!run) return { problem: `No fatigue result: ${runs.weld ? 'solve it with its weld above, or ' : ''}run the shell FE cross-check for this case first.` };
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

/** What the screen reads or misses: with its weld, the nozzle's or trunnion's figures; else by the shape of the attachment solved: a lug's shell FE has
 * a half width (lug-shell.js), a nozzle's a radius. */
export function wrcNotRead(runs) {
  if (readsWeld(runs)) { const { lug, open, T, Tpad } = runs.weld.run.results[0].geometry; return lug ? (Tpad > T ? NOT_READ.lugPad : NOT_READ.lugWeld) : open ? NOT_READ.nozzleWeld : NOT_READ.trunnion; }
  return !runs.run ? null : 'halfWidth' in runs.run.result.geometry ? NOT_READ.lug : NOT_READ.nozzle;
}

/** The box above the screen for a nozzle, pipe trunnion or lug: what the run with the weld needs, or its button, and where it stands. */
export function weldBoxHtml({ weld }) {
  if (!weld) return '';
  const { run, parts } = weld;
  const say = (text, role = 'state') => `<p class="wrc__help" data-role="wrc-weld-${role}">${text}</p>`;
  const secs = `${run.seconds ?? 0} s`;
  const state = run.state === 'running' ? say(`Solving: ${run.solved} of ${FE_LEVELS.length} meshes done… ${secs} (the page stays usable).`)
    : run.state === 'done' ? say(`Solved. The screen below reads both sides of the weld, for every load case of this ${parts.tube}.`)
      : run.state === 'error' ? say(`It could not be solved: ${esc(run.error)}`) : run.state === 'stopped' ? say('Stopped.')
        : run.state === 'stale' ? say('The sizes have changed since the last run with the weld. Solve it again.') : '';
  return `<div data-role="wrc-weld-run"><h4 class="wrc__h3">Solve with the weld</h4>
    ${say(`The cross-check has no weld and ${parts.tube === 'lug' ? 'cannot read the lug itself' : `no ${parts.tube} wall`}. This solves the ${parts.tube} with ${parts.tube === 'lug' ? 'its weld' : 'both'}, on three meshes in the background, so that the screen can read the ${parts.tube}'s side of the weld too. No number above changes.`, 'about')}
    ${run.needs?.length ? say(`<strong>${run.needs.map(esc).join(' ')}</strong>${parts.tube === 'lug' ? '' : ' Both are under "Attachment" in the inputs; the wall shows once the leg is typed.'}`, 'needs')
    : run.state === 'done' ? '' : `<div class="shoe__actions">${run.state === 'running' ? '<button type="button" data-act="weldStop">Stop</button>' : '<button type="button" data-act="weldRun">Solve with the weld</button>'}</div>`}
    <div aria-live="polite">${state}</div></div>`;
}

const weldWorker = (c) => (isRectangular(c) ? new Worker(new URL('./lug-weld-worker.js', import.meta.url), { type: 'module' }) : new Worker(new URL('../trunnion/trunnion-worker.js', import.meta.url), { type: 'module' }));

/**
 * Mounts the box and the screen. getRuns gives the tab's side of wrcFatigueData's first argument: { run, cases, attachment: { input (the case as it stands),
 * name, loads } }; the run with the weld is this module's own.
 */
export function mountWrcFatigue(host, { getRuns: tabRuns, startWorker = weldWorker }) {
  let refresh = () => {};
  const weldRun = createWeldRun({ startWorker, onChange: () => refresh() });
  const getRuns = () => {
    const runs = tabRuns();
    const { input, name, loads } = runs.attachment;
    return Object.assign(runs, { weld: hasWeldRun(input) ? { run: weldRun.runOf(input), parts: weldParts(input), name, loads } : null });
  };
  host.innerHTML = '<div data-slot="weld-box"></div><div data-slot="weld-screen"></div>';
  const box = host.querySelector('[data-slot="weld-box"]');
  const screen = mountScreen(host.querySelector('[data-slot="weld-screen"]'), { getRuns });
  let drawn = null;
  const drawBox = () => { const html = weldBoxHtml(getRuns()); if (html !== drawn) { drawn = html; box.innerHTML = html; } };
  const onClick = (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'weldRun') weldRun.start(getRuns().attachment.input); else if (act === 'weldStop') weldRun.stop();
  };
  box.addEventListener('click', onClick);
  const tick = setInterval(() => { if (weldRun.running()) drawBox(); }, 1000);
  refresh = () => { drawBox(); screen.refresh(); };
  drawBox();
  return { ...screen, refresh, destroy() { clearInterval(tick); weldRun.destroy(); box.removeEventListener('click', onClick); screen.destroy(); host.replaceChildren(); } };
}

const mountScreen = (host, { getRuns }) => mountFatigue(host, {
  name: 'wrc',
  notRead: () => wrcNotRead(getRuns()),
  intro: 'The structural hot spot, read 0.4 and 1.0 walls out, at the loads of the case shown: from the run with the weld where there is one, at its toes, and else from the shell FE cross-check above, at the edge of the attachment or of its pad. In MPa and mm, whatever the units above.',
  zeroWords: 'From zero to the case shown, its loads cycling together',
  limits: WRC_FATIGUE_LIMITS,
  statesHtml: (s) => `<p class="wrc__help">State A: the load case shown.</p><label class="wrc__row"><span>State B</span><select data-fatigue="B.case"><option value="">Choose…</option><option value="${NO_LOAD}"${s['B.case'] === NO_LOAD ? ' selected' : ''}>No load</option>${getRuns().cases.map((c) => `<option value="${esc(c.id)}"${s['B.case'] === c.id ? ' selected' : ''}>${esc(c.name)}${c.result || readsWeld(getRuns()) ? '' : ' (no FE result yet)'}</option>`).join('')}</select></label>`,
  rowsOf: (settings) => wrcFatigueData(getRuns(), settings),
});
