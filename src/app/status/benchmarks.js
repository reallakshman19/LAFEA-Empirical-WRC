/**
 * Phase 7.4: the benchmarks the app's accuracy rests on, shown read-only on the Status & roadmap tab.
 *
 * Pure data: summary numbers only. This module imports nothing, so no frozen JSON enters the first-load bundle.
 * Every number below is re-derived by scripts/wrc-benchmark-page-check.mjs from its frozen file, from the
 * guarding check's own output, or (for FE values, which take minutes to solve) from the band asserted in the
 * guarding check's source. A figure no check holds is listed under `measuredOnce`, and the page says so.
 *
 * Rule for every sentence here: say no more than the named check asserts.
 */

/** The numbers the cards cite, one object per card, so the page check can test each one. */
export const BENCHMARK_NUMBERS = Object.freeze({
  caesar: Object.freeze({ gamma: 48.03, points: 8, worstPct: 2.0, tolerancePct: 3, governing: 'Du' }),
  gamma5: Object.freeze({ gamma: 5, points: 8, au: 72.67, matchTo: '1e-9', governing: 'Au' }),
  sphere: Object.freeze({ points: 8, matchTo: '1e-9', nozzle: 47.75, head: 151.74, governing: 'Au', requested: 3, between: 55.83, spreadLow: 54.35, spreadHigh: 74.12 }),
  pvelite: Object.freeze({
    siPoints: 24, signPoints: 96, shearPoints: 8, shearPct: 1, gammaJunction: 21.61, gammaPadEdge: 42.72,
    ratioMin: 0.28, ratioMax: 3.69, feWrcPadEdge: 1.19,
  }),
  sweep: Object.freeze({
    points: 45, geometries: 24, criterionPct: 10, linearMin: -15.4, linearMax: -0.3,
    linearOver: Object.freeze(['β 0.3 Ml γ 30', 'β 0.3 Ml γ 40']), logMin: -8.1, logMax: 0.5,
    rerun: Object.freeze({ linearMin: -14.0, linearMax: -0.2, logMin: -12.3, logMax: 0.7, logOver: Object.freeze(['β 0.3 Ml γ 62', 'β 0.3 Ml γ 75']) }),
  }),
  lug: Object.freeze({
    example: Object.freeze({ P: 0.75, Vc: 0.37, Vl: 0.52, Mc: 0.72, Ml: 0.78 }),
    band: Object.freeze({
      P: Object.freeze([0.62, 0.80]), Vc: Object.freeze([0.30, 0.45]), Vl: Object.freeze([0.42, 0.58]),
      Mc: Object.freeze([0.58, 0.75]), Ml: Object.freeze([0.62, 0.80]),
    }),
    squareMid: 0.57, squareMidBand: Object.freeze([0.45, 0.62]),
    squareCorner: 1.42, squareCornerBand: Object.freeze([1.05, 1.45]),
    footprintsMin: 0.64, footprintsMax: 1.01, cornerMeshMinPct: 23, cornerMeshMaxPct: 29,
  }),
});

