/** One solve at a time for parts 3 and 4 of wrc-branch-peak-check.mjs: what the check reads, and no more. */
import { solve } from './branch-peak-solve.mjs';
import { serveJobs } from './parallel.mjs';

serveJobs(([id, level, normalRotation]) => {
  const { mesh, branch } = solve(id, level, normalRotation);
  return { mesh: { unknowns: mesh.unknowns }, branch };
});
