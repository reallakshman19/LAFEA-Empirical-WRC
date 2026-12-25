/**
 * The nozzle FE's built-in plug (ADV/FEA-43): 10 walls, as the WRC tab passes for a round attachment.
 *
 * Until ADV/FEA-43 the model's own default was a 20-wall plug. The WRC tab passes 10 walls for a round attachment
 * (ROUND_FE_OPTIONS, since 23 Dec 2026) and 4 for a lug (VESSEL_FE_OPTIONS, the lug model). The 20-wall plug is about
 * 8,000 times stiffer in bending than the wall, which made thin pipes ill-conditioned: under a mostly radial load the
 * rounding error of the element-energy sum reached the energy check's 1e-6 limit (about 1.4e-6), and the solver's floor
 * reached its internal target (ADV/FEA-42).
 *
 * The case: Rm 500, T 10, r0 50, L 4000 (8·Rm), the default (shown) mesh, P = 10 kN alone.
 *  1. The built-in plug is the tab's round one, 10 walls; lugs keep their own 4.
 *  2. With the defaults the case is accepted, energy check included, by IC(0) alone (no direct fallback).
 *  3. With a 20-wall plug the same case stops on a numerical check: why the default moved.
 */
import assert from 'node:assert/strict';
import { NOZZLE_FE_DEFAULTS, solveNozzleShell, wrcLoadsToShell } from '../src/app/lafea/nozzle-shell.js';
import { LUG_FE_DEFAULTS } from '../src/app/lafea/lug-shell.js';
import { ROUND_FE_OPTIONS, VESSEL_FE_OPTIONS } from '../src/app/wrc/vessel-fe.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`  PASS ${name}`); };

const geometry = { meanRadius: 500, thickness: 10, attachmentRadius: 50, length: 4000, station: 2000 };
const loads = { P: wrcLoadsToShell({ P: 10000 }) };

check('the built-in plug is the WRC tab\'s round one (10 walls); lugs keep 4', () => {
  assert.equal(NOZZLE_FE_DEFAULTS.plugFactor, 10);
  assert.equal(ROUND_FE_OPTIONS.plugFactor, NOZZLE_FE_DEFAULTS.plugFactor);
  assert.equal(VESSEL_FE_OPTIONS.plugFactor, 4);
  assert.equal(LUG_FE_DEFAULTS.plugFactor, 4);
});

check('defaults: P = 10 kN on a long thin pipe is accepted, energy check included, by IC(0) alone', () => {
  const fe = solveNozzleShell(geometry, loads);
  assert.equal(fe.cases[0].solver, 'DETERMINISTIC_IC0_PCG');
  const governing = Math.max(...fe.cases[0].points.map((p) => p.stressIntensity));
  console.log(`    governing stress intensity ${governing.toFixed(2)} MPa`);
  assert.ok(governing > 0);
});

check('a 20-wall plug on the same case stops on a numerical check', () => {
  let error = null;
  try { solveNozzleShell(geometry, loads, { plugFactor: 20 }); } catch (caught) { error = caught; }
  assert.ok(error, 'the 20-wall plug solve is refused');
  assert.match(error.message, /NOZZLE_FE_NOT_ACCEPTED/u);
  assert.equal(error.result?.qualification?.state, 'NUMERICAL_FAILURE');
});

console.log(`wrc-nozzle-plug-default-check: ${passed} passed`);
