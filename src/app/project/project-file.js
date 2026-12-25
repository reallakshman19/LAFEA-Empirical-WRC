/**
 * Phase 6 (PL-10): one project file for the whole app, `*.lafea-project.json`.
 *
 * Decision 13 (2026-11-30): the file has two separate sections, and each tab reads and writes only its own:
 *  - `wrc`:   exactly a vessel file's content ({ schema: VESSEL_SCHEMA, vessel }), the empirical side;
 *  - `lafea`: the LAFEA plate form's inputs ({ schema: PLATE_SECTION_SCHEMA, plate }), or null if not used;
 *  - `shoe`:  the pipe-shoe case (decision 25; { schema: SHOE_CASE_SCHEMA, … }, shoe-case.js), or absent in a project
 *             saved before it, which then leaves the pipe-shoe calculator alone;
 *  - `trunnion`: the pipe-trunnion case (roadmap R5.1; trunnion-file.js), or absent, which leaves that tab alone;
 *  - `barePipe`: the bare-pipe case (roadmap R5.2; barepipe-file.js), or absent, which leaves that tab alone.
 * Neither engine reads the other's section, so decision 8 (the vessel file is empirical only) still holds.
 * Inputs only: results are recomputed on opening, and FE results are never saved.
 *
 * Opening also accepts a plain vessel file or a WRC case file saved before the canvas (they fill `wrc` only).
 * Pure: no DOM, and no import of the plate model or the FE core, so it stays in the first load.
 */
import { CASE_SCHEMA, VESSEL_SCHEMA, vesselFile, vesselFromFile } from '../wrc/vessel-model.js';
import { shoeCaseFile, shoeCaseFromFile } from '../shoe/shoe-case.js';
import { trunnionCaseFile, trunnionCaseFromFile } from '../trunnion/trunnion-file.js';
import { barePipeCaseFile, barePipeCaseFromFile } from '../barepipe/barepipe-file.js';

export const PROJECT_SCHEMA = 'lafea-emp-app/project/v1';
export const PLATE_SECTION_SCHEMA = 'lafea-emp-app/lafea-plate/v1';
export const PROJECT_EXTENSION = '.lafea-project.json';
const PROJECT_FAMILY = 'lafea-emp-app/project/';

/** The plate form's input keys; anything else in a plate section is dropped on opening. */
export const PLATE_KEYS = Object.freeze([
  'title', 'units', 'formulation', 'shape', 'length', 'height', 'thickness', 'holeDiameter',
  'material', 'temperature', 'elasticModulus', 'poissonRatio', 'edges', 'meshSize', 'probe',
]);

const clone = (value) => JSON.parse(JSON.stringify(value));
const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** A project from the current inputs. `vessel`: the WRC panel's vessel; `plate`: the plate inputs or null. */
export function buildProject({ vessel, plate = null, shoe = null, trunnion = null, barePipe = null, savedAt = new Date(), appVersion = '' }) {
  if (!isPlainObject(vessel)) throw new TypeError('A project needs the vessel.');
  return {
    schema: PROJECT_SCHEMA,
    savedAt: savedAt.toISOString(),
    appVersion: String(appVersion ?? ''),
    wrc: vesselFile(vessel),
    lafea: plate ? { schema: PLATE_SECTION_SCHEMA, plate: cleanPlate(plate) } : null,
    ...(shoe ? { shoe: shoeCaseFile(shoe) } : {}),
    ...(trunnion ? { trunnion: trunnionCaseFile(trunnion) } : {}),
    ...(barePipe ? { barePipe: barePipeCaseFile(barePipe) } : {}),
  };
}

/**
 * Read a parsed file: a project, a vessel file or a WRC case file.
 * Returns { kind: 'PROJECT' | 'VESSEL', vessel, plate, hasPlateSection, savedAt, appVersion }. `plate` is the
 * plate inputs or null; `hasPlateSection` is false for a vessel or case file, which leaves the plate form alone.
 * Throws an Error with a plain message for anything else.
 */
