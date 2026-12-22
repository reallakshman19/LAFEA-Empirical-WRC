/**
 * Bare pipe on a bearing: the case (inputs), where each input came from, and the run of the hand check (the CRF
 * workbook's formula, barepipe-hand.js) and the shell-theory series (barepipe-series.js). Pure: no DOM.
 * Lengths mm, forces N, stresses MPa.
 *
 * The starting case is the example in the owner's CRF workbook "Bare Pipe - Local Loading" (CRF-4-1, Stress tool box,
 * Pipe Shell Indentation): a 4 in pipe, wall 3.05 mm, on a bearing 100 mm long, 1.778 mm wide (the workbook's table
 * for 4 in), 1,000 N, Sh 138 MPa. Its result, S = 8.158 MPa against 0.67·Sh = 92.46 MPa, is reproduced exactly.
 */
import { BARE_PIPE_TABLE, barePipeHandCheck, tableRow } from './barepipe-hand.js';
import { beamStress, cylinderSeries } from './barepipe-series.js';
import { barePipeFeSpec } from './barepipe-fe.js';

export const BARE_PIPE_CASE_VERSION = 1;
export const BARE_PIPE_E = 200000;
export const BARE_PIPE_NU = 0.3;
export const DEFAULT_BARE_PIPE_CASE = Object.freeze({
  version: BARE_PIPE_CASE_VERSION,
  title: 'Bare pipe on a bearing',
  pipe: Object.freeze({ nps: 4, outsideRadius: 57.15, wall: 3.05, tolerance: 0, corrosion: 0 }),
  pad: Object.freeze({ on: false, thickness: 6, tolerance: 0, length: 150, width: 60 }),
  bearing: Object.freeze({ length: 100, width: 1.778 }),
  load: Object.freeze({ F: 1000 }),
  design: Object.freeze({ Sh: 138 }),
});

/** Every input: [path, label, unit, help]. */
export const BARE_PIPE_FIELDS = Object.freeze({
  pipe: [
    ['pipe.nps', 'Nominal size', 'in', 'Picks the radius and the bearing width from the workbook\'s table (1 to 42 in), unless you type your own.'],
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
    ['bearing.width', 'Bearing width W (round the pipe)', 'mm', 'The contact width. The workbook\'s table gives it by pipe size; its source is not stated.'],
  ],
  load: [
    ['load.F', 'Bearing load', 'N', 'The support\'s load on the pipe, towards the pipe\'s axis (the workbook calls it Fa).'],
  ],
  design: [
    ['design.Sh', 'Allowable Sh', 'MPa', 'The workbook limits S to 0.67 × Sh.'],
  ],
});

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** A saved or typed case, with anything missing taken from the starting case. */
export function normalizeBarePipeCase(raw = {}) {
  const d = DEFAULT_BARE_PIPE_CASE;
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    version: BARE_PIPE_CASE_VERSION,
    title: typeof r.title === 'string' ? r.title.slice(0, 120) : d.title,
    pipe: { ...d.pipe, ...(r.pipe ?? {}) },
    pad: { ...d.pad, ...(r.pad ?? {}) },
    bearing: { ...d.bearing, ...(r.bearing ?? {}) },
    load: { ...d.load, ...(r.load ?? {}) },
    design: { ...d.design, ...(r.design ?? {}) },
  };
}

/** The case with R and W from the workbook's table for its nominal size (unchanged when the size is not in it). */
export function withTableValues(c) {
  const row = tableRow(c.pipe.nps);
  if (!row) return c;
  return { ...c, pipe: { ...c.pipe, outsideRadius: row.radius }, bearing: { ...c.bearing, width: row.width } };
}

/** Where each input came from: 'example', 'table' (the workbook's table for this size), 'typed' or 'blank'. */
export function inputSources(c) {
  const row = tableRow(c.pipe.nps);
  const out = {};
  for (const fields of Object.values(BARE_PIPE_FIELDS)) {
    for (const [path] of fields) {
      const v = get(c, path);
      if (v === '' || v == null) { out[path] = 'blank'; continue; }
      const fromTable = row && ((path === 'pipe.outsideRadius' && Number(v) === row.radius) || (path === 'bearing.width' && Number(v) === row.width));
      const example = Number(v) === Number(get(DEFAULT_BARE_PIPE_CASE, path));
      out[path] = fromTable && !(example && Number(c.pipe.nps) === DEFAULT_BARE_PIPE_CASE.pipe.nps) ? 'table' : example ? 'example' : 'typed';
    }
  }
  return out;
}

export const SOURCE_WORDS = Object.freeze({
  example: 'Example (CRF bare pipe workbook)',
  table: 'The CRF workbook\'s table for this size',
  typed: 'Typed',
  blank: 'Not entered',
});

/** The hand check's input from a case. */
export function handInput(c) {
  return {
    R: c.pipe.outsideRadius, Tnom: c.pipe.wall, tolerance: c.pipe.tolerance, corrosion: c.pipe.corrosion,
    padThickness: c.pad.on ? c.pad.thickness : 0, padTolerance: c.pad.on ? c.pad.tolerance : 0,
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

/** Inputs the check cannot run without ('Input required' when blank); the pad's only with a pad. */
export function missingInputs(c) {
  const out = [];
  for (const [group, fields] of Object.entries(BARE_PIPE_FIELDS)) {
    if (group === 'pad' && !c.pad?.on) continue;
    for (const [path, label] of fields) {
      const v = get(c, path);
      if (v === '' || v == null) out.push(label);
    }
  }
  return out;
}

/** Runs the hand check and the series; a blank required input stops both with 'Input required' and its name. */
export function runBarePipeCase(raw) {
  const c = normalizeBarePipeCase(raw);
  const missing = missingInputs(c);
  if (missing.length) {
    const reasons = [`Input required: ${missing.join(', ')}.`];
    return { case: c, sources: inputSources(c), status: 'INPUT_REQUIRED', missing, hand: { ok: false, reasons }, shell: { ok: false, reasons }, table: BARE_PIPE_TABLE };
  }
  const hand = barePipeHandCheck(handInput(c));
  return { case: c, sources: inputSources(c), status: hand.ok ? 'CALCULATED' : 'NOT_CALCULATED', missing, hand, shell: shellTheory(c), table: BARE_PIPE_TABLE };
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
