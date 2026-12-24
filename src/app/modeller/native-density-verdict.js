/**
 * Roadmap 3.1: the native shell route's density sweep judged by the one convergence verdict (roadmap 1.1). The route
 * meshes each paired body three times outside the app (Gmsh, tools/lafea-mesh/native_midwall_mesh.py, element sizes
 * 8, 6 and 4 mm in CI) and solves each with the coupled shell FE (scripts/lafea-native-paired-fe-matrix.mjs). Here the
 * three solves of one family and joint are judged:
 *  - the strain energy of the first signed load case (1 kN along x at the attachment's free end): a smooth number, with
 *    the core's energy limit (2 %);
 *  - its peak von Mises stress: read beside the ideal joint, a sharp corner, so judged as one (never PASS; SINGULAR when
 *    it grows on every mesh).
 * The mesh size h is each run's own element size, as returned with its mesh. Pure; no DOM, no file access.
 */
import { judgeConvergence } from '../../core/mesh-convergence/index.js';

const FIRST_CASE = 'signed-0-1';

/** The solved runs of one family and joint, one per density, coarsest first; null where there are not three to judge. */
function series(results, family, intent) {
  const runs = results.filter((r) => r.family === family && r.intent === intent && !r.study).sort((a, b) => a.densityIndex - b.densityIndex);
  return runs;
}

/**
 * results: the matrix's records ({ family, intent, densityIndex, meshSizeMm, study, state, cases: [{ id, peakMPa, energy }] }).
 * Returns [{ family, intent, meshSizesMm, energy: judged, peak: judged, problem }]; problem says why a series is not
 * judged (a density not solved, fewer than three, or sizes that do not shrink).
 */
export function judgeNativeDensitySweep(results) {
  const keys = [...new Set(results.filter((r) => !r.study).map((r) => `${r.family}|${r.intent}`))];
  return keys.map((key) => {
    const [family, intent] = key.split('|');
    const runs = series(results, family, intent);
    const sizes = runs.map((r) => r.meshSizeMm);
    const pick = (field) => runs.map((r) => (r.state === 'solved' ? r.cases.find((c) => c.id === FIRST_CASE)?.[field] ?? null : null));
    const unsolved = runs.filter((r) => r.state !== 'solved').map((r) => `density ${r.densityIndex}: ${r.reason ?? 'not solved'}`);
    const energy = judgeConvergence({ values: pick('energy'), meshSizes: sizes, quantity: 'STRAIN_ENERGY' });
    const peak = judgeConvergence({ values: pick('peakMPa'), meshSizes: sizes, quantity: 'WELD_STRUCTURAL_STRESS', kind: 'CORNER' });
    const problem = unsolved.length ? unsolved.join('; ') : runs.length < 3 ? `${runs.length} densities, three are needed` : null;
    return { family, intent, meshSizesMm: sizes, energy, peak, problem };
  });
}

/**
 * The gate (CI, native-mesh.yml): every family and joint solved on three densities and judged, and its energy not
 * diverging. A series that converges slowly or goes up and down is reported as the verdict says, not failed: the
 * gate guards the route, the verdict says how far its answer can be trusted. Returns { ok, failures: [words] }.
 */
export function nativeDensityGate(judged, { expected = 6 } = {}) {
  const failures = [];
  if (judged.length !== expected) failures.push(`${judged.length} family and joint series, ${expected} expected`);
  for (const j of judged) {
    const name = `${j.family} ${j.intent}`;
    if (j.problem) failures.push(`${name}: ${j.problem}`);
    else if (j.energy.verdict === 'NOT_JUDGED') failures.push(`${name}: energy not judged (${j.energy.reason})`);
    else if (j.energy.trend === 'DIVERGENT') failures.push(`${name}: energy diverging (${j.energy.reason})`);
  }
  return { ok: failures.length === 0, failures };
}

/** One line per series, for the CI log. */
export const densityVerdictLine = (j) => `${j.family} ${j.intent}: h ${j.meshSizesMm.join(', ')} mm; energy ${j.energy.word} (${j.energy.reason}); peak beside the ideal joint ${j.peak.word}${j.problem ? `; ${j.problem}` : ''}`;
