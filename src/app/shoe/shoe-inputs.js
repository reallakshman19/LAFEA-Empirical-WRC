/**
 * Pipe shoe, the inputs chosen from the engineering database (docs/ENGINEERING-DATABASE.md): the pipe's size, schedule
 * and material, the design temperature and the shoe's material, what they fill, and where each input's value came from.
 * The choices are kept in the case (`chosen`) and never enter a check: the checks read the diameter, wall and
 * allowables, which can still be typed. A whole standard shoe is filled by shoe-standard.js. Pure: no DOM.
 */
import { allowableStress, materialOptions } from '../../data/engineering-db.js';
import { pipeChoiceFields, pipePaths, pipeSchedules, pipeSources, withPipeInput } from '../../data/pipe-choice.js';
import { FIELD_STATES, asField, fieldStates, getPath, isBlank, shownValue } from '../ui-kit/fields.js';
import { DEFAULT_SHOE_CASE } from './shoe-case.js';
import { FIELDS } from './shoe-fields.js';

const TEMPERATURE = 'chosen.tempC';
const SHOE_GRADE = 'chosen.shoeGrade';
const COLD_C = 20; // in Table A-1's first column, −20 to 100 °F
const PIPES = Object.freeze([pipePaths('chosen', { outsideDiameter: 'pipe.outsideDiameter', wall: 'pipe.wall', S: 'materials.Sh' })]);

/** The choices, as page-kit fields: the pipe's above its dimensions, the materials' above the allowables. */
function choiceFields(c) {
  const { size, grade } = pipeChoiceFields('chosen', '', c.chosen);
  return {
    pipe: size,
    design: [
      [TEMPERATURE, 'Design temperature', '°C', 'Used only to fill Sh and the shoe material\'s allowable.', { required: false }],
      [grade[0], 'Pipe material', '', '', grade[4]],
      [SHOE_GRADE, 'Shoe material', '', '', { required: false, kind: 'select', options: materialOptions() }],
    ],
  };
}
/** Every input of the form by group, the choices first; a unit that is itself an input reads as the case's. */
export function formFields(c) {
  const choices = choiceFields(c);
  return Object.fromEntries(Object.entries(FIELDS).map(([group, fields]) => [group, [
    ...(choices[group] ?? []),
    ...fields.map(([path, label, unit, help = '', flags]) => [path, label, unit.startsWith('unit:') ? getPath(c, unit.slice(5)) : unit, help, flags]),
  ]]));
}

export const shoeSchedules = (c) => pipeSchedules(c, PIPES);

/** What the materials chosen give for the two allowables that are not the pipe's Sh: a lookup's answer, or null. */
function materialAnswers({ chosen }) {
  return {
    'materials.Sc': isBlank(chosen.grade) ? null : allowableStress(chosen.grade, COLD_C),
    'materials.shoeS': isBlank(chosen.shoeGrade) ? null : allowableStress(chosen.shoeGrade, chosen.tempC),
  };
}

/** True for an input that can fill others. */
export const isChoice = (path) => path.startsWith('chosen.');

/**
 * The case after one input changed. A choice fills its values; what the database cannot give is left blank, so it is
 * asked for. A new temperature refills Sh and the shoe's allowable unless they were overridden.
 */
export function withShoeInput(before, path, value) {
  const c = withPipeInput(before, path, value, PIPES, TEMPERATURE, DEFAULT_SHOE_CASE);
  const was = materialAnswers(before);
  // A standard shoe's own Sh (kept unrounded) follows a new temperature too, as one the dropdown filled does.
  const filled = before.source?.values?.['materials.Sh'];
  if (path === TEMPERATURE && !isBlank(before.chosen.grade) && !isBlank(filled) && Number(before.materials.Sh) === Number(filled)) {
    const now = allowableStress(before.chosen.grade, value);
    c.materials.Sh = now.ok ? now.value : '';
  }
  for (const [at, answer] of Object.entries(materialAnswers(c))) {
    if (!answer) continue;
    const old = was[at];
    const untouched = isBlank(getPath(before, at)) || (old?.ok && Number(getPath(before, at)) === old.value) || (!isBlank(before.source?.values?.[at]) && Number(getPath(before, at)) === Number(before.source.values[at]));
    const picked = path === (at === 'materials.Sc' ? 'chosen.grade' : SHOE_GRADE);
    if (picked || (path === TEMPERATURE && at === 'materials.shoeS' && untouched)) c.materials[at.split('.')[1]] = answer.ok ? answer.value : '';
  }
  return c;
}

/**
 * Where each input came from, by path: { state, text }. The standard shoe or allowables the case was filled with (its
 * `source`) while the value is still theirs, then a choice's value, then the starting example, then typed.
 */
export function shoeFieldStates(c) {
  const pipe = pipeSources(c, PIPES, TEMPERATURE);
  const answers = materialAnswers(c);
  const shoe = answers['materials.shoeS'];
  const notes = { [SHOE_GRADE]: shoe ? (shoe.ok ? 'Fills the shoe material\'s hot allowable at the design temperature.' : shoe.problem) : 'Not chosen: type its allowable.' };
  if (!isBlank(c.chosen.grade) && pipe.database('materials.Sh')) notes['chosen.grade'] = 'Fills Sc, and Sh at the design temperature.';
  const database = (path) => pipe.database(path) ?? (answers[path]?.ok ? answers[path] : null);
  const fields = Object.values(formFields(c)).flat();
  const states = fieldStates(fields, c, { database, example: (path) => getPath(DEFAULT_SHOE_CASE, path), note: (path) => notes[path] ?? pipe.note(path) });
  for (const f of fields.map(asField)) {
    const from = c.source?.sources?.[f.path];
    const filled = c.source?.values?.[f.path];
    const now = getPath(c, f.path);
    if (!from || isBlank(filled) || isBlank(now)) continue;
    if (database(f.path) && Number(now) !== Number(filled)) continue; // chosen again since: the choice's value is the one to hold it to
    states[f.path] = Number(now) === Number(filled)
      ? { state: FIELD_STATES.DATABASE, text: `Source: ${from}` }
      : { state: FIELD_STATES.OVERRIDE, text: `Override: ${from} gave ${filled}${f.unit ? ` ${f.unit}` : ''}` };
  }
  return states;
}

/** The choices made, as [label, words] pairs for the record. */
export const chosenWords = (c) => Object.values(formFields(c)).flat().map(asField).filter((f) => isChoice(f.path) && !isBlank(getPath(c, f.path)))
  .map((f) => [f.label, `${shownValue(f, getPath(c, f.path))}${f.unit ? ` ${f.unit}` : ''}`]);
