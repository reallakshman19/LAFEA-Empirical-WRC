/**
 * Decision 25, batch 3a: the pipe-shoe calculator (Empirical tab, "Pipe shoe" sub-tab).
 *
 * A form for one shoe case (shoe-case.js), its plan view, and the results of every load case: Kellogg local stress
 * at the shoe and the pad's edge, the weld and the shoe's own section, and WRC 537 as a second opinion. The case is
 * kept in this browser and saved in the project file (its `shoe` section). The criteria set can be remembered in this
 * browser as "my criteria" and used for any new case. Lengths mm, loads kN, pressure bar(g), stresses MPa.
 *
 * Batch 3b: the plan view edits the plates. Drag a plate to move it (it snaps to 5 mm; hold Alt to move freely), or
 * focus it and use the arrow keys (Shift: 1 mm); Delete takes it away; double-click or Enter types its size in the
 * plate table, where every value can be typed. Editing any plate turns the arrangement into the shoe's own plates.
 * Undo and Redo (Ctrl+Z, Ctrl+Y) take back any change, one edit at a time: one drag, or the typing in one field.
 *
 * Batch 3c: paste a table of loads into the load cases (shoe-loads.js; one undo step), and the allowable loads of
 * every case (shoe-limits.js), worked out while that section is open.
 *
 * Batch 6a: many supports at once (shoe-supports.js): paste the loads of every support, get each one's verdict with
 * this shoe, and open any support's loads as the load cases to see its detail.
 *
 * Batch 6b: every pipe size (shoe-sizes.js): paste a size table, get each size's verdict with this shoe and its load
 * cases (and, on request, how much more load each size takes), and open any size to see its detail.
 *
 * Batch 6c: the report (shoe-report.js), every number on the screen with its method label, to print or download.
 * Roadmap R5.3: the validation record (shoe-record.js), with the sketch and the benchmark cases, to print or download.
 *
 * The workbook's retirement, PR 2: "From the database" (shoe-standard.js, loaded when opened) fills a standard shoe or
 * the allowables from the database; the case then says where it came from and what has changed since.
 *
 * The page is the shared kit's (src/app/ui-kit): a header, an input card that names each blank, and the sketch. The
 * pipe's size, schedule and materials are dropdowns (shoe-inputs.js); every value shows its source.
 */
import './shoe.css';
import {
  CASE_KINDS, DEFAULT_SHOE_CASE, EXAMPLE_CRITERIA, PLATE_FACES, SHOE_PRESETS, isCustomShoe, normalizeShoeCase, runShoeCase, shoePlates,
  KELLOGG_TOTAL_LIMIT_MPA, REPORT_FIELDS, allowableFor, isCapped, sourceChanges,
} from './shoe-case.js';
import { SNAP_MM, addPlate, createHistory, editablePlates, movePlate, removePlate, updatePlate } from './shoe-edit.js';
import { AXES, PASTE_FORCE_UNITS, parseShoeLoads, planShoePaste, shoePasteSummary } from './shoe-loads.js';
import { shoeLimits } from './shoe-limits.js';
import { runSupports, supportsFromPaste } from './shoe-supports.js';
import { caseForSize, ignoredForSize, parseShoeSizes, runSizes, sizeFactor, sizeLoads, sizeSettings } from './shoe-sizes.js';
import { plateRectangles } from './shoe-weld.js';
import { KELLOGG_LABEL, WELD_LABEL } from './shoe-labels.js';
import { showValue, sourceLabel } from './shoe-fields.js';
import { formFields, isChoice, shoeFieldStates, shoeSchedules, withShoeInput } from './shoe-inputs.js';
import { missingShoeInputs } from './shoe-required.js';
import { shoeSketchSvg } from './shoe-sketch.js';
import { esc, setPath } from '../ui-kit/fields.js';
import { fieldHtml, fillControls, inputStatus, readControl, setOptions, showFieldStates } from '../ui-kit/field-view.js';
import { headerHtml, inputCardHtml, showHtml, showInputStatus, sketchPanelHtml } from '../ui-kit/page.js';
import { CASE_KEY, CRITERIA_KEY, FROM_MODELLER_KEY, OPEN_IN_MODELLER_URL, shoeStore as store, storedShoeCase } from './shoe-lazy.js';

export { KELLOGG_LABEL } from './shoe-labels.js';

const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const verdict = (ratio) => `<span class="${ratio <= 1 ? 'wrc__ok' : 'wrc__bad'}">${fmt(ratio, 2)} ${ratio <= 1 ? 'pass' : 'FAIL'}</span>`;

const CONTROLS = Object.freeze({ prefix: 'shoe', attr: 'data-sk' });
/** The unit of a mill tolerance is an input too: a second control beside its number. */
const unitSelect = (path, label) => `<select data-sk="${path.replace('.value', '.unit')}" aria-label="${esc(label)} unit"><option value="%">%</option><option value="mm">mm</option></select>`;
function rowHtml(field) {
  const html = fieldHtml(field, CONTROLS);
  return field[0].endsWith('millTolerance.value') ? html.replace('"wrc__row"', '"wrc__row shoe__row--unit"').replace(/<em>[^<]*<\/em>/u, unitSelect(field[0], field[1])) : html;
}

