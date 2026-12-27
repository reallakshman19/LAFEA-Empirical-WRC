/** Falsifiers for scripts/wrc-ext-pressure-lengths-check.mjs (docs/EXTERNAL-PRESSURE.md, "Lengths in metres"): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const one = (name, find, replace, file = 'metres-check') => ({ name, covers: ['WRC-EXT-PRESSURE-LENGTHS'], mutations: [{ file: `src/app/extpressure/${file}.js`, find, replace }] });
const RECORD = 'extpressure-record';

export const CHECK = 'scripts/wrc-ext-pressure-lengths-check.mjs';
export const FALSIFIERS = [
  one('real close frames are warned about', 'diameters: 1 / 20', 'diameters: 1 / 15'),
  one('a length at the end of the chart is missed in metres', 'diameters: 1 / 20', 'diameters: 1 / 25'),
  one('real frames are under the count of walls', 'walls: 5,', 'walls: 15,'),
  one('a slender pipe\'s length is missed', 'walls: 5,', 'walls: 3,'),
  one('a short, thick spool is warned about', 'slenderDiameters: 1 / 4', 'slenderDiameters: 1'),
  one('the ring spacing is not looked at', "closeRingsWarning('length between the rings', rings.spacing, p.outsideDiameter, p.wall),", ''),
  one('the ring spacing is held against the wall\'s diameter', 'rings.spacing, p.outsideDiameter, p.wall)', 'rings.spacing, p.wall, p.wall)'),
  one('the corrosion allowance is not looked at', 'num(p.corrosionAllowance), num(p.wall) / 1000', 'NaN, num(p.wall) / 1000'),
  one('a real corrosion allowance is warned about', 'num(p.corrosionAllowance), num(p.wall) / 1000', 'num(p.corrosionAllowance), num(p.wall) / 10'),
  one('a corrosion allowance near the wall is missed', 'num(p.corrosionAllowance), num(p.wall) / 1000', 'num(p.corrosionAllowance), num(p.wall) / 5000'),
  one('a zero is warned about', '(value > 0 && limit > 0', '(value >= 0 && limit > 0'),
  one('the head\'s radius is not looked at', 'num(u.headRo), num(u.headT) * THICK_HEAD_RATIO', 'NaN, num(u.headT) * THICK_HEAD_RATIO'),
  one('a real thick head is warned about', 'THIN_HEAD_RATIO / 1000', 'THIN_HEAD_RATIO / 100'),
  one('a thin head\'s radius is missed', 'THIN_HEAD_RATIO / 1000', 'THIN_HEAD_RATIO / 10000'),
  one('the pitch is not looked at', "near('maximum pitch', num(s.p)), ", ''),
  one('one spacing is not looked at', "near('spacing one way', num(s.h)), ", ''),
  one('the other spacing is not looked at', ", near('spacing the other way', num(s.v))", ''),
  one('stays with room between them are warned about', 'under(name, value, d, ', 'under(name, value, 2 * d, '),
  one('tubes in a thick tubesheet are warned about', 'value, t / 10, ', 'value, t, '),
  one('stays all in metres are missed', 'value, t / 10, ', 'value, 0, '),
  one('a cone\'s end is not looked at', "wide('small end\\'s outside diameter', c.Ds, c.tsS),", ''),
  one('the large end is not looked at', "wide('large end\\'s outside diameter', c.DL, c.tsL), ", ''),
  one('the slant is not looked at', "under('cone slant length', c.Lc, ", "under('cone slant length', NaN, "),
  one('a cone\'s wall is not looked at', "thin('cone wall', c.tc, c.DL), ", ''),
  one('the cylinders\' lengths are not looked at', "closeRingsWarning('large cylinder\\'s design length', c.LL, c.DL, c.tsL), closeRingsWarning('small cylinder\\'s design length', c.Ls, c.Ds, c.tsS),", ''),
  one('a required wall is not looked at', "required('large cylinder\\'s required wall', c.tL, c.tsL), ", ''),
  one('the small end\'s required wall is held against the wrong wall', "wall at the small end', c.trS, c.tc)", "wall at the small end', c.trS, 0)"),
  one('real required walls are warned about', 'used / 100, ', 'used, '),
  one('the record leaves the pipe\'s out', "metres('pipe', metresWarnings(c).pipe, ok)", "''", RECORD),
  one('the record leaves the head\'s out', "u.headWarning, metresWarnings(c).head)", 'u.headWarning)', RECORD),
  one('the record leaves the plate\'s out', "metres('stays', metresWarnings(c).stays, r.ok)", "''", RECORD),
  one('the record leaves the cone\'s out', "metres('cone', metresWarnings(c).cone, r.ok)", "''", RECORD),
  one('the record names results where there are none', "metres('pipe', metresWarnings(c).pipe, ok)", "metres('pipe', metresWarnings(c).pipe, true)", RECORD),
  one('a length in metres changes the result', 'const L = num(c.rings.spacing);', 'const L = num(c.rings.spacing) < 100 ? 1000 * num(c.rings.spacing) : num(c.rings.spacing);', 'ug28-case'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
