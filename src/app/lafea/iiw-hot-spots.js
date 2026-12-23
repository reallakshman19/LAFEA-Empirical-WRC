/**
 * Extracts IIW structural hot-spot surface stress tensors (0.4·T and 1.0·T linear extrapolation,
 * IIW-2259-15 §2.2.3.4 Eq. 2.7: σ_hs = 1.67·σ(0.4T) − 0.67·σ(1.0T)) from solved nozzle and lug
 * ring-patch shell meshes, without altering existing WRC 537 edge-extrapolated `rows`. Pure: no DOM.
 */

const LOCATIONS = ['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl'];

function sampleAtDistance(samples, targetDist) {
  if (samples.length < 2) return null;
  const maxDist = samples[samples.length - 1].dist;
  if (targetDist > maxDist + 1e-6) return null;
  let i0 = 0;
  if (targetDist > samples[0].dist) {
    while (i0 + 1 < samples.length - 1 && samples[i0 + 1].dist < targetDist) i0 += 1;
  }
  const a = samples[i0];
  const b = samples[i0 + 1];
  const span = b.dist - a.dist;
  const t = Math.abs(span) > 1e-12 ? (targetDist - a.dist) / span : 0;
  return {
    circ: a.circ + t * (b.circ - a.circ),
    long: a.long + t * (b.long - a.long),
    shear: a.shear + t * (b.shear - a.shear),
  };
}

/**
 * Extract 8 IIW hot spots (`Au..Dl`) along weld-normal axes `{ label, columns, distFn }` at 0.4·T and 1.0·T.
 */
export function extractRingIiwHotSpots({ axes, mesh, frames, byElement, positions, elementNodes, thickness, ops }) {
  const { averageSurfaceStress, inPlane, project, shearProject } = ops;
  const { R, xc, ringIds } = mesh;
  const rings = ringIds.length - 1;
  const d04 = 0.4 * thickness;
  const d10 = 1.0 * thickness;
  const out = {};

  for (const { label, columns, distFn } of axes) {
    const alongAxis = label === 'A' || label === 'B';
    for (const [suffix, surface] of [['u', 'TOP'], ['l', 'BOTTOM']]) {
      const samples = [];
      for (let k = 0; k < rings; k += 1) {
        const ids = columns.flatMap((c) => ['a', 'b'].map((side) => `RQ${k}-${c}${side}`));
        let circ = 0;
        let long = 0;
        let shear = 0;
        let dist = 0;
        for (const id of ids) {
          const res = byElement.get(id);
          const ev = frames.get(id);
          const nids = elementNodes.get(id);
          const centroid = [0, 1, 2].map((ax) => nids.reduce((t, nid) => t + positions.get(nid)[ax], 0) / 3);
          const theta = Math.atan2(centroid[1], centroid[2]);
          const circDir = [0, Math.cos(theta), -Math.sin(theta)];
          const longDir = [1, 0, 0];
          const stress = averageSurfaceStress(res, surface);
          const [ca, cb] = inPlane(circDir, ev.localFrame);
          const [la, lb] = inPlane(longDir, ev.localFrame);
          circ += project(stress, ca, cb);
          long += project(stress, la, lb);
          shear += shearProject(stress, la, lb, ca, cb);
          dist += distFn(R * theta, centroid[0] - xc);
        }
        samples.push({ dist: dist / ids.length, circ: circ / ids.length, long: long / ids.length, shear: shear / ids.length });
      }
      const v04 = sampleAtDistance(samples, d04);
      const v10 = sampleAtDistance(samples, d10);
      if (!v04 || !v10) {
        out[`${label}${suffix}`] = {
          location: `${label}${suffix}`,
          axis: alongAxis ? 'along' : 'around',
          surface: suffix === 'u' ? 'outside' : 'inside',
          readable: false,
          reason: `1.0·T (${d10.toFixed(1)} mm) lies past the patch edge (${(samples.at(-1)?.dist ?? 0).toFixed(1)} mm).`,
          perp: null,
          para: null,
          shear: null,
          circumferential: null,
          longitudinal: null,
        };
        continue;
      }
      const ex = (k) => 1.67 * v04[k] - 0.67 * v10[k];
      const circumferential = ex('circ');
      const longitudinal = ex('long');
      const shear = ex('shear');
      out[`${label}${suffix}`] = {
        location: `${label}${suffix}`,
        axis: alongAxis ? 'along' : 'around',
        surface: suffix === 'u' ? 'outside' : 'inside',
        readable: true,
        // At A/B (longitudinal axis), weld toe runs circumferentially so normal to weld toe is longitudinal.
        // At C/D (circumferential axis), weld toe runs longitudinally so normal to weld toe is circumferential.
        perp: alongAxis ? longitudinal : circumferential,
        para: alongAxis ? circumferential : longitudinal,
        shear,
        circumferential,
        longitudinal,
      };
    }
  }
  return LOCATIONS.map((loc) => out[loc]);
}
