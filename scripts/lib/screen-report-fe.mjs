/**
 * The coarse FE runs the screen-report check needs: one mesh (level 0) for each of the four screens' starting
 * cases, as their Web Workers post them. About 25 s together.
 *
 * With SCREEN_REPORTS_FE_CACHE set to a file path, the results are kept there (v8 serialisation, as base64 text,
 * since the falsifiers' in-memory mutation reads every file as text) and read back on the next call: the falsifiers
 * (wrc-screen-reports-falsifiers.mjs) break only report code, never a solver, so they solve once and run every
 * falsifier on the same results.
 */
import fs from 'node:fs';
import v8 from 'node:v8';
import { DEFAULT_TRUNNION_CASE } from '../../src/app/trunnion/trunnion-case.js';
import { feTrunnionInput } from '../../src/app/trunnion/trunnion-compare.js';
import { solveTrunnionFe } from '../../src/app/trunnion/trunnion-fe.js';
import { DEFAULT_BARE_PIPE_CASE, feBarePipeInput } from '../../src/app/barepipe/barepipe-case.js';
import { barePipeFeSpec, solveBarePipeFe } from '../../src/app/barepipe/barepipe-fe.js';
import { DEFAULT_BRANCH_CASE } from '../../src/app/branch/branch-case.js';
import { branchFeSpec } from '../../src/app/branch/branch-fe-spec.js';
import { solveBranchFe } from '../../src/app/branch/branch-fe.js';
import { DEFAULT_SKIRT_CASE, feSkirtInput } from '../../src/app/skirt/skirt-case.js';
import { skirtFeSpec, solveSkirtFe } from '../../src/app/skirt/skirt-fe.js';

function solveAll() {
  const branch = solveBranchFe(branchFeSpec(DEFAULT_BRANCH_CASE), { level: 0 });
  return {
    trunnion: [solveTrunnionFe(feTrunnionInput(DEFAULT_TRUNNION_CASE), { level: 0 })],
    barepipe: [solveBarePipeFe(barePipeFeSpec(feBarePipeInput(DEFAULT_BARE_PIPE_CASE)), { level: 0 })],
    // The branch worker posts these parts only (branch-worker.js).
    branch: [{ level: branch.level, mesh: branch.mesh, geometry: branch.geometry, branch: branch.branch }],
    skirt: [solveSkirtFe(skirtFeSpec(feSkirtInput(DEFAULT_SKIRT_CASE)), { level: 0 })],
  };
}

/** { trunnion, barepipe, branch, skirt }: each a list of one solved mesh for the starting case. */
export function screenReportFeResults() {
  const file = process.env.SCREEN_REPORTS_FE_CACHE;
  if (file && fs.existsSync(file)) return v8.deserialize(Buffer.from(fs.readFileSync(file, 'utf8'), 'base64'));
  // Through structured cloning, as a worker's message would be.
  const results = v8.deserialize(v8.serialize(solveAll()));
  if (file) fs.writeFileSync(file, v8.serialize(results).toString('base64'));
  return results;
}
