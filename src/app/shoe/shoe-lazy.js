/**
 * The pipe-shoe tab, loaded the first time it is shown, so its screen code (shoe-panel.js and what it alone needs)
 * is not part of the first load.
 *
 * Until it has loaded, the case is the one saved in this browser: getCase() reads it, and setCase() (opening a
 * project) saves it, so the screen starts from it when it loads. Once loaded, both go to the screen, as before.
 * The engines and the case itself (shoe-case.js) stay in the first load: the project file needs them.
 */
import { DEFAULT_SHOE_CASE, normalizeShoeCase } from './shoe-case.js';

export const CASE_KEY = 'lafea-emp-app/pipe-shoe/case';
export const CRITERIA_KEY = 'lafea-emp-app/pipe-shoe/my-criteria';
/** Batch 5b: the shoe sent back from the Local modeller, { before, after, changes }, read once by the tab (Undo). */
export const FROM_MODELLER_KEY = 'lafea-emp-app/pipe-shoe/from-modeller';
/** The Local modeller page, opened with the tab's shoe (batch 5b). */
export const OPEN_IN_MODELLER_URL = './modeller.html#pipe-shoe';
export const shoeStore = {
  get(key) { try { const v = globalThis.localStorage?.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(key, value) { try { globalThis.localStorage?.setItem(key, JSON.stringify(value)); } catch { /* storage optional */ } },
  remove(key) { try { globalThis.localStorage?.removeItem(key); } catch { /* storage optional */ } },
};

/** The case this browser has saved (or the starting case, with the user's own criteria if they saved some). */
export function storedShoeCase() {
  const saved = shoeStore.get(CASE_KEY);
  if (saved) return normalizeShoeCase(saved);
  const criteria = shoeStore.get(CRITERIA_KEY);
  return normalizeShoeCase(criteria ? { ...DEFAULT_SHOE_CASE, criteria } : DEFAULT_SHOE_CASE);
}

/**
 * Mounts a placeholder in `host`; load() brings in the screen (once). Returns the screen's own API:
 * getCase, setCase, getResult, destroy; and load, whenReady.
 */
export function mountShoeLazy(host, importPanel = () => import('./shoe-panel.js')) {
  const doc = host.ownerDocument;
  let panel = null;
  let loading = null;
  let destroyed = false;

  const message = (text, error = false) => {
    const p = doc.createElement('p');
    p.className = error ? 'app-loading app-loading--error' : 'app-loading';
    p.dataset.role = 'shoe-loading';
    p.setAttribute('role', error ? 'alert' : 'status');
    p.textContent = text;
    return p;
  };

  function load() {
    if (destroyed) return Promise.reject(new Error('The view was destroyed.'));
    loading ??= importPanel().then(({ mountShoeCalculator }) => {
      if (destroyed) throw new Error('The view was destroyed.');
      host.replaceChildren();
      panel = mountShoeCalculator(host);
      return panel;
    }, (error) => {
      loading = null;
      const box = message(`Could not load the pipe shoe: ${error?.message ?? error}. Check the connection, then try again.`, true);
      const retry = doc.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => { load().catch(() => {}); });
      box.append(' ', retry);
      host.replaceChildren(box);
      throw error;
    });
    return loading;
  }

  host.replaceChildren(message('Loading the pipe shoe…'));

  return Object.freeze({
    load,
    whenReady: load,
    isLoaded: () => panel !== null,
    getCase: () => (panel ? panel.getCase() : storedShoeCase()),
    setCase(c) {
      if (panel) panel.setCase(c);
      else shoeStore.set(CASE_KEY, normalizeShoeCase(c));
    },
    getResult: () => panel?.getResult() ?? null,
    destroy() {
      destroyed = true;
      panel?.destroy();
      panel = null;
      host.replaceChildren();
    },
  });
}
