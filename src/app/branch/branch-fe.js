/**
 * Branch connection (welded-on, unreinforced or with a pad), the shell FE: the run pipe with a hole and the branch pipe
 * welded over it, both thin shells joined on their true mid-surface intersection (the saddle). It is the pipe trunnion's
 * model (trunnion/trunnion-fe.js) with the hole left open (`open: true`): nothing inside the weld line. Beside the
 * hand numbers, never changing them (decision 7: FE and empirical apart).
 *
 * What it gives for moments on the branch's end (in-plane ML, out-of-plane MC, torsion MT, each 1 kN·m):
 *  - the branch's local flexibility k, as EPRI TR-110996 (Wais and Rodabaugh) defines it (eqs. 4-3, 4-4):
 *    k = (φ_FE − φ_beam)·E·Ib / (M·do), do the branch's outside diameter and Ib = π/64·(do⁴ − di⁴). φ_beam is the
 *    rotation of the beam model of its Figure 4-1 (ASME III Figure NB-3686-1): the run as a beam, a rigid link from
 *    the run's centre line to its outside surface, the branch as a beam from there to its end. Read back from the
 *    report's own worked numbers (Table 4-2, model 1: φ5-4 = M·14.5 in / E·Ib, φ2-1 = M·19.5 in / E·Ip);
 *  - the stress index C = largest stress intensity at the juncture / (M / z), z = π r² t (r, t the branch's mean radius
 *    and wall), the larger of the run side and the branch side, and i ≈ C / 2 (TR-110996 Table 2-8: i = C2·K2 / 2
 *    with K2 about 1). readAt says where it is read (C_READ_AT): where TR-110996 reads its own (section 2.6, Figure
 *    2-5), t/2 along the run and T/2 up the branch from the intersection of the mid-surfaces; with a pad, for which the
 *    report gives no point, at the weld line; with a fillet weld's leg (weldLeg, and weldLink 'RIGID' or 'LINE':
 *    trunnion-fe.js), outside the weld's toes. docs/BRANCH.md section 4 (owner, 2026-12-23);
 *  - CWeldLine: the same index from the elements that touch the weld line (or the toes), whatever C is read at. The
 *    report leaves that stress out as unreliable: branch-peak.js.
 * Two run supports, as TR-110996: 'one' (run end A clamped, end C free: its load cases 1–3) and 'both' (7–9).
 * Pure; no DOM. Units: mm, N, MPa.
 */
import { solveTrunnionFe } from '../trunnion/trunnion-fe.js';

export const BRANCH_FE_NU = 0.3;
/** The longest branch element, as a share of the branch's outside diameter. */
export const BRANCH_TUBE_STEP = 0.1;
/** Where C is read. */
export const C_READ_AT = Object.freeze({ EPRI: 'EPRI', WELD_LINE: 'WELD_LINE', WELD_TOE: 'WELD_TOE' });
export { BRANCH_FE_LIMITS, BRANCH_FE_MAX_RATIO } from './branch-fe-spec.js';
const UNIT_MOMENT = 1e6; // N·mm, as the trunnion model's unit moments

/** The FE input (trunnion model, open) from branch dimensions: run OD and wall, branch OD and wall, branch length. */
export function branchFeInput({ runOutsideDiameter, runWall, branchOutsideDiameter, branchWall, branchLength, runLength, runEnds = 'both', pad = null, tubeStep, runStep, weldLeg, weldLink }) {
  return {
    pipeOutsideDiameter: runOutsideDiameter, pipeWall: runWall,
    trunnionOutsideDiameter: branchOutsideDiameter, trunnionWall: branchWall,
    arm: branchLength, pipeLength: runLength, open: true, runEnds, pad, runStep, weldLeg, weldLink,
    // The branch tube in steps of at most a tenth of its diameter: longer CST triangles lock in bending (the tube's
    // walls act as webs), which made the tube up to 25 % stiffer than a beam (found 2026-12-19, see docs/BRANCH.md).
    tubeStep: tubeStep ?? BRANCH_TUBE_STEP * branchOutsideDiameter,
  };
}

