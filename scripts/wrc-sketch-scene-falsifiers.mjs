/**
 * Modelling tool step C1: falsifiers for scripts/wrc-sketch-scene-check.mjs. Each breaks the scene model, the
 * hit-testing or the renderer in memory; the check must fail (scripts/lib/falsify.mjs).
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const SCENE = 'src/app/sketch/scene.js';
const HIT = 'src/app/sketch/hit.js';
const RENDER = 'src/app/sketch/render-svg.js';

export const CHECK = 'scripts/wrc-sketch-scene-check.mjs';
export const FALSIFIERS = [
  {
    name: 'a duplicate id is accepted', covers: ['C1-AC2'],
    mutations: [{ file: SCENE, find: 'else if (seen.has(id))', replace: 'else if (false)' }],
  },
  {
    name: 'a number that is not finite is accepted', covers: ['C1-AC2'],
    mutations: [{ file: SCENE, find: 'if (!Number.isFinite(v)) problems.push', replace: 'if (Number.isNaN(v) && false) problems.push' }],
  },
  {
    name: 'a raw colour is accepted', covers: ['C1-AC2'],
    mutations: [{ file: SCENE, find: 'if (v !== undefined && !PAINT_KEYS.has(v))', replace: 'if (v !== undefined && !PAINT_KEYS.has(v) && !/^#|^var/u.test(v))' }],
  },
  {
    name: 'any kind may edit a field', covers: ['C1-AC2'],
    mutations: [{ file: SCENE, find: "export const FIELD_KINDS = Object.freeze(['dimension', 'angle', 'text', 'glyph']);", replace: "export const FIELD_KINDS = Object.freeze(['dimension', 'angle', 'text', 'glyph', 'rect']);" }],
  },
  {
    name: 'an interactive item needs no label', covers: ['C1-AC2'],
    mutations: [{ file: SCENE, find: "if (isInteractive(item) && !(typeof item.label === 'string' && item.label.trim()))", replace: "if (isInteractive(item) && typeof item.label !== 'string')" }],
  },
  {
    name: 'an unknown kind is accepted', covers: ['C1-AC2'],
    mutations: [{ file: SCENE, find: '    if (!KINDS.includes(item?.kind)) {', replace: "    if (typeof item?.kind !== 'string') {" }],
  },
  {
    name: 'the bottom item wins', covers: ['C1-AC3'],
    mutations: [{ file: HIT, find: 'for (let i = list.length - 1; i >= 0; i -= 1) {', replace: 'for (let i = 0; i < list.length; i += 1) {' }],
  },
  {
    name: 'the tolerance is ignored', covers: ['C1-AC3'],
    mutations: [{ file: HIT, find: 'if (distanceTo(item, px, py) <= tolerancePx) return item;', replace: 'if (distanceTo(item, px, py) <= tolerancePx + 2) return item;' }],
  },
  {
    name: 'items that cannot be acted on are hit', covers: ['C1-AC3'],
    mutations: [{ file: HIT, find: '    if (isInteractive(item)) out.push({ item, turns });', replace: '    out.push({ item, turns });' }],
  },
  {
    name: 'a turned group is hit where it would be unturned', covers: ['C1-AC3'],
    mutations: [{ file: HIT, find: 'const [px, py] = untwist(x, y, turns);', replace: 'const [px, py] = [x, y];' }],
  },
  {
    name: 'the keyboard goes left to right first', covers: ['C1-AC4'],
    mutations: [{ file: HIT, find: '.sort((a, b) => Math.round(a.b.y0) - Math.round(b.b.y0) || Math.round(a.b.x0) - Math.round(b.b.x0) || a.k - b.k)', replace: '.sort((a, b) => Math.round(a.b.x0) - Math.round(b.b.x0) || Math.round(a.b.y0) - Math.round(b.b.y0) || a.k - b.k)' }],
  },
  {
    name: 'ties are put in reverse', covers: ['C1-AC4'],
    mutations: [{ file: HIT, find: '|| a.k - b.k)', replace: '|| b.k - a.k)' }],
  },
  {
    name: 'the keyboard skips items inside groups', covers: ['C1-AC4'],
    mutations: [{ file: HIT, find: "    if (item.kind === 'group') interactiveItems(item.items, item.rotate ? [...turns, item.rotate] : turns, out);", replace: '' }],
  },
  {
    name: 'print keeps the editing hooks', covers: [],
    mutations: [{ file: RENDER, find: "on: interactive && theme === 'screen',", replace: 'on: interactive,' }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
