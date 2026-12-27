/**
 * Shared page kit, the inputs on the page (docs/UI-KIT.md): a number box or a dropdown, its unit, where its value came
 * from, and its help. A dropdown opens on "Choose…", never on a value nobody picked. The markup keeps the classes the
 * tabs already use (.wrc__row, .wrc__fieldhelp) and data-source, so a tab can take the kit without new selectors.
 */
import { FIELD_STATES, INPUT_REQUIRED, asField, esc, getPath } from './fields.js';

const optionHtml = (o) => (o.options
  ? `<optgroup label="${esc(o.label)}">${o.options.map(optionHtml).join('')}</optgroup>`
  : `<option value="${esc(o.value)}">${esc(o.label ?? o.value)}</option>`);

const selectOptionsHtml = (options) => `<option value="">Choose…</option>${options.map(optionHtml).join('')}`;

/** One input. `prefix` starts its id; `attr` is the tab's own data attribute (data-bk, data-tk…). */
export function fieldHtml(raw, { prefix, attr }) {
  const f = asField(raw);
  const id = `${prefix}-${f.path.replace(/\./gu, '-')}`;
  const common = `id="${id}" ${attr}="${esc(f.path)}" aria-describedby="${id}-source${f.help ? ` ${id}-help` : ''}"${f.required ? ' aria-required="true"' : ''}`;
  const control = f.kind === 'select'
    ? `<select ${common}>${selectOptionsHtml(f.options)}</select>`
    : `<input ${common} type="${f.kind === 'text' ? 'text' : 'number'}"${f.kind === 'text' ? '' : ' step="any" inputmode="decimal"'}>`;
  return `<div class="kit__field" data-field="${esc(f.path)}">
    <label class="wrc__row"><span>${esc(f.label)}</span>${control}${f.kind === 'select' && !f.unit ? '' : `<em>${esc(f.unit)}</em>`}</label>
    <p class="wrc__fieldhelp kit__source" id="${id}-source" data-source="${esc(f.path)}"></p>${f.help ? `<p class="wrc__fieldhelp" id="${id}-help">${esc(f.help)}</p>` : ''}
  </div>`;
}

/** A titled group of inputs. `before` and `after` are HTML around them (a checkbox, a note). */
export function groupHtml(title, fields, options, { before = '', after = '', role = '' } = {}) {
  const inputs = fields.map((f) => fieldHtml(f, options)).join('');
  return `<fieldset class="wrc__group"><legend>${esc(title)}</legend>${before}${role ? `<div data-role="${esc(role)}">${inputs}</div>` : inputs}${after}</fieldset>`;
}

/**
 * A number as it is shown: one with more than 12 figures is what a conversion left (19.8 ksi is 136.55172413793105 MPa), and
 * shows 5 of them (its whole part always, and two decimals). Anything shorter is shown as it is, so a number that somebody typed is never rounded.
 */
export function tidyNumber(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return v;
  const figures = String(Math.abs(v)).replace(/e.*$/u, '').replace('.', '').replace(/^0+/u, '');
  if (figures.length <= 12) return v;
  return Number(v.toPrecision(Math.max(5, String(Math.trunc(Math.abs(v))).length + 2)));
}

/** What a control holds: a number, a dropdown's or text box's string, a checkbox's on/off, or '' when blank. */
export function readControl(el) {
  if (el.type === 'checkbox') return el.checked;
  return el.value === '' || el.type !== 'number' ? el.value : Number(el.value);
}

/** Replaces a dropdown's options (the schedules of a new size); set its value afterwards with fillControls(). */
export function setOptions(host, attr, path, options) {
  const select = host.querySelector(`select[${attr}="${path}"]`);
  const html = selectOptionsHtml(options);
  if (select.dataset.options === html) return;
  select.dataset.options = html;
  select.innerHTML = html;
}

/**
 * Puts the case's values in the controls. One that already reads as its value keeps its text, so typing "8." or "8.0" is
 * not disturbed; any other is set, even with the cursor in it: the page never shows a number the case does not hold, but
 * for the tail of a converted one (tidyNumber): the case and every check keep it whole.
 */
export function fillControls(host, attr, values) {
  for (const el of host.querySelectorAll(`[${attr}]`)) {
    const v = getPath(values, el.getAttribute(attr));
    if (el.type === 'checkbox') el.checked = !!v;
    else if (readControl(el) !== (v ?? '')) el.value = tidyNumber(v ?? '');
  }
}

/** Shows each input's source and marks overrides and blanks. `states` from fieldStates(). */
export function showFieldStates(host, states) {
  for (const box of host.querySelectorAll('.kit__field')) {
    const s = states[box.dataset.field];
    if (!s) continue;
    box.dataset.state = s.state;
    box.querySelector('.kit__source').textContent = s.text;
    box.querySelector('input, select').setAttribute('aria-invalid', String(s.state === FIELD_STATES.REQUIRED));
  }
}

/** The line at the top of the input card: what is still required, or that nothing is, and how many overrides. */
export function inputStatus(missing, states) {
  const overrides = Object.values(states).filter((s) => s.state === FIELD_STATES.OVERRIDE).length;
  if (missing.length) return { state: FIELD_STATES.REQUIRED, text: `${INPUT_REQUIRED}: ${missing.join(', ')}. Nothing is filled in for you.` };
  return { state: 'complete', text: `Every required input is given${overrides ? `; ${overrides} database value${overrides > 1 ? 's' : ''} overridden` : ''}.` };
}

/** The line under a run button that says what the run waits for; `id` is its own (showRunNeeds fills it). */
export const runNeedsHtml = (id) => `<p class="wrc__help" id="${esc(id)}" data-role="${esc(id)}" hidden></p>`;
/** A run button is off while a run is on, or while inputs are blank or impossible (`problems`, sentences): the line under it says which. */
export function showRunNeeds(button, line, { running, problems }) {
  button.disabled = running || problems.length > 0;
  line.hidden = problems.length === 0;
  if (problems.length) button.setAttribute('aria-describedby', line.id); else button.removeAttribute('aria-describedby');
  const text = problems.length ? `The run waits for its inputs. ${problems.join(' ')}` : '';
  if (line.textContent !== text) line.textContent = text;
}
