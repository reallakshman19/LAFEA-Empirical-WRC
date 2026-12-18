/**
 * Falsifiers for scripts/shoe-fe-compare-check.mjs (batch 5c2, the shell FE beside Kellogg). Each breaks the comparison
 * or the shoe's weld in the modeller in memory (scripts/lib/falsify.mjs); the check, in its quick part (SHOE_FE_QUICK),
 * must fail. The weld's round trip is falsified against scripts/shoe-open-in-modeller-check.mjs.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const CMP = 'src/app/shoe/shoe-fe-compare.js';

export const CHECK = 'scripts/shoe-fe-compare-check.mjs';
export const FALSIFIERS = [
  { name: 'SL beside the FE around the pipe (the pairs swapped)', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: "kellogg: 'SL', fe: 'along'", replace: "kellogg: 'SL', fe: 'around'" }, { file: CMP, find: "kellogg: 'SC', fe: 'around'", replace: "kellogg: 'SC', fe: 'along'" }] },
  { name: 'Kellogg with its pressure term', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: 'loads, pressure: 0, allowable: 1,', replace: 'loads, pressure: (Number(c.pressure) || 0) * 0.1, allowable: 1,' }] },
  { name: 'the FE on the nominal wall', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: '  const wall = lessMillTolerance(pipe.wall, pipe.millTolerance) - (pipe.corrosionAllowance || 0);', replace: '  const wall = pipe.wall;' }] },
  { name: 'the pad\'s mill tolerance not taken off', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: 'thickness: lessMillTolerance(pad.thickness, pad.millTolerance) }', replace: 'thickness: pad.thickness }' }] },
  { name: 'only the outside surface', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: "return !i || (o && o.value >= i.value) ? { ...o, surface: 'outside' } : { ...i, surface: 'inside' };", replace: "return { ...o, surface: 'outside' };" }] },
  { name: 'the coarser mesh shown', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: 'const shown = pick(fe.at(-1));', replace: 'const shown = pick(fe[0]);' }] },
  { name: 'a thermal case without Kellogg\'s thermal rule', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: "thermal: lc.kind === 'THERMAL' });", replace: 'thermal: false });' }] },
  { name: 'Kellogg ÷ FE', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: 'ratio: shown && kellogg > 0 ? shown.value / kellogg : null,', replace: 'ratio: shown && kellogg > 0 ? kellogg / shown.value : null,' }] },
  { name: 'the change measured on the coarser mesh', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: 'Math.abs(shown.value - before.value) / shown.value', replace: 'Math.abs(shown.value - before.value) / before.value' }] },
  { name: 'the tab\'s own problems not checked first', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: CMP, find: '  if (own.length) return own;\n', replace: '' }] },
];

export const WELD_CHECK = 'scripts/shoe-open-in-modeller-check.mjs';
export const WELD_FALSIFIERS = [
  { name: 'the weld leg not read back from the model', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: 'src/app/modeller/pipe-shoe-link.js', find: '    else weldLeg = num(weld.params.size);', replace: '    else weldLeg = undefined;' }] },
  { name: 'the weld leg not sent to the model', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: 'src/app/modeller/pipe-shoe-source.js', find: '    weldLeg: num(c.shoe.weldLeg),', replace: '    weldLeg: 6,' }] },
  { name: 'a changed weld leg not listed', covers: ['SHOE-B5-AC1'],
    mutations: [{ file: 'src/app/modeller/pipe-shoe-link.js', find: "  diff('Weld leg, mm', a.shoe.weldLeg, b.shoe.weldLeg);\n", replace: '' }] },
];

if (isMain(import.meta.url)) {
  process.env.SHOE_FE_QUICK = '1';
  runFalsifiers(CHECK, FALSIFIERS);
  runFalsifiers(WELD_CHECK, WELD_FALSIFIERS);
}
