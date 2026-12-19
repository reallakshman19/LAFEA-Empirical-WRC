/**
 * Falsifiers for scripts/wrc-shear-check.mjs: each breaks the shear value, its limit, the calculator or the reports in
 * memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const MODULE = 'src/app/wrc/wrc-shear-check.js';
const CALC = 'src/app/wrc/wrc-calc.js';
const SPHERE = 'src/app/wrc/wrc-sphere-calc.js';
const SEARCH = 'src/app/wrc/wrc-directions.js';
const REPORT = 'src/app/wrc/wrc-report.js';

export const CHECK = 'scripts/wrc-shear-check.mjs';
export const FALSIFIERS = [
  { name: 'the eight points only', mutations: [{ file: MODULE, find: 'return { value: direct + torsion, atPoints:', replace: 'return { value: Math.max(...Object.values(shear)[0].map((_, i) => Math.abs(Object.values(shear).reduce((s, v) => s + v[i], 0)))), atPoints:' }] },
  { name: 'the two shears added, not their resultant', mutations: [{ file: MODULE, find: 'Math.hypot(a, b)', replace: '(a + b)' }] },
  { name: 'the resultant on a rectangular footprint', mutations: [{ file: MODULE, find: 'rectangular ? Math.max(a, b) : Math.hypot(a, b)', replace: 'Math.hypot(a, b)' }] },
  { name: 'torsion left out', mutations: [{ file: MODULE, find: 'value: direct + torsion,', replace: 'value: direct,' }] },
  { name: 'torsion combined as a resultant', mutations: [{ file: MODULE, find: 'value: direct + torsion,', replace: 'value: Math.hypot(direct, torsion),' }] },
  { name: 'the limit on the PL factor', mutations: [{ file: MODULE, find: '(occasional ? k : 1) * factor * S', replace: '(occasional ? k : 1) * 1.5 * S' }] },
  { name: 'k left out of an occasional case', mutations: [{ file: MODULE, find: '(occasional ? k : 1) * factor * S', replace: 'factor * S' }] },
  { name: 'k on every case', mutations: [{ file: MODULE, find: '(occasional ? k : 1) * factor * S', replace: 'k * factor * S' }] },
  { name: 'an operating case checked', mutations: [{ file: MODULE, find: " || loadType === 'OPERATING') return items;", replace: ') return items;' }] },
  { name: 'a factor above 1 accepted', mutations: [{ file: MODULE, find: 'f > 0 && f <= 1', replace: 'f > 0' }] },
  { name: 'a factor of 0 accepted', mutations: [{ file: MODULE, find: 'f > 0 && f <= 1', replace: 'f >= 0 && f <= 1' }] },
  { name: 'the factor refused while the check is off', mutations: [{ file: MODULE, find: 'if (!shearCheckOn(input) || !(Number(input?.allowableS) > 0)) return', replace: 'if (!(Number(input?.allowableS) > 0)) return' }] },
  { name: 'blank is 0.8', mutations: [{ file: MODULE, find: 'DEFAULT_SHEAR_FACTOR = 0.6;', replace: 'DEFAULT_SHEAR_FACTOR = 0.8;' }] },
  { name: 'on by default', mutations: [{ file: MODULE, find: "return input?.shearCheck === 'ON';", replace: "return input?.shearCheck !== 'OFF';" }] },
  { name: 'the shear decides the worst direction', mutations: [{ file: SEARCH, find: " && i.id !== 'SHEAR');", replace: ');' }, { file: SEARCH, find: "(i.id === 'PL' ? membrane : total) / i.limit", replace: "(i.id === 'SHEAR' ? i.value : i.id === 'PL' ? membrane : total) / i.limit" }] },
  { name: 'a cylinder\'s bad factor not refused', mutations: [{ file: CALC, find: "if (shearProblem) reasons.push(", replace: 'if (!reasons) reasons.push(' }] },
  { name: 'a sphere\'s bad factor not refused', mutations: [{ file: SPHERE, find: "if (shearProblem) reasons.push(", replace: 'if (!reasons) reasons.push(' }] },
  { name: 'a cylinder without the note', mutations: [{ file: CALC, find: 'warnings.push(...shearNote(', replace: 'String(shearNote(' }] },
  { name: 'a sphere without the note', mutations: [{ file: SPHERE, find: 'warnings.push(...shearNote(', replace: 'String(shearNote(' }] },
  { name: 'the note when the points hold the peak', mutations: [{ file: MODULE, find: '!(item.value > item.atPoints * (1 + 1e-6))', replace: '!(item.value > 0)' }] },
  { name: 'lost on save', mutations: [{ file: 'src/app/wrc/vessel-model.js', find: "'shearCheck', 'shearFactor', ", replace: '' }] },
  { name: 'the report does not say it', mutations: [{ file: REPORT, find: '${typedRows(batch, i)}${shearRow(i)}', replace: '${typedRows(batch, i)}' }] },
  { name: 'the report says it when it is off', mutations: [{ file: REPORT, find: "if (!shearCheckOn(i) || !(Number(i.allowableS) > 0)) return '';", replace: "if (!(Number(i.allowableS) > 0)) return '';" }] },
  { name: 'the vessel report does not say it', mutations: [{ file: 'src/app/wrc/vessel-report.js', find: '${shearRow(first)}', replace: '' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
