/**
 * Modelling tool spec, core step C3: what a person does on a sketch, the same for every engine. Moved out of the
 * WRC panel (canvas steps S1 and S2, shared drawing step K2), so the LAFEA plate (K3) gets it unchanged.
 *
 * mountSketch(slot, adapter, getModel, options) wires a slot that holds an interactive drawing (render-svg.js):
 * - a double-click, Enter or F2 on an editable item ([data-field]) opens a number box on it. The box shows
 *   adapter.value(); Enter keeps the value, Esc drops it, Tab and Shift+Tab keep it and open the next or
 *   previous dimension, and clicking elsewhere keeps a good value and drops one that cannot be used. Values are
 *   refused by the rules in adapter.fields (valueProblem below). A kept value goes through adapter.commit, the
 *   engine's one writer, and becomes one undo step of its own (history.seal());
 * - a click, Enter or Space on a selectable item (.vsketch__att) calls options.select with its id;
 * - after the engine redraws the slot (draw()), the item that had the focus has it again.
 *
 * bindUndoKeys(doc, scope, { undo, redo }): Ctrl+Z undoes and Ctrl+Y or Ctrl+Shift+Z redoes, anywhere in `scope`
 * (or on the page around it while it is shown); in a box being typed in, the box's own undo works as usual.
 *
 * DOM code: this file is not pure, unlike the rest of the folder. It imports nothing from an engine.
 */

