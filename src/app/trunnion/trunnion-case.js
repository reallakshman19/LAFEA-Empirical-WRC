/**
 * Pipe trunnion: the case (inputs), where each input came from, and the run of the hand checks (Kellogg, and WRC 537
 * where it applies). Pure: no DOM. Lengths mm, forces N, moments N·m, pressure MPa, stresses MPa.
 *
 * The starting case is the example in the owner's CRF trunnion workbook ("Pipe Trunnion Calculation, Rev A", in
 * CRF-4-1/Extended calc2), with its two moment arms made one (the arm 300 mm; FL 8,000 N gives its ML of 2,400 N·m):
 * Kellogg uses only the moments and FA, so its line loads are the workbook's exactly.
 */
import { KELLOGG_ALLOWABLE_CAP, kelloggTrunnionCheck, trunnionBeta } from './trunnion-kellogg.js';
import { DEFAULT_CASE, calculateWrc537 } from '../wrc/wrc-calc.js';
import { weldCheck } from './trunnion-weld.js';

export const TRUNNION_CASE_VERSION = 1;
export const DEFAULT_TRUNNION_CASE = Object.freeze({
  version: TRUNNION_CASE_VERSION,
  title: 'Trunnion on a pipe',
  pipe: Object.freeze({ outsideDiameter: 228.7, wall: 35.2, corrosionAllowance: 3, millTolerance: Object.freeze({ value: 12.5, unit: '%' }) }),
  trunnion: Object.freeze({ outsideDiameter: 168.275, wall: 10.97, arm: 300 }),
  pad: Object.freeze({ on: true, width: 88, thickness: 13, millTolerance: Object.freeze({ value: 0, unit: '%' }) }),
  design: Object.freeze({ pressure: 58.4, Sh: 137.93, factor: 1.5, cap: true, thermal: false }),
  loads: Object.freeze({ FA: 10000, FL: 8000, FC: 10000, ML: 0, MC: 0, MT: 0 }),
  // The weld at the pipe: checked only when a leg is typed; its limits have no default (the app holds none).
  weld: Object.freeze({ leg: '', normal: '', shear: '', equivalent: '' }),
});

/** Every input: [path, label, unit, help]. */
export const TRUNNION_FIELDS = Object.freeze({
  pipe: [
    ['pipe.outsideDiameter', 'Pipe outside diameter', 'mm', 'The run pipe\'s outside diameter.'],
    ['pipe.wall', 'Pipe nominal wall', 'mm', 'Nominal wall; mill tolerance and corrosion are taken off it.'],
    ['pipe.millTolerance.value', 'Mill tolerance', '%', 'Per cent of the nominal wall (12.5 % for most seamless pipe).'],
    ['pipe.corrosionAllowance', 'Corrosion allowance', 'mm', ''],
  ],
  trunnion: [
    ['trunnion.outsideDiameter', 'Trunnion outside diameter', 'mm', ''],
    ['trunnion.wall', 'Trunnion wall', 'mm', '0 for a solid trunnion.'],
    ['trunnion.arm', 'Length to the load', 'mm', 'From the pipe\'s outside surface to where the forces act (the support point).'],
  ],
  pad: [
    ['pad.width', 'Pad width beyond the trunnion', 'mm', 'Measured along the pipe surface from the trunnion\'s outside surface to the pad\'s edge.'],
    ['pad.thickness', 'Pad thickness', 'mm', ''],
  ],
  design: [
    ['design.pressure', 'Design pressure', 'MPa', ''],
    ['design.Sh', 'Allowable Sh', 'MPa', 'Pipe (and trunnion) basic allowable at temperature, B31.3 Table A-1 or your project\'s value.'],
    ['design.factor', 'Allowable factor on Sh', '×', 'The pipe local stress limit is factor × Sh. 1.5 is the CRF workbook\'s value (its note 2: higher values need the engineer\'s justification).'],
  ],
  loads: [
    ['loads.FA', 'FA along the trunnion', 'N', '+ away from the pipe.'],
    ['loads.FL', 'FL along the pipe', 'N', 'At the load point: gives ML = FL × length.'],
    ['loads.FC', 'FC around the pipe', 'N', 'At the load point: gives MC = FC × length.'],
    ['loads.ML', 'Extra ML at the pipe', 'N·m', 'Added to FL × length (bends the trunnion along the pipe).'],
    ['loads.MC', 'Extra MC at the pipe', 'N·m', 'Added to FC × length (bends the trunnion around the pipe).'],
    ['loads.MT', 'MT about the trunnion', 'N·m', 'Torsion: used by WRC 537 and the FE, not by Kellogg.'],
  ],
  weld: [
    ['weld.leg', 'Fillet weld leg', 'mm', 'A ring of equal-leg fillet weld round the trunnion at the pipe. Leave blank to skip the weld check.'],
    ['weld.normal', 'Weld normal stress limit', 'MPa', 'Your weld code\'s or project\'s value: the app holds no weld allowable.'],
    ['weld.shear', 'Weld shear stress limit', 'MPa', ''],
    ['weld.equivalent', 'Weld combined stress limit', 'MPa', 'For √(σ² + 3τ²).'],
  ],
});

