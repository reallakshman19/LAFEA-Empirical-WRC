/**
 * Step E4: allowables by load type (decision 19).
 *
 * Each load case can be given a type, which sets the limits its code check uses. A case is still the full set of
 * loads entered, with the design pressure added; the type only picks the limits (owner, 2026-12-06):
 *  - '' (not set, the default and every older file): as before, Pm <= S, PL <= 1.5 S, and PL + Pb + Q <= SPS
 *    (or PL + Pb <= 1.5 S when load bending is classed as primary);
 *  - SUSTAINED (weight + pressure): Pm <= S, PL <= 1.5 S, PL + Pb <= 1.5 S. The ASME VIII-2 Part 5 primary limits,
 *    with the load bending counted as primary;
 *  - OCCASIONAL (wind, seismic, relief): the sustained limits times k, the occasional factor (default 1.2, as
 *    ASME VIII-1 UG-23(d) allows and WRC programs use; editable, shared by the shell);
 *  - OPERATING (operating / expansion, with thermal): PL + Pb + Q <= SPS on the total, the secondary range, as the
 *    CAESAR II WRC summary checks it.
 * A screening check with the user's allowables, not a full code assessment. Pure functions, no DOM.
 */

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

export const DEFAULT_OCCASIONAL_FACTOR = 1.2;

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
 * With no type the items are exactly the ones used before step E4.
 */
export function codeCheckItems({ S, Sps, SpsIn, bendingClass, pm, pmLabel, membrane, governing, type = '', k = DEFAULT_OCCASIONAL_FACTOR }) {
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
      item('PLPB', `PL + Pb, total (${name}: load bending is primary)`, governing.stressIntensity, governing.location, f * 1.5 * S, `${t}1.5 S`),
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
