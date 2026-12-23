/**
 * A pipe chosen from the database on any tab (docs/ENGINEERING-DATABASE.md): its dropdowns, the values they fill, and
 * what happens to those values when a choice changes. A pipe is { nps, schedule, grade, outsideDiameter, wall, S }.
 * The three choices are optional: a pipe outside the tables is typed. The filled values stay required. Pure: no DOM.
 */
import { isBlank } from '../app/ui-kit/fields.js';
import { allowableStress, pipeGradeOptions, pipeOutsideDiameter, pipeSizeOptions, pipeWall, pipeWallOptions, scheduleStandard } from './engineering-db.js';

export const PIPE_CHOICES = Object.freeze(['nps', 'schedule', 'grade']);

/** The dropdowns of the pipe at `key` ('run'), as page-kit fields; the schedules are those of the size chosen. */
export function pipeChoiceFields(key, group, pipe = {}) {
  const choice = { group, required: false, kind: 'select' };
  return {
    size: [
      [`${key}.nps`, 'Pipe size', '', '', { ...choice, options: pipeSizeOptions() }],
      [`${key}.schedule`, 'Schedule', '', '', { ...choice, options: pipeWallOptions(pipe.nps) }],
    ],
    grade: [`${key}.grade`, 'Material', '', '', { ...choice, options: pipeGradeOptions() }],
  };
}

/** What the database gives for the choices made: { outsideDiameter, wall, S }, each a lookup's answer or null. */
export function pipeDatabase(pipe, tempC) {
  const sized = !isBlank(pipe.nps);
  return {
    outsideDiameter: sized ? pipeOutsideDiameter(pipe.nps, scheduleStandard(pipe.schedule) ?? 'B36.10M') : null,
    wall: sized && !isBlank(pipe.schedule) ? pipeWall(pipe.nps, pipe.schedule) : null,
    S: isBlank(pipe.grade) ? null : allowableStress(pipe.grade, tempC),
  };
}

/** A line under each dropdown: what it fills, or why it could not. */
export function pipeChoiceNotes(pipe, tempC) {
  const db = pipeDatabase(pipe, tempC);
  const say = (answer, chosen, none) => (answer ? (answer.ok ? chosen : answer.problem) : none);
  return {
    nps: say(db.outsideDiameter, 'Fills the outside diameter.', 'Not chosen: type the outside diameter and wall.'),
    schedule: say(db.wall, 'Fills the nominal wall.', isBlank(pipe.nps) ? 'Choose the pipe size first.' : 'Not chosen: choose it, or type the wall.'),
    grade: say(db.S, 'Fills the allowable at the design temperature.', 'Not chosen: type the allowable.'),
  };
}

/**
 * The pipe after a choice changed. `before` and `after` are { pipe, tempC }; `changed` is 'nps', 'schedule', 'grade' or
 * 'temperature'. A new choice fills its own value. A new size clears the schedule and the wall, since the old wall
 * may not exist in it. A new temperature refills S, unless it was overridden. What the database cannot give is left blank, so it
 * shows as required; it never keeps the previous choice's value. Clearing a choice keeps the numbers, now typed.
 */
export function afterPipeChoice(changed, before, after) {
  const pipe = { ...after.pipe };
  const old = pipeDatabase(before.pipe, before.tempC);
  if (changed === 'nps') Object.assign(pipe, { schedule: '' }, isBlank(pipe.nps) ? {} : { wall: '' });
  const now = pipeDatabase(pipe, after.tempC);
  const value = (answer) => (answer.ok ? answer.value : '');
  const untouched = (key) => isBlank(pipe[key]) || (old[key]?.ok && Number(pipe[key]) === old[key].value);
  if (now.outsideDiameter && (changed === 'nps' || (changed === 'schedule' && untouched('outsideDiameter')))) pipe.outsideDiameter = value(now.outsideDiameter);
  if (now.wall && changed === 'schedule') pipe.wall = value(now.wall);
  if (now.S && (changed === 'grade' || (changed === 'temperature' && untouched('S')))) pipe.S = value(now.S);
  return pipe;
}
