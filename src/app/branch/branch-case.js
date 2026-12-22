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
import { INPUT_REQUIRED, fieldStates, getPath, inputRequiredText, isBlank, missingInputs } from '../ui-kit/fields.js';

export const BRANCH_CASE_VERSION = 1;
const W = WORKBOOK_EXAMPLE;
const part = (p) => Object.freeze({ outsideDiameter: p.D, wall: p.T, S: p.S, E: p.E, W: p.W, Y: p.Y, corrosionAllowance: p.c, millPercent: p.millPercent });
export const DEFAULT_BRANCH_CASE = Object.freeze({
  version: BRANCH_CASE_VERSION,
  title: 'Branch on a run pipe',
  design: Object.freeze({ pressure: W.P, angle: W.angle }),
  run: part(W.header),
  branch: part(W.branch),
  pad: Object.freeze({ on: true, outsideDiameter: W.pad.D, thickness: W.pad.T }),
});

const pipeFields = (key, name) => [
  [`${key}.outsideDiameter`, `${name} outside diameter`, 'mm', ''],
  [`${key}.wall`, `${name} nominal wall`, 'mm', 'Mill tolerance and corrosion are taken off it for the reinforcement; the i and k factors use the nominal wall.'],
  [`${key}.millPercent`, 'Mill tolerance', '%', '12.5 % for most seamless pipe.', { group: `${name} pipe` }],
  [`${key}.corrosionAllowance`, 'Corrosion allowance', 'mm', '', { group: `${name} pipe` }],
  [`${key}.S`, 'Allowable S', 'MPa', 'B31.3 Table A-1 at the design temperature (the workbook: 19.8 ksi for A312 TP316 at 115 °C).', { group: `${name} pipe` }],
  [`${key}.E`, 'Quality factor E', '', 'B31.3 Table A-1B (1 for seamless).', { group: `${name} pipe` }],
  [`${key}.W`, 'Weld strength reduction W', '', 'B31.3 302.3.5(e).', { group: `${name} pipe` }],
  [`${key}.Y`, 'Coefficient Y', '', 'B31.3 Table 304.1.1 (0.4 for steel below 482 °C).', { group: `${name} pipe` }],
];
/** Every input: [path, label, unit, help, { group }] (the page kit's fields, src/app/ui-kit/fields.js). */
export const BRANCH_FIELDS = Object.freeze({
  design: [
    ['design.pressure', 'Design pressure (internal)', 'MPa', '1 bar = 0.1 MPa. The workbook example is 3.5 bar g.'],
    ['design.angle', 'Angle between branch and run', 'deg', '90 for a square branch; B31.3 304.3.1 allows 45 to 90.'],
  ],
  run: pipeFields('run', 'Run'),
  branch: pipeFields('branch', 'Branch'),
  pad: [
    ['pad.outsideDiameter', 'Pad outside diameter', 'mm', 'Along the run, as the workbook\'s Dr.'],
    ['pad.thickness', 'Pad nominal thickness', 'mm', 'The pad takes the run\'s allowable and mill tolerance.'],
  ],
});

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** A saved or typed case, with anything missing taken from the starting case. */
export function normalizeBranchCase(raw = {}) {
  const d = DEFAULT_BRANCH_CASE;
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    version: BRANCH_CASE_VERSION,
    title: typeof r.title === 'string' ? r.title.slice(0, 120) : d.title,
    design: { ...d.design, ...(r.design ?? {}) },
    run: { ...d.run, ...(r.run ?? {}) },
    branch: { ...d.branch, ...(r.branch ?? {}) },
    pad: { ...d.pad, ...(r.pad ?? {}) },
  };
}

/** The inputs this case uses: the pad's only with a pad. */
export const activeBranchFields = (c) => Object.entries(BRANCH_FIELDS).filter(([g]) => g !== 'pad' || c.pad.on).flatMap(([, fields]) => fields);

export const EXAMPLE_NAME = 'CRF branch reinforcement workbook';
/** Where each input came from, by path: { state, text } (the page kit's states). */
export const branchFieldStates = (c) => fieldStates(Object.values(BRANCH_FIELDS).flat(), c, { example: (path) => getPath(DEFAULT_BRANCH_CASE, path), exampleName: EXAMPLE_NAME });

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
