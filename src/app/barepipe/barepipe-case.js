/**
 * Bare pipe on a bearing: the case (inputs), where each input came from, and the run of the hand check (the CRF
 * workbook's formula, barepipe-hand.js) and the shell-theory series (barepipe-series.js). Pure: no DOM.
 * Lengths mm, forces N, stresses MPa.
 *
 * The starting case is the example in the owner's CRF workbook "Bare Pipe - Local Loading" (CRF-4-1, Stress tool box,
 * Pipe Shell Indentation): a 4 in pipe, wall 3.05 mm, on a bearing 100 mm long, 1.778 mm wide (the workbook's table
 * for 4 in), 1,000 N, Sh 138 MPa (the pipe is ASME B36.10M's NPS 4 Sch 10; the Sh names no material). Its result, S = 8.158 MPa against 0.67·Sh = 92.46 MPa, is reproduced exactly.
 */
import { BARE_PIPE_TABLE, barePipeHandCheck, tableRow } from './barepipe-hand.js';
import { beamStress, cylinderSeries } from './barepipe-series.js';
import { barePipeFeProblems, barePipeFeSpec } from './barepipe-fe.js';
import { barePipeCheck } from './barepipe-check.js';
import { npsNumber, npsOfNumber } from '../../data/engineering-db.js';
import { pipeChoiceFields, pipePaths, pipeSchedules, pipeSources, savedPipe, withPipeInput } from '../../data/pipe-choice.js';
import { FIELD_STATES, fieldStates, getPath, inputRequiredText, isBlank, missingInputs as blankInputs } from '../ui-kit/fields.js';
import { thinWallWarning } from '../ui-kit/possible-size.js';

export const BARE_PIPE_CASE_VERSION = 2;
export const BARE_PIPE_E = 200000;
export const BARE_PIPE_NU = 0.3;
export const DEFAULT_BARE_PIPE_CASE = Object.freeze({
  version: BARE_PIPE_CASE_VERSION,
  title: 'Bare pipe on a bearing',
  pipe: Object.freeze({ nps: '4', schedule: 'B36.10M:3.05', grade: '', outsideRadius: 57.15, wall: 3.05, tolerance: 0, corrosion: 0 }),
  pad: Object.freeze({ on: false, thickness: 6, tolerance: 0, length: 150, width: 60 }),
  bearing: Object.freeze({ length: 100, width: 1.778 }),
  load: Object.freeze({ F: 1000 }),
  design: Object.freeze({ temperature: '', Sh: 138 }),
});

/** Every input: [path, label, unit, help, { required }] (the page kit's fields, src/app/ui-kit/fields.js). */
export const BARE_PIPE_FIELDS = Object.freeze({
  pipe: [
    ...pipeChoiceFields('pipe').size,
    ['pipe.outsideRadius', 'Pipe radius R (outside)', 'mm', 'Half the outside diameter, as the workbook takes it.'],
    ['pipe.wall', 'Pipe nominal wall', 'mm', ''],
    ['pipe.tolerance', 'Wall tolerance', 'mm', 'Taken off the nominal wall, in mm as the workbook has it.'],
    ['pipe.corrosion', 'Corrosion allowance', 'mm', ''],
  ],
  pad: [
    ['pad.thickness', 'Pad nominal thickness', 'mm', ''],
    ['pad.tolerance', 'Pad tolerance', 'mm', ''],
    ['pad.length', 'Pad length along the pipe', 'mm', 'Used by the FE only (the hand check adds the pad to the wall).'],
    ['pad.width', 'Pad width round the pipe', 'mm', 'Measured along the pipe\'s surface. Used by the FE only.'],
  ],
  bearing: [
    ['bearing.length', 'Bearing length L (along the pipe)', 'mm', 'The length of pipe resting on the support, e.g. the beam flange width.'],
    ['bearing.width', 'Bearing width W (round the pipe)', 'mm', 'The contact width. Choosing a pipe size fills it from the workbook\'s table (NPS 1 to 42); that table\'s own source is not stated.'],
  ],
  load: [
    ['load.F', 'Bearing load', 'N', 'The support\'s load on the pipe, towards the pipe\'s axis (the workbook calls it Fa).'],
  ],
  design: [
    ['design.temperature', 'Design temperature', '°C', 'For the allowable of the material chosen below. Nothing else uses it.', { required: false }],
    pipeChoiceFields('pipe').grade,
    ['design.Sh', 'Allowable Sh', 'MPa', 'The check holds the stress to 0.67 × Sh, the workbook\'s limit.'],
  ],
});

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** A saved case from before the database has its size as a number of inches (1.5), not as the size ('1 1/2'). */
const withSize = (pipe) => (typeof pipe.nps === 'number' ? { ...pipe, nps: npsOfNumber(pipe.nps) ?? '' } : pipe);

