/** Falsifiers of the trunnion and shoe stress category check (roadmap 1.2). */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const TRUNNION = 'src/app/stress-categories/trunnion-categories.js';
const SHOE = 'src/app/stress-categories/shoe-categories.js';
const SERIES = 'src/app/convergence/series.js';
const VIEW = 'src/app/stress-categories/category-view.js';
const CATEGORIES = 'src/core/stress-categories/categories.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/lafea-toe-categories-check.mjs';
export const FALSIFIERS = [
  one('the trunnion takes the hot spots', TRUNNION, 'points[i].section[key]', 'points[i][key]'),
  one('a weld toe that cannot be read is passed over', TRUNNION, 'if (!weldToeRead(result))', 'if (false)'),
  one('the trunnion\'s loads lose their signs', TRUNNION, 's + f * result', 's + Math.abs(f) * result'),
  one('the pipe\'s wall at the weld, though there is a pad', TRUNNION, "t: place === 'WELD' ? Tpad : T", 't: T'),
  one('the trunnion\'s pressure on the pipe and pad', TRUNNION, 'Rm, T });', 'Rm, T: Tpad });'),
  one('a thermal trunnion case held to every limit', TRUNNION, "loadType: thermal ? 'OPERATING' : ''", "loadType: ''"),
  one('a blank trunnion pressure is zero', TRUNNION, "...(pressure === null ? ['design pressure'] : [])", ''),
  one('the shoe takes the hot spots', SHOE, '[sf].section[key]', '[sf].local[key]'),
  one('WL is not reversed', SHOE, '[-1, 1], [-1, -1]', '[1, 1], [1, -1]'),
  one('the shoe\'s pressure in bar taken as MPa', SHOE, 'bar / 10', 'bar'),
  one('the shoe\'s pressure on the pipe and pad', SHOE, 'T: t });', 'T: stations[0].T });'),
  one('a case\'s own pressure is ignored', SHOE, 'value(lc.pressure) ?? value(c.pressure)', 'value(c.pressure)'),
  one('a thermal shoe case held as sustained', SHOE, "THERMAL: 'OPERATING', ", ''),
  one('occasional without its factor', SHOE, 'allowableFor(lc.kind, c.criteria, c.materials) / Sh', '1'),
  one('the smallest section kept', SHOE, 'section[key] > place[key].section[key]', 'section[key] < place[key].section[key]'),
  one('a hydrotest not said to be held as sustained', SHOE, 'case, held as sustained', 'case'),
  one('the first toe judged, not the highest', SERIES, 'Math.max(...list.map((s) => s.section[of]))', 'list[1].section[of]'),
  one('the category numbers counted among the tab\'s own', SERIES, 'category: true, ', ''),
  one('one wall shown for two', VIEW, 'const walls = c.sections.some((s) => Math.abs', 'const walls = false && c.sections.some((s) => Math.abs'),
  one('the other missing inputs dropped', CATEGORIES, 'const missing = [...needs];', 'const missing = [];'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
