/**
 * Sizes that cannot exist, refused by every hand check that would otherwise compute with them (docs/TABS-2-TO-7-REVIEW.md):
 * a pipe whose wall is half its outside diameter or more has no hole, so it is no pipe. The formulas do not notice: a
 * 200 mm wall on a 323.8 mm pipe passed. The words name both numbers, because the usual cause is a unit (metres for mm)
 * or a slipped digit. Pure: no DOM. mm.
 */
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const shown = (v) => String(Number(Number(v).toFixed(4)));

/** The sentence that refuses the wall of `name` ('The run pipe'), or '' when the wall fits or a number is missing. */
export function wallProblem(name, outsideDiameter, wall) {
  const D = num(outsideDiameter);
  const t = num(wall);
  if (!(D > 0) || !(t > 0) || t < D / 2) return '';
  return `${name} cannot exist: its wall, ${shown(t)} mm, is not less than half its outside diameter, ${shown(D)} mm. Check both numbers and their unit.`;
}
/** The same as a list, to spread into a check's reasons. */
export const wallProblems = (...walls) => walls.map((w) => wallProblem(...w)).filter(Boolean);
