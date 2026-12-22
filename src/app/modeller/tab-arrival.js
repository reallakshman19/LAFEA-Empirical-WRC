/**
 * The two ends of an "Open in modeller" link, for a calculator tab: where its button goes, and what the modeller left
 * when it sent a model back. Small on purpose: the tab loads it, not the modeller. The case itself is already saved.
 */
export const MODELLER_URL = './modeller.html';
/** The empirical sub-tab the app opens on (main.js keeps it; the value is plain text). */
export const SUBVIEW_KEY = 'lafea-emp-app/empirical-subview';
export const arrivalKey = (tab) => `lafea-emp-app/${tab}/from-modeller`;

/** What just came back, once: { note (plain text), before (the tab's case as it was) }, or null when nothing did. */
export function takeArrival(tab, storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(arrivalKey(tab));
    if (!raw) return null;
    storage.removeItem(arrivalKey(tab));
    const { before, changes } = JSON.parse(raw);
    return { before, note: `From the Local modeller: ${changes.length ? changes.map((c) => `${c.what}: ${c.was} → ${c.now}`).join('; ') : 'nothing changed'}.` };
  } catch { return null; }
}
