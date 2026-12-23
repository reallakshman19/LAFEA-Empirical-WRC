/**
 * Roadmap 2.1: the Local modeller's part for the Branch connection tab (branch-link.js does the work, tab-link-ui.js
 * the buttons).
 *  - "Open the Branch connection tab's branch": the tab's branch on its run, replacing the model as one step (Undo
 *    brings the model back). The tab's "Open in modeller" button arrives here the same way (modeller.html#branch).
 *  - "Send the branch to the Branch connection tab": its sizes and angle go into the tab's case, and the tab opens.
 *  - "Run the branch shell FE": the tab's own FE on this model's branch, beside the published equations and B31.3's
 *    reinforcement check.
 */
import { branchChanges, branchIds, mergeBranch, readBranch } from './branch-link.js';
import { mountTabLink } from './tab-link-ui.js';
import { SUBVIEW_KEY, arrivalKey } from './tab-arrival.js';
import { BRANCH_CASE_KEY } from '../branch/branch-lazy.js';
import { normalizeBranchCase } from '../branch/branch-case.js';

/** The tab's saved case, or its starting example when nothing is saved: { case, saved }. */
export function storedBranchCase(storage = globalThis.localStorage) {
  let raw = null;
  try { raw = JSON.parse(storage?.getItem(BRANCH_CASE_KEY) ?? 'null'); } catch { /* unreadable: the starting case */ }
  return { case: normalizeBranchCase(raw ?? undefined), saved: raw !== null };
}

/** Writes the branch in `features` into the tab's case, with what it changed and the case before. Returns the changes. */
export function sendBranchToTab(features, id, storage = globalThis.localStorage) {
  const before = storedBranchCase(storage).case;
  const after = mergeBranch(before, readBranch(features, id));
  const changes = branchChanges(before, after);
  storage.setItem(BRANCH_CASE_KEY, JSON.stringify(after));
  storage.setItem(arrivalKey('branch-connection'), JSON.stringify({ before, changes }));
  storage.setItem(SUBVIEW_KEY, 'BRANCH');
  return changes;
}

const LINK = Object.freeze({
  id: 'branch-link', group: 'Branch connection tab', select: 'Branch to use', tab: 'Branch connection tab', url: './index.html#EMPIRICAL',
  open: ['Open the Branch connection tab\'s branch', 'The Branch connection tab\'s branch on its run, half way along it. It replaces this model; Undo brings it back.'],
  send: ['Send the branch to the Branch connection tab', 'The pipe and pad sizes and the angle go to the Branch connection tab; the pressure, material, factors, tolerances and corrosion there stay. The tab can put its case back.'],
  run: ['Run the branch shell FE', 'The Branch connection tab\'s own shell FE on this branch, three meshes, with the corrosion typed on that tab.'],
  needs: 'the pressure, material and corrosion are the Branch connection tab\'s',
  ids: branchIds, read: readBranch, stored: storedBranchCase, sendToTab: sendBranchToTab,
  fe: async () => ({ ...await import('./branch-link-fe.js'), ...await import('./branch-link-results.js') }),
  worker: () => new Worker(new URL('../branch/branch-worker.js', import.meta.url), { type: 'module' }),
});

export const mountBranchLink = (after, options) => mountTabLink(after, LINK, options);
