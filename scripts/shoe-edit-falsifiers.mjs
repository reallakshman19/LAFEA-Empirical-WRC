/**
 * Decision 25, batch 3b: falsifiers for scripts/shoe-edit-check.mjs (SHOE-B3-AC1, SHOE-B3-AC3). Each breaks the
 * plate editing, the own-plates case or the undo history in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const EDIT = 'src/app/shoe/shoe-edit.js';
const CASE = 'src/app/shoe/shoe-case.js';

export const CHECK = 'scripts/shoe-edit-check.mjs';
export const FALSIFIERS = [
  { name: 'own plates ignored: the arrangement is always used', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'export const shoePlates = (shoe) => (isCustomShoe(shoe)', replace: 'export const shoePlates = (shoe) => (false' }] },
  { name: "a web's both-faces weld lost when made editable", covers: ['SHOE-B3-AC1'],
    mutations: [{ file: EDIT, find: "faces: p.faces ?? 'line' };", replace: "faces: 'line' };" }] },
  { name: 'own plates dropped from a saved case', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'plates: Array.isArray(s.plates) ? s.plates.slice(0, MAX_PLATES).map(normalizePlate) : null,', replace: 'plates: null,' }] },
  { name: 'moves not snapped', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: EDIT, find: 'const snapTo = (v, snap) => (snap > 0 ? Math.round(v / snap) * snap : v);', replace: 'const snapTo = (v) => v;' }] },
  { name: 'a move goes the wrong way around the pipe', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: EDIT, find: 'y: snapTo(Number(p.y) + dy, snap)', replace: 'y: snapTo(Number(p.y) - dy, snap)' }] },
  { name: 'a move changes every plate', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: EDIT, find: 'return copy(plates).map((p) => (p.id === id\n    ? { ...p, x: snapTo', replace: 'return copy(plates).map((p) => (true\n    ? { ...p, x: snapTo' }] },
  { name: 'a new plate reuses an id', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: EDIT, find: 'while (ids.has(`${k}-${n}`)) n += 1;', replace: '' }] },
  { name: 'an update can change the id', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: EDIT, find: '{ ...p, ...patch, id: p.id }', replace: '{ ...p, ...patch }' }] },
  { name: 'own plates still ask for the arrangement dimensions', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'if (!isCustomShoe(c.shoe)) { pos(c.shoe.webLength', replace: 'if (true) { pos(c.shoe.webLength' }] },
  { name: 'every keystroke is its own undo step', covers: ['SHOE-B3-AC3'],
    mutations: [{ file: EDIT, find: 'if (key !== null && key === lastKey) return;', replace: '' }] },
  { name: 'seal does not end a step', covers: ['SHOE-B3-AC3'],
    mutations: [{ file: EDIT, find: 'seal() { lastKey = null; },', replace: 'seal() {},' }] },
  { name: 'a new change keeps the redo steps', covers: ['SHOE-B3-AC3'],
    mutations: [{ file: EDIT, find: 'if (past.length > limit) past.shift();\n      future.length = 0;', replace: 'if (past.length > limit) past.shift();' }] },
  { name: 'undo keeps a reference, not a copy', covers: ['SHOE-B3-AC3'],
    mutations: [{ file: EDIT, find: 'past.push(clone(before));', replace: 'past.push(before);' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
