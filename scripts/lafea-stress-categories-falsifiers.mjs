/** Falsifiers of the stress category check (roadmap 1.2). */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const SECTION = 'src/core/stress-categories/section.js';
const TABLE = 'src/core/stress-categories/table-5-6.js';
const CATEGORIES = 'src/core/stress-categories/categories.js';
const VIEW = 'src/app/stress-categories/category-view.js';
const SKIRT = 'src/app/stress-categories/skirt-categories.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/lafea-stress-categories-check.mjs';
export const FALSIFIERS = [
  one('the bending of a solid bar, 12·M/t²', SECTION, '(6 * m) / (t * t)', '(12 * m) / (t * t)'),
  one('the third principal stress of a shell forgotten', SECTION, 'return Math.max(2 * r, Math.abs(c + r), Math.abs(c - r));', 'return 2 * r;'),
  one('the wall\'s bending taken about its inside', SECTION, '(i * h - t / 2)', '(i * h)'),
  one('the radial stress left out of a solid wall\'s bending', SECTION, 'const bending = [0, 1, 2].map((c) =>', 'const bending = [0, 1, 2].map((c) => (c === 0 ? 0 : 1) *'),
  one('the inside surface never governs', SECTION, 'surfaceIntensity: Math.max(so, si), surface: so >= si ? \'outside\' : \'inside\',\n  });\n}\n\n/** The same', 'surfaceIntensity: so, surface: \'outside\',\n  });\n}\n\n/** The same'),
  one('a pressure put on as a force', SECTION, 'n + stress[i] * section.t', 'n + stress[i]'),
  one('bending near an opening is primary by the row', TABLE, "'external load or moment, or internal pressure', 'PL', 'Q')", "'external load or moment, or internal pressure', 'PL', 'PB')"),
  one('thermal membrane is PL', TABLE, "'temperature difference between shell and head', 'Q', 'Q')", "'temperature difference between shell and head', 'PL', 'Q')"),
  one('the welded attachment\'s analogy is not said', TABLE, "junction('Welded attachment, shell side', 'NEAR_OPENING', ATTACHMENT_ANALOGY)", "junction('Welded attachment, shell side', 'NEAR_OPENING')"),
  one('PL held to S_PS', CATEGORIES, "item('PL', 'PL', membrane.section.membraneIntensity, f * 1.5 * S", "item('PL', 'PL', membrane.section.membraneIntensity, f * 3 * S"),
  one('a sustained load\'s bending is secondary', CATEGORIES, "} else if (loadType === 'SUSTAINED' || loadType === 'OCCASIONAL') {\n    items = [...pm(), pl(), primary()];", "} else if (loadType === 'SUSTAINED' || loadType === 'OCCASIONAL') {\n    items = [...pm(), pl(), range()];"),
  one('k on every load type', CATEGORIES, 'const f = occasional ? k : 1;', 'const f = k;'),
  one('the S_PS entered is ignored', CATEGORIES, 'const sps = typed ? SPS : 3 * S;', 'const sps = 3 * S;'),
  one('a blank S is no reason to stop', CATEGORIES, "if (!positive(S) && !(thermal && positive(SPS))) missing.push('allowable stress S');", ''),
  one('an occasional factor below 1 is taken', CATEGORIES, '!(positive(k) && k >= 1)', '!positive(k)'),
  one('the first section always governs', CATEGORIES, '(s.section[key] > best.section[key] ? s : best)', '(s.section[key] > best.section[key] ? best : best)'),
  one('the skirt\'s top section only', SKIRT, 'result.sections.slice(0, 2)', 'result.sections.slice(0, 1)'),
  one('the page leaves the row out', VIEW, 'Table 5.6 row: ${sub(rowWords(c.junction.row))}', 'Table 5.6'),
  one('the bar does not show the share used', VIEW, '(100 * Math.min(1, ratio)).toFixed(1)', '(100).toFixed(1)'),
  one('an unconverged number passes without a word', VIEW, "verdictOf(item)?.verdict === 'PASS'", 'true'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
