/**
 * A pipe chosen from the database on any tab (docs/ENGINEERING-DATABASE.md): its dropdowns, the values they fill, and
 * what happens to those values when a choice changes. A pipe is { nps, schedule, grade, outsideDiameter, wall, S }.
 * The three choices are optional: a pipe outside the tables is typed. The filled values stay required. A tab with a
 * pressure thickness adds { seam, E, W, Y }: how the pipe is made, and the factors it fills. Pure: no DOM.
 */
import { getPath, isBlank, setPath } from '../app/ui-kit/fields.js';
import { allowableStress, pipeGradeOptions, pipeOutsideDiameter, pipeSizeOptions, pipeWall, pipeWallOptions, scheduleInSize, scheduleStandard, scheduleTwinNote } from './engineering-db.js';
import { coefficientY, qualityFactor, seamOptions, specificationOf, weldFactor } from './pressure-factors.js';

export const PIPE_CHOICES = Object.freeze(['nps', 'schedule', 'grade']);
const ALL_CHOICES = Object.freeze([...PIPE_CHOICES, 'seam']);

/** The dropdowns of the pipe at `key` ('run'), as page-kit fields; the schedules are those of the size chosen. */
export function pipeChoiceFields(key, group, pipe = {}) {
  const choice = { group, required: false, kind: 'select' };
  return {
    size: [
      [`${key}.nps`, 'Pipe size', '', '', { ...choice, options: pipeSizeOptions() }],
      [`${key}.schedule`, 'Schedule', '', '', { ...choice, options: pipeWallOptions(pipe.nps) }],
    ],
    grade: [`${key}.grade`, 'Material', '', '', { ...choice, options: pipeGradeOptions() }],
    seam: [`${key}.seam`, 'How the pipe is made', '', '', { ...choice, options: seamOptions(pipe.grade) }],
  };
}

/** What the database gives for the choices made: { outsideDiameter, wall, S, E, W, Y }, each a lookup's answer or null. */
export function pipeDatabase(pipe, tempC) {
  const sized = !isBlank(pipe.nps);
  const graded = !isBlank(pipe.grade);
  return {
    outsideDiameter: sized ? pipeOutsideDiameter(pipe.nps, scheduleStandard(pipe.schedule) ?? 'B36.10M') : null,
    wall: sized && !isBlank(pipe.schedule) ? pipeWall(pipe.nps, pipe.schedule) : null,
    S: graded ? allowableStress(pipe.grade, tempC) : null,
    E: graded ? qualityFactor(pipe.grade, pipe.seam) : null,
    W: graded ? weldFactor(pipe.grade, pipe.seam, tempC) : null,
    Y: graded ? coefficientY(pipe.grade, tempC) : null,
  };
}

/** A line under each dropdown: what it fills, or why it could not. */
export function pipeChoiceNotes(pipe, tempC) {
  const db = pipeDatabase(pipe, tempC);
  const seam = () => {
    if (isBlank(pipe.grade)) return 'Choose the material first, or type E and W.';
    if (isBlank(pipe.seam)) return 'Not chosen: choose it to fill E and W, or type them.';
    return [db.E, db.W].filter((a) => !a.ok).map((a) => a.problem).join(' ') || 'Fills E and W.';
  };
  const say = (answer, chosen, none) => (answer ? (answer.ok ? chosen : answer.problem) : none);
  return {
    nps: say(db.outsideDiameter, 'Fills the outside diameter.', 'Not chosen: type the outside diameter and wall.'),
    schedule: say(db.wall, ['Fills the nominal wall.', scheduleTwinNote(pipe.nps, pipe.schedule)].filter(Boolean).join(' '), isBlank(pipe.nps) ? 'Choose the pipe size first.' : 'Not chosen: choose it, or type the wall.'),
    grade: say(db.S, `Fills the allowable${'Y' in pipe ? ' and Y' : ''} at the design temperature.`, 'Not chosen: type the allowable.'),
    seam: seam(),
  };
}

/**
 * The pipe after a choice changed. `before` and `after` are { pipe, tempC }; `changed` is 'nps', 'schedule', 'grade', 'seam'
 * or 'temperature'. A new choice fills its own value. A new size keeps the schedule by its name (STD stays STD) and
 * takes that size's wall; with no such name in it, or with a wall typed over the schedule's, both are cleared, since the
 * old wall may not exist in it. A new material of another
 * specification asks how the pipe is made again, unless there is only one way. A new temperature refills S, W and Y, unless overridden. What the database cannot give is left blank, so it
 * shows as required; it never keeps the previous choice's value. Clearing a choice keeps the numbers, now typed.
 */
