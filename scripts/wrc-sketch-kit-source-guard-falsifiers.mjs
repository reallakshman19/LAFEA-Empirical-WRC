/**
 * Modelling tool spec, core step C0: falsifiers for scripts/wrc-sketch-kit-source-guard.mjs (steps K1 and K2).
 * Each breaks a rule of the shared drawing folder in the code the guard reads; the guard must notice.
 * Run: node scripts/wrc-sketch-kit-source-guard-falsifiers.mjs
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

export const CHECK = 'scripts/wrc-sketch-kit-source-guard.mjs';
export const FALSIFIERS = [
  {
    name: 'the kit imports WRC code', covers: ['K1-AC2'],
    mutations: [{ file: 'src/app/sketch/svg-kit.js', find: 'export const FONT = 11; // px', replace: "import { hasPad } from '../wrc/wrc-calc.js';\nexport const FONT = 11; // px" }],
  },
  {
    name: 'the undo stack touches the page', covers: ['K1-AC3', 'K2-AC6'],
    mutations: [{ file: 'src/app/sketch/history.js', find: '  let lastKey = null;', replace: '  let lastKey = document.title;' }],
  },
  {
    name: 'the WRC sketch keeps its own dimension()', covers: ['K1-AC4'],
    mutations: [{ file: 'src/app/wrc/vessel-sketch.js', find: 'export function stubHeight(', replace: 'function dimension() { return 0; }\nexport function stubHeight(' }],
  },
  {
    name: 'the panel imports the snapping from its old place', covers: ['K1-AC5'],
    mutations: [{ file: 'src/app/wrc/wrc-panel.js', find: "from '../sketch/canvas-snap.js';", replace: "from './canvas" + "-snap.js';" }],
  },
  {
    name: 'hit-testing reads the page', covers: ['C1-AC5'],
    mutations: [{ file: 'src/app/sketch/hit.js', find: 'const DEG = Math.PI / 180;', replace: 'const DEG = Math.PI / 180 + (globalThis.window ? 0 : 0);' }],
  },
  {
    name: 'the WRC sketch writes an SVG element itself', covers: ['C1-AC5'],
    mutations: [{ file: 'src/app/wrc/vessel-sketch.js', find: 'const LEVEL = 18;', replace: "const LEVEL = 18; export const MARK = '<rect x=\"0\"/>';" }],
  },
  {
    name: 'the WRC sketch stops using the shared renderer', covers: ['C1-AC5'],
    mutations: [{ file: 'src/app/wrc/vessel-sketch.js', find: "import { renderScene } from '../sketch/render-svg.js';", replace: "const renderScene = (s) => s.title;" }],
  },
  {
    name: 'the adapter contract imports an adapter', covers: ['C2-AC9'],
    mutations: [{ file: 'src/app/sketch/adapter-contract.js', find: "import { renderScene } from './render-svg.js';", replace: "import { renderScene } from './render-svg.js';\nimport { wrcVesselAdapter } from '../wrc/vessel-sketch.js';" }],
  },
  {
    name: 'the adapter contract reads the page', covers: ['C2-AC9'],
    mutations: [{ file: 'src/app/sketch/adapter-contract.js', find: "const json = (v) => JSON.stringify(v);", replace: "const json = (v) => JSON.stringify(v) + (globalThis.document ? '' : '');" }],
  },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
