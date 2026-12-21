/**
 * Pipe trunnion, the validation suite: runs each case of trunnion-suite-cases.js through the app's own functions and
 * sets the result beside the source's value. Used by scripts/wrc-pipe-trunnion-suite-check.mjs and by the record
 * (trunnion-record.js). Pure: no DOM.
 */
import { TRUNNION_SUITE_CASES } from './trunnion-suite-cases.js';
import { circleLineLoads, junctionMoments, trunnionSection } from './trunnion-kellogg.js';
import { weldRing, weldRingStresses, weldScreeningLoad } from './trunnion-weld.js';
import { kelloggStresses } from '../shoe/shoe-kellogg.js';

/** The app's values for a weld-ring case, keyed as its checks. */
function weldRingActual(inputs) {
  const r = weldRing(inputs.trunnionDiameter, inputs.leg);
  const out = { a: r.a, A: r.A, I: r.I, Z: r.Z, J: r.J };
  for (const m of ['CS', 'SS']) {
    const load = weldScreeningLoad(r, inputs.arm, inputs.limits[m]);
    const s = weldRingStresses(r, { M: load.least * inputs.arm, V: load.least });
    Object.assign(out, {
      [`${m}.bending`]: load.bending / 1000, [`${m}.shear`]: load.shear / 1000, [`${m}.combined`]: load.combined / 1000,
      [`${m}.sigmaB`]: s.normal, [`${m}.tau`]: s.shear, [`${m}.sigmaEq`]: s.equivalent,
    });
  }
  return out;
}

function memberActual(inputs) {
  const sec = trunnionSection(inputs.outsideDiameter, inputs.wall);
  const m = junctionMoments(inputs.loads, inputs.arm);
  const bending = Math.hypot(m.ML, m.MC) / sec.Z;
  return { d: sec.d, A: sec.A, I: sec.I, Z: sec.Z, bending, S: bending + Math.abs(m.FA) / sec.A };
}

function lineLoadsActual(inputs) {
  const out = {};
  for (const [place, r] of Object.entries(inputs.radii)) {
    const f = circleLineLoads(r, inputs.loads);
    Object.assign(out, { [`${place}.fA`]: f.fA, [`${place}.fL`]: f.fL, [`${place}.fC`]: f.fC });
  }
  return out;
}

function kelloggAlongActual(inputs) {
  const f = circleLineLoads(inputs.r, inputs.loads);
  return { ...f, SLbending: kelloggStresses(f, { t: inputs.t, R: inputs.R, P: 0 }).SL };
}

const ACTUAL = Object.freeze({ WELD_RING: weldRingActual, MEMBER: memberActual, LINE_LOADS: lineLoadsActual, KELLOGG_ALONG: kelloggAlongActual });

/** One check's verdict: the difference against the tolerance (relative when the check says so). */
export function judge(check, actual) {
  const diff = actual - check.expected;
  const measure = check.relative ? Math.abs(diff) / Math.abs(check.expected) : Math.abs(diff);
  return { ...check, actual, diff, pass: Number.isFinite(actual) && measure <= check.tolerance };
}

/** Every case with every check judged. `cases` may be swapped (the falsifiers do). */
export function runTrunnionSuite(cases = TRUNNION_SUITE_CASES) {
  return cases.map((c) => {
    const actual = ACTUAL[c.kind](c.inputs);
    const checks = c.checks.map((k) => judge(k, actual[k.key]));
    return { id: c.id, kind: c.kind, label: c.label, source: c.source, checks, pass: checks.every((k) => k.pass) };
  });
}
