/**
 * Branch connection: the case (inputs), where each input came from, and the run of the hand numbers: B31.3 304.3.3
 * reinforcement (branch-reinforcement.js) and the published i and k factors (branch-sif.js). Pure: no DOM.
 * Lengths mm, pressure and stresses MPa, angle degrees.
 *
 * The starting case is the example in the owner's CRF workbook PEC-EN-VSS-L-3478 (its Appendix 1, first row):
 * 6 in Sch 10 run, 4 in Sch 10 branch at 45 degrees with a 228 × 3.4 mm pad, 3.5 bar g, A312 TP316 at 19.8 ksi.
 *
 * Every input is required (the pad's only with a pad). A blank one stops the numbers it feeds and is named, status
 * INPUT_REQUIRED: no quality factor, weld factor, Y, corrosion, mill tolerance or pad is assumed for it.
 */
import { branchReinforcement, WORKBOOK_EXAMPLE } from './branch-reinforcement.js';
import { b31_3TableD300, epriBranchFactors } from './branch-sif.js';
import { pipeWallOptions } from '../../data/engineering-db.js';
import { PIPE_CHOICES, afterPipeChoice, pipeChoiceFields, pipeChoiceNotes, pipeDatabase } from '../../data/pipe-choice.js';
import { INPUT_REQUIRED, fieldStates, getPath, inputRequiredText, isBlank, missingInputs, setPath } from '../ui-kit/fields.js';

export const BRANCH_CASE_VERSION = 2;
const W = WORKBOOK_EXAMPLE;
/** The workbook names its pipes 6 in and 4 in Sch 10 and gives S at 115 °C without a table row, so no grade is chosen. */
const part = (p, nps) => Object.freeze({ nps, schedule: `B36.10M:${p.T}`, grade: '', outsideDiameter: p.D, wall: p.T, S: p.S, E: p.E, W: p.W, Y: p.Y, corrosionAllowance: p.c, millPercent: p.millPercent });
export const DEFAULT_BRANCH_CASE = Object.freeze({
  version: BRANCH_CASE_VERSION,
  title: 'Branch on a run pipe',
  design: Object.freeze({ pressure: W.P, angle: W.angle, temperature: W.designTemperature }),
  run: part(W.header, '6'),
  branch: part(W.branch, '4'),
  pad: Object.freeze({ on: true, outsideDiameter: W.pad.D, thickness: W.pad.T }),
});

const pipeFields = (key, name) => [
  ...pipeChoiceFields(key, `${name} pipe`).size,
  [`${key}.outsideDiameter`, `${name} outside diameter`, 'mm', ''],
  [`${key}.wall`, `${name} nominal wall`, 'mm', 'Mill tolerance and corrosion are taken off it for the reinforcement; the i and k factors use the nominal wall.'],
  [`${key}.millPercent`, 'Mill tolerance', '%', '12.5 % for most seamless pipe.', { group: `${name} pipe` }],
  [`${key}.corrosionAllowance`, 'Corrosion allowance', 'mm', '', { group: `${name} pipe` }],
  pipeChoiceFields(key, `${name} pipe`).grade,
  [`${key}.S`, 'Allowable S', 'MPa', 'The workbook\'s example has 19.8 ksi for A312 TP316 at 115 °C.', { group: `${name} pipe` }],
  [`${key}.E`, 'Quality factor E', '', 'B31.3 Table A-1B (1 for seamless).', { group: `${name} pipe` }],
  [`${key}.W`, 'Weld strength reduction W', '', 'B31.3 302.3.5(e).', { group: `${name} pipe` }],
  [`${key}.Y`, 'Coefficient Y', '', 'B31.3 Table 304.1.1 (0.4 for steel below 482 °C).', { group: `${name} pipe` }],
];
/** Every input: [path, label, unit, help, { group }] (the page kit's fields, src/app/ui-kit/fields.js). */
export const BRANCH_FIELDS = Object.freeze({
  design: [
    ['design.pressure', 'Design pressure (internal)', 'MPa', '1 bar = 0.1 MPa. The workbook example is 3.5 bar g.'],
    ['design.angle', 'Angle between branch and run', 'deg', '90 for a square branch; B31.3 304.3.1 allows 45 to 90.'],
    ['design.temperature', 'Design temperature', '°C', 'For the allowable of a material chosen below. Nothing else uses it.', { required: false }],
  ],
  run: pipeFields('run', 'Run'),
  branch: pipeFields('branch', 'Branch'),
  pad: [
    ['pad.outsideDiameter', 'Pad outside diameter', 'mm', 'Along the run, as the workbook\'s Dr.'],
    ['pad.thickness', 'Pad nominal thickness', 'mm', 'The pad takes the run\'s allowable and mill tolerance.'],
  ],
});

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** A saved pipe from before the database has no choices: they stay blank, so its typed numbers are not read as overrides. */
const pipeOf = (p) => (p ? { ...Object.fromEntries(PIPE_CHOICES.map((k) => [k, ''])), ...p } : {});

