/**
 * Falsifiers for scripts/shoe-3d-recipe-check.mjs (SHOE-B5-AC1, the recipe half). Each breaks the pipe-shoe recipe or
 * its link to the Pipe shoe tab in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const RECIPE = 'src/app/modeller/pipe-shoe-recipe.js';
const SOURCE = 'src/app/modeller/pipe-shoe-source.js';
const HOOK = 'src/app/modeller/assembly-recipes.js';

export const CHECK = 'scripts/shoe-3d-recipe-check.mjs';
export const FALSIFIERS = [
  { name: 'webs and gussets turned the wrong way', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: "  return p.kind === 'web'\n", replace: "  return p.kind !== 'web'\n" }] },
  { name: 'the overlap without the pipe falling away', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: '  const overlap = sag(R, halfWidth) + MARGIN;', replace: '  const overlap = MARGIN;' }] },
  { name: 'the plates only as tall as the shoe, overlap included', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: '  const depth = height + overlap;', replace: '  const depth = height;' }] },
  { name: 'the plates not centred on the placement', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: "{ dx: (f.x0 + f.x1) / 2 - box.xc, dy: (f.y0 + f.y1) / 2 - box.yc, dz: 0 }", replace: "{ dx: (f.x0 + f.x1) / 2, dy: (f.y0 + f.y1) / 2, dz: 0 }" }] },
  { name: "the pad's arc taken as its flat width", covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: '    const chord = 2 * R * Math.sin(width / (2 * R));', replace: '    const chord = width;' }] },
  { name: 'the plates go through the pad', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: "    attachment = add('on-pad', 'subtract', {}, [attachment, cutter]);\n", replace: '' }] },
  { name: 'the pad itself used as the cutting tool, so it is hidden', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: "add('on-pad', 'subtract', {}, [attachment, cutter]);", replace: "add('on-pad', 'subtract', {}, [attachment, pad]);" }] },
  { name: 'a pad smaller than the shoe accepted', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: '    if (box.x1 - box.x0 > num(pad.length) + 1e-9', replace: '    if (false && box.x1 - box.x0 > num(pad.length) + 1e-9' }] },
  { name: 'a pipe of another size accepted', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: '  if (Math.abs(od - 2 * R) > 0.5)', replace: '  if (false)' }] },
  { name: 'a shoe past the end of the pipe accepted', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: RECIPE, find: '  if (centre - halfLength < 0 || centre + halfLength > host.path.length)', replace: '  if (false)' }] },
  { name: "the Pipe shoe tab's pad left behind", covers: ['SHOE-B5-AC1'],
    mutations: [{ file: SOURCE, find: '    pad: c.pad.on ?', replace: '    pad: false ?' }] },
  { name: 'the recipe not offered', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: HOOK, find: "  if(spec.kind==='pipe-shoe')return frameNewAssembly(pipeShoeAssembly(spec,features,values),features,spec.host);\n", replace: '' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
