/**
 * Pipe under external pressure: the case (inputs), where each input came from, and the classical theory beside the FE
 * (extpressure-theory.js). Pure: no DOM. Lengths mm, pressure and stresses MPa.
 *
 * The starting case is an example, not from a workbook: an NPS 24 Sch 10 pipe (610 × 6.35 mm) with a mill tolerance of 12.5 %,
 * rings 3 m apart. The FE (and the theory) take the wall less corrosion and mill tolerance, and the mean radius (OD − t)/2.
 */
import { bressePressure, donnellPressure } from './extpressure-theory.js';
import { EXT_PRESSURE_FIELDS } from './extpressure-fields.js';
import { CHART_FOR_MATERIAL, UG28_DEFAULTS, ug28Fields, withMaterialChart } from './ug28-case.js';
import { UG28_TABLE_SOURCE } from './ug28-tables.js';
import { MORE_TABLE_SOURCES } from './ug28-tables-more.js';
import { MATERIAL_CHARTS } from './ug28.js';
import { STAYS_DEFAULTS, STAYS_FIELDS } from './stayed-plate-case.js';
import { CONE_DEFAULTS, CONE_FIELDS } from './cone-junction-case.js';
import { EXT_PRESSURE_FE_E, EXT_PRESSURE_FE_NU, extPressureFeProblems, extPressureFeSpec } from './extpressure-fe.js';
import { elasticModulus, materialNote, poissonsRatio, withMaterialFilled } from '../../data/material-choice.js';
import { pipePaths, pipeSchedules, pipeSources, savedPipe, withPipeInput } from '../../data/pipe-choice.js';
import { FIELD_STATES, fieldStates, getPath, inputRequiredText, isBlank, missingInputs } from '../ui-kit/fields.js';
import { thinWallWarning } from '../ui-kit/possible-size.js';

export const EXT_PRESSURE_CASE_VERSION = 2;

export const DEFAULT_EXT_PRESSURE_CASE = Object.freeze({
  version: EXT_PRESSURE_CASE_VERSION,
  title: 'Pipe under external pressure',
  pipe: Object.freeze({ nps: '24', schedule: 'B36.10M:6.35', outsideDiameter: 610, wall: 6.35, corrosionAllowance: 0, millTolerance: 12.5 }),
  rings: Object.freeze({ spacing: 3000, endLoad: true }),
  material: Object.freeze({ composition: '', E: EXT_PRESSURE_FE_E, nu: EXT_PRESSURE_FE_NU }),
  ug28: UG28_DEFAULTS,
  stays: STAYS_DEFAULTS,
  cone: CONE_DEFAULTS,
});

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/**
 * The mill tolerance the tab started with until 2026-12-27, when the owner chose 12.5 %. A case saved without a tolerance was
 * calculated with this one, so it opens with it and keeps its results.
 */
export const EARLIER_MILL_TOLERANCE = 0;

/** A saved or typed case, with anything missing taken from the starting case (the mill tolerance: from the start it was saved under). */
export function normalizeExtPressureCase(raw = {}) {
  const d = DEFAULT_EXT_PRESSURE_CASE;
  const r = raw && typeof raw === 'object' ? raw : {};
  const saved = Object.keys(r).length > 0;
  return {
    version: EXT_PRESSURE_CASE_VERSION,
    title: typeof r.title === 'string' ? r.title.slice(0, 120) : d.title,
    pipe: { ...d.pipe, ...(saved ? { millTolerance: EARLIER_MILL_TOLERANCE } : {}), ...savedPipe(r.pipe, ['nps', 'schedule']) },
    rings: { ...d.rings, ...(r.rings ?? {}) },
    material: { ...d.material, ...(r.material ?? {}) },
    ug28: { ...d.ug28, ...(r.ug28 ?? {}) },
    stays: { ...d.stays, ...(r.stays ?? {}) },
    cone: { ...d.cone, ...(r.cone ?? {}) },
  };
}

const PIPES = Object.freeze([pipePaths('pipe', { grade: null, S: null })]);
const TEMPERATURE = 'ug28.temperature';

/** What II-D gives for the material chosen, by path; none when no material is chosen. */
const materialAnswers = (c) => (isBlank(c.material.composition) ? {} : {
  'material.E': elasticModulus(c.material.composition, getPath(c, TEMPERATURE)),
  'material.nu': poissonsRatio(c.material.composition),
});

/**
 * The case after one input changed: a pipe size or schedule fills the diameter and wall from the database, a material
 * fills E and ν and UG-28's material table where one is in hand, and a new design temperature fills E again.
 */
