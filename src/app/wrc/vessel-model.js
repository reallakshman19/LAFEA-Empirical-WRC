/**
 * Canvas step A2: one shell with several attachments (roadmap stage A, empirical track).
 *
 * A vessel is a shell and a list of attachments. Each attachment, joined with the shell, is exactly the
 * single case the WRC 537 calculator has always taken, so the WRC core is used as it is:
 *   caseFor(vessel, i) = { ...vessel.shell, ...vessel.attachments[i] }   (in the vessel's units)
 * The shell holds what one shell shares: its size and length, design pressure, allowables and the method
 * settings. An attachment holds the rest: type, size, pad, station, angle around, Kn/Kb and its load cases.
 *
 * The model file is empirical only (owner decision 8, 2026-11-28). LAFEA does not read or write it.
 */
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases } from './wrc-calc.js';
import { FORCE_UNITS, MOMENT_UNITS, UNIT_SYSTEMS, convertCaseUnits } from './wrc-units.js';
import { cleanAxes, cleanGlobal, withGlobalLoads } from './vessel-axes.js';
import { loadTypeOf } from './wrc-load-types.js';

export const VESSEL_SCHEMA = 'lafea-emp-app/vessel/v1';
export const CASE_SCHEMA = 'lafea-emp-app/wrc537-case/v1';
export const MAX_CASES = 20;
export const MAX_ATTACHMENTS = 20;

/** Inputs one shell shares. Everything else in a case belongs to its attachment. */
export const SHELL_KEYS = Object.freeze([
  'shellNps', 'shellSchedule', 'shellGrade', 'designTemperature',
  'title', 'units', 'shellType', 'headInsideRadius', 'headInsideDiameter', 'headInsideDepth', 'headAttachmentOffset', 'shellOutsideDiameter', 'shellThickness', 'corrosionAllowance', 'cylinderLength',
  'designPressure', 'pressureStressMethod', 'allowableS', 'allowableSps', 'occasionalFactor', 'shearCheck', 'shearFactor', 'bendingClass', 'coordinate', 'curveEnd', 'loadDirections', 'maximumCurves', 'axes',
]);
const SHELL = new Set(SHELL_KEYS);

/** The choices made from the engineering database (wrc-inputs.js): blank in a case saved before it, or with typed sizes. */
const NO_CHOICES = Object.freeze(Object.fromEntries(['shellNps', 'shellSchedule', 'shellGrade', 'designTemperature', 'attachmentNps', 'attachmentSchedule', 'attachmentGrade'].map((k) => [k, ''])));

const clone = (value) => JSON.parse(JSON.stringify(value));

/** Fill defaults and turn an old single-load case (`loads`) into the load-case list. */
export function normalizeCase(c) {
  const src = clone(c ?? {});
  const merged = { ...clone(DEFAULT_CASE), ...NO_CHOICES, ...src };
  let cases = Array.isArray(src.loadCases) ? src.loadCases.filter((x) => x && typeof x === 'object') : [];
  if (!cases.length) cases = [{ name: 'Case 1', loads: { ...DEFAULT_CASE.loads, ...(src.loads ?? {}) } }];
  merged.loadCases = cases.slice(0, MAX_CASES).map((x, i) => ({
    name: String(x.name || `Case ${i + 1}`).slice(0, 60),
    loads: Object.fromEntries(Object.keys(DEFAULT_CASE.loads).map((k) => [k, x.loads?.[k] === '' ? '' : Number(x.loads?.[k] ?? 0) || 0])),
    // Canvas A5: a case entered in global axes keeps those; its WRC loads are worked out from them.
    ...(x.global && typeof x.global === 'object' ? { global: cleanGlobal(x.global) } : {}),
    // Step E4: the load type picks the code-check limits; a case without one keeps the shared rule.
    ...(loadTypeOf(x) ? { loadType: loadTypeOf(x) } : {}),
  }));
  merged.activeCase = Number.isInteger(src.activeCase) && src.activeCase >= 0 && src.activeCase < merged.loadCases.length ? src.activeCase : 0;
  delete merged.loads;
  merged.attachmentName = cleanName(src.attachmentName) || 'N1';
  merged.attachmentAngle = src.attachmentAngle === '' ? '' : cleanAngle(src.attachmentAngle);
  merged.axes = cleanAxes(src.axes);
  // Cases saved before units existed are SI. Load units from the other system (an edited file) are converted.
  merged.units = UNIT_SYSTEMS[merged.units] ? merged.units : 'SI';
  return withGlobalLoads(convertCaseUnits(merged, merged.units));
}

/** Degrees around the shell, clockwise from the top seen from the end where the station is measured: 0 ≤ a < 360. */
export function cleanAngle(value) {
  const a = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(a)) return 0;
  return ((a % 360) + 360) % 360;
}
function cleanName(value) { return String(value ?? '').trim().slice(0, 40); }

/** A case split into the shell's part and the attachment's part. */
export function splitCase(c) {
  const shell = {};
  const attachment = {};
  for (const [k, v] of Object.entries(c)) (SHELL.has(k) ? shell : attachment)[k] = v;
  return { shell, attachment };
}

