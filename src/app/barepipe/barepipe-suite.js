/**
 * Bare pipe on a bearing, the validation suite: runs each case of barepipe-suite-cases.js through the app's own
 * functions and sets the result beside the source's value. Used by scripts/wrc-bare-pipe-suite-check.mjs and the
 * record (barepipe-record.js). Pure: no DOM.
 */
import { BARE_PIPE_SUITE_CASES } from './barepipe-suite-cases.js';
import { barePipeHandCheck } from './barepipe-hand.js';
import { cylinderSeries } from './barepipe-series.js';
import { judge } from '../project/suite-judge.js';

function workbookActual(inputs) {
  const h = barePipeHandCheck(inputs);
  return { f: h.f, S: h.S, allowable: h.allowable };
}

function seriesActual({ R, t, Lp, E, nu, m, n }) {
  const loads = [{ x0: Lp / 2, theta0: 0, c1: 0, c2: 0, F: 1 }, { x0: Lp / 2, theta0: Math.PI, c1: 0, c2: 0, F: 1 }];
  return { w: cylinderSeries({ R, t, Lp, E, nu, loads, points: [{ x: Lp / 2, theta: 0 }], m, n })[0].w };
}

const ACTUAL = Object.freeze({ WORKBOOK: workbookActual, SERIES: seriesActual });

/** Every case with every check judged. `cases` may be swapped (the falsifiers do). */
export function runBarePipeSuite(cases = BARE_PIPE_SUITE_CASES) {
  return cases.map((c) => {
    const actual = ACTUAL[c.kind](c.inputs);
    const checks = c.checks.map((k) => judge(k, actual[k.key]));
    return { id: c.id, kind: c.kind, label: c.label, source: c.source, checks, pass: checks.every((k) => k.pass) };
  });
}
