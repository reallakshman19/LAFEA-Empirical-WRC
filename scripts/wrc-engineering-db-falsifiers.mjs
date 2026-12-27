/** Falsifiers for the engineering database: each break must make wrc-engineering-db-check.mjs fail. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

export const CHECK = 'scripts/wrc-engineering-db-check.mjs';
const DB = 'src/data/engineering-db.js';
const CHOICE = 'src/data/pipe-choice.js';
const PROPS = 'src/data/physical-properties.js';
const MATERIAL = 'src/data/material-choice.js';
const SKIRT = 'src/app/skirt/skirt-case.js';
const TABLE_A1 = 'src/data/allowable-stress.js';
const FACTORS = 'src/data/pressure-factors.js';
const PLATE = 'src/app/lafea/plate-material.js';
const one = (name, covers, file, find, replace) => ({ name, covers: [covers], mutations: [{ file, find, replace }] });
export const FALSIFIERS = [
  one('one wall is mistyped', 'D1', 'src/data/pipe-dimensions.js', "['30', 2.97], ['40/STD', 3.56]", "['30', 2.97], ['40/STD', 3.65]"),
  one('an unknown wall takes the first one', 'D4', DB, 'const wall = standard && sizeRow(standard, nps)?.[3].find(([, w]) => `${standard}:${w}` === id)', 'const wall = standard && sizeRow(standard, nps)?.[3].find(() => true)'),
  one('NPS 10 takes B36.10M\'s diameter for a stainless schedule', 'D6', CHOICE, "scheduleStandard(pipe.schedule) ?? 'B36.10M'", "'B36.10M'"),
  one('S is held past the end of the table', 'D5', DB, 'if (T > last + 1e-9) return', 'if (T > last + 40) return'),
  one('a blank temperature is read as 0 °C', 'D5', DB, 'if (isBlank(tempC) || ', 'if ('),
  one('one allowable is mistyped', 'D5', TABLE_A1, '20, 19.9, 19, 17.9, 17.3, 16.7, 13.9, 11.4, 8.7, 5.9]),\n  \'A333', '20, 19.9, 19, 17.9, 17.3, 16.7, 13.9, 14.1, 8.7, 5.9]),\n  \'A333'),
  one('316L gets the 316 row', 'D5', TABLE_A1, "'A312 TP316L': row('pipe', 195, 11, [16.7,", "'A312 TP316L': row('pipe', 195, 11, [20,"),
  one('a source hides that S is between two columns', 'D5', DB, '`between ${r.F[hi - 1]} and ${r.F[hi]} °F`', '`${r.F[hi]} °F`'),
  one('S is taken at the next column, not between', 'D5', DB, 'const onColumn = hi === 0 ||', 'const onColumn = true ||'),
  one('a new size keeps the old wall', 'D6', CHOICE, "isBlank(pipe.nps) ? {} : { wall: '' }", '{}'),
  one('a new temperature overwrites an override', 'D6', CHOICE, "(changed === 'temperature' && untouched(name))", "changed === 'temperature'"),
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
  one('a filled shoe keeps the choices made before', 'D11', 'src/app/shoe/shoe-standard.js', 'source: null, chosen: choicesOfStandard(std) }', 'source: null }'),
  one('the calculator takes a blank pressure as 0', 'D12', 'src/app/wrc/vessel-model.js', "const REFUSED_BLANK = ['designPressure', 'Kn', 'Kb'];", "const REFUSED_BLANK = ['Kn', 'Kb'];"),
  one('a blank load becomes 0 with the units', 'D12', 'src/app/wrc/wrc-units.js', "[k, v === '' ? '' :", '[k,'),
  one('a blank global force is taken as 0', 'D12', 'src/app/wrc/vessel-axes.js', "(noF ? '' : z(v)), (v) => (noM ? '' : z(v))];\n  return { P:", "z(v), (v) => (noM ? '' : z(v))];\n  return { P:"),
  one('global loads are turned with a blank angle as 0°', 'D12', 'src/app/wrc/vessel-axes.js', "c.attachmentAngle === '' ?", 'false ?'),
  one('a sphere\'s diameter is called a pipe\'s', 'D12', 'src/app/wrc/wrc-inputs.js', '...(isSphereShell(c) ? none : {})', '...{}'),
  one('an override is compared in mm while inches are shown', 'D12', 'src/app/wrc/wrc-inputs.js', 'database: answer && { ...answer, value: shownIn(f.key, answer.value, u) },', 'database: answer,'),
  one('the shell\'s size is kept by one attachment only', 'D12', 'src/app/wrc/vessel-model.js', "'shellNps', 'shellSchedule', 'shellGrade', 'designTemperature',\n  'title'", "'title'"),
  one('one modulus is mistyped', 'D13', PROPS, '185, 179, 171, 162, 151, 137]', '185, 179, 177, 162, 151, 137]'),
  one('E is held past the end of its row', 'D13', MATERIAL, 'tempC > last) return', 'false) return'),
  one('a blank temperature is read as 0 °C for E', 'D13', MATERIAL, '(isBlank(v) ? NaN : Number(v))', 'Number(v)'),
  one('the mean from 20 °C is taken as the mean from ambient', 'D13', MATERIAL, '(b.value * (T - 20) - a.value * (Ta - 20)) / (T - Ta)', 'b.value'),
  one('a new temperature overwrites a typed E', 'D14', MATERIAL, '(moved && untouched)', 'moved'),
  one('a material keeps the old value the table does not have', 'D14', MATERIAL, "now.ok ? now.value : ''", 'now.ok ? now.value : held'),
  one('the skirt\'s stress takes the growth\'s expansion', 'D14', SKIRT, 'nu: v.nu, alpha: v.alphaTop, theta0', 'nu: v.nu, alpha: v.alpha, theta0'),
  one('the FE takes the growth\'s expansion', 'D14', SKIRT, 'alpha: num(c.material.alphaTop),\n  };', 'alpha: num(c.material.alpha),\n  };'),
  one('a saved case\'s stress takes the example\'s expansion', 'D14', SKIRT, '{ alphaTop: r.material.alpha }', '{}'),
  one('the plate\'s E is taken at room temperature', 'D15', PLATE, 'elasticModulus(p.material, p.temperature)', 'elasticModulus(p.material, 20)'),
  one('a plate\'s override is given in MPa while psi are shown', 'D15', PLATE, 'value: shown(path, found[path].value) }', 'value: found[path].value }'),
  one('a material without a temperature is not asked for one', 'D15', PLATE, 'required: !isBlank(p.material) }', 'required: false }'),
  one('a saved project drops the plate\'s material', 'D15', 'src/app/project/project-file.js', "'material', 'temperature', 'elasticModulus'", "'elasticModulus'"),
  one('an older plate no longer matches its result', 'D15', 'src/app/project/project-file.js', "material: '', temperature: null, ...p", '...p'),
  one('one quality factor is mistyped', 'D16', FACTORS, "A333: { page: 362, E: { SEAMLESS: 1, ERW: 0.85 }", "A333: { page: 362, E: { SEAMLESS: 1, ERW: 0.95 }"),
  one('one Y is mistyped', 'D16', FACTORS, "'austenitic steels': [0.4, 0.4, 0.4, 0.4, 0.5,", "'austenitic steels': [0.4, 0.4, 0.4, 0.4, 0.4,"),
  one('Y is taken at the next column, not between', 'D16', FACTORS, '((T - a) / (b - a))', '1'),
  one('W of welded duplex is taken as 1', 'D16', FACTORS, 'if (!W_ONE[grade]) return', 'if (false) return'),
  one('W is held past 482 °C', 'D16', FACTORS, 'if (T > S_ENDS_F + 1e-9) return', 'if (false) return'),
  one('E of B423 is taken as 1 without a row', 'D16', FACTORS, 'if (!row) return refuse(`Table A-1B has no row for ${spec}: type E.`);', "if (!row) return give(1, 'Table A-1B, p. 364', spec);"),
  one('the first way a pipe is made is taken for it', 'D16', CHOICE, "seams.length === 1 ? seams[0] : ''", 'seams[0]'),
  one('another specification keeps how the pipe was made', 'D16', CHOICE, 'if (specificationOf(pipe.grade) !== specificationOf(before.pipe.grade)) pipe.seam', 'if (!seams.includes(pipe.seam)) pipe.seam'),
  one('a new material keeps the E before', 'D16', CHOICE, "  if (now.E && changed === 'grade') pipe.E = value(now.E);\n", ''),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
