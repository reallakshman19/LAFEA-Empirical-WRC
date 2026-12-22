/**
 * Pipe shoe, the validation suite: runs each case of shoe-suite-cases.js through the app's own functions (the ones the
 * Pipe shoe tab runs) and sets the result beside the source's value. Used by scripts/shoe-record-suite-check.mjs and
 * the record (shoe-record.js). Pure: no DOM.
 */
import { KELLOGG_TOTAL_LIMIT_MPA, allowableFor, runShoeCase } from './shoe-case.js';
import { padOutline } from './shoe-kellogg.js';
import { SHOE_SUITE_CASES } from './shoe-suite-cases.js';
import { judge } from '../project/suite-judge.js';

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const outlineValues = (o) => ({ IL: o.IL, IC: o.IC, ZL: o.IL / o.cL, ZC: o.IC / o.cC, length: o.length });

/** The case checked, or an Error naming why it could not be. */
function run(c, change = {}) {
  const r = runShoeCase({ ...c, ...change });
  if (!r.ok) throw new Error(`The suite's case cannot run: ${(r.problems ?? []).join(' ')}`);
  return r;
}

const places = (r) => Object.fromEntries(r.cases[0].kellogg.places.map((p) => [p.id, p]));

function outlineActual(inputs) {
  return { shoe: outlineValues(run(inputs).outline), pad: outlineValues(padOutline(inputs.pad)) };
}

function lineLoadsActual(inputs) {
  const p = places(run(inputs));
  return { shoe: p.SHOE.lineLoads, pad: p.PAD_EDGE.lineLoads };
}

function padEdgeActual(inputs) {
  const p = places(run(inputs)).PAD_EDGE;
  return { T: p.T, SL: p.SL, SLbending: places(run(inputs, { pressure: 0 })).PAD_EDGE.SL };
}

function kelloggHandActual(inputs) {
  const p = places(run(inputs));
  const thermal = places(run(inputs, { cases: [{ ...inputs.cases[0], kind: 'THERMAL' }] })).SHOE;
  return { shoe: { SL: p.SHOE.SL, SC: p.SHOE.SC, SCthermal: thermal.SC }, pad: { SC: p.PAD_EDGE.SC } };
}

function limitActual({ Sc, Sh, a, b }) {
  return { allowable: allowableFor('HYDROTEST', { rules: { HYDROTEST: { a, b } }, cap: KELLOGG_TOTAL_LIMIT_MPA }, { Sc, Sh }) };
}

function weldActual(inputs) {
  const w = run(inputs).cases[0].weld;
  const pick = (part) => ({ Z_L: part.Z_L, Z_C: part.Z_C, A: part.A, longitudinal: part.longitudinal, circumferential: part.circumferential });
  return { weld: pick(w.weld), section: pick(w.section) };
}

const ACTUAL = Object.freeze({
  CRF_OUTLINE: outlineActual, CRF_LINE_LOADS: lineLoadsActual, CRF_PAD_EDGE: padEdgeActual,
  KELLOGG_HAND: kelloggHandActual, KELLOGG_LIMIT: limitActual, WELD_HAND: weldActual,
});

/** Every case with every check judged. `cases` may be swapped (the falsifiers do). */
export function runShoeSuite(cases = SHOE_SUITE_CASES) {
  return cases.map((c) => {
    const actual = ACTUAL[c.kind](c.inputs);
    const checks = c.checks.map((k) => judge(k, get(actual, k.key)));
    return { id: c.id, kind: c.kind, label: c.label, source: c.source, checks, pass: checks.every((k) => k.pass) };
  });
}
