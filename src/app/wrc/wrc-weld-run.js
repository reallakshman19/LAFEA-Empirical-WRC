/**
 * The run with the weld, for the fatigue screen of a nozzle or a pipe trunnion on the WRC 537 tab (docs/FATIGUE.md section 10). The tab's
 * cross-check has a stiff plug with no wall and no weld, so nothing on the attachment's side can be read from it. This solves the attachment
 * as the Branch and Trunnion tabs do: a tube of its own wall on the shell, open to it for a nozzle and closed for a trunnion, joined by a rigid piece over the
 * fillet weld's leg, whose two ends are the toes (trunnion/trunnion-fe.js, toe-round.js). It is solved for unit loads, so one run serves every load case.
 *
 * A rectangular lug has its own model with its weld, a plate (lug-weld.js, section 12), solved by its own worker and read by the same screen.
 *
 * It changes no WRC 537 number and nothing of the cross-check. A solid bar has no wall of its own to read, so it has no such run.
 * Pure but for createWeldRun, which is given its worker; no DOM.
 */
import { FE_LEVELS } from '../convergence/convergence-view.js';
import { trunnionFeProblems } from '../trunnion/trunnion-fe.js';
import { inputRequiredText, isBlank } from '../ui-kit/fields.js';
import { attachmentCorrosionProblem, attachmentWall } from './wrc-attachment-wall.js';
import { LUG_ARM, LUG_PAD_REACH } from './lug-weld.js';
import { shellLoads } from './shell-loads.js';
import { deriveWrcGeometry, hasPad, isRectangular, isSphereShell, isTrunnion } from './wrc-calc.js';

/** The tube's length above the shell, times its outside diameter: as the solids it was compared with. The loads are put back to the shell's surface. */
export const WELD_RUN_ARM = 1.2;
/** The longest tube element, times its diameter (branch-fe.js BRANCH_TUBE_STEP). */
const TUBE_STEP = 0.1;

/** Whether this attachment has a run with its weld: a nozzle, a pipe trunnion or a lug, on a cylinder. */
export const hasWeldRun = (c) => !isSphereShell(c) && !(isTrunnion(c) && c.trunnionConstruction !== 'HOLLOW');
/** What is welded, in words. */
export const weldParts = (c) => Object.freeze({ pipe: 'shell', tube: isRectangular(c) ? 'lug' : isTrunnion(c) ? 'trunnion' : 'nozzle' });
/** The trunnion model's sentences in this tab's words. */
export const inTabWords = (text, { tube }) => String(text).replace(/\b(pipe|trunnion)\b/gu, (w) => ({ pipe: 'shell', trunnion: tube })[w]);

/** The lug's model. The footprint typed has the weld in it, as WRC 537 has it, so the lug itself is a leg narrower on every side. */
function lugModel(c, g, none) {
  const missing = [['shellOutsideDiameter', 'Shell outside diameter'], ['shellThickness', 'Shell thickness'], ['corrosionAllowance', 'Corrosion allowance'], ['attachmentLength', 'Length along the shell (2·c2)'],
    ['attachmentWidth', 'Width around the shell (2·c1)'], ['weldLeg', 'Fillet weld leg at the shell'],
    ...(hasPad(c) ? [['padLength', 'Pad length along the shell'], ['padWidth', 'Pad width around the shell'], ['padThickness', 'Pad thickness']] : [])].filter(([key]) => isBlank(c[key])).map(([, label]) => label);
  if (missing.length) return none([inputRequiredText(missing)]);
  const leg = Number(c.weldLeg); const known = g.L > 0;
  if (!(leg > 0)) return none(['The weld leg must be more than 0.']);
  const [halfRound, halfAlong] = [g.c1 - leg, g.c2 - leg];
  if (!(halfRound > 0 && halfAlong > 0)) return none(['The footprint has the weld in it, so its length and its width must each be more than two weld legs.']);
  if (known && !Number.isFinite(g.x)) return none([inputRequiredText(['Position along the shell'])]);
  // The pad reaches as far past the weld all round as the typed one does where it reaches least.
  const pad = hasPad(c) ? { width: Math.min((Number(c.padWidth) - Number(c.attachmentWidth)) / 2, (Number(c.padLength) - Number(c.attachmentLength)) / 2), thickness: Number(c.padThickness) } : null;
  if (pad && !(pad.thickness > 0)) return none(['The pad thickness must be more than 0.']);
  if (pad && !(pad.width > LUG_PAD_REACH * (g.T + pad.thickness))) return none([`The pad must reach past the weld on every side by more than ${LUG_PAD_REACH} times the shell's wall and the pad's thickness together, or the stress beside the weld cannot be read.`]);
  const input = { shell: { outsideDiameter: g.OD, wall: g.T, length: known ? g.L : 8 * g.Rm }, station: known ? g.x : 4 * g.Rm, halfRound, halfAlong, weldLeg: leg, arm: leg + (pad?.thickness ?? 0) + LUG_ARM * 2 * Math.max(halfRound, halfAlong), ...(pad ? { pad } : {}) };
  return { input, needs: [], key: JSON.stringify(input) };
}

