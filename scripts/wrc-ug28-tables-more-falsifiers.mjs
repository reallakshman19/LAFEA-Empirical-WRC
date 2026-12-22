/**
 * Falsifiers for scripts/wrc-ug28-tables-more-check.mjs: each breaks Table G to Do/t 1000, its gap fill or Table CS-2
 * in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const UG = 'src/app/extpressure/ug28.js';
const TAB = 'src/app/extpressure/ug28-tables-more.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-ug28-tables-more-check.mjs';
export const FALSIFIERS = [
  one('a new Table G cell mistyped by one digit', TAB, "[8.0, 0.0000189, 'S6']", "[8.0, 0.0000198, 'S6']"),
  one('a CS-2 cell mistyped', TAB, '[0.00250, 82.7]', '[0.00250, 87.2]'),
  one('a CS-2 curve with the wrong E', TAB, '{ t: 370, E: 169000,', '{ t: 370, E: 196000,'),
  one('the gaps list dropped', UG, 'gaps: r.gaps, tail: r.tail', 'gaps: [], tail: r.tail'),
  one('rows that stop early read flat past their end', UG, 'gaps: r.gaps, tail: r.tail', 'gaps: r.gaps, tail: false'),
  one('the gap fill not anchored to the table', UG, '      return { A: figureGTheoryA(row.doT, lOverDo) * r, filled: true };', '      return { A: figureGTheoryA(row.doT, lOverDo), filled: true };'),
  one('the gap fill anchored at its first end only', UG, 'const r = Math.exp(ln(ratioAt(p1)) + f * (ln(ratioAt(p2)) - ln(ratioAt(p1))));', 'const r = ratioAt(p1) + 0 * f * ratioAt(p2);'),
  one('a gap filled log-log, not from Figure G', UG, '      return { A: figureGTheoryA(row.doT, lOverDo) * r, filled: true };', '      return { A: Math.exp(ln(p1[1]) + f * (ln(p2[1]) - ln(p1[1]))) + 0 * r, filled: true };'),
  one('a row\'s tail filled without its anchor', UG, 'return { A: figureGTheoryA(row.doT, lOverDo) * ratioAt(last), filled: true };', 'return { A: figureGTheoryA(row.doT, lOverDo), filled: true };'),
  one('a filled A not flagged', UG, '    return { A: figureGTheoryA(row.doT, lOverDo) * ratioAt(last), filled: true };', '    return { A: figureGTheoryA(row.doT, lOverDo) * ratioAt(last), filled: false };'),
  one('the warning left off a filled A', UG, '    notes.push(UG28_FILLED_WARNING);\n', ''),
  one('a fill not refused when not asked for', UG, "    if (!allowTheory) throw new Error(`Do/t ${doT.toFixed(1)}, L/Do", "    if (false) throw new Error(`Do/t ${doT.toFixed(1)}, L/Do"),
  one('CS-2 left of the line with the typed E, not its own', UG, 'const E = temps[0].E > 0 ? Etable : elasticModulus > 0 ? elasticModulus : Etable;', 'const E = elasticModulus > 0 ? elasticModulus : Etable;'),
  one('CS-2 below 150 °C refused', UG, 'if (chart.firstCurveUpTo && T < temps[0].t) T = temps[0].t;', 'if (false) T = temps[0].t;'),
  one('CS-2 not offered as a material table', UG, "export const MATERIAL_CHARTS = Object.freeze({ ...MATERIAL_TABLES, 'CS-2': CS2_TABLE });", 'export const MATERIAL_CHARTS = Object.freeze({ ...MATERIAL_TABLES });'),
];

if (isMain(import.meta.url)) {
  runFalsifiers(CHECK, FALSIFIERS, { timeout: 120000 });
}
