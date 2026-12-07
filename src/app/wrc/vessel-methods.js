/**
 * Roadmap stage B, step B2: which method checks each attachment, and why (empirical track).
 *
 * Read from the calculator's own results, never decided separately:
 * - WRC 537 round (Table 5 curves) for a nozzle or trunnion, or WRC 537 rectangular (§4.2.2, Tables 6–8) for a
 *   lug, when every load case is calculated; with how γ was read (the γ = 5 row, a tabulated row, or
 *   interpolated), β, and whether a pad is checked at two locations;
 * - FE only, when WRC 537 refuses a lug only for limits the shell FE model does not have (torsion, the
 *   footprint ratio, γ below 15 with Mc or ML, a term β): the calculator's FE-only route (wrcFeReference);
 * - not calculated, with the calculator's first reason, otherwise.
 * The FE model is not run here: "FE only" says the shell FE run in the form is the way to a result.
 */
import { WRC_FE_MODE, WRC_SHELL_TYPES, deriveWrcGeometry, fmt, hasPad, isRectangular, isTrunnion, wrcFeReference } from './wrc-calc.js';
import { feOnlyReasonText } from './fe-contour.js';

export const METHOD_LABEL = Object.freeze({
  WRC_ROUND: 'WRC 537 round',
  WRC_RECT: 'WRC 537 rectangular',
  WRC_SPHERE: 'WRC 537 sphere',
  FE_ONLY: 'FE only',
  NOT_CALCULATED: 'Not calculated',
});

const TIER_WORD = Object.freeze({ SOURCE_QUALIFIED: 'source-qualified row', TABULATED_ROW: 'tabulated row', INTERPOLATED: 'interpolated, judgement' });
const HELD_WORD = 'a curve held at its end, judgement';

/**
 * The method for one attachment: `c` its case, `batch` its calculateWrc537Cases result.
 * Returns { kind, label, tone: 'ok' | 'warn' | 'fe' | 'bad', short, reason }: `short` fits a table cell,
 * `reason` is a sentence.
 */
export function attachmentMethod(c, batch) {
  const rect = isRectangular(c);
  const noun = isTrunnion(c) ? 'trunnion' : rect ? 'lug' : 'nozzle';
  const refused = batch.cases.filter((x) => !x.result.ok);
  const okCases = batch.cases.filter((x) => x.result.ok);
  if (refused.length) {
    const refs = refused.map((x) => ({ name: x.name, ref: wrcFeReference({ ...c, loads: x.result.input?.loads ?? {} }) }));
    if (refs.every((r) => r.ref.feMode === WRC_FE_MODE.FE_ONLY)) {
      const why = feOnlyReasonText(refs.flatMap((r) => r.ref.reasons));
      const some = okCases.length ? `${refused.length} of ${batch.cases.length} load cases` : 'this lug';
      return {
        kind: 'FE_ONLY', label: okCases.length ? `${METHOD_LABEL.WRC_RECT} / FE only` : METHOD_LABEL.FE_ONLY, tone: 'fe',
        short: why,
        reason: `WRC 537 has no result for ${some} (${why}). The shell FE model in the form can still solve ${okCases.length ? 'those cases' : 'it'}: FE only, with no WRC 537 value to compare.`,
      };
    }
    const first = refused.find((x) => refs.find((r) => r.name === x.name).ref.feMode !== WRC_FE_MODE.FE_ONLY) ?? refused[0];
    const text = first.result.reasons[0]?.text ?? 'see the results';
    return {
      kind: 'NOT_CALCULATED', label: METHOD_LABEL.NOT_CALCULATED, tone: 'bad', short: text,
      reason: `${refused.length === batch.cases.length ? `This ${noun} is not calculated` : `${refused.length} of ${batch.cases.length} load cases are not calculated`}: ${text}`,
    };
  }
  const g = deriveWrcGeometry(c);
  const tier = okCases[0]?.result.tier;
  // Step E5: a case read at a curve end is named, and the method is marked judgement.
  const heldAny = okCases.some((x) => x.result.tier === 'HELD');
  if (g.sphere) return sphereMethod(c, g, okCases, noun, heldAny);
  const parts = [`γ ${fmt(g.gamma, 1)} (${TIER_WORD[tier] ?? 'tabulated row'})`, rect ? `β1/β2 ${fmt(g.ratio, 2)}` : `β ${fmt(g.beta, 3)}`];
  if (heldAny) parts.push(HELD_WORD);
  const padded = hasPad(c) && okCases[0]?.result.padded;
  if (padded) parts.push('pad: 2 locations');
  const where = rect
    ? 'WRC 537 §4.2.2: each term with its own β (equations 28–30, Tables 6–8) on the Table 5 curves'
    : `WRC 537 Table 5 curves${isTrunnion(c) ? ', as a round attachment of the trunnion\'s outside diameter' : ''}`;
  return {
    kind: rect ? 'WRC_RECT' : 'WRC_ROUND', label: rect ? METHOD_LABEL.WRC_RECT : METHOD_LABEL.WRC_ROUND,
    tone: tier === 'INTERPOLATED' || heldAny ? 'warn' : 'ok',
    short: parts.join(', '),
    reason: `${noun[0].toUpperCase()}${noun.slice(1)}: ${where}. ${parts.join('; ')}.${padded ? ' Checked at the attachment (shell + pad) and at the pad edge, as WRC 537 has no pad rule.' : ''}`,
  };
}

/** Step E1: an attachment on a sphere or head, WRC 537 section 3. */
function sphereMethod(c, g, okCases, noun, heldAny = false) {
  const location = okCases[0]?.result.locations[0]?.result;
  const selection = location?.selection;
  const charts = selection?.kind === 'RIGID' ? 'rigid charts SR-2, SR-3'
    : selection?.kind === 'EXACT' ? `charts SP-${selection.terms[0].number}, SM-${selection.terms[0].number}`
      : 'between nozzle charts (interpolated, judgement)';
  const parts = [`U ${fmt(g.U, 3)}`];
  if (g.kind === 'HOLLOW' && !g.rectangular) parts.push(`γ ${fmt(g.nozzleGamma, 1)}, τ ${fmt(g.nozzleTau, 2)}`);
  parts.push(charts);
  if (heldAny) parts.push(HELD_WORD);
  const padded = hasPad(c) && okCases[0]?.result.padded;
  if (padded) parts.push('pad: 2 locations');
  return {
    kind: 'WRC_SPHERE', label: METHOD_LABEL.WRC_SPHERE, tone: selection?.kind === 'INTERPOLATED' || heldAny ? 'warn' : 'ok',
    short: parts.join(', '),
    reason: `${noun[0].toUpperCase()}${noun.slice(1)} on a ${(WRC_SHELL_TYPES[c.shellType] ?? 'sphere').toLowerCase()}: WRC 537 section 3. ${parts.join('; ')}.${padded ? ' Checked at the attachment (shell + pad) and at the pad edge (rigid charts), as WRC 537 has no pad rule.' : ''}`,
  };
}
