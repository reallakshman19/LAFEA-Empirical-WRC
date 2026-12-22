/**
 * The LAFEA plate's two studies beside their own verdicts (roadmap 1.1): the result point and the hole-edge Kt, from
 * the three levels runContinuumConvergenceStudy solved. The study's verdict and the certified Kt are not changed. Pure.
 */
import { judgedItem } from './series.js';

const study = (levels) => ({ meshes: levels.map((l) => ({ label: `h ${l.text}`, short: l.text })), countWords: 'mesh size h' });

/** levels: [{ h, value, text }] coarsest first; text is h in the form's units. */
export function platePointConvergence(levels, { name, isStress, unit, digits, factor }) {
  return { ...study(levels), items: [judgedItem(levels.map((l) => l.h), { id: 'plate-point', name, unit, digits, factor, values: levels.map((l) => l.value), quantity: isStress ? 'WELD_STRUCTURAL_STRESS' : 'SELECTED_DISPLACEMENT' })] };
}

/** levels: [{ h, kt, text }]. The hole edge is smooth, so its peak is finite. */
export function plateKtConvergence(levels) {
  return { ...study(levels), items: [judgedItem(levels.map((l) => l.h), { id: 'plate-kt', name: 'Kt at the hole edge', unit: '', digits: 3, values: levels.map((l) => l.kt), quantity: 'WELD_STRUCTURAL_STRESS' })] };
}
