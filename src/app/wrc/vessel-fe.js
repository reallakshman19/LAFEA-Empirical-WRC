/**
 * Phase 7, step 7.1 (decision 14: one FE model per attachment). The shell-FE run for every attachment and load
 * case on the canvas: the list of runs, a queue that solves them one at a time, a cache, and cancel.
 *
 * Pure: no DOM and no Worker. The panel passes `solve(reference, { signal })`, which runs the existing background
 * solver (nozzle-worker.js). Each run is exactly the single-attachment cross-check: the same reference
 * (wrcFeReference) and the same options. FE never changes an empirical number: nothing here writes to the vessel.
 */
import { WRC_FE_MODE, wrcFeReference } from './wrc-calc.js';
import { caseFor } from './vessel-model.js';

export const FE_LOAD_KEYS = Object.freeze(['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt']);
/**
 * The options the tab's cross-check passes to the worker, by the attachment's shape. A rectangular attachment (the lug
 * model, lug-shell.js, here and in the modeller) keeps a plate 4 walls thick. A round attachment gets a plug 10 walls
 * thick (owner, 23 Dec 2026, after ADV/CCX's solid comparison): with 4 walls the plug bent on thin shells with a large
 * attachment and the stress at its edge read low, up to 37 % at r0/T 40; with 10 walls it reads from 8 % low to 18 %
 * high under P, 4 % low to 13 % high under Mc, and 1 to 14 % low under Ml (r0/T 7 to 40).
 */
export const VESSEL_FE_OPTIONS = Object.freeze({ plugFactor: 4 }); // lugs, unchanged
export const ROUND_FE_OPTIONS = Object.freeze({ plugFactor: 10 });
/** The options for the attachment a reference stands for: 4 walls for a rectangle (lug), 10 for a round attachment. */
export const feOptionsFor = (reference) => (reference?.geometry?.rectangular ? VESSEL_FE_OPTIONS : ROUND_FE_OPTIONS);
/**
 * Rough seconds per run, for the estimate shown before starting: a nozzle 25–60 s on the shown mesh, a lug model longer;
 * with the two meshes that judge it (roadmap 1.1) about 3.8 times that, measured on the example vessel.
 */
export const FE_SECONDS_ESTIMATE = Object.freeze({ ROUND: 170, RECTANGULAR: 450 });

export const FE_RUN_STATUS = Object.freeze({
  CACHED: 'CACHED', // solved before, on the same inputs: not solved again
  SOLVED: 'SOLVED',
  ERROR: 'ERROR',
  CANCELLED: 'CANCELLED',
});

/**
 * The reference the FE model stands for, for attachment `index` and load case `caseIndex`. This is what the
 * panel's single cross-check builds for the active attachment and case.
 */
export function feReferenceFor(vessel, index, caseIndex) {
  const c = caseFor(vessel, index);
  return wrcFeReference({ ...c, activeCase: caseIndex, loads: { ...c.loadCases[caseIndex].loads } });
}

/**
 * What a run depends on: the FE reads only the geometry and the loads in N and N·mm (nozzle-shell.js,
 * lug-shell.js), plus the options (by default those for its shape, feOptionsFor). Same key, same FE answer.
 */
export function feRunKey(reference, options = feOptionsFor(reference)) {
  // Numbers to 10 significant figures: switching units and back leaves round-off (−1500.0000000000002 N), not a new case.
  return JSON.stringify({ ok: Boolean(reference?.ok), geometry: reference?.geometry ?? null, loads: reference?.loadsBase ?? null, options },
    (_, value) => (typeof value === 'number' && Number.isFinite(value) ? Number(value.toPrecision(10)) : value));
}

/**
 * Every run the vessel needs, in order (attachment, then load case), and those that cannot run, with the reason.
 * `only` limits it to one attachment index; `options` replaces the options by shape (feOptionsFor) for every run.
 */
