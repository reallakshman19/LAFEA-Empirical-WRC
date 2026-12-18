/**
 * Falsifiers for scripts/shoe-open-in-modeller-check.mjs (SHOE-B5-AC1, the round trip). Each breaks "Open in
 * modeller" both ways in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const LINK = 'src/app/modeller/pipe-shoe-link.js';
const UI = 'src/app/modeller/pipe-shoe-link-ui.js';
const RECIPE = 'src/app/modeller/pipe-shoe-recipe.js';

export const CHECK = 'scripts/shoe-open-in-modeller-check.mjs';
export const FALSIFIERS = [
  { name: 'derived numbers not rounded to 1e-9 mm', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: 'Number.isFinite(v) ? Number(v.toFixed(9)) + 0 : v', replace: 'v' }] },
  { name: 'plates placed by their footprint, not their own position', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: "{ dx: p.x, dy: p.y, dz: 0 }", replace: "{ dx: p.x - box.xc, dy: p.y - box.yc, dz: 0 }" }] },
  { name: 'a plate\'s position not read back', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: 'x: r.xm === 0 ? num(at.params.dx)', replace: 'x: r.xm === 0 ? 0' }] },
  { name: 'web and gusset read the wrong way round', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: "(r.along > r.around ? 'web' : 'gusset')", replace: "(r.along > r.around ? 'gusset' : 'web')" }] },
  { name: 'the overlap left in the height', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: 'heights.push(clean(num(body.params.depth) - overlap));', replace: 'heights.push(clean(num(body.params.depth)));' }] },
  { name: 'the pad width taken as its chord', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: 'width: clean(2 * R * Math.asin(footprint.around / (2 * R)))', replace: 'width: footprint.around' }] },
  { name: 'every shoe sent back made its own plates', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: '  if (!same) {', replace: '  if (true) {' }] },
  { name: 'edited plates ignored when sent back', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: '  if (!same) {', replace: '  if (false) {' }] },
  { name: 'a pad taken away in the modeller left on', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: '  } else next.pad.on = false;', replace: '  }' }] },
  { name: 'the pipe wall not sent back', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: "  setIf(next.pipe, 'wall', read.wall);\n", replace: '' }] },
  { name: 'the shoe height change not listed', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: "  diff('Shoe height, mm', a.shoe.height, b.shoe.height);\n", replace: '' }] },
  { name: 'a lifted plate accepted', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: 'if (num(at.params.dz) !== 0)', replace: 'if (false)' }] },
  { name: 'plates of different heights accepted', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: 'if (heights.some((h) => h !== height))', replace: 'if (false)' }] },
  { name: 'a pad thicker than its cut accepted', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: 'if (cut && num(cut.params.bandThickness) !== thickness)', replace: 'if (false)' }] },
  { name: 'a square plate not given the tab\'s kind', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: "(hint[i - 1]?.kind === 'gusset' ? 'gusset' : 'web')", replace: "'web'" }] },
  { name: 'the shoe opened on top of the pipe', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: LINK, find: 'station: 0.5, azimuth: 180 }', replace: 'station: 0.5, azimuth: 0 }' }] },
  { name: 'no record kept for the tab\'s Undo', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: UI, find: '  store.set(FROM_MODELLER_KEY, { before, after, changes });\n', replace: '' }] },
  { name: 'the Pipe shoe sub-tab not opened', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: UI, find: "setItem(SUBVIEW_KEY, 'SHOE')", replace: "setItem(SUBVIEW_KEY, 'WRC')" }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