const N = BENCHMARK_NUMBERS;
const f2 = (x) => x.toFixed(2);
const pct = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(1)}%`;
const band = ([lo, hi]) => `${f2(lo)}–${f2(hi)}`;

/** What kind of evidence a card is. FE and empirical stay apart: the label says which side each card is on. */
export const BENCHMARK_KINDS = Object.freeze({
  PROGRAM: 'WRC 537 against another program',
  HAND: 'WRC 537 against a hand calculation',
  METHOD: 'A different method (WRC 297)',
  FE_DATA: 'One-time FE run, used as evidence for the empirical side',
  FE_MODEL: 'The shell-FE cross-check model',
});

export const BENCHMARKS_INTRO = 'The frozen results the app\'s accuracy rests on. Each card says what was compared, '
  + 'the result, the tolerance, the check that guards it and when it was frozen. A check that runs in CI fails the '
  + 'build if its result moves. Figures marked "measured once" were recorded when the work was done and are not '
  + 're-checked on every run.';

export const BENCHMARKS = Object.freeze([
  card({
    id: 'caesar-nozzle',
    kind: 'PROGRAM',
    title: `CAESAR II nozzle at γ ${N.caesar.gamma}`,
    source: 'A CAESAR II 2017 WRC 537 report for one nozzle on a cylinder: its sustained stress-intensity table.',
    compared: `Stress intensity at the ${N.caesar.points} WRC points (Au … Dl). γ ${N.caesar.gamma} is between the tabulated rows, so the app interpolates.`,
    result: [
      `Worst point ${N.caesar.worstPct.toFixed(1)}% from CAESAR II.`,
      `Same governing point in both (${N.caesar.governing}).`,
      'Never below CAESAR II by more than its print resolution.',
    ],
    tolerance: `Each of the ${N.caesar.points} points within ${N.caesar.tolerancePct}%.`,
    files: ['validation/emp1/caux2017-wrc01f/caux-pp24-31-benchmark-v1.json'],
    checks: [{ script: 'wrc-calculator-check.mjs', what: 'Runs the calculator on the same input and compares all 8 points.' }],
    frozen: '2026-11-25',
    frozenNote: 'brought over from the upstream project, where it was frozen before the comparison was run',
  }),
  card({
    id: 'gamma5-hand',
    kind: 'HAND',
    title: `γ = ${N.gamma5.gamma} hand calculation`,
    source: 'An independent calculation from the WRC 537 tables, with no app code: it rebuilds the reference from the bulletin\'s curves.',
    compared: `Stress intensity at the ${N.gamma5.points} WRC points, on a case at a tabulated row (γ = ${N.gamma5.gamma}), so no interpolation.`,
    result: [
      `All ${N.gamma5.points} points match to ${N.gamma5.matchTo} MPa.`,
      `Governing point ${N.gamma5.governing}, ${N.gamma5.au.toFixed(2)} MPa.`,
    ],
    tolerance: `${N.gamma5.matchTo} MPa at each point (exact, up to rounding).`,
    files: ['validation/emp1/wrc537-2013/gamma5-post-authority-physical-oracle-v1.json'],
    checks: [
      { script: 'emp1-wrc-gamma5-post-authority-independent-refreeze.mjs', what: 'Rebuilds the reference from the WRC 537 tables and checks it has not changed.' },
      { script: 'wrc-calculator-check.mjs', what: 'Runs the calculator on the same case and compares all 8 points.' },
    ],
    frozen: '2026-11-25',
    frozenNote: 'brought over from the upstream project',
  }),
  card({
    id: 'sphere-hand',
    kind: 'HAND',
    title: 'Spheres and heads: hand calculation (outside benchmark requested)',
    source: 'An independent sheet of WRC 537 section 3, Tables 2 and 3, written in the check without the app evaluator, using the chart coefficients typed separately from the bulletin.',
    compared: `σx, σy, shear and stress intensity at the ${N.sphere.points} points of Table 1, for a nozzle on one chart (SP-6, SM-6), a solid trunnion on a head (SR-2, SR-3) and a square lug with Kn, Kb and pressure.`,
    result: [
      `All ${N.sphere.points} points match to ${N.sphere.matchTo} on each case.`,
      `Nozzle ${N.sphere.nozzle.toFixed(2)} MPa and head trunnion ${N.sphere.head.toFixed(2)} MPa, both at ${N.sphere.governing}.`,
      `Outside benchmark: requested, not yet run. ${N.sphere.requested} cases are in docs/SPHERE-BENCHMARK-REQUEST.md, with our results frozen first; one lies between charts (${N.sphere.between.toFixed(2)} MPa, ${N.sphere.spreadLow.toFixed(2)}–${N.sphere.spreadHigh.toFixed(2)} MPa read on each chart alone).`,
    ],
    tolerance: `${N.sphere.matchTo} at each point (exact, up to rounding). No outside tolerance yet.`,
    files: ['validation/emp1/sphere-benchmark-request/sphere-benchmark-cases-v1.json'],
    checks: [{ script: 'wrc-sphere-check.mjs', what: 'Works out Tables 2 and 3 by hand and compares all 8 points; checks the request cases still give the results frozen with them.' }],
    frozen: '2026-12-05',
    frozenNote: 'the hand sheet; the benchmark request and our results for it were frozen on 2026-12-07',
  }),
  card({
    id: 'pvelite-wrc297',
    kind: 'METHOD',
    title: 'PV Elite 36-inch nozzle with a pad (WRC 297)',
    source: 'A PV Elite 28 report for a 36-inch nozzle with a reinforcing pad, which PV Elite evaluated with WRC 297, not WRC 537.',
    compared: 'What does not depend on the method: PV Elite\'s own arithmetic, the sign of each load term, and the shear stresses. '
      + 'The two methods use different curves, so the stresses themselves are not expected to agree.',
    result: [
      `PV Elite's ${N.pvelite.siPoints} printed stress intensities are reproduced from its own tables.`,
      `Our WRC 537 gives PV Elite's sign for every load term: ${N.pvelite.signPoints} of ${N.pvelite.signPoints} at the nozzle (γ ${f2(N.pvelite.gammaJunction)}) and at the pad edge (γ ${f2(N.pvelite.gammaPadEdge)}).`,
      `Shear agrees within ${N.pvelite.shearPct}% at ${N.pvelite.shearPoints} of ${N.pvelite.shearPoints} points at both locations.`,
      `PV Elite's WRC 297 stresses are ${f2(N.pvelite.ratioMin)} to ${f2(N.pvelite.ratioMax)} times ours, term by term. This is printed for information, not checked.`,
    ],
    tolerance: `Signs exact; shear within ${N.pvelite.shearPct}%; no tolerance on the stresses (a different method).`,
    measuredOnce: [
      `Shell FE at the pad edge, all six loads: FE / WRC 537 = ${f2(N.pvelite.feWrcPadEdge)}, same governing point (2026-12-22).`,
    ],
    files: ['validation/emp1/pvelite28-wrc297-36in-nozzle/pvelite28-wrc297-36in-nozzle-reference-v1.json'],
    checks: [{ script: 'wrc-pvelite-wrc297-reference-check.mjs', what: 'Rebuilds PV Elite\'s tables and runs our WRC 537 on the same input.' }],
    frozen: '2026-11-26',
  }),
  card({
    id: 'gamma-sweep',
    kind: 'FE_DATA',
    title: 'Interpolated γ: the FE sweep',
    source: `A one-time shell-FE run over ${N.sweep.geometries} nozzle geometries (γ 15–100, β 0.1–0.3). The calculator never uses FE when it runs; the FE values are frozen evidence.`,
    compared: `At each of the ${N.sweep.points} interpolated points, how far the FE / WRC ratio moves from the trend set by the tabulated rows either side. Negative means WRC 537 is above the trend (conservative).`,
    result: [
      `Linear in γ (the app's default): every point negative, ${pct(N.sweep.linearMax)} to ${pct(N.sweep.linearMin)}, so conservative everywhere.`,
      `Two points miss the ${N.sweep.criterionPct}% criterion, both conservative: β 0.3, ML, γ 30 and γ 40.`,
      `Log γ (the other option): every point within ${pct(N.sweep.logMin)} … ${pct(N.sweep.logMax)}.`,
      `Run again on 2026-12-22 with the FE model's repaired rotation rule: linear in γ ${pct(N.sweep.rerun.linearMax)} to ${pct(N.sweep.rerun.linearMin)}, still conservative everywhere; log γ ${pct(N.sweep.rerun.logMin)} … ${pct(N.sweep.rerun.logMax)}, missing the criterion at two points (β 0.3, ML, γ 62 and γ 75), both conservative.`,
    ],
    tolerance: `${N.sweep.criterionPct}%, fixed before the sweep ran. It is reported as missed where it was missed.`,
    files: ['validation/wrc-gamma-sweep/gamma-sweep-v2.json', 'validation/wrc-gamma-sweep/gamma-sweep-v3.json'],
    checks: [{ script: 'wrc-gamma-sweep-check.mjs', what: 'Reads the frozen FE values and recomputes the WRC 537 side every time (no FE solve).' }],
    frozen: '2026-11-30',
  }),
  card({
    id: 'lug-fe',
    kind: 'FE_MODEL',
    title: 'Lugs: the shell-FE model against WRC 537',
    source: 'The app\'s own shell-FE model of a stiff rectangular footprint on a cylinder. This checks the FE model, not WRC 537.',
    compared: 'FE / WRC 537 at the 8 points on the app\'s lug example (200 × 100 mm), one load at a time; and a square footprint against the round attachment WRC 537 treats it as.',
    result: [
      `Lug example, FE / WRC: P ${f2(N.lug.example.P)}, Vc ${f2(N.lug.example.Vc)}, Vl ${f2(N.lug.example.Vl)}, Mc ${f2(N.lug.example.Mc)}, Ml ${f2(N.lug.example.Ml)}.`,
      `Square footprint: at the middle of its edges FE finds ${f2(N.lug.squareMid)} times the round attachment's edge stress; next to a corner, ${f2(N.lug.squareCorner)} times.`,
      'So WRC 537 overstates the stress at the middle of a lug\'s edges and understates it at the corners.',
    ],
    tolerance: `Each ratio is held in a band: P ${band(N.lug.band.P)}, Vc ${band(N.lug.band.Vc)}, Vl ${band(N.lug.band.Vl)}, Mc ${band(N.lug.band.Mc)}, Ml ${band(N.lug.band.Ml)}; square ${band(N.lug.squareMidBand)} at mid-edge, ${band(N.lug.squareCornerBand)} at the corner.`,
    measuredOnce: [
      `Four lug footprints: FE / WRC ${f2(N.lug.footprintsMin)}–${f2(N.lug.footprintsMax)} for P, Mc and Ml (2026-12-22).`,
      `The corner value depends on the mesh: ${N.lug.cornerMeshMinPct}–${N.lug.cornerMeshMaxPct}% higher at 24 divisions than at 16 (2026-12-22).`,
    ],
    files: [],
    checks: [
      { script: 'wrc-lug-fe-check.mjs', what: 'Solves the lug example one load at a time (about 1–2 min).' },
      { script: 'wrc-lug-fe-route-check.mjs', what: 'Solves the square and the round attachment (about 1–2 min).' },
    ],
    frozen: '2026-12-22',
  }),
]);

function card(c) {
  return Object.freeze({
    ...c,
    kindLabel: BENCHMARK_KINDS[c.kind],
    result: Object.freeze([...c.result]),
    measuredOnce: Object.freeze([...(c.measuredOnce ?? [])]),
    files: Object.freeze([...c.files]),
    checks: Object.freeze(c.checks.map((x) => Object.freeze({ ...x, inCi: true }))),
  });
}
