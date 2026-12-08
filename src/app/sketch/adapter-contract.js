/**
 * Modelling tool spec, core step C2: the contract every drawing adapter passes. Pure: no DOM, no engine.
 *
 * An adapter turns one engine's model into scenes (scene.js) and is the only way an edit on the drawing reaches
 * that engine (INV-3). It is a plain object:
 *
 *   {
 *     id: 'wrc-vessel',                     // unique
 *     views: ['side', 'end'],               // the drawings it makes
 *     readOnly: false,                      // true for the FE layer: then no commit, no move, no field items
 *     fields: { [field]: { name, kind: 'length' | 'angle' | 'count' | 'choice', optional?, min?, max?, choices? } },
 *     scene(model, view, { units }) → Scene | null,   // pure; null when there is nothing to draw yet
 *     value(model, field, units) → string,  // what the number box shows, in display units
 *     commit(field, text) → void,           // the ONLY writer: the engine's form box and its input event
 *     selected(model, selectId) → model,    // pure: the same inputs with another thing selected
 *     move(selectId, x, y) → void,          // optional; step K6
 *     snapshot(model) → string,             // the inputs for undo: no selection, no view state
 *   }
 *
 * checkAdapter(adapter, fixtures) runs every rule on every fixture model, in every view, in SI and in US, and
 * returns the problems as sentences (empty when the adapter keeps the contract). `fixtures` is a list of
 * { name, model }. The rules (criteria C2-AC1 … C2-AC8):
 *  1. every scene passes validateScene;
 *  2. every field drawn is one the adapter lists, and every field it lists is drawn in at least one fixture;
 *  3. value() of every field drawn parses as a number, or is empty only when the field is optional;
 *  4. scene() does not change the model;
 *  5. scene() is deterministic: two calls give the same scene and the same SVG;
 *  6. a read-only adapter has no commit and no move, and its scenes no field or move items; any other has commit;
 *  7. snapshot() ignores the selection: selecting anything the scene can select leaves it the same;
 *  8. the printed drawing carries no field, no select hook and no CSS variable.
 */
import { renderScene } from './render-svg.js';
import { validateScene, walkItems } from './scene.js';

export const FIELD_KINDS = Object.freeze(['length', 'angle', 'count', 'choice']);
export const UNITS = Object.freeze(['SI', 'US']);

const json = (v) => JSON.stringify(v);

/** The adapter's own shape: id, views, fields, and the functions it must have. */
function shapeProblems(a) {
  const problems = [];
  if (typeof a?.id !== 'string' || !a.id) problems.push('the adapter has no id');
  const name = a?.id || '(adapter)';
  if (!Array.isArray(a?.views) || !a.views.length) problems.push(`${name}: no views`);
  if (!a?.fields || typeof a.fields !== 'object') problems.push(`${name}: no field list`);
  for (const [field, def] of Object.entries(a?.fields ?? {})) {
    if (typeof def?.name !== 'string' || !def.name) problems.push(`${name}: field ${field} has no name`);
    if (!FIELD_KINDS.includes(def?.kind)) problems.push(`${name}: field ${field} has an unknown kind ${json(def?.kind)}`);
    for (const k of ['min', 'max']) if (def?.[k] !== undefined && !Number.isFinite(def[k])) problems.push(`${name}: field ${field} ${k} is not a number`);
    if (def?.kind === 'choice' && !(Array.isArray(def.choices) && def.choices.length)) problems.push(`${name}: field ${field} is a choice with no choices`);
  }
  for (const fn of ['scene', 'value', 'snapshot']) if (typeof a?.[fn] !== 'function') problems.push(`${name}: no ${fn}()`);
  if (a?.readOnly) {
    if (a.commit !== undefined) problems.push(`${name}: read-only, but has commit`);
    if (a.move !== undefined) problems.push(`${name}: read-only, but has move`);
  } else if (typeof a?.commit !== 'function') {
    problems.push(`${name}: can be edited, but has no commit()`);
  }
  return problems;
}

export function checkAdapter(adapter, fixtures = []) {
  const problems = shapeProblems(adapter);
  if (problems.length) return problems;
  const a = adapter;
  if (!fixtures.length) return [`${a.id}: no fixtures`];
  const drawnAnywhere = new Set();
  let drawn = 0;
  for (const { name: fixture, model } of fixtures) {
    for (const units of UNITS) {
      for (const view of a.views) {
        const at = `${a.id} ${fixture} ${view} ${units}`;
        const before = json(model);
        const scene = a.scene(model, view, { units });
        // 4. The model is not changed.
        if (json(model) !== before) problems.push(`${at}: scene() changed the model`);
        if (scene === null) continue;
        drawn += 1;
        // 1. A valid scene.
        for (const p of validateScene(scene)) problems.push(`${at}: ${p}`);
        // 5. Deterministic.
        const again = a.scene(model, view, { units });
        if (json(again) !== json(scene)) problems.push(`${at}: scene() gave a different scene the second time`);
        else if (renderScene(again, { interactive: true }) !== renderScene(scene, { interactive: true })) problems.push(`${at}: the same scene drew differently`);
        const items = walkItems(scene.items);
        // 2. Fields drawn are listed; 3. their values parse; 6. none in a read-only scene.
        for (const item of items) {
          const fields = [...(item.field ? [item.field] : []), ...(item.move?.fields ?? [])];
          if (a.readOnly && (item.field || item.move)) problems.push(`${at}: ${item.id} edits ${fields.join(', ')}, but the adapter is read-only`);
          for (const field of fields) {
            drawnAnywhere.add(field);
            const def = a.fields[field];
            if (!def) { problems.push(`${at}: ${item.id} edits ${field}, which the adapter does not list`); continue; }
            const shown = a.value(model, field, units);
            if (typeof shown !== 'string') problems.push(`${at}: value(${field}) is not text`);
            else if (shown === '') { if (!def.optional) problems.push(`${at}: value(${field}) is empty, but the field is needed`); }
            else if (!Number.isFinite(Number(shown))) problems.push(`${at}: value(${field}) is ${json(shown)}, not a number`);
          }
        }
        // 7. The snapshot ignores the selection.
        const selects = items.filter((i) => i.select !== undefined).map((i) => i.select);
        if (selects.length && typeof a.selected !== 'function') problems.push(`${at}: the scene selects, but the adapter has no selected()`);
        else {
          const snap = a.snapshot(model);
          if (typeof snap !== 'string') problems.push(`${at}: snapshot() is not text`);
          for (const id of selects) {
            if (a.snapshot(a.selected(model, id)) !== snap) problems.push(`${at}: selecting ${json(id)} changes the snapshot`);
          }
        }
        // 8. Print.
        const print = renderScene(scene, { theme: 'print', interactive: true });
        const hook = scene.selectAttribute ?? 'data-select';
        if (/data-field=/u.test(print)) problems.push(`${at}: the printed drawing has an editable field`);
        if (print.includes(`${hook}=`) || /vsketch__att|vsketch__edit|tabindex/u.test(print)) problems.push(`${at}: the printed drawing has a select hook`);
        if (/var\(--/u.test(print)) problems.push(`${at}: the printed drawing has a CSS variable`);
      }
    }
  }
  if (!drawn) problems.push(`${a.id}: no fixture draws anything`);
  // 2. Every listed field is drawn somewhere (a read-only adapter lists none it draws).
  for (const field of Object.keys(a.fields)) {
    if (!drawnAnywhere.has(field)) problems.push(`${a.id}: field ${field} is listed but no fixture draws it`);
  }
  return problems;
}
