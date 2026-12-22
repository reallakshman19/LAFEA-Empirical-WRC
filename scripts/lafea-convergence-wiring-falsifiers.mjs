/**
 * Falsifiers for scripts/lafea-convergence-wiring-check.mjs (roadmap 1.1): each breaks how a tab uses the verdict, in
 * memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const one = (name, file, find, replace) => ({ name, mutations: [{ file: `src/app/convergence/${file}`, find, replace }] });

export const CHECK = 'scripts/lafea-convergence-wiring-check.mjs';
export const FALSIFIERS = [
  one('the shown mesh moves to the finest', 'convergence-view.js', 'export const SHOWN_MESHES = 2;', 'export const SHOWN_MESHES = 3;'),
  one('the buckling pressure compared across different lobes', 'extpressure-series.js', 'values: results.map(at)', 'values: results.map((r) => r.pressure)'),
  one('the skirt\'s corner peaks judged as smooth numbers', 'skirt-series.js', "'PEAK', (r) => r.peak.shell", "'SMOOTH', (r) => r.peak.shell"),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
