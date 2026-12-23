/**
 * Roadmap 2.2: which method checks each attachment of a model, and why.
 *
 * The WRC 537 part is not decided here. Each WRC 537 screen of the model becomes the case file the WRC tab opens
 * (wrc-case-export.js), and the vessel tab's own attachmentMethod reads the method from the calculator's results: the
 * same case gives the same method, label and reason in both places. Only what follows is the modeller's:
 *  - WRC 537 has a result: use it;
 *  - "FE only" (a lug WRC 537 refuses only for limits its FE does not have): the WRC 537 tab's shell FE, run here or there;
 *  - refused for its size or shell, and a trunnion the Pipe trunnion tab can take: that tab's Kellogg check and shell FE
 *    (roadmap 2.1); any other attachment: the modeller's own shell FE;
 *  - refused for an input: no other method; the input is named;
 *  - a pipe shoe: WRC 537 has no shoe, the Pipe shoe tab does;
 *  - no WRC 537 screen yet: nothing is chosen, and what is missing is named.
 * A branch on a pipe also gets what the Branch connection tab's shell FE gives, beside its method and not instead of it.
 * No engine runs here and no number is made here. Pure; no DOM.
 */
import { wrcScreenPlan } from './wrc-screen.js';
import { modellerWrcCase } from './wrc-case-export.js';
import { labels } from './operation-fields.js';
import { shoePrefixes } from './pipe-shoe-link.js';
import { readTrunnion, trunnionIds } from './trunnion-link.js';
import { branchIds, readBranch } from './branch-link.js';
import { lugIds, readLug } from './lug-link.js';
import { calculateWrc537Cases } from '../wrc/wrc-calc.js';
import { attachmentMethod } from '../wrc/vessel-methods.js';
import { CASE_SCHEMA } from '../wrc/vessel-model.js';

/** The engines an attachment can be sent to: what the page calls each, and what to do next. */
export const ENGINES = Object.freeze({
  WRC537: { label: 'WRC 537', next: 'Its result is in this card.' },
  WRC_TAB_FE: { label: 'The WRC 537 tab\'s shell FE', next: 'Export the WRC case here, open it in the WRC 537 tab and run the shell FE there.' },
  TRUNNION_TAB: { label: 'Kellogg and the Pipe trunnion tab\'s shell FE', next: 'Run the trunnion shell FE in the Assembly card; its loads and allowables are the Pipe trunnion tab\'s.' },
  SHOE_TAB: { label: 'The Pipe shoe tab', next: 'Send the shoe to the Pipe shoe tab from the Assembly card.' },
  NATIVE_FE: { label: 'The modeller\'s own shell FE', next: '' },
  NONE: { label: 'Not chosen yet', next: '' },
});
const LUG_FE = 'Or run the lug shell FE in the Assembly card, with the loads typed on the WRC 537 tab.';
const BRANCH_FE = 'For its flexibility k and stress index C, and B31.3\'s reinforcement for pressure, run the branch shell FE in the Assembly card.';
const LOCAL_FE = `Add the feature "${labels['physical-shell']}" to its load.`;
const ASSEMBLY_FE = 'Use "Coupled native shell assembly" in Analysis tools, with a mesh from outside.';
/** Refusals about what was typed, not about what WRC 537 covers: another method would not mend them. */
const INPUT_KINDS = new Set(['INPUT', 'PAD', 'WALL', 'AXES']);

const sentence = (text) => (/[.!?]$/u.test(text) ? text : `${text}.`);

/** The modeller's own FE for an attachment, with which of its two routes can take it. */
function nativeFe(placement, source, host) {
  const hollow = source?.kind === 'annular-sweep' && source.path?.kind === 'line-path';
  const local = hollow && placement?.op === 'place-on-surface' && placement.params.inclination === 0 && host?.kind === 'annular-sweep';
  return { engine: 'NATIVE_FE', next: local ? LOCAL_FE : ASSEMBLY_FE };
}

/** The vessel tab's method for a ready WRC 537 screen: { method, batch }, exactly as that tab reads it. */
export function vesselMethod(plan, revision = 0) {
  const c = modellerWrcCase({ ...plan, sourceRevision: revision }, CASE_SCHEMA).case;
  const batch = calculateWrc537Cases(c);
  return { method: attachmentMethod(c, batch), batch };
}

/**
 * One row per attachment and WRC 537 screen:
 * { id, attachment, screen, engine, label, tone, reason, next, vessel: the vessel tab's method or null }.
 */
