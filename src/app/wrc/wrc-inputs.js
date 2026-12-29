/**
 * The WRC 537 calculator's inputs: the form's fields, which of them apply, what the engineering database fills
 * (docs/ENGINEERING-DATABASE.md), where each value came from, and which required ones are blank. Pure: no DOM.
 * A case keeps lengths in mm, stresses in MPa and the temperature in °C; what is shown is in the case's units.
 */
import {
  DEFAULT_CASE, EXAMPLE_CASES, FORCE_UNITS, MOMENT_UNITS, WRC_ATTACHMENT_TYPES, WRC_PRESSURE_METHODS, WRC_SCF_METHODS, WRC_SHEAR_CHECK, WRC_SHEAR_CHECK_HELP,
  WRC_SHEAR_FACTOR_HELP, WRC_SHELL_TYPES, WRC_TRUNNION_CONSTRUCTION, hasPad, isRectangular, isSphereShell, isTrunnion,
} from './wrc-calc.js';
import { NOZZLE_WALL_HELP } from './wrc-nozzle-wall.js';
import { FORMER_OCCASIONAL_FACTOR } from './wrc-load-types.js';
import { EXAMPLE_VESSELS, caseFor, normalizeCase, normalizeVessel } from './vessel-model.js';
import { FORCE_KEYS, usesGlobal } from './vessel-axes.js';
import { roundSig, toDisplay, unitSystem } from './wrc-units.js';
import { PIPE_CHOICES, pipePaths, pipeSources, withPipeInput } from '../../data/pipe-choice.js';
import { materialOptions, pipeSizeOptions, pipeWallOptions } from '../../data/engineering-db.js';
import { FIELD_STATES, esc, fieldState, isBlank, shownValue } from '../ui-kit/fields.js';

const isSolid = (c) => isTrunnion(c) && c.trunnionConstruction !== 'HOLLOW';
/** The attachment's wall: the sphere nozzle charts need it, and so does the check of the attachment's own wall. */
const wallNeeded = (c) => !isRectangular(c) && !isSolid(c) && (isSphereShell(c) || !isBlank(c.nozzleAllowable));

/**
 * The form. `kind` 'length' is stored in mm, 'stress' (stress or pressure) in MPa and 'temperature' in °C, and shown in
 * the case's units (wrc-units.js). `help` is shown under the input and read with it by screen readers. `choice` is a
 * dropdown from the database, `select` a method's own list. `blank` says what a blank optional input does.
 */
