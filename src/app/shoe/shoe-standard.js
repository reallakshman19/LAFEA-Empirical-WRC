/**
 * The pipe shoe "From the database" section (PR 2 of the workbook's retirement, docs/PIPE-SHOE-DATABASE.md): a
 * standard shoe filled in from the database as the retired workbook set it up (where it is technically right), and
 * the allowables from a material and a temperature.
 *
 * Loaded only when the section is opened (with the database), so the first load does not grow.
 * applyStandardShoe(), standardSizes() and allowablesFrom() are pure; mountStandardPicker() draws the section.
 */
import { SHOE_DB } from './shoe-db.js';
import { allowableStress, npsOfNumber, pipeWall } from '../../data/engineering-db.js';
import { DEFAULT_SHOE_CASE, MAX_SIZES, filledValues, normalizeLoadCase, normalizeShoeCase, normalizeSize } from './shoe-case.js';
import {
  DEFAULT_PLATE, DEFAULT_STAINLESS, SHOE_PLATES, SHOE_TABLES, STAINLESS, STANDARD_TABLE, allowableAt, allowableGrades, classPipeGrade, coldAllowable, hasPlateChoice, isStainless, stainlessNote, standardShoe,
  supportMaterial, tableClasses, tableSizes,
} from './shoe-lookup.js';
import { caseForSize } from './shoe-sizes.js';
import { weldSectionPreset } from './shoe-weld.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const clone = (v) => JSON.parse(JSON.stringify(v));

/** The weld sheet's own section as the shoe's plates; a lone web is welded on both faces. */
export function weldTablePlates({ type, d, b1, b2 }) {
  return weldSectionPreset(type, { d, b1, b2 }).map((p) => ({ ...p, faces: type === 'A' ? 'both' : 'line' }));
}

/**
 * The dropdowns that say the same as a standard shoe's own values: its size, its schedule and temperature, and each material
 * where the engineering database gives the allowable that was filled. One that would give another value stays unchosen, so
 * nothing the shoe was filled with changes. (The shoe tables keep NPS 12 as 323.85 mm; B36.10M rounds it to 323.8.)
 */
export function choicesOfStandard(std) {
  const { fields, choice, grade, support } = std;
  const nps = npsOfNumber(Number(choice.nps)) ?? '';
  const schedule = `B36.10M:${fields.pipe.wall}`;
  const like = (value, answer) => value !== '' && value !== undefined && answer.ok && Math.abs(Number(value) - answer.value) <= 0.006; // the database rounds to 0.01 MPa
  const gives = (g, tempC, value) => like(value, allowableStress(g, tempC));
  const lower = (g) => (g ? [g, g.replace(/TP316\/316L$/u, 'TP316L'), g.replace(/A240 TP316\/316L$/u, 'A240 316L')] : []);
  const pipeGrade = lower(grade).find((g) => gives(g, choice.tempC, fields.materials.Sh) && gives(g, 20, fields.materials.Sc)) ?? '';
  const sameTemp = isBlankText(choice.shoeTempC) || Number(choice.shoeTempC) === Number(choice.tempC); // the dropdown reads at one temperature
  return {
    nps, schedule: nps && pipeWall(nps, schedule).ok ? schedule : '', tempC: choice.tempC, grade: pipeGrade,
    shoeGrade: sameTemp ? lower(support?.grade).find((g) => gives(g, choice.tempC, fields.materials.shoeS)) ?? '' : '',
  };
}
const isBlankText = (v) => String(v ?? '').trim() === '';

/** A label for what was chosen. */
export function standardLabel(choice) {
  const own = choice.shoeTempC === '' || choice.shoeTempC === undefined ? '' : `, shoe at ${choice.shoeTempC} °C`;
  return `${SHOE_TABLES[choice.table]}: NPS ${choice.nps} ${choice.cls}, ${choice.pad ? 'with' : 'without'} pad, ${choice.pressure} bar g, ${choice.tempC} °C${own}${choice.stainless ? `, ${choice.stainless} values` : ''}${choice.plate ? `, ${choice.plate === 'CARBON' ? 'carbon steel' : 'stainless'} plate` : ''}`;
}

const sameCases = (a, b) => JSON.stringify(a.map(normalizeLoadCase)) === JSON.stringify(b.map(normalizeLoadCase));

/**
 * Whether the load cases are the user's own: not the starting example's, and not those a database fill put there
 * (`source.values` has them as they were filled), also with the loads of a standard size opened from the sizes table. One
 * changed, added or removed load case makes them all the user's.
 */
