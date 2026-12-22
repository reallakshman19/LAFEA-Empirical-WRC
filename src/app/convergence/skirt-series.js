/**
 * The Skirt tab's FE numbers over its meshes, judged (roadmap 1.1): temperatures and the growth as displacements,
 * the stresses linearised across the wall as section stresses, the highest values as peaks that sit at the ring's
 * sharp corners. Pure.
 */
import { judgedItem, meshesOf } from './series.js';

export function skirtConvergence(results) {
  const { sizes, ...run } = meshesOf(results.map((r) => r.elements), 'elements');
  const heat = (id, name, unit, digits, read) => judgedItem(sizes, { id, name, unit, digits, values: results.map(read), quantity: 'SELECTED_DISPLACEMENT' });
  const section = (id, name, read) => judgedItem(sizes, { id, name, values: results.map(read), quantity: 'SCL_MEMBRANE_PLUS_BENDING_STRESS' });
  const peak = (id, name, kind, read) => judgedItem(sizes, { id, name, values: results.map(read), quantity: 'WELD_STRUCTURAL_STRESS', kind });
  return {
    ...run,
    items: [
      heat('top-c', 'Skirt\'s top, mid-wall', '°C', 1, (r) => r.skirtTopC),
      heat('F', 'F', '', 4, (r) => r.F),
      heat('mean-c', 'Average temperature T\'', '°C', 2, (r) => r.meanC),
      heat('growth', 'Growth of the skirt', 'mm', 4, (r) => r.growthMm),
      section('top-bending', 'Axial bending at the skirt\'s top', (r) => r.sections[0].axial.bending),
      section('half', 'Membrane + bending, half a wall below', (r) => r.sections[1].membranePlusBending),
      section('screen', 'The larger linearised intensity (range screen)', (r) => Math.max(r.sections[0].membranePlusBending, r.sections[1].membranePlusBending)),
      peak('peak-skirt', 'Highest in the skirt', 'CORNER', (r) => r.peak.skirt),
      peak('peak-shell', 'Highest in the shell', 'PEAK', (r) => r.peak.shell),
      peak('peak-ring', 'Highest in the ring', 'PEAK', (r) => r.peak.ring),
      peak('peak-head', 'Highest in the head', 'PEAK', (r) => r.peak.head),
    ],
  };
}