/** Inputs the pipe check cannot run without ('Input required' when blank); the pad's only with a pad. */
const OPTIONAL_GROUPS = new Set(['weld']);
export function missingInputs(c) {
  const out = [];
  for (const [group, fields] of Object.entries(TRUNNION_FIELDS)) {
    if (OPTIONAL_GROUPS.has(group) || (group === 'pad' && !c.pad?.on)) continue;
    for (const [path, label] of fields) {
      const v = get(c, path);
      if (v === '' || v == null) out.push(label);
    }
  }
  return out;
}

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** A saved or typed case, with anything missing taken from the starting case. */
export function normalizeTrunnionCase(raw = {}) {
  const d = DEFAULT_TRUNNION_CASE;
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    version: TRUNNION_CASE_VERSION,
    title: typeof r.title === 'string' ? r.title.slice(0, 120) : d.title,
    pipe: { ...d.pipe, ...(r.pipe ?? {}), millTolerance: { ...d.pipe.millTolerance, ...(r.pipe?.millTolerance ?? {}) } },
    trunnion: { ...d.trunnion, ...(r.trunnion ?? {}) },
    pad: { ...d.pad, ...(r.pad ?? {}), millTolerance: { ...d.pad.millTolerance, ...(r.pad?.millTolerance ?? {}) } },
    design: { ...d.design, ...(r.design ?? {}) },
    loads: { ...d.loads, ...(r.loads ?? {}) },
    weld: { ...d.weld, ...(r.weld ?? {}) },
  };
}


/** Where each input came from: 'example' (still the starting case's value), 'typed' (changed), or 'blank'. */
export function inputSources(c) {
  const out = {};
  for (const fields of Object.values(TRUNNION_FIELDS)) {
    for (const [path] of fields) {
      const v = get(c, path);
      const d = get(DEFAULT_TRUNNION_CASE, path);
      out[path] = v === '' || v == null ? 'blank' : d !== '' && Number(v) === Number(d) ? 'example' : 'typed';
    }
  }
  return out;
}
export const SOURCE_WORDS = Object.freeze({
  example: 'Example (CRF trunnion workbook)',
  typed: 'Typed',
  blank: 'Blank',
});

/** The pipe allowable for local stress: factor × Sh, at most Kellogg's 30,000 psi when the cap is on. */
export function pipeAllowable(design) {
  const raw = num(design.Sh) * num(design.factor);
  const capped = design.cap && raw > KELLOGG_ALLOWABLE_CAP;
  return { value: capped ? KELLOGG_ALLOWABLE_CAP : raw, raw, capped };
}

