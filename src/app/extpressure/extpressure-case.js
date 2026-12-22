/**
 * Pipe under external pressure: the case (inputs), where each input came from, and the classical theory beside the FE
 * (extpressure-theory.js). Pure: no DOM. Lengths mm, pressure and stresses MPa.
 *
 * The starting case is an example, not from a workbook: a 24 in pipe, 6.35 mm wall, rings 3 m apart. The FE (and the
 * theory) take the wall less corrosion and mill tolerance, and the mean radius (OD − t)/2.
 */
import { bressePressure, donnellPressure } from './extpressure-theory.js';
import { UG28_DEFAULTS } from './ug28-case.js';
import { STAYS_DEFAULTS } from './stayed-plate-case.js';
import { CONE_DEFAULTS } from './cone-junction-case.js';
import { EXT_PRESSURE_FE_E, EXT_PRESSURE_FE_NU, extPressureFeProblems, extPressureFeSpec } from './extpressure-fe.js';

export const EXT_PRESSURE_CASE_VERSION = 1;

export const DEFAULT_EXT_PRESSURE_CASE = Object.freeze({
  version: EXT_PRESSURE_CASE_VERSION,
  title: 'Pipe under external pressure',
  pipe: Object.freeze({ outsideDiameter: 610, wall: 6.35, corrosionAllowance: 0, millTolerance: 0 }),
  rings: Object.freeze({ spacing: 3000, endLoad: true }),
  material: Object.freeze({ E: EXT_PRESSURE_FE_E, nu: EXT_PRESSURE_FE_NU }),
  ug28: UG28_DEFAULTS,
  stays: STAYS_DEFAULTS,
  cone: CONE_DEFAULTS,
});

/** Every input: [path, label, unit, help]. */
export const EXT_PRESSURE_FIELDS = Object.freeze({
  pipe: [
    ['pipe.outsideDiameter', 'Pipe outside diameter', 'mm', ''],
    ['pipe.wall', 'Pipe nominal wall', 'mm', 'Mill tolerance and corrosion are taken off it.'],
    ['pipe.millTolerance', 'Mill tolerance', '%', 'Per cent of the nominal wall (12.5 % for most seamless pipe).'],
    ['pipe.corrosionAllowance', 'Corrosion allowance', 'mm', ''],
  ],
  rings: [
    ['rings.spacing', 'Length between the rings L', 'mm', 'Between the stiffening rings, flanges or ends that hold the pipe round. For a pipe with no rings, its whole length between such ends.'],
  ],
  material: [
    ['material.E', 'Elastic modulus E', 'MPa', 'At the design temperature. The start, 200,000 MPa, is a round value for steel, not from a code table.'],
    ['material.nu', 'Poisson\'s ratio ν', '', ''],
  ],
});

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** A saved or typed case, with anything missing taken from the starting case. */
export function normalizeExtPressureCase(raw = {}) {
  const d = DEFAULT_EXT_PRESSURE_CASE;
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    version: EXT_PRESSURE_CASE_VERSION,
    title: typeof r.title === 'string' ? r.title.slice(0, 120) : d.title,
    pipe: { ...d.pipe, ...(r.pipe ?? {}) },
    rings: { ...d.rings, ...(r.rings ?? {}) },
    material: { ...d.material, ...(r.material ?? {}) },
    ug28: { ...d.ug28, ...(r.ug28 ?? {}) },
    stays: { ...d.stays, ...(r.stays ?? {}) },
    cone: { ...d.cone, ...(r.cone ?? {}) },
  };
}

/** Where each input came from: 'example', 'typed' or 'blank'. */
export function inputSources(c) {
  const out = {};
  for (const fields of Object.values(EXT_PRESSURE_FIELDS)) {
    for (const [path] of fields) {
      const v = get(c, path);
      out[path] = v === '' || v == null ? 'blank' : Number(v) === Number(get(DEFAULT_EXT_PRESSURE_CASE, path)) ? 'example' : 'typed';
    }
  }
  return out;
}
export const SOURCE_WORDS = Object.freeze({ example: 'Example (not from a workbook)', typed: 'Typed', blank: 'Blank' });

/** The wall the FE and the theory use: nominal less mill tolerance and corrosion (mm). */
export function effectiveWall(c) {
  const T = num(c.pipe.wall);
  return T * (1 - (num(c.pipe.millTolerance) || 0) / 100) - (num(c.pipe.corrosionAllowance) || 0);
}

/** The FE's input from a case. */
export function feExtPressureInput(c) {
  return { OD: num(c.pipe.outsideDiameter), t: effectiveWall(c), L: num(c.rings.spacing), endLoad: !!c.rings.endLoad };
}

/** Everything the screen shows before the FE: the wall used, and the classical pressures. */
export function runExtPressureCase(raw) {
  const c = normalizeExtPressureCase(raw);
  const input = feExtPressureInput(c);
  const problems = extPressureFeProblems(input);
  const E = num(c.material.E);
  const nu = num(c.material.nu);
  if (!(E > 0)) problems.push('Enter E (more than 0).');
  if (!(nu >= 0 && nu < 0.5)) problems.push('Enter ν from 0 to below 0.5.');
  const base = { case: c, sources: inputSources(c), input };
  if (problems.length) return { ...base, ok: false, problems };
  const spec = extPressureFeSpec(input);
  const theory = { Rm: spec.Rm, t: spec.t, L: spec.L, E, nu, endLoad: spec.endLoad };
  return { ...base, ok: true, problems: [], spec, bresse: bressePressure(theory), donnell: donnellPressure(theory) };
}
