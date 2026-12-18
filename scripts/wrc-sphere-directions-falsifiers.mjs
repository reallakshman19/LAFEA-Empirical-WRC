/**
 * Falsifiers for scripts/wrc-sphere-directions-check.mjs: each breaks the sphere engine, the calculator or the report
 * in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const ENGINE = 'src/core/emp1/emp1-wrc537-spherical.js';
const CALC = 'src/app/wrc/wrc-sphere-calc.js';

export const CHECK = 'scripts/wrc-sphere-directions-check.mjs';
export const FALSIFIERS = [
  { name: 'worst: the shear summed with its signs', mutations: [{ file: ENGINE, find: '    shear: worst\n', replace: '    shear: false\n' }] },
  { name: 'worst: the loads kept with their signs', mutations: [{ file: ENGINE, find: '  if (worst) for (const k of Object.keys(L)) L[k] = Math.abs(L[k]);\n', replace: '' }] },
  { name: 'worst: only the torsion added, not V', mutations: [{ file: ENGINE, find: 'zero(Math.abs(shear.V1[i]) + Math.abs(shear.V2[i]) + Math.abs(shear.MT[i]))', replace: 'zero(shear.V1[i] + shear.V2[i] + Math.abs(shear.MT[i]))' }] },
  { name: 'the default made worst', mutations: [{ file: ENGINE, find: "ordinates, directions = 'AS_ENTERED' }) {", replace: "ordinates, directions = 'WORST' }) {" }] },
  { name: 'an unknown choice taken as entered', mutations: [{ file: ENGINE, find: "  if (directions !== 'AS_ENTERED' && directions !== 'WORST') throw sphError('EMP1_WRC537_SPH_DIRECTIONS_UNKNOWN', { directions });\n", replace: '' }] },
  { name: 'the calculator ignores the choice', mutations: [{ file: CALC, find: 'ordinates: read.ordinates, directions: loadDirectionsMode(input) })', replace: 'ordinates: read.ordinates })' }] },
  { name: 'the result does not say the worst direction was used', mutations: [{ file: CALC, find: "  if (loadDirectionsMode(input) === 'WORST') warnings.push(WRC_LOAD_DIRECTIONS_TEXT);\n", replace: '' }] },
  { name: 'the report does not say it', mutations: [{ file: 'src/app/wrc/wrc-report.js', find: "${sphere && loadDirectionsMode(i) === 'WORST' ?", replace: '${false ?' }] },
  { name: 'the torsion shear on the nozzle\'s inside radius', mutations: [{ file: ENGINE, find: 'Math.abs(L.MT) / (2 * Math.PI * size ** 2 * T)', replace: 'Math.abs(L.MT) / (2 * Math.PI * (size - 0.375) ** 2 * T)' }] },
  { name: 'the Appendix B bending factor with Heywood\'s constants', mutations: [{ file: 'src/app/wrc/wrc-scf.js', find: 'return 1 + (1 / (9.4 * rOverH)) ** 0.80;', replace: 'return 1 + (1 / (10.75 * rOverH)) ** 0.85;' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
