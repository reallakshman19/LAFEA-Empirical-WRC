/**
 * Stress categories at a junction (roadmap 1.2): the sections' membrane and bending stress put in Pm, PL, Pb or Q by the
 * junction's Table 5.6 row and the load type, and held to S, 1.5·S and S_PS (ASME VIII-2 Part 5). Pure; no DOM. MPa.
 *
 * The limits, the same as the WRC 537 tab's code check (wrc-load-types.js; the check script holds the two together):
 *  - no load type:  Pm ≤ S,  PL ≤ 1.5·S,  PL + Pb + Q ≤ S_PS (or PL + Pb ≤ 1.5·S when load bending is set primary);
 *  - SUSTAINED:     Pm ≤ S,  PL ≤ 1.5·S,  PL + Pb ≤ 1.5·S;
 *  - OCCASIONAL:    the sustained limits times k;
 *  - OPERATING:     PL + Pb + Q ≤ S_PS.
 * Sustained and occasional loads count a mechanical load's bending as Pb, though the table's row calls it Q: the app's
 * own conservative rule, which the owner kept on 2026-12-22, and `rule` says so. With `bendingByRow` they follow the row instead:
 * Pm ≤ S and PL ≤ 1.5·S (× k if occasional), PL + Pb + Q ≤ S_PS, which k does not raise. The WRC 537 tab asks for that at a
 * pad's edge (the owner's choice of 2026-12-28), and nothing else does.
 * A thermal junction (membrane and bending both Q) has the range check alone: Q ≤ S_PS, whatever the load type.
 * S_PS is the user's value, else 3·S. The code takes the larger of 3·S and 2·Sy with conditions; Sy is not an input.
 */
import { JUNCTIONS } from './table-5-6.js';

export const LOAD_TYPES = Object.freeze(['', 'SUSTAINED', 'OCCASIONAL', 'OPERATING']);
const positive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const top = (sections, key) => sections.reduce((best, s) => (s.section[key] > best.section[key] ? s : best));
const short = (k) => String(Number(k.toFixed(3)));

/**
 * { junction (a JUNCTIONS key), sections: [{ id, label, section }], general: Pm or null, loadType, bendingClass 'Q' | 'PB'
 * (used with no load type), bendingByRow (sustained and occasional), k, S, SPS (blank: 3·S), needs: other inputs still missing, in words } →
 * { junction, rule, status 'CALCULATED' | 'INPUT_REQUIRED', missing, S, SPS, spsText, items, pass, worst }.
 * An item: { id, words, value, sectionId, surface, limit, limitText, ratio, pass }; without the inputs its limit is null.
 */
export function stressCategories({ junction, sections, general = null, loadType = '', bendingClass = 'Q', bendingByRow = false, k = 1, S = null, SPS = null, needs = [] }) {
  const j = JUNCTIONS[junction];
  if (!j) throw new RangeError(`Unknown junction ${junction}`);
  if (!LOAD_TYPES.includes(loadType)) throw new RangeError(`Unknown load type ${loadType}`);
  if (!Array.isArray(sections) || !sections.length) throw new RangeError('Categories need at least one section');
  const thermal = j.row.membrane === 'Q';
  const occasional = loadType === 'OCCASIONAL' && !thermal;
  const missing = [...needs];
  if (!positive(S) && !(thermal && positive(SPS))) missing.push('allowable stress S'); // a thermal junction has the range limit alone
  if (occasional && !(positive(k) && k >= 1)) missing.push('occasional factor k (1 or more)');
  const ready = missing.length === 0;
  const f = occasional ? k : 1;
  const fText = occasional && ready ? `${short(k)} × ` : '';
  const typed = positive(SPS);
  const sps = typed ? SPS : 3 * S;
  const spsText = typed ? 'S_PS' : '3 S';

  const item = (id, words, value, limit, limitText, at = null, surface = null) => ({
    id, words, value, sectionId: at, surface, limitText,
    limit: ready ? limit : null, ratio: ready ? value / limit : null, pass: ready ? value <= limit : null,
  });
  const membrane = top(sections, 'membraneIntensity');
  const total = top(sections, 'surfaceIntensity');
  const pm = () => (general === null ? [] : [item('PM', 'Pm', Math.abs(general), f * S, `${fText}S`)]);
  const pl = () => item('PL', 'PL', membrane.section.membraneIntensity, f * 1.5 * S, `${fText}1.5 S`, membrane.id);
  const surface = (id, words, limit, limitText) => item(id, words, total.section.surfaceIntensity, limit, limitText, total.id, total.section.surface);
  const primary = () => surface('PLPB', 'PL + Pb', f * 1.5 * S, `${fText}1.5 S`);
  const range = () => surface('PLPBQ', 'PL + Pb + Q', sps, spsText);

  let items;
  let rule;
  if (thermal) {
    items = [surface('Q', 'Q (membrane + bending)', sps, spsText)];
    rule = 'Membrane and bending are both secondary (Q), as the row has them.';
  } else if (bendingByRow && (loadType === 'SUSTAINED' || loadType === 'OCCASIONAL')) {
    items = [...pm(), pl(), range()];
    rule = `Bending is secondary (Q), as the row has it, for ${loadType === 'SUSTAINED' ? 'a sustained' : 'an occasional'} load too${loadType === 'OCCASIONAL' ? '; the factor k does not raise its limit' : ''}.`;
  } else if (loadType === 'SUSTAINED' || loadType === 'OCCASIONAL') {
    items = [...pm(), pl(), primary()];
    rule = `Bending is counted as primary (Pb) for ${loadType === 'SUSTAINED' ? 'a sustained' : 'an occasional'} load: the app's conservative rule, not the table's, which has it as Q.`;
  } else if (loadType === 'OPERATING') {
    items = [range()];
    rule = 'Bending is secondary (Q), as the row has it; an operating case is held to the range limit only.';
  } else if (bendingClass === 'PB') {
    items = [...pm(), pl(), primary()];
    rule = 'Bending is counted as primary (Pb), as set on the form, not as the table has it (Q).';
  } else {
    items = [...pm(), pl(), range()];
    rule = 'Bending is secondary (Q), as the row has it.';
  }
  return {
    junction: { id: junction, ...j }, rule, loadType, status: ready ? 'CALCULATED' : 'INPUT_REQUIRED', missing,
    S: positive(S) ? S : null, SPS: ready ? sps : null, spsText, items, sections,
    pass: ready ? items.every((i) => i.pass) : null,
    worst: ready ? items.reduce((a, b) => (b.ratio > a.ratio ? b : a)) : null,
  };
}
