/**
 * The shear stress on its own, against its own limit: an extra item of the code check, off by default, any shell.
 *
 * Not a WRC 537 rule: the bulletin gives the stresses and no limits. A common practice (a published walkthrough of the
 * WRC 537 hemisphere method compares the shear alone with 0.6·S to 0.8·S); the default here is 0.6·S, the strict end.
 *
 * The shear is the highest anywhere around the attachment, not only at the eight points. On a round attachment WRC 537
 * eqs. 19, 48 and 49 give V/(π·r0·T) times sin θ or cos θ, so the two shear forces peak a quarter turn apart and
 * together reach their resultant, √(V1² + V2²)/(π·r0·T), between the points. The eight points hold each force alone and
 * can be 1/√2 of that. Torsion, MT/(2π·r0²·T), is the same all round and adds to it on one side. On a square or
 * rectangular footprint each pair of faces carries one force, uniform (eqs. 20, 50 and 51), so the higher face governs.
 *
 * Reversing a load changes none of this, so the value is the same for every direction of the loads. Kn and Kb do not
 * apply to shear, and the pressure adds none.
 * The limit follows the load type (step E4): factor·S, k·factor·S for an occasional case. An operating case checks the
 * secondary range only, so it has no shear item. Pure functions, no DOM.
 */

export const WRC_SHEAR_CHECK = Object.freeze({
  OFF: 'Not checked on its own (default)',
  ON: 'Checked on its own',
});
export const DEFAULT_SHEAR_FACTOR = 0.6;
export const WRC_SHEAR_CHECK_HELP = 'Also compares the highest shear stress around the attachment, on its own, with a share of S. Not a WRC 537 rule but a common practice. '
  + 'The shear is always part of the stress intensity, whichever you choose. Load cases of type Operating check the secondary range only, so they have no shear check.';
export const WRC_SHEAR_FACTOR_HELP = 'The shear limit as a share of S: 0.6 is the strict end of the usual 0.6 to 0.8; blank uses 0.6. An occasional case multiplies it by k.';

export function shearCheckOn(input) { return input?.shearCheck === 'ON'; }

/** The shear limit as a share of S; blank is the default. NaN when it is not a number. */
export function shearFactor(input) {
  const v = input?.shearFactor;
  if (v === '' || v == null) return DEFAULT_SHEAR_FACTOR;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

/** A blocked-reason text when the check is on and its factor is not usable, else ''. */
export function shearFactorProblem(input) {
  if (!shearCheckOn(input) || !(Number(input?.allowableS) > 0)) return '';
  const f = shearFactor(input);
  return f > 0 && f <= 1 ? '' : 'The shear limit factor must be a number above 0 and at most 1.';
}

/**
 * The highest shear stress around the attachment, from a result's shear components (a cylinder's { Vc, Vl, Mt } or a
 * sphere's { V1, V2, MT }, eight values each): { value, atPoints }, `atPoints` the highest at the eight points.
 */
export function highestShear(shear, rectangular) {
  const peak = (values) => Math.max(...values.map(Math.abs));
  const [a, b, torsion] = (shear.Vc ? [shear.Vc, shear.Vl, shear.Mt] : [shear.V2, shear.V1, shear.MT]).map(peak);
  const direct = rectangular ? Math.max(a, b) : Math.hypot(a, b);
  const all = Object.values(shear);
  return { value: direct + torsion, atPoints: Math.max(...all[0].map((_, i) => Math.abs(all.reduce((s, v) => s + v[i], 0)))) };
}

const short = (n) => String(Number(n.toFixed(3)));

/** The code-check items of one location with the shear item added when it is asked for (and the case is not operating). */
export function withShearItem(items, { input, shear, rectangular, S, loadType, k }) {
  if (!shearCheckOn(input) || loadType === 'OPERATING') return items;
  const occasional = loadType === 'OCCASIONAL';
  const factor = shearFactor(input);
  const limit = (occasional ? k : 1) * factor * S;
  const { value, atPoints } = highestShear(shear, rectangular);
  return [...items, {
    id: 'SHEAR', label: 'τ, shear alone (highest around the attachment)', value, atPoints, location: '—', limit,
    limitText: `${occasional ? `${short(k)} × ` : ''}${short(factor)} S`, ratio: value / limit, pass: value <= limit,
  }];
}

/** The note when the peak lies between the eight points: both shear forces act on a round attachment. */
export function shearNote(codeCheck, stress) {
  const item = codeCheck?.items.find((i) => i.id === 'SHEAR');
  if (!item || !(item.value > item.atPoints * (1 + 1e-6))) return [];
  return [`Shear check: the two shear forces peak together between the eight points, at ${stress(item.value)}; the highest at the points is ${stress(item.atPoints)}. The check uses the higher value. `
    + 'A hand check that reads the eight points only gets the lower one.'];
}
