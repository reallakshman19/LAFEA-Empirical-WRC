/**
 * The Bare pipe tab, loaded the first time it is shown, so its screen (barepipe-panel.js and what it alone needs)
 * is not part of the first load. Returns { load, whenReady, isLoaded, getCase, setCase, getResult, destroy }.
 * Until it has loaded, the case is the one saved in this browser: getCase() reads it and setCase() (opening a project)
 * saves it, so the screen starts from it (normalised there). Once loaded, both go to the screen.
 */
export const BARE_PIPE_CASE_KEY = 'lafea-emp-app/bare-pipe/case';
const stored = {
  get() { try { const v = globalThis.localStorage?.getItem(BARE_PIPE_CASE_KEY); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(value) { try { globalThis.localStorage?.setItem(BARE_PIPE_CASE_KEY, JSON.stringify(value)); } catch { /* storage optional */ } },
};

export function mountBarePipeLazy(host, importPanel = () => import('./barepipe-panel.js')) {
  const doc = host.ownerDocument;
  let panel = null;
  let loading = null;
  let destroyed = false;
  const message = (text, error = false) => {
    const p = doc.createElement('p');
    p.className = error ? 'app-loading app-loading--error' : 'app-loading';
    p.dataset.role = 'bare-pipe-loading';
    p.setAttribute('role', error ? 'alert' : 'status');
    p.textContent = text;
    return p;
  };
  function load() {
    if (destroyed) return Promise.reject(new Error('The view was destroyed.'));
    loading ??= importPanel().then(({ mountBarePipeCalculator }) => {
      if (destroyed) throw new Error('The view was destroyed.');
      host.replaceChildren();
      panel = mountBarePipeCalculator(host);
      return panel;
    }, (error) => {
      loading = null;
      const box = message(`Could not load the bare pipe check: ${error?.message ?? error}. Check the connection, then try again.`, true);
      const retry = doc.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => { load().catch(() => {}); });
      host.replaceChildren(box, retry);
      throw error;
    });
    return loading;
  }
  host.replaceChildren(message('Loading the bare pipe check…'));
  return {
    load,
    whenReady: () => load(),
    isLoaded: () => panel !== null,
    getCase: () => (panel ? panel.getCase() : stored.get()),
    setCase(c) {
      if (panel) panel.setCase(c);
      else stored.set(c);
    },
    getResult: () => panel?.getResult() ?? null,
    destroy() { destroyed = true; panel?.destroy(); host.replaceChildren(); },
  };
}
