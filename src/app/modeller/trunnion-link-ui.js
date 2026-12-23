/**
 * Roadmap 2.1: the Local modeller's part for the Pipe trunnion tab (trunnion-link.js does the work,
 * tab-link-ui.js the buttons).
 *  - "Open the Pipe trunnion tab's trunnion": the tab's trunnion on its pipe, replacing the model as one step (Undo
 *    brings the model back). The tab's "Open in modeller" button arrives here the same way (modeller.html#pipe-trunnion).
 *  - "Send the trunnion to the Pipe trunnion tab": its sizes go into the tab's case, and the tab opens.
 *  - "Run the trunnion shell FE": the tab's own FE on this model's trunnion, with the tab's loads and allowables, beside
 *    Kellogg; and whether WRC 537 covers the trunnion, with its reason. Nothing here is a solver.
 */
import { mergeTrunnion, readTrunnion, trunnionChanges, trunnionIds } from './trunnion-link.js';
import { mountTabLink } from './tab-link-ui.js';
import { SUBVIEW_KEY, arrivalKey } from './tab-arrival.js';
import { TRUNNION_CASE_KEY } from '../trunnion/trunnion-lazy.js';
import { normalizeTrunnionCase } from '../trunnion/trunnion-case.js';

export const TRUNNION_TAB_URL = './index.html#EMPIRICAL';

/** The tab's saved case, or its starting example when nothing is saved: { case, saved }. */
export function storedTrunnionCase(storage = globalThis.localStorage) {
  let raw = null;
  try { raw = JSON.parse(storage?.getItem(TRUNNION_CASE_KEY) ?? 'null'); } catch { /* unreadable: the starting case */ }
  return { case: normalizeTrunnionCase(raw ?? undefined), saved: raw !== null };
}

/** Writes the trunnion in `features` into the tab's case, with what it changed and the case before. Returns the changes. */
export function sendTrunnionToTab(features, id, storage = globalThis.localStorage) {
  const before = storedTrunnionCase(storage).case;
  const after = mergeTrunnion(before, readTrunnion(features, id));
  const changes = trunnionChanges(before, after);
  storage.setItem(TRUNNION_CASE_KEY, JSON.stringify(after));
  storage.setItem(arrivalKey('pipe-trunnion'), JSON.stringify({ before, changes }));
  storage.setItem(SUBVIEW_KEY, 'TRUNNION');
  return changes;
}

const LINK = Object.freeze({
  id: 'trunnion-link', group: 'Pipe trunnion tab', select: 'Pipe trunnion to use', tab: 'Pipe trunnion tab', url: TRUNNION_TAB_URL,
  open: ['Open the Pipe trunnion tab\'s trunnion', 'The Pipe trunnion tab\'s trunnion on its pipe, half way along it. It replaces this model; Undo brings it back.'],
  send: ['Send the trunnion to the Pipe trunnion tab', 'The pipe, trunnion and pad sizes go to the Pipe trunnion tab; the loads, allowables, tolerances and weld there stay. The tab can put its case back.'],
  run: ['Run the trunnion shell FE', 'The Pipe trunnion tab\'s own shell FE on this trunnion, three meshes, with the loads typed on that tab.'],
  needs: 'the loads, allowables and tolerances are the Pipe trunnion tab\'s',
  ids: trunnionIds, read: readTrunnion, stored: storedTrunnionCase, sendToTab: sendTrunnionToTab,
  async fe() {
    const [fe, { trunnionFeHtml }] = await Promise.all([import('./trunnion-link-fe.js'), import('./trunnion-link-results.js')]);
    const plan = (...args) => { const p = fe.trunnionFePlan(...args); return { ...p, message: { input: p.input } }; };
    return { FE_LEVELS: fe.FE_LEVELS, shownResults: fe.shownResults, LIMITS: fe.TRUNNION_FE_LIMITS, plan, view: fe.trunnionFeView, html: trunnionFeHtml };
  },
  worker: () => new Worker(new URL('../trunnion/trunnion-worker.js', import.meta.url), { type: 'module' }),
});

export const mountTrunnionLink = (after, options) => mountTabLink(after, LINK, options);
