/**
 * Vessel skirt: what the FE's run button waits for (skirt-panel.js). Pure: no DOM.
 */
import { inputRequiredText } from '../ui-kit/fields.js';
import { feMissingInputs, feSkirtInput } from './skirt-case.js';
import { skirtFeSpec } from './skirt-fe.js';

/** The blank inputs by name, or what stops the FE or the hand check (`hand`: runSkirtCase of the same case), as sentences; [] when it can run. */
export function skirtFeWaitsFor(c, hand) {
  const missing = feMissingInputs(c);
  if (missing.length) return [inputRequiredText(missing)];
  try { skirtFeSpec(feSkirtInput(c)); } catch (error) { return [error.message]; }
  return hand.ok ? [] : hand.reasons;
}
