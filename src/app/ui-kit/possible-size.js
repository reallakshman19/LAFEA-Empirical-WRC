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
/**
 * A warning, not a refusal, for a pipe whose wall is less than a thousandth of its outside diameter, or ''. The number is
 * no limit of the check: it is where the app's external pressure check stops too (UG-28, Figure G's last line, Do/t 1000), and the thinnest wall in
 * ASME B36.10M and B36.19M is a 171st, so no pipe of theirs comes near it. A wall typed in metres is always past it: 0.00953 on
 * a 323.8 mm pipe is a 33,977th. `results` is the last sentence: '' where the check has none to show.
 */
export const THIN_WALL_RATIO = 1000;
export function thinWallWarning(outsideDiameter, wall, results = 'The results below are for the wall as typed.') {
  const D = num(outsideDiameter);
  const t = num(wall);
  if (!(D > 0) || !(t > 0) || D / t <= THIN_WALL_RATIO) return '';
  return `Check the wall: ${Number(t.toPrecision(4))} mm is less than a thousandth of the outside diameter, ${shown(D)} mm. The thinnest pipe in ASME B36.10M and B36.19M has a 171st. Was it typed in metres?${results ? ` ${results}` : ''}`;
}

/** The same as a list, to spread into a check's reasons. */
export const wallProblems = (...walls) => walls.map((w) => wallProblem(...w)).filter(Boolean);