export function ownLoadCases(state) {
  if (sameCases(state.cases, DEFAULT_SHOE_CASE.cases)) return false;
  const was = state.source?.values ?? {};
  if (!Number.isInteger(was.cases)) return true;
  const filled = Array.from({ length: was.cases }, (_, i) => Object.fromEntries(['name', 'kind', 'W', 'WL', 'WC', 'pressure'].map((k) => [k, was[`cases.${i}.${k}`]])));
  const standards = state.sizes.filter((s) => s.source).map((s) => caseForSize({ ...state, cases: filled }, s).cases);
  return ![filled, ...standards].some((cases) => sameCases(state.cases, cases));
}
/** What the database says of its own loads, which is nothing to look at when they are not used. */
const ofTableLoads = (note) => / no .*force; taken as 0/u.test(note);

/**
 * The case with a standard shoe filled in (`std` from standardShoe()). The title, supports and sizes stay; the pipe,
 * pad, pressure, allowables, shoe, criteria and load cases are the database's, and the case remembers where each
 * came from (`source`), so later edits show as changes. With `keepLoads`, load cases of the user's own stay too, and the
 * source then says nothing of the load cases.
 */
export function applyStandardShoe(state, std, { keepLoads = false } = {}) {
  const f = std.fields;
  const kept = keepLoads && ownLoadCases(state);
  const next = clone(state);
  Object.assign(next, clone({ pipe: f.pipe, pad: f.pad, pressure: f.pressure, materials: f.materials, criteria: f.criteria, cases: kept ? state.cases : f.cases }));
  next.shoe = { ...clone(f.shoe), plates: std.weldSection ? weldTablePlates(std.weldSection) : null };
  const filled = normalizeShoeCase({ ...next, source: null, chosen: choicesOfStandard(std) }); // this shoe's choices, not those made before
  const from = (entries) => Object.fromEntries(Object.entries(entries).filter(([path]) => !kept || !/^cases(\.|$)/u.test(path)));
  return normalizeShoeCase({
    ...filled,
    source: { label: standardLabel(std.choice), choice: std.choice, values: from(filledValues(filled)), sources: { ...from(std.sources), ...(kept ? { cases: 'Your own, kept when the shoe was filled in' } : {}) }, notes: kept ? std.notes.filter((n) => !ofTableLoads(n)) : std.notes },
  });
}

/**
 * Every NPS of a table and class as size rows (PR 3): each brings what the database sets by NPS (the pipe, the pad's
 * size, the arrangement or the weld sheet's plates, the mill tolerance, the shoe allowable and the table's loads), so a
 * size row checks exactly as filling that NPS by hand. What does not change with the NPS (the class's allowables, the
 * pressure, the criteria, the load cases' names and kinds, the pad on or off) is the shoe's own.
 * `choice`: { table, cls, pad, pressure, tempC, shoeTempC, stainless, plate, nps } (nps: the size the shoe itself is filled with).
 * With `ownLoads` a row brings no loads: each size is checked with the shoe's own load cases, as filling it by hand would.
 * Returns { sizes, notes }: a size the database cannot set up is left out, with a note.
 */
export function standardSizes(choice, { ownLoads = false } = {}) {
  const sizes = []; const notes = []; const noLoads = [];
  const own = standardShoe(choice);
  for (const nps of tableSizes(choice.table, choice.cls)) {
    const std = standardShoe({ ...choice, nps });
    if (!std.fields || std.problems.length) { notes.push(`NPS ${nps} left out: ${(std.problems ?? [])[0] ?? 'not in the database'}`); continue; }
    const { pipe, pad, shoe, materials, cases } = std.fields;
    if (materials.shoeS === '' && std.support.grade !== own.support?.grade) {
      notes.push(`NPS ${nps} left out: its shoe material (${std.support.grade}) has no allowable at ${std.support.temperatureC} °C, and it is not the shoe's.`);
      continue;
    }
    const size = {
      label: `NPS ${nps}`, outsideDiameter: pipe.outsideDiameter, wall: pipe.wall,
      padWidth: pad.width, padLength: pad.length, padThickness: pad.thickness,
      webLength: shoe.webLength, gussetLength: shoe.gussetLength, plateThickness: shoe.plateThickness,
      height: shoe.height, weldLeg: shoe.weldLeg,
      type: shoe.type, millTolerance: { ...pipe.millTolerance },
      ...(ownLoads ? {} : { W: cases[0].W, WL: cases[0].WL, WC: cases[0].WC }),
      source: `${SHOE_TABLES[choice.table]}, NPS ${nps} ${choice.cls}`,
    };
    if (std.weldSection) size.plates = weldTablePlates(std.weldSection);
    if (materials.shoeS !== '') size.shoeS = materials.shoeS;
    if (!ownLoads && std.notes.some(ofTableLoads)) noLoads.push(nps);
    sizes.push(normalizeSize(size));
  }
  // Not blindly the workbook: a size the table gives no loads for is checked with 0, so its pass is for pressure alone.
  if (noLoads.length) notes.push(`NPS ${noLoads.join(', ')}: the table gives no loads (taken as 0, as the workbook does), so ${noLoads.length === 1 ? 'its pass is' : 'their passes are'} for pressure alone. Put each size's loads in its row to check them.`);
  return { sizes, notes };
}