/** A vessel holding one case as its only attachment. */
export function vesselFromCase(c) {
  const { shell, attachment } = splitCase(normalizeCase(c));
  return { shell, attachments: [attachment], active: 0 };
}

/** Attachment `i` as the calculator's case, in the vessel's units, with loads entered in global axes converted. */
export function caseFor(vessel, i = vessel.active) {
  return withGlobalLoads(convertCaseUnits({ ...clone(vessel.shell), ...clone(vessel.attachments[i]) }, vessel.shell.units));
}

/** The vessel with attachment `i` replaced by case `c`; the shell part of `c` becomes the shell for all. */
export function withCase(vessel, i, c) {
  const { shell, attachment } = splitCase(clone(c));
  return { ...vessel, shell, attachments: vessel.attachments.map((a, j) => (j === i ? attachment : a)) };
}

/** The first name N1, N2, … not used yet. */
export function nextName(vessel) {
  const used = new Set(vessel.attachments.map((a) => a.attachmentName));
  for (let k = 1; ; k += 1) if (!used.has(`N${k}`)) return `N${k}`;
}

/** A new attachment's one load case. Its loads are blank, so they are asked for: nothing is taken from another attachment, and no 0 reads as a pass. */
export const NEW_CASE_NAME = 'Case 1';
const blankCase = () => ({ name: NEW_CASE_NAME, loads: Object.fromEntries(Object.keys(DEFAULT_CASE.loads).map((k) => [k, ''])) });

/**
 * True for the load case an attachment starts with while nobody has changed it: its name, no load type, not in global axes, and
 * its loads all blank (a new attachment's) or still the starting case's numbers (in any units: the units are the attachment's,
 * not the case's). A pasted table takes its place; any other case is kept.
 */
export function isUntouchedCase(lc, { forceUnit = 'N', momentUnit = 'N·m' } = {}) {
  if (lc?.name !== NEW_CASE_NAME || lc.global || loadTypeOf(lc)) return false;
  const keys = Object.keys(DEFAULT_CASE.loads);
  if (keys.every((k) => lc.loads?.[k] === '')) return true;
  const start = (k) => DEFAULT_CASE.loads[k];
  if (keys.every((k) => lc.loads?.[k] === start(k))) return true;
  // Switching the unit system converts the numbers: compare them in N and N·mm.
  const unit = (k, force, moment) => (['P', 'Vc', 'Vl'].includes(k) ? FORCE_UNITS[force] : MOMENT_UNITS[moment]);
  return keys.every((k) => {
    const was = start(k) * unit(k, DEFAULT_CASE.forceUnit, DEFAULT_CASE.momentUnit);
    return lc.loads?.[k] !== '' && Math.abs(Number(lc.loads?.[k]) * unit(k, forceUnit, momentUnit) - was) <= 1e-9 * Math.abs(was);
  });
}

/**
 * Attachment `i` again, after the others, a quarter turn further round so the two do not overlap: its type, size, pad and
 * settings. `loads: true` also copies its load cases (a duplicate); without it the new one has one case with blank loads.
 */
export function addAttachment(vessel, i = vessel.active, { loads = false } = {}) {
  if (vessel.attachments.length >= MAX_ATTACHMENTS) return vessel;
  const copy = { ...clone(vessel.attachments[i]), attachmentName: nextName(vessel), attachmentAngle: cleanAngle(Number(vessel.attachments[i].attachmentAngle ?? 0) + 90), ...(loads ? {} : { loadCases: [blankCase()], activeCase: 0 }) };
  return { ...vessel, attachments: [...vessel.attachments, copy], active: vessel.attachments.length };
}

/** The vessel without attachment `i` (the last one cannot be removed). */
export function removeAttachment(vessel, i = vessel.active) {
  if (vessel.attachments.length < 2) return vessel;
  const attachments = vessel.attachments.filter((_, j) => j !== i);
  return { ...vessel, attachments, active: Math.min(vessel.active > i ? vessel.active - 1 : vessel.active, attachments.length - 1) };
}

/** Defaults filled in and every attachment checked as a case; names made unique. Throws when there is no attachment. */
export function normalizeVessel(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.attachments) || !raw.attachments.length) {
    throw new Error('A vessel needs at least one attachment.');
  }
  const shellIn = raw.shell && typeof raw.shell === 'object' ? raw.shell : {};
  const parts = raw.attachments.slice(0, MAX_ATTACHMENTS).filter((a) => a && typeof a === 'object')
    .map((a) => splitCase(normalizeCase({ ...a, ...pick(shellIn) })));
  if (!parts.length) throw new Error('A vessel needs at least one attachment.');
  const vessel = { shell: parts[0].shell, attachments: [], active: 0 };
  for (const { attachment } of parts) {
    const name = attachment.attachmentName;
    vessel.attachments.push({ ...attachment, attachmentName: vessel.attachments.some((a) => a.attachmentName === name) ? nextName(vessel) : name });
  }
  const active = Number(raw.active);
  vessel.active = Number.isInteger(active) && active >= 0 && active < vessel.attachments.length ? active : 0;
  return vessel;
}
function pick(shell) { return Object.fromEntries(Object.entries(shell).filter(([k]) => SHELL.has(k))); }

