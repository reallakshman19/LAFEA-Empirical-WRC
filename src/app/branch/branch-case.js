/**
 * Branch connection: the case (inputs), where each input came from, and the run of the hand numbers: B31.3 304.3.3
 * reinforcement (branch-reinforcement.js) and the published i and k factors (branch-sif.js). Pure: no DOM.
 * Lengths mm, pressure and stresses MPa, angle degrees.
 *
 * The starting case is the example in the owner's CRF workbook PEC-EN-VSS-L-3478 (its Appendix 1, first row):
 * 6 in Sch 10 run, 4 in Sch 10 branch at 45 degrees with a 228 × 3.4 mm pad, 3.5 bar g, A312 TP316 at 19.8 ksi.
 */
import { branchReinforcement, WORKBOOK_EXAMPLE } from './branch-reinforcement.js';
import { b31_3TableD300, epriBranchFactors } from './branch-sif.js';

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
  [`${key}.millPercent`, 'Mill tolerance', '%', '12.5 % for most seamless pipe.'],
  [`${key}.corrosionAllowance`, 'Corrosion allowance', 'mm', ''],
  [`${key}.S`, 'Allowable S', 'MPa', 'B31.3 Table A-1 at the design temperature (the workbook: 19.8 ksi for A312 TP316 at 115 °C).'],
  [`${key}.E`, 'Quality factor E', '', 'B31.3 Table A-1B (1 for seamless).'],
  [`${key}.W`, 'Weld strength reduction W', '', 'B31.3 302.3.5(e).'],
  [`${key}.Y`, 'Coefficient Y', '', 'B31.3 Table 304.1.1 (0.4 for steel below 482 °C).'],
];
/** Every input: [path, label, unit, help]. */
export const BRANCH_FIELDS = Object.freeze({
  design: [
    ['design.pressure', 'Design pressure (internal)', 'MPa', '1 bar = 0.1 MPa. The workbook example is 3.5 bar g.'],
    ['design.angle', 'Angle between branch and run', 'degrees', '90 for a square branch; B31.3 304.3.1 allows 45 to 90.'],
  ],
  run: pipeFields('run', 'Run'),
  branch: pipeFields('branch', 'Branch'),
  pad: [
    ['pad.outsideDiameter', 'Pad outside diameter', 'mm', 'Along the run, as the workbook\'s Dr.'],
    ['pad.thickness', 'Pad nominal thickness', 'mm', 'The pad takes the run\'s allowable and mill tolerance.'],
  ],
});

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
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

/** Where each input came from: 'example' (still the starting case's value), 'typed' (changed), or 'blank'. */
export function inputSources(c) {
  const out = {};
  for (const fields of Object.values(BRANCH_FIELDS)) {
    for (const [path] of fields) {
      const v = get(c, path);
      out[path] = v === '' || v == null ? 'blank' : Number(v) === Number(get(DEFAULT_BRANCH_CASE, path)) ? 'example' : 'typed';
    }
  }
  return out;
}
export const SOURCE_WORDS = Object.freeze({ example: 'Example (CRF branch reinforcement workbook)', typed: 'Typed', blank: 'Blank' });

const toPart = (p) => ({ D: num(p.outsideDiameter), T: num(p.wall), S: num(p.S), E: num(p.E) || 1, W: num(p.W) || 1, Y: Number.isFinite(num(p.Y)) ? num(p.Y) : 0.4, c: num(p.corrosionAllowance) || 0, millPercent: num(p.millPercent) || 0, millMm: 0 });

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
  const runWall = num(c.run.wall) - (num(c.run.corrosionAllowance) || 0);
  const branchWall = num(c.branch.wall) - (num(c.branch.corrosionAllowance) || 0);
  return { runOutsideDiameter: num(c.run.outsideDiameter), runWall, branchOutsideDiameter: num(c.branch.outsideDiameter), branchWall };
}

/** Everything the screen shows from the hand numbers. */
export function runBranchCase(raw) {
  const c = normalizeBranchCase(raw);
  const reinforcement = branchReinforcement(reinforcementInput(c));
  const dims = factorDimensions(c);
  const okDims = dims.runOutsideDiameter > 0 && dims.runWall > 0 && dims.branchOutsideDiameter > 0 && dims.branchWall > 0;
  const d300 = okDims ? b31_3TableD300({ ...dims, pad: c.pad.on ? { T: num(c.pad.thickness) } : null }) : null;
  const epri = okDims ? epriBranchFactors(dims) : null;
  return { case: c, sources: inputSources(c), reinforcement, d300, epri, dims, square: Math.abs(num(c.design.angle) - 90) < 1e-9 };
}
