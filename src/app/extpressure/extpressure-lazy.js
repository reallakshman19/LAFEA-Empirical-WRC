/**
 * The Pipe external pressure tab, loaded the first time it is shown, so its screen (extpressure-panel.js and what it alone needs)
 * is not part of the first load. Returns { load, whenReady, getCase, destroy }.
 */
export const EXT_PRESSURE_CASE_KEY = 'lafea-emp-app/ext-pressure/case';

export function mountExtPressureLazy(host, importPanel = () => import('./extpressure-panel.js')) {
  const doc = host.ownerDocument;
  let panel = null;
  let loading = null;
  let destroyed = false;
  const message = (text, error = false) => {
    const p = doc.createElement('p');
    p.className = error ? 'app-loading app-loading--error' : 'app-loading';
    p.dataset.role = 'ext-pressure-loading';
    p.setAttribute('role', error ? 'alert' : 'status');
    p.textContent = text;
    return p;
  };
  function load() {
    if (destroyed) return Promise.reject(new Error('The view was destroyed.'));
    loading ??= importPanel().then(({ mountExtPressureCalculator }) => {
      if (destroyed) throw new Error('The view was destroyed.');
      host.replaceChildren();
      panel = mountExtPressureCalculator(host);
      return panel;
    }, (error) => {
      loading = null;
      const box = message(`Could not load the external pressure check: ${error?.message ?? error}. Check the connection, then try again.`, true);
      const retry = doc.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => { load().catch(() => {}); });
      host.replaceChildren(box, retry);
      throw error;
    });
    return loading;
  }
  host.replaceChildren(message('Loading the external pressure check…'));
  return {
    load,
    whenReady: () => load(),
    getCase: () => panel?.getCase() ?? null,
    getResult: () => panel?.getResult() ?? null,
    destroy() { destroyed = true; panel?.destroy(); host.replaceChildren(); },
  };
}
