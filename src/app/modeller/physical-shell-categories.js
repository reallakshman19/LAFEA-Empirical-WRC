/**
 * The local shell FE's host stress in stress categories (roadmap 2.3), as nozzle-categories.js has them for the WRC 537
 * tab's FE: the four sections at the attachment's edge, with the pressure's thin-shell membrane stress added, as the FE
 * carries the loads only. Judged by the three meshes, and by the same mesh with the host's ends twice as far away: both
 * have to settle, by the app's one limit on a change, before a result is confirmed. Pure; no DOM. MPa.
 */
import { stressCategories, withMembrane } from '../../core/stress-categories/index.js';
import { loadTypeOf, occasionalFactor } from '../wrc/wrc-load-types.js';
import { wrcPressureStress } from '../wrc/wrc-pressure.js';
import { limitsAsCase } from './fe-limits.js';
import { membraneItem, surfaceItem } from './physical-shell-sections.js';

const blank = (v) => (v === '' ? null : v);

/** plan: { host, intent, settings }. → { categories } or { reason } where the app has no sourced pressure stress for the host. */
export function localShellCategories({ host, intent, settings }, sections) {
  const { pressure } = settings;
  if (pressure > 0 && host.path.kind !== 'line-path') return { reason: 'Not held to an allowable stress: the app has no sourced pressure stress for an elbow, and this FE carries the external loads only. Without internal pressure it is held to the limits.' };
  const Rm = (host.section.outer + host.section.inner) / 2;
  const p = wrcPressureStress({ pressure, Rm, T: host.section.outer - host.section.inner });
  const limits = limitsAsCase(settings.limits);
  return { categories: {
    ...stressCategories({
      junction: intent === 'penetrating' ? 'NOZZLE_SHELL' : 'WELDED_ATTACHMENT',
      sections: sections.map((s) => ({ ...s, section: withMembrane(s.section, [p.circumferential, p.longitudinal, 0]) })),
      general: p.circumferential,
      loadType: loadTypeOf(limits),
      k: occasionalFactor(limits),
      S: blank(limits.allowableS),
      SPS: blank(limits.allowableSps),
    }),
    axes: ['around', 'along'],
    notes: [
      pressure
        ? `Pressure adds its thin-shell membrane stress p·Rm/T around and p·Rm/2T along${intent === 'penetrating' ? '; the extra pressure stress at the edge of the opening is not included' : ''}.`
        : 'No internal pressure was entered, so Pm is zero and the sections carry the loads only.',
      ...(pressure && settings.thrustBasis === 'excluded' ? ['The typed loads leave out the pressure thrust on the attachment: assess it separately.'] : []),
      'The attachment\'s own wall is not classified.',
    ],
  } };
}

/** The convergence item behind a category's FE number. */
export const localVerdictId = (item) => (item.id === 'PM' ? null : item.id === 'PL' ? membraneItem(item.sectionId) : surfaceItem(item.sectionId, item.surface));
const pc = (x) => `${x < 0 ? '−' : '+'}${(100 * Math.abs(x)).toFixed(1)} %`;

/**
 * Each category's verdict: the mesh's, and where that passes, the ends'. further: the same mesh's sections with the
 * ends twice as far, or null; furtherError: why there are none. → { verdictOf, moved: [{ words, value, further, change, ok }] }.
 */
export function localVerdicts(plan, categories, { convergence, further, furtherError }) {
  const items = categories.items.filter((i) => i.sectionId);
  const again = further && localShellCategories(plan, further).categories;
  const judged = (item) => convergence?.items.find((i) => i.id === localVerdictId(item))?.judged;
  const moved = again ? items.map((item) => {
    const value = again.items.find((i) => i.id === item.id).value;
    const change = (value - item.value) / item.value;
    return { id: item.id, words: item.words, value: item.value, further: value, change, ok: Math.abs(change) <= judged(item)?.limit };
  }) : [];
  return {
    moved,
    verdictOf(item) {
      const mesh = judged(item);
      if (mesh?.verdict !== 'PASS') return mesh;
      if (!again) return { verdict: 'NOT_JUDGED', word: 'Ends not checked', reason: `The mesh has converged, but the distance to the clamped ends was not checked: ${furtherError ?? 'it was not solved'}` };
      const m = moved.find((x) => x.id === item.id);
      return m.ok ? mesh : { verdict: 'NOT_CONVERGED', word: 'Moves with the ends', reason: `The mesh has converged, but with the host's clamped ends twice as far away the number changes by ${pc(m.change)}, over the ${(100 * mesh.limit).toFixed(0)} % limit used for the meshes.` };
    },
  };
}
