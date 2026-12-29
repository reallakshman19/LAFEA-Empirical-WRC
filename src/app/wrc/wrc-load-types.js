/**
 * Step E4: allowables by load type (decision 19).
 *
 * Each load case can be given a type, which sets the limits its code check uses. A case is still the full set of
 * loads entered, with the design pressure added; the type only picks the limits (owner, 2026-12-06):
 *  - '' (not set, the default and every older file): as before, Pm <= S, PL <= 1.5 S, and PL + Pb + Q <= SPS
 *    (or PL + Pb <= 1.5 S when load bending is classed as primary);
 *  - SUSTAINED (weight + pressure): Pm <= S, PL <= 1.5 S, PL + Pb <= 1.5 S. The ASME VIII-2 Part 5 primary limits,
 *    with the load bending counted as primary;
 *  - OCCASIONAL (wind, seismic, relief): the sustained limits times k, the occasional factor (1 unless another is typed; shared
 *    by the shell). It was 1.2 until 2026-12-29, as ASME VIII-1 UG-23(d) allows; a published description of ASME VIII-2 has 1
 *    (the owner's choice: "Draft it"). A case saved before keeps the 1.2 it holds, and the check says so;
 *  - OPERATING (operating / expansion, with thermal): PL + Pb + Q <= SPS on the total, the secondary range, as the
 *    CAESAR II WRC summary checks it.
 * At a pad's edge a SUSTAINED or OCCASIONAL case follows the ASME table instead (owner, 2026-12-28): Pm and PL as above, and the
 * total as PL + Pb + Q <= SPS, which k does not raise; unless load bending is set primary, which keeps 1.5 S. Only on the WRC 537
 * tab: the pipe shoe tab and the modeller ask for the app's own rule (`padEdgeLimits: 'APP'`).
 *
 * A screening check with the user's allowables, not a full code assessment. Pure functions, no DOM.
 */
import { PAD_EDGE_SOURCE } from '../../core/stress-categories/table-5-6.js';

export const WRC_LOAD_TYPES = Object.freeze({
  '': 'Not set',
  SUSTAINED: 'Sustained',
  OCCASIONAL: 'Occasional',
  OPERATING: 'Operating / expansion',
});

/** What each type checks, in words (the panel, the notes and the report). */
export const WRC_LOAD_TYPE_TEXT = Object.freeze({
  '': 'one rule for every case: Pm ≤ S, PL ≤ 1.5S, PL+Pb+Q ≤ SPS (or PL+Pb ≤ 1.5S if load bending is primary)',
  SUSTAINED: 'Pm ≤ S, PL ≤ 1.5S, PL+Pb ≤ 1.5S (load bending counted as primary)',
  OCCASIONAL: 'Pm ≤ k·S, PL ≤ k·1.5S, PL+Pb ≤ k·1.5S',
  OPERATING: 'PL+Pb+Q ≤ SPS on the total (secondary range)',
});

/** What a sustained or occasional case is held to at a pad's edge, from where, and what a pass rests on (tools/calculix/solid/README.md, section 7). */
export const WRC_PAD_EDGE_TEXT = `At the pad edge a sustained or occasional case is held to the ASME limits instead: PL ≤ 1.5S (times k if occasional) and PL+Pb+Q ≤ SPS, which k does not raise. Source: ${PAD_EDGE_SOURCE}. Before 28 December 2026 the total was held to 1.5S there.`;
export const WRC_PAD_EDGE_CAUTION = 'A pass close to these limits is not proof: on 14 nozzles with a round pad, when WRC 537 only just passed, a solid model was over one of them in up to 48 % of the load mixes tried, by up to 2.3 times.';

/** Whether this input (one location's, or a case's) follows the ASME table at a pad's edge. */
export const padEdgeByTable = (input) => input?.padEdgeLimits !== 'APP' && input?.bendingClass !== 'PB';

export const DEFAULT_OCCASIONAL_FACTOR = 1;
/** The app's own k until 2026-12-29: still in the cases saved until then. */
export const FORMER_OCCASIONAL_FACTOR = 1.2;

