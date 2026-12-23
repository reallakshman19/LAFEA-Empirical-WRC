/**
 * Branch: three of the frozen EPRI TR-110996 models (scripts/wrc-branch-fe-check.mjs, part 3: run end A clamped, the
 * other free but round) at ν 0.28. Compared: the branch flexibility k, EPRI's definition, from the cap's turn. The
 * stress index C is not compared: it is the highest element stress at the weld line, which rises as any mesh is refined.
 */
import { branchFeInput, branchIndices, solveBranchFe } from '../../../src/app/branch/branch-fe.js';
import { EPRI_BRANCH_LENGTH_IN, EPRI_RUN_LENGTH_IN, EPRI_TR110996_MODELS } from '../../../src/app/branch/branch-benchmarks.js';
import { solveTee } from './tee.mjs';

const IN = 25.4;
export const MODELS = [8, 13, 17];
export const NU = 0.28;
export const specOf = (id) => {
  const [, Do, T, d, t] = EPRI_TR110996_MODELS.find((m) => m[0] === id);
  return { runOutsideDiameter: Do * IN, runWall: T * IN, branchOutsideDiameter: d * IN, branchWall: t * IN, branchLength: EPRI_BRANCH_LENGTH_IN * IN, runLength: EPRI_RUN_LENGTH_IN * IN, runEnds: 'one' };
};
const KEYS = [['inPlane', 'in-plane'], ['outOfPlane', 'out-of-plane'], ['torsion', 'torsion']];

export const title = 'Branch: EPRI TR-110996 models';
export const quantities = MODELS.flatMap((id) => KEYS.map(([k, label], i) => ({
  id: `${id}:${k}`, quantity: `Model ${id}: ${label} flexibility k`, unit: '',
  known: EPRI_TR110996_MODELS.find((m) => m[0] === id)[5][i], knownSource: 'EPRI TR-110996 (1998), Table 4-2, load cases 1 to 3 (its own shell FE)',
})));

/** For the results page: the model's sizes with their sources, and its sketch. */
export const about = {
  compares: 'An unreinforced branch on a run pipe clamped at one end: how much the joint turns under each branch moment (EPRI\'s flexibility k).',
  inputs: [...MODELS.map((id) => { const [, Do, T, d, t] = EPRI_TR110996_MODELS.find((m) => m[0] === id); return { label: `Model ${id}: run OD, run wall, branch OD, branch wall`, value: [Do, T, d, t].join(', '), unit: 'in', source: 'EPRI TR-110996 (src/app/branch/branch-benchmarks.js)' }; }),
    { label: 'Run length, branch length', value: `${EPRI_RUN_LENGTH_IN}, ${EPRI_BRANCH_LENGTH_IN}`, unit: 'in', source: 'EPRI TR-110996' }, { label: 'Poisson\'s ratio', value: NU, unit: '–', source: 'scripts/wrc-branch-fe-check.mjs' }],
  sketch: (() => { const s = specOf(13); const r = (v) => Number(v.toFixed(1)); return { kind: 'pipe', name: 'model 13', D: r(s.runOutsideDiameter), L: r(s.runLength), t: r(s.runWall), attachment: { width: r(s.branchOutsideDiameter), height: r(s.branchLength), label: `OD ${r(s.branchOutsideDiameter)}`, tall: `${r(s.branchLength)}` }, load: 'branch moments', free: true }; })(),
};

export function app({ level = 1, only = null } = {}) {
  const out = {};
  for (const id of MODELS.filter((m) => !only || m === only)) {
    const r = solveBranchFe(specOf(id), { level, poissonRatio: NU });
    for (const [key] of KEYS) out[`${id}:${key}`] = r.branch.k[key];
    out.elements = r.mesh.elements;
  }
  return out;
}

export function calculix(root, opts = {}) {
  const out = {};
  for (const id of MODELS.filter((m) => !opts.only || m === opts.only)) {
    const spec = specOf(id);
    const r = solveTee(root, `branch-${id}`, branchFeInput(spec), { L: spec.runLength, nu: NU, cases: ['ML', 'MC', 'MT'], mesh: opts });
    const none = { tube: { stressIntensity: 0 }, pipe: { stressIntensity: 0 } };
    const cases = Object.fromEntries(Object.entries(r.cases).map(([c, v]) => [c, { ...v, junction: none }]));
    const { k } = branchIndices({ geometry: { H: spec.branchLength, L: spec.runLength, runEnds: 'one' }, cases }, spec);
    for (const [key] of KEYS) out[`${id}:${key}`] = k[key];
    Object.assign(out, { nodes: r.nodes, elements: r.elements });
  }
  return out;
}