/** A saved or typed case, with anything missing taken from the starting case. */
export function normalizeBarePipeCase(raw = {}) {
  const d = DEFAULT_BARE_PIPE_CASE;
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    version: BARE_PIPE_CASE_VERSION,
    title: typeof r.title === 'string' ? r.title.slice(0, 120) : d.title,
    pipe: withSize({ ...d.pipe, ...savedPipe(r.pipe) }),
    pad: { ...d.pad, ...(r.pad ?? {}) },
    bearing: { ...d.bearing, ...(r.bearing ?? {}) },
    load: { ...d.load, ...(r.load ?? {}) },
    design: { ...d.design, ...(r.design ? { temperature: '', ...r.design } : {}) },
  };
}

const PIPES = Object.freeze([pipePaths('pipe', { outsideDiameter: null, outsideRadius: 'pipe.outsideRadius', S: 'design.Sh' })]);
const TEMPERATURE = 'design.temperature';
const bearingRow = (c) => (isBlank(c.pipe.nps) ? null : tableRow(npsNumber(c.pipe.nps)));

/** The case after one input changed: the database fills the pipe; a new size takes the workbook's bearing width, if any. */
export function withBarePipeInput(before, path, value) {
  const c = withPipeInput(before, path, value, PIPES, TEMPERATURE, DEFAULT_BARE_PIPE_CASE);
  if (path === 'pipe.nps' && !isBlank(value)) c.bearing.width = bearingRow(c)?.width ?? '';
  return c;
}
export const barePipeScheduleOptions = (c) => pipeSchedules(c, PIPES);

/** Where each input came from, by path: { state, text } (the page kit's states). The workbook's table is not a database. */
export function barePipeFieldStates(c) {
  const states = fieldStates(Object.values(BARE_PIPE_FIELDS).flat(), c, {
    ...pipeSources(c, PIPES, TEMPERATURE), example: (path) => getPath(DEFAULT_BARE_PIPE_CASE, path), exampleName: 'CRF bare pipe workbook',
  });
  if (!isBlank(c.bearing.width) && Number(c.bearing.width) === bearingRow(c)?.width) states['bearing.width'] = { state: FIELD_STATES.EXAMPLE, text: 'Source: The CRF workbook\'s table for this size' };
  return states;
}

/** The hand check's input from a case. */
export function handInput(c) {
  return {
    R: c.pipe.outsideRadius, Tnom: c.pipe.wall, tolerance: c.pipe.tolerance, corrosion: c.pipe.corrosion,
    padSize: c.pad.on ? { length: c.pad.length, width: c.pad.width } : null, padThickness: c.pad.on ? c.pad.thickness : 0, padTolerance: c.pad.on ? c.pad.tolerance : 0,
    length: c.bearing.length, width: c.bearing.width, load: c.load.F, Sh: c.design.Sh,
  };
}

/** The FE's input from a case: the wall less tolerance and corrosion; the pad less its tolerance, with its size. */
export function feBarePipeInput(c) {
  const T = num(c.pipe.wall) - (num(c.pipe.tolerance) || 0) - (num(c.pipe.corrosion) || 0);
  const pad = c.pad.on ? { thickness: num(c.pad.thickness) - (num(c.pad.tolerance) || 0), length: num(c.pad.length), width: num(c.pad.width) } : null;
  return { OD: 2 * num(c.pipe.outsideRadius), T, length: num(c.bearing.length), width: num(c.bearing.width), load: num(c.load.F), pad };
}

/** Terms for the series: enough for the bearing's width and length and the wall's bending length. */
export function seriesTerms(spec) {
  const ld = spec.loads[0];
  const root = Math.sqrt(spec.Rm * spec.T);
  const n = Math.min(3000, Math.max(400, Math.ceil((10 * Math.PI * spec.Rm) / Math.max(Math.min(ld.c1 > 0 ? ld.c1 : spec.T, root), 0.25 * spec.T))));
  const m = Math.min(3000, Math.max(400, Math.ceil((10 * spec.Lp) / Math.max(Math.min(ld.c2 > 0 ? ld.c2 : spec.T, root), 0.25 * spec.T))));
  return { m, n };
}

/**
 * The shell-theory answer for the case's bearing (same pipe as the FE: the corroded wall, diaphragm ends 3 outside
 * diameters away), at the bearing's centre and at its end along the pipe, with the beam stress taken away.
 * Not with a pad (the series takes one wall). Returns { ok, reasons } or { ok, centre, end, governing, terms, spec }.
 */
