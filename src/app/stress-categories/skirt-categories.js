/**
 * The Skirt tab's FE in stress categories (roadmap 1.2): the sections linearised across the skirt's wall at its top and
 * half a wall below, thermal stress only, so all of it is Q. Pure; no DOM. MPa.
 */
import { stressCategories } from '../../core/stress-categories/index.js';

export function skirtCategories(result, S, SPS = null) {
  const sections = result.sections.slice(0, 2).map((s, i) => ({
    id: i ? 'half' : 'top', label: i ? 'Half a wall below' : 'The skirt\'s top',
    section: { t: result.geometry.Rso - result.geometry.Rsi, membraneIntensity: s.membraneIntensity, surfaceIntensity: s.membranePlusBending, membrane: [s.axial.membrane, s.hoop.membrane], bending: [s.axial.bending, s.hoop.bending] },
  }));
  return {
    ...stressCategories({ junction: 'SKIRT_THERMAL', sections, S, SPS }),
    axes: ['axial', 'hoop'],
    notes: ['The FE has the temperatures only: no weight, wind or pressure. The range is from the installation temperature to the hot state.'],
  };
}
/** The convergence item that judges the category: the larger of the two linearised intensities. */
export const skirtVerdictId = () => 'screen';
