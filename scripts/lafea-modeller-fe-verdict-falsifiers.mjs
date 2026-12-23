/**
 * Falsifiers for scripts/lafea-modeller-fe-verdict-check.mjs (roadmap 2.3). Each breaks the modeller's FE verdicts or
 * limits in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const at = (file) => `src/app/modeller/${file}.js`;
const covers = ['ADV-MOD-2.3'];
const one = (name, file, find, replace) => ({ name, covers, mutations: [{ file: at(file), find, replace }] });

export const CHECK = 'scripts/lafea-modeller-fe-verdict-check.mjs';
export const FALSIFIERS = [
  one('a blank occasional factor assumed', 'fe-limits', 'limits.occasionalFactor ?? NaN', 'limits.occasionalFactor ?? 1.2'),
  one('an allowable of zero taken', 'fe-limits', 'limits[key] > 0', 'limits[key] >= 0'),
  one('the load type lost', 'fe-limits', "loadType: limits.loadType ?? ''", "loadType: ''"),
  one('a finer mesh that is not finer accepted', 'fe-meshes', 'coarse[key] < settings[key] && fine[key] > settings[key]', 'fine[key] > settings[key]'),
  one('an odd number of patch divisions', 'fe-meshes', 'patchDivisions: Object.freeze({ step: 2', 'patchDivisions: Object.freeze({ step: 1'),
  one('the WRC comparison judged against the tab\'s fixed meshes', 'legacy-fe-study', 'solve({ ...options, ...mesh, field: false })', 'solve({ ...options, ...(mesh === coarse ? { patchDivisions: 12, rings: 8 } : { patchDivisions: 24, rings: 15 }), field: false })'),
  one('the coarser mesh shown', 'legacy-fe-study', 'return { ...shown, convergence: nozzleConvergence', 'return { ...less, convergence: nozzleConvergence'),
  one('the shown result held back until all three are solved', 'legacy-fe-study', '  onShown(shown);\n', ''),
  one('the meshes judged in the wrong order', 'physical-shell-study', 'job({ ...settings, ...coarse }), job({ ...settings, ...fine })', 'job({ ...settings, ...fine }), job({ ...settings, ...coarse })'),
  one('outside and inside change places', 'physical-shell-sections', "on(outward ? 'TOP' : 'BOTTOM')", "on(outward ? 'BOTTOM' : 'TOP')"),
  one('around and along change places', 'physical-shell-sections', 'const along = inPlane(mean(corners.map((k) => k.rotationBasis1)), frame);', 'const along = inPlane(mean(corners.map((k) => k.rotationBasis2)), frame);'),
  one('the stress left at the first ring, not carried to the edge', 'physical-shell-sections', 'const f = (a - near[6]) / (next[6] - near[6]);', 'const f = 0;'),
  one('the attachment\'s roll left out of the sections', 'physical-shell-study', 'first: Math.round(turn)', 'first: 0'),
  one('a section read beside the axis, not on it', 'physical-shell-study', 'Math.abs(turn - Math.round(turn)) < 1e-6', 'true'),
  one('one side of the axis line read, not both', 'physical-shell-sections', 'mean([wrap(line - 1), line]', 'mean([line, line]'),
  one('the highest stress never called singular', 'physical-shell-sections', "kind: 'PEAK'", "kind: 'SMOOTH'"),
  one('the membrane judged as a surface', 'physical-shell-sections', 'values: section(i, (s) => s.membraneIntensity)', 'values: section(i, (s) => s.surfaceIntensity)'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
