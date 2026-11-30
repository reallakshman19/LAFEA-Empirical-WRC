/**
 * PL-07: evidence for interpolated γ. A one-time shell-FE sweep (FE used once to build data for the empirical
 * side, as the owner allows; the WRC 537 calculator never runs FE). Not part of check:all: it takes about half an
 * hour. scripts/wrc-gamma-sweep-check.mjs reads what it writes.
 *
 * For a round nozzle at γ = 15, 20, 30, 40, 50, 62, 75 and 100 (15, 50 and 100 are tabulated WRC 537 rows; the
 * others are interpolated between them) and β = 0.1, 0.2 and 0.3, one load at a time (P, Mc, ML: the loads read
 * on the curves; Vc, Vl and Mt use exact formulas and are not interpolated), it records the maximum stress
 * intensity over the 8 WRC points from the app's shell FE model (the cross-check's own model and settings) and
 * from WRC 537, and their ratio. Rm = 1000 mm, T = Rm/γ, r0 = β·Rm/0.875, L = 8·Rm, the nozzle at mid-length.
 *
 * Records: gamma-sweep-v1.json was run with Jacobi CG (2026-11-29; three thin shells unsolved); gamma-sweep-v2.json
 * with the PL-08 incomplete-Cholesky solver, now the nozzle model's default (2026-11-30; all 24 geometries).
 *
 * Usage: node scripts/wrc-gamma-sweep-run.mjs [out.json]   (default validation/wrc-gamma-sweep/gamma-sweep-v2.json)
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { NOZZLE_FE_DEFAULTS, solveNozzleShell, wrcLoadsToShell } from '../src/app/lafea/nozzle-shell.js';
import { calculateWrc537, classifyGamma } from '../src/app/wrc/wrc-calc.js';

export const SWEEP = Object.freeze({
  Rm: 1000,
  gammas: Object.freeze([15, 20, 30, 40, 50, 62, 75, 100]),
  betas: Object.freeze([0.1, 0.2, 0.3]),
  unit: Object.freeze({ P: 10000, Mc: 1e7, Ml: 1e7 }), // N and N·mm
});
const ZERO = { P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 };
/** The app's own cross-check settings (wrc-panel.js passes plugFactor 4 to the FE worker; the solver is the default). */
const FE_OPTIONS = Object.freeze({ plugFactor: 4 });

/** The WRC 537 case for one sweep point, in the calculator's own input form. */
export function sweepCase(gamma, beta, load) {
  const { Rm } = SWEEP;
  const T = Rm / gamma;
  const r0 = (beta * Rm) / 0.875;
  return {
    title: `γ ${gamma}, β ${beta}`, units: 'SI', shellOutsideDiameter: 2 * Rm + T, shellThickness: T, corrosionAllowance: 0,
    attachmentOutsideDiameter: 2 * r0, cylinderLength: 8 * Rm, attachmentStation: 4 * Rm, forceUnit: 'N', momentUnit: 'N·mm',
    loads: { ...ZERO, ...(load ? { [load]: SWEEP.unit[load] } : {}) }, coordinate: 'LINEAR_GAMMA', designPressure: 0, Kn: 1, Kb: 1,
  };
}

function run(out) {
  // Resumable: points already in `out` (from an interrupted run) are kept and their geometries skipped.
  const done = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null;
  const points = done?.points ?? [];
  const started = Date.now() - 1000 * (done?.seconds ?? 0);
  for (const beta of SWEEP.betas) {
    for (const gamma of SWEEP.gammas) {
      if (points.some((p) => p.gamma === gamma && p.beta === beta)) continue;
      const t0 = Date.now();
      const { Rm } = SWEEP;
      const geometry = { meanRadius: Rm, thickness: Rm / gamma, attachmentRadius: (beta * Rm) / 0.875, length: 8 * Rm, station: 4 * Rm };
      let fe;
      try {
        fe = solveNozzleShell(geometry, Object.fromEntries(Object.entries(SWEEP.unit).map(([k, v]) => [k, wrcLoadsToShell({ [k]: v })])), FE_OPTIONS);
      } catch (error) {
        // Recorded, not hidden: the check shows which geometries the FE model could not solve.
        points.push({ gamma, beta, load: null, failed: String(error.message).slice(0, 200) });
        appendFileSync(`${out}.log`, `γ ${gamma} β ${beta}: FAILED ${error.message}\n`);
        save(out, points, started, false);
        continue;
      }
      for (const c of fe.cases) {
        const wrc = calculateWrc537(sweepCase(gamma, beta, c.loadCaseId));
        if (!wrc.ok) throw new Error(`WRC refused γ ${gamma} β ${beta} ${c.loadCaseId}: ${wrc.reasons.map((r) => r.text).join('; ')}`);
        const feMax = Math.max(...c.points.map((p) => p.stressIntensity));
        points.push({
          gamma, beta, load: c.loadCaseId, tier: classifyGamma(gamma).tier,
          feMax: +feMax.toFixed(4), wrcMax: +wrc.governing.stressIntensity.toFixed(4),
          wrcLocation: wrc.governing.location, ratio: +(feMax / wrc.governing.stressIntensity).toFixed(4),
        });
      }
      appendFileSync(`${out}.log`, `γ ${gamma} β ${beta}: ${((Date.now() - t0) / 1000).toFixed(0)} s, ${fe.mesh.dofs ?? fe.mesh.nodeCount} DOF/nodes\n`);
      save(out, points, started, false);
    }
  }
  save(out, points, started, true);
  console.log(`wrote ${points.length} points to ${out}`);
}

function save(out, points, started, complete) {
  const record = {
    schema: 'lafea-emp-app/wrc-gamma-sweep/v1',
    purpose: 'PL-07: one-time shell-FE evidence for WRC 537 interpolated γ (FE builds data once; the WRC calculator does not run FE).',
    geometry: 'Round nozzle, Rm = 1000 mm, T = Rm/γ, r0 = β·Rm/0.875, L = 8·Rm, nozzle at mid-length, clamped ends.',
    feModel: { source: 'src/app/lafea/nozzle-shell.js', options: { ...NOZZLE_FE_DEFAULTS, ...FE_OPTIONS } },
    unitLoads: SWEEP.unit,
    coordinate: 'LINEAR_GAMMA',
    measure: 'Maximum stress intensity over the 8 WRC points (MPa), one load at a time; ratio = FE / WRC 537.',
    seconds: Math.round((Date.now() - started) / 1000),
    complete,
    points,
  };
  writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/gu, '/').split('/').pop())) {
  run(process.argv[2] ?? 'validation/wrc-gamma-sweep/gamma-sweep-v2.json');
}
