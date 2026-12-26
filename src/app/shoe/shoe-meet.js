/**
 * Whether a plate of a shoe ends on another one: a corner that the fatigue screen does not read (docs/FATIGUE.md section 14). Two plates that cross, each going on
 * past the other's weld by its own thickness at least, do not. shoe: { plates: [{ kind, x, y, length, thickness }], weldLeg }. Pure.
 */
export function platesMeet({ plates, weldLeg }) {
  const along = (p, o) => (p.kind === 'web' ? o.x - p.x : o.y - p.y); // where o's own line stands along p, from p's middle
  const reaches = (p, o) => Math.abs(along(p, o)) <= p.length / 2 + o.thickness / 2 + 2 * weldLeg;
  const goesOn = (p, o) => p.length / 2 - Math.abs(along(p, o)) >= o.thickness / 2 + weldLeg + p.thickness;
  return plates.some((p, i) => plates.slice(i + 1).some((o) => o.kind !== p.kind && reaches(p, o) && reaches(o, p) && !(goesOn(p, o) && goesOn(o, p))));
}
