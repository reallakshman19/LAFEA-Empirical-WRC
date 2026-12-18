/**
 * Falsifiers for scripts/wrc-maximum-curves-check.mjs: each breaks the read of the maximum curves, the choice at each
 * point, the direction search, the calculator or the reports in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const ENGINE = 'src/core/emp1/emp1-wrc537-spherical.js';
const MODULE = 'src/app/wrc/wrc-maximum-curves.js';
const SPHERE = 'src/app/wrc/wrc-sphere-calc.js';
const SEARCH = 'src/app/wrc/wrc-directions.js';
const REPORT = 'src/app/wrc/wrc-report.js';

export const CHECK = 'scripts/wrc-maximum-curves-check.mjs';
export const FALSIFIERS = [
  { name: 'the pole of SP-1 My(max) is read', mutations: [{ file: ENGINE, find: "'SP-1 My': 0.055, ", replace: '' }] },
  { name: 'the pole of SM-7 Mx(max) is read', mutations: [{ file: ENGINE, find: ", 'SM-7 Mx': 0.055", replace: '' }] },
  { name: 'a maximum curve below the regular one lowers the value', mutations: [{ file: ENGINE, find: 'if (maximum > y) {', replace: 'if (maximum) {' }] },
  { name: 'a chart\'s weight left out', mutations: [{ file: ENGINE, find: '      value += part.weight * y;\n    }\n    if (!figures.length) continue;', replace: '      value += y / parts.length;\n    }\n    if (!figures.length) continue;' }] },
  { name: 'the gap at a curve\'s end not measured', mutations: [{ file: ENGINE, find: 'outside.push({ load, component, figure: part.figure, range, above });', replace: 'outside.push({ load, component, figure: part.figure, range, above: 0 });' }] },
  { name: 'every raised value put in at once', mutations: [{ file: MODULE, find: '    return [v, low, high];', replace: '    return [low + high - v];' }, { file: MODULE, find: 'let best = { a, b, value: emp1Wrc537SphStressIntensity(a, b, tau) };', replace: 'let best = { a, b, value: 0 };' }] },
  { name: 'raised values only ever added upward', mutations: [{ file: MODULE, find: '    return [v, low, high];', replace: '    return [v, high];' }] },
  { name: 'σx and σy raised together only', mutations: [{ file: MODULE, find: '    for (const y of choices(b, deltasB)) {', replace: '    for (const y of [choices(b, deltasB)[choices(a, deltasA).indexOf(x)]]) {' }] },
  { name: 'a tie shows the raised value', mutations: [{ file: MODULE, find: 'if (value > best.value * (1 + 1e-12))', replace: 'if (value >= best.value)' }] },
  { name: 'bending peaks counted in PL', mutations: [{ file: SPHERE, find: "!membraneOnly || key.endsWith('mem')", replace: 'true' }] },
  { name: 'PL left on the regular curves', mutations: [{ file: SPHERE, find: 'membraneIntensity: membrane.value,', replace: 'membraneIntensity: si(m.radial[i] + sp, m.tangential[i] + sp, s.shear[i]),' }] },
  { name: 'the choice made without the pressure', mutations: [{ file: SPHERE, find: "highestIntensity(m.radial[i] + sp, deltas('radial', true), m.tangential[i] + sp, deltas('tangential', true), s.shear[i])", replace: "highestIntensity(m.radial[i], deltas('radial', true), m.tangential[i], deltas('tangential', true), s.shear[i])" }] },
  { name: 'on by default', mutations: [{ file: MODULE, find: "return input?.maximumCurves === 'MAXIMUM' ? 'MAXIMUM' : 'REGULAR';", replace: "return input?.maximumCurves === 'REGULAR' ? 'REGULAR' : 'MAXIMUM';" }] },
  { name: 'the direction search ignores the raised values', mutations: [{ file: SEARCH, find: '      if (raised) {', replace: '      if (raised === 0) {' }] },
  { name: 'a raised value keeps its sign when its load turns', mutations: [{ file: SEARCH, find: '(reversed.includes(d.load) ? -d.value : d.value)', replace: 'd.value' }] },
  { name: 'the search counts bending peaks in PL', mutations: [{ file: SEARCH, find: '(d.membrane || !membraneOnly)', replace: 'true' }] },
  { name: 'lost on save: an attachment key', mutations: [{ file: 'src/app/wrc/vessel-model.js', find: "'maximumCurves', ", replace: '' }] },
  { name: 'the gaps not named in the note', mutations: [{ file: MODULE, find: 'return `${WRC_MAXIMUM_CURVES_TEXT}${what}${not}`;', replace: 'return `${WRC_MAXIMUM_CURVES_TEXT}${what}`;' }] },
  { name: 'the raised values not named in the note', mutations: [{ file: MODULE, find: 'return `${WRC_MAXIMUM_CURVES_TEXT}${what}${not}`;', replace: 'return `${WRC_MAXIMUM_CURVES_TEXT}${not}`;' }] },
  { name: 'a curve that met the regular one called a gap', mutations: [{ file: MODULE, find: 'o.above === null || o.above > MET', replace: 'o' }] },
  { name: 'the report without the raised values', mutations: [{ file: REPORT, find: '${rows}${raised}</table>', replace: '${rows}</table>' }] },
  { name: 'the report does not say it was used', mutations: [{ file: REPORT, find: "${sphere && maximumCurvesMode(i) === 'MAXIMUM' ?", replace: '${false ?' }] },
  { name: 'a cylinder\'s report claims it', mutations: [{ file: REPORT, find: "${sphere && maximumCurvesMode(i) === 'MAXIMUM' ?", replace: "${maximumCurvesMode(i) === 'MAXIMUM' ?" }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
