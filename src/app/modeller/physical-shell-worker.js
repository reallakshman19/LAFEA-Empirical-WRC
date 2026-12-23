/**
 * Web Worker: the local shell FE on the jobs of physical-shell-study.js. The first, the mesh the feature asks for, is
 * posted as soon as it is solved: { ok, partial: true, result, sections }. Then the coarser and the finer mesh judge it,
 * and the ends are moved: { ok, result, sections, convergence, further }, further being the sections with the ends twice
 * as far. What cannot be read or judged leaves the result as it is, with the reason (convergenceError, furtherError).
 */
import { solvePhysicalShellMechanical } from './physical-shell-solve.js';
import { hostSections, localShellConvergence } from './physical-shell-sections.js';

const reason = (error) => String(error?.message ?? error);
function solve({ mesh, axes }) {
  let found;
  const result = solvePhysicalShellMechanical(mesh, (stresses) => { found = stresses; });
  try { return { result, sections: hostSections({ mesh, axes, ...found }) }; } catch (error) { return { result, sections: null, sectionsError: reason(error) }; }
}

self.onmessage = ({ data }) => {
  try {
    const [first, ...others] = data.jobs;
    const shown = { ...solve(first), ends: first.mesh.ends };
    self.postMessage({ ok: true, partial: true, ...shown });
    let judged = { convergence: null, convergenceError: shown.sectionsError ?? data.reason };
    let moved = { further: null };
    if (shown.sections && others.length === 2) {
      try { const [coarse, fine] = others.map(solve); judged = { convergence: localShellConvergence([coarse, shown, fine]) }; } catch (error) { judged = { convergence: null, convergenceError: reason(error) }; }
      try { moved = { further: solve(data.further).sections }; } catch (error) { moved = { further: null, furtherError: reason(error) }; }
    }
    self.postMessage({ ok: true, ...shown, ...judged, ...moved });
  } catch (error) {
    self.postMessage({ ok: false, error: reason(error) });
  }
};
