/** One solve at a time for wrc-vessel-shell-check.mjs: what the check reads, and no more. */
import { feTrunnionInput } from '../../src/app/trunnion/trunnion-compare.js';
import { DEFAULT_TRUNNION_CASE } from '../../src/app/trunnion/trunnion-case.js';
import { solveTrunnionFe } from '../../src/app/trunnion/trunnion-fe.js';
import { branchFeInput, branchIndices, solveBranchFe } from '../../src/app/branch/branch-fe.js';
import { EPRI_BRANCH_LENGTH_IN, EPRI_RUN_LENGTH_IN, EPRI_TR110996_MODELS } from '../../src/app/branch/branch-benchmarks.js';
import { buildNozzleShellSource, solveNozzleShell } from '../../src/app/lafea/nozzle-shell.js';
import { calculateLocalShell, createCanonicalLocalShellModel } from '../../src/core/local-shell/index.js';
import { EXAMPLE_CASES, deriveWrcGeometry } from '../../src/app/wrc/wrc-calc.js';
import { ROUND_FE_OPTIONS } from '../../src/app/wrc/vessel-fe.js';
import { solveVesselFe } from '../../src/app/vessel-mesh/vessel-fe.js';
import { serveJobs } from './parallel.mjs';

const IN = 25.4;
/** The trunnion tab's example with a 114.3 mm tube: beside its own 168.3 mm one the weld toe cannot be read (wrc-trunnion-toe-check). */
const trunnion = { ...feTrunnionInput(DEFAULT_TRUNNION_CASE), trunnionOutsideDiameter: 114.3 }; const LENGTH = 1460; // the length the tab's model takes for this case
const [, Do, T, d, t] = EPRI_TR110996_MODELS.find((m) => m[0] === 13);
const spec = { runOutsideDiameter: Do * IN, runWall: T * IN, branchOutsideDiameter: d * IN, branchWall: t * IN, branchLength: EPRI_BRANCH_LENGTH_IN * IN, runLength: EPRI_RUN_LENGTH_IN * IN, runEnds: 'one' };
const nozzle = deriveWrcGeometry({ ...EXAMPLE_CASES.CAESAR_GAMMA48 });
const WRC_LOADS = { FA: { P: 1000 }, ML: { Ml: 1e6 }, MC: { Mc: 1e6 } };

const slim = (r) => ({ mesh: r.mesh, cases: Object.fromEntries(r.cases.map((c) => [c.load, { energy: c.energy, work: c.work, cap: c.cap, equilibrium: c.equilibrium, ...Object.values(c.points)[0] }])) });
const JOBS = {
  'trunnion tab': (level) => {
    const r = solveTrunnionFe({ ...trunnion, pipeLength: LENGTH }, { level });
    return { mesh: r.mesh, cases: Object.fromEntries(Object.entries(r.cases).map(([k, c]) => [k, { energy: c.energy, hot: c.points.map((p) => ({ place: p.place, location: p.location, longitudinal: p.totalLongitudinal, circumferential: p.circumferential, shear: p.shear })) }])) };
  },
  'trunnion here': (level) => slim(solveVesselFe({
    shell: { outsideDiameter: trunnion.pipeOutsideDiameter, wall: trunnion.pipeWall, length: LENGTH },
    attachments: [{ id: 'T1', kind: 'TUBE', station: LENGTH / 2, angle: 0, outsideDiameter: trunnion.trunnionOutsideDiameter, wall: trunnion.trunnionWall, arm: trunnion.arm, pad: trunnion.pad }],
  }, { level })),
  'branch tab': (level, runStep) => { const r = solveBranchFe({ ...spec, runStep }, { level, poissonRatio: 0.28 }); return { mesh: r.mesh, k: r.branch.k }; },
  'branch here': (level) => {
    const i = branchFeInput(spec);
    const r = solveVesselFe({
      shell: { outsideDiameter: i.pipeOutsideDiameter, wall: i.pipeWall, length: spec.runLength, ends: 'one' },
      attachments: [{ id: 'B1', kind: 'TUBE', open: true, station: spec.runLength / 2, angle: 0, outsideDiameter: i.trunnionOutsideDiameter, wall: i.trunnionWall, arm: i.arm }],
    }, { level, poissonRatio: 0.28 });
    const none = { tube: { stressIntensity: 0 }, pipe: { stressIntensity: 0 } };
    const cases = Object.fromEntries(['ML', 'MC', 'MT'].map((l) => [l, { ...r.cases.find((c) => c.load === l), junction: none }]));
    return { mesh: r.mesh, k: branchIndices({ geometry: { H: spec.branchLength, L: spec.runLength, runEnds: 'one' }, cases }, spec).k };
  },
  'nozzle tab': () => {
    const g = { meanRadius: nozzle.Rm, thickness: nozzle.T, attachmentRadius: nozzle.r0, length: nozzle.L, station: nozzle.x };
    const r = solveNozzleShell(g, WRC_LOADS, { ...ROUND_FE_OPTIONS });
    const energy = calculateLocalShell(createCanonicalLocalShellModel(buildNozzleShellSource(g, WRC_LOADS, { ...ROUND_FE_OPTIONS }).source), { preconditioner: 'IC0' });
    return { mesh: r.mesh, cases: Object.fromEntries(r.cases.map((c) => [c.loadCaseId, { edge: c.points, energy: energy.loadCaseResults.find((l) => l.loadCaseId === c.loadCaseId).totalStrainEnergy }])) };
  },
  'nozzle here': (level) => slim(solveVesselFe({
    shell: { outsideDiameter: 2 * nozzle.Rm + nozzle.T, wall: nozzle.T, length: nozzle.L },
    attachments: [{ id: 'N1', kind: 'PLUG', station: nozzle.x, angle: 0, radius: nozzle.r0, walls: ROUND_FE_OPTIONS.plugFactor }],
  }, { level })),
};
serveJobs(([name, ...args]) => JOBS[name](...args));