const HEADS = 'ELLIPSOIDAL_HEAD TORISPHERICAL_HEAD';
const SPHERES = `SPHERE ${HEADS}`;
export const WRC_FIELDS = Object.freeze([
  { group: 'Shell', key: 'shellType', label: 'Shell', select: WRC_SHELL_TYPES,
    help: 'Cylinder: WRC 537 section 4. Sphere or head: WRC 537 section 3. An ellipsoidal head uses its radius at the attachment (§3.5.3); a torispherical head its crown radius, for an attachment in the crown (common practice).' },
  { group: 'Shell', key: 'shellNps', label: 'Pipe size', choice: 'size', optional: true, shell: 'CYLINDER',
    help: 'For a shell that is a pipe. A rolled shell or a vessel has no table: type its size.' },
  { group: 'Shell', key: 'shellSchedule', label: 'Schedule', choice: 'wall', optional: true, shell: 'CYLINDER', help: '' },
  { group: 'Shell', key: 'shellOutsideDiameter', label: 'Outside diameter', kind: 'length', shell: 'CYLINDER SPHERE',
    help: 'Outside diameter of the shell, as built.' },
  { group: 'Shell', key: 'headInsideRadius', label: 'Inside radius at the attachment', kind: 'length', shell: HEADS,
    help: 'Inside radius of curvature of the head where the attachment meets it, as built. Torispherical: the crown (dish) radius. Ellipsoidal: the radius at that point, or work it out from the head below.' },
  { group: 'Shell', key: 'headInsideDiameter', label: 'Head inside diameter (D)', kind: 'length', optional: true, blank: 'the radius is as typed above', shell: 'ELLIPSOIDAL_HEAD',
    help: 'To work out the radius at the attachment: the head\'s inside diameter at the tangent line.' },
  { group: 'Shell', key: 'headInsideDepth', label: 'Head inside depth (h)', kind: 'length', optional: true, blank: 'a 2:1 head, h = D/4', shell: 'ELLIPSOIDAL_HEAD',
    help: 'From the tangent line to the inside of the crown.' },
  { group: 'Shell', key: 'headAttachmentOffset', label: 'Attachment centre from the head\'s axis', kind: 'length', optional: true, blank: 'on the axis', shell: 'ELLIPSOIDAL_HEAD',
    help: 'Measured square to the axis. 0 or empty for an attachment on the axis. Used to tell whether the attachment stays in the crown.' },
  { group: 'Shell', key: 'shellThickness', label: 'Nominal thickness', kind: 'length',
    help: 'Wall thickness as built. The corrosion allowance is taken off it.' },
  { group: 'Shell', key: 'corrosionAllowance', label: 'Corrosion allowance', kind: 'length',
    help: 'Taken off the wall before the stresses are worked out. 0 for none.' },
  { group: 'Attachment', key: 'attachmentName', label: 'Name', text: true,
    help: 'Its tag on the drawing and in the table of all attachments, for example N1 or L2.' },
  { group: 'Attachment', key: 'attachmentType', label: 'Type', select: WRC_ATTACHMENT_TYPES,
    help: 'Nozzle: a pipe that opens the shell. Trunnion: a round support that does not. Rectangular: a lug or plate.' },
  { group: 'Attachment', key: 'trunnionConstruction', label: 'Trunnion construction', select: WRC_TRUNNION_CONSTRUCTION, only: 'TRUNNION',
    help: 'On a cylinder WRC 537 gives a solid bar and a pipe of the same diameter the same shell stress. On a sphere a solid bar is read on the rigid charts and a pipe on the nozzle charts.' },
  { group: 'Attachment', key: 'attachmentNps', label: 'Pipe size', choice: 'size', optional: true, only: 'ROUND TRUNNION',
    help: 'For a nozzle or trunnion made of pipe.' },
  { group: 'Attachment', key: 'attachmentSchedule', label: 'Schedule', choice: 'wall', optional: true, only: 'ROUND TRUNNION', hollow: true, help: '' },
  { group: 'Attachment', key: 'attachmentOutsideDiameter', label: 'Outside diameter at shell', kind: 'length', only: 'ROUND TRUNNION',
    help: 'Where it meets the shell. On a cylinder WRC 537 needs β = 0.875·r0/Rm from 0.05 to 0.5; on a sphere U = r0/√(Rm·T) within the range of the charts.' },
  { group: 'Attachment', key: 'attachmentThickness', label: 'Wall thickness at shell (t)', kind: 'length', only: 'ROUND TRUNNION', shell: SPHERES, orWhen: 'scfMethod APPENDIX_B|nozzleAllowable *|attachmentSchedule *|weldLeg *', needed: wallNeeded, blank: 'the stress in the attachment itself is not calculated',
    help: 'Nozzle or pipe-trunnion wall as built; its own corrosion allowance, below, is taken off it. The sphere nozzle charts need γ = rm/t and τ = T/t. On a cylinder it is used only for the stress in the attachment itself: with Kn and Kb from the fillet radius, or with an allowable stress for the attachment, and by the fatigue screen with the weld leg. Not used for a solid trunnion.' },
  { group: 'Attachment', key: 'attachmentCorrosion', label: 'Corrosion allowance of that wall', kind: 'length', optional: true, only: 'ROUND TRUNNION', shell: SPHERES, orWhen: 'scfMethod APPENDIX_B|nozzleAllowable *|attachmentSchedule *|weldLeg *', hollow: true, blank: 'nothing is taken off this wall',
    help: 'Taken off the inside of the nozzle or pipe trunnion, wherever its wall thickness is used; the outside diameter stays. 0 if it does not corrode, or if the wall above is already the corroded one. The shell\'s allowance is not carried over by itself.' },
  { group: 'Attachment', key: 'weldLeg', label: 'Fillet weld leg at the shell', kind: 'length', optional: true, only: 'ROUND TRUNNION RECTANGULAR', shell: 'CYLINDER', hollow: true, blank: 'the fatigue screen reads the shell\'s side of the weld only, and gives no pass',
    help: 'Used by the fatigue screen alone: with it (and the wall thickness of a nozzle or trunnion), the screen reads both sides of the weld. No WRC 537 stress and no other check uses it.' },
  { group: 'Attachment', key: 'attachmentLength', label: 'Length along the shell (2·c2)', kind: 'length', only: 'RECTANGULAR',
    help: 'Footprint length along the cylinder axis. On a sphere the footprint must be square.' },
  { group: 'Attachment', key: 'attachmentWidth', label: 'Width around the shell (2·c1)', kind: 'length', only: 'RECTANGULAR',
    help: 'Footprint width around the shell. For a plate welded straight to the shell: plate thickness plus both weld legs.' },
  { group: 'Attachment', key: 'attachmentAngle', label: 'Position around the shell', unit: '°', shell: 'CYLINDER', needed: usesGlobal, blank: 'drawn at 0°, the top',
    help: 'Degrees clockwise from the top, looking from the end the position along is measured from. Used for the drawing, and to convert loads entered in global axes.' },
  { group: 'Reinforcing pad (optional)', key: 'padOutsideDiameter', label: 'Pad outside diameter', kind: 'length', optional: true, blank: 'no pad', needed: hasPad, only: 'ROUND TRUNNION',
    help: 'With a pad, the shell is also checked at the pad edge.' },
  { group: 'Reinforcing pad (optional)', key: 'padLength', label: 'Pad length along the shell', kind: 'length', optional: true, blank: 'no pad', needed: hasPad, only: 'RECTANGULAR',
    help: 'With a pad, the shell is also checked at the pad edge.' },
  { group: 'Reinforcing pad (optional)', key: 'padWidth', label: 'Pad width around the shell', kind: 'length', optional: true, blank: 'no pad', needed: hasPad, only: 'RECTANGULAR',
    help: '' },
  { group: 'Reinforcing pad (optional)', key: 'padThickness', label: 'Pad thickness', kind: 'length', optional: true, blank: 'no pad', needed: hasPad,
    help: 'Added to the shell wall at the attachment.' },
  { group: 'Cylinder length (WRC 537 §4.5.2)', key: 'cylinderLength', label: 'Length between heads or stiffeners', kind: 'length', optional: true, blank: 'the distance to the ends is not checked', shell: 'CYLINDER',
    help: 'Used to check the attachment is far enough from the ends.' },
  { group: 'Cylinder length (WRC 537 §4.5.2)', key: 'attachmentStation', label: 'Attachment position from one end', kind: 'length', optional: true, blank: 'the distance to the ends is not checked', shell: 'CYLINDER',
    help: 'From one head or stiffener to the centre of the attachment.' },
  { group: 'Pressure and stress concentration', key: 'designPressure', label: 'Design pressure (internal +)', kind: 'stress', signed: true,
    help: 'Adds the pressure stress at the eight points (choose how below). Negative for external pressure.' },
  { group: 'Pressure and stress concentration', key: 'pressureStressMethod', label: 'Pressure stress', select: WRC_PRESSURE_METHODS,
    help: 'Thin shell: the membrane stress p·Rm/T (hoop) and p·Rm/2T (along), on a sphere p·Rm/2T both ways, the same at both surfaces. Thick wall (Lamé): the elastic thick-wall stress, higher at the inside points (Al, Bl, Cl, Dl) and lower at the outside points; worth choosing when Rm/T is below about 10. The radial stress (−p inside) is not added. PL and Pm use the membrane stress either way.' },
  { group: 'Pressure and stress concentration', key: 'scfMethod', label: 'Kn and Kb', select: WRC_SCF_METHODS,
    help: 'Typed: enter Kn and Kb yourself (1 for none). From fillet radius: worked out from WRC 537 Appendix B (eqs. B.54 and B.56, Figure B-2) for the weld fillet between the attachment and the shell. Mostly for fatigue or brittle materials.' },
  { group: 'Pressure and stress concentration', key: 'Kn', label: 'Kn, membrane factor', when: 'scfMethod TYPED',
    help: 'Multiplies the membrane stress from the loads. 1 for none.' },
  { group: 'Pressure and stress concentration', key: 'Kb', label: 'Kb, bending factor', when: 'scfMethod TYPED',
    help: 'Multiplies the bending stress from the loads. 1 for none.' },
  { group: 'Pressure and stress concentration', key: 'filletRadius', label: 'Fillet radius r', kind: 'length', when: 'scfMethod APPENDIX_B',
    help: 'The radius of the weld fillet where the attachment meets the shell (rA in WRC 537 Figure B-4). Kn and Kb come from r/T on the corroded wall (shell + pad at the attachment, the shell alone at the pad edge). Figure B-2 covers r/T from about 0.04 to 3.5.' },
  { group: 'Allowables (optional)', key: 'designTemperature', label: 'Design temperature', kind: 'temperature', optional: true, signed: true, blank: 'only needed to fill an allowable',
    help: 'Used only to read the allowables below from ASME B31.3 Table A-1.' },
  { group: 'Allowables (optional)', key: 'shellGrade', label: 'Shell material', choice: 'material', optional: true,
    help: 'ASME B31.3 allowables, for piping. For a vessel to ASME VIII type S: the app does not hold the Section II-D values.' },
  { group: 'Allowables (optional)', key: 'allowableS', label: 'Allowable stress S', kind: 'stress', optional: true, blank: 'stresses only, no code check',
    help: 'At design temperature.' },
  { group: 'Allowables (optional)', key: 'allowableSps', label: 'SPS', kind: 'stress', optional: true, blank: '3·S is used',
    help: 'Limit for PL + Pb + Q.' },
  { group: 'Allowables (optional)', key: 'attachmentGrade', label: 'Nozzle or trunnion material', choice: 'material', optional: true, only: 'ROUND TRUNNION',
    help: 'ASME B31.3 allowables. Choosing one turns on the check of the attachment\'s own wall.' },
  { group: 'Allowables (optional)', key: 'nozzleAllowable', label: 'Allowable of the nozzle or trunnion', kind: 'stress', optional: true, blank: 'its own wall is not checked', only: 'ROUND TRUNNION',
    help: NOZZLE_WALL_HELP },
  { group: 'Allowables (optional)', key: 'occasionalFactor', label: 'Occasional factor k', optional: true, blank: '1 is used',
    help: 'For load cases of type Occasional: the limits on S and 1.5S are multiplied by k. ASME VIII-2 takes 1, by a published description. ASME VIII-1 UG-23(d) allows 1.2: type it if that is your code. Blank uses 1.' },
  { group: 'Allowables (optional)', key: 'shearCheck', label: 'Shear stress', select: WRC_SHEAR_CHECK, help: WRC_SHEAR_CHECK_HELP },
  { group: 'Allowables (optional)', key: 'shearFactor', label: 'Shear limit, × S', optional: true, blank: '0.6 is used', when: 'shearCheck ON', help: WRC_SHEAR_FACTOR_HELP },
]);
export const KIND = Object.fromEntries(WRC_FIELDS.filter((f) => f.kind).map((f) => [f.key, f.kind]));