/** Why a typed value cannot be used, or '' when it can. `badInput` is the number box's own verdict. */
export function valueProblem(text, def = {}, { badInput = false } = {}) {
  if (badInput) return 'Enter a number.';
  if (text === '') return def.optional ? '' : 'Enter a number: this one is needed.';
  const v = Number(text);
  if (!Number.isFinite(v)) return 'Enter a number.';
  if (def.min !== undefined && v < def.min) return def.min === 0 ? 'Enter 0 or more.' : `Enter ${def.min} or more.`;
  if (def.max !== undefined && v > def.max) return `Enter ${def.max} or less.`;
  return '';
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * options:
 * - select(id): select what a selectable item stands for (its id is the value of selectAttribute);
 * - selectAttribute: the attribute that holds it (the scene's selectAttribute; default 'data-select');
 * - history: the undo stack (history.js), sealed after each value kept;
 * - unitOf(field): the unit shown after the box ('mm', 'in', '°'), or '';
 * - root: where the adapter's commit finds the form (default the slot's document);
 * - frame: the element the box is placed in (default the slot's parent); it must be positioned.
 * Returns { draw(html), close() }.
 */
export function mountSketch(slot, adapter, getModel, options = {}) {
  const doc = slot.ownerDocument;
  const frame = options.frame ?? slot.parentElement;
  const selectAttribute = options.selectAttribute ?? 'data-select';
  const root = options.root ?? doc;
  let open = null; // { field, view, box, input, message, def }

  const dims = () => [...slot.querySelectorAll('[data-field]')];
  const dimAt = (view, field) => slot.querySelector(`svg[data-view="${view}"] [data-field="${field}"]`);

  function close() {
    const was = open;
    open = null;
    was?.box.remove();
    return was;
  }

  function edit(dim) {
    close();
    const field = dim.dataset.field;
    const def = adapter.fields[field];
    if (!def) return;
    const at = dim.getBoundingClientRect();
    const origin = frame.getBoundingClientRect();
    const unit = options.unitOf?.(field) ?? '';
    const box = doc.createElement('span');
    box.className = 'vsketch__editbox';
    box.dataset.role = 'sketch-editor';
    box.style.left = `${Math.round(at.left - origin.left + at.width / 2)}px`;
    box.style.top = `${Math.round(at.top - origin.top + at.height / 2)}px`;
    box.innerHTML = `<input type="number" step="any" inputmode="decimal" aria-label="${esc(def.name)}${unit ? `, ${esc(unit)}` : ''}">${unit ? ` <em>${esc(unit)}</em>` : ''}<small role="alert" hidden></small>`;
    frame.append(box);
    // Kept inside the frame: a dimension near the right edge would otherwise put the box past it.
    const fit = box.getBoundingClientRect();
    const shift = Math.min(0, origin.right - 4 - fit.right) + Math.max(0, origin.left + 4 - fit.left);
    if (shift) box.style.left = `${Math.round(parseFloat(box.style.left) + shift)}px`;
    const input = box.querySelector('input');
    input.value = adapter.value(getModel(), field);
    open = { field, view: dim.closest('svg')?.dataset.view, box, input, message: box.querySelector('small'), def };
    input.focus();
    input.select();
  }

  const problemOf = (o) => valueProblem(o.input.value, o.def, { badInput: o.input.validity.badInput });

  /** Keeps the box's value; `step` then opens the next (1) or previous (-1) dimension. */
  function keep(step = 0) {
    const o = open;
    if (!o) return;
    const problem = problemOf(o);
    if (problem) { o.message.textContent = problem; o.message.hidden = false; o.input.focus(); return; }
    const order = dims().map((d) => `${d.closest('svg')?.dataset.view} ${d.dataset.field}`);
    const here = order.indexOf(`${o.view} ${o.field}`);
    close();
    if (adapter.commit(o.field, o.input.value, root)) options.history?.seal(); // each value typed on the sketch is a step of its own
    // The sketch has been redrawn: find the same dimension, or the next one, in the new drawing.
    const next = step && here >= 0 ? order[here + step] : null;
    const target = next ? dimAt(...next.split(' ')) : dimAt(o.view, o.field);
    if (next && target) { edit(target); return; }
    (target ?? slot.querySelector('[data-field]'))?.focus();
  }

  function cancel() {
    const o = close();
    if (o) dimAt(o.view, o.field)?.focus();
  }

  const selectable = (el) => el.closest(`.vsketch__att[${selectAttribute}]`);
  const selectFrom = (el) => options.select?.(el.getAttribute(selectAttribute));

  slot.addEventListener('dblclick', (event) => {
    const dim = event.target.closest('[data-field]');
    if (dim) { event.preventDefault(); edit(dim); }
  });
  slot.addEventListener('click', (event) => {
    const item = selectable(event.target);
    if (item) { event.stopPropagation(); selectFrom(item); }
  });
  slot.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'F2') return;
    const dim = event.target.closest('[data-field]');
    if (dim && event.key !== ' ') { event.preventDefault(); edit(dim); return; }
    const item = selectable(event.target);
    if (item && event.key !== 'F2') { event.preventDefault(); selectFrom(item); }
  });
  frame.addEventListener('keydown', (event) => {
    if (!open || event.target !== open.input) return;
    if (event.key === 'Enter') { event.preventDefault(); keep(); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel(); }
    else if (event.key === 'Tab') { event.preventDefault(); keep(event.shiftKey ? -1 : 1); }
  });
  // Clicking elsewhere keeps a good value, as leaving a form box does; a value that cannot be used is dropped.
  frame.addEventListener('focusout', (event) => {
    if (!open || event.target !== open.input) return;
    if (problemOf(open)) close(); else keep();
  });
  // The box's own typing is not an edit of the engine's form.
  for (const type of ['input', 'change']) {
    frame.addEventListener(type, (event) => { if (open && event.target === open.input) event.stopPropagation(); });
  }

  /** Redraws the slot with `html`; the item that had the focus (a dimension or a selectable item) gets it back. */
  function draw(html) {
    const active = doc.activeElement;
    let again = null;
    if (active && slot.contains(active)) {
      const view = active.closest('svg')?.dataset.view;
      const dim = active.closest('[data-field]');
      const item = selectable(active);
      if (view && dim) again = `svg[data-view="${view}"] [data-field="${dim.dataset.field}"]`;
      else if (view && item) again = `svg[data-view="${view}"] .vsketch__att[${selectAttribute}="${item.getAttribute(selectAttribute)}"]`;
    }
    slot.innerHTML = html;
    if (again) slot.querySelector(again)?.focus({ preventScroll: true });
  }

  return { draw, close };
}

/** Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes, in `scope` or on the page around it while it is shown. */
export function bindUndoKeys(doc, scope, { undo, redo }) {
  const typing = (el) => el?.matches?.('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, [contenteditable="true"]');
  doc.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    if (typing(event.target) || !scope.isConnected || !scope.getClientRects().length) return;
    if (!(scope.contains(event.target) || event.target === doc.body || event.target === doc.documentElement)) return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) redo(); else undo();
  });
}
