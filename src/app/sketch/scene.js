/**
 * Modelling tool spec, core step C1: the scene, what every sketch is made of before it becomes SVG.
 *
 * An adapter (the WRC vessel sketch now; the LAFEA plate from K3) turns its engine's model into a scene; the
 * shared renderer (render-svg.js) turns the scene into SVG, and hit.js finds what is under the pointer. The scene
 * carries no colour and no theme: `style` names palette keys (svg-kit.js PALETTES), so the screen and the printed
 * report draw the same scene. Pure: no DOM, and nothing here reads an engine.
 *
 * A scene is { view, width, height, title, label, selectAttribute?, items }:
 * - view: the drawing's name ('side', 'end'); width and height in drawing pixels;
 * - title: the caption in the corner; label: one sentence for screen readers;
 * - selectAttribute: the attribute a selectable group carries on screen (default 'data-select');
 * - items: drawn in order, so a later item is on top.
 *
 * Every item has an `id` (unique in the scene), a `kind`, its geometry in drawing pixels, a `layer` (top-level
 * items; a group's children take the group's), and optionally:
 * - style: { stroke, fill, width, dash, fillOpacity, fillRule }; stroke and fill are palette keys or 'none';
 * - field: the form key the item edits (dimension, angle, text and glyph only);
 * - select: what a click on it selects (an attachment index, an edge id); on a group;
 * - move: { axis: 'x' | 'y' | 'xy', fields: [...] }, for an item that can be dragged (step K6);
 * - label: what a screen reader says for it. Every item with a field, select or move has one (INV-8).
 *
 * Kinds and their geometry:
 *   line { x1, y1, x2, y2 }            rect { x, y, w, h }          ellipse { cx, cy, rx, ry }
 *   circle { cx, cy, r }               path { d }                   text { x, y, text, size?, anchor?, tag? }
 *   dimension { x1, y1, x2, y2, text, from?, fromEnd?, fromX? }     angle { cx, cy, r, angle (degrees), text }
 *   glyph { x, y, size, shape: 'dot' | 'cross' | 'square' }         group { items, rotate?: { angle, cx, cy } }
 */
import { PALETTES } from './svg-kit.js';

export const KINDS = Object.freeze(['line', 'rect', 'ellipse', 'circle', 'path', 'text', 'dimension', 'angle', 'glyph', 'group']);
export const LAYERS = Object.freeze(['base', 'dims', 'others', 'results', 'fe']);
/** The kinds an item that edits a form field can be. */
export const FIELD_KINDS = Object.freeze(['dimension', 'angle', 'text', 'glyph']);
export const GLYPHS = Object.freeze(['dot', 'cross', 'square']);
export const MOVE_AXES = Object.freeze(['x', 'y', 'xy']);

const PAINT_KEYS = new Set([...Object.keys(PALETTES.screen), 'none']);
const GEOMETRY = {
  line: ['x1', 'y1', 'x2', 'y2'], rect: ['x', 'y', 'w', 'h'], ellipse: ['cx', 'cy', 'rx', 'ry'], circle: ['cx', 'cy', 'r'],
  path: [], text: ['x', 'y'], dimension: ['x1', 'y1', 'x2', 'y2'], angle: ['cx', 'cy', 'r', 'angle'], glyph: ['x', 'y', 'size'], group: [],
};

/** True when the item can be acted on: it edits a field, selects something, or can be dragged. */
export const isInteractive = (item) => Boolean(item && (item.field || item.select !== undefined || item.move));

/** Every item in draw order: a group, then its children (depth first). */
export function walkItems(items, out = []) {
  for (const item of items ?? []) {
    out.push(item);
    if (item?.kind === 'group') walkItems(item.items, out);
  }
  return out;
}

/** Every number in a value (nested objects and arrays included), with its path, for the finite check. */
function numbersIn(value, at, out) {
  if (typeof value === 'number') out.push([at, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => numbersIn(v, `${at}[${i}]`, out));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) if (k !== 'items') numbersIn(v, `${at}.${k}`, out);
  return out;
}

/** The problems with a scene, as sentences; an empty list means it can be drawn. */
export function validateScene(scene) {
  const problems = [];
  if (!scene || typeof scene !== 'object') return ['the scene is not an object'];
  if (typeof scene.view !== 'string' || !scene.view) problems.push('the scene has no view name');
  for (const k of ['width', 'height']) {
    if (!(Number.isFinite(scene[k]) && scene[k] > 0)) problems.push(`the scene's ${k} is not a positive number`);
  }
  if (!Array.isArray(scene.items)) return [...problems, 'the scene has no item list'];
  const seen = new Set();
  const check = (item, top) => {
    const id = item?.id;
    const name = typeof id === 'string' && id ? id : '(no id)';
    if (typeof id !== 'string' || !id) problems.push('an item has no id');
    else if (seen.has(id)) problems.push(`${id}: the id is used twice`);
    else seen.add(id);
    if (!KINDS.includes(item?.kind)) {
      problems.push(`${name}: unknown kind ${JSON.stringify(item?.kind)}`);
      return;
    }
    if (top && !LAYERS.includes(item.layer)) problems.push(`${name}: unknown layer ${JSON.stringify(item.layer)}`);
    if (!top && item.layer !== undefined && !LAYERS.includes(item.layer)) problems.push(`${name}: unknown layer ${JSON.stringify(item.layer)}`);
    for (const k of GEOMETRY[item.kind] ?? []) {
      if (typeof item[k] !== 'number') problems.push(`${name}: ${k} is missing`);
    }
    for (const [at, v] of numbersIn(item, name, [])) {
      if (!Number.isFinite(v)) problems.push(`${at}: not a finite number`);
    }
    if (item.kind === 'path' && (typeof item.d !== 'string' || /NaN|Infinity|undefined/u.test(item.d))) problems.push(`${name}: the path is not finite`);
    if (['text', 'dimension', 'angle'].includes(item.kind) && typeof item.text !== 'string') problems.push(`${name}: no text`);
    if (item.kind === 'glyph' && !GLYPHS.includes(item.shape)) problems.push(`${name}: unknown glyph ${JSON.stringify(item.shape)}`);
    for (const key of ['stroke', 'fill']) {
      const v = item.style?.[key];
      if (v !== undefined && !PAINT_KEYS.has(v)) problems.push(`${name}: ${key} ${JSON.stringify(v)} is not a palette key`);
    }
    if (item.field !== undefined && !FIELD_KINDS.includes(item.kind)) problems.push(`${name}: a ${item.kind} cannot edit a field`);
    if (item.field !== undefined && (typeof item.field !== 'string' || !item.field)) problems.push(`${name}: the field is not a name`);
    if (item.move !== undefined && (!MOVE_AXES.includes(item.move?.axis) || !Array.isArray(item.move?.fields) || !item.move.fields.length)) {
      problems.push(`${name}: move needs an axis (x, y or xy) and its fields`);
    }
    if (isInteractive(item) && !(typeof item.label === 'string' && item.label.trim())) problems.push(`${name}: interactive but has no label`);
    if (item.kind === 'group') {
      if (!Array.isArray(item.items)) problems.push(`${name}: a group needs items`);
      for (const child of item.items ?? []) check(child, false);
    }
  };
  for (const item of scene.items) check(item, true);
  return problems;
}
