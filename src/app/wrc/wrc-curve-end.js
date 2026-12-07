/**
 * Step E5 (decision 20): what to do past the end of a WRC 537 curve.
 *
 * By default (REFUSE) a value past a curve's plotted range is not calculated, as before. With HOLD the curve
 * is read at its last plotted point instead, and every such read is listed:
 *  - cylinder: γ = Rm/T outside the tabulated rows (5 to 300) is read on the nearest end row, and β outside
 *    0.05–0.5 (round, or each term of a rectangular attachment) is read at 0.05 or 0.5. Only the curve value is
 *    held: the stress formula keeps the real β, Rm and T;
 *  - sphere or head: U past a chart curve's plotted range is read at that curve's own end.
 * Holding is extrapolation: engineering judgement, not a WRC rule, and it can understate the stress.
 * Limits that are not curves (the length rules, Tables 6–8 β1/β2 and γ, the nozzle chart grid on a sphere,
 * torsion on a rectangle) still refuse. Pure functions, no DOM.
 */
import {
  EMP1_WRC537_SPH_COMPONENTS, emp1Wrc537SphCurveRange, emp1Wrc537SphCurveValue, emp1Wrc537SphFigure,
} from '../../core/emp1/emp1-wrc537-spherical.js';

export const WRC_CURVE_END = Object.freeze({
  REFUSE: 'Refuse (default)',
  HOLD: 'Hold at last point',
});

export const WRC_CURVE_END_TEXT = 'Past the end of a WRC 537 curve: read at its last plotted point. This is extrapolation, '
  + 'engineering judgement and not a WRC rule; the stress can be understated. Use for screening only.';

export const WRC_CURVE_END_HELP = 'Refuse (the default): a value past the plotted range of a curve is not calculated. '
  + 'Hold: the curve is read at its last plotted point instead (cylinder: γ 5–300 and β 0.05–0.5; sphere or head: the U range of each chart curve). '
  + 'Only the curve value is held; the stress formula keeps the real sizes. This is extrapolation and can understate the stress; every held read is listed with the result.';

export function curveEndMode(input) { return input?.curveEnd === 'HOLD' ? 'HOLD' : 'REFUSE'; }

/** `value` held within [low, high]. */
export function holdWithin(value, [low, high]) { return Math.min(high, Math.max(low, value)); }

/**
 * Sphere curve values as readEmp1Wrc537SphOrdinates gives them, with each curve read at U held within its own
 * plotted range. Returns { ordinates, provenance, held }: `held` lists each curve read at its end,
 * [{ figure, component, U, range, heldAt }].
 */
export function readSphOrdinatesHeld(selection, U, loads) {
  const ordinates = {};
  const provenance = [];
  const held = [];
  for (const load of ['P', 'M']) {
    ordinates[load] = {};
    for (const component of EMP1_WRC537_SPH_COMPONENTS) {
      if (!loads[load]) { ordinates[load][component] = null; continue; }
      let value = 0;
      const parts = selection.terms.map((term) => {
        const figure = emp1Wrc537SphFigure(term, load);
        const range = emp1Wrc537SphCurveRange(figure, component);
        const at = holdWithin(U, range);
        if (at !== U) held.push({ figure, component, U, range: [...range], heldAt: at });
        const y = emp1Wrc537SphCurveValue(figure, component, at);
        value += term.weight * y;
        return { figure, weight: term.weight, value: y, ...(at !== U ? { heldAt: at } : {}) };
      });
      ordinates[load][component] = value;
      provenance.push({ load, component, value, parts });
    }
  }
  return { ordinates, provenance, held };
}

/**
 * The plain-language lines for the held reads of one result. `held` entries:
 *  - { quantity: 'γ' | 'β', name, value, heldAt, range, curves } (cylinder; `curves` says which curves);
 *  - { figure, component, U, range, heldAt } (sphere).
 */
export function heldWarnings(held, fmt) {
  if (!held?.length) return [];
  const tail = ' This is extrapolation (engineering judgement, not a WRC rule); the stress can be understated.';
  const out = [];
  for (const h of held.filter((x) => x.quantity)) {
    const side = h.value < h.range[0] ? 'below' : 'above';
    const digits = h.quantity === 'γ' ? 1 : 3;
    out.push(`Held at the curve end: ${h.name} = ${fmt(h.value, digits)} is ${side} the plotted range ${fmt(h.range[0], digits === 1 ? 0 : 2)}–${fmt(h.range[1], digits === 1 ? 0 : 2)}, `
      + `so ${h.curves} was read at ${h.quantity} = ${fmt(h.heldAt, digits === 1 ? 0 : 2)}, the last plotted point.${tail}`);
  }
  const sphere = held.filter((x) => x.figure);
  if (sphere.length) {
    const list = [...new Set(sphere.map((h) => `${h.figure} ${h.component} (U ${fmt(h.range[0], 2)}–${fmt(h.range[1], 2)}, read at ${fmt(h.heldAt, 2)})`))];
    out.push(`Held at the curve end: U = ${fmt(sphere[0].U, 3)} is outside the plotted range of ${list.length} curve${list.length > 1 ? 's' : ''}, `
      + `each read at its last plotted point: ${list.join('; ')}.${tail}`);
  }
  return out;
}
