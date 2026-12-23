/**
 * The local shell FE's host as a whole pipe or elbow. physical-shell.js meshes a round patch about the attachment; this
 * carries that mesh on over the host's full circumference and length, and clamps the host's two ends in place of the
 * patch's edge, as the WRC 537 tab's FE does (lafea/nozzle-shell.js). A clamp at the patch lowered the stress.
 *
 * The mesh is laid out in the host's own surface: s around it (mm at the mid-wall, + along the frame's transverse) and v
 * along it (mm at the attachment's place, + toward the host's end). Past the patch come rings that turn the circle into a
 * rectangle with the same number of nodes, then a grid that grows to the back of the pipe and to its ends. Its steps
 * follow the feature's sectors, so a finer mesh is finer everywhere. Beyond a drawn end the host goes on as a straight
 * pipe of the same section, when asked to. Pure; mm.
 */
import { surfaceFrame } from './surface-frame.js';
import { hostCoordinates } from './physical-shell.js';

const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const scale = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);

/** Mesh proportions, not engineering values: how far the rectangle lies outside the patch, and how fast the grid grows at 24 sectors. */
export const RECTANGLE = 1.4;
const GROWTH_AT_24 = 0.35;

/** The host's length along its centre line, and from the attachment to its two drawn ends. */
export function hostEnds(host, placement) {
  const length = host.path.kind === 'line-path' ? host.path.length : (host.path.radius * host.path.angle * Math.PI) / 180;
  return { length, start: placement.station * length, end: (1 - placement.station) * length };
}

/** The host's mid-wall as (s, v) → a node, and the way back from a point on it. */
function hostSurface(host, placement) {
  const R = (host.section.outer + host.section.inner) / 2;
  const { length } = hostEnds(host, placement);
  const at = (station, azimuth) => surfaceFrame(host, { station, azimuth, offset: R - host.section.outer, inclination: 0, roll: 0 });
  const here = at(placement.station, placement.azimuth);
  const sense = Math.sign(dot(sub(at(placement.station, placement.azimuth + 1).normal, here.normal), here.transverse));
  // An elbow is longer on its outer side than on its centre line.
  const stretch = host.path.kind === 'line-path' ? 1 : Math.hypot(...here.origin.slice(0, 2)) / host.path.radius;
  return {
    R, stretch,
    node([s, v]) {
      const along = placement.station + v / stretch / length;
      const station = Math.min(1, Math.max(0, along));
      const f = at(station, placement.azimuth + (sense * s * 180) / (Math.PI * R));
      return { position: add(f.origin, scale(f.tangent, (along - station) * length)), director: f.normal, rotationBasis1: f.tangent, rotationBasis2: f.transverse };
    },
    place(point) {
      const c = hostCoordinates(host, point, placement);
      const turn = ((c.azimuth - placement.azimuth) * Math.PI) / 180;
      return [sense * R * Math.atan2(Math.sin(turn), Math.cos(turn)), (c.station - placement.station) * length * stretch];
    },
  };
}

/** Lines from `from` to `to`, the steps growing from `step` up to `most`; `to` included. */
function lines(from, to, step, growth, most) {
  const steps = [];
  let left = Math.abs(to - from);
  for (let h = step; left > 1e-9 * Math.abs(to - from); h *= growth) {
    let take = Math.min(h, most);
    if (left < 1.5 * take) take = left;
    steps.push(take);
    left -= take;
  }
  let at = from;
  return steps.map((h, i) => { at += Math.sign(to - from) * h; return i === steps.length - 1 ? to : at; });
}

/**
 * patch: preparePhysicalShell's mesh, in the same world frame. beyond: { start, end }, straight pipe past the drawn ends, mm.
 * → the mesh with the whole host, its ends in cutNodes, and `ends`: the clamped ends' distances from the attachment, mm.
 */
