/**
 * Falsifiers for scripts/wrc-load-directions-check.mjs: each breaks the direction search, the calculator or the
 * reports in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const SEARCH = 'src/app/wrc/wrc-directions.js';
const CALC = 'src/app/wrc/wrc-calc.js';
const REPORT = 'src/app/wrc/wrc-report.js';

export const CHECK = 'scripts/wrc-load-directions-check.mjs';
export const FALSIFIERS = [
  { name: 'the first version\'s shortcut: the search without the pressure', mutations: [
    { file: SEARCH, find: 'tresca(s.circ + surface.circumferential, s.long + surface.longitudinal, s.shear)', replace: 'tresca(s.circ, s.long, s.shear)' },
  ] },
  { name: 'the thin-shell pressure stress ranked where Lamé is used', mutations: [{ file: SEARCH, find: 'tresca(s.circ + surface.circumferential, s.long + surface.longitudinal, s.shear)', replace: 'tresca(s.circ + membranePressure.circumferential, s.long + membranePressure.longitudinal, s.shear)' }] },
  { name: 'the search skips a load', mutations: [{ file: SEARCH, find: 'const active = LOAD_KEYS.filter((k) => r.loadsBase[k] !== 0);', replace: "const active = LOAD_KEYS.filter((k) => r.loadsBase[k] !== 0 && k !== 'P');" }] },
  { name: 'only one load reversed at a time', mutations: [{ file: SEARCH, find: '    .sort((a, b) => a.length - b.length);', replace: '    .filter((c) => c.length < 2);' }] },
  { name: 'always by the stress intensity, never the code check', mutations: [{ file: SEARCH, find: "const items = (r.codeCheck?.items ?? []).filter((i) => i.id !== 'PM' && i.id !== 'SHEAR');", replace: 'const items = [];' }] },
  { name: 'PL left out of the ranking', mutations: [{ file: SEARCH, find: "(i.id === 'PL' ? membrane : total) / i.limit", replace: "(i.id === 'PL' ? 0 : total) / i.limit" }] },
  { name: 'Pm hides the items that depend on the loads', mutations: [{ file: SEARCH, find: ".filter((i) => i.id !== 'PM' && i.id !== 'SHEAR');\n", replace: ';\n' }, { file: SEARCH, find: "(i.id === 'PL' ? membrane : total) / i.limit", replace: "(i.id === 'PM' ? i.value : i.id === 'PL' ? membrane : total) / i.limit" }] },
  { name: 'a tie turns the loads round', mutations: [{ file: SEARCH, find: 'const higher = (a, b) => a > b * (1 + TIE);', replace: 'const higher = (a, b) => a >= b;' }] },
  { name: 'a sphere\'s V1 and V2 swapped', mutations: [{ file: SEARCH, find: "{ V2: 'Vc', V1: 'Vl',", replace: "{ V1: 'Vc', V2: 'Vl'," }] },
  { name: 'the calculator ignores the choice', mutations: [{ file: CALC, find: "if (loadDirectionsMode(input) !== 'WORST' || !entered.ok) return entered;", replace: 'if (input) return entered;' }] },
  { name: 'the default made worst', mutations: [{ file: SEARCH, find: "return input?.loadDirections === 'WORST' ? 'WORST' : 'AS_ENTERED';", replace: "return input?.loadDirections === 'AS_ENTERED' ? 'AS_ENTERED' : 'WORST';" }] },
  { name: 'the loads that govern shown as the inputs', mutations: [{ file: CALC, find: 'return { ...r, input: entered.input, directions, warnings: [note, ...r.warnings] };', replace: 'return { ...r, directions, warnings: [note, ...r.warnings] };' }] },
  { name: 'the governing signs not named', mutations: [{ file: SEARCH, find: 'return `${WRC_LOAD_DIRECTIONS_TEXT}${governs}${other}`;', replace: 'return `${WRC_LOAD_DIRECTIONS_TEXT}${other}`;' }] },
  { name: 'a higher stress intensity in another direction not said', mutations: [{ file: SEARCH, find: 'return `${WRC_LOAD_DIRECTIONS_TEXT}${governs}${other}`;', replace: 'return `${WRC_LOAD_DIRECTIONS_TEXT}${governs}`;' }] },
  { name: 'the report without the governing loads', mutations: [{ file: REPORT, find: '${directionsTable(batch, loadName, S, u, padded)}', replace: '' }] },
  { name: 'the report gives the loads as entered as the governing ones', mutations: [{ file: REPORT, find: "${d.reversed.includes(k) ? '<b>' : ''}", replace: '' }] },
  { name: 'the report does not say it was used', mutations: [{ file: REPORT, find: "${loadDirectionsMode(i) === 'WORST' ?", replace: '${false ?' }] },
  { name: 'the FE reference in the worst direction', mutations: [{ file: CALC, find: "curveEnd: 'REFUSE', loadDirections: 'AS_ENTERED' });", replace: "curveEnd: 'REFUSE' });" }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