export function vesselFeRuns(vessel, { only = null, options = null } = {}) {
  const runs = [];
  const skipped = [];
  vessel.attachments.forEach((attachment, index) => {
    if (only !== null && index !== only) return;
    attachment.loadCases.forEach((loadCase, caseIndex) => {
      const reference = feReferenceFor(vessel, index, caseIndex);
      const base = { index, name: attachment.attachmentName, caseIndex, caseName: loadCase.name };
      if (reference.feMode === WRC_FE_MODE.BLOCKED) {
        skipped.push({ ...base, reason: blockedText(reference) });
      } else if (!FE_LOAD_KEYS.some((k) => reference.loadsBase?.[k])) {
        skipped.push({ ...base, reason: 'This load case has no loads.' });
      } else {
        runs.push({ ...base, feMode: reference.feMode, rectangular: Boolean(reference.geometry?.rectangular), reference, key: feRunKey(reference, options ?? feOptionsFor(reference)) });
      }
    });
  });
  return { runs, skipped };
}

/** Rough seconds for the runs not in the cache. */
export function estimateFeSeconds(runs, cache) {
  return runs.reduce((s, r) => s + (cache?.has(r.key) ? 0 : FE_SECONDS_ESTIMATE[r.rectangular ? 'RECTANGULAR' : 'ROUND']), 0);
}

/**
 * FE against WRC 537 for one run with a result: the governing values and their ratio. A ratio is shown only
 * where WRC 537 has a result at the FE location (COMPARE); for a lug WRC 537 refuses, FE stands alone.
 */
export function feComparison(run, result) {
  const fe = result.feGoverning;
  const wrc = run.feMode === WRC_FE_MODE.COMPARE ? run.reference.governing : null;
  return {
    feSI: fe.fe,
    feLocation: fe.location,
    wrcSI: wrc ? wrc.stressIntensity : null,
    wrcLocation: wrc ? wrc.location : null,
    ratio: wrc && wrc.stressIntensity > 0 ? fe.fe / wrc.stressIntensity : null,
  };
}

/**
 * The queue. `solve(reference, { signal })` returns a promise of the cross-check result; on cancel the signal is
 * aborted and the run in progress is reported CANCELLED, as are those after it. `cache` (a Map, shared with the
 * single cross-check) keeps results by run key for the session.
 */
export function createFeQueue({ solve, cache = new Map() }) {
  let controller = null;
  let cancelled = false;
  return {
    cache,
    get running() { return controller !== null; },
    async run(runs, { onProgress = () => {} } = {}) {
      if (controller) throw new Error('VESSEL_FE_QUEUE_BUSY');
      cancelled = false;
      controller = new AbortController();
      const out = [];
      try {
        for (let k = 0; k < runs.length; k += 1) {
          const run = runs[k];
          if (cancelled) { out.push({ ...run, status: FE_RUN_STATUS.CANCELLED }); continue; }
          // Kept with its convergence stopped or failed (null): solved again, to judge it.
          if (cache.has(run.key) && cache.get(run.key).convergence !== null) { out.push({ ...run, status: FE_RUN_STATUS.CACHED, result: cache.get(run.key) }); onProgress({ done: k + 1, total: runs.length, run }); continue; }
          onProgress({ done: k, total: runs.length, run, solving: true });
          try {
            const result = await solve(run.reference, { signal: controller.signal });
            if (cancelled) { out.push({ ...run, status: FE_RUN_STATUS.CANCELLED }); continue; }
            cache.set(run.key, result);
            out.push({ ...run, status: FE_RUN_STATUS.SOLVED, result });
          } catch (error) {
            // Cancelled while its convergence was being judged: its number was solved, and stays.
            const kept = cancelled && cache.has(run.key);
            if (kept) out.push({ ...run, status: FE_RUN_STATUS.SOLVED, result: cache.get(run.key) });
            else out.push(cancelled ? { ...run, status: FE_RUN_STATUS.CANCELLED } : { ...run, status: FE_RUN_STATUS.ERROR, error: String(error?.message ?? error) });
          }
          onProgress({ done: k + 1, total: runs.length, run });
        }
      } finally {
        controller = null;
      }
      return { runs: out, cancelled };
    },
    cancel() {
      if (!controller) return;
      cancelled = true;
      controller.abort();
    },
  };
}

function blockedText(reference) {
  const first = reference.reasons?.[0];
  return first?.text ? `WRC 537 is not calculated here: ${first.text}` : 'WRC 537 is not calculated here, so there is nothing to run.';
}