export function readProject(parsed) {
  if (!isPlainObject(parsed)) throw new Error('The file is not a project, vessel or WRC case file.');
  const schema = String(parsed.schema ?? '');
  if (schema === VESSEL_SCHEMA || schema === CASE_SCHEMA) {
    return { kind: 'VESSEL', vessel: vesselFromFile(parsed), plate: null, hasPlateSection: false, shoe: null, trunnion: null, barePipe: null, savedAt: null, appVersion: null };
  }
  if (schema.startsWith(PROJECT_FAMILY) && schema !== PROJECT_SCHEMA) {
    throw new Error(`This project was saved by a newer version of the app (${schema}). Update the app to open it.`);
  }
  if (schema !== PROJECT_SCHEMA) throw new Error('The file is not a project, vessel or WRC case file.');
  if (!isPlainObject(parsed.wrc)) throw new Error('The project has no WRC section.');
  let vessel;
  try {
    vessel = vesselFromFile(parsed.wrc);
  } catch (error) {
    throw new Error(`The project's WRC section cannot be read: ${error.message}`);
  }
  let plate = null;
  if (parsed.lafea !== null && parsed.lafea !== undefined) {
    if (!isPlainObject(parsed.lafea) || parsed.lafea.schema !== PLATE_SECTION_SCHEMA || !isPlainObject(parsed.lafea.plate)) {
      throw new Error('The project\'s LAFEA section cannot be read.');
    }
    plate = cleanPlate(parsed.lafea.plate);
  }
  let shoe = null;
  if (parsed.shoe !== null && parsed.shoe !== undefined) {
    try {
      shoe = shoeCaseFromFile(parsed.shoe);
    } catch (error) {
      throw new Error(`The project's pipe-shoe section cannot be read: ${error.message}`);
    }
  }
  let trunnion = null;
  if (parsed.trunnion !== null && parsed.trunnion !== undefined) {
    try {
      trunnion = trunnionCaseFromFile(parsed.trunnion);
    } catch (error) {
      throw new Error(`The project's pipe-trunnion section cannot be read: ${error.message}`);
    }
  }
  let barePipe = null;
  if (parsed.barePipe !== null && parsed.barePipe !== undefined) {
    try {
      barePipe = barePipeCaseFromFile(parsed.barePipe);
    } catch (error) {
      throw new Error(`The project's bare-pipe section cannot be read: ${error.message}`);
    }
  }
  return {
    kind: 'PROJECT',
    vessel,
    plate,
    hasPlateSection: true,
    shoe,
    trunnion,
    barePipe,
    savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : null,
    appVersion: typeof parsed.appVersion === 'string' ? parsed.appVersion : null,
  };
}

/** The plate inputs with only the form's own keys (a copy). */
export function cleanPlate(plate) {
  if (!isPlainObject(plate)) throw new Error('The plate inputs must be an object.');
  const out = {};
  for (const key of PLATE_KEYS) if (Object.hasOwn(plate, key)) out[key] = clone(plate[key]);
  return out;
}

/** A file name from the project's title: "Reactor feed" → "reactor-feed.lafea-project.json". */
export function projectFileName(title) {
  const slug = String(title ?? '').toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 60);
  return `${slug || 'project'}${PROJECT_EXTENSION}`;
}

/**
 * True when two plate inputs are the same (numbers compared as numbers, key order ignored). A plate saved before
 * plane strain existed has no formulation and is plane stress (Phase 8.3), so it equals one that says so; one saved
 * before the material dropdown equals one with none chosen.
 */
export function samePlate(a, b) {
  const full = (p) => (p && typeof p === 'object' ? { formulation: 'PLANE_STRESS', material: '', temperature: null, ...p } : p);
  return JSON.stringify(canonical(full(a))) === JSON.stringify(canonical(full(b)));
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical(value[k])]));
  }
  if (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))) {
    return Number(value);
  }
  return value ?? null;
}