/** The case's model: { input (null while something is missing), needs: sentences, key }. A blank length is 8 mean radii, as in the cross-check. */
export function weldRunModel(c) {
  const g = deriveWrcGeometry(c);
  const parts = weldParts(c);
  const none = (needs) => ({ input: null, needs, key: null });
  if (isRectangular(c)) return lugModel(c, g, none);
  const missing = [['shellOutsideDiameter', 'Shell outside diameter'], ['shellThickness', 'Shell thickness'], ['corrosionAllowance', 'Corrosion allowance'], ['attachmentOutsideDiameter', 'Outside diameter at shell'],
    ['attachmentThickness', 'Wall thickness at shell (t)'], ['weldLeg', 'Fillet weld leg at the shell'], ...(hasPad(c) ? [['padThickness', 'Pad thickness'], ['padOutsideDiameter', 'Pad outside diameter']] : [])]
    .filter(([key]) => isBlank(c[key])).map(([, label]) => label);
  if (missing.length) return none([inputRequiredText(missing)]);
  const d = Number(c.attachmentOutsideDiameter);
  const known = g.L > 0;
  const input = {
    pipeOutsideDiameter: g.OD, pipeWall: g.T, trunnionOutsideDiameter: d, trunnionWall: attachmentWall(c).t, arm: WELD_RUN_ARM * d, open: !isTrunnion(c),
    pipeLength: known ? g.L : 8 * g.Rm, station: known ? g.x : 4 * g.Rm, tubeStep: TUBE_STEP * d, weldLeg: Number(c.weldLeg), weldLink: 'RIGID',
    pad: hasPad(c) ? { width: (Number(c.padOutsideDiameter) - d) / 2, thickness: Number(c.padThickness) } : null,
  };
  const problems = [...(Number(c.weldLeg) > 0 ? [] : ['The weld leg must be more than 0.']), ...(Number(c.attachmentThickness) > 0 ? [] : ['The wall thickness must be more than 0.']),
    ...[attachmentCorrosionProblem(c)].filter(Boolean),
    ...(input.pad && !(input.pad.width > 0) ? ['The pad must be wider than the attachment.'] : []), ...(known && !Number.isFinite(g.x) ? [inputRequiredText(['Position along the shell'])] : [])];
  const all = problems.length ? problems : trunnionFeProblems(input).map((text) => inTabWords(text, parts));
  return all.length ? none(all) : { input, needs: [], key: JSON.stringify(input) };
}

/**
 * WRC 537 loads (N, N·mm), which act where the attachment meets the shell's outside surface, as multiples of the model's unit loads (1 kN, 1 kN·m), which
 * act at the tube's end, `arm` above it: a shear there bends the attachment too, and that moment is taken off again.
 */
export function weldRunFactors(loads, arm) {
  const s = shellLoads(loads);
  return { FA: s.FA / 1000, FL: s.FL / 1000, FC: s.FC / 1000, ML: (s.ML - arm * s.FL) / 1e6, MC: (s.MC + arm * s.FC) / 1e6, MT: s.MT / 1e6 };
}

/**
 * The runs of this page, one at a time: startWorker(c) gives the worker for that attachment ({ input, level } in, { ok, result | error } out). Finished runs are kept
 * by their model's key, so another attachment or load case of the vessel does not lose them. onChange is called whenever one moves.
 * modelOf and wordsOf: another tab's case, its model and its words (the pipe shoe, shoe-weld-run.js).
 * runOf(c): that case's run, as joint-panel.js runOf gives one: { state: 'none' | 'stale' | 'running' | 'stopped' | 'error' | 'done', needs, error, results, solved, seconds }.
 */
export function createWeldRun({ startWorker, onChange = () => {}, modelOf = weldRunModel, wordsOf = (text, c) => inTabWords(text, weldParts(c)) }) {
  const kept = new Map();
  let now = null;
  let last = null; // the key of the newest run, whatever became of it
  const seconds = () => Math.round(((now.ended ?? Date.now()) - now.started) / 1000);
  const end = (state, error) => { if (now?.state !== 'running') return; now.worker?.terminate(); now = { ...now, state, error, ended: Date.now(), worker: null }; if (state === 'done') kept.set(now.key, now.results); onChange(); };
  return {
    runOf(c) {
      const { needs, key } = modelOf(c);
      if (needs.length) return { state: 'none', needs, results: [] };
      if (kept.has(key)) return { state: 'done', needs, results: kept.get(key) };
      if (now?.key === key) return { state: now.state, needs, error: now.error, results: [], solved: now.results.length, seconds: seconds() };
      return { state: last ? 'stale' : 'none', needs, results: [] };
    },
    start(c) {
      const { input, key } = modelOf(c);
      if (!input || kept.has(key)) return;
      end('stopped');
      const mine = { key, state: 'running', results: [], started: Date.now(), worker: null };
      now = mine; last = key;
      try {
        const worker = startWorker(c);
        mine.worker = worker;
        const next = () => worker.postMessage({ input, level: FE_LEVELS[mine.results.length] });
        worker.onmessage = ({ data }) => {
          if (now !== mine) return;
          if (!data.ok) { end('error', wordsOf(data.error, c)); return; }
          mine.results.push(data.result);
          if (mine.results.length === FE_LEVELS.length) end('done'); else { next(); onChange(); }
        };
        worker.onerror = (event) => { if (now === mine) end('error', event.message || 'the background solver failed'); };
        next();
      } catch (error) { end('error', error.message); return; }
      onChange();
    },
    stop: () => end('stopped'),
    running: () => now?.state === 'running',
    destroy() { if (now?.worker) now.worker.terminate(); now = null; },
  };
}
