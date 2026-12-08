/**
 * Modelling tool spec, core step C0: falsifiers for scripts/wrc-sketch-falsifier-coverage-check.mjs.
 * Run: node scripts/wrc-sketch-falsifier-coverage-falsifiers.mjs
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const J = 'docs/modelling-tool/work-packages.json';
export const CHECK = 'scripts/wrc-sketch-falsifier-coverage-check.mjs';
export const FALSIFIERS = [
  {
    name: 'a falsifiable criterion with no falsifier', covers: ['C0-AC4'],
    mutations: [{ file: J, find: '"Selecting an attachment or a load case is not a step (e2e)", "falsifiable": false', replace: '"Selecting an attachment or a load case is not a step (e2e)", "falsifiable": true' }],
  },
  {
    name: 'a falsifier file that falsifies another check', covers: ['C0-AC4'],
    mutations: [{ file: 'scripts/wrc-sketch-history-falsifiers.mjs', find: "export const CHECK = 'scripts/wrc-sketch-history-check.mjs';", replace: "export const CHECK = 'scripts/wrc-drawing-freeze-check.mjs';" }],
  },
  {
    name: 'a work package allowed to change its own card', covers: ['C0-AC4'],
    mutations: [{ file: J, find: '      "docs/modelling-tool/work-packages.json",\n', replace: '' }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
