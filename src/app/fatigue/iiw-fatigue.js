/**
 * Fatigue screening from the structural hot-spot stresses the shell FE already reads (roadmap 3.2). Pure: no DOM.
 *
 * The method is the IIW recommendations' structural hot-spot route (Hobbacher, "Recommendations for Fatigue Design of
 * Welded Joints and Components", IIW document XIII-2460-13 / XV-1440-13, 2nd edition, Springer 2016), chosen as the
 * default because the FE's hot spot IS that route's stress: read 0.4·t and 1.0·t from the weld toe and carried in a
 * straight line to it (the same two points, src/app/joint/joints.js HOT_SPOT_BASIS). The ASME VIII-2 5.5 routes need
 * other stresses (5.5.3 a peak stress with a fatigue strength reduction factor; 5.5.5 the equivalent structural stress
 * range of the through-wall section with its own master curve), so they are not built here; the owner can ask for one.
 *
 * What it does, for one hot spot:
 *  - the stress range Δσ is the principal hot-spot stress within 60° of the perpendicular to the weld toe, never less than
 *    the stress straight across it (hot-spot-range.js). From zero to the typed loads, each load cycling on its own: the
 *    largest over every way of giving the loads their signs. Between two load states: the signs are kept;
 *  - the pipe's own beam stress is NOT taken away: it is part of the structural stress at the toe (the tables beside
 *    Kellogg take it away only to compare like with like);
 *  - the S-N curve: N = 2·10⁶·(FAT_d / Δσ)^3 down to the knee at 10⁷ cycles, then slope 22 (no fatigue limit), with
 *    FAT_d = FAT · f(t) / γM (constant amplitude; IIW_CURVE_BASIS says where it was read);
 *  - f(t) = (25 / t)^n for a wall thicker than 25 mm, n = 0.3 (as-welded toes of fillet welded attachments), else 1;
 *  - no mean stress or post-weld treatment benefit (f(R) = 1, as-welded with high residual stress), steel, in air,
 *    below 100 °C: the Miner sum D = n / N against 1 for cycles of one size. For a range that is part of a history of mixed
 *    sizes the curve goes on at slope 5 past the knee, and the sum is held to 0.5 (IIW_AMPLITUDES);
 *  - a class for each hot spot: the one chosen for the screen, or its own;
 *  - only a hot spot whose range passed the three-mesh convergence verdict (roadmap 1.1) gets cycles, damage and a
 *    verdict. One that is not converged, singular or not judged gets that flag alone: life goes with the stress cubed,
 *    so a stress that may still move says nothing about the cycles.
 * A screen, not a code assessment: it says how many cycles the hot spot would take, and whether the typed cycles fit.
 */

/** The two hot-spot classes the recommendations give for fillet welded joints (their table of structural hot-spot S-N classes). */
export const IIW_HOT_SPOT_CLASSES = Object.freeze([
  Object.freeze({ id: 'FAT90', fat: 90, name: 'FAT 90: load-carrying fillet weld (the weld carries the load into the pipe)' }),
  Object.freeze({ id: 'FAT100', fat: 100, name: 'FAT 100: non-load-carrying fillet weld, or a butt weld' }),
]);
/** The default: a trunnion, shoe or branch weld carries the load, so FAT 90. */
export const IIW_DEFAULT_CLASS = 'FAT90';

/** The characteristic S-N curve for steel, normal stress (2 million cycles at FAT, slope 3 to the knee, then 22). */
export const IIW_CURVE = Object.freeze({ referenceCycles: 2e6, slope: 3, kneeCycles: 1e7, slopeAfterKnee: 22 });
/**
 * Cycles of one size, or a range out of a history of mixed sizes: the slope past the knee and the Miner sum allowed. Slope 22
 * for constant amplitude: the IIW's 2008 edition, section 3.2. Slope 5 and the sum 0.5 for variable amplitude: as Leitner et
 * al. give them from the IIW recommendations, Welding in the World (2020), doi 10.1007/s40194-020-00946-8.
 */
export const IIW_AMPLITUDES = Object.freeze([
  Object.freeze({ id: 'CONSTANT', slopeAfterKnee: 22, damageLimit: 1, name: 'Cycles of one size: slope 22 past 10⁷ cycles, damage sum up to 1' }),
  Object.freeze({ id: 'VARIABLE', slopeAfterKnee: 5, damageLimit: 0.5, name: 'Part of a history of mixed sizes: slope 5 past 10⁷ cycles, damage sum up to 0.5' }),
]);
export const IIW_DEFAULT_AMPLITUDE = 'CONSTANT';
const amplitudeOf = (id) => IIW_AMPLITUDES.find((a) => a.id === (id || IIW_DEFAULT_AMPLITUDE)) ?? null;

/** Thickness correction: reference 25 mm, exponent 0.3 for as-welded toes of attachments and T-joints. */
export const IIW_THICKNESS = Object.freeze({ reference: 25, exponent: 0.3 });
export const IIW_DEFAULT_GAMMA_M = 1;
export const IIW_SOURCE = 'IIW recommendations for fatigue design of welded joints (Hobbacher, 2nd edition 2016): structural hot-spot route';