export const withExtPressureInput = (before, path, value) => withMaterialChart(before, withMaterialFilled(before, withPipeInput(before, path, value, PIPES, TEMPERATURE, DEFAULT_EXT_PRESSURE_CASE), path, 'material.composition', materialAnswers), path);
export const extPressureScheduleOptions = (c) => pipeSchedules(c, PIPES);

/** The input card's fields, as this case needs them: UG-28's own inputs depend on its material table and the head. */
export const cardFields = (c) => [...Object.values(EXT_PRESSURE_FIELDS).flat(), ...ug28Fields(c)];

function chartNote(path, factor, c) {
  const key = getPath(c, path);
  if (key === 'typed') return 'Type factor B below, read off your material\'s chart.';
  const source = MATERIAL_CHARTS[key]?.source;
  const own = path === 'ug28.chart' ? CHART_FOR_MATERIAL[c.material.composition] : null;
  return source ? `Gives factor ${factor}. ${own?.chart === key ? `${own.why} ` : ''}Source: ${UG28_TABLE_SOURCE[source] ?? MORE_TABLE_SOURCES[source]}` : '';
}

/** Where every input came from, by path: { state, text } (the page kit's states). */
export function extPressureFieldStates(c) {
  const pipes = pipeSources(c, PIPES, TEMPERATURE);
  const answers = materialAnswers(c);
  const notes = { 'material.composition': materialNote(answers, 'E and ν'), 'ug28.chart': chartNote('ug28.chart', 'B', c), 'cone.chart': chartNote('cone.chart', 'A', c) };
  if (c.ug28.chart === 'typed' && isBlank(c.ug28.B) && isBlank(c.material.composition)) notes['ug28.B'] = 'Needed for the UG-28 check only: choose the material above to fill a table, or type B.';
  const states = fieldStates([...cardFields(c), ...STAYS_FIELDS, ...Object.values(CONE_FIELDS).flat()], c, {
    database: (path) => (answers[path]?.ok ? answers[path] : pipes.database(path)), note: (path) => notes[path] ?? pipes.note(path),
    example: (path) => getPath(DEFAULT_EXT_PRESSURE_CASE, path), exampleName: 'not from a workbook',
  });
  // A 0 may be a saved case's old start, which nobody typed: the words say both.
  if (num(c.pipe.millTolerance) === EARLIER_MILL_TOLERANCE) states['pipe.millTolerance'] = { state: FIELD_STATES.TYPED, text: 'Source: Typed, or the start before 27 December 2026 (0 %)' };
  return states;
}

/** The wall the FE and the theory use: nominal less mill tolerance and corrosion (mm); a blank one gives no wall, never 0. */
export function effectiveWall(c) {
  return num(c.pipe.wall) * (1 - num(c.pipe.millTolerance) / 100) - num(c.pipe.corrosionAllowance);
}

/** The FE's input from a case. */
export function feExtPressureInput(c) {
  return { OD: num(c.pipe.outsideDiameter), t: effectiveWall(c), L: num(c.rings.spacing), endLoad: !!c.rings.endLoad };
}

/** Everything the screen shows before the FE: the wall used, the classical pressures, and a warning for a wall typed in metres. */
export function runExtPressureCase(raw) {
  const c = normalizeExtPressureCase(raw);
  const input = feExtPressureInput(c);
  const base = { case: c, states: extPressureFieldStates(c), missing: missingInputs(cardFields(c), c), input, warning: thinWallWarning(c.pipe.outsideDiameter, c.pipe.wall, '') };
  const blank = missingInputs(Object.values(EXT_PRESSURE_FIELDS).flat(), c);
  if (blank.length) return { ...base, ok: false, problems: [inputRequiredText(blank)] };
  const problems = extPressureFeProblems(input);
  const E = num(c.material.E);
  const nu = num(c.material.nu);
  if (!(E > 0)) problems.push('Enter E (more than 0).');
  if (!(nu >= 0 && nu < 0.5)) problems.push('Enter ν from 0 to below 0.5.');
  if (problems.length) return { ...base, ok: false, problems };
  const spec = extPressureFeSpec(input);
  const theory = { Rm: spec.Rm, t: spec.t, L: spec.L, E, nu, endLoad: spec.endLoad };
  return { ...base, ok: true, problems: [], warning: thinWallWarning(c.pipe.outsideDiameter, c.pipe.wall), spec, bresse: bressePressure(theory), donnell: donnellPressure(theory) };
}
