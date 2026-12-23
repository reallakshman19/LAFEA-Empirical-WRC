/** Falsifiers for the shared page kit: each break must make wrc-ui-kit-check.mjs fail. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

export const CHECK = 'scripts/wrc-ui-kit-check.mjs';
const FIELDS = 'src/app/ui-kit/fields.js';
const CASE = 'src/app/branch/branch-case.js';
const one = (name, covers, file, find, replace) => ({ name, covers: [covers], mutations: [{ file, find, replace }] });
export const FALSIFIERS = [
  one('a source without its edition is accepted', 'U1', FIELDS, "['standard', 'edition', 'table']", "['standard', 'table']"),
  one('an override is shown as the database\'s value', 'U2', FIELDS, 'if (database && same(value, database.value))', 'if (database)'),
  one('a forgotten flag makes an input optional', 'U2', FIELDS, 'required: true, kind', 'required: false, kind'),
  one('a dropdown opens on its first value', 'U3', 'src/app/ui-kit/field-view.js', '<option value="">Choose…</option>$', '$'),
  one('a ratio a little over 1 passes', 'U4', 'src/app/ui-kit/utilisation.js', "state: ratio <= 1 ? 'pass'", "state: ratio <= 1.05 ? 'pass'"),
  one('an allowable needs no source', 'U4', 'src/app/ui-kit/utilisation.js', 'if (isBlank(row.basis)) throw', 'if (false) throw'),
  one('a record step needs no source', 'U5', 'src/app/ui-kit/record.js', "['what', 'equation', 'numbers', 'source']) if", "['what', 'equation', 'numbers']) if"),
  one('a blank quality factor is taken as 1', 'U6', CASE, 'const reasons = missing.length ? [inputRequiredText(missing)] : zeros;', 'const reasons = [];'),
  one('a blank corrosion allowance is taken as 0', 'U6', CASE, 'num(c.run.wall) - num(c.run.corrosionAllowance)', 'num(c.run.wall) - (num(c.run.corrosionAllowance) || 0)'),
  one('the sketch claims a scale it does not have', 'U7', 'src/app/branch/branch-sketch.js', 'let toScale = drawnRatio === ratio && drawnAngle === angle;', 'let toScale = true;'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
