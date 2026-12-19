/**
 * The Branch connection tab, loaded the first time it is shown, so its screen (branch-panel.js and what it alone needs)
 * is not part of the first load. Returns { load, whenReady, getCase, destroy }.
 */
export const BRANCH_CASE_KEY = 'lafea-emp-app/branch-connection/case';

export function mountBranchLazy(host, importPanel = () => import('./branch-panel.js')) {
  const doc = host.ownerDocument;
  let panel = null;
  let loading = null;
  let destroyed = false;
  const message = (text, error = false) => {
    const p = doc.createElement('p');
    p.className = error ? 'app-loading app-loading--error' : 'app-loading';
    p.dataset.role = 'branch-loading';
    p.setAttribute('role', error ? 'alert' : 'status');
    p.textContent = text;
    return p;
  };
  function load() {
    if (destroyed) return Promise.reject(new Error('The view was destroyed.'));
    loading ??= importPanel().then(({ mountBranchCalculator }) => {
      if (destroyed) throw new Error('The view was destroyed.');
      host.replaceChildren();
      panel = mountBranchCalculator(host);
      return panel;
    }, (error) => {
      loading = null;
      const box = message(`Could not load the branch connection: ${error?.message ?? error}. Check the connection, then try again.`, true);
      const retry = doc.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => { load().catch(() => {}); });
      host.replaceChildren(box, retry);
      throw error;
    });
    return loading;
  }
  host.replaceChildren(message('Loading the branch connection…'));
  return {
    load,
    whenReady: () => load(),
    getCase: () => panel?.getCase() ?? null,
    getResult: () => panel?.getResult() ?? null,
    destroy() { destroyed = true; panel?.destroy(); host.replaceChildren(); },
  };
}
