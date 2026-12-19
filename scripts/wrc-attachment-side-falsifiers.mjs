/**
 * Falsifiers for scripts/wrc-attachment-side-check.mjs: each breaks the factors, the section, the cases where no stress is
 * given, the calculator or the reports in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const MODULE = 'src/app/wrc/wrc-attachment-side.js';
const CALC = 'src/app/wrc/wrc-calc.js';
const REPORT = 'src/app/wrc/wrc-report.js';

export const CHECK = 'scripts/wrc-attachment-side-check.mjs';
export const FALSIFIERS = [
  { name: 'h the radius, not the diameter', mutations: [{ file: MODULE, find: 'Kn: appendixBTension(r / d), Kb: appendixBBending(r / d),', replace: 'Kn: appendixBTension(2 * r / d), Kb: appendixBBending(2 * r / d),' }] },
  { name: 'the two factors swapped', mutations: [{ file: MODULE, find: 'peak: base.Kn * axial + base.Kb * bending', replace: 'peak: base.Kb * axial + base.Kn * bending' }] },
  { name: 'a pipe taken as a solid bar', mutations: [{ file: MODULE, find: 'inside = d - 2 * t;', replace: 'inside = 0;' }] },
  { name: 'the wall taken off once', mutations: [{ file: MODULE, find: 'inside = d - 2 * t;', replace: 'inside = d - t;' }] },
  { name: 'Z without the inside diameter to the fourth', mutations: [{ file: MODULE, find: '(d ** 4 - inside ** 4) / (32 * d)', replace: '(d ** 3 - inside ** 3) / 32' }] },
  { name: 'the moments added, not their resultant', mutations: [{ file: MODULE, find: 'Math.hypot(loads.Mc, loads.Ml)', replace: '(Math.abs(loads.Mc) + Math.abs(loads.Ml))' }] },
  { name: 'one moment left out', mutations: [{ file: MODULE, find: 'Math.hypot(loads.Mc, loads.Ml)', replace: 'Math.abs(loads.Mc)' }] },
  { name: 'a pull on the attachment lowers the stress', mutations: [{ file: MODULE, find: 'Math.abs(loads.P) / A', replace: 'loads.P / A' }] },
  { name: 'the loads in the case\'s own units', mutations: [{ file: CALC, find: 'attachmentSide(input, loadsToBase(input))', replace: 'attachmentSide(input, input.loads)' }] },
  { name: 'a thin wall accepted', mutations: [{ file: MODULE, find: 'if (wall.gamma > ATTACHMENT_SIDE_THIN * (1 + 1e-9))', replace: 'if (wall.gamma > 1e9)' }] },
  { name: 'the thin limit on the outside radius', mutations: [{ file: MODULE, find: 'gamma: (d - t) / (2 * t)', replace: 'gamma: d / (2 * t)' }] },
  { name: 'a missing wall taken as solid', mutations: [{ file: MODULE, find: "if (!(t > 0) || !(t < d / 2)) return { ...base, status: 'NO_WALL' };", replace: 'if (!(t > 0) || !(t < d / 2)) return attachmentSide({ ...input, attachmentType: \'TRUNNION\', trunnionConstruction: \'SOLID\' }, loads);' }] },
  { name: 'a nozzle taken as solid', mutations: [{ file: MODULE, find: "input.attachmentType !== 'TRUNNION' || input.trunnionConstruction === 'HOLLOW'", replace: "input.trunnionConstruction === 'HOLLOW'" }] },
  { name: 'a lug not told apart', mutations: [{ file: MODULE, find: "if (input.attachmentType === 'RECTANGULAR') return { status: 'RECTANGULAR' };", replace: '' }] },
  { name: 'given with typed factors', mutations: [{ file: MODULE, find: "scfMethod(input) !== 'APPENDIX_B' || ", replace: '' }] },
  { name: 'given for a refused case', mutations: [{ file: CALC, find: 'const side = ok ? attachmentSide(input, loadsToBase(input)) : null;', replace: 'const side = attachmentSide(input, loadsToBase(input));' }] },
  { name: 'no caution for a hollow one', mutations: [{ file: MODULE, find: 'if (a.hollow) out.push(', replace: 'if (a.none) out.push(' }] },
  { name: 'no word when off Figure B-2', mutations: [{ file: MODULE, find: '  if (!a.inRange) {', replace: '  if (a.none) {' }] },
  { name: 'the notes still say nothing in the attachment is calculated', mutations: [{ file: CALC, find: 'reasons, warnings: notes, governing', replace: 'reasons, warnings, governing' }] },
  { name: 'the exception named when there is none', mutations: [{ file: MODULE, find: "return a?.status === 'OK' ?", replace: 'return a ?' }] },
  { name: 'the report without it', mutations: [{ file: REPORT, find: '${attachmentSideSection(r.attachmentSide, trunnion)}`;', replace: '`;' }] },
  { name: 'the report gives the stress without the factors', mutations: [{ file: REPORT, find: '<b>${S(a.peak, 3)}</b>', replace: '<b>${S(a.nominal, 3)}</b>' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
