/**
 * Decision 25, batch 3a: the pipe-shoe calculator (Empirical tab, "Pipe shoe" sub-tab).
 *
 * A form for one shoe case (shoe-case.js), its plan view, and the results of every load case: Kellogg local stress
 * at the shoe and the pad's edge, the weld and the shoe's own section, and WRC 537 as a second opinion. The case is
 * kept in this browser and saved in the project file (its `shoe` section). The criteria set can be remembered in this
 * browser as "my criteria" and used for any new case. Lengths mm, loads kN, pressure bar(g), stresses MPa.
 */
import './shoe.css';
import {
  CASE_KINDS, DEFAULT_SHOE_CASE, EXAMPLE_CRITERIA, SHOE_PRESETS, normalizeShoeCase, runShoeCase, shoePlates,
} from './shoe-case.js';
import { plateRectangles } from './shoe-weld.js';

const CASE_KEY = 'lafea-emp-app/pipe-shoe/case';
const CRITERIA_KEY = 'lafea-emp-app/pipe-shoe/my-criteria';
export const KELLOGG_LABEL = 'Kellogg line-load method, as the owner\'s workbook applies it (matches it on every benchmark; the source pages are not yet checked)';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const verdict = (ratio) => `<span class="${ratio <= 1 ? 'wrc__ok' : 'wrc__bad'}">${fmt(ratio, 2)} ${ratio <= 1 ? 'pass' : 'FAIL'}</span>`;
const store = {
  get(key) { try { const v = globalThis.localStorage?.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(key, value) { try { globalThis.localStorage?.setItem(key, JSON.stringify(value)); } catch { /* storage optional */ } },
};

/** The form's fields: [path, label, unit, help]. */
const FIELDS = Object.freeze({
  pipe: [
    ['pipe.outsideDiameter', 'Outside diameter', 'mm'],
    ['pipe.wall', 'Wall (nominal)', 'mm'],
    ['pipe.corrosionAllowance', 'Corrosion allowance', 'mm'],
    ['pipe.millTolerance.value', 'Mill tolerance', 'unit:pipe.millTolerance.unit'],
  ],
  pad: [
    ['pad.width', 'Width (around the pipe)', 'mm'],
    ['pad.length', 'Length (along the pipe)', 'mm'],
    ['pad.thickness', 'Thickness (nominal)', 'mm'],
    ['pad.millTolerance.value', 'Mill tolerance', 'unit:pad.millTolerance.unit'],
  ],
  design: [
    ['pressure', 'Design pressure', 'bar g'],
    ['materials.Sc', 'Sc, pipe cold allowable', 'MPa'],
    ['materials.Sh', 'Sh, pipe hot allowable', 'MPa'],
    ['materials.shoeS', 'Shoe material hot allowable', 'MPa'],
  ],
  shoe: [
    ['shoe.webLength', 'Web length L1 (along the pipe)', 'mm'],
    ['shoe.gussetLength', 'Gusset length L2 (around the pipe)', 'mm'],
    ['shoe.plateThickness', 'Plate thickness', 'mm'],
    ['shoe.height', 'Height to the load line', 'mm'],
    ['shoe.weldLeg', 'Fillet weld leg', 'mm'],
  ],
});

const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], obj)[last] = value;
}

function fieldHtml([path, label, unit]) {
  const unitHtml = unit.startsWith('unit:')
    ? `<select data-sk="${unit.slice(5)}" aria-label="${esc(label)} unit"><option value="%">%</option><option value="mm">mm</option></select>`
    : `<em>${esc(unit)}</em>`;
  return `<label class="wrc__row${unit.startsWith('unit:') ? ' shoe__row--unit' : ''}"><span>${esc(label)}</span><input data-sk="${path}" type="number" step="any" inputmode="decimal">${unitHtml}</label>`;
}