export function afterPipeChoice(changed, before, after) {
  const pipe = { ...after.pipe };
  const old = pipeDatabase(before.pipe, before.tempC);
  const own = old.wall?.ok && Number(pipe.wall) === old.wall.value; // the wall is the schedule's, not typed
  if (changed === 'nps') Object.assign(pipe, { schedule: own ? scheduleInSize(before.pipe.schedule, before.pipe.nps, pipe.nps) : '' }, isBlank(pipe.nps) ? {} : { wall: '' });
  if (changed === 'grade') {
    const seams = seamOptions(pipe.grade).map((o) => o.value);
    if (specificationOf(pipe.grade) !== specificationOf(before.pipe.grade)) pipe.seam = seams.length === 1 ? seams[0] : '';
  }
  const now = pipeDatabase(pipe, after.tempC);
  const value = (answer) => (answer.ok ? answer.value : '');
  const untouched = (key) => isBlank(pipe[key]) || (old[key]?.ok && Number(pipe[key]) === old[key].value);
  if (now.outsideDiameter && (changed === 'nps' || (changed === 'schedule' && untouched('outsideDiameter')))) pipe.outsideDiameter = value(now.outsideDiameter);
  if (now.wall && (changed === 'schedule' || changed === 'nps')) pipe.wall = value(now.wall);
  for (const name of ['S', 'W', 'Y']) if (now[name] && (changed === 'grade' || (changed === 'temperature' && untouched(name)))) pipe[name] = value(now[name]);
  if (now.E && changed === 'grade') pipe.E = value(now.E);
  if (now.E && changed === 'seam' && !isBlank(pipe.seam)) Object.assign(pipe, { E: value(now.E), W: value(now.W) });
  return pipe;
}

/**
 * Where a tab keeps a pipe's values: { nps, schedule, grade, outsideDiameter, wall, S }, each a path in its case. A pipe
 * whose material is not chosen on its own (a trunnion of the pipe's grade) has grade and S left out: { grade: null, S: null }.
 * A tab with a pressure thickness adds { seam, E, W, Y }, each a path. A tab that keeps the outside radius gives { outsideDiameter: null, outsideRadius: path } and gets half the diameter.
 */
export function pipePaths(key, overrides = {}) {
  const paths = Object.fromEntries([...PIPE_CHOICES, 'outsideDiameter', 'wall', 'S'].map((name) => [name, `${key}.${name}`]));
  return Object.freeze(Object.fromEntries(Object.entries({ ...paths, ...overrides }).filter(([, path]) => path)));
}
function pipeAt(values, paths) {
  const pipe = Object.fromEntries(Object.entries(paths).map(([name, path]) => [name, getPath(values, path)]));
  if (paths.outsideRadius) pipe.outsideDiameter = isBlank(pipe.outsideRadius) ? '' : 2 * Number(pipe.outsideRadius);
  return pipe;
}
const half = (answer) => ({ ...answer, value: answer.value / 2, source: { ...answer.source, note: `${answer.source.note}, half the outside diameter` } });

/** For fieldStates(): { database, note }, functions of a path, for a tab's pipes. */
export function pipeSources(values, pipes, temperaturePath) {
  const given = {};
  const notes = {};
  const tempC = getPath(values, temperaturePath);
  for (const paths of pipes) {
    const pipe = pipeAt(values, paths);
    const answers = pipeDatabase(pipe, tempC);
    if (answers.outsideDiameter?.ok) answers.outsideRadius = half(answers.outsideDiameter);
    for (const [name, answer] of Object.entries(answers)) if (answer?.ok && paths[name]) given[paths[name]] = answer;
    for (const [name, note] of Object.entries(pipeChoiceNotes(pipe, tempC))) if (paths[name]) notes[paths[name]] = note;
  }
  return { database: (path) => given[path] ?? null, note: (path) => notes[path] ?? '' };
}

/**
 * A copy of the case after one input changed, with what a pipe's choice or the temperature fills. A tab that gives its starting
 * case as `example` keeps the schedule from size to size, except the starting pipe's own: that was nobody's choice, so
 * it is asked for. Without it (the WRC 537 tab) a new size always asks for its schedule.
 */
export function withPipeInput(before, path, value, pipes, temperaturePath, example = null) {
  const after = structuredClone(before);
  setPath(after, path, value);
  for (const paths of pipes) {
    const changed = path === temperaturePath ? 'temperature' : ALL_CHOICES.find((name) => paths[name] === path);
    if (!changed) continue;
    const was = pipeAt(before, paths);
    const start = example ? pipeAt(example, paths) : null;
    if (changed === 'nps' && (!start || (was.nps === start.nps && was.schedule === start.schedule))) was.schedule = '';
    const pipe = afterPipeChoice(changed, { pipe: was, tempC: getPath(before, temperaturePath) }, { pipe: pipeAt(after, paths), tempC: getPath(after, temperaturePath) });
    if (paths.outsideRadius) pipe.outsideRadius = isBlank(pipe.outsideDiameter) ? '' : pipe.outsideDiameter / 2;
    for (const [name, at] of Object.entries(paths)) setPath(after, at, pipe[name]);
  }
  return after;
}

/** The options that follow another choice: { path: options }. The schedules follow the size; how it is made, the material. */
export const pipeSchedules = (values, pipes) => Object.fromEntries(pipes.flatMap((paths) => [
  [paths.schedule, pipeWallOptions(getPath(values, paths.nps))],
  ...(paths.seam ? [[paths.seam, seamOptions(getPath(values, paths.grade))]] : []),
]));

/** A saved pipe from before the database: its choices stay blank, so its typed numbers are not read as overrides. */
export const savedPipe = (pipe, choices = PIPE_CHOICES) => (pipe ? { ...Object.fromEntries(choices.map((name) => [name, ''])), ...pipe } : {});
