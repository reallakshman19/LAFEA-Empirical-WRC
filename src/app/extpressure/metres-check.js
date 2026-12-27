/**
 * Lengths typed in metres on the external pressure tab: a warning for each one that could pass a check wrongly, never a refusal and
 * no result changed (docs/EXTERNAL-PRESSURE.md, "Lengths in metres"). The pipe's and the head's own walls have theirs in
 * ../ui-kit/possible-size.js. Each length is held against another of the same part, so the limits have no unit:
 *
 *  - rings, and a cylinder's design length beside the cone: closer than a twentieth of the diameter, where the code's Figure G begins
 *    (it ends at 50 diameters, a thousand times as far, so any length on the chart is caught in metres); for a slender pipe, whose
 *    length may be past the chart, closer than five walls and a quarter of the diameter. The closest real frames found are at 0.060
 *    diameters and at 14.8 walls (submarine hulls and test cylinders);
 *  - a corrosion allowance under a thousandth of the wall: one in mm is less than the wall, so in metres it is always under that;
 *  - a head's radius under three of its walls, the other side of THIN_HEAD_RATIO;
 *  - stays closer than their own diameter: they would overlap. Where the stay's diameter is in metres too, closer than a tenth of the
 *    plate's wall (tubes that stay a thick tubesheet are closer than its wall, not than a tenth of it);
 *  - a cone's end no wider than two of its walls (no hole), its slant under five walls, a cylinder's or the cone's wall under a
 *    three-thousandth of the diameter, and a required wall under a hundredth of the wall used, which needs a hundred-thousandth of its pressure.
 *
 * Pure: no DOM, and nothing of the FE or the checks. mm.
 */
import { THIN_HEAD_RATIO } from '../ui-kit/possible-size.js';

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const mm = (v) => `${Number(v.toPrecision(4))} mm`;

export const CLOSE_RINGS = Object.freeze({ diameters: 1 / 20, walls: 5, slenderDiameters: 1 / 4 });
export const THICK_HEAD_RATIO = THIN_HEAD_RATIO / 1000;

/** The warning for `value` when it is under `limit`, or ''. Blank, zero and negative numbers are the checks' to ask about. */
const under = (name, value, limit, words) => (value > 0 && limit > 0 && value < limit ? `Check the ${name}: ${mm(value)} is ${words}. Was it typed in metres?` : '');

/** A length between rings or supports, by the cylinder's outside diameter and wall. */
export function closeRingsWarning(name, length, outsideDiameter, wall) {
  const [L, D, t] = [length, outsideDiameter, wall].map(num);
  const { diameters, walls, slenderDiameters } = CLOSE_RINGS;
  return under(name, L, D * diameters, `less than a twentieth of the outside diameter, ${mm(D)}`)
    || (L < D * slenderDiameters ? under(name, L, t * walls, `less than five walls of ${mm(t)}`) : '');
}

const pipe = (p, rings) => [
  closeRingsWarning('length between the rings', rings.spacing, p.outsideDiameter, p.wall),
  under('corrosion allowance', num(p.corrosionAllowance), num(p.wall) / 1000, `less than a thousandth of the wall, ${mm(num(p.wall))}`),
];

const head = (u) => [under('head\'s outside radius', num(u.headRo), num(u.headT) * THICK_HEAD_RATIO, `less than three of its walls, ${mm(num(u.headT))} each`)];

function stays(s) {
  const [t, d] = [num(s.t), num(s.d)];
  const near = (name, value) => under(name, value, d, `less than the stay's own diameter, ${mm(d)}`) || under(name, value, t / 10, `less than a tenth of the plate's wall, ${mm(t)}`);
  return [near('maximum pitch', num(s.p)), near('spacing one way', num(s.h)), near('spacing the other way', num(s.v))];
}

function cone(v) {
  const c = Object.fromEntries(Object.entries(v).map(([key, value]) => [key, num(value)]));
  const wide = (name, D, t) => under(name, D, 2 * t, `less than two of its walls, ${mm(t)} each`);
  const thin = (name, t, D) => under(name, t, D / THIN_HEAD_RATIO, `less than a three-thousandth of the outside diameter, ${mm(D)}`);
  const required = (name, t, used) => under(name, t, used / 100, `less than a hundredth of the wall used, ${mm(used)}`);
  return [
    wide('large end\'s outside diameter', c.DL, c.tsL), wide('small end\'s outside diameter', c.Ds, c.tsS),
    under('cone slant length', c.Lc, c.tc * CLOSE_RINGS.walls, `less than five walls of ${mm(c.tc)}`),
    thin('cone wall', c.tc, c.DL), thin('large cylinder\'s wall', c.tsL, c.DL), thin('small cylinder\'s wall', c.tsS, c.Ds),
    closeRingsWarning('large cylinder\'s design length', c.LL, c.DL, c.tsL), closeRingsWarning('small cylinder\'s design length', c.Ls, c.Ds, c.tsS),
    required('large cylinder\'s required wall', c.tL, c.tsL), required('cone\'s required wall at the large end', c.trL, c.tc),
    required('small cylinder\'s required wall', c.tS, c.tsS), required('cone\'s required wall at the small end', c.trS, c.tc),
  ];
}

/** The warnings for a case, by the part of the tab they stand beside: { pipe, head, stays, cone }, each a list of sentences. */
export function metresWarnings(c) {
  const parts = { pipe: pipe(c.pipe, c.rings), head: head(c.ug28), stays: stays(c.stays), cone: cone(c.cone) };
  return Object.fromEntries(Object.entries(parts).map(([part, list]) => [part, list.filter(Boolean)]));
}
/** The sentence after a part's warnings. */
export const AS_TYPED = 'The results here are for the numbers as typed.';