/** A saved file: a vessel, or a case saved before A2 (it opens as a vessel with one attachment). */
export function vesselFromFile(parsed) {
  if (parsed?.schema === VESSEL_SCHEMA) return normalizeVessel(parsed.vessel);
  if (parsed?.schema === CASE_SCHEMA && parsed.case && typeof parsed.case === 'object') return vesselFromCase(parsed.case);
  throw new Error('Not a vessel or WRC case file.');
}
export function vesselFile(vessel) { return { schema: VESSEL_SCHEMA, vessel: clone(vessel) }; }

/** Inputs the calculator would read as 0 or 1 when blank. The form asks for them, so a blank one is refused, not filled in. */
const REFUSED_BLANK = ['designPressure', 'Kn', 'Kb'];
const refusingBlanks = (c) => ({ ...c, ...Object.fromEntries(REFUSED_BLANK.filter((k) => c[k] === '').map((k) => [k, NaN])) });

/**
 * Every attachment checked on its own, as the calculator checks one: its batch of load cases, and the
 * attachment that governs the shell (highest stress intensity among those calculated). WRC 537 does not
 * cover two attachments close together, so nothing here combines them.
 */
export function checkVessel(vessel) {
  const rows = vessel.attachments.map((a, i) => {
    const c = refusingBlanks(caseFor(vessel, i));
    const batch = calculateWrc537Cases(c);
    return { index: i, name: a.attachmentName, input: c, batch, governing: batch.governing };
  });
  const calculated = rows.filter((r) => r.governing);
  const governing = calculated.length ? calculated.reduce((m, r) => (r.governing.stressIntensity > m.governing.stressIntensity ? r : m)) : null;
  return { rows, governingIndex: governing ? governing.index : null };
}

/**
 * Worked vessel: the lug example's shell with two nozzles and the lug, each at its own station and angle.
 * Stored in SI; the panel shows it in the units chosen.
 */
export const EXAMPLE_VESSELS = Object.freeze({
  TWO_NOZZLES_LUG: Object.freeze({
    shell: Object.freeze({
      title: 'Vessel with two nozzles and a lug', units: 'SI',
      shellOutsideDiameter: 1500, shellThickness: 12, corrosionAllowance: 0, cylinderLength: 4000, designPressure: 0,
      allowableS: '', allowableSps: '', bendingClass: 'Q', coordinate: 'LINEAR_GAMMA',
    }),
    attachments: Object.freeze([
      Object.freeze({ attachmentName: 'N1', attachmentAngle: 0, attachmentType: 'ROUND', attachmentOutsideDiameter: 219.1, attachmentStation: 1000,
        forceUnit: 'N', momentUnit: 'N·m', loadCases: [{ name: 'Operating', loads: { ...DEFAULT_CASE.loads } }] }),
      Object.freeze({ attachmentName: 'N2', attachmentAngle: 90, attachmentType: 'ROUND', attachmentOutsideDiameter: 168.3, attachmentStation: 2400,
        forceUnit: 'N', momentUnit: 'N·m', loadCases: [{ name: 'Operating', loads: { P: -1500, Vc: 400, Vl: -600, Mc: 900, Ml: -1200, Mt: 500 } }] }),
      Object.freeze({ ...EXAMPLE_CASES.LUG_200X100, attachmentName: 'L1', attachmentAngle: 180, attachmentStation: 3000, title: undefined }),
    ]),
    active: 0,
  }),
  /**
   * Canvas A5 check case: the CAESAR II γ = 48 nozzle (docs/emp1, pages 25–29) with its three load cases
   * entered as the global loads CAESAR II imported. A vertical vessel along +Y, the nozzle along +X. The
   * converted loads are the WRC loads CAESAR II printed; the sustained case is the CAESAR_GAMMA48 example.
   */
  CAESAR_GLOBAL: Object.freeze({
    shell: Object.freeze({
      ...splitCase(normalizeCase(EXAMPLE_CASES.CAESAR_GAMMA48)).shell,
      title: 'CAESAR II check case, loads in global axes (vertical vessel, Y up)',
      axes: Object.freeze({ up: 'Y', axis: '+Y', zero: '+X' }),
    }),
    attachments: Object.freeze([
      Object.freeze({ ...splitCase(normalizeCase(EXAMPLE_CASES.CAESAR_GAMMA48)).attachment, attachmentName: 'N1', attachmentAngle: 0, momentUnit: 'N·m',
        loadCases: [
          { name: 'Sustained', global: { Fx: -161, Fy: -2109, Fz: 53, Mx: 775, My: -121, Mz: -33 } },
          { name: 'Expansion', global: { Fx: 1085, Fy: -1636, Fz: -4936, Mx: -8657, My: -3933, Mz: -3031 } },
          { name: 'Occasional', global: { Fx: 1162, Fy: -330, Fz: -107, Mx: 416, My: 1175, Mz: -1486 } },
        ] }),
    ]),
    active: 0,
  }),
});
