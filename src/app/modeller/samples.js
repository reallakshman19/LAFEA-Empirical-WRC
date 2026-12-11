/**
 * Two sample models for the local stress modeller, loaded from the sample icons in the toolbar.
 * Each is an ordinary feature list (schema local-stress/1): every feature stays editable, and nothing here is a
 * second geometry store. The nozzle uses the existing cylinder-nozzle recipe, so it matches what the
 * "Construct industrial assembly" tool builds. Both end in a WRC 537 screen that the unchanged calculator accepts.
 * Pure; no DOM.
 */
import { buildAssembly } from './assembly-recipes.js';

const feature = (id, op, params = {}, inputs = []) => ({ id, op, params, inputs });

/** A straight pipe: outside radius 110 mm, wall 20 mm (mean radius 100 mm, γ = 5), 300 mm long. */
function pipeHost() {
  return [
    feature('pipe-section', 'annulus', { outerRadius: 110, thickness: 20 }),
    feature('pipe-path', 'line-path', { length: 300 }),
    feature('pipe', 'sweep-annulus', {}, ['pipe-section', 'pipe-path']),
  ];
}

const screen = (id, load, designPressure, thrustBasis) => feature(id, 'wrc-screen', {
  designPressure, corrosionAllowance: 0, pressureStressMethod: 'THIN', coordinate: 'LINEAR_GAMMA', thrustBasis, Kn: 1, Kb: 1,
}, [load]);

/** Sample 1: a solid round trunnion welded to the outside of the pipe, mid-length, with six junction loads. */
function trunnionOnPipe() {
  return [
    ...pipeHost(),
    feature('trunnion-body', 'solid-cylinder', { radius: 25, length: 70 }),
    feature('trunnion-placed', 'place-on-surface', { station: 0.5, azimuth: 0, offset: -10, inclination: 0, roll: 0 }, ['trunnion-body', 'pipe']),
    feature('trunnion', 'trim-exterior', {}, ['trunnion-placed', 'pipe']),
    feature('trunnion-weld', 'weld-interface', { intent: 'external', weldType: 'fillet', size: 6, tolerance: 0.001 }, ['trunnion', 'pipe']),
    feature('trunnion-load', 'local-load', {
      frame: 'attachment', forceUnit: 'N', momentUnit: 'N·mm',
      Fx: 1000, Fy: -800, Fz: 5000, Mx: -200000, My: -300000, Mz: -100000, rx: 0, ry: 0, rz: 0,
    }, ['trunnion-weld']),
    screen('trunnion-wrc', 'trunnion-load', 0, 'not-applicable'),
  ];
}

/** Sample 2: a hollow nozzle through the pipe wall (bore cut), with 1 MPa design pressure and junction loads. */
function nozzleOnPipe() {
  const host = pipeHost();
  const recipe = buildAssembly({
    kind: 'cylinder-nozzle', host: 'pipe', prefix: 'nozzle',
    station: 0.5, azimuth: 0, offset: -25, inclination: 0, roll: 0,
    radius: 30, thickness: 5, length: 100, pad: 'no',
  }, host, new Map([['pipe', { kind: 'annular-sweep', path: { kind: 'line-path' } }]]));
  return [
    ...host,
    ...recipe.features,
    feature('nozzle-weld', 'weld-interface', { intent: 'penetrating', weldType: 'groove', size: 5, tolerance: 0.001 }, [recipe.attachment, recipe.host]),
    feature('nozzle-load', 'local-load', {
      frame: 'attachment', forceUnit: 'N', momentUnit: 'N·mm',
      Fx: 500, Fy: -400, Fz: 3000, Mx: -150000, My: -250000, Mz: -80000, rx: 0, ry: 0, rz: 0,
    }, ['nozzle-weld']),
    screen('nozzle-wrc', 'nozzle-load', 1, 'excluded'),
  ];
}

/** `icon` is the inner SVG markup of a 24 × 24 icon drawn with `currentColor`. */
export const MODELLER_SAMPLES = Object.freeze([
  Object.freeze({
    id: 'trunnion-on-pipe',
    title: 'Sample: solid trunnion on a pipe',
    description: 'A 50 mm solid trunnion welded to a 220 mm pipe (wall 20 mm), with six loads at the junction and a WRC 537 screen.',
    icon: '<rect x="3" y="14" width="18" height="6" rx="3"/><rect x="9" y="4" width="6" height="10"/>',
    features: trunnionOnPipe,
  }),
  Object.freeze({
    id: 'nozzle-on-pipe',
    title: 'Sample: nozzle through a pipe wall',
    description: 'A 60 mm nozzle (wall 5 mm) through a 220 mm pipe, bore cut, groove weld, 1 MPa design pressure, loads at the junction and a WRC 537 screen.',
    icon: '<rect x="3" y="14" width="18" height="6" rx="3"/><path d="M9 14V4h6v10"/><path d="M11 14V6h2v8"/>',
    features: nozzleOnPipe,
  }),
]);

/** The feature list of one sample, by id. Throws for an unknown id. */
export function sampleFeatures(id) {
  const sample = MODELLER_SAMPLES.find((s) => s.id === id);
  if (!sample) throw new Error('Unknown sample: ' + id);
  return sample.features();
}
