/** Falsifiers for scripts/wrc-ext-pressure-start-check.mjs (docs/EXTERNAL-PRESSURE.md): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const one = (name, file, find, replace) => ({ name, covers: ['WRC-EXT-PRESSURE-START'], mutations: [{ file: `src/app/${file}`, find, replace }] });
const CASE = 'extpressure/extpressure-case.js';

export const CHECK = 'scripts/wrc-ext-pressure-start-check.mjs';
export const FALSIFIERS = [
  one('the start goes back to 0 %', CASE, 'corrosionAllowance: 0, millTolerance: 12.5 }', 'corrosionAllowance: 0, millTolerance: 0 }'),
  one('the start gets a corrosion allowance too', CASE, 'corrosionAllowance: 0, millTolerance: 12.5 }', 'corrosionAllowance: 1, millTolerance: 12.5 }'),
  one('the start\'s rings move', CASE, 'spacing: 3000', 'spacing: 3500'),
  one('the FE and the theory leave the tolerance out', CASE, 'return num(c.pipe.wall) * (1 - num(c.pipe.millTolerance) / 100)', 'return num(c.pipe.wall)'),
  one('UG-28 leaves the tolerance out', 'extpressure/ug28-case.js', 'num(c.pipe.wall) * (1 - num(c.pipe.millTolerance) / 100)', 'num(c.pipe.wall)'),
  one('a saved case without a tolerance gets the new start', CASE, 'EARLIER_MILL_TOLERANCE = 0;', 'EARLIER_MILL_TOLERANCE = 12.5;'),
  one('only a saved pipe keeps the earlier start', CASE, 'const saved = Object.keys(r).length > 0;', 'const saved = Boolean(r.pipe);'),
  one('nothing saved opens at the earlier start', CASE, 'const saved = Object.keys(r).length > 0;', 'const saved = true;'),
  one('a saved tolerance is overwritten', CASE, "...savedPipe(r.pipe, ['nps', 'schedule']) }", "...savedPipe(r.pipe, ['nps', 'schedule']), millTolerance: 12.5 }"),
  one('a 0 nobody typed is called typed', CASE, 'if (num(c.pipe.millTolerance) === EARLIER_MILL_TOLERANCE) states', 'if (num(c.pipe.millTolerance) === -1) states'),
  one('no warning beside the results', CASE, 'problems: [], warning: thinWallWarning(c.pipe.outsideDiameter, c.pipe.wall), spec', "problems: [], warning: '', spec"),
  one('no warning when no wall is left', CASE, "input, warning: thinWallWarning(c.pipe.outsideDiameter, c.pipe.wall, '') }", "input, warning: '' }"),
  one('a warning that names results where there are none', CASE, "thinWallWarning(c.pipe.outsideDiameter, c.pipe.wall, '')", 'thinWallWarning(c.pipe.outsideDiameter, c.pipe.wall)'),
  one('a wall in metres is refused', CASE, 'if (problems.length) return { ...base, ok: false, problems };', 'if (problems.length || base.warning) return { ...base, ok: false, problems };'),
  one('a real thin pipe is warned about', 'ui-kit/possible-size.js', 'THIN_WALL_RATIO = 1000', 'THIN_WALL_RATIO = 150'),
  one('a small pipe\'s wall in metres is missed', 'ui-kit/possible-size.js', 'THIN_WALL_RATIO = 1000', 'THIN_WALL_RATIO = 9000'),
  one('the record leaves the warning out', 'extpressure/extpressure-record.js', 'inputsHtml(c, run.states, run.warning)', "inputsHtml(c, run.states, '')"),
  one('no warning for the head', 'extpressure/ug28-case.js', 'headWarning: thinHeadWarning(u.headRo, u.headT)', "headWarning: ''"),
  one('the head is judged by the pipe\'s wall', 'extpressure/ug28-case.js', 'thinHeadWarning(u.headRo, u.headT)', 'thinHeadWarning(u.headRo, t)'),
  one('a head that holds a vacuum is warned about', 'ui-kit/possible-size.js', 'THIN_HEAD_RATIO = 3000', 'THIN_HEAD_RATIO = 300'),
  one('a thick head\'s wall in metres is missed', 'ui-kit/possible-size.js', 'THIN_HEAD_RATIO = 3000', 'THIN_HEAD_RATIO = 12500'),
  one('the head\'s radius is taken for a diameter', 'ui-kit/possible-size.js', 'R / t <= THIN_HEAD_RATIO', 'R / 2 / t <= THIN_HEAD_RATIO'),
  one('a head in metres changes its result', 'extpressure/ug28-case.js', 'const th = num(u.headT);', 'const th = num(u.headT) * (out.headWarning ? 1000 : 1);'),
  one('the record leaves the head\'s warning out', 'extpressure/extpressure-record.js', "'3.2', u.headWarning)", "'3.2')"),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
