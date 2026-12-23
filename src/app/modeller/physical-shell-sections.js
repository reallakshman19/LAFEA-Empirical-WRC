/**
 * Roadmap 2.3: the local shell FE's stress in the host at the attachment's edge, at four sections: two along the host
 * and two around it, named by where they lie and not by WRC 537's letters, which also depend on the load's sign rule.
 * Read as the WRC 537 tab's FE reads its eight points (lafea/nozzle-shell.js, wrcPoints): the mean of the four
 * triangles in the two ring-quads that share the axis line, in the first and the second ring, carried on in a straight
 * line to the edge. A shell's stress is linear through its wall, so the two surfaces give the membrane and the bending.
 * With them, the judging of the three meshes by the app's one convergence rule. Runs in the Web Worker. Pure.
 */
import { averageSurfaceStress, dot, inPlane, project, shearProject } from '../lafea/nozzle-shell.js';
import { planeIntensity, sectionFromSurfaces } from '../../core/stress-categories/index.js';
import { judgedItem, meshesOf } from '../convergence/series.js';

/** The angle of each section in the host's surface, from the direction of its axis (surfaceFrame: tangent, then transverse). */
export const SECTIONS = Object.freeze([
  Object.freeze({ id: 'end', label: 'Toward the host\'s end', angle: 0 }),
  Object.freeze({ id: 'side+', label: 'Side, + transverse', angle: Math.PI / 2 }),
  Object.freeze({ id: 'start', label: 'Toward the host\'s start', angle: Math.PI }),
  Object.freeze({ id: 'side-', label: 'Side, − transverse', angle: -Math.PI / 2 }),
]);

const mean = (rows) => rows[0].map((_, i) => rows.reduce((t, row) => t + row[i], 0) / rows.length);

/** mesh: preparePhysicalShell's; recovered and elements: the solver's stress and element frames. → [{ id, label, section }]. */
export function hostSections({ mesh, axes, recovered, elements }) {
  if (!axes.onAxis) throw new RangeError('The attachment is rolled so that no mesh line lies along the host. Use a roll that is a whole number of sectors.');
  if (axes.hostRings < 2) throw new RangeError('The sections need at least 2 host radial intervals.');
  const nodes = new Map(mesh.nodes.map((n) => [n.nodeId, n]));
  const source = new Map(mesh.elements.map((e) => [e.elementId, e]));
  const stress = new Map(recovered.map((r) => [r.elementId, r]));
  const frames = new Map(elements.map((e) => [e.elementId, e.localFrame]));
  const { sectors: n, edgeRadius: a } = axes;
  const wrap = (i) => ((i % n) + n) % n;
  const ringRadius = (j) => a + ((axes.patchRadius - a) * j) / axes.hostRings;
  // A node's place in the plane the mesh was laid out in, from its identity "H ring : sector".
  const flat = (id) => { const [ring, i] = id.slice(1).split(':').map(Number); return [ringRadius(ring) * Math.cos((2 * Math.PI * i) / n), ringRadius(ring) * Math.sin((2 * Math.PI * i) / n)]; };

  /** [around, along, shear] outside, the same inside, then the radius, of one triangle. */
  const read = (id) => {
    const { nodeIds } = source.get(id);
    const corners = nodeIds.map((k) => nodes.get(k));
    const frame = frames.get(id);
    const along = inPlane(mean(corners.map((k) => k.rotationBasis1)), frame);
    const around = inPlane(mean(corners.map((k) => k.rotationBasis2)), frame);
    const outward = dot(frame.ez, mean(corners.map((k) => k.director))) > 0;
    const on = (surface) => { const s = averageSurfaceStress(stress.get(id), surface); return [project(s, ...around), project(s, ...along), shearProject(s, ...around, ...along)]; };
    return [...on(outward ? 'TOP' : 'BOTTOM'), ...on(outward ? 'BOTTOM' : 'TOP'), Math.hypot(...mean(nodeIds.map(flat)))];
  };
  const t = source.get('H0:0a').thickness;
  return SECTIONS.map(({ id, label, angle }) => {
    const line = wrap(axes.first + Math.round((angle * n) / (2 * Math.PI)));
    const ring = (j) => mean([wrap(line - 1), line].flatMap((i) => [`H${j}:${i}a`, `H${j}:${i}b`]).map(read));
    const [near, next] = [ring(0), ring(1)];
    const f = (a - near[6]) / (next[6] - near[6]);
    const edge = near.map((v, i) => v + f * (next[i] - v));
    return { id, label, section: sectionFromSurfaces({ outside: edge.slice(0, 3), inside: edge.slice(3, 6), t }) };
  });
}

export const surfaceItem = (section, surface) => `${section}-${surface}`;
export const membraneItem = (section) => `${section}-membrane`;

/** outcomes: the solved jobs, coarsest first: { result, sections }. */
export function localShellConvergence(outcomes) {
  const { sizes, ...run } = meshesOf(outcomes.map((o) => o.result.reducedDofs));
  const section = (i, read) => outcomes.map((o) => read(o.sections[i].section));
  return {
    ...run,
    items: [
      // The highest over the whole model, which the free end's load ring and the joint can both hold: it may keep growing.
      judgedItem(sizes, { id: 'peak', name: 'Highest von Mises stress', digits: 2, values: outcomes.map((o) => o.result.maximum.vonMises), quantity: 'WELD_STRUCTURAL_STRESS', kind: 'PEAK' }),
      ...outcomes[0].sections.flatMap(({ id, label }, i) => [
        ...['outside', 'inside'].map((surface) => judgedItem(sizes, { id: surfaceItem(id, surface), name: `${label}, ${surface}`, digits: 2, values: section(i, (s) => planeIntensity(s[surface])), quantity: 'WELD_STRUCTURAL_STRESS' })),
        judgedItem(sizes, { id: membraneItem(id), name: `${label}, membrane`, digits: 2, values: section(i, (s) => s.membraneIntensity), quantity: 'SCL_MEMBRANE_STRESS' }),
      ]),
    ],
  };
}
