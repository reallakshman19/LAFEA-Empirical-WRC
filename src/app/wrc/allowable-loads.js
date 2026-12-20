/**
 * Step L2 (decision 24): allowable loads and what to change, for one attachment.
 *
 * Why a search is exact here: the WRC 537 stresses at each point are linear in the loads, and the pressure stress
 * does not change with them. So at each point the stress state is affine in a factor k on the loads, and its
 * Tresca stress intensity (σ3 = 0 at the surface) is max(σ1, 0) − min(σ2, 0), a convex function of k. The code
 * check's values are maxima of such intensities over the points and the locations, the same over the attachment's own
 * wall, the pressure-only Pm, or the shear alone (the length of the shear force plus the torsion, proportional to k), so the
 * check's worst ratio is convex in k as well; so is its largest over every sign combination of the loads (the "worst of
 * every direction" option), a maximum of such ratios. The k that pass therefore form one interval around 0 (when the
 * pressure alone passes), and bisection finds its end.
 *
 * - scaleLimit(input, loads): how far a load case can be scaled before the check fails;
 * - loadLimits(input, directions): the largest of each single load on its own (+ and −), others zero, the
 *   pressure and the load type of the case kept;
 * - thicknessToPass(inputs, field): the first shell (or pad) thickness, in steps, at which every load case of every
 *   attachment given passes.
 *
 * Every number comes from the unchanged calculator (calculateWrcAttachment, calculateWrc537Cases); nothing here
 * is a new method. Loads are in the attachment's own force and moment units. Pure: no DOM.
 */
import { calculateWrc537Cases, calculateWrcAttachment } from './wrc-calc.js';
import { GLOBAL_KEYS, frameAt, toWrcLoads } from './vessel-axes.js';
import { unitSystem } from './wrc-units.js';

export const WRC_LOAD_KEYS = Object.freeze(['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt']);
/** Relative tolerance of the bisection: the factor found passes, and 1 + this fails. */
export const LIMIT_TOLERANCE = 1e-4;
const MAX_FACTOR = 1e9;

const scaled = (loads, k) => Object.fromEntries(WRC_LOAD_KEYS.map((key) => [key, k * (Number(loads?.[key]) || 0)]));

/** The code check of one load case with `loads`: { ratio, worst } or { blocked, reasons } or { noCheck }. */
function checkWith(input, loads) {
  const r = calculateWrcAttachment({ ...input, loads });
  if (!r.ok) return { blocked: true, reasons: r.reasons };
  if (!r.codeCheck) return { noCheck: true };
  return { ratio: r.codeCheck.worst.ratio, worst: r.codeCheck.worst };
}

/**
 * The largest factor k ≥ 0 for which `loads` × k pass the code check of `input` (its pressure, allowables and
 * load type). Returns { status, factor?, worst?, ratio?, reasons? }:
 * - OK: `factor` passes, `worst` is the check item that fails just past it, `ratio` the worst ratio at k = 1;
 * - NO_CHECK: no allowable S entered, so there is nothing to pass;
 * - BLOCKED: WRC 537 does not cover this attachment (`reasons`);
 * - PRESSURE_FAILS: the pressure alone fails the check, so no load passes;
 * - NO_LOADS: every load is zero; NO_LIMIT: no limit below 1e9 times the loads.
 */
export function scaleLimit(input, loads, { tolerance = LIMIT_TOLERANCE } = {}) {
  if (WRC_LOAD_KEYS.every((key) => !(Number(loads?.[key]) || 0))) return { status: 'NO_LOADS' };
  const zero = checkWith(input, scaled(loads, 0));
  if (zero.blocked) return { status: 'BLOCKED', reasons: zero.reasons };
  if (zero.noCheck) return { status: 'NO_CHECK' };
  if (zero.ratio > 1) return { status: 'PRESSURE_FAILS', worst: zero.worst };
  const one = checkWith(input, scaled(loads, 1));
  let lo = 0;
  let hi = 1;
  let at = one;
  while (at.ratio <= 1) {
    lo = hi;
    hi *= 2;
    if (hi > MAX_FACTOR) return { status: 'NO_LIMIT', ratio: one.ratio };
    at = checkWith(input, scaled(loads, hi));
  }
  while (hi - lo > tolerance * hi) {
    const mid = (lo + hi) / 2;
    if (checkWith(input, scaled(loads, mid)).ratio <= 1) lo = mid; else hi = mid;
  }
  return { status: 'OK', factor: lo, worst: checkWith(input, scaled(loads, hi)).worst, ratio: one.ratio };
}

