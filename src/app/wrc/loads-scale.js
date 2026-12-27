/**
 * Multiply loads by one number: for the selected load case, every case of the selected attachment, or every case of every
 * attachment. "All loads up by 20 %" is then one number and one press instead of six boxes a case. The panel applies the
 * planned vessel as one step, so one undo takes it back.
 *
 * It multiplies the numbers typed and nothing else: a case entered in global axes keeps those, and its WRC loads follow; a
 * blank load stays blank, so it is still asked for. The pressure, the load types and the units are not touched. Pure: no DOM.
 */
import { withGlobalLoads } from './vessel-axes.js';
import { roundSig } from './wrc-units.js';

export const SCALE_SCOPES = Object.freeze({ CASE: 'This load case', ATTACHMENT: 'Every case of this attachment', VESSEL: 'Every case of every attachment' });

/** Which load cases `scope` takes: [[attachment index, case index], …], the active attachment and case being the selected ones. */
function targets(vessel, scope) {
  const all = (i) => vessel.attachments[i].loadCases.map((_, j) => [i, j]);
  if (scope === 'VESSEL') return vessel.attachments.flatMap((_, i) => all(i));
  if (scope === 'ATTACHMENT') return all(vessel.active);
  return [[vessel.active, vessel.attachments[vessel.active].activeCase]];
}

/**
 * { problem } when there is nothing to do, or { vessel, count, blank, text }: the vessel after it, the number of cases changed,
 * the number of blank loads left blank, and one sentence. The vessel given is not changed. A factor of 0 is refused: it would wipe the loads.
 */
export function scaleLoads(vessel, factor, scope = 'CASE') {
  const text = String(factor ?? '').trim();
  const k = Number(text);
  if (text === '' || !Number.isFinite(k)) return { problem: 'Enter the number to multiply by, for example 1.2 for 20 % more.' };
  if (k === 0) return { problem: 'Multiplying by 0 would wipe the loads. Type 0 in the load boxes if you mean that.' };
  if (k === 1) return { problem: 'Multiplying by 1 changes nothing.' };
  if (!Object.hasOwn(SCALE_SCOPES, scope)) return { problem: 'Choose which load cases to multiply.' };
  const next = JSON.parse(JSON.stringify(vessel));
  let blank = 0;
  let changed = 0;
  const cases = targets(next, scope);
  for (const [i, j] of cases) {
    const lc = next.attachments[i].loadCases[j];
    const own = lc.global ?? lc.loads;
    for (const [key, value] of Object.entries(own)) {
      if (value === '') { blank += 1; continue; }
      // 12 figures: −18 × 1.2 is kept as −21.6, not −21.599999999999998.
      const scaled = roundSig(Number(value) * k, 12);
      if (scaled !== value) changed += 1;
      own[key] = scaled || 0;
    }
  }
  if (!changed) return { problem: 'Every load there is blank or 0, so there is nothing to multiply.' };
  // Loads entered in global axes: their WRC loads follow at once, for the attachments not selected too.
  next.attachments = next.attachments.map((a) => ({ ...a, loadCases: withGlobalLoads({ ...next.shell, ...a }).loadCases }));
  const name = (i) => next.attachments[i].attachmentName;
  const where = scope === 'CASE' ? `${name(cases[0][0])}, ${next.attachments[cases[0][0]].loadCases[cases[0][1]].name}`
    : scope === 'ATTACHMENT' ? `${cases.length} load case${cases.length > 1 ? 's' : ''} of ${name(vessel.active)}`
      : `${cases.length} load case${cases.length > 1 ? 's' : ''} on ${next.attachments.map((a) => a.attachmentName).join(', ')}`;
  return {
    vessel: next, count: cases.length, blank,
    text: `Loads multiplied by ${k}: ${where}.${k < 0 ? ' Every sign is reversed.' : ''}${blank ? ` ${blank} blank load${blank > 1 ? 's' : ''} left blank.` : ''}`,
  };
}
