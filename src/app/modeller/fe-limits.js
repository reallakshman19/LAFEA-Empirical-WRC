/**
 * Roadmap 2.3: the limits a modeller FE result is held to, as optional inputs of its feature: the load type, the
 * allowable stress S, S_PS and the occasional factor k. A blank one stays blank: the stress categories then say
 * INPUT_REQUIRED and hold the stress to no limit. Only S_PS has a rule when blank (3·S), which the results state. Pure.
 */
const optional = Object.freeze({ optional: true });
/** [key, label, choices, { optional }] as in operation-fields.js. */
export const feLimitFields = Object.freeze([
  ['loadType', 'Load type, for the stress limits (optional)', ['SUSTAINED', 'OCCASIONAL', 'OPERATING'], optional],
  ['allowableS', 'Allowable stress S of the host (MPa), from the code\'s table (optional)', undefined, optional],
  ['allowableSps', 'Limit S_PS for the secondary range (MPa); blank takes 3 S', undefined, optional],
  ['occasionalFactor', 'Occasional factor k, for an occasional load only', undefined, optional],
]);

const blank = (v) => v === undefined || v === null || v === '';

/** The limits as entered, without the blank ones. Throws on a value that cannot be a limit. */
export function readFeLimits(p) {
  const limits = Object.fromEntries(feLimitFields.map(([key]) => [key, p[key]]).filter(([, v]) => !blank(v)));
  if (limits.loadType && !feLimitFields[0][2].includes(limits.loadType)) throw new Error('Select a load type from the list, or leave it blank');
  for (const key of ['allowableS', 'allowableSps']) if (key in limits && !(Number.isFinite(limits[key]) && limits[key] > 0)) throw new Error('The allowable stresses must be above zero, or blank');
  if ('occasionalFactor' in limits && !(Number.isFinite(limits.occasionalFactor) && limits.occasionalFactor >= 1)) throw new Error('The occasional factor k must be 1 or more, or blank');
  return limits;
}

/** The case fields the stress categories read. A blank k is NaN, so that it is asked for: the WRC 537 tab's 1.2 is not assumed here, nor its ASME limits at a pad's edge. */
export function limitsAsCase(limits = {}) {
  return { loadType: limits.loadType ?? '', allowableS: limits.allowableS ?? '', allowableSps: limits.allowableSps ?? '', occasionalFactor: limits.occasionalFactor ?? NaN, padEdgeLimits: 'APP' };
}
