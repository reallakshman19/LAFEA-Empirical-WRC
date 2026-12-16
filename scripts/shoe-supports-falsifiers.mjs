/**
 * Decision 25, batch 6a: falsifiers for scripts/shoe-supports-check.mjs (SHOE-B6-AC1, SHOE-B6-AC3). Each breaks the
 * supports paste or their check in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const LOADS = 'src/app/shoe/shoe-loads.js';
const SUPPORTS = 'src/app/shoe/shoe-supports.js';
const CASE = 'src/app/shoe/shoe-case.js';

export const CHECK = 'scripts/shoe-supports-check.mjs';
export const FALSIFIERS = [
  { name: 'a blank support starts a new one', covers: ['SHOE-B6-AC3'],
    mutations: [{ file: LOADS, find: "if (column.key === 'support') row.support = cell || (rows.at(-1)?.support ?? '');", replace: "if (column.key === 'support') row.support = cell;" }] },
  { name: 'a case name may not repeat across supports', covers: ['SHOE-B6-AC3'],
    mutations: [{ file: LOADS, find: "const id = `${supports ? `${String(row.support).toLowerCase()}\\u0000` : ''}${row.name.toLowerCase()}`;", replace: 'const id = row.name.toLowerCase();' }] },
  { name: 'no Support column allowed', covers: ['SHOE-B6-AC3'],
    mutations: [{ file: LOADS, find: "if (supports && !keys.includes('support')) problems.push(", replace: 'if (false) problems.push(' }] },
  { name: 'too many cases for one support allowed', covers: ['SHOE-B6-AC3'],
    mutations: [{ file: LOADS, find: 'for (const [tag, n] of count) if (n > MAX_CASES)', replace: 'for (const [tag, n] of count) if (n > MAX_CASES * 2)' }] },
  { name: 'the kind not taken from the shoe\'s own case', covers: ['SHOE-B6-AC3'],
    mutations: [{ file: SUPPORTS, find: "kind: row.kind ?? same?.kind ?? 'SUSTAINED',", replace: "kind: row.kind ?? 'SUSTAINED'," }] },
  { name: 'the pressure not taken from the shoe\'s own case', covers: ['SHOE-B6-AC3'],
    mutations: [{ file: SUPPORTS, find: "pressure: row.pressure ?? same?.pressure ?? '',", replace: "pressure: row.pressure ?? ''," }] },
  { name: 'a support passes when one case passes', covers: ['SHOE-B6-AC1'],
    mutations: [{ file: SUPPORTS, find: 'pass: checked.every((x) => x.pass),', replace: 'pass: checked.some((x) => x.pass),' }] },
  { name: 'the worst of a check is its first case', covers: ['SHOE-B6-AC1'],
    mutations: [{ file: SUPPORTS, find: 'byCheck[check] = of.length ? worstOf(of).ratio : null;', replace: 'byCheck[check] = of.length ? of[0].ratio : null;' }] },
  { name: 'only the first load case checked', covers: ['SHOE-B6-AC1'],
    mutations: [{ file: SUPPORTS, find: 'const checked = s.cases.map((lc) => checkLoadCase(prepared, lc, { wrc: false }));', replace: 'const checked = s.cases.slice(0, 1).map((lc) => checkLoadCase(prepared, lc, { wrc: false }));' }] },
  { name: 'a bad support checked anyway', covers: ['SHOE-B6-AC1'],
    mutations: [{ file: SUPPORTS, find: 'if (problems.length) return { tag: s.tag, ok: false, problems, pass: false, cases: s.cases.length };', replace: '' }] },
  { name: 'supports not kept in the case', covers: ['SHOE-B6-AC3'],
    mutations: [{ file: CASE, find: 'supports: (Array.isArray(r.supports) ? r.supports : []).slice(0, MAX_SUPPORTS)', replace: 'supports: [].slice(0, MAX_SUPPORTS)' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