/**
 * Where the curve's numbers were read, shown on every screen. The 2nd edition (2016) itself has not been opened for this
 * app: the knee and slope 22 were read on 2026-12-24 in the IIW's 2008 edition (section 3.2: a constant amplitude knee at
 * 10⁷ cycles; section 3.2 and figure (3.2)-2: no fatigue limit is assumed, the curve goes on about 10 % lower per decade,
 * slope 22), with the hot-spot classes (table {3.3}-1) and the thickness rule (section 3.5.2.1, table {3.5}-1).
 */
export const IIW_CURVE_BASIS = 'Curve, classes and thickness rule read in the IIW\'s 2008 edition (IIW-1823-07, sections 3.2, 3.3 and 3.5.2). The 2016 edition was not opened: check the curve past 10⁷ cycles in it before relying on lives that long.';

export const FATIGUE_LIMITS = Object.freeze([
  'Fatigue screen by the IIW structural hot-spot route, from this app\'s shell FE hot spots: not a code fatigue assessment (no ASME VIII-2 5.5, B31.3 or EN 13445 check).',
  'From zero to the typed loads, each load is taken to cycle on its own: the largest range over every sign the loads can have. Between two load states the signs are kept, and only those two states are compared.',
  'The range is the principal stress within 60° of the perpendicular to the weld toe, never less than the stress straight across it. The beam stress of the pipe is kept in. No pressure in the FE, so a pressure range is not in it.',
  'Steel in air below 100 °C, as-welded (no mean stress or toe treatment benefit). One stress range at a time: for cycles of mixed size, add up the damage of every range yourself and hold the sum to 0.5.',
  'A hot spot that has not passed the convergence verdict on three meshes gets no cycles and no verdict.',
  'The IIW also holds the hot-spot range to twice the yield strength. No yield strength is asked for here, so that is not checked.',
  'The thickness correction uses the wall at the hot spot. The IIW\'s effective thickness also looks at the attachment\'s length between weld toes, and that is not worked out here.',
  'The hot spot is a thin-shell reading on the mid-surface: the weld\'s own throat and root are not checked.',
]);

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** f(t): 1 up to 25 mm, (25 / t)^0.3 above. */
export function thicknessFactor(thickness, { reference = IIW_THICKNESS.reference, exponent = IIW_THICKNESS.exponent } = {}) {
  if (!(thickness > 0)) throw new RangeError('The wall thickness at the hot spot must be above zero.');
  return thickness > reference ? (reference / thickness) ** exponent : 1;
}

/** The design class: FAT · f(t) / γM, MPa at 2 million cycles. */
export function designFat({ fat, thickness, gammaM = IIW_DEFAULT_GAMMA_M }) {
  if (!(fat > 0)) throw new RangeError('The fatigue class must be above zero.');
  if (!(gammaM >= 1)) throw new RangeError('The partial safety factor γM must be 1 or more.');
  return (fat * thicknessFactor(thickness)) / gammaM;
}

/** The stress range at the knee (10⁷ cycles) of a design class. */
export const kneeRange = (fatD) => fatD * (IIW_CURVE.referenceCycles / IIW_CURVE.kneeCycles) ** (1 / IIW_CURVE.slope);

/** Cycles to failure at a stress range Δσ (MPa) on the design curve; Infinity for no range. */
export function allowableCycles(range, fatD, { slopeAfterKnee = IIW_CURVE.slopeAfterKnee } = {}) {
  if (!(range >= 0)) throw new RangeError('The stress range must be zero or more.');
  if (range === 0) return Infinity;
  const knee = kneeRange(fatD);
  return range >= knee
    ? IIW_CURVE.referenceCycles * (fatD / range) ** IIW_CURVE.slope
    : IIW_CURVE.kneeCycles * (knee / range) ** slopeAfterKnee;
}

/** The stress range the design curve allows for a number of cycles (the inverse of allowableCycles). */
export function allowableRange(cycles, fatD, { slopeAfterKnee = IIW_CURVE.slopeAfterKnee } = {}) {
  if (!(cycles > 0)) throw new RangeError('The number of cycles must be above zero.');
  return cycles <= IIW_CURVE.kneeCycles
    ? fatD * (IIW_CURVE.referenceCycles / cycles) ** (1 / IIW_CURVE.slope)
    : kneeRange(fatD) * (IIW_CURVE.kneeCycles / cycles) ** (1 / slopeAfterKnee);
}

/** The range that n cycles allow, up to the damage sum the amplitude allows. */
export const allowedLoadRange = (n, fatD, amplitude = amplitudeOf()) => allowableRange(n / amplitude.damageLimit, fatD, amplitude);

/** The class of one hot spot: its own (settings['class:' + id]), or the screen's. */
export const classOf = (settings, id) => IIW_HOT_SPOT_CLASSES.find((c) => c.id === (settings[`class:${id}`] || settings.classId || IIW_DEFAULT_CLASS)) ?? null;

