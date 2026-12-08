/**
 * Modelling tool spec, core step C0: falsifiers for scripts/wrc-drawing-freeze-check.mjs (step K1).
 * Each breaks a drawing a little; the freeze check must notice. Run: node scripts/wrc-drawing-freeze-falsifiers.mjs
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

export const CHECK = 'scripts/wrc-drawing-freeze-check.mjs';
export const FALSIFIERS = [
  {
    name: 'a longer arrowhead on every dimension line', covers: ['K1-AC1'],
    mutations: [{ file: 'src/app/sketch/svg-kit.js', find: 'export const ARROW = 7;', replace: 'export const ARROW = 8;' }],
  },
  {
    name: 'the unrolled shell moved 1 px right', covers: ['K1-AC1'],
    mutations: [{ file: 'src/app/wrc/vessel-unrolled.js', find: 'const M = Object.freeze({ left: 40,', replace: 'const M = Object.freeze({ left: 41,' }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
