/**
 * The nozzle, trunnion and lug FE of the WRC 537 tab in stress categories (roadmap 1.2): the eight points paired into
 * four sections of the shell at the attachment's edge (A and B along the shell, C and D around it), with the pressure's
 * thin-shell membrane stress added, as the FE carries the loads only. Pure; no DOM. Stresses in MPa.
 */
import { sectionFromSurfaces, stressCategories, withMembrane } from '../../core/stress-categories/index.js';
import { isRectangular, isTrunnion } from '../wrc/wrc-calc.js';
import { loadTypeOf, occasionalFactor, padEdgeByTable } from '../wrc/wrc-load-types.js';
import { wrcPressureStress } from '../wrc/wrc-pressure.js';

export const NOZZLE_SECTIONS = Object.freeze(['A', 'B', 'C', 'D']);
const value = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

/** The four shell sections of an FE result, the loads only. The points' shear changes sign between A/B and C/D (WRC 537's convention), which no stress intensity sees. */
export function nozzleSections(result) {
  const row = new Map(result.rows.map((r) => [r.location, r]));
  const stress = (r) => [r.feCircumferential, r.feLongitudinal, r.feShear];
  return NOZZLE_SECTIONS.map((id) => ({
    id, label: `${id} (${id === 'A' || id === 'B' ? 'along the shell' : 'around the shell'})`,
    section: sectionFromSurfaces({ outside: stress(row.get(`${id}u`)), inside: stress(row.get(`${id}l`)), t: result.geometry.thickness }),
  }));
}

/** input: the WRC 537 tab's case with this load case's loadType; reference and result: the FE run's (wrcFeReference, crossCheckWrc537). */
export function nozzleCategories({ input, reference, result }) {
  const { meanRadius: Rm, thickness: T } = result.geometry;
  const pressure = value(input.designPressure) || 0;
  const p = wrcPressureStress({ pressure, Rm, T });
  const junction = reference.feLocation?.id === 'PAD_EDGE' ? 'PAD_EDGE' : isTrunnion(input) || isRectangular(input) ? 'WELDED_ATTACHMENT' : 'NOZZLE_SHELL';
  return {
    ...stressCategories({
      junction,
      sections: nozzleSections(result).map((s) => ({ ...s, section: withMembrane(s.section, [p.circumferential, p.longitudinal, 0]) })),
      general: p.circumferential,
      loadType: loadTypeOf(input),
      bendingClass: input.bendingClass === 'PB' ? 'PB' : 'Q',
      bendingByRow: junction === 'PAD_EDGE' && padEdgeByTable(input),
      k: occasionalFactor(input),
      S: value(input.allowableS),
      SPS: value(input.allowableSps),
    }),
    pressure: { value: pressure, circumferential: p.circumferential, longitudinal: p.longitudinal },
    axes: ['around', 'along'],
    notes: [
      pressure
        ? 'Pressure adds its thin-shell membrane stress p·Rm/T around and p·Rm/2T along; the extra pressure stress at the edge of an opening is not included.'
        : 'No design pressure was entered, so Pm is zero and the sections carry the loads only.',
      ...(junction === 'NOZZLE_SHELL' ? ['The nozzle neck is not classified: the shell FE models the nozzle as a near-rigid plug, so it has no neck wall.'] : []),
      ...(result.rectangular ? ['The sections are at the middle of the footprint\'s edges; its corners are not classified, as the stress there grows with the mesh.'] : []),
    ],
  };
}

/** The convergence item that judges a category's FE number: the section's membrane, or the point on the surface that governs. */
export const nozzleVerdictId = (item) => (item.id === 'PM' ? null : item.id === 'PL' ? `membrane-${item.sectionId}` : `point-${item.sectionId}${item.surface === 'outside' ? 'u' : 'l'}`);
