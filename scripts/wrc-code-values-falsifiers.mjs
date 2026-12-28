/** Falsifiers for scripts/wrc-code-values-check.mjs (docs/BRANCH.md, section 7): each break must fail the check. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const one = (name, file, find, replace) => ({ name, covers: ['WRC-CODE-VALUES'], mutations: [{ file: `src/${file}`, find, replace }] });
const M = 'app/branch/branch-moments.js';
const V = 'app/branch/branch-moment-view.js';
const I = 'app/branch/branch-moment-inputs.js';
const K = 'app/skirt/skirt-case.js';

export const CHECK = 'scripts/wrc-code-values-check.mjs';
export const FALSIFIERS = [
  one('no typed value is used', M, '(blank(code[key]) ? value : num(code[key]))', '(value)'),
  one('the sustained limit typed is dropped', M, "own('sustained', 1) * Sh", 'Sh'),
  one('the occasional limit typed is dropped', M, "own('occasional', OCCASIONAL_FACTOR)", 'OCCASIONAL_FACTOR'),
  one('the typed range limit is multiplied by f again', M, "SA: own('SA', f * (1.25 * Sc + 0.25 * Sh))", "SA: f * own('SA', 1.25 * Sc + 0.25 * Sh) * 0.9"),
  one('the index typed is dropped', M, "own('index', INDEX_FACTOR)", 'INDEX_FACTOR'),
  one('the two axial values change places', M, "own('axialRange', Math.max(i.inPlane, i.outOfPlane)) : own('axialSustained', 1)", "own('axialSustained', Math.max(i.inPlane, i.outOfPlane)) : own('axialRange', 1)"),
  one('the edition chosen is dropped', M, "B31J_EDITIONS.includes(code.edition) ? code.edition : ''", "''"),
  one('the other edition is not compared', M, 'const others = sources.filter', 'const others = SOURCES.filter'),
  one('a value of 0 is taken', M, '!blank(code[v.key]) && !(num(code[v.key]) > 0)', 'false'),
  one('the cold allowable is asked for beside a typed SA', M, ' && blank(moments.code?.SA)', ''),
  one('its box is marked beside a typed SA', I, ' && isBlank(c.moments.code.SA)', ''),
  one('a saved case loses its code values', I, 'numberOrBlank(r.code?.[key])', "''"),
  one('an edition nobody has is kept', I, "B31J_EDITIONS.includes(String(r.code?.edition ?? '')) ? String(r.code.edition) : ''", "String(r.code?.edition ?? '')"),
  one('the verdict does not say what was typed', V, '${typedWords(m)}${legs}', '${legs}'),
  one('the bars keep the app\'s own words', V, 'basis: limitWords(m, r.kind)', 'basis: LIMIT_WORDS[r.kind]'),
  one('the record keeps the app\'s own equation', V, 'equation: equation(m, r.kind)', 'equation: EQUATION[r.kind]'),
  one('the record\'s source does not name them', V, 'source: sourceOf(m, r.kind)', 'source: SOURCE.RANGE'),
  one('the limits do not say they are unchecked', V, "...(m.typed.length ? ['The values", "...(false ? ['The values"),
  one('the record lists the blank ones', I, 'CODE_FIELDS.filter(([path]) => !isBlank(', 'CODE_FIELDS.filter(([path]) => true || !isBlank('),
  one('the record leaves the typed ones out', 'app/branch/branch-record.js', ', ...typedCodeFields(c.moments)', ''),
  one('the trunnion\'s S_PS is dropped', 'app/stress-categories/trunnion-categories.js', 'S: value(c.design.Sh), SPS,', 'S: value(c.design.Sh),'),
  one('the shoe\'s S_PS is dropped', 'app/stress-categories/shoe-categories.js', 'S: Sh, SPS,', 'S: Sh,'),
  one('a bad S_PS stops a sustained shoe case', 'app/stress-categories/shoe-categories.js', "loadType === 'OPERATING' ? badSps(SPS) : []", 'badSps(SPS)'),
  one('a bad S_PS passes in silence', 'app/stress-categories/notes.js', 'typed === null || typed > 0', 'true'),
  one('the skirt keeps 3·S', K, 'v.Sps > 0 ? v.Sps : v.S > 0', 'v.S > 0'),
  one('the skirt\'s words keep 3·S', K, "rangeWords: v.Sps > 0 ? 'S_PS, typed' : '3·S'", "rangeWords: '3·S'"),
  one('the skirt\'s summary keeps 3·S', K, '.toFixed(2)} × ${rangeWords}`', '.toFixed(2)} × 3·S`'),
  one('the skirt takes an S_PS of 0', K, '!isBlank(c.design.Sps) && !(v.Sps > 0)', 'false'),
  one('the skirt\'s FE keeps 3·S', 'app/stress-categories/skirt-categories.js', 'sections, S, SPS }', 'sections, S }'),
  one('the skirt asks for S beside a typed S_PS', 'core/stress-categories/categories.js', ' && !(thermal && positive(SPS))', ''),
  one('the skirt\'s record shows a blank S_PS', 'app/skirt/skirt-record.js', "path !== 'design.Sps' || !isBlank(c.design.Sps)", 'true'),
  one('the trunnion\'s record shows a blank S_PS', 'app/trunnion/trunnion-record.js', "path !== 'design.Sps' || !isBlank(c.design.Sps)", 'true'),
  one('the shoe\'s FE run is not marked as out of date', 'app/shoe/shoe-fe-compare.js', ' Sps: c.materials?.Sps,', ''),
  one('the shoe\'s case drops its S_PS', 'app/shoe/shoe-case.js', '...(typeof m.Sps === \'number\' ? { Sps: m.Sps } : {})', ''),
  one('the shoe\'s S_PS is asked for', 'app/shoe/shoe-fields.js', '{ required: false }],', '{ required: true }],'),
  one('the shoe\'s record shows a blank S_PS', 'app/shoe/shoe-record.js', "!(path === 'materials.Sps' && blank(c.materials.Sps)) && ", ''),
  one('the shoe\'s report does not say what was typed', 'app/shoe/shoe-report.js', '${allowablesHtml(c)}', ''),
  one('a typed value reads as the example\'s', 'app/ui-kit/fields.js', "text: 'Source: Typed'", "text: 'Source: Example'"),
];
if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