/** One unit of each WRC 537 load, or of each global load converted with the attachment's frame. */
export function loadDirections(input, axes = 'WRC') {
  if (axes === 'GLOBAL') {
    const frame = frameAt(input.axes, input.attachmentAngle);
    return GLOBAL_KEYS.map((key) => ({ key, loads: toWrcLoads({ [key]: 1 }, frame) }));
  }
  return WRC_LOAD_KEYS.map((key) => ({ key, loads: { [key]: 1 } }));
}

/**
 * Each load on its own, the others zero: the largest positive and negative value that passes, in the
 * attachment's units (a unit load times the factor). Returns [{ key, plus, minus }], each side a scaleLimit
 * result with `value` (= factor) when it is OK.
 */
export function loadLimits(input, directions, options) {
  return directions.map(({ key, loads }) => {
    const side = (sign) => {
      const r = scaleLimit(input, scaled(loads, sign), options);
      return r.status === 'OK' ? { ...r, value: r.factor } : r;
    };
    return { key, plus: side(1), minus: side(-1) };
  });
}

/** The thickness step, in mm like every stored length: 0.5 mm in SI, 1/16 in (1.5875 mm) in US units. */
export const thicknessStep = (input) => (unitSystem(input).id === 'US' ? 25.4 / 16 : 0.5);

/**
 * The first value of `field` (shellThickness or padThickness, in mm: lengths are stored in mm whatever the display
 * units), from the present one upward on a grid of `step` (thicknessStep) and at most `steps` steps, at which every
 * load case of every input passes the code check. `inputs` is one attachment's input (with its loadCases) or a
 * list of them: the shell is shared, so its thickness is checked on every attachment. Returns { status, value? }:
 * PASSES (already passes), FOUND (`value`), NONE (not within the steps), BLOCKED (WRC 537 does not cover an
 * attachment there before all pass: `value` is where), NO_CHECK (no allowable S), WALL (an attachment's
 * own wall fails its check, which no shell or pad thickness changes).
 */
export function thicknessToPass(inputs, field, { step, steps = 200 } = {}) {
  const list = Array.isArray(inputs) ? inputs : [inputs];
  const verdict = (value) => {
    let pass = true;
    for (const input of list) {
      const batch = calculateWrc537Cases({ ...input, [field]: value });
      if (!batch.allCalculated) return 'BLOCKED';
      if (!batch.codeCheck) return 'NO_CHECK';
      if (batch.cases.some((c) => c.result.codeCheck?.wall?.pass === false)) return 'WALL';
      pass &&= batch.codeCheck.pass;
    }
    return pass ? 'PASS' : 'FAIL';
  };
  const grid = step ?? thicknessStep(list[0]);
  const now = Number(list[0]?.[field]);
  if (!(now > 0)) return { status: 'NONE' };
  const first = verdict(now);
  if (first === 'NO_CHECK' || first === 'WALL') return { status: first };
  if (first === 'PASS') return { status: 'PASSES' };
  if (first === 'BLOCKED') return { status: 'BLOCKED', value: now };
  const start = Math.floor(now / grid + 1e-9) * grid;
  for (let i = 1; i <= steps; i += 1) {
    const value = Math.round((start + i * grid) * 1e6) / 1e6;
    const v = verdict(value);
    if (v === 'PASS') return { status: 'FOUND', value };
    if (v === 'BLOCKED') return { status: 'BLOCKED', value };
  }
  return { status: 'NONE' };
}
