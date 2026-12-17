/**
 * Decision 25, batch 3a: falsifiers for scripts/shoe-case-check.mjs (SHOE-B3-AC1). Each breaks the shoe case or its
 * project section in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const CASE = 'src/app/shoe/shoe-case.js';
const FILE = 'src/app/project/project-file.js';

export const CHECK = 'scripts/shoe-case-check.mjs';
export const FALSIFIERS = [
  { name: 'loads read as N, not kN', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'const loads = { W: num(lc.W) * 1000, WL: num(lc.WL) * 1000, WC: num(lc.WC) * 1000 };', replace: 'const loads = { W: num(lc.W), WL: num(lc.WL), WC: num(lc.WC) };' }] },
  { name: 'pressure in bar passed as MPa', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'height, loads, pressure: bar * 0.1, allowable, thermal', replace: 'height, loads, pressure: bar, allowable, thermal' }] },
  { name: "a case's own pressure ignored", covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: "const bar = lc.pressure === '' || lc.pressure === undefined ? num(c.pressure) : num(lc.pressure);", replace: 'const bar = num(c.pressure);' }] },
  { name: 'every case treated as thermal', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: "thermal: lc.kind === 'THERMAL' });", replace: 'thermal: true });' }] },
  { name: 'the allowable ignores Sc', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'const value = num(rule.a) * num(Sc) + num(rule.b) * num(Sh);', replace: 'const value = num(rule.b) * num(Sh);' }] },
  { name: "the criteria's limit ignored (K2)", covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'return cap > 0 ? Math.min(value, cap) : value;', replace: 'return value;' }] },
  { name: "a saved criteria set loses its limit (K2)", covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: "example, cap: cap === null ? '' : cap, rules },", replace: "example, cap: '', rules }," }] },
  { name: 'a limit of 0 or less accepted (K2)', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: "if (c.criteria.cap !== '' && !(num(c.criteria.cap) > 0))", replace: 'if (false)' }] },
  { name: 'the weld checked against the pipe allowable', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'weldLeg: num(c.shoe.weldLeg), height, loads, allowable: num(c.materials.shoeS) });', replace: 'weldLeg: num(c.shoe.weldLeg), height, loads, allowable });' }] },
  { name: 'the pad used when it is off', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'pad: c.pad.on ? {', replace: 'pad: true ? {' }] },
  { name: 'the worst ratio leaves out the weld', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: "items.push({ check: 'Weld', where: 'Weld, along the pipe'", replace: "void ({ check: 'Weld', where: 'Weld, along the pipe'" }] },
  { name: "an owner's criteria reset to the example", covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: "const example = isObj(r.criteria) ? r.criteria.example === true : true;", replace: 'const example = true;' }] },
  { name: 'an empty load-case list given the example loads', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: CASE, find: 'cases: (Array.isArray(r.cases) ? r.cases : d.cases)', replace: 'cases: (Array.isArray(r.cases) && r.cases.length ? r.cases : d.cases)' }] },
  { name: 'the shoe left out of the project file', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: FILE, find: '...(shoe ? { shoe: shoeCaseFile(shoe) } : {}),', replace: '' }] },
  { name: 'a broken shoe section opened silently', covers: ['SHOE-B3-AC1'],
    mutations: [{ file: FILE, find: "throw new Error(`The project's pipe-shoe section cannot be read: ${error.message}`);", replace: 'shoe = null;' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