/** The type of a load case; anything else (an old file, a blank) is '' (not set). */
export function loadTypeOf(loadCase) {
  const t = loadCase?.loadType;
  return t === 'SUSTAINED' || t === 'OCCASIONAL' || t === 'OPERATING' ? t : '';
}

/** The occasional factor k of the shell; blank is the default. NaN when it is not a number. */
export function occasionalFactor(input) {
  const v = input?.occasionalFactor;
  if (v === '' || v == null) return DEFAULT_OCCASIONAL_FACTOR;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

/** What a k above 1 does to an occasional case, whose rule it is, and why a saved case can hold one; '' for any other case. */
export function occasionalFactorNote(type, k) {
  if (type !== 'OCCASIONAL' || !(k > 1)) return '';
  return `k = ${kText(k)} raises the limits on S and 1.5S of this occasional case by ${kText(100 * (k - 1))} %. ASME VIII-1 UG-23(d) allows 1.2 for wind and seismic loads. `
    + 'ASME VIII-2 takes 1, by a published description of its 2013 edition; Table 5.3 is not yet compared with print. '
    + 'The app filled in 1.2 until 29 December 2026, so a case saved before then can hold it without anyone having typed it.';
}

/** A blocked-reason text when this case needs k and k is not usable, else ''. */
export function occasionalFactorProblem(input) {
  if (loadTypeOf(input) !== 'OCCASIONAL' || !(Number(input?.allowableS) > 0)) return '';
  const k = occasionalFactor(input);
  return k >= 1 ? '' : 'The occasional factor k must be a number of 1 or more.';
}

const kText = (k) => String(Number(k.toFixed(3)));

/**
 * The code-check items for one location. `pm` is the general primary membrane value and `pmLabel` its row label;
 * `membrane` and `governing` are the rows with the highest membrane and total stress intensity.
 * `byTable`: a pad's edge, where the table's secondary limit takes the place of 1.5 S for a sustained or occasional total.
 * With no type the items are exactly the ones used before step E4.
 */
export function codeCheckItems({ S, Sps, SpsIn, bendingClass, pm, pmLabel, membrane, governing, type = '', k = DEFAULT_OCCASIONAL_FACTOR, byTable = false }) {
  const item = (id, label, value, location, limit, limitText) => ({
    id, label, value, location, limit, limitText, ratio: value / limit, pass: value <= limit,
  });
  const spsText = SpsIn > 0 ? 'SPS' : 'SPS = 3 S';
  if (type === 'SUSTAINED' || type === 'OCCASIONAL') {
    const f = type === 'OCCASIONAL' ? k : 1;
    const t = type === 'OCCASIONAL' ? `${kText(k)} × ` : '';
    const name = type === 'OCCASIONAL' ? 'occasional' : 'sustained';
    return [
      item('PM', pmLabel, pm, '—', f * S, `${t}S`),
      item('PL', 'PL, local primary membrane', membrane.membraneIntensity, membrane.location, f * 1.5 * S, `${t}1.5 S`),
      byTable
        ? item('PLPBQ', `PL + Pb + Q, total (${name}, pad edge: ASME secondary limit)`, governing.stressIntensity, governing.location, Sps, spsText)
        : item('PLPB', `PL + Pb, total (${name}: load bending is primary)`, governing.stressIntensity, governing.location, f * 1.5 * S, `${t}1.5 S`),
    ];
  }
  if (type === 'OPERATING') {
    return [item('PLPBQ', 'PL + Pb + Q, total (operating: secondary range)', governing.stressIntensity, governing.location, Sps, spsText)];
  }
  return [
    item('PM', pmLabel, pm, '—', S, 'S'),
    item('PL', 'PL, local primary membrane', membrane.membraneIntensity, membrane.location, 1.5 * S, '1.5 S'),
    bendingClass === 'Q'
      ? item('PLPBQ', 'PL + Pb + Q, total', governing.stressIntensity, governing.location, Sps, spsText)
      : item('PLPB', 'PL + Pb, total (load bending treated as primary)', governing.stressIntensity, governing.location, 1.5 * S, '1.5 S'),
  ];
}
