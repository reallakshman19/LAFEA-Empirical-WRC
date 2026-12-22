/** Falsifiers for the engineering database: each break must make wrc-engineering-db-check.mjs fail. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

export const CHECK = 'scripts/wrc-engineering-db-check.mjs';
const DB = 'src/data/engineering-db.js';
const CHOICE = 'src/data/pipe-choice.js';
const one = (name, covers, file, find, replace) => ({ name, covers: [covers], mutations: [{ file, find, replace }] });
export const FALSIFIERS = [
  one('one wall is mistyped', 'D1', 'src/data/pipe-dimensions.js', "['30', 2.97], ['40/STD', 3.56]", "['30', 2.97], ['40/STD', 3.65]"),
  one('an unknown wall takes the first one', 'D4', DB, 'find(([, w]) => `${standard}:${w}` === id)', 'find(() => true)'),
  one('NPS 10 takes B36.10M\'s diameter for a stainless schedule', 'D6', CHOICE, "scheduleStandard(pipe.schedule) ?? 'B36.10M'", "'B36.10M'"),
  one('S is held past the end of the table', 'D5', DB, 'T.findIndex((t) => t >= F - 1e-9)', 'T.findIndex((t, i) => t >= F - 1e-9 || i === 14)'),
  one('a blank temperature is read as 0 °C', 'D5', DB, 'if (isBlank(tempC) || ', 'if ('),
  one('the mixed 316/316L row is used above 427 °C', 'D5', DB, 'const MIXED_TO_F = 800;', 'const MIXED_TO_F = 900;'),
  one('a source hides the workbook\'s own interpolation', 'D5', DB, '${where}${marked}`', '${where}`'),
  one('a new size keeps the old wall', 'D6', CHOICE, "isBlank(pipe.nps) ? {} : { wall: '' }", '{}'),
  one('a new temperature overwrites an override', 'D6', CHOICE, "(changed === 'temperature' && untouched('S'))", "changed === 'temperature'"),
  one('the old S stays when the table has none', 'D6', CHOICE, "answer.value : '')", "answer.value : 137.9)"),
  one('an old saved case takes the example\'s choices', 'D7', CHOICE, "choices.map((name) => [name, ''])", '[].map((name) => [name, \'\'])'),
  one('the FE takes a blank corrosion allowance as 0', 'D8', 'src/app/trunnion/trunnion-compare.js', 'missing.length ? [inputRequiredText(missing)] : ', ''),
  one('the trunnion\'s size fills the pipe', 'D8', 'src/app/trunnion/trunnion-case.js', "pipePaths('trunnion', {", "pipePaths('pipe', {"),
  one('the radius is filled with the diameter', 'D9', CHOICE, "'' : pipe.outsideDiameter / 2;", "'' : pipe.outsideDiameter;"),
  one('a size outside the workbook\'s table keeps the old bearing width', 'D9', 'src/app/barepipe/barepipe-case.js', "bearingRow(c)?.width ?? ''", 'bearingRow(c)?.width ?? c.bearing.width'),
  one('UG-28 takes a blank mill tolerance as 0', 'D10', 'src/app/extpressure/ug28-case.js', "[...EXT_PRESSURE_FIELDS.pipe, ...EXT_PRESSURE_FIELDS.rings, ...ug28Fields(c)", "[...EXT_PRESSURE_FIELDS.rings, ...ug28Fields(c)"),
  one('a head with no wall is dropped without a word', 'D10', 'src/app/extpressure/ug28-case.js', "} else if (!isBlank(u.headRo) || !isBlank(u.headT)) {", '} else if (false) {'),
  one('a blank cone line load is taken as 0', 'D10', 'src/app/extpressure/cone-junction-case.js', 'if (blank.length) return', 'if (false) return'),
  one('a new temperature overwrites the shoe\'s own allowable', 'D11', 'src/app/shoe/shoe-inputs.js', "at === 'materials.shoeS' && untouched", "at === 'materials.shoeS'"),
  one('Sc is taken at the design temperature', 'D11', 'src/app/shoe/shoe-inputs.js', 'allowableStress(chosen.grade, COLD_C)', 'allowableStress(chosen.grade, chosen.tempC)'),
  one('a size row keeps the size chosen before', 'D11', 'src/app/shoe/shoe-sizes.js', "if (group === 'pipe') Object.assign", 'if (false) Object.assign'),
  one('a filled shoe keeps the choices made before', 'D11', 'src/app/shoe/shoe-standard.js', 'source: null, chosen: null }', 'source: null }'),
  one('the calculator takes a blank pressure as 0', 'D12', 'src/app/wrc/vessel-model.js', "const REFUSED_BLANK = ['designPressure', 'Kn', 'Kb'];", "const REFUSED_BLANK = ['Kn', 'Kb'];"),
  one('a blank load becomes 0 with the units', 'D12', 'src/app/wrc/wrc-units.js', "[k, v === '' ? '' :", '[k,'),
  one('a blank global force is taken as 0', 'D12', 'src/app/wrc/vessel-axes.js', "(noF ? '' : z(v)), (v) => (noM ? '' : z(v))];\n  return { P:", "z(v), (v) => (noM ? '' : z(v))];\n  return { P:"),
  one('global loads are turned with a blank angle as 0°', 'D12', 'src/app/wrc/vessel-axes.js', "c.attachmentAngle === '' ?", 'false ?'),
  one('a sphere\'s diameter is called a pipe\'s', 'D12', 'src/app/wrc/wrc-inputs.js', '...(isSphereShell(c) ? none : {})', '...{}'),
  one('an override is compared in mm while inches are shown', 'D12', 'src/app/wrc/wrc-inputs.js', 'database: answer && { ...answer, value: shownIn(f.key, answer.value, u) },', 'database: answer,'),
  one('the shell\'s size is kept by one attachment only', 'D12', 'src/app/wrc/vessel-model.js', "'shellNps', 'shellSchedule', 'shellGrade', 'designTemperature',\n  'title'", "'title'"),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
