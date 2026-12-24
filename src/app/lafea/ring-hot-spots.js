/**
 * The IIW structural hot spots of the nozzle and lug shell FE (roadmap 3.2, docs/FATIGUE.md section 7), read from the
 * element rings round the attachment that the WRC 537 comparison reads too. Beside that comparison, never in it: the 8
 * WRC points stay the first two rings carried to the edge. Pure.
 *
 * On each axis line the surface stress is known at the rings' centres. It is read at 0.4·T and 1.0·T from the
 * attachment's edge, in a straight line between the two nearest rings, and carried to the edge: 1.67·σ(0.4T) − 0.67·σ(1.0T).
 * Where the first ring's centre is already past 0.4·T, the line through the first two rings is carried in to it;
 * `coarse` says so.
 */
export const HOT_SPOT_POINTS = Object.freeze({ near: 0.4, far: 1.0 });

/** The value at distance d on the line through the two samples about it (the first two, or the last two, beyond the ends). */
export function sampleAt(samples, d, key) {
  let i = 0;
  while (i < samples.length - 2 && samples[i + 1].d < d) i += 1;
  const [a, b] = [samples[i], samples[i + 1]];
  return a[key] + ((d - a.d) / (b.d - a.d)) * (b[key] - a[key]);
}

/**
 * samplesOf(label, surface): the rings' [{ d, circ, long, shear }] from the edge outwards, for an axis line A to D on the
 * 'TOP' or 'BOTTOM' surface. Returns the 8 hot spots { location, across, along, shear, coarse }, or readable: false where
 * 1.0·T lies past the rings. Across the toe is along the shell at A and B, round it at C and D.
 */
export function ringHotSpots(samplesOf, thickness) {
  const near = HOT_SPOT_POINTS.near * thickness;
  const far = HOT_SPOT_POINTS.far * thickness;
  return ['A', 'B', 'C', 'D'].flatMap((label) => [['u', 'TOP'], ['l', 'BOTTOM']].map(([suffix, surface]) => {
    const samples = samplesOf(label, surface);
    const location = `${label}${suffix}`;
    if (samples.length < 2 || far > samples.at(-1).d) return { location, readable: false, across: null, along: null, shear: null, coarse: false };
    const hot = (key) => 1.67 * sampleAt(samples, near, key) - 0.67 * sampleAt(samples, far, key);
    const [circ, long, shear] = ['circ', 'long', 'shear'].map(hot);
    const onAxis = label === 'A' || label === 'B';
    return { location, readable: true, across: onAxis ? long : circ, along: onAxis ? circ : long, shear, coarse: samples[0].d > near };
  }));
}