export function shellTheory(c) {
  if (c.pad.on) return { ok: false, reasons: ['The shell-theory series takes one wall all round the pipe, so it is not used with a pad; the FE models the pad.'] };
  const input = feBarePipeInput(c);
  if (!(input.OD > 0) || !(input.T > 0) || !(input.T < input.OD / 2) || !(input.length > 0) || !(input.width >= 0) || !(Math.abs(input.load) > 0)) {
    return { ok: false, reasons: ['Needs the pipe radius, a wall more than 0 after tolerance and corrosion, the bearing\'s length and width, and a load.'] };
  }
  const spec = barePipeFeSpec(input);
  const ld = spec.loads[0];
  const terms = seriesTerms(spec);
  const places = [{ id: 'CENTRE', label: 'Centre of the bearing', x: ld.x0 }, { id: 'END', label: 'End of the bearing (along the pipe)', x: ld.x0 + ld.c2 }];
  const values = cylinderSeries({ R: spec.Rm, t: spec.T, Lp: spec.Lp, E: BARE_PIPE_E, nu: BARE_PIPE_NU, loads: spec.loads, points: places.map((p) => ({ x: p.x, theta: 0 })), ...terms });
  const rows = places.map((p, k) => {
    const b = beamStress({ R: spec.Rm, t: spec.T, Lp: spec.Lp, loads: spec.loads }, p.x, 0);
    const v = values[k];
    const out = { x: v.out.x - b, h: v.out.h };
    const inn = { x: v.in.x - b, h: v.in.h };
    const si = (s) => Math.max(Math.abs(s.x), Math.abs(s.h), Math.abs(s.x - s.h));
    return { ...p, deflection: v.w, out, in: inn, intensity: Math.max(si(out), si(inn)), surface: si(out) >= si(inn) ? 'outside' : 'inside' };
  });
  const governing = rows.reduce((a, b) => (b.intensity > a.intensity ? b : a));
  return { ok: true, rows, governing, terms, spec };
}

/** The inputs this case uses, by group: the pad's only with a pad. */
export const activeBarePipeFields = (c) => Object.fromEntries(Object.entries(BARE_PIPE_FIELDS).filter(([g]) => g !== 'pad' || c.pad?.on));

/** Inputs the check cannot run without ('Input required' when blank). */
export const missingInputs = (c) => blankInputs(Object.values(activeBarePipeFields(c)).flat(), c);

/** What stops the FE: a blank input it uses, by name (a blank tolerance is not taken as 0), or a shape it cannot mesh. */
export function feProblems(c) {
  const missing = blankInputs(Object.entries(activeBarePipeFields(c)).filter(([g]) => g !== 'design').flatMap(([, f]) => f), c);
  return missing.length ? [inputRequiredText(missing)] : barePipeFeProblems(feBarePipeInput(c));
}

/** Runs the hand check, the series, and the check the series decides (barepipe-check.js); a blank required input stops all three with 'Input required' and its name. */
export function runBarePipeCase(raw) {
  const c = normalizeBarePipeCase(raw);
  const missing = missingInputs(c);
  if (missing.length) {
    const reasons = [inputRequiredText(missing)];
    return { case: c, states: barePipeFieldStates(c), status: 'INPUT_REQUIRED', missing, hand: { ok: false, reasons }, shell: { ok: false, reasons }, check: { ok: false, reasons }, table: BARE_PIPE_TABLE };
  }
  const hand = barePipeHandCheck(handInput(c));
  const shell = shellTheory(c);
  const warning = hand.ok ? thinWallWarning(2 * num(c.pipe.outsideRadius), c.pipe.wall) : '';
  return { case: c, states: barePipeFieldStates(c), status: hand.ok ? 'CALCULATED' : 'NOT_CALCULATED', missing, warning, hand, shell, check: barePipeCheck({ hand, shell }), table: BARE_PIPE_TABLE };
}

/** The FE's results beside the hand check and the series (MPa). */
export function barePipeFeComparison(result, hand, shell) {
  const last = result.at(-1);
  const prev = result.length > 1 ? result.at(-2) : null;
  const change = prev ? last.peak.intensity / prev.peak.intensity - 1 : NaN;
  return {
    peak: last.peak,
    peakBeyondPad: last.peakBeyondPad,
    centre: last.centre,
    change,
    overWorkbook: hand.ok ? last.peak.intensity / hand.S : NaN,
    overSeries: shell?.ok ? last.peak.intensity / shell.governing.intensity : NaN,
    allowable: hand.ok ? hand.allowable : NaN,
  };
}
