/**
 * The Bare pipe tab's FE numbers over its meshes, judged (roadmap 1.1). The bearing is an even pressure on a patch, so
 * shell theory gives a finite stress everywhere (the tab's series): a growing value is "not converged", not singular.
 * Pure.
 */
import { judgedItem, meshesOf } from './series.js';

export function barePipeConvergence(results) {
  const { sizes, ...run } = meshesOf(results.map((r) => r.mesh.unknowns));
  const quantity = 'WELD_STRUCTURAL_STRESS';
  const of = (id, name, read) => judgedItem(sizes, { id, name, values: results.map(read), quantity });
  return {
    ...run,
    items: [
      of('peak', 'Highest stress intensity', (r) => r.peak.intensity),
      ...(results.some((r) => r.peakBeyondPad) ? [of('beyond-pad', 'Highest beyond the pad', (r) => r.peakBeyondPad?.intensity)] : []),
      of('out-h', 'At the centre, outside, round', (r) => r.centre.out.h),
      of('out-x', 'At the centre, outside, along', (r) => r.centre.out.x),
      of('in-h', 'At the centre, inside, round', (r) => r.centre.in.h),
      of('in-x', 'At the centre, inside, along', (r) => r.centre.in.x),
      judgedItem(sizes, { id: 'deflection', name: 'Deflection under the bearing', unit: 'mm', digits: 4, values: results.map((r) => r.centre.inwardDeflection), quantity: 'SELECTED_DISPLACEMENT' }),
    ],
  };
}