export function routeMethods(document, values) {
  const { features } = document;
  const byId = new Map(features.map((f) => [f.id, f]));
  const shoes = new Set(shoePrefixes(features).map((p) => `${p}-attachment`));
  const trunnions = new Set(trunnionIds(features));
  const lugs = new Set(lugIds(features).filter((id) => { try { return readLug(features, id); } catch { return false; } }));
  // What the Branch connection tab adds to a square branch's row: it is not another method for the loads on this one.
  const branches = new Set(branchIds(features).filter((id) => { try { return readBranch(features, id).angle === 90; } catch { return false; } }));
  const screens = new Map();
  for (const plan of wrcScreenPlan(document, values)) screens.set(plan.attachment, [...(screens.get(plan.attachment) ?? []), plan]);
  const rows = [];
  for (const trim of features) {
    if (trim.op !== 'trim-exterior') continue;
    const placement = byId.get(trim.inputs[0]);
    const [source, host] = [values.get(placement?.inputs[0]), values.get(trim.inputs[1])];
    const row = (screen, engine, reason, more = {}) => rows.push({
      id: screen ?? trim.id, attachment: trim.id, screen: screen ?? null, engine, label: ENGINES[engine].label,
      tone: engine === 'NONE' ? 'bad' : engine === 'WRC537' ? 'ok' : 'fe', reason: sentence(reason), vessel: null, ...more,
      next: [more.next ?? ENGINES[engine].next, branches.has(trim.id) ? BRANCH_FE : ''].filter(Boolean).join(' '),
    });
    if (shoes.has(trim.id)) { row(null, 'SHOE_TAB', 'WRC 537 has no pipe shoe. The Pipe shoe tab has its hand checks and its own shell FE'); continue; }
    const plans = screens.get(trim.id) ?? [];
    if (!plans.length) {
      const straight = host?.kind === 'annular-sweep' && host.path.kind === 'line-path';
      if (!straight || placement?.params.inclination !== 0) {
        const fe = nativeFe(placement, source, host);
        row(null, fe.engine, 'The modeller gives WRC 537 only attachments square to a straight pipe or cylinder', { next: fe.next });
      } else row(null, 'NONE', 'WRC 537 covers an attachment for its loads, and this one has no WRC 537 screen', { next: `Add a weld, a local load and a WRC 537 screen.${trunnions.has(trim.id) ? ' Or run the trunnion shell FE in the Assembly card, with the loads typed on the Pipe trunnion tab.' : lugs.has(trim.id) ? ` ${LUG_FE}` : ''}` });
      continue;
    }
    for (const plan of plans) {
      if (plan.state !== 'ready') {
        const fe = nativeFe(placement, source, host);
        row(plan.id, fe.engine, plan.reason, { next: fe.next });
        continue;
      }
      const { method, batch } = vesselMethod(plan, document.revision);
      const vessel = { vessel: method, tone: method.tone };
      if (method.kind.startsWith('WRC_')) { row(plan.id, 'WRC537', method.reason, { ...vessel, label: method.label }); continue; }
      if (method.kind === 'FE_ONLY') { row(plan.id, 'WRC_TAB_FE', method.reason, { ...vessel, label: `${method.label}: ${ENGINES.WRC_TAB_FE.label}`, ...(lugs.has(trim.id) ? { next: `${ENGINES.WRC_TAB_FE.next} ${LUG_FE}` } : {}) }); continue; }
      const reasons = batch.cases.flatMap((x) => x.result.reasons ?? []);
      const typed = reasons.filter((r) => INPUT_KINDS.has(r.kind));
      if (typed.length) { row(plan.id, 'NONE', method.reason, { ...vessel, label: method.label, next: typed.map((r) => r.fix).filter(Boolean).join(' ') || 'Correct the input, then this row is worked out again.' }); continue; }
      let taken = false;
      if (trunnions.has(trim.id) && plan.input.attachmentType === 'TRUNNION') { try { readTrunnion(features, trim.id); taken = true; } catch { /* the tab cannot take it: the modeller's own FE */ } }
      if (taken) row(plan.id, 'TRUNNION_TAB', method.reason, { vessel: method });
      else { const fe = nativeFe(placement, source, host); row(plan.id, fe.engine, method.reason, { vessel: method, next: fe.next }); }
    }
  }
  return rows;
}