/**
 * Sc and Sh of a pipe grade and the shoe allowable of a shoe grade, at the design temperature (and the shoe's own
 * temperature, if given); 316/316L by the stainless choice.
 * Returns { materials, sources, notes } with only the values it could find.
 */
export function allowablesFrom({ grade, tempC, shoeGrade, shoeTempC = '', stainless = DEFAULT_STAINLESS }) {
  const materials = {}; const sources = {}; const notes = [];
  const T = Number(tempC);
  if (String(tempC).trim() === '' || !Number.isFinite(T)) return { materials, sources, notes: ['Give the design temperature (°C).'] };
  const sc = coldAllowable(grade, stainless);
  if (sc.ok) { materials.Sc = sc.MPa; sources['materials.Sc'] = sc.source; } else notes.push(sc.problem);
  const sh = allowableAt(grade, T, stainless);
  if (sh.ok) { materials.Sh = sh.MPa; sources['materials.Sh'] = sh.source; } else notes.push(`Type Sh: ${sh.problem}`);
  const ownShoe = String(shoeTempC).trim() !== '' && Number.isFinite(Number(shoeTempC));
  const s = allowableAt(shoeGrade, ownShoe ? Number(shoeTempC) : T, stainless);
  if (s.ok) { materials.shoeS = s.MPa; sources['materials.shoeS'] = `support material ${s.source}, ${ownShoe ? 'the shoe temperature you set' : 'the design temperature'} (D4)`; } else notes.push(`Shoe allowable: ${s.problem}`);
  if (isStainless(grade) || isStainless(shoeGrade)) notes.push(stainlessNote(stainless));
  return { materials, sources, notes };
}

/** The case with the allowables put in; its source (if any) records them, so later edits show as changes. */
export function applyAllowables(state, found, label) {
  const next = normalizeShoeCase({ ...clone(state), materials: { ...state.materials, ...found.materials }, chosen: { ...state.chosen, grade: '', shoeGrade: '' } });
  const values = { ...(state.source?.values ?? {}) };
  for (const k of Object.keys(found.materials)) values[`materials.${k}`] = next.materials[k];
  next.source = {
    label: state.source ? state.source.label : label,
    choice: state.source?.choice ?? {},
    values,
    sources: { ...(state.source?.sources ?? {}), ...found.sources },
    notes: [...(state.source?.notes ?? []).filter((n) => !/^Type Sh|^Shoe allowable|^Type the shoe allowable|^Stainless: /u.test(n)), ...found.notes],
  };
  return normalizeShoeCase(next);
}

const options = (list, selected) => list.map((v) => `<option value="${esc(v)}"${String(v) === String(selected) ? ' selected' : ''}>${esc(v)}</option>`).join('');

/**
 * Draws the section into `slot`. `api`: getState() → the case; apply(next, message) puts a new case in as one undo
 * step and redraws.
 */
