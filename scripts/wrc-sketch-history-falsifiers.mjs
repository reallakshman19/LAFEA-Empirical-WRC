/**
 * Modelling tool spec, core step C0: falsifiers for scripts/wrc-sketch-history-check.mjs (step K2).
 * Each drops one rule of the undo stack; the check must notice. Run: node scripts/wrc-sketch-history-falsifiers.mjs
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const FILE = 'src/app/sketch/history.js';
export const CHECK = 'scripts/wrc-sketch-history-check.mjs';
export const FALSIFIERS = [
  {
    name: 'a new step keeps what could be redone', covers: ['K2-AC1'],
    mutations: [{ file: FILE, find: '      future = [];\n      lastKey = key;', replace: '      lastKey = key;' }],
  },
  {
    name: 'the same inputs make a step', covers: ['K2-AC2'],
    mutations: [{ file: FILE, find: '      if (snapshot === present) return false;\n', replace: '' }],
  },
  {
    name: 'leaving a box does not end its run', covers: ['K2-AC3'],
    mutations: [{ file: FILE, find: 'seal() { lastKey = null; },', replace: 'seal() {},' }],
  },
  {
    name: 'an undo does not end the run', covers: ['K2-AC3'],
    mutations: [{ file: FILE, find: '      present = past.pop();\n      lastKey = null;\n      return present;\n    },\n    redo() {', replace: '      present = past.pop();\n      return present;\n    },\n    redo() {' }],
  },
  {
    name: 'a run back to its start leaves a step', covers: ['K2-AC4'],
    mutations: [{ file: FILE, find: 'if (snapshot === past[past.length - 1]) {', replace: 'if (false) {' }],
  },
  {
    name: 'no limit on the steps', covers: ['K2-AC5'],
    mutations: [{ file: FILE, find: 'if (past.length > limit)', replace: 'if (false)' }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