/** The Kellogg input from a case (N, N·mm, MPa). */
export function kelloggInput(c) {
  return {
    pipe: c.pipe,
    trunnion: c.trunnion,
    pad: c.pad.on ? c.pad : null,
    loads: { FA: num(c.loads.FA), FL: num(c.loads.FL), FC: num(c.loads.FC), ML: num(c.loads.ML) * 1000, MC: num(c.loads.MC) * 1000, MT: num(c.loads.MT) * 1000 },
    pressure: num(c.design.pressure) || 0,
    allowable: pipeAllowable(c.design).value,
    trunnionAllowable: num(c.design.Sh),
    thermal: !!c.design.thermal,
  };
}

/**
 * WRC 537 for the same trunnion on the pipe as a cylindrical shell: every load direction tried (the worst governs, as
 * the WRC calculator's "worst direction" option), pressure by thin-shell theory, Kn = Kb = 1, a pad checked at the
 * trunnion and at its edge. β above 0.5 is refused by the calculator with its reason.
 */
export function wrcForTrunnion(c) {
  const H = num(c.trunnion.arm) || 0;
  const k = kelloggInput(c);
  const wall = num(c.pipe.wall);
  const tw = num(c.trunnion.wall);
  const pad = c.pad.on;
  const input = {
    ...DEFAULT_CASE,
    title: c.title,
    shellOutsideDiameter: num(c.pipe.outsideDiameter),
    // WRC 537 on the wall less mill tolerance (as Kellogg here); the calculator takes off the corrosion itself.
    shellThickness: wall - (c.pipe.millTolerance.unit === '%' ? (wall * num(c.pipe.millTolerance.value)) / 100 : num(c.pipe.millTolerance.value)),
    corrosionAllowance: num(c.pipe.corrosionAllowance) || 0,
    attachmentType: 'TRUNNION',
    trunnionConstruction: tw > 0 ? 'HOLLOW' : 'SOLID',
    attachmentOutsideDiameter: num(c.trunnion.outsideDiameter),
    attachmentThickness: tw > 0 ? tw : '',
    padOutsideDiameter: pad ? num(c.trunnion.outsideDiameter) + 2 * num(c.pad.width) : '',
    padThickness: pad ? num(c.pad.thickness) : '',
    cylinderLength: 100 * num(c.pipe.outsideDiameter),
    attachmentStation: 50 * num(c.pipe.outsideDiameter),
    forceUnit: 'N',
    momentUnit: 'N·m',
    loads: { P: k.loads.FA, Vc: k.loads.FC, Vl: k.loads.FL, Mc: (k.loads.FC * H + k.loads.MC) / 1000, Ml: (k.loads.FL * H + k.loads.ML) / 1000, Mt: k.loads.MT / 1000 },
    loadDirections: 'WORST',
    designPressure: num(c.design.pressure) || 0,
  };
  return calculateWrc537(input);
}

/** Everything the screen shows from the hand checks. */
export function runTrunnionCase(raw) {
  const c = normalizeTrunnionCase(raw);
  const missing = missingInputs(c);
  const size = trunnionBeta(c.pipe, c.trunnion);
  if (missing.length) {
    const reasons = [`Input required: ${missing.join(', ')}.`];
    return { case: c, sources: inputSources(c), status: 'INPUT_REQUIRED', missing, allowable: pipeAllowable(c.design), kellogg: { ok: false, reasons }, wrc: { ok: false, reasons: reasons.map((text) => ({ text })) }, weld: { asked: false }, size };
  }
  const kellogg = kelloggTrunnionCheck(kelloggInput(c));
  let wrc;
  try { wrc = wrcForTrunnion(c); } catch (error) { wrc = { ok: false, reasons: [{ text: String(error?.message ?? error) }] }; }
  const moments = kellogg.ok ? kellogg.moments : null;
  const weld = moments ? weldCheck({ weld: c.weld, trunnionDiameter: c.trunnion.outsideDiameter, moments, loads: c.loads }) : { asked: false };
  const status = weld.asked && weld.missing?.length ? 'INPUT_REQUIRED' : kellogg.ok ? 'CALCULATED' : 'NOT_CALCULATED';
  return { case: c, sources: inputSources(c), status, missing: weld.missing ?? [], allowable: pipeAllowable(c.design), kellogg, wrc, weld, size };
}
