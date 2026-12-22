/** Roadmap 2.2: the method for each attachment, at the top of the Results card. The choice is method-router.js's. */
import './method-router.css';

/** `before`: the element the list goes before. Returns { render(document, values) }. */
export function mountMethodRouter(before, { load = () => import('./method-router.js'), select = () => {} } = {}) {
  const doc = before.ownerDocument;
  const host = doc.createElement('div');
  host.className = 'method-router';
  host.dataset.role = 'method-router';
  before.before(host);
  const el = (tag, text, className = '') => { const node = doc.createElement(tag); node.textContent = text; if (className) node.className = className; return node; };
  let turn = 0;
  async function render(model, values) {
    const mine = ++turn;
    if (!model.features.some((f) => f.op === 'trim-exterior')) { host.replaceChildren(); return; }
    let rows;
    try { rows = (await load()).routeMethods(model, values); } catch (error) {
      if (mine === turn) host.replaceChildren(el('p', `The method for each attachment could not be worked out: ${error.message}`));
      return;
    }
    if (mine !== turn) return;
    host.replaceChildren(el('h3', 'Method for each attachment'), ...rows.map((row) => {
      const line = doc.createElement('div');
      line.className = 'method-router__row';
      Object.assign(line.dataset, { route: row.id, engine: row.engine, ...(row.vessel ? { vesselMethod: row.vessel.kind } : {}) });
      const name = el('button', row.attachment);
      name.type = 'button';
      name.title = 'Select this attachment';
      name.addEventListener('click', () => select(row.attachment));
      const words = el('p', `${row.reason} ${row.next}`.trim());
      line.append(name, el('strong', row.label, `method-router__label is-${row.tone}`), words);
      return line;
    }));
  }
  return { render };
}