const typeOf = (c) => (isRectangular(c) ? 'RECTANGULAR' : isTrunnion(c) ? 'TRUNNION' : 'ROUND');
/** Whether a field is asked for in this case. `orWhen`: also on other shells while one of these holds one of its values, or (*) anything. */
export function fieldApplies(f, c) {
  const shell = WRC_SHELL_TYPES[c.shellType] ? c.shellType : 'CYLINDER';
  const holds = (text) => { const [key, ...values] = text.split(' '); const now = String(c[key] ?? DEFAULT_CASE[key] ?? ''); return values.includes(now) || (values[0] === '*' && now !== ''); };
  return (!f.only || f.only.split(' ').includes(typeOf(c)))
    && (!f.shell || f.shell.split(' ').includes(shell) || (f.orWhen ?? '').split('|').some((x) => x && holds(x)))
    && (!f.when || holds(f.when)) && !(f.hollow && isSolid(c));
}
const isRequired = (f, c) => (f.needed ? f.needed(c) : !f.optional);

/** The database pipes of this case: the shell when it is a cylinder, and a round attachment (a solid one has no schedule). */
const TEMPERATURE = 'designTemperature';
function pipesOf(c) {
  const none = { nps: null, schedule: null, outsideDiameter: null, wall: null };
  const sizes = (key) => ({ nps: `${key}Nps`, schedule: `${key}Schedule`, outsideDiameter: `${key}OutsideDiameter`, wall: `${key}Thickness`, grade: `${key}Grade` });
  return [
    pipePaths('shell', { ...sizes('shell'), S: 'allowableS', ...(isSphereShell(c) ? none : {}) }),
    ...(isRectangular(c) ? [] : [pipePaths('attachment', { ...sizes('attachment'), S: 'nozzleAllowable', ...(isSolid(c) ? { schedule: null, wall: null } : {}) })]),
  ];
}
const CHOICE_KEYS = new Set([TEMPERATURE, ...['shell', 'attachment'].flatMap((k) => PIPE_CHOICES.map((name) => `${k}${name[0].toUpperCase()}${name.slice(1)}`))]);
/** True for an input that fills others from the database. */
export const isDatabaseChoice = (key) => CHOICE_KEYS.has(key);
/** The case after a database choice or the temperature changed, with what it fills. */
export const withWrcInput = (before, key, value) => withPipeInput(before, key, value, pipesOf(before), TEMPERATURE);

