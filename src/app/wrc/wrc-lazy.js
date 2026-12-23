/**
 * The WRC 537 calculator tab, loaded the first time it is shown, so its screen (wrc-panel.js and what it alone needs)
 * is not part of the first load.
 *
 * Until it has loaded, the vessel is the one saved in this browser: getVessel() reads it, and setVessel() (opening a
 * project) saves it, so the screen starts from it. Once loaded, both go to the screen. The calculation itself
 * (wrc-calc.js, vessel-model.js) stays in the first load: the project file needs it.
 */
import { DEFAULT_CASE } from './wrc-calc.js';
import { normalizeCase, normalizeVessel, vesselFromCase } from './vessel-model.js';

export const VESSEL_KEY = 'lafea-emp-app/wrc-vessel';
const CASE_KEY = 'lafea-emp-app/wrc-case'; // before canvas A2: one case, read once and kept as a fallback

function read(key, normalize) {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(key) ?? 'null');
    return parsed && typeof parsed === 'object' ? normalize(parsed) : null;
  } catch { return null; }
}
/** The vessel this browser has saved, or the starting one. */
export const storedVessel = () => read(VESSEL_KEY, normalizeVessel) ?? vesselFromCase(read(CASE_KEY, normalizeCase) ?? DEFAULT_CASE);
export function saveVessel(v) { try { globalThis.localStorage?.setItem(VESSEL_KEY, JSON.stringify(v)); } catch { /* storage optional */ } }

/**
 * Mounts a placeholder in `host`; load() brings in the screen (once). Returns the part of the screen's API that the
 * project menu uses, and load, whenReady and isLoaded.
 */
export function mountWrcLazy(host, importPanel = () => import('./wrc-panel.js')) {
  const doc = host.ownerDocument;
  let panel = null;
  let loading = null;
  let destroyed = false;
  let held = null; // a vessel given before the screen loaded: kept here too, for a browser without storage

  const message = (text, error = false) => {
    const p = doc.createElement('p');
    p.className = error ? 'app-loading app-loading--error' : 'app-loading';
    p.dataset.role = 'wrc-loading';
    p.setAttribute('role', error ? 'alert' : 'status');
    p.textContent = text;
    return p;
  };

  function load() {
    if (destroyed) return Promise.reject(new Error('The view was destroyed.'));
    loading ??= importPanel().then(({ mountWrcCalculator }) => {
      if (destroyed) throw new Error('The view was destroyed.');
      host.replaceChildren();
      panel = mountWrcCalculator(host, { vessel: held ?? storedVessel() });
      held = null;
      return panel;
    }, (error) => {
      loading = null;
      const box = message(`Could not load the WRC 537 calculator: ${error?.message ?? error}. Check the connection, then try again.`, true);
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

  host.replaceChildren(message('Loading the WRC 537 calculator…'));

  return Object.freeze({
    load,
    whenReady: load,
    isLoaded: () => panel !== null,
    getVessel: () => (panel ? panel.getVessel() : held ?? storedVessel()),
    setVessel(v) {
      if (panel) { panel.setVessel(v); return; }
      held = normalizeVessel(v);
      saveVessel(held);
    },
    getResult: () => panel?.getResult() ?? null,
    /** Shell-FE results belong to the session's screen: none before it has loaded. */
    getCurrentFe: () => panel?.getCurrentFe() ?? null,
    getVesselFeResults: () => panel?.getVesselFeResults() ?? null,
    getFeCategories: () => panel?.getFeCategories() ?? null,
    destroy() {
      destroyed = true;
      panel?.destroy();
      panel = null;
      host.replaceChildren();
    },
  });
}