/** How the plan is scaled: the centre (cx, cy) and mm → view units (k) that fit the plates and the pad. */
export function planView(plates, pad) {
  const rects = plateRectangles(plates);
  const xs = rects.flatMap((r) => [r.x0, r.x1]);
  const ys = rects.flatMap((r) => [r.y0, r.y1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const spanX = Math.max(Math.max(...xs) - Math.min(...xs), pad ? Number(pad.length) : 0, 1);
  const spanY = Math.max(Math.max(...ys) - Math.min(...ys), pad ? Number(pad.width) : 0, 1);
  return { cx, cy, k: Math.min(300 / spanX, 140 / spanY) };
}

/** The shoe's plates seen from above: x along the pipe, y around it, in a 320 × 170 view. Each plate can be focused. */
export function planSvg(plates, pad, { view = planView(plates, pad), selectedId = null } = {}) {
  const rects = plateRectangles(plates);
  const { cx, cy, k } = view;
  const X = (x) => 160 + (x - cx) * k;
  const Y = (y) => 80 - (y - cy) * k;
  const padRect = pad ? `<rect class="shoe__pad" x="${X(cx - pad.length / 2)}" y="${Y(cy + pad.width / 2)}" width="${pad.length * k}" height="${pad.width * k}"/>` : '';
  const name = (p, i) => `${p.kind === 'web' ? 'Web' : 'Gusset'} ${i + 1}`;
  const plateRects = rects.map((r, i) => {
    const p = plates[i];
    const label = `${name(p, i)}: ${fmt(Number(p.length), 0)} × ${fmt(Number(p.thickness), 1)} mm at ${fmt(Number(p.x), 0)}, ${fmt(Number(p.y), 0)}. Drag or use the arrow keys to move it; Delete takes it away; Enter types its size.`;
    return `<rect class="shoe__plate shoe__plate--${p.kind}${p.id === selectedId ? ' is-selected' : ''}" data-plate-id="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(label)}"
      x="${X(r.x0)}" y="${Y(r.y1)}" width="${Math.max((r.x1 - r.x0) * k, 2)}" height="${Math.max((r.y1 - r.y0) * k, 2)}"><title>${esc(label)}</title></rect>`;
  }).join('');
  return `<svg class="shoe__plan" viewBox="0 0 320 170" role="group" aria-label="Plan of the shoe: ${rects.length} plates${pad ? ' on a pad' : ''}. Along the pipe is left to right.">
    ${padRect}${plateRects}
    <text x="4" y="166" class="shoe__axis">along the pipe →</text></svg>`;
}

export function mountShoeCalculator(host) {
  let state = storedShoeCase();
  let fePanel = null;
  let feOver = () => ''; // the warning beside the verdict, from the shell FE section (shoe-fe-panel.js)
  let result = null;
  let selected = 0;
  let selectedPlate = null; // the plate picked on the plan
  let drag = null; // { id, startX, startY, startPlates, view, moved }
  let dragCount = 0;
  let redrawing = false; // the plan being redrawn: losing focus then does not end an undo step
  const history = createHistory();

  const fields = Object.fromEntries(Object.entries(formFields(state)).map(([group, list]) => [group, list.map(rowHtml)]));
  host.classList.add('wrc', 'kit', 'shoe');
  host.innerHTML = `
    ${headerHtml({
    title: 'Pipe shoe: local stress and weld check',
    basis: 'Kellogg 3810, the weld and the section; WRC 537 beside them. mm, kN, bar g, MPa.',
    actions: [{ act: 'printReport', label: 'Print report' }, { act: 'downloadReport', label: 'Download report' }, { act: 'printRecord', label: 'Print record' }, { act: 'downloadRecord', label: 'Download record' }],
  })}
    <div class="wrc__bar">
      <label class="wrc__title">Title <input data-sk="title" type="text" maxlength="120"></label>
      <label>Start from <select data-act="preset" aria-describedby="shoe-help-preset"><option value="">An arrangement…</option>
        ${Object.entries(SHOE_PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('')}</select></label>
      <span class="ui-sr-only" id="shoe-help-preset">Sets the arrangement and generic plate sizes. The pipe, pad, allowables and loads are kept.</span>
      <span class="wrc__spacer"></span>
      <button type="button" data-act="undo" title="Undo the last change (Ctrl+Z)" aria-keyshortcuts="Control+Z" disabled>Undo</button>
      <button type="button" data-act="redo" title="Redo (Ctrl+Y)" aria-keyshortcuts="Control+Y Control+Shift+Z" disabled>Redo</button>
      <button type="button" data-act="openModeller" title="Build this shoe in 3D on its pipe in the Local modeller. It replaces the model there; Undo there brings that model back.">Open in modeller</button>
      <button type="button" data-act="reset">New shoe case</button>
    </div>
    <div class="wrc__body">
      ${inputCardHtml({ label: 'Shoe inputs', body: `
        <div class="shoe__source" data-slot="sourceNote" aria-live="polite" hidden></div>
        <div class="shoe__source" data-slot="modellerNote" aria-live="polite" hidden></div>
        <details class="wrc__paste" data-role="shoe-standard"><summary>From the database: a standard shoe, or allowables from a material and temperature</summary>
          <div data-slot="standard"><p class="wrc__fieldhelp">Loading the database…</p></div>
        </details>
        <fieldset class="wrc__group"><legend>Pipe</legend>${fields.pipe.join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Pad</legend>
          <label class="wrc__helptoggle"><input type="checkbox" data-sk="pad.on"> The shoe sits on a pad</label>
          <div data-role="pad-fields">${fields.pad.join('')}</div>
          <p class="wrc__fieldhelp">The pad wraps the pipe under the shoe. Kellogg is checked at the shoe (pipe plus pad) and at the pad's edge (pipe alone).</p>
        </fieldset>
        <fieldset class="wrc__group"><legend>Pressure and allowables</legend>${fields.design.join('')}
          <p class="wrc__fieldhelp">Sc and Sh set each load case's allowable through the criteria below. The shoe material's allowable checks the weld and the shoe's own section.</p>
        </fieldset>
        <fieldset class="wrc__group"><legend>Shoe</legend>
          <label class="wrc__row"><span>Arrangement</span><select data-sk="shoe.type">${Object.entries(SHOE_PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('')}</select></label>
          <p class="wrc__fieldhelp" data-role="custom-note" hidden><strong>The shoe's own plates</strong>, edited on the plan. Choose an arrangement above to start again from one.</p>
          <div data-role="arrangement-fields">${fields.shoe.slice(0, 3).join('')}</div>
          ${fields.shoe.slice(3).join('')}
          <div data-slot="plan"></div>
          <p class="wrc__fieldhelp" id="shoe-help-plan">Drag a plate to move it (it snaps to ${SNAP_MM} mm; hold Alt to move freely), or focus it and use the arrow keys (Shift: 1 mm). Delete takes it away. Double-click or Enter types its size below. Editing a plate makes these the shoe's own plates.</p>
          <div class="shoe__plates" data-slot="plates"></div>
          <div class="shoe__actions"><button type="button" data-act="addWeb">Add a web</button><button type="button" data-act="addGusset">Add a gusset</button></div>
          <p class="wrc__fieldhelp">Webs run along the pipe, gussets around it; x is along the pipe and y around it, to each plate's centre. Each plate's weld counts as one line (Kellogg), or two lines for both faces; the fillet runs all round the plates (weld check).</p>
        </fieldset>
        <fieldset class="wrc__group" data-role="criteria"><legend>Criteria: the allowable for each kind of load case</legend>
          <p class="wrc__fieldhelp" data-slot="criteriaNote"></p>
          <table class="wrc__table shoe__criteria"><thead><tr><th>Kind</th><th>a (× Sc)</th><th>b (× Sh)</th><th>Allowable, MPa</th></tr></thead>
            <tbody>${Object.entries(CASE_KINDS).map(([k, label]) => `<tr><td>${esc(label)}</td>
              <td><input data-crit="${k}.a" type="number" step="any" inputmode="decimal" aria-label="${esc(label)}: a"></td>
              <td><input data-crit="${k}.b" type="number" step="any" inputmode="decimal" aria-label="${esc(label)}: b"></td>
              <td data-crit-allow="${k}"></td></tr>`).join('')}</tbody></table>
          <label class="wrc__field">No allowable above, MPa (blank: no limit)
            <input data-crit-cap type="number" step="any" min="0" inputmode="decimal" aria-label="No allowable above, MPa">
            <span class="wrc__fieldhelp">Kellogg 3810, Table B note 1: the total allowable shall not exceed 30,000 psi (${KELLOGG_TOTAL_LIMIT_MPA} MPa).</span></label>
          <div class="shoe__actions">
            <button type="button" data-act="rememberCriteria">Remember as my criteria</button>
            <button type="button" data-act="useCriteria">Use my criteria</button>
            <button type="button" data-act="exampleCriteria">Use the example</button>
          </div>
        </fieldset>
        <fieldset class="wrc__group"><legend>Load cases at the shoe (kN)</legend>
          <div class="shoe__cases" data-slot="cases"></div>
          <div class="shoe__actions"><button type="button" data-act="addCase">Add a load case</button></div>
          <details class="wrc__paste" data-role="shoe-paste"><summary>Paste loads (a table from a spreadsheet or a piping program)</summary>
            <p class="wrc__fieldhelp" id="shoe-help-paste">A header row, then one row per load case. Columns: Case, Type (optional: SUS, EXP, OPE, OCC, HYD or the full words), the loads W WL WC (the shoe's own) or Fx Fy Fz (global, from a restraint report), and P (optional, bar). A unit in brackets, e.g. "Fy (N)", is that column's; otherwise the unit below. Global loads: W, WL and WC are the sizes of the forces along the axes chosen below.</p>
            <div class="wrc__units">
              <label>Force <select data-paste="unit">${Object.keys(PASTE_FORCE_UNITS).map((u) => `<option${u === 'kN' ? ' selected' : ''}>${u}</option>`).join('')}</select></label>
              <label>Vertical <select data-paste="vertical">${AXES.map((a) => `<option${a === 'Y' ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
              <label>Along the pipe <select data-paste="pipeAxis">${AXES.map((a) => `<option${a === 'X' ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
            </div>
            <textarea class="wrc__paste-text" data-paste="text" rows="6" spellcheck="false" aria-label="Loads table to paste" aria-describedby="shoe-help-paste" placeholder="Case&#9;Type&#9;W&#9;WL&#9;WC"></textarea>
            <div class="shoe__actions">
              <button type="button" data-act="pasteMerge">Add or update by name</button>
              <button type="button" data-act="pasteReplace">Replace the load cases</button>
            </div>
            <div data-role="shoe-paste-status" aria-live="polite"></div>
          </details>
          <p class="wrc__fieldhelp">W pushes the shoe into the pipe. WL is the axial (stop) load and WC the lateral (guide) load, both at the load line: their moments at the pipe are WL × height and WC × height. Pressure: blank uses the design pressure.</p>
        </fieldset>
        <details class="wrc__paste" data-role="shoe-titleblock"><summary>The report's title block</summary>
          <div class="wrc__units shoe__std">${Object.entries(REPORT_FIELDS).map(([k, l]) => `<label>${esc(l)} <input data-sk="report.${k}" type="text" maxlength="120"></label>`).join('')}</div>
          <p class="wrc__fieldhelp">Printed at the top of the report, and saved with the project.</p>
        </details>
      ` })}
      <div class="kit__main">
      ${sketchPanelHtml({ caption: 'With the case\'s own dimensions; the plan is to scale, the end view is not' })}
      <section class="wrc__results" aria-labelledby="shoe-results-heading">
        <h2 class="wrc__h" id="shoe-results-heading" tabindex="-1">Results</h2>
        <div data-slot="summary" aria-live="polite"></div>
        <div data-slot="fe-over"></div>
        <details class="wrc__limits" data-role="shoe-limits">
          <summary>Allowable loads: how much more each case can take</summary>
          <p class="wrc__help">Kellogg, the weld and the shoe section (WRC 537 is left out, as it is from the verdict). Factor: how many times the case's loads, all together, can be multiplied before the worst ratio reaches 1. Max W, WL, WC: the largest size of that load with the other two as they are. Exact: every one of these stresses grows with the loads.</p>
          <div data-slot="limits" aria-live="polite"></div>
        </details>
        <details class="wrc__limits" data-role="shoe-supports">
          <summary>Many supports: paste the loads of every support, get a verdict for each</summary>
          <p class="wrc__help" id="shoe-help-supports">Every support is checked with this shoe (pipe, pad, allowables, criteria and plates as set on the left): Kellogg, the weld and the shoe section, as for the load cases. A header row, then one row per support and load case: Support (or Tag, Node), Case, Type (optional), W WL WC or Fx Fy Fz, P (optional, bar). A blank Support cell is the row above's. With no Type, a CAESAR II tag in the case name, else the load case of the same name above, sets the kind.</p>
          <div class="wrc__units">
            <label>Force <select data-spaste="unit">${Object.keys(PASTE_FORCE_UNITS).map((u) => `<option${u === 'kN' ? ' selected' : ''}>${u}</option>`).join('')}</select></label>
            <label>Vertical <select data-spaste="vertical">${AXES.map((a) => `<option${a === 'Y' ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
            <label>Along the pipe <select data-spaste="pipeAxis">${AXES.map((a) => `<option${a === 'X' ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
          </div>
          <textarea class="wrc__paste-text" data-spaste="text" rows="6" spellcheck="false" aria-label="Loads of every support to paste" aria-describedby="shoe-help-supports" placeholder="Support&#9;Case&#9;Fx&#9;Fy&#9;Fz"></textarea>
          <div class="shoe__actions">
            <button type="button" data-act="supportsPaste">Check these supports</button>
            <button type="button" data-act="supportsClear">Clear the supports</button>
            <label><input type="checkbox" data-spaste="worstFirst"> Worst first</label>
          </div>
          <div data-role="shoe-supports-status" aria-live="polite"></div>
          <div data-slot="supports"></div>
        </details>
        <details class="wrc__limits" data-role="shoe-sizes">
          <summary>Every pipe size: one shoe over a list of sizes</summary>
          <p class="wrc__help" id="shoe-help-sizes">Each size is this shoe with the row's dimensions put in (a blank cell keeps the shoe's own), checked with the load cases above: Kellogg, the weld and the shoe section. A header row, then one row per size: Size, OD, Wall, and optionally Pad width, Pad length, Pad thickness, L1, L2, Plate thickness, Height, Weld leg, and W, WL, WC (the size's own loads, put into every load case). Lengths in mm, or "(in)" in a header; loads in kN, or "(N)". "From the database" above fills every standard size.</p>
          <textarea class="wrc__paste-text" data-zpaste="text" rows="6" spellcheck="false" aria-label="Size table to paste" aria-describedby="shoe-help-sizes" placeholder="Size&#9;OD&#9;Wall&#9;Pad thickness"></textarea>
          <div class="shoe__actions">
            <button type="button" data-act="sizesPaste">Check these sizes</button>
            <button type="button" data-act="sizesClear">Clear the sizes</button>
            <label><input type="checkbox" data-zpaste="factor"> How much more load each size takes</label>
          </div>
          <div data-role="shoe-sizes-status" aria-live="polite"></div>
          <div data-slot="sizes"></div>
        </details>
        <details class="wrc__limits" data-role="shoe-fe">
          <summary>Shell FE cross-check: Kellogg beside a shell model of this shoe</summary>
          <div data-slot="fe"><p class="wrc__help">Loading…</p></div>
        </details>
        <div data-slot="detail"></div>
      </section>
      </div>
    </div>`;

  const $ = (sel) => host.querySelector(sel);
  const $$ = (sel) => [...host.querySelectorAll(sel)];

  /** The form's own inputs, less the plates, criteria and load cases; the schedules follow the size. */
  function fillInputs() {
    for (const [path, options] of Object.entries(shoeSchedules(state))) setOptions(host, CONTROLS.attr, path, options);
    fillControls(host, CONTROLS.attr, state);
  }

  function fillForm() {
    fillInputs();
    for (const el of $$('[data-crit]')) {
      const [kind, key] = el.dataset.crit.split('.');
      el.value = state.criteria.rules[kind][key];
    }
    $('[data-crit-cap]').value = state.criteria.cap ?? '';
    renderCases();
    renderPlates();
  }

  /** The plates as a table, every value typed; a change here makes them the shoe's own plates. */
  function renderPlates() {
    let plates;
    try { plates = shoePlates(state.shoe); } catch { plates = []; }
    $('[data-slot="plates"]').innerHTML = `<table class="wrc__table shoe__platetable"><thead><tr><th>Plate</th><th>x</th><th>y</th><th>Length</th><th>Thick.</th><th>Weld</th><th></th></tr></thead><tbody>
      ${plates.map((pl, i) => `<tr data-plate-row="${esc(pl.id)}" class="${pl.id === selectedPlate ? 'is-gov' : ''}">
        <td><select data-plate="${esc(pl.id)}.kind" aria-label="Plate ${i + 1}: web or gusset"><option value="web">Web ${i + 1}</option><option value="gusset">Gusset ${i + 1}</option></select></td>
        ${['x', 'y', 'length', 'thickness'].map((k) => `<td><input data-plate="${esc(pl.id)}.${k}" type="number" step="any" inputmode="decimal" aria-label="Plate ${i + 1}: ${k}, mm"></td>`).join('')}
        <td><select data-plate="${esc(pl.id)}.faces" aria-label="Plate ${i + 1}: weld lines">${Object.entries(PLATE_FACES).map(([k, l]) => `<option value="${k}" title="${esc(l)}">${k === 'line' ? 'One line' : 'Both faces'}</option>`).join('')}${pl.faces === 'both-coincident' ? '<option value="both-coincident">Both, on one line</option>' : ''}</select></td>
        <td><button type="button" data-act="removePlate" data-id="${esc(pl.id)}" aria-label="Remove plate ${i + 1}"${plates.length === 1 ? ' disabled' : ''}>×</button></td></tr>`).join('')}
      </tbody></table>`;
    for (const el of $$('[data-plate]')) {
      const [id, key] = splitPlateKey(el.dataset.plate);
      const pl = plates.find((x) => x.id === id);
      el.value = Number.isNaN(pl?.[key]) ? '' : (pl?.[key] ?? '');
    }
  }
  const splitPlateKey = (s) => { const at = s.lastIndexOf('.'); return [s.slice(0, at), s.slice(at + 1)]; };

  /** Turn an arrangement into the shoe's own plates (before the first plate edit). */
  function ensureCustom() {
    if (!isCustomShoe(state.shoe)) state.shoe.plates = editablePlates(shoePlates(state.shoe));
  }

  /** Remember the state before a change, for undo. Changes with the same key are one step. */
  function remember(key = null) {
    history.record(state, key);
  }

  /** Where the case came from, if it was filled from the database, and what has changed since. */
  function renderSource() {
    const note = $('[data-slot="sourceNote"]');
    const src = state.source;
    note.hidden = !src;
    if (!src) { note.innerHTML = ''; return; }
    const changes = sourceChanges(state);
    const shown = changes.slice(0, 8).map((x) => `${esc(sourceLabel(x.path))} ${esc(showValue(x.was))} → ${esc(showValue(x.now))}`);
    const more = changes.length > 8 ? `; and ${changes.length - 8} more` : '';
    note.innerHTML = `<p data-role="shoe-source"><strong>From the database:</strong> ${esc(src.label)}.
      <span data-role="shoe-source-changes">${changes.length ? `Changed since: ${shown.join('; ')}${more}.` : 'Nothing changed since.'}</span></p>
      ${src.notes.length ? `<ul class="shoe__notes">${src.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`;
  }

  function renderCases() {
    $('[data-slot="cases"]').innerHTML = `<table class="wrc__table shoe__casetable"><thead><tr><th>Name</th><th>Kind</th><th>W</th><th>WL</th><th>WC</th><th>P, bar</th><th></th></tr></thead><tbody>
      ${state.cases.map((c, i) => `<tr data-case-row="${i}">
        <td><input data-case="${i}.name" type="text" maxlength="60" aria-label="Load case ${i + 1}: name"></td>
        <td><select data-case="${i}.kind" aria-label="Load case ${i + 1}: kind">${Object.entries(CASE_KINDS).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></td>
        ${['W', 'WL', 'WC', 'pressure'].map((k) => `<td><input data-case="${i}.${k}" type="number" step="any" inputmode="decimal" aria-label="Load case ${i + 1}: ${k === 'pressure' ? 'pressure, bar' : `${k}, kN`}"${k === 'pressure' ? ' placeholder="design"' : ''}></td>`).join('')}
        <td><button type="button" data-act="removeCase" data-index="${i}" aria-label="Remove load case ${i + 1}"${state.cases.length === 1 ? ' disabled' : ''}>×</button></td></tr>`).join('')}
      </tbody></table>`;
    for (const el of $$('[data-case]')) {
      const [i, key] = el.dataset.case.split('.');
      el.value = state.cases[Number(i)][key] ?? '';
    }
  }

  function update() {
    state = normalizeShoeCase(state);
    store.set(CASE_KEY, state);
    fePanel?.refresh();
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
    for (const kind of Object.keys(CASE_KINDS)) {
      const capped = isCapped(kind, state.criteria, state.materials);
      const cell = $(`[data-crit-allow="${kind}"]`);
      cell.textContent = `${fmt(allowableFor(kind, state.criteria, state.materials), 1)}${capped ? ' (the limit)' : ''}`;
      cell.dataset.capped = capped ? 'true' : 'false';
    }
    $('[data-slot="criteriaNote"]').innerHTML = state.criteria.example
      ? '<strong class="wrc__bad">Example, set your own.</strong> These multipliers are a starting point, not a design basis: enter your project\'s criteria, then "Remember as my criteria" to use them for every new case.'
      : `${esc(state.criteria.label)}. Allowable = a × Sc + b × Sh${Number(state.criteria.cap) > 0 ? `, at most ${fmt(Number(state.criteria.cap), 1)} MPa` : ''}.`;
    const custom = isCustomShoe(state.shoe);
    $('[data-role="custom-note"]').hidden = !custom;
    $('[data-role="arrangement-fields"]').hidden = custom;
    renderPlan();
    if (!$('[data-slot="plates"]').contains(host.ownerDocument.activeElement)) renderPlates();
    renderSource();
    const states = shoeFieldStates(state);
    showFieldStates(host, states);
    showInputStatus(host, inputStatus(missingShoeInputs(state), states));
    $('[data-slot="sketch"]').innerHTML = shoeSketchSvg(state, selected);
    $('[data-act="undo"]').disabled = !history.canUndo;
    $('[data-act="redo"]').disabled = !history.canRedo;
    result = runShoeCase(state);
    renderResults();
    renderSupports();
    renderSizes();
  }

  /** The sizes' verdicts, worked out only while their section is open. */
  function renderSizes() {
    const box = $('[data-role="shoe-sizes"]');
    const slot = $('[data-slot="sizes"]');
    if (!box.open) { slot.innerHTML = ''; return; }
    if (!state.sizes.length) { slot.innerHTML = '<p class="wrc__help" data-role="shoe-sizes-none">No sizes yet: paste a table above.</p>'; return; }
    const r = runSizes(state);
    const withFactor = $('[data-zpaste="factor"]').checked;
    const ratio = (x) => (x === null ? '' : verdict(x));
    const factorCell = (s) => {
      const f = sizeFactor(state, s.size);
      const text = f.factor === null ? 'no loads' : (f.factor === Infinity ? 'no limit' : `<span class="${f.factor >= 1 ? 'wrc__ok' : 'wrc__bad'}">× ${fmt(f.factor, 3)}</span> <small>${esc(f.caseName)}</small>`);
      return `<td data-factor="${f.factor ?? ''}">${text}</td>`;
    };
    const ignored = [...new Set(state.sizes.flatMap((s) => ignoredForSize(state.shoe, s)))];
    const withLoads = state.sizes.some((s) => sizeLoads(s) !== '');
    const w = r.worst;
    slot.innerHTML = `<div class="shoe__verdict shoe__verdict--${r.failing || r.blocked ? 'bad' : 'ok'}" data-role="shoe-sizes-summary" data-count="${r.count}" data-passing="${r.passing}" data-failing="${r.failing}" data-blocked="${r.blocked}">
        <span><strong>${r.count} size${r.count === 1 ? '' : 's'}</strong>: ${r.passing} pass, ${r.failing} fail${r.blocked ? `, ${r.blocked} not checked` : ''}.${w ? ` Worst: "${esc(w.label)}", ${fmt(w.worst.ratio, 2)} of the allowable, ${esc(w.worst.where)}, case "${esc(w.worst.caseName)}".` : ''}</span></div>
      ${ignored.length ? `<p class="wrc__help" data-role="shoe-sizes-ignored">The shoe is its own plates, so the table's ${esc(ignored.join(', '))} do nothing: the plates keep their sizes.</p>` : ''}
      <table class="wrc__table" data-role="shoe-sizes-table"><thead><tr><th>Size</th><th>OD, mm</th><th>Wall, mm</th>${withLoads ? '<th>W / WL / WC, kN</th>' : ''}<th>Kellogg</th><th>Weld</th><th>Section</th><th>Governs</th>${withFactor ? '<th>Load factor</th>' : ''}<th></th></tr></thead><tbody>
      ${r.sizes.map((x, i) => {
    const sized = caseForSize(state, x.size);
    const dims = `<td>${fmt(Number(sized.pipe.outsideDiameter), 2)}</td><td>${fmt(Number(sized.pipe.wall), 2)}</td>${withLoads ? `<td>${sizeLoads(x.size) || 'the shoe\'s'}</td>` : ''}`;
    const open = `<td><button type="button" data-act="openSize" data-index="${i}" aria-label="Put size ${esc(x.label)} into the shoe">Open</button></td>`;
    if (!x.ok) return `<tr data-size="${i}" data-pass="blocked"><td>${esc(x.label)}</td>${dims}<td colspan="${withFactor ? 5 : 4}" class="wrc__bad">Not checked: ${esc(x.problems[0])}</td>${open}</tr>`;
    return `<tr data-size="${i}" data-pass="${x.pass}" data-ratio="${x.worst.ratio}"><td>${esc(x.label)}</td>${dims}
        <td>${ratio(x.byCheck.Kellogg)}</td><td>${ratio(x.byCheck.Weld)}</td><td>${ratio(x.byCheck['Shoe section'])}</td>
        <td>${esc(x.worst.where)}, "${esc(x.worst.caseName)}"</td>${withFactor ? factorCell(x) : ''}${open}</tr>`;
  }).join('')}
      </tbody><caption>Ratios are stress over allowable: over 1 fails. Load factor: how many times the load cases can be multiplied at that size before one fails. Open puts a size's dimensions into the shoe (Undo takes it back).</caption></table>`;
  }

  /** Read the size table and, when it reads cleanly, make it the sizes (one undo step). */
  function pasteSizes() {
    const status = $('[data-role="shoe-sizes-status"]');
    const read = parseShoeSizes($('[data-zpaste="text"]').value);
    if (read.problems.length) {
      status.innerHTML = `<p class="wrc__bad">Nothing was changed:</p><ul class="shoe__problems" data-role="shoe-sizes-problems">${read.problems.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
      return;
    }
    remember();
    state.sizes = read.sizes;
    update();
    status.innerHTML = `<p class="wrc__ok" data-role="shoe-sizes-done">${read.sizes.length} size${read.sizes.length === 1 ? '' : 's'} read. Undo takes it back.</p>`;
  }

  /** The supports' verdicts, worked out only while their section is open. */
  function renderSupports() {
    const box = $('[data-role="shoe-supports"]');
    const slot = $('[data-slot="supports"]');
    if (!box.open) { slot.innerHTML = ''; return; }
    if (!state.supports.length) { slot.innerHTML = '<p class="wrc__help" data-role="shoe-supports-none">No supports yet: paste a table above.</p>'; return; }
    const r = runSupports(state);
    const order = state.supports.map((_, i) => i);
    if ($('[data-spaste="worstFirst"]').checked) {
      const key = (i) => (r.supports[i].ok ? r.supports[i].worst.ratio : Infinity);
      order.sort((a, b) => key(b) - key(a));
    }
    const ratio = (x) => (x === null ? '' : verdict(x));
    const w = r.worst;
    slot.innerHTML = `<div class="shoe__verdict shoe__verdict--${r.failing || r.blocked ? 'bad' : 'ok'}" data-role="shoe-supports-summary" data-count="${r.count}" data-passing="${r.passing}" data-failing="${r.failing}" data-blocked="${r.blocked}">
        <span><strong>${r.count} support${r.count === 1 ? '' : 's'}</strong>: ${r.passing} pass, ${r.failing} fail${r.blocked ? `, ${r.blocked} not checked` : ''}.${w ? ` Worst: "${esc(w.tag)}", ${fmt(w.worst.ratio, 2)} of the allowable, ${esc(w.worst.where)}, case "${esc(w.worst.caseName)}".` : ''}</span></div>
      <table class="wrc__table" data-role="shoe-supports-table"><thead><tr><th>Support</th><th>Cases</th><th>Kellogg</th><th>Weld</th><th>Section</th><th>Governs</th><th></th></tr></thead><tbody>
      ${order.map((i) => {
    const x = r.supports[i];
    if (!x.ok) return `<tr data-support="${i}" data-pass="blocked"><td>${esc(x.tag)}</td><td>${x.cases}</td><td colspan="4" class="wrc__bad">Not checked: ${esc(x.problems[0])}</td><td><button type="button" data-act="openSupport" data-index="${i}">Open</button></td></tr>`;
    return `<tr data-support="${i}" data-pass="${x.pass}" data-ratio="${x.worst.ratio}">
        <td>${esc(x.tag)}</td><td>${x.cases}</td><td>${ratio(x.byCheck.Kellogg)}</td><td>${ratio(x.byCheck.Weld)}</td><td>${ratio(x.byCheck['Shoe section'])}</td>
        <td>${esc(x.worst.where)}, "${esc(x.worst.caseName)}"</td>
        <td><button type="button" data-act="openSupport" data-index="${i}" aria-label="Open support ${esc(x.tag)}'s loads as the load cases">Open</button></td></tr>`;
  }).join('')}
      </tbody><caption>Ratios are stress over allowable: over 1 fails. Open puts a support's loads in the load cases, to see its detail (Undo takes it back).</caption></table>`;
  }

  /** Read the supports' table and, when it reads cleanly, make it the supports (one undo step). */
  function pasteSupports() {
    const status = $('[data-role="shoe-supports-status"]');
    const parsed = parseShoeLoads($('[data-spaste="text"]').value, {
      forceUnit: $('[data-spaste="unit"]').value, vertical: $('[data-spaste="vertical"]').value, pipeAxis: $('[data-spaste="pipeAxis"]').value, supports: true,
    });
    const read = supportsFromPaste(parsed, state.cases);
    if (read.problems.length) {
      status.innerHTML = `<p class="wrc__bad">Nothing was changed:</p><ul class="shoe__problems" data-role="shoe-supports-problems">${read.problems.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
      return;
    }
    remember();
    state.supports = read.supports;
    update();
    const n = read.supports.reduce((a, x) => a + x.cases.length, 0);
    status.innerHTML = `<p class="wrc__ok" data-role="shoe-supports-done">${read.supports.length} support${read.supports.length === 1 ? '' : 's'}, ${n} load case${n === 1 ? '' : 's'} read. Undo takes it back.</p>`;
  }

  function renderPlan() {
    const slot = $('[data-slot="plan"]');
    const focusedId = host.ownerDocument.activeElement?.dataset?.plateId ?? null;
    let plates = null;
    try { plates = shoePlates(state.shoe); } catch { plates = null; }
    redrawing = true;
    try {
      slot.innerHTML = plates?.length ? planSvg(plates, state.pad.on ? state.pad : null, { view: drag?.view, selectedId: selectedPlate }) : '';
    } catch { slot.innerHTML = ''; }
    if (focusedId) slot.querySelector(`[data-plate-id="${CSS.escape(focusedId)}"]`)?.focus();
    redrawing = false;
  }

  /** The focused control's identity (its data attribute), to focus its new copy after a redraw. */
  const FOCUS_KEYS = ['sk', 'crit', 'case', 'plate', 'plateId', 'act'];
  function focusedKey() {
    const el = host.ownerDocument.activeElement;
    if (!el || !host.contains(el)) return null;
    const k = FOCUS_KEYS.find((key) => el.dataset?.[key] !== undefined);
    return k ? [k, el.dataset[k]] : null;
  }
  function refocus(key) {
    if (!key) return;
    const attr = `data-${key[0].replace(/[A-Z]/gu, (ch) => `-${ch.toLowerCase()}`)}`;
    const el = host.querySelector(`[${attr}="${CSS.escape(key[1])}"]`);
    (el && !el.disabled ? el : $('[data-act="undo"]:not([disabled])') ?? $('#shoe-results-heading'))?.focus();
  }

  /** Read the pasted table and, when it reads cleanly, apply it as one undo step. */
  function pasteLoads(mode) {
    const status = $('[data-role="shoe-paste-status"]');
    const parsed = parseShoeLoads($('[data-paste="text"]').value, {
      forceUnit: $('[data-paste="unit"]').value, vertical: $('[data-paste="vertical"]').value, pipeAxis: $('[data-paste="pipeAxis"]').value,
    });
    const plan = planShoePaste(state.cases, parsed, { mode });
    if (plan.problems.length) {
      status.innerHTML = `<p class="wrc__bad">Nothing was changed:</p><ul class="shoe__problems" data-role="shoe-paste-problems">${plan.problems.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
      return;
    }
    remember();
    state.cases = plan.cases;
    selected = 0;
    renderCases(); update();
    status.innerHTML = `<p class="wrc__ok" data-role="shoe-paste-done">${esc(shoePasteSummary(plan.changes, mode))} Undo takes it back.</p>`;
  }

  function applyUndo(next) {
    if (!next) return;
    const key = focusedKey();
    $('[data-slot="modellerNote"]').hidden = true; // the note describes the shoe's arrival only
    state = normalizeShoeCase(next);
    fillForm(); update();
    refocus(key);
  }

  function renderFeOver() {
    showHtml($('[data-slot="fe-over"]'), result?.ok ? feOver(result.cases.map((c) => c.pass)) : '');
  }

  function renderResults() {
    renderFeOver();
    const summary = $('[data-slot="summary"]');
    const detail = $('[data-slot="detail"]');
    if (!result.ok) {
      summary.innerHTML = `<div class="wrc__summary wrc__summary--bad" data-role="shoe-summary" data-pass="blocked"><span>Not checked: fix the inputs.</span></div>
        <ul class="shoe__problems" data-role="shoe-problems">${result.problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`;
      detail.innerHTML = '';
      return;
    }
    const w = result.worst;
    summary.innerHTML = `<div class="wrc__summary wrc__summary--${result.pass ? 'ok' : 'bad'}" data-role="shoe-summary" data-pass="${result.pass}" data-ratio="${w.ratio}">
        <span><strong>${result.pass ? 'PASS' : 'FAIL'}</strong>: worst ${fmt(w.ratio, 2)} of the allowable, ${esc(w.where)}, case "${esc(w.caseName)}".</span></div>
      <table class="wrc__table" data-role="shoe-cases"><thead><tr><th>Load case</th><th>Kind</th><th>Allowable, MPa</th><th>Worst</th><th>Ratio</th><th>WRC 537</th></tr></thead><tbody>
      ${result.cases.map((c, i) => `<tr data-case-result="${i}" class="${i === selected ? 'is-gov' : ''}">
        <td><button type="button" class="shoe__pick" data-act="pickCase" data-index="${i}" aria-pressed="${i === selected}">${esc(c.name)}</button></td>
        <td>${esc(CASE_KINDS[c.kind])}</td><td>${fmt(c.allowable, 1)}</td><td>${esc(c.worst.where)}</td>
        <td data-ratio="${c.worst.ratio}">${verdict(c.worst.ratio)}</td>
        <td>${c.wrc.ok ? fmt(c.wrc.governing.stressIntensity, 1) + ' MPa' : '<small>refused</small>'}</td></tr>`).join('')}
      </tbody></table>`;
    const c = result.cases[Math.min(selected, result.cases.length - 1)];
    detail.innerHTML = caseDetailHtml(c);
    renderLimits();
  }

  /** The allowable loads, worked out only while their section is open. */
  function renderLimits() {
    const box = $('[data-role="shoe-limits"]');
    const slot = $('[data-slot="limits"]');
    if (!box.open) { slot.innerHTML = ''; return; }
    const limits = shoeLimits(state);
    if (!limits.ok) { slot.innerHTML = '<p class="wrc__help">Fix the inputs first.</p>'; return; }
    const value = (l) => ({
      OK: fmt(l.value, 1),
      NO_LIMIT: 'over 1 000 000',
      OTHERS_FAIL: '<span class="wrc__bad">fails anyway</span>',
    }[l.status]);
    const factor = (x) => ({
      OK: `<span class="${x.factor >= 1 ? 'wrc__ok' : 'wrc__bad'}">× ${fmt(x.factor, 3)}</span>`,
      NO_LIMIT: 'over × 1 000 000',
      NO_LOADS: 'no loads',
      PRESSURE_FAILS: '<span class="wrc__bad">the pressure alone fails</span>',
    }[x.status]);
    slot.innerHTML = `<table class="wrc__table" data-role="shoe-limits-table"><thead><tr><th>Load case</th><th>Factor</th><th>Governs</th><th>Max W, kN</th><th>Max WL, kN</th><th>Max WC, kN</th></tr></thead><tbody>
      ${limits.cases.map((x, i) => `<tr data-limit-case="${i}" data-status="${x.status}" data-factor="${x.factor ?? ''}">
        <td>${esc(x.name)}</td><td>${factor(x)}</td><td>${esc(x.governing.where)}</td>
        ${['W', 'WL', 'WC'].map((k) => `<td data-limit="${k}" data-status="${x.limits[k].status}" data-value="${x.limits[k].value}">${value(x.limits[k])}</td>`).join('')}</tr>`).join('')}
      </tbody><caption>A factor under 1 means the case fails now: its loads must come down to that fraction.</caption></table>`;
  }

  function caseDetailHtml(c) {
    const k = c.kellogg;
    const kellogg = k.ok ? `<table class="wrc__table" data-role="shoe-kellogg"><thead><tr><th>Place</th><th title="The wall that bends: the pipe, with the pad at the shoe">t, mm</th><th title="The pipe's own wall, which carries the pressure (Kellogg 3810)">T, mm</th><th>fL</th><th>fC</th><th>fA</th><th>SL, MPa</th><th>SC, MPa</th><th>SL ratio</th><th>SC ratio</th></tr></thead><tbody>
      ${k.places.map((p) => `<tr data-place="${p.id}"><td>${esc(p.label)}</td><td>${fmt(p.t, 2)}</td><td>${fmt(p.T, 2)}</td><td>${fmt(p.lineLoads.fL, 1)}</td><td>${fmt(p.lineLoads.fC, 1)}</td><td>${fmt(p.lineLoads.fA, 1)}</td>
        <td data-sl="${p.SL}">${fmt(p.SL, 1)}</td><td data-sc="${p.SC}">${fmt(p.SC, 1)}</td><td>${verdict(p.ratioSL)}</td><td>${verdict(p.ratioSC)}</td></tr>`).join('')}
      </tbody><caption>Line loads in N/mm. ML = WL × height = ${fmt(k.moments.ML / 1e6, 2)} kN·m, MC = ${fmt(k.moments.MC / 1e6, 2)} kN·m. Allowable ${fmt(c.allowable, 1)} MPa${c.kind === 'THERMAL' ? '; thermal case: fL and fC combined without the 1.5' : ''}.</caption></table>`
      : `<ul class="shoe__problems">${k.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`;
    const part = (name, role, p) => `<tr data-role="${role}"><td>${name}</td><td>${fmt(p.Z_L, 0)}</td><td>${fmt(p.Z_C, 0)}</td><td>${fmt(p.A, 0)}</td>
      <td>${fmt(p.SL, 1)}</td><td>${fmt(p.SC, 1)}</td><td>${fmt(p.SA, 1)}</td><td>${verdict(p.longitudinal / result.input.materials.shoeS)}</td><td>${verdict(p.circumferential / result.input.materials.shoeS)}</td>
      <td>${fmt(p.maxWL / 1000, 1)}</td><td>${fmt(p.maxWC / 1000, 1)}</td></tr>`;
    const weld = `<table class="wrc__table" data-role="shoe-weld"><thead><tr><th></th><th>Z along, mm³</th><th>Z around, mm³</th><th>A, mm²</th><th>SL</th><th>SC</th><th>SA</th><th>SL + SA</th><th>SC + SA</th><th>Max WL, kN</th><th>Max WC, kN</th></tr></thead><tbody>
      ${part('Weld', 'shoe-weld-weld', c.weld.weld)}${part('Shoe section', 'shoe-weld-section', c.weld.section)}</tbody>
      <caption>Stresses in MPa against the shoe material's allowable, ${fmt(Number(result.input.materials.shoeS), 1)} MPa. The weld throat is the leg ÷ √2. Max WL and WC keep this case's W and the other horizontal load.</caption></table>`;
    const wrc = c.wrc.ok
      ? `<p data-role="shoe-wrc" data-ok="true">Governing stress intensity ${fmt(c.wrc.governing.stressIntensity, 1)} MPa at ${esc(c.wrc.governing.location)}${c.wrc.codeCheck ? `; code check against Sh: ${verdict(c.wrc.codeCheck.worst.ratio)}` : ''}. WRC 537 treats the shoe's footprint as one stiff block on the pipe.</p>`
      : `<div data-role="shoe-wrc" data-ok="false"><p>WRC 537 does not cover this shoe:</p><ul class="shoe__problems">${c.wrc.reasons.map((r) => `<li>${esc(r.text ?? r)}</li>`).join('')}</ul><p class="wrc__help">Kellogg and the weld check above still apply.</p></div>`;
    return `<h3 class="wrc__h">Load case "${esc(c.name)}" <small>${esc(CASE_KINDS[c.kind])}, ${fmt(c.pressure, 1)} bar</small></h3>
      <h4 class="shoe__h">Local stress in the pipe <small>${esc(KELLOGG_LABEL)}</small></h4>${kellogg}
      <h4 class="shoe__h">Weld and shoe section <small>${esc(WELD_LABEL)}</small></h4>${weld}
      <h4 class="shoe__h">WRC 537 <small>second opinion, never a replacement</small></h4>${wrc}`;
  }

  host.addEventListener('input', (event) => {
    const el = event.target;
    const key = el.dataset.sk ?? el.dataset.crit ?? el.dataset.case ?? el.dataset.plate ?? (el.hasAttribute('data-crit-cap') ? 'criteria.cap' : undefined);
    if (key !== undefined) remember(`field:${key}`);
    if (el.dataset.sk) {
      if (isChoice(el.dataset.sk)) { state = withShoeInput(state, el.dataset.sk, readControl(el)); fillInputs(); } else setPath(state, el.dataset.sk, readControl(el));
      if (el.dataset.sk === 'shoe.type') { state.shoe.plates = null; selectedPlate = null; renderPlates(); }
    } else if (el.dataset.plate) {
      const [id, k] = splitPlateKey(el.dataset.plate);
      ensureCustom();
      state.shoe.plates = updatePlate(state.shoe.plates, id, { [k]: readControl(el) });
      selectedPlate = id;
      if (k === 'kind' || k === 'faces') renderPlates();
    } else if (el.hasAttribute('data-crit-cap')) {
      state.criteria.cap = readControl(el);
      if (state.criteria.example) state.criteria = { ...state.criteria, example: false, label: 'Criteria for this case' };
    } else if (el.dataset.crit) {
      const [kind, key] = el.dataset.crit.split('.');
      state.criteria.rules[kind][key] = readControl(el);
      if (state.criteria.example) state.criteria = { ...state.criteria, example: false, label: 'Criteria for this case' };
    } else if (el.dataset.case) {
      const [i, key] = el.dataset.case.split('.');
      state.cases[Number(i)][key] = readControl(el);
    } else return;
    update();
  });
  $('[data-role="shoe-limits"]').addEventListener('toggle', renderLimits);
  let standardLoaded = false;
  $('[data-role="shoe-standard"]').addEventListener('toggle', (event) => {
    if (!event.target.open || standardLoaded) return;
    standardLoaded = true;
    // The database and its section load only when asked for (they are not part of the first load).
    import('./shoe-standard.js').then(({ mountStandardPicker }) => mountStandardPicker($('[data-slot="standard"]'), {
      getState: () => state,
      apply: (next) => { remember(); state = next; selectedPlate = null; selected = 0; fillForm(); update(); },
    }));
  });
  let feLoaded = false;
  $('[data-role="shoe-fe"]').addEventListener('toggle', (event) => {
    if (!event.target.open || feLoaded) return;
    feLoaded = true;
    // The shell FE, its worker and the comparison load only when asked for (batch 5c2).
    import('./shoe-fe-panel.js').then(({ mountShoeFePanel }) => { fePanel = mountShoeFePanel($('[data-slot="fe"]'), { getState: () => state, onOver: (say) => { feOver = say; renderFeOver(); } }); });
  });
  $('[data-role="shoe-supports"]').addEventListener('toggle', renderSupports);
  $('[data-spaste="worstFirst"]').addEventListener('change', renderSupports);
  $('[data-role="shoe-sizes"]').addEventListener('toggle', renderSizes);
  $('[data-zpaste="factor"]').addEventListener('change', renderSizes);

  // Selects and checkboxes fire "input" too; the arrangement starter acts on "change".
  host.addEventListener('change', (event) => {
    const el = event.target;
    if (el.dataset.act === 'preset' && el.value) {
      const p = SHOE_PRESETS[el.value];
      remember();
      state.shoe = { ...state.shoe, type: el.value, webLength: p.webLength, gussetLength: p.gussetLength, plateThickness: p.plateThickness, plates: null };
      selectedPlate = null;
      el.value = '';
      fillForm(); update();
    }
  });
  host.addEventListener('click', (event) => {
    const el = event.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'undo') { applyUndo(history.undo(state)); return; }
    if (act === 'openModeller') { store.set(CASE_KEY, normalizeShoeCase(state)); host.ownerDocument.defaultView.location.assign(OPEN_IN_MODELLER_URL); return; }
    if (act === 'pasteMerge' || act === 'pasteReplace') { pasteLoads(act === 'pasteReplace' ? 'REPLACE' : 'MERGE'); return; }
    if (act === 'printReport' || act === 'downloadReport') {
      // The report code loads only when a report is asked for (it is not part of the first load).
      // A new window opens now, inside the click, so a popup blocker allows it; the report is written in when loaded.
      const win = act === 'printReport' ? doc.defaultView.open('', '_blank') : null;
      import('./shoe-report.js').then(({ buildShoeReportHtml }) => {
        const html = buildShoeReportHtml(state, { appVersion: typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '', sizeFactors: $('[data-zpaste="factor"]').checked });
        const name = `${slug(state.title)}-pipe-shoe-report.html`;
        if (act === 'printReport') printHtml(win, html, name); else downloadFile(name, html, 'text/html');
      });
      return;
    }
    if (act === 'printRecord' || act === 'downloadRecord') {
      // R5.3: the validation record (shoe-record.js), loaded when asked for, as the report is.
      const win = act === 'printRecord' ? doc.defaultView.open('', '_blank') : null;
      import('./shoe-record.js').then(({ buildShoeRecordHtml }) => {
        const html = buildShoeRecordHtml(state, { appVersion: typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '' });
        const name = `${slug(state.title)}-pipe-shoe-record.html`;
        if (act === 'printRecord') printHtml(win, html, name); else downloadFile(name, html, 'text/html');
      });
      return;
    }
    if (act === 'supportsPaste') { pasteSupports(); return; }
    if (act === 'sizesPaste') { pasteSizes(); return; }
    if (act === 'sizesClear') { remember(); state.sizes = []; update(); $('[data-role="shoe-sizes-status"]').innerHTML = ''; return; }
    if (act === 'openSize') {
      const size = state.sizes[Number(el.dataset.index)];
      if (!size) return;
      remember();
      state = caseForSize(state, size);
      fillForm(); update();
      const set = sizeSettings(size).map(([label]) => label);
      $('[data-role="shoe-sizes-status"]').innerHTML = `<p class="wrc__ok" data-role="shoe-sizes-opened">Size "${esc(size.label)}": ${esc(set.join(', '))} ${set.length === 1 ? 'is' : 'are'} now the shoe's, with the results above. Undo takes it back.</p>`;
      $('#shoe-results-heading').focus();
      return;
    }
    if (act === 'supportsClear') { remember(); state.supports = []; update(); $('[data-role="shoe-supports-status"]').innerHTML = ''; return; }
    if (act === 'openSupport') {
      const s = state.supports[Number(el.dataset.index)];
      if (!s) return;
      remember();
      state.cases = JSON.parse(JSON.stringify(s.cases));
      selected = 0;
      renderCases(); update();
      $('[data-role="shoe-supports-status"]').innerHTML = `<p class="wrc__ok" data-role="shoe-supports-opened">Support "${esc(s.tag)}": its ${s.cases.length} load case${s.cases.length === 1 ? ' is' : 's are'} now the shoe's load cases, with the results above. Undo takes it back.</p>`;
      $('#shoe-results-heading').focus();
      return;
    }
    if (act === 'redo') { applyUndo(history.redo(state)); return; }
    if (['addCase', 'removeCase', 'rememberCriteria', 'useCriteria', 'exampleCriteria', 'reset', 'addWeb', 'addGusset', 'removePlate'].includes(act)) remember();
    if (act === 'addWeb' || act === 'addGusset') {
      ensureCustom();
      const added = addPlate(state.shoe.plates, act === 'addWeb' ? 'web' : 'gusset');
      state.shoe.plates = added.plates; selectedPlate = added.id;
      renderPlates(); update();
      $(`[data-plate-id="${CSS.escape(added.id)}"]`)?.focus();
      return;
    }
    if (act === 'removePlate') { ensureCustom(); state.shoe.plates = removePlate(state.shoe.plates, el.dataset.id); selectedPlate = null; renderPlates(); update(); return; }
    if (act === 'addCase') { state.cases.push({ name: `Case ${state.cases.length + 1}`, kind: 'SUSTAINED', W: 0, WL: 0, WC: 0, pressure: '' }); renderCases(); update(); }
    if (act === 'removeCase') { state.cases.splice(Number(el.dataset.index), 1); selected = Math.min(selected, state.cases.length - 1); renderCases(); update(); }
    if (act === 'pickCase') { selected = Number(el.dataset.index); $('[data-slot="sketch"]').innerHTML = shoeSketchSvg(state, selected); renderResults(); }
    if (act === 'rememberCriteria') { state.criteria = { ...state.criteria, example: false, label: 'My criteria' }; store.set(CRITERIA_KEY, state.criteria); update(); }
    if (act === 'useCriteria') { const mine = store.get(CRITERIA_KEY); if (mine) { state.criteria = mine; fillForm(); update(); } }
    if (act === 'exampleCriteria') { state.criteria = JSON.parse(JSON.stringify(EXAMPLE_CRITERIA)); fillForm(); update(); }
    if (act === 'reset') { const mine = store.get(CRITERIA_KEY); state = normalizeShoeCase({ ...DEFAULT_SHOE_CASE, ...(mine ? { criteria: mine } : {}) }); selected = 0; fillForm(); update(); }
  });

  // The plan: pick, drag, keys.
  const doc = host.ownerDocument;

  /** The report in a new window, to print (or, if a window cannot open, downloaded). */
  function printHtml(win, html, fallbackName) {
    if (!win) { downloadFile(fallbackName, html, 'text/html'); return; }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  }
  function downloadFile(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = doc.createElement('a');
    a.href = url;
    a.download = name;
    doc.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function focusSize(id) {
    const input = $(`[data-plate="${CSS.escape(id)}.length"]`);
    input?.focus(); input?.select?.();
  }
  host.addEventListener('pointerdown', (event) => {
    const rect = event.target.closest?.('[data-plate-id]');
    if (!rect || event.button !== 0) return;
    event.preventDefault();
    const id = rect.dataset.plateId;
    selectedPlate = id;
    rect.focus();
    let plates;
    try { plates = shoePlates(state.shoe); } catch { return; }
    dragCount += 1;
    drag = { id, startX: event.clientX, startY: event.clientY, startPlates: editablePlates(plates), view: planView(plates, state.pad.on ? state.pad : null), moved: false, key: `drag:${dragCount}` };
    markPicked(id);
  });
  /** Show which plate is picked without redrawing (so a click and a double-click stay on the same element). */
  function markPicked(id) {
    for (const r of $$('[data-plate-id]')) r.classList.toggle('is-selected', r.dataset.plateId === id);
    for (const row of $$('[data-plate-row]')) row.classList.toggle('is-gov', row.dataset.plateRow === id);
  }
  doc.addEventListener('pointermove', onDragMove);
  doc.addEventListener('pointerup', onDragEnd);
  doc.addEventListener('pointercancel', onDragEnd);
  function onDragMove(event) {
    if (!drag) return;
    const svg = $('.shoe__plan');
    if (!svg) return;
    const scale = svg.getBoundingClientRect().width / 320;
    const dx = (event.clientX - drag.startX) / (scale * drag.view.k);
    const dy = -(event.clientY - drag.startY) / (scale * drag.view.k);
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 3) return;
    if (!drag.moved) { remember(drag.key); drag.moved = true; }
    state.shoe.plates = movePlate(drag.startPlates, drag.id, dx, dy, { snap: event.altKey ? 0 : SNAP_MM });
    renderPlates();
    update();
  }
  function onDragEnd(event) {
    if (!drag) return;
    const { moved } = drag;
    if (event.type === 'pointercancel' && moved) state.shoe.plates = drag.startPlates;
    drag = null;
    if (!moved) return; // a click: the plate is picked, nothing to redraw (and a double-click finds it)
    history.seal();
    update();
  }
  host.addEventListener('dblclick', (event) => {
    const rect = event.target.closest?.('[data-plate-id]');
    if (rect) focusSize(rect.dataset.plateId);
    else if (selectedPlate && event.target.closest?.('[data-slot="plan"]')) focusSize(selectedPlate);
  });
  host.addEventListener('keydown', (event) => {
    const mod = event.ctrlKey || event.metaKey;
    if (mod && !event.altKey && (event.key === 'z' || event.key === 'Z') && !event.shiftKey) { event.preventDefault(); applyUndo(history.undo(state)); return; }
    if (mod && !event.altKey && (event.key === 'y' || ((event.key === 'z' || event.key === 'Z') && event.shiftKey))) { event.preventDefault(); applyUndo(history.redo(state)); return; }
    const rect = event.target.closest?.('[data-plate-id]');
    if (!rect) return;
    const id = rect.dataset.plateId;
    const step = event.shiftKey ? 1 : SNAP_MM;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) {
      event.preventDefault();
      remember(`keys:${id}`);
      ensureCustom();
      state.shoe.plates = movePlate(state.shoe.plates, id, ...moves[event.key], { snap: step });
      selectedPlate = id;
      renderPlates(); update();
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      if (shoePlates(state.shoe).length <= 1) return;
      remember(); ensureCustom();
      state.shoe.plates = removePlate(state.shoe.plates, id);
      selectedPlate = null;
      renderPlates(); update();
      $('[data-plate-id]')?.focus();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      focusSize(id);
    }
  });
  // Leaving a field ends its step: typing there again later is a new one.
  host.addEventListener('focusout', () => { if (!redrawing) history.seal(); });

  // Batch 5b: the shoe sent back from the Local modeller is already the saved case; one Undo puts the case back.
  const incoming = store.get(FROM_MODELLER_KEY);
  if (incoming) {
    store.remove(FROM_MODELLER_KEY);
    if (JSON.stringify(normalizeShoeCase(incoming.after)) === JSON.stringify(state)) {
      history.record(normalizeShoeCase(incoming.before));
      history.seal();
      const changes = Array.isArray(incoming.changes) ? incoming.changes : [];
      const shown = changes.slice(0, 8).map((x) => `${esc(x.what)}: ${esc(x.was)} → ${esc(x.now)}`);
      const note = $('[data-slot="modellerNote"]');
      note.hidden = false;
      note.innerHTML = `<p data-role="shoe-from-modeller"><strong>From the Local modeller:</strong> ${changes.length
        ? `${shown.join('; ')}${changes.length > 8 ? `; and ${changes.length - 8} more` : ''}.` : 'the shoe came back unchanged.'} Undo puts the tab back as it was.</p>`;
    }
  }
  fillForm();
  update();

  return Object.freeze({
    getCase: () => normalizeShoeCase(state),
    setCase(c) { remember(); state = normalizeShoeCase(c); selected = 0; selectedPlate = null; fillForm(); update(); },
    getResult: () => result,
    destroy() {
      doc.removeEventListener('pointermove', onDragMove);
      doc.removeEventListener('pointerup', onDragEnd);
      doc.removeEventListener('pointercancel', onDragEnd);
      host.replaceChildren(); host.classList.remove('wrc', 'kit', 'shoe');
    },
  });
}

const slug = (text) => (String(text || 'pipe-shoe').toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '') || 'pipe-shoe').slice(0, 60);