/** A dropdown's options in the case's units: the schedules are those of the size chosen. */
export function choiceOptions(f, c) {
  if (f.choice === 'size') return pipeSizeOptions();
  if (f.choice === 'material') return f.key === 'shellGrade' ? materialOptions() : materialOptions().filter((g) => g.label === 'Pipe');
  const u = unitSystem(c);
  const inUnits = (label) => (u.id === 'SI' ? label : label.replace(/([\d.]+) mm$/u, (_, mm) => `${(Number(mm) / u.mmPer).toFixed(3)} ${u.length}`));
  return pipeWallOptions(c[f.key.replace('Schedule', 'Nps')]).map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, label: inUnits(o.label) })) }));
}

/** Significant figures a box shows: 10 in SI (what was typed), 7 in US (a converted mm value such as 39.37008 in). */
export const figures = (u) => (u.id === 'SI' ? 10 : 7);
/** A stored value as the form shows it in units `u`. */
export function shownIn(key, value, u) {
  const v = KIND[key] ? toDisplay(KIND[key], value, u) : value;
  return isBlank(v) ? '' : (KIND[key] ? roundSig(v, figures(u)) : v);
}
const unitOf = (f, u) => (f.kind ? u[f.kind] : f.unit ?? '');

/** The worked example this case still carries the title of, or the starting case. An example's value is never called typed. */
const byTitle = new Map([DEFAULT_CASE, ...Object.values(EXAMPLE_CASES)].map((e) => [e.title, () => normalizeCase(e)]));
for (const raw of Object.values(EXAMPLE_VESSELS)) {
  byTitle.set(raw.shell.title, (name) => { const v = normalizeVessel(raw); const i = v.attachments.findIndex((a) => a.attachmentName === name); return i < 0 ? null : caseFor(v, i); });
}
function exampleOf(c) {
  const found = byTitle.get(c.title)?.(c.attachmentName);
  return found ? { name: c.title, case: found } : { name: DEFAULT_CASE.title, case: normalizeCase(DEFAULT_CASE) };
}

