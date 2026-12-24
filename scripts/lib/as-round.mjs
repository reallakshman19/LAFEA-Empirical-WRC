/** For the fatigue checks: a trunnion result's four axis points in the form the screen reads (cases' `round`, trunnion/toe-round.js), for tests of the screen itself. */
const ANGLE = { A: -90, B: 90, C: 180, D: 0 };
export const roundPoint = (p) => ({
  place: p.place, angle: ANGLE[p.location[0]], face: p.location[1] === 'u' ? 'outside' : 'inside', shear: p.shear,
  ...(/^[AB]/u.test(p.location) ? { across: p.totalLongitudinal, along: p.circumferential } : { across: p.circumferential, along: p.totalLongitudinal }),
});
export const asRound = (result) => ({ ...result, cases: Object.fromEntries(Object.entries(result.cases).map(([name, c]) => [name, { ...c, round: c.points.map(roundPoint) }])) });
