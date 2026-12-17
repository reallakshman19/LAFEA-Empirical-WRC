/**
 * Falsifiers for scripts/shoe-sizes-db-check.mjs (SHOE-STD-AC4, SHOE-STD-AC5). Each breaks every-standard-size or
 * the report's title block in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const SIZES = 'src/app/shoe/shoe-sizes.js';
const STD = 'src/app/shoe/shoe-standard.js';
const CASE = 'src/app/shoe/shoe-case.js';
const REPORT = 'src/app/shoe/shoe-report.js';

export const CHECK = 'scripts/shoe-sizes-db-check.mjs';
export const FALSIFIERS = [
  { name: 'a size\'s arrangement ignored', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: SIZES, find: '  if (size.type) { c.shoe.type = size.type; c.shoe.plates = null; }\n', replace: '' }] },
  { name: 'a size\'s arrangement keeps the own plates', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: SIZES, find: 'c.shoe.type = size.type; c.shoe.plates = null;', replace: 'c.shoe.type = size.type;' }] },
  { name: 'a size\'s plates ignored', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: SIZES, find: '  if (Array.isArray(size.plates)) c.shoe.plates = JSON.parse(JSON.stringify(size.plates));\n', replace: '' }] },
  { name: 'a size\'s mill tolerance on the pipe only', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: SIZES, find: ' c.pad.millTolerance = { ...size.millTolerance };', replace: '' }] },
  { name: 'a size\'s shoe allowable ignored', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: SIZES, find: "  if (size.shoeS !== undefined && size.shoeS !== '') c.materials.shoeS = size.shoeS;\n", replace: '' }] },
  { name: 'a size\'s loads in the first load case only', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: SIZES, find: 'for (const lc of c.cases) lc[k] = size[k];', replace: 'for (const lc of c.cases.slice(0, 1)) lc[k] = size[k];' }] },
  { name: 'every size with the chosen NPS\'s loads', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: STD, find: '      W: cases[0].W, WL: cases[0].WL, WC: cases[0].WC,', replace: '      W: own.fields.cases[0].W, WL: own.fields.cases[0].WL, WC: own.fields.cases[0].WC,' }] },
  { name: 'the weld table\'s sizes without their plates', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: STD, find: '    if (std.weldSection) size.plates = weldTablePlates(std.weldSection);\n', replace: '' }] },
  { name: 'a size given another size\'s shoe allowable', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: STD, find: "    if (materials.shoeS === '' && std.support.grade !== own.support?.grade) {", replace: "    if (false && materials.shoeS === '' && std.support.grade !== own.support?.grade) {" }] },
  { name: 'sizes without loads not named', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: STD, find: '    if (std.notes.some((n) => / no .*force; taken as 0/u.test(n))) noLoads.push(nps);\n', replace: '' }] },
  { name: 'a saved size loses its arrangement', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: CASE, find: "  if (given('type') && SHOE_TYPES[x.type]) out.type = x.type;\n", replace: '' }] },
  { name: 'pasted loads in N not turned into kN', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: SIZES, find: 'const FORCE_UNITS = Object.freeze({ kn: 1, n: 0.001 });', replace: 'const FORCE_UNITS = Object.freeze({ kn: 1, n: 1 });' }] },
  { name: 'pasted negative loads refused', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: SIZES, find: 'if (isLoad(column.key) ? Number.isFinite(v) : Number.isFinite(v) && v > 0)', replace: 'if (Number.isFinite(v) && v > 0)' }] },
  { name: 'the title block not saved', covers: ['SHOE-STD-AC5'],
    mutations: [{ file: CASE, find: "    report: Object.fromEntries(Object.keys(REPORT_FIELDS).map((k) => [k, String(r.report?.[k] ?? '').slice(0, 120)])),", replace: "    report: Object.fromEntries(Object.keys(REPORT_FIELDS).map((k) => [k, ''])),"}] },
  { name: 'the title block not in the report', covers: ['SHOE-STD-AC5'],
    mutations: [{ file: REPORT, find: '  const content = `<h1>${esc(title)}</h1>\n${titleBlockHtml(c)}\n', replace: '  const content = `<h1>${esc(title)}</h1>\n' }] },
  { name: 'the sign-off without the names', covers: ['SHOE-STD-AC5'],
    mutations: [{ file: REPORT, find: "${c.report[k].trim() ? `: ${esc(c.report[k])}` : ''} / date", replace: ' / date' }] },
  { name: 'a changed group shown as filled', covers: ['SHOE-STD-AC5'],
    mutations: [{ file: REPORT, find: 'x.path === path || x.path.startsWith(`${path}.`)', replace: 'x.path === path' }] },
  { name: 'the report\'s sizes without their loads', covers: ['SHOE-STD-AC4'],
    mutations: [{ file: REPORT, find: "  const withLoads = c.sizes.some((s) => sizeLoads(s) !== '');", replace: '  const withLoads = false;' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