/** The screen's settings as typed: { cycles (blank allowed), classId, gammaM, amplitude }; returns the problems in words. */
export function fatigueSettingsProblems({ cycles, classId = IIW_DEFAULT_CLASS, gammaM = IIW_DEFAULT_GAMMA_M, amplitude }) {
  const out = [];
  if (cycles !== null && cycles !== undefined && cycles !== '' && !(Number(cycles) > 0)) out.push('The number of load cycles must be above zero.');
  if (!IIW_HOT_SPOT_CLASSES.some((c) => c.id === classId)) out.push('Choose a fatigue class.');
  if (!(Number(gammaM) >= 1)) out.push('γM must be 1 or more.');
  if (!amplitudeOf(amplitude)) out.push('Choose how the load cycles.');
  return out;
}

/**
 * Screens hot spots. rows: [{ id, label, range (MPa), thickness (mm), verdict? (the convergence verdict word of the
 * range: 'PASS', 'NOT_CONVERGED', 'SINGULAR', 'NOT_JUDGED', or undefined) }]. settings: { cycles (number or blank),
 * classId, gammaM, amplitude, 'class:<row id>' (a hot spot's own class) }. Returns { ok, problems, amplitude, rows: [{ ...,
 * cls, thicknessFactor, fatD, knee, allowable (cycles, up to the damage sum allowed), allowedRange (at the typed cycles),
 * damage (n / N), status }], governing, status }.
 * A row's status: 'NO_VERDICT' (its verdict is not 'PASS': no cycles, allowed range or damage are given), else 'OK' (fits),
 * 'FAILS' (D over the sum allowed) or 'NO_CYCLES' (none typed: only the allowable cycles are given). The screen's: 'FAILS' when any
 * row fails; 'NO_CYCLES' when none are typed and at least one row has cycles to show; 'NO_VERDICT' when any other row has
 * none; 'OK' when every row fits. governing: the row with the fewest cycles of those that have any, or null.
 * withhold: the tab does not read every place where the weld is stressed (not-read.js). A row that fails still does; any other gets 'NOT_ALL_READ', with
 * no cycles, allowed range or damage, and so does the screen when none fails.
 */
export function screenFatigue(rows, settings = {}, { withhold = false } = {}) {
  const { cycles, gammaM = IIW_DEFAULT_GAMMA_M } = settings;
  const amplitude = amplitudeOf(settings.amplitude);
  const problems = fatigueSettingsProblems(settings);
  if (rows.some((r) => !classOf(settings, r.id))) problems.push('Choose a fatigue class for each hot spot.');
  if (problems.length) return { ok: false, problems: [...new Set(problems)], amplitude, rows: [], governing: null, status: null };
  const n = cycles === '' || cycles === null || cycles === undefined ? null : Number(cycles);
  const unread = rows.some((r) => r.unread);
  const out = rows.filter((r) => r.unread || finite(r.range)).map((r) => {
    const cls = classOf(settings, r.id);
    const fatD = designFat({ fat: cls.fat, thickness: r.thickness, gammaM: Number(gammaM) });
    const base = { ...r, range: Math.abs(r.range), cls, thicknessFactor: thicknessFactor(r.thickness), fatD, knee: kneeRange(fatD) };
    if (r.verdict !== 'PASS') return { ...base, allowable: null, allowedRange: null, damage: null, status: 'NO_VERDICT' };
    const life = allowableCycles(base.range, fatD, amplitude);
    const damage = n === null ? null : n / life;
    const status = n === null ? 'NO_CYCLES' : damage > amplitude.damageLimit ? 'FAILS' : 'OK';
    if (withhold && status !== 'FAILS') return { ...base, allowable: null, allowedRange: null, damage: null, status: 'NOT_ALL_READ' };
    return { ...base, allowable: life * amplitude.damageLimit, allowedRange: n === null ? null : allowedLoadRange(n, fatD, amplitude), damage, status };
  });
  // A hot spot that cannot be read may be the one that governs, so none is named then.
  const governing = unread ? null : out.filter((r) => r.allowable !== null).reduce((a, b) => (a === null || b.allowable < a.allowable ? b : a), null);
  const status = !out.length ? null : out.some((r) => r.status === 'FAILS') ? 'FAILS'
    : withhold ? 'NOT_ALL_READ' : n === null && governing ? 'NO_CYCLES' : out.some((r) => r.status === 'NO_VERDICT') ? 'NO_VERDICT' : 'OK';
  return { ok: true, problems: [], amplitude, cycles: n, rows: out, governing, status };
}

export const FATIGUE_STATUS_WORDS = Object.freeze({
  OK: 'Fits: every hot spot takes the typed cycles, and each has converged on the mesh.',
  NO_VERDICT: 'No fatigue verdict: at least one hot spot could not be read or has not passed the convergence check on three meshes, so its cycles are not given.',
  NOT_ALL_READ: 'No fatigue verdict: this screen does not read every place where the weld is stressed (see the warning above), so no cycles are given.',
  FAILS: 'Does not fit: at least one hot spot takes fewer cycles than typed.',
  NO_CYCLES: 'No load cycles typed: the cycles each converged hot spot would take are shown.',
});