/** A saved or typed case, with anything missing taken from the starting case. */
export function normalizeBranchCase(raw = {}) {
  const d = DEFAULT_BRANCH_CASE;
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    version: BRANCH_CASE_VERSION,
    title: typeof r.title === 'string' ? r.title.slice(0, 120) : d.title,
    design: { ...d.design, ...(r.design ? { temperature: '', ...r.design } : {}) },
    run: { ...d.run, ...pipeOf(r.run) },
    branch: { ...d.branch, ...pipeOf(r.branch) },
    pad: { ...d.pad, ...(r.pad ?? {}) },
  };
}

/** The inputs this case uses: the pad's only with a pad. */
export const activeBranchFields = (c) => Object.entries(BRANCH_FIELDS).filter(([g]) => g !== 'pad' || c.pad.on).flatMap(([, fields]) => fields);

const PIPES = Object.freeze(['run', 'branch']);
export const EXAMPLE_NAME = 'CRF branch reinforcement workbook';
/** Where each input came from, by path: { state, text } (the page kit's states). */
export function branchFieldStates(c) {
  const given = {};
  const notes = {};
  for (const key of PIPES) {
    for (const [name, answer] of Object.entries(pipeDatabase(c[key], c.design.temperature))) if (answer?.ok) given[`${key}.${name}`] = answer;
    for (const [name, note] of Object.entries(pipeChoiceNotes(c[key], c.design.temperature))) notes[`${key}.${name}`] = note;
  }
  return fieldStates(Object.values(BRANCH_FIELDS).flat(), c, {
    database: (path) => given[path] ?? null, note: (path) => notes[path] ?? '',
    example: (path) => getPath(DEFAULT_BRANCH_CASE, path), exampleName: EXAMPLE_NAME,
  });
}

/** The case after one input changed: a pipe's choice, or the temperature, fills what the database gives for it. */
export function withBranchInput(before, path, value) {
  const c = structuredClone(before);
  setPath(c, path, value);
  const [group, name] = path.split('.');
  const pipes = path === 'design.temperature' ? PIPES : PIPE_CHOICES.includes(name) ? [group] : [];
  for (const key of pipes) {
    c[key] = afterPipeChoice(path === 'design.temperature' ? 'temperature' : name, { pipe: before[key], tempC: before.design.temperature }, { pipe: c[key], tempC: c.design.temperature });
  }
  return c;
}
/** A pipe's schedules, which follow its size: { path: options }. */
export const branchScheduleOptions = (c) => Object.fromEntries(PIPES.map((key) => [`${key}.schedule`, pipeWallOptions(c[key].nps)]));

const toPart = (p) => ({ D: num(p.outsideDiameter), T: num(p.wall), S: num(p.S), E: num(p.E), W: num(p.W), Y: num(p.Y), c: num(p.corrosionAllowance), millPercent: num(p.millPercent), millMm: 0 });

/** The reinforcement input from a case. */
export function reinforcementInput(c) {
  return {
    P: num(c.design.pressure), angle: num(c.design.angle),
    header: toPart(c.run), branch: toPart(c.branch),
    pad: c.pad.on ? { D: num(c.pad.outsideDiameter), T: num(c.pad.thickness) } : null,
  };
}

/** Nominal dimensions for the i and k factors and the FE (corrosion taken off, as the piping code's SIF use nominal walls). */
export function factorDimensions(c) {
  const runWall = num(c.run.wall) - num(c.run.corrosionAllowance);
  const branchWall = num(c.branch.wall) - num(c.branch.corrosionAllowance);
  return { runOutsideDiameter: num(c.run.outsideDiameter), runWall, branchOutsideDiameter: num(c.branch.outsideDiameter), branchWall };
}

/** Everything the screen shows from the hand numbers. */
export function runBranchCase(raw) {
  const c = normalizeBranchCase(raw);
  const missing = missingInputs(activeBranchFields(c), c);
  // A quality or weld factor of 0 is refused here: the area calculation would read it as 1.
  const zeros = [['run', 'Run pipe'], ['branch', 'Branch pipe']].flatMap(([key, name]) => ['E', 'W'].filter((f) => !(num(c[key][f]) > 0)).map((f) => `${name}: ${f} must be more than 0.`));
  const reasons = missing.length ? [inputRequiredText(missing)] : zeros;
  const reinforcement = reasons.length ? { ok: false, reasons } : branchReinforcement(reinforcementInput(c));
  const dims = factorDimensions(c);
  const okDims = dims.runOutsideDiameter > 0 && dims.runWall > 0 && dims.branchOutsideDiameter > 0 && dims.branchWall > 0 && !(c.pad.on && isBlank(c.pad.thickness));
  const d300 = okDims ? b31_3TableD300({ ...dims, pad: c.pad.on ? { T: num(c.pad.thickness) } : null }) : null;
  const epri = okDims ? epriBranchFactors(dims) : null;
  const status = missing.length ? INPUT_REQUIRED : reinforcement.ok ? 'CALCULATED' : 'NOT_CALCULATED';
  return { case: c, status, missing, states: branchFieldStates(c), reinforcement, d300, epri, dims, square: Math.abs(num(c.design.angle) - 90) < 1e-9 };
}