export function extendToHost(patch, { host, placement, settings, worldFrame = null, beyond = { start: 0, end: 0 } }) {
  const n = settings.sectors;
  const surface = hostSurface(host, placement);
  const drawn = hostEnds(host, placement);
  const ends = { start: drawn.start + beyond.start, end: drawn.end + beyond.end };
  const thickness = host.section.outer - host.section.inner;
  const basis = worldFrame && [worldFrame.x, worldFrame.y, worldFrame.z];
  const turned = (v) => (basis ? [0, 1, 2].map((i) => v[0] * basis[0][i] + v[1] * basis[1][i] + v[2] * basis[2][i]) : v);
  const inWorld = (p) => (basis ? add(worldFrame.origin, turned(p)) : p);
  const outOfWorld = (p) => (basis ? basis.map((b) => dot(sub(p, worldFrame.origin), b)) : p);

  // The rectangle: 2·wide nodes' spacing across the pipe at each end, 2·long along it on each side, all four counts even,
  // its corners and lines at the angles of the ring's nodes.
  const long = Math.floor(n / 8);
  const wide = n / 4 - long;
  const sector = (2 * Math.PI) / n;
  const halfV = RECTANGLE * settings.patchRadius;
  const halfS = halfV * Math.tan(wide * sector);
  const across = Array.from({ length: 2 * wide + 1 }, (_, i) => halfV * Math.tan((i - wide) * sector));
  const down = Array.from({ length: 2 * long + 1 }, (_, i) => halfS * Math.tan((i - long) * sector));
  across[0] = -halfS; across[2 * wide] = halfS; down[0] = -halfV; down[2 * long] = halfV;
  const [toStart, toEnd] = [ends.start, ends.end].map((d) => d * surface.stretch);
  if (!(halfV < Math.min(toStart, toEnd))) throw Error(`The attachment is too near an end of the host: the mesh needs ${Math.ceil(halfV / surface.stretch)} mm of pipe on each side of it. Lengthen the host, or enter the straight pipe beyond its ends`);
  const half = Math.PI * surface.R;
  if (!(halfS < half)) throw Error('The local patch is too large for the host\'s circumference');

  const growth = 1 + (GROWTH_AT_24 * 24) / n;
  const most = sector * surface.R;
  const last = (list) => Math.abs(list.at(-1) - list.at(-2));
  const right = lines(halfS, half, last(across) * growth, growth, most);
  const sLines = [...right.map((v) => -v).reverse(), ...across, ...right.slice(0, -1)]; // the first line, at the back, closes the pipe
  const toward = (distance, drawnTo) => {
    const near = lines(halfV, Math.min(distance, Math.max(drawnTo, halfV)), last(down) * growth, growth, 2 * most);
    return distance > (near.at(-1) ?? halfV) + 1e-9 ? [...near, ...lines(near.at(-1) ?? halfV, distance, 2 * most, 1, 2 * most)] : near;
  };
  const vLines = [...toward(toStart, drawn.start * surface.stretch).map((v) => -v).reverse(), ...down, ...toward(toEnd, drawn.end * surface.stretch)];

  const nodes = [];
  const elements = [];
  const put = (id, place) => {
    const { position, director, rotationBasis1, rotationBasis2 } = surface.node(place);
    nodes.push({ nodeId: id, position: inWorld(position), director: turned(director), rotationBasis1: turned(rotationBasis1), rotationBasis2: turned(rotationBasis2), sourceReference: 'host' });
    return id;
  };
  const triangle = (id, nodeIds) => elements.push({ elementId: id, nodeIds, materialId: 'host', thickness, sourceReference: 'host' });
  const quad = (id, p, q, r, t) => { triangle(`${id}a`, [p, q, r]); triangle(`${id}b`, [p, r, t]); };

  const [s0, v0] = [right.length, vLines.indexOf(down[0])];
  const around = sLines.length;
  const grid = (i, j) => `G${(i + around) % around}:${j}`;
  const inside = (i, j) => i > s0 && i < s0 + 2 * wide && j > v0 && j < v0 + 2 * long;
  for (let i = 0; i < around; i += 1) for (let j = 0; j < vLines.length; j += 1) if (!inside(i, j)) put(grid(i, j), [sLines[i], vLines[j]]);
  for (let i = 0; i < around; i += 1) {
    for (let j = 0; j < vLines.length - 1; j += 1) {
      if (i >= s0 && i < s0 + 2 * wide && j >= v0 && j < v0 + 2 * long) continue;
      quad(`G${i}:${j}`, grid(i, j), grid(i + 1, j), grid(i + 1, j + 1), grid(i, j + 1));
    }
  }

  // The rectangle's nodes in the ring's order: from +v (toward the host's end) round to +s.
  const rectangle = [];
  for (let k = 0; k < wide; k += 1) rectangle.push([s0 + wide + k, v0 + 2 * long]);
  for (let k = 0; k < 2 * long; k += 1) rectangle.push([s0 + 2 * wide, v0 + 2 * long - k]);
  for (let k = 0; k < 2 * wide; k += 1) rectangle.push([s0 + 2 * wide - k, v0]);
  for (let k = 0; k < 2 * long; k += 1) rectangle.push([s0, v0 + k]);
  for (let k = 0; k < wide; k += 1) rectangle.push([s0 + k, v0 + 2 * long]);
  const frame = surfaceFrame(host, placement);
  const first = Math.round(Math.atan2(dot(frame.x, frame.transverse), dot(frame.x, frame.tangent)) / sector);
  const at = (i) => rectangle[(((i + first) % n) + n) % n];

  const byId = new Map(patch.nodes.map((node) => [node.nodeId, node]));
  const edge = Array.from({ length: n }, (_, i) => `H${settings.hostRings}:${i}`);
  const places = edge.map((id) => surface.place(outOfWorld(byId.get(id).position)));
  const steps = Math.max(1, Math.round(((RECTANGLE - 1) * n) / (2 * Math.PI)));
  const rings = [edge];
  for (let k = 1; k < steps; k += 1) {
    rings.push(edge.map((_, i) => {
      const [gi, gj] = at(i);
      const to = [sLines[gi], vLines[gj]];
      return put(`X${k}:${i}`, places[i].map((from, c) => from + ((to[c] - from) * k) / steps));
    }));
  }
  rings.push(edge.map((_, i) => grid(...at(i))));
  for (let k = 0; k < steps; k += 1) for (let i = 0; i < n; i += 1) quad(`X${k}:${i}`, rings[k][i], rings[k][(i + 1) % n], rings[k + 1][(i + 1) % n], rings[k + 1][i]);

  const all = [...patch.elements, ...elements];
  return {
    ...patch,
    nodes: [...patch.nodes, ...nodes],
    elements: all,
    cutNodes: [0, vLines.length - 1].flatMap((j) => Array.from({ length: around }, (_, i) => grid(i, j))),
    ends,
    pressure: { ...patch.pressure, wettedElementCandidates: all.filter((e) => e.materialId === 'host' || patch.intent === 'penetrating').map((e) => e.elementId) },
  };
}