/** The shoe's plates seen from above: x along the pipe, y around it, scaled into a 320 × 160 box. */
export function planSvg(plates, pad) {
  const rects = plateRectangles(plates);
  const xs = rects.flatMap((r) => [r.x0, r.x1]);
  const ys = rects.flatMap((r) => [r.y0, r.y1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const spanX = Math.max(Math.max(...xs) - Math.min(...xs), pad ? Number(pad.length) : 0, 1);
  const spanY = Math.max(Math.max(...ys) - Math.min(...ys), pad ? Number(pad.width) : 0, 1);
  const k = Math.min(300 / spanX, 140 / spanY);
  const X = (x) => 160 + (x - cx) * k;
  const Y = (y) => 80 - (y - cy) * k;
  const padRect = pad ? `<rect class="shoe__pad" x="${X(cx - pad.length / 2)}" y="${Y(cy + pad.width / 2)}" width="${pad.length * k}" height="${pad.width * k}"/>` : '';
  const plateRects = rects.map((r, i) => `<rect class="shoe__plate shoe__plate--${plates[i].kind}" x="${X(r.x0)}" y="${Y(r.y1)}" width="${(r.x1 - r.x0) * k}" height="${(r.y1 - r.y0) * k}"><title>${esc(plates[i].kind === 'web' ? 'Web' : 'Gusset')} ${i + 1}: ${fmt(plates[i].length, 0)} × ${fmt(plates[i].thickness, 1)} mm</title></rect>`).join('');
  return `<svg class="shoe__plan" viewBox="0 0 320 170" role="img" aria-label="Plan of the shoe: ${rects.length} plates${pad ? ' on a pad' : ''}. Along the pipe is left to right.">
    ${padRect}${plateRects}
    <text x="4" y="166" class="shoe__axis">along the pipe →</text></svg>`;
}

export function mountShoeCalculator(host) {
  let state = normalizeShoeCase(store.get(CASE_KEY) ?? (store.get(CRITERIA_KEY) ? { ...DEFAULT_SHOE_CASE, criteria: store.get(CRITERIA_KEY) } : DEFAULT_SHOE_CASE));
  let result = null;
  let selected = 0;

  host.classList.add('wrc', 'shoe');
  host.innerHTML = `
    <h1 class="ui-sr-only">Pipe shoe: local stress and weld check</h1>
    <div class="wrc__bar">
      <label class="wrc__title">Title <input data-sk="title" type="text" maxlength="120"></label>
      <label>Start from <select data-act="preset" aria-describedby="shoe-help-preset"><option value="">An arrangement…</option>
        ${Object.entries(SHOE_PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('')}</select></label>
      <span class="ui-sr-only" id="shoe-help-preset">Sets the arrangement and generic plate sizes. The pipe, pad, allowables and loads are kept.</span>
      <span class="wrc__spacer"></span>
      <button type="button" data-act="reset">New shoe case</button>
    </div>
    <div class="wrc__body">
      <form class="wrc__inputs" autocomplete="off" novalidate aria-label="Shoe inputs">
        <fieldset class="wrc__group"><legend>Pipe</legend>${FIELDS.pipe.map(fieldHtml).join('')}</fieldset>
        <fieldset class="wrc__group"><legend>Pad</legend>
          <label class="wrc__helptoggle"><input type="checkbox" data-sk="pad.on"> The shoe sits on a pad</label>
          <div data-role="pad-fields">${FIELDS.pad.map(fieldHtml).join('')}</div>
          <p class="wrc__fieldhelp">The pad wraps the pipe under the shoe. Kellogg is checked at the shoe (pipe plus pad) and at the pad's edge (pipe alone).</p>
        </fieldset>
        <fieldset class="wrc__group"><legend>Pressure and allowables</legend>${FIELDS.design.map(fieldHtml).join('')}
          <p class="wrc__fieldhelp">Sc and Sh set each load case's allowable through the criteria below. The shoe material's allowable checks the weld and the shoe's own section.</p>
        </fieldset>
        <fieldset class="wrc__group"><legend>Shoe</legend>
          <label class="wrc__row"><span>Arrangement</span><select data-sk="shoe.type">${Object.entries(SHOE_PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('')}</select></label>
          ${FIELDS.shoe.map(fieldHtml).join('')}
          <div data-slot="plan"></div>
          <p class="wrc__fieldhelp">Webs run along the pipe, gussets around it. Each plate's weld counts as one line (Kellogg) and its fillet runs all round the plates (weld check).</p>
        </fieldset>
        <fieldset class="wrc__group" data-role="criteria"><legend>Criteria: the allowable for each kind of load case</legend>
          <p class="wrc__fieldhelp" data-slot="criteriaNote"></p>
          <table class="wrc__table shoe__criteria"><thead><tr><th>Kind</th><th>a (× Sc)</th><th>b (× Sh)</th><th>Allowable, MPa</th></tr></thead>
            <tbody>${Object.entries(CASE_KINDS).map(([k, label]) => `<tr><td>${esc(label)}</td>
              <td><input data-crit="${k}.a" type="number" step="any" inputmode="decimal" aria-label="${esc(label)}: a"></td>
              <td><input data-crit="${k}.b" type="number" step="any" inputmode="decimal" aria-label="${esc(label)}: b"></td>
              <td data-crit-allow="${k}"></td></tr>`).join('')}</tbody></table>
          <div class="shoe__actions">
            <button type="button" data-act="rememberCriteria">Remember as my criteria</button>
            <button type="button" data-act="useCriteria">Use my criteria</button>
            <button type="button" data-act="exampleCriteria">Use the example</button>
          </div>
        </fieldset>
        <fieldset class="wrc__group"><legend>Load cases at the shoe (kN)</legend>
          <div class="shoe__cases" data-slot="cases"></div>
          <div class="shoe__actions"><button type="button" data-act="addCase">Add a load case</button></div>
          <p class="wrc__fieldhelp">W pushes the shoe into the pipe. WL is the axial (stop) load and WC the lateral (guide) load, both at the load line: their moments at the pipe are WL × height and WC × height. Pressure: blank uses the design pressure.</p>
        </fieldset>
      </form>
      <section class="wrc__results" aria-labelledby="shoe-results-heading">
        <h2 class="wrc__h" id="shoe-results-heading" tabindex="-1">Results</h2>
        <div data-slot="summary" aria-live="polite"></div>
        <div data-slot="detail"></div>
      </section>
    </div>`;

  const $ = (sel) => host.querySelector(sel);
  const $$ = (sel) => [...host.querySelectorAll(sel)];

  function fillForm() {
    for (const el of $$('[data-sk]')) {
      const v = getPath(state, el.dataset.sk);
      if (el.type === 'checkbox') el.checked = v === true;
      else el.value = v ?? '';
    }
    for (const el of $$('[data-crit]')) {
      const [kind, key] = el.dataset.crit.split('.');
      el.value = state.criteria.rules[kind][key];
    }
    renderCases();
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

  function readValue(el) {
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'number') return el.value === '' ? '' : Number(el.value);
    return el.value;
  }

  function update() {
    state = normalizeShoeCase(state);
    store.set(CASE_KEY, state);
    $('[data-role="pad-fields"]').hidden = !state.pad.on;
    for (const kind of Object.keys(CASE_KINDS)) {
      const r = state.criteria.rules[kind];
      $(`[data-crit-allow="${kind}"]`).textContent = fmt(Number(r.a) * Number(state.materials.Sc) + Number(r.b) * Number(state.materials.Sh), 1);
    }
    $('[data-slot="criteriaNote"]').innerHTML = state.criteria.example
      ? '<strong class="wrc__bad">Example, set your own.</strong> These multipliers are a starting point, not a design basis: enter your project\'s criteria, then "Remember as my criteria" to use them for every new case.'
      : `${esc(state.criteria.label)}. Allowable = a × Sc + b × Sh.`;
    let plates = null;
    try { plates = shoePlates(state.shoe); } catch { plates = null; }
    try { $('[data-slot="plan"]').innerHTML = plates ? planSvg(plates, state.pad.on ? state.pad : null) : ''; } catch { $('[data-slot="plan"]').innerHTML = ''; }
    result = runShoeCase(state);
    renderResults();
  }

  function renderResults() {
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
  }

  function caseDetailHtml(c) {
    const k = c.kellogg;
    const kellogg = k.ok ? `<table class="wrc__table" data-role="shoe-kellogg"><thead><tr><th>Place</th><th>t, mm</th><th>fL</th><th>fC</th><th>fA</th><th>SL, MPa</th><th>SC, MPa</th><th>SL ratio</th><th>SC ratio</th></tr></thead><tbody>
      ${k.places.map((p) => `<tr data-place="${p.id}"><td>${esc(p.label)}</td><td>${fmt(p.t, 2)}</td><td>${fmt(p.lineLoads.fL, 1)}</td><td>${fmt(p.lineLoads.fC, 1)}</td><td>${fmt(p.lineLoads.fA, 1)}</td>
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
      <h4 class="shoe__h">Weld and shoe section</h4>${weld}
      <h4 class="shoe__h">WRC 537 <small>second opinion, never a replacement</small></h4>${wrc}`;
  }

  host.addEventListener('input', (event) => {
    const el = event.target;
    if (el.dataset.sk) setPath(state, el.dataset.sk, readValue(el));
    else if (el.dataset.crit) {
      const [kind, key] = el.dataset.crit.split('.');
      state.criteria.rules[kind][key] = readValue(el);
      if (state.criteria.example) state.criteria = { ...state.criteria, example: false, label: 'Criteria for this case' };
    } else if (el.dataset.case) {
      const [i, key] = el.dataset.case.split('.');
      state.cases[Number(i)][key] = readValue(el);
    } else return;
    update();
  });
  // Selects and checkboxes fire "input" too; the arrangement starter acts on "change".
  host.addEventListener('change', (event) => {
    const el = event.target;
    if (el.dataset.act === 'preset' && el.value) {
      const p = SHOE_PRESETS[el.value];
      state.shoe = { ...state.shoe, type: el.value, webLength: p.webLength, gussetLength: p.gussetLength, plateThickness: p.plateThickness };
      el.value = '';
      fillForm(); update();
    }
  });
  host.addEventListener('click', (event) => {
    const el = event.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'addCase') { state.cases.push({ name: `Case ${state.cases.length + 1}`, kind: 'SUSTAINED', W: 0, WL: 0, WC: 0, pressure: '' }); renderCases(); update(); }
    if (act === 'removeCase') { state.cases.splice(Number(el.dataset.index), 1); selected = Math.min(selected, state.cases.length - 1); renderCases(); update(); }
    if (act === 'pickCase') { selected = Number(el.dataset.index); renderResults(); }
    if (act === 'rememberCriteria') { state.criteria = { ...state.criteria, example: false, label: 'My criteria' }; store.set(CRITERIA_KEY, state.criteria); update(); }
    if (act === 'useCriteria') { const mine = store.get(CRITERIA_KEY); if (mine) { state.criteria = mine; fillForm(); update(); } }
    if (act === 'exampleCriteria') { state.criteria = JSON.parse(JSON.stringify(EXAMPLE_CRITERIA)); fillForm(); update(); }
    if (act === 'reset') { const mine = store.get(CRITERIA_KEY); state = normalizeShoeCase({ ...DEFAULT_SHOE_CASE, ...(mine ? { criteria: mine } : {}) }); selected = 0; fillForm(); update(); }
  });

  fillForm();
  update();

  return Object.freeze({
    getCase: () => normalizeShoeCase(state),
    setCase(c) { state = normalizeShoeCase(c); selected = 0; fillForm(); update(); },
    getResult: () => result,
    destroy() { host.replaceChildren(); host.classList.remove('wrc', 'shoe'); },
  });
}