/** The attachment's corrosion allowance: its line also says how it stands to the shell's, which is not carried over by itself. */
function besideShells(state, c, u) {
  const shell = c.corrosionAllowance;
  if (!(Number(shell) > 0)) return state;
  if (!isBlank(c.attachmentCorrosion) && Number(shell) === Number(c.attachmentCorrosion)) return { ...state, text: 'Source: The same as the shell\'s allowance' };
  return { ...state, text: `${state.text}; the shell's is ${shownIn('corrosionAllowance', shell, u)} ${u.length}` };
}

/** The occasional factor: 1.2 was the app's own until 2026-12-29, so a saved case can hold it without anyone having typed it. */
const formerDefault = (state, c) => (Number(c.occasionalFactor) === FORMER_OCCASIONAL_FACTOR ? { ...state, text: 'Source: Typed, or filled in by the app before 29 December 2026' } : state);

/** Where each input shown came from, by key: { state, text }, in the case's units. The method lists are left out. */
export function wrcFieldStates(c) {
  const u = unitSystem(c);
  const db = pipeSources(c, pipesOf(c), TEMPERATURE);
  const example = exampleOf(c);
  return Object.fromEntries(WRC_FIELDS.filter((f) => !f.select && !f.text && fieldApplies(f, c)).map((f) => {
    const answer = db.database(f.key);
    const blank = isBlank(c[f.key]);
    const state = fieldState({ path: f.key, label: f.label, unit: unitOf(f, u), required: isRequired(f, c) }, {
      value: shownIn(f.key, c[f.key], u),
      database: answer && { ...answer, value: shownIn(f.key, answer.value, u) },
      example: shownIn(f.key, example.case[f.key], u), exampleName: example.name,
      note: f.choice ? db.note(f.key) : blank && f.blank ? `Blank: ${f.blank}` : '',
    });
    return [f.key, f.key === 'attachmentCorrosion' ? besideShells(state, c, u) : f.key === 'occasionalFactor' ? formerDefault(state, c) : state];
  }));
}

