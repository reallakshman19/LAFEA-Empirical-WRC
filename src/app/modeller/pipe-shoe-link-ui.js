/**
 * Decision 25, batch 5b: the Local modeller's two buttons for the Pipe shoe tab (pipe-shoe-link.js does the work).
 *  - "Open the Pipe shoe tab's shoe": the tab's shoe on its pipe, replacing the model as one step (Undo brings the
 *    model back). The tab's own "Open in modeller" button arrives here the same way (modeller.html#pipe-shoe).
 *  - "Send the shoe to the Pipe shoe tab": the shoe in this model goes into the tab's case (only the shoe, its pad
 *    and its pipe), and the tab opens; there one Undo puts the case back as it was.
 */
import { mergeShoe, readShoe, shoeChanges, shoePrefixes } from './pipe-shoe-link.js';
import { CASE_KEY, FROM_MODELLER_KEY, shoeStore, storedShoeCase } from '../shoe/shoe-lazy.js';
import { shoePlates } from '../shoe/shoe-case.js';

export const SHOE_TAB_URL = './index.html#EMPIRICAL';
/** The empirical sub-tab the app opens on (main.js keeps it; the value is plain text). */
const SUBVIEW_KEY = 'lafea-emp-app/empirical-subview';

/** Writes the shoe in `features` into the tab's case (with what it changed, for the tab's Undo). Returns the changes. */
export function sendShoeToTab(features, prefix, store = shoeStore) {
  const before = storedShoeCase();
  const read = readShoe(features, prefix, { hint: shoePlates(before.shoe) });
  const after = mergeShoe(before, read);
  const changes = shoeChanges(before, after);
  store.set(CASE_KEY, after);
  store.set(FROM_MODELLER_KEY, { before, after, changes });
  try { globalThis.localStorage?.setItem(SUBVIEW_KEY, 'SHOE'); } catch { /* storage optional */ }
  return changes;
}

export function mountShoeLink(host, { getDocument, openFromTab, go = (url) => globalThis.location.assign(url) }) {
  const doc = host.ownerDocument;
  const open = doc.createElement('button');
  const which = doc.createElement('select');
  const send = doc.createElement('button');
  const out = doc.createElement('p');
  open.type = send.type = 'button';
  open.textContent = 'Open the Pipe shoe tab\'s shoe';
  open.title = 'The Pipe shoe tab\'s shoe on its pipe, half way along it, underneath. It replaces this model; Undo brings it back.';
  send.textContent = 'Send the shoe to the Pipe shoe tab';
  send.title = 'Its plates, height, pad and pipe go to the Pipe shoe tab; the loads, materials and criteria there stay. Undo there puts the tab back.';
  which.setAttribute('aria-label', 'Pipe shoe to send');
  out.setAttribute('role', 'status');
  out.dataset.role = 'shoe-link-status';
  function refresh() {
    const prefixes = shoePrefixes(getDocument().features);
    const prior = which.value;
    which.replaceChildren(...prefixes.map((p) => new Option(p, p)));
    if (prefixes.includes(prior)) which.value = prior;
    which.hidden = prefixes.length < 2;
    send.disabled = !prefixes.length;
  }
  open.addEventListener('click', () => {
    try { openFromTab(); out.textContent = ''; } catch (error) { out.textContent = error.message; }
    refresh();
  });
  send.addEventListener('click', () => {
    try { sendShoeToTab(getDocument().features, which.value); go(SHOE_TAB_URL); } catch (error) { out.textContent = error.message; }
  });
  host.append(open, which, send, out);
  refresh();
  return { refresh };
}
