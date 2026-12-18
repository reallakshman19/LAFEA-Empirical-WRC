/**
 * WRC 537 §3.5.2, spheres and heads: the dashed "maximum" curves, off by default.
 *
 * Some stresses peak slightly away from the attachment. The charts draw that peak as a dashed curve, and the bulletin
 * lets the designer use it: conservative, though stresses from different places are then combined, so "not
 * theoretically correct". Each maximum curve is used only over the U range it is drawn for, and only where it is above
 * the regular curve (raiseEmp1Wrc537SphOrdinates).
 *
 * Simply putting the higher values in is not always conservative. Where a raised stress opposes another (a membrane
 * stress against the bending at one surface, P against a moment, a load against the pressure) it lowers the total. So
 * at each point each raised value is used or not, whichever gives the higher stress intensity, and the option can never
 * give less than the regular curves. The radial stress σx takes its raised values from Nx and Mx, the tangential σy
 * from Ny and My, so the two vary independently; the stress intensity is convex, so its highest is at a lowest or
 * highest σx with a lowest or highest σy. PL (membrane only) is taken the same way, on its own.
 * Pure functions, no DOM.
 */
import { emp1Wrc537SphStressIntensity } from '../../core/emp1/emp1-wrc537-spherical.js';

export const WRC_MAXIMUM_CURVES = Object.freeze({
  REGULAR: 'At the attachment (default)',
  MAXIMUM: 'Peak near the attachment',
});
export const WRC_MAXIMUM_CURVES_HELP = 'WRC 537 §3.5.2: some stresses peak slightly away from the attachment, drawn as dashed curves on the charts. '
  + 'At the attachment: the regular curves only. Peak near the attachment: where a chart has a dashed curve at this U, its higher value is used at every point where it raises the stress. '
  + 'Conservative, and never below the regular result, but not exact: stresses from different places are combined. The notes list what was raised.';
export const WRC_MAXIMUM_CURVES_TEXT = 'Maximum curves (WRC 537 §3.5.2): where a chart has a dashed curve for a stress that peaks slightly away from the attachment, '
  + 'its higher value is used at every point where it raises the stress. Conservative, but not theoretically exact, because stresses from different places are combined.';

export function maximumCurvesMode(input) { return input?.maximumCurves === 'MAXIMUM' ? 'MAXIMUM' : 'REGULAR'; }

/**
 * The highest stress intensity when each of `deltasA` may or may not be added to `a`, and each of `deltasB` to `b`:
 * { a, b, value }. The regular pair wins a tie, so a raised value that changes nothing is not shown.
 */
export function highestIntensity(a, deltasA, b, deltasB, tau) {
  const choices = (v, deltas) => {
    const low = deltas.reduce((s, d) => (d < 0 ? s + d : s), v);
    const high = deltas.reduce((s, d) => (d > 0 ? s + d : s), v);
    return [v, low, high];
  };
  let best = { a, b, value: emp1Wrc537SphStressIntensity(a, b, tau) };
  for (const x of choices(a, deltasA)) {
    for (const y of choices(b, deltasB)) {
      const value = emp1Wrc537SphStressIntensity(x, y, tau);
      if (value > best.value * (1 + 1e-12)) best = { a: x, b: y, value };
    }
  }
  return best;
}

/**
 * What each raised value adds at the eight points: the components of a run with the raised values less those of the
 * regular run, { radial: { Pmem: [8], … }, tangential: { … } }, only the ones that are not zero.
 */
export function maximumDeltas(regular, raised) {
  const family = (name) => Object.fromEntries(Object.entries(regular[name])
    .map(([key, values]) => [key, values.map((v, i) => raised[name][key][i] - v)])
    .filter(([, values]) => values.some((v) => v !== 0)));
  return { radial: family('radial'), tangential: family('tangential') };
}

/** A maximum curve this close to the regular one at its end has met it: no peak is lost past there (reading error about 2 % each). */
const MET = 0.07;
const LOAD_TEXT = Object.freeze({ P: 'P', M: 'the moments' });

/** The note on a result: what was raised, and which maximum curves stop short of this U while still above the regular one. */
export function maximumCurvesNote({ raised, outside }, U, fmt) {
  const what = raised.length
    ? ` Raised here: ${raised.map((r) => `${r.component} for ${LOAD_TEXT[r.load]} ${fmt(r.regular, 4)} → ${fmt(r.value, 4)} (${r.figures.join(', ')})`).join('; ')}.`
    : ' Nothing is raised here.';
  const cut = outside.filter((o) => o.above === null || o.above > MET);
  const not = cut.length
    ? ` Not covered: ${cut.length > 1 ? 'these maximum curves are' : 'this maximum curve is'} not drawn at U = ${fmt(U, 3)}, so the regular curve is used and a higher peak near the attachment is possible: ${cut.map((o) => `${o.figure} ${o.component}(max), U ${fmt(o.range[0], 2)}–${fmt(o.range[1], 2)}`).join('; ')}.`
    : '';
  return `${WRC_MAXIMUM_CURVES_TEXT}${what}${not}`;
}
