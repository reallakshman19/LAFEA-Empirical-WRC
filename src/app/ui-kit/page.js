/**
 * Shared page kit, the page's parts (docs/UI-KIT.md): the header, the input card, the sketch panel and the record's
 * print and download. HTML strings, plus one function that opens a record.
 */
import './ui-kit.css';
import { esc } from './fields.js';

/** The title, one line on the method and units, and the actions ([{ act, label, title, keys, disabled }]: buttons with data-act; all but act and label optional). */
export function headerHtml({ title, basis, actions = [] }) {
  return `<header class="wrc__bar kit__header">
    <div class="kit__heading"><h1 class="kit__title">${esc(title)}</h1><p class="kit__basis">${esc(basis)}</p></div>
    <span class="wrc__spacer"></span>${actions.map((a) => `<button type="button" data-act="${esc(a.act)}"${a.title ? ` title="${esc(a.title)}"` : ''}${a.keys ? ` aria-keyshortcuts="${esc(a.keys)}"` : ''}${a.disabled ? ' disabled' : ''}>${esc(a.label)}</button>`).join('')}
  </header>`;
}

/** The input card: a form with a status line (data-role="input-status") above its groups (HTML). */
export function inputCardHtml({ label, body }) {
  return `<form class="wrc__inputs kit__card" autocomplete="off" novalidate aria-label="${esc(label)}">
    <div class="kit__cardhead"><h2 class="kit__h2">Inputs</h2><p class="kit__status" data-role="input-status" role="status"></p></div>
    ${body}
  </form>`;
}

/** The dimensioned sketch's panel; the tab puts its SVG in data-slot="sketch". */
export function sketchPanelHtml({ title = 'Sketch', caption }) {
  return `<figure class="kit__card kit__sketch"><figcaption><h2 class="kit__h2">${esc(title)}</h2><span>${esc(caption)}</span></figcaption><div data-slot="sketch"></div></figure>`;
}

/** Sets the input card's status line from inputStatus(). */
export function showInputStatus(host, { state, text }) {
  const el = host.querySelector('[data-role="input-status"]');
  el.dataset.state = state;
  if (el.textContent !== text) el.textContent = text;
}

export const recordFileName = (title, kind) => `${String(title || kind).toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '') || kind}-${kind}-record.html`;

/**
 * Prints or downloads a record. `build` returns a promise of the page (its code loads on first use). The print window
 * opens inside the click, so a popup blocker allows it; a failure closes it and is thrown to the caller.
 */
export async function openRecord(doc, { print, fileName, build }) {
  const win = print ? doc.defaultView.open('', '_blank') : null;
  let html;
  try { html = await build(); } catch (error) { win?.close(); throw error; }
  if (win) {
    win.document.open(); win.document.write(html); win.document.close(); win.focus();
    setTimeout(() => win.print(), 250);
    return;
  }
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const a = doc.createElement('a');
  a.href = url; a.download = fileName; a.dataset.role = 'record-download';
  doc.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const shownIn = new WeakMap();
/** Sets a live slot's HTML only when it changes, so a run that redraws every second does not have it read out again. */
export function showHtml(slot, html) {
  if (shownIn.get(slot) === html) return;
  shownIn.set(slot, html);
  slot.innerHTML = html;
}