const GROUP_NAMES = Object.freeze({ 'Pressure and stress concentration': '', 'Allowables (optional)': '' });
/** The names of the required inputs left blank, in this case's geometry and its selected load case. `loadName` names a load box. */
export function missingWrcInputs(c, loadName = (k) => k) {
  const fields = WRC_FIELDS.filter((f) => !f.select && !f.text && fieldApplies(f, c) && isRequired(f, c) && isBlank(c[f.key])).map((f) => {
    const group = GROUP_NAMES[f.group] ?? f.group;
    return group ? `${group}: ${f.label.charAt(0).toLowerCase()}${f.label.slice(1)}` : f.label;
  });
  const cases = (c.loadCases ?? []).flatMap((lc) => {
    const blanks = Object.entries(lc.global ?? lc.loads ?? {}).filter(([, v]) => isBlank(v)).map(([k]) => (lc.global ? k : loadName(k)));
    return blanks.length ? [`load case ${lc.name}: ${blanks.join(', ')}`] : [];
  });
  return [...fields, ...cases];
}

/** Where the selected load case's six loads came from: { state, text }. */
export function loadsState(c) {
  const lc = c.loadCases[c.activeCase];
  const own = lc.global ?? lc.loads;
  const keys = Object.keys(own);
  const blank = keys.filter((k) => isBlank(own[k]));
  if (blank.length) return { state: FIELD_STATES.REQUIRED, text: 'INPUT_REQUIRED: enter 0 for a load you do not have.' };
  const example = exampleOf(c);
  const theirs = example.case.loadCases[c.activeCase];
  const base = (x, loads, k) => Number(loads?.[k]) * (['P', 'Vc', 'Vl', ...FORCE_KEYS].includes(k) ? FORCE_UNITS[x.forceUnit] : MOMENT_UNITS[x.momentUnit]);
  const same = theirs && (lc.global ? theirs.global : theirs.loads && !theirs.global) && keys.every((k) => {
    const [a, b] = [base(c, own, k), base(example.case, lc.global ? theirs.global : theirs.loads, k)];
    return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
  });
  return same ? { state: FIELD_STATES.EXAMPLE, text: `Source: Example (${example.name})` } : { state: FIELD_STATES.TYPED, text: 'Source: Typed' };
}

/** The report's table of the inputs given, each with where its value came from. */
export function inputSourcesHtml(c) {
  const u = unitSystem(c);
  const states = wrcFieldStates(c);
  const rows = WRC_FIELDS.filter((f) => states[f.key] && !isBlank(c[f.key])).map((f) => {
    const value = f.choice ? shownValue({ path: f.key, options: choiceOptions(f, c) }, c[f.key]) : `${shownIn(f.key, c[f.key], u)} ${unitOf(f, u)}`.trim();
    return `<tr><td>${esc(f.label)}</td><td class="n">${esc(value)}</td><td>${esc(states[f.key].state === FIELD_STATES.CHOICE ? states[f.key].text : states[f.key].text.replace(/^Source: /u, ''))}</td></tr>`;
  });
  return `<h3>Where the inputs came from</h3>
<table data-role="report-sources"><tr><th>Input</th><th class="n">Value</th><th>Source</th></tr>${rows.join('')}</table>`;
}
