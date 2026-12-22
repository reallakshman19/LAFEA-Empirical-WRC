/**
 * Roadmap 2.1: the WRC 537 tab's own shell FE for the lug in a model. The model's sizes go into the tab's vessel, and from
 * there on everything is the tab's: the reference its FE stands for (wrcFeReference: no pressure, no Kn or Kb, at the
 * pad's edge when there is a pad), its options, its solver and three meshes (lafea/nozzle-worker.js), and WRC 537 beside
 * it where WRC 537 has a result. No solver, mesh, number or verdict of the modeller's own. Pure; no DOM.
 */
import { mergeLug, readLug } from './lug-link.js';
import { FE_LOAD_KEYS, VESSEL_FE_OPTIONS, feReferenceFor } from '../wrc/vessel-fe.js';
import { WRC_FE_MODE } from '../wrc/wrc-calc.js';
import { caseFor } from '../wrc/vessel-model.js';

/** What to run: { state: 'INPUT_REQUIRED' | 'NOT_AVAILABLE' | 'READY', reasons, case (with its load type, as the stress categories read it), caseName, reference, message }. Throws as readLug does. */
export function lugFePlan(features, id, tabVessel) {
  const vessel = mergeLug(tabVessel, readLug(features, id));
  const c = caseFor(vessel);
  const active = c.loadCases[c.activeCase];
  const reference = feReferenceFor(vessel, vessel.active, c.activeCase);
  const plan = { case: { ...c, loadType: active.loadType }, caseName: active.name, reference, reasons: [], message: null };
  if (reference.feMode === WRC_FE_MODE.BLOCKED) return { ...plan, state: 'NOT_AVAILABLE', reasons: (reference.reasons ?? []).map((r) => r.text) };
  if (!FE_LOAD_KEYS.some((k) => reference.loadsBase?.[k])) return { ...plan, state: 'INPUT_REQUIRED', reasons: [`the loads of ${c.attachmentName}, case "${active.name}"`] };
  return { ...plan, state: 'READY', message: { wrcResult: JSON.parse(JSON.stringify(reference)), options: { ...VESSEL_FE_OPTIONS } } };
}

/** The numbers shown, as on the tab: the 8 points with WRC 537 beside them where it has a result, and the governing one. */
export function lugFeView(plan, result) {
  const compared = plan.reference.feMode === WRC_FE_MODE.COMPARE;
  const wrcGoverning = compared ? plan.reference.governing : null;
  return {
    compared, wrcGoverning, governing: result.feGoverning, edgePeak: result.edgePeak,
    rows: result.rows.map((row, i) => {
      const wrc = compared ? plan.reference.rows[i].stressIntensity : null;
      // As on the tab: no ratio where WRC 537's own value is under a twentieth of its highest.
      return { ...row, wrc, ratio: compared && wrc > 0.05 * wrcGoverning.stressIntensity ? row.fe / wrc : null };
    }),
  };
}