export function mountStandardPicker(slot, api) {
  const prev = api.getState().source?.choice ?? {};
  const ui = {
    table: prev.table in SHOE_TABLES ? prev.table : STANDARD_TABLE,
    cls: prev.cls ?? 'CS',
    nps: prev.nps ?? 10,
    pad: prev.pad ?? true,
    pressure: prev.pressure ?? '',
    tempC: prev.tempC ?? '',
    shoeTempC: prev.shoeTempC ?? '',
    stainless: prev.stainless in STAINLESS ? prev.stainless : DEFAULT_STAINLESS,
    plate: prev.plate in SHOE_PLATES ? prev.plate : DEFAULT_PLATE,
    keepLoads: true,
  };
  const allGrades = allowableGrades();

  function draw(message = '') {
    const classes = tableClasses(ui.table);
    if (!classes.includes(ui.cls)) ui.cls = classes[0];
    const sizes = tableSizes(ui.table, ui.cls);
    if (!sizes.includes(Number(ui.nps))) ui.nps = sizes.includes(10) ? 10 : sizes[0];
    const pipeGrade = ui.table === 'weld' ? SHOE_DB.weldClassGrade[ui.cls] : classPipeGrade(ui.cls);
    const T = Number(ui.tempC);
    const shoeT = String(ui.shoeTempC).trim() === '' ? T : Number(ui.shoeTempC);
    const shoeGrade = supportMaterial(ui.cls, Number(ui.nps), Number.isFinite(shoeT) ? shoeT : undefined, ui.plate).grade;
    const stainless = isStainless(ui.grade ?? pipeGrade) || isStainless(ui.shoeGrade ?? shoeGrade);
    slot.innerHTML = `
      <p class="wrc__fieldhelp">The retired shoe workbook's tables and rules (where they are technically right): the pipe, pad,
        shoe, allowables, the workbook's criteria and its five load cases with the table's loads. Load cases you have changed are kept, while the box above the buttons is ticked. One undo takes it back.</p>
      <p class="wrc__fieldhelp" data-role="shoe-table-help">The weld table is the standard shoe, for the pipe and the weld. It has CS and SS,
        NPS ${tableSizes(STANDARD_TABLE, 'CS')[0]} and up; other classes and smaller sizes are only in the older table. The tables' loads are not your
        line's: put your own in the load cases.</p>
      <div class="wrc__units shoe__std">
        <label>Table <select data-std="table">${Object.entries(SHOE_TABLES).map(([k, l]) => `<option value="${k}"${k === ui.table ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label>Class <select data-std="cls">${options(classes, ui.cls)}</select></label>
        <label>NPS <select data-std="nps">${options(sizes, ui.nps)}</select></label>
        <label><input type="checkbox" data-std="pad"${ui.pad ? ' checked' : ''}> Pad</label>
        <label>Design pressure, bar g <input data-std="pressure" type="number" step="any" inputmode="decimal" value="${esc(ui.pressure)}"></label>
        <label>Design temperature, °C <input data-std="tempC" type="number" step="any" inputmode="decimal" value="${esc(ui.tempC)}"></label>
        <label>Shoe temperature, °C <input data-std="shoeTempC" type="number" step="any" inputmode="decimal" value="${esc(ui.shoeTempC)}" placeholder="design"></label>
      </div>
      <div class="wrc__units shoe__std" data-role="shoe-stainless"${stainless ? '' : ' hidden'}>
        <label>Stainless values <select data-std="stainless">${Object.entries(STAINLESS).map(([k, l]) => `<option value="${k}"${k === ui.stainless ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        ${hasPlateChoice(ui.cls) ? `<label>Shoe plate <select data-std="plate">${Object.entries(SHOE_PLATES).map(([k, l]) => `<option value="${k}"${k === ui.plate ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}
      </div>
      <p class="wrc__fieldhelp">Shoe temperature: blank checks the shoe and its weld at the design temperature (the fillet sits on the pipe). Set a lower one only where you can justify it.</p>
      <label class="wrc__helptoggle"><input type="checkbox" data-std="keepLoads"${ui.keepLoads ? ' checked' : ''}> Keep the load cases I typed</label>
      <div class="shoe__actions"><button type="button" data-std-act="fill">Fill the whole shoe</button>
        <button type="button" data-std-act="sizes">Fill the whole shoe and every standard size</button></div>
      <div class="wrc__units shoe__std">
        <label>Pipe grade <select data-std="grade">${options(allGrades, ui.grade ?? pipeGrade)}</select></label>
        <label>Shoe grade <select data-std="shoeGrade">${options(allGrades, ui.shoeGrade ?? shoeGrade)}</select></label>
      </div>
      <div class="shoe__actions"><button type="button" data-std-act="allowables">Fill only Sc, Sh and the shoe allowable</button></div>
      <div data-std="status" aria-live="polite">${message}</div>`;
  }

  const readUi = () => {
    for (const el of slot.querySelectorAll('[data-std]')) {
      const k = el.dataset.std;
      if (k === 'status') continue;
      ui[k] = el.type === 'checkbox' ? el.checked : el.value;
    }
  };
  slot.addEventListener('change', (event) => {
    const k = event.target.dataset.std;
    if (!k) return;
    readUi();
    if (k === 'table' || k === 'cls' || k === 'nps') { delete ui.grade; delete ui.shoeGrade; draw(); }
    if (k === 'plate') { delete ui.shoeGrade; draw(); }
    if (k === 'tempC' || k === 'shoeTempC') {
      // No redraw here: a typed temperature commits as focus moves, often onto a button, which must still get its click.
      const T = Number(String(ui.shoeTempC).trim() === '' ? ui.tempC : ui.shoeTempC);
      const grade = supportMaterial(ui.cls, Number(ui.nps), Number.isFinite(T) ? T : undefined, ui.plate).grade;
      const select = slot.querySelector('[data-std="shoeGrade"]');
      if (select && select.dataset.chosen !== 'yes') { select.value = grade; ui.shoeGrade = grade; }
    }
    if (k === 'shoeGrade') event.target.dataset.chosen = 'yes';
    const choice = slot.querySelector('[data-role="shoe-stainless"]');
    if (choice) choice.hidden = !['grade', 'shoeGrade'].some((g) => isStainless(slot.querySelector(`[data-std="${g}"]`)?.value));
  });
  slot.addEventListener('click', (event) => {
    const act = event.target.closest('[data-std-act]')?.dataset.stdAct;
    if (!act) return;
    readUi();
    if (act === 'fill') {
      const std = standardShoe({ table: ui.table, cls: ui.cls, nps: Number(ui.nps), pad: ui.pad === true, pressure: ui.pressure, tempC: ui.tempC, shoeTempC: ui.shoeTempC, stainless: ui.stainless, plate: ui.plate });
      if (!std.fields) { draw(problemsHtml(std.problems)); return; }
      if (std.problems.length) { draw(problemsHtml(std.problems)); return; }
      const kept = ui.keepLoads && ownLoadCases(api.getState());
      const next = applyStandardShoe(api.getState(), std, { keepLoads: ui.keepLoads });
      api.apply(next);
      const { notes } = next.source;
      draw(`<p class="wrc__ok" data-role="shoe-standard-done">Filled from the database: ${esc(standardLabel(std.choice))}.${keptWords(kept, next)}${notes.length ? ' Look at:' : ''}</p>${notesHtml(notes)}`);
    }
    if (act === 'sizes') {
      const choice = { table: ui.table, cls: ui.cls, nps: Number(ui.nps), pad: ui.pad === true, pressure: ui.pressure, tempC: ui.tempC, shoeTempC: ui.shoeTempC, stainless: ui.stainless, plate: ui.plate };
      const std = standardShoe(choice);
      if (!std.fields || std.problems.length) { draw(problemsHtml(std.problems)); return; }
      const kept = ui.keepLoads && ownLoadCases(api.getState());
      const all = standardSizes(choice, { ownLoads: kept });
      const next = applyStandardShoe(api.getState(), std, { keepLoads: ui.keepLoads });
      const { notes } = next.source;
      next.sizes = all.sizes.slice(0, MAX_SIZES);
      api.apply(next);
      draw(`<p class="wrc__ok" data-role="shoe-standard-done">Filled from the database: ${esc(standardLabel(std.choice))}, and ${next.sizes.length} standard sizes in "Every pipe size" below${kept ? ', each checked with your load cases' : ''}.${keptWords(kept, next)}${notes.length || all.notes.length ? ' Look at:' : ''}</p>${notesHtml([...notes, ...all.notes])}`);
    }
    if (act === 'allowables') {
      const found = allowablesFrom({ grade: ui.grade, tempC: ui.tempC, shoeGrade: ui.shoeGrade, shoeTempC: ui.shoeTempC, stainless: ui.stainless });
      if (!Object.keys(found.materials).length) { draw(problemsHtml(found.notes)); return; }
      api.apply(applyAllowables(api.getState(), found, `Allowables: ${ui.grade} and ${ui.shoeGrade} at ${ui.tempC} °C`));
      draw(`<p class="wrc__ok" data-role="shoe-standard-done">Allowables filled: ${Object.keys(found.materials).join(', ')}.</p>${notesHtml(found.notes)}`);
    }
  });
  draw();
}

const keptWords = (kept, { cases }) => (kept ? ` Your ${cases.length === 1 ? 'load case is' : `${cases.length} load cases are`} kept.` : '');
const problemsHtml = (list) => `<ul class="shoe__problems" data-role="shoe-standard-problems">${list.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`;
const notesHtml = (list) => (list.length ? `<ul class="shoe__notes" data-role="shoe-standard-notes">${list.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '');
