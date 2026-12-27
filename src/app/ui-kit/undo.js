/**
 * Shared page kit, Undo and Redo of a tab's inputs (docs/UI-KIT.md, "Undo and Redo"). The step stack is the one the
 * WRC 537 calculator uses (src/app/sketch/history.js). A step is the whole case as text, so what a choice filled in, or
 * what followed it, goes back with it.
 *
 *  - The typing in one box is one step, until the cursor leaves it; every choice in a list and every tick is a step of its own.
 *  - "Start again from the example", a project opened and a case put back are steps too, so each can be taken back.
 *  - Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) do the same as the buttons, in the case's own boxes as well. A box that is no part
 *    of the case (the fatigue screen's, for one) keeps the browser's own undo.
 * The steps are for this visit: nothing of them is saved.
 */
import { createHistory } from '../sketch/history.js';
import { bindUndoKeys } from '../sketch/interact.js';

/** The two buttons, for headerHtml's actions. */
export const UNDO_ACTIONS = Object.freeze([
  Object.freeze({ act: 'undo', label: 'Undo', title: 'Undo the last change (Ctrl+Z)', keys: 'Control+Z', disabled: true }),
  Object.freeze({ act: 'redo', label: 'Redo', title: 'Redo (Ctrl+Y)', keys: 'Control+Y Control+Shift+Z', disabled: true }),
]);

/** Whether each keystroke in a control is part of one step: a box typed in, not a list or a tick. */
export const typedIn = (el) => el.tagName !== 'SELECT' && el.type !== 'checkbox';

/**
 * The steps of one tab. `start` is the case it opens with; `before` the case it replaced (one sent back from the
 * modeller), which is then the first step back. `show(case)` puts a case on the page and saves it. Returns { record(case, key) }: call it
 * after each change, with the box's name as the key while it is typed in.
 */
export function mountUndo(host, { attr, start, before = null, show }) {
  const history = createHistory(JSON.stringify(before ?? start));
  if (before) history.record(JSON.stringify(start));
  const button = (act) => host.querySelector(`[data-act="${act}"]`);
  const mark = () => {
    button('undo').disabled = !history.canUndo;
    button('redo').disabled = !history.canRedo;
  };
  const go = (text) => { if (text !== null && button('undo')) { show(JSON.parse(text)); mark(); } };
  const steps = { undo: () => go(history.undo()), redo: () => go(history.redo()) };

  host.addEventListener('click', (event) => steps[event.target.closest('[data-act]')?.dataset.act]?.());
  host.addEventListener('focusout', () => history.seal());
  // In the case's own boxes too: the shared keys below leave every box that is typed in to the browser.
  host.addEventListener('keydown', (event) => {
    if (!event.target.matches(`[${attr}]`) || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) steps.redo(); else steps.undo();
  });
  bindUndoKeys(host.ownerDocument, host, steps);
  mark();
  return { record(now, key = null) { history.record(JSON.stringify(now), key); mark(); } };
}