const I64 = (Do, t) => (Math.PI / 64) * (Do ** 4 - (Do - 2 * t) ** 4);

/** Solves the shell model; k and C as TR-110996 defines them. */
export function solveBranchFe(spec, { level = 1, poissonRatio = BRANCH_FE_NU, elasticModulus = 200000, normalRotation } = {}) {
  const input = branchFeInput(spec);
  const r = solveTrunnionFe(input, { level, poissonRatio, elasticModulus, normalRotation });
  return { ...r, branch: branchIndices(r, spec, { elasticModulus }) };
}

/** k (in-plane, out-of-plane, torsion) and C from a solved model. Beam model per TR-110996 Figure 4-1, eqs. 4-1 to 4-4. */
export function branchIndices(result, spec, { elasticModulus = 200000 } = {}) {
  const g = result.geometry;
  const E = elasticModulus;
  const M = UNIT_MOMENT;
  const Do = spec.runOutsideDiameter;
  const T = spec.runWall;
  const dO = spec.branchOutsideDiameter;
  const t = spec.branchWall;
  const Ip = I64(Do, T);
  const Ib = I64(dO, t);
  const Lb = g.H; // run outside surface to the branch's end
  const half = g.L / 2;
  const one = g.runEnds === 'one';
  // The run's rotation at the centre line: bending (in-plane branch moment, and torsion of the branch, which bends the
  // run sideways) and twisting (out-of-plane branch moment). Torsion as eq. 4-2: 1.3/EI (GJ = EI / 1.3 at ν 0.3).
  const runBend = one ? (M * half) / (E * Ip) : (M * g.L) / (16 * E * Ip);
  const runTwist = one ? (1.3 * M * half) / (E * Ip) : (1.3 * M * g.L) / (4 * E * Ip);
  const beam = {
    inPlane: (M * Lb) / (E * Ib) + runBend,
    outOfPlane: (M * Lb) / (E * Ib) + runTwist,
    torsion: (1.3 * M * Lb) / (E * Ib) + runBend,
  };
  const fea = { inPlane: result.cases.ML.cap.rotation[1], outOfPlane: result.cases.MC.cap.rotation[0], torsion: result.cases.MT.cap.rotation[2] };
  const k = Object.fromEntries(Object.keys(beam).map((key) => [key, ((Math.abs(fea[key]) - beam[key]) * E * Ib) / (M * dO)]));
  const rb = (dO - t) / 2;
  const z = Math.PI * rb ** 2 * t;
  const nominal = M / z;
  const largest = ({ pipe, tube }) => {
    const branch = tube.stressIntensity >= pipe.stressIntensity;
    const peak = branch ? tube : pipe;
    return { side: branch ? 'branch' : 'run', surface: peak.surface, distance: peak.distance ?? null, value: peak.stressIntensity / nominal, run: pipe.stressIntensity / nominal, branch: tube.stressIntensity / nominal };
  };
  const moments = [['inPlane', 'ML'], ['outOfPlane', 'MC'], ['torsion', 'MT']];
  const read = (at) => Object.fromEntries(moments.map(([key, name]) => [key, largest(at(result.cases[name].junction))]));
  const values = (where) => Object.fromEntries(Object.entries(where).map(([key, w]) => [key, w.value]));
  const beside = moments.every(([, name]) => result.cases[name].junction.beside);
  const whereWeldLine = read((j) => j);
  const where = beside ? read((j) => j.beside) : whereWeldLine;
  const readAt = beside ? C_READ_AT.EPRI : g.weld ? C_READ_AT.WELD_TOE : C_READ_AT.WELD_LINE;
  const C = values(where);
  const i = Object.fromEntries(Object.entries(C).map(([key, v]) => [key, Math.max(1, v / 2)]));
  return { k, C, i, where, readAt, CWeldLine: values(whereWeldLine), whereWeldLine, beam, fea, Ip, Ib, z };
}
