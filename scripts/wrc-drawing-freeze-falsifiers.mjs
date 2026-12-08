/**
 * Modelling tool spec, core step C0: falsifiers for scripts/wrc-drawing-freeze-check.mjs (steps K1 and C1).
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
  {
    name: 'the renderer drops the fill rule (the end section shell)', covers: ['C1-AC1'],
    mutations: [{ file: 'src/app/sketch/render-svg.js', find: 'if (style.fillRule !== undefined)', replace: 'if (false)' }],
  },
  {
    name: 'an unnamed attachment loses its empty line', covers: ['C1-AC1'],
    mutations: [{ file: 'src/app/sketch/render-svg.js', find: "if (!item.text) return [''];", replace: 'if (!item.text) return [];' }],
  },
  {
    name: 'the WRC scene draws a selected rectangular attachment as an ellipse', covers: ['C1-AC1'],
    mutations: [{ file: 'src/app/wrc/vessel-sketch.js', find: "return a.kind === 'RECTANGULAR'", replace: "return a.kind === 'NONE'" }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
