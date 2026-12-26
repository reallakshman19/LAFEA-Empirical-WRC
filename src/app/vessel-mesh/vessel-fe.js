/**
 * Shell FE of a cylinder with any number of attachments on one mesh (roadmap 3.5b and 3.4, docs/VESSEL-MESH.md).
 * Round each attachment a band of rings, as the trunnion model has them; the rest of the wall by the sheet mesher; all
 * rolled up and solved together: 6 unit loads an attachment, one factorisation. Element, joints and solver are the ones the
 * trunnion, branch and shoe tabs use. Beside those tabs and WRC 537, never part of their numbers.
 *
 * An attachment is a TUBE (a round pipe standing on the wall, open or not, with or without a pad), a PLUG (the
 * WRC 537 tab's: a round or rectangular piece of wall many times as thick, loaded at its middle), or a BLOCK (a solid
 * rectangular lug with a fillet weld all round it: a plate along its longer side, as thick as the lug is wide, and the weld between the two
 * toes rigid across the plate at every column, as trunnion-fe.js has a rigid weld. The toe is a rectangle with round corners).
 * Axes at an attachment: along the cylinder (x), round it (the way its angle grows), and straight out. Pure; no DOM.
 */
import { BASE_LIMITATIONS, CANONICAL_UNITS, DOFS, FORMULATION, MODEL_SCHEMA, RESULT_REQUEST, createCanonicalLocalShellModel } from '../../core/local-shell/index.js';
import { buildShellElementEvidence } from '../../core/local-shell/element.js';
import { recoverElement } from '../../core/local-shell/recovery.js';
import { generalizedTotals } from '../../core/local-shell/loads.js';
import { expandOffset, reduceElement } from '../../core/local-shell/offset-coupling.js';
import { assembleSparseSymmetric } from '../../core/lafea-linear-solve/index.js';
import { averageSurfaceStress, cross, dot, inPlane, project, qualificationProfile, shearProject, sub, tresca } from '../lafea/nozzle-shell.js';
import { factorNestedDissection } from '../shoe/shoe-fe-solve.js';
import { gradedPoints, groupTransform } from '../shoe/shoe-fe.js';
import { hotSpot } from '../trunnion/toe-round.js';
import { TRUNNION_TUBE_STEP, legDirection, toeBeside } from '../trunnion/trunnion-fe.js';
import { meshSheet, sheetProblems } from './sheet-mesher.js';

export const VESSEL_FE_E = 200000;
export const VESSEL_FE_NU = 0.3;
/** Three meshes: the trunnion model's rings, and the largest element away from them as a share of √(Rm·T). */
export const VESSEL_FE_LEVELS = Object.freeze([
  Object.freeze({ n: 12, fine: 0.5, growth: 1.35, tubeLevels: 10, cap: 1.2 }),
  Object.freeze({ n: 16, fine: 0.35, growth: 1.3, tubeLevels: 14, cap: 0.9 }),
  Object.freeze({ n: 24, fine: 0.25, growth: 1.25, tubeLevels: 18, cap: 0.6 }),
]);
/** The largest element, as a share of the mean radius: a flat element of this length stays within 5° of the wall. */
export const VESSEL_FE_FACET = 0.11;
/** The largest attachment: its radius (or half width round the cylinder) at most this share of the mean radius. */
export const VESSEL_FE_MAX_RATIO = 0.95;
export const PLUG_WALLS = 10; // as the WRC 537 tab passes for round attachments
export const UNIT_LOADS = Object.freeze({ FA: 1000, FL: 1000, FC: 1000, ML: 1e6, MC: 1e6, MT: 1e6 });

const add = (a, b) => a.map((v, i) => v + b[i]);
const scale = (a, k) => a.map((v) => v * k);
const ROUND = 'ROUND'; const RECT = 'RECT'; const TOE = 'TOE';

/** An attachment's own sizes, mm. angle in degrees round the cylinder, station from the end x = 0. */
function geometryOf(a, { Rm, T }) {
  const pad = a.pad && a.pad.width > 0 && a.pad.thickness > 0 ? a.pad : null;
  const Tpad = pad ? T + pad.thickness : T;
  const at = { id: a.id, kind: a.kind, theta: (a.angle * Math.PI) / 180, x: a.station, T, pad, Tpad };
  if (a.kind === 'BLOCK') {
    const long = a.halfAlong >= a.halfRound ? 1 : 0; const lug = [a.halfRound, a.halfAlong];
    return { ...at, shape: TOE, lug, long, wall: 2 * lug[1 - long], half: lug.map((v) => v + a.weldLeg), corner: a.weldLeg, leg: a.weldLeg, up: Tpad - T / 2 + a.weldLeg, toe: 0, open: true, saddle: false, arm: a.arm, zTop: Rm + T / 2 + a.arm };
  }
  if (a.kind === 'PLUG') {
    const rect = a.halfRound > 0;
    return { ...at, shape: rect ? RECT : ROUND, half: rect ? [a.halfRound, a.halfAlong] : [a.radius, a.radius], toe: 0, walls: a.walls ?? PLUG_WALLS, saddle: false };
  }
  const ro = a.outsideDiameter / 2; const open = a.open === true; const solid = !open && !(a.wall > 0);
  const rt = solid ? ro : ro - a.wall / 2;
  return { ...at, shape: ROUND, half: [rt, rt], toe: ro - rt, ro, rt, tw: solid ? ro / 2 : a.wall, arm: a.arm, open, solid, saddle: true, zTop: Rm + T / 2 + a.arm };
}

/** The length of a round corner half way out through a block's band of rings. */
const bendLength = ({ corner, T, pad }) => (Math.PI / 2) * (corner + 0.75 * T + (pad ? pad.width / 2 : 0));

/** The level's settings, with more columns round a long, narrow lug, so that no column is much wider than its neighbour. */
function settingsFor(input, level) {
  const lv = VESSEL_FE_LEVELS[level]; const shell = shellOf(input);
  const long = Math.max(0, ...input.attachments.filter((a) => a.kind === 'BLOCK').map((a) => {
    const g = geometryOf(a, shell); const [p, r] = g.half.map((v) => v - g.corner); return Math.max(p, r) / (bendLength(g) + Math.min(p, r));
  }));
  return { ...lv, n: 2 * Math.round((lv.n * Math.min(2.5, 1 + 0.6 * long)) / 2), round: 4 + 2 * level };
}

/** A quarter of a weld's toe round a lug, n columns: the side along the shell from its middle, the round corner, the other side to its middle. */
function toeQuarter(g, { n, round }) {
  const { half: [a, b], corner } = g;
  const [p, r] = [a - corner, b - corner]; const arc = bendLength(g);
  const turn = Math.max(round, 2 * Math.round((0.5 * n * arc) / (arc + p + r)));
  const first = Math.min(n - turn - 1, Math.max(1, Math.round(((n - turn) * r) / (p + r)))); const second = n - turn - first;
  // A little closer together towards the corner, where the stress changes most.
  const share = (k, count) => 0.3 * Math.sin((Math.PI * k) / (2 * count)) + (0.7 * k) / count;
  return [
    ...Array.from({ length: first }, (_, k) => ({ at: [a, r * share(k, first)], normal: [1, 0] })),
    ...Array.from({ length: turn + 1 }, (_, k) => { const f = (Math.PI * k) / (2 * turn); const normal = [k === turn ? 0 : Math.cos(f), k === 0 ? 0 : Math.sin(f)]; return { at: [p + corner * normal[0], r + corner * normal[1]], normal }; }),
    ...Array.from({ length: second }, (_, k) => ({ at: [p * share(second - k - 1, second), b], normal: [0, 1] })),
  ];
}

/** The whole toe, 4n columns anticlockwise from the middle of the side towards +round. */
function toeOutline(g, lv) {
  const { n } = lv; const quarter = toeQuarter(g, lv); const flip = (list, u, v) => list.map(({ at, normal }) => ({ at: [u * at[0], v * at[1]], normal: [u * normal[0], v * normal[1]] }));
  const back = [...quarter].reverse();
  return [...quarter.slice(0, n), ...flip(back, -1, 1).slice(0, n), ...flip(quarter, -1, -1).slice(0, n), ...flip(back, 1, -1).slice(0, n)];
}

/** The outline at `offset` beyond the footprint: points [round, along] from the attachment's middle, anticlockwise. */
function ringAt(g, Rm, lv, offset) {
  const { n } = lv; const m = 4 * n;
  if (g.shape === TOE) return toeOutline(g, lv).map(({ at, normal }) => at.map((v, i) => v + offset * normal[i]));
  if (g.shape === RECT) {
    // Corners are nodes, and each side's middle is one: n even. Both sides move out by the same distance.
    const [a, b] = g.half; const half = n / 2;
    const side = (k) => (k <= half ? [1, k / half] : k <= half + n ? [1 - (2 * (k - half)) / n, 1] : k <= half + 2 * n ? [-1, 1 - (2 * (k - half - n)) / n] : k <= half + 3 * n ? [-1 + (2 * (k - half - 2 * n)) / n, -1] : [1, -1 + (k - half - 3 * n) / half]);
    return Array.from({ length: m }, (_, k) => { const [u, v] = side(k); return [u * (a + offset), v * (b + offset)]; });
  }
  return Array.from({ length: m }, (_, k) => {
    const phi = (Math.PI * k) / (2 * n);
    const cos = k % n === 0 ? Math.round(Math.cos(phi)) : Math.cos(phi); const sin = k % n === 0 ? Math.round(Math.sin(phi)) : Math.sin(phi);
    const p = g.saddle ? [Rm * Math.asin((g.rt * cos) / Rm), g.rt * sin] : [g.half[0] * cos, g.half[0] * sin];
    const l = Math.hypot(...p);
    return [p[0] + (offset * p[0]) / l, p[1] + (offset * p[1]) / l];
  });
}

/** Steps from a toe out past one wall, with a row of elements centred on each of the two points a hot spot is read at: 0.4 and 1.0 of the wall. */
function readSteps(wall, fine, growth) {
  const half = (fine * wall) / 2; const [near, far] = [0.4 * wall, wall];
  const keys = [0, near - half, near + half, far - 1.2 * half, far + 1.2 * half];
  return keys.flatMap((k, i) => (i < keys.length - 1 ? [k, ...gradedPoints(k, keys[i + 1], 2 * half, 2 * half, growth)] : [k]));
}

/** The rings' offsets from the footprint: fine at each toe, the toes exact, out to 1.5 walls past the last one. */
function offsetsOf(g, { T }, lv) {
  if (g.kind === 'BLOCK') {
    const steps = readSteps(g.Tpad, lv.fine, lv.growth); const fine = lv.fine * T; const padEdge = g.pad ? g.pad.width : null; // a block's pad is measured from the weld's toe
    const past = g.pad ? [padEdge, ...readSteps(T, lv.fine, lv.growth).slice(1).map((d) => padEdge + d)] : []; const end = (padEdge ?? 0) + 1.5 * T;
    return { offsets: [...steps, ...(g.pad ? gradedPoints(steps.at(-1), padEdge, fine, 0.5 * T, lv.growth) : []), ...past, ...gradedPoints([...steps, ...past].at(-1), end, fine, 0.5 * T, lv.growth), end], padEdge, end, fine };
  }
  const fine = lv.fine * Math.min(T, g.kind === 'TUBE' && !g.solid ? g.tw : T);
  const padEdge = g.pad ? g.toe + g.pad.width : null;
  const end = g.pad ? padEdge + 1.5 * T : g.toe + 1.5 * T;
  const keys = [...new Set([0, g.toe, ...(g.pad ? [padEdge] : []), end])].sort((p, q) => p - q);
  const out = [];
  for (let k = 0; k < keys.length - 1; k += 1) out.push(keys[k], ...gradedPoints(keys[k], keys[k + 1], fine, Math.max(fine, 0.5 * T), lv.growth));
  return { offsets: [...out, end], padEdge, end, fine };
}

function shellOf(input) {
  const { outsideDiameter: OD, wall: T, length: L } = input.shell;
  return { OD, T, L, Rm: (OD - T) / 2 };
}

/** What stops the model, as sentences. */
export function vesselFeProblems(input, { level = 1 } = {}) {
  const { OD, T, L, Rm } = shellOf(input); const out = [];
  if (!(OD > 0 && T > 0 && T < OD / 2 && L > 0)) return ['The shell needs an outside diameter, a wall less than half of it, and a length.'];
  if (!input.attachments?.length) return ['Add an attachment.'];
  const ids = new Set();
  for (const a of input.attachments) {
    if (!a.id || ids.has(a.id) || /[:\s]/u.test(a.id)) out.push(`Each attachment needs its own name, without spaces or colons ("${a.id ?? ''}").`);
    ids.add(a.id);
    if (![a.station, a.angle].every(Number.isFinite)) out.push(`${a.id}: enter where it is, along the shell and round it.`);
    if (a.kind === 'TUBE') {
      if (!(a.outsideDiameter > 0 && a.arm > 0)) out.push(`${a.id}: enter its outside diameter and its length from the shell to the load.`);
      if (a.wall > 0 ? a.wall >= a.outsideDiameter / 2 : a.open) out.push(`${a.id}: its wall must be more than 0 and less than half its diameter.`);
    } else if (a.kind === 'PLUG') {
      if (!(a.radius > 0) && !(a.halfRound > 0 && a.halfAlong > 0)) out.push(`${a.id}: enter its radius, or its two half widths.`);
    } else if (a.kind === 'BLOCK') {
      if (!(a.halfRound > 0 && a.halfAlong > 0 && a.weldLeg > 0)) out.push(`${a.id}: enter its two half widths and its weld leg.`);
      else if (a.pad && !(a.pad.width > 1.2 * (T + a.pad.thickness))) out.push(`${a.id}: its pad must reach at least 1.2 times the shell and pad's own thickness past the weld, or the stress beside the weld cannot be read.`);
      else if (!(a.arm > (a.pad?.thickness ?? 0) + a.weldLeg + 2.4 * Math.min(a.halfRound, a.halfAlong))) out.push(`${a.id}: its length from the shell to the load must be more than the weld's leg and 1.2 of its own thickness.`);
    } else out.push(`${a.id}: its kind must be TUBE, PLUG or BLOCK.`);
  }
  if (out.length) return out;
  for (const a of input.attachments) {
    const g = geometryOf(a, { Rm, T });
    if (!(g.half[0] <= VESSEL_FE_MAX_RATIO * Rm)) out.push(`${a.id}: it is too large for this model: ${g.half[0].toFixed(1)} mm is more than ${VESSEL_FE_MAX_RATIO} of the shell's mean radius ${Rm.toFixed(1)} mm.`);
  }
  if (out.length) return out;
  return sheetProblems(sheetInput(input, settingsFor(input, level)).sheet).map((s) => `${s[0].toUpperCase()}${s.slice(1)}`);
}

/** The holes' outlines (each band's outer ring) and the sizes for the sheet mesher. */
function sheetInput(input, lv) {
  const shell = shellOf(input); const { Rm, T, L } = shell;
  const parts = input.attachments.map((a) => {
    const g = geometryOf(a, shell);
    const o = offsetsOf(g, shell, lv); const s0 = Rm * g.theta;
    const ring = (d) => ringAt(g, Rm, lv, d).map(([s, x]) => [s0 + s, g.x + x]);
    return { g, ...o, ring };
  });
  const cap = Math.min((input.cap ?? lv.cap) * Math.sqrt(Rm * T), VESSEL_FE_FACET * Rm);
  return { shell, parts, sheet: { width: 2 * Math.PI * Rm, length: L, holes: parts.map((p) => ({ id: p.g.id, points: p.ring(p.end) })), cap, growth: lv.growth } };
}

/** Nodes, triangles, rigid joints and everything the solve and the readings need. */
export function buildVesselFe(input, { level = 1 } = {}) {
  if (!VESSEL_FE_LEVELS[level]) throw new Error(`Mesh level ${level} is not one of 0 to ${VESSEL_FE_LEVELS.length - 1}.`);
  const problems = vesselFeProblems(input, { level });
  if (problems.length) throw new Error(problems.join(' '));
  const lv = settingsFor(input, level);
  const { shell, parts, sheet } = sheetInput(input, lv);
  const { Rm, T, L, OD } = shell; const m = 4 * lv.n;
  const mesh = meshSheet(sheet);

  const nodes = []; const index = new Map(); const flat = new Map(); const elements = []; const groups = []; const twist = new Map();
  const put = (nodeId, position, director, b1, part) => { index.set(nodeId, nodes.length); nodes.push({ nodeId, position, director, rotationBasis1: b1, rotationBasis2: cross(director, b1), sourceReference: part }); return nodeId; };
  const wall = (id, s, x) => { const th = s / Rm; flat.set(id, [s, x]); return put(id, [x, Rm * Math.sin(th), Rm * Math.cos(th)], [0, Math.sin(th), Math.cos(th)], [1, 0, 0], 'shell'); };
  const tri = (elementId, ids, part, thickness) => {
    const [p, q, r] = ids.map((id) => nodes[index.get(id)]);
    const d = add(add(p.director, q.director), r.director);
    const out = dot(cross(sub(q.position, p.position), sub(r.position, p.position)), d) > 0;
    elements.push({ elementId, nodeIds: out ? ids : [ids[0], ids[2], ids[1]], materialId: 'steel', thickness, sourceReference: part });
  };
  const quad = (id, q4, part, thickness) => { tri(`${id}:a`, [q4[0], q4[1], q4[2]], part, thickness); tri(`${id}:b`, [q4[0], q4[2], q4[3]], part, thickness); };
  const ringQuads = (name, inner, outer, thickness) => inner.forEach((_, q) => { const q1 = (q + 1) % m; quad(`${name}:${q}`, [inner[q], outer[q], outer[q1], inner[q1]], 'shell', thickness); });

  // The wall outside the bands.
  const wallIds = mesh.nodes.map((n) => { const id = n.hole === null ? `W:${n.id}` : `R:${n.hole}:${parts.find((p) => p.g.id === n.hole).offsets.length - 1}:${n.id.split(':')[1]}`; return wall(id, n.s, n.x); });
  mesh.triangles.forEach((t, k) => tri(`H:${k}`, t.map((i) => wallIds[i]), 'shell', T));

  const attachments = parts.map(({ g, offsets, padEdge, fine, ring }) => {
    const last = offsets.length - 1; const id = g.id;
    const name = (k, q) => `R:${id}:${k}:${q}`;
    const rings = offsets.map((d, k) => ring(d).map(([s, x], q) => (k === last ? name(k, q) : wall(name(k, q), s, x))));
    for (let k = 0; k < last; k += 1) ringQuads(`RQ:${id}:${k}`, rings[k], rings[k + 1], g.pad && (offsets[k] + offsets[k + 1]) / 2 < padEdge ? g.Tpad : T);
    // Inside the footprint: nothing under an open tube; the shell itself under a hollow one; a thick plug otherwise.
    const inside = g.kind === 'PLUG' ? g.walls * T : g.solid ? 20 * g.Tpad : g.Tpad;
    let plug = null; let centre = null;
    if (!g.open) {
      const count = Math.max(3, Math.round(lv.n / 4)); plug = [rings[0]];
      const [s0, x0] = [Rm * g.theta, g.x];
      for (let k = 1; k <= count; k += 1) {
        const f = 1 - k / (count + 1);
        const points = g.saddle ? ringAt({ ...g, rt: f * g.rt }, Rm, lv, 0) : ringAt(g, Rm, lv, 0).map(([s, x]) => [f * s, f * x]);
        plug.push(points.map(([s, x], q) => wall(`I:${id}:${k}:${q}`, s0 + s, x0 + x)));
      }
      centre = wall(`C:${id}`, s0, x0);
      for (let k = 0; k < count; k += 1) ringQuads(`PQ:${id}:${k}`, plug[k + 1], plug[k], inside);
      plug[count].forEach((p, q) => tri(`PC:${id}:${q}`, [centre, p, plug[count][(q + 1) % m]], 'shell', inside));
    }
    const axes = { along: [1, 0, 0], round: [0, Math.cos(g.theta), -Math.sin(g.theta)], out: [0, Math.sin(g.theta), Math.cos(g.theta)] };
    const place = ([a, b, c]) => add(add([g.x, 0, 0], scale(axes.along, a)), add(scale(axes.round, b), scale(axes.out, c)));
    if (g.kind === 'PLUG') return { g, axes, offsets, rings, plug, centre, loadPoint: place([0, 0, Rm]) };
    if (g.kind === 'BLOCK') {
      // Stations: where a column of the toe's two long sides stands, from one end of the lug to the other. The toe's nodes round an end go with that end.
      const outline = toeOutline(g, lv); const side = (q) => Math.abs(outline[q].normal[1 - g.long]) === 1; const at = (q) => outline[q].at[g.long];
      const stations = [...new Set(outline.flatMap((_, q) => (side(q) ? [Number(at(q).toFixed(9))] : [])))].sort((p, r) => p - r); const count = stations.length;
      const members = stations.map(() => []); const edge = stations.map(() => [null, null]);
      outline.forEach((o, q) => {
        const k = side(q) ? stations.findIndex((v) => Math.abs(v - at(q)) < 1e-6) : at(q) < 0 ? 0 : count - 1;
        members[k].push(rings[0][q]); if (side(q)) edge[k][o.normal[1 - g.long] > 0 ? 1 : 0] = rings[0][q];
      });
      const [s0, x0] = [Rm * g.theta, g.x]; const put2 = (v) => (g.long ? [0, v] : [v, 0]);
      const line = stations.map((v, k) => { const [s, x] = put2(v); return wall(`I:${id}:${k}:0`, s0 + s, x0 + x); });
      // The shell under the lug, held flat across it by the rigid sections.
      for (let k = 0; k < count - 1; k += 1) for (const f of [0, 1]) quad(`PQ:${id}:${k}:${f}`, [edge[k][f], line[k], line[k + 1], edge[k + 1][f]], 'shell', g.Tpad);
      // The lug, a plate as thick as it is wide. Its own rows are three times as fine for its thickness as the shell's: that is what settles it.
      const foot = stations.map((v) => Rm * Math.cos((g.long ? 0 : v) / Rm)); const longest = g.zTop - Math.min(...foot); const small = lv.fine * Math.min(T, g.wall);
      const steps = [0, ...gradedPoints(0, g.up, small, small, lv.growth), g.up]; const rowStep = (lv.fine / 3) * g.wall; const read = readSteps(g.wall, lv.fine / 3, lv.growth).map((d) => g.up + d);
      const heights = [...steps.slice(0, -1), ...read, ...gradedPoints(read.at(-1), longest, rowStep, Math.max(rowStep, 0.3 * g.wall, 0.2 * g.lug[g.long]), lv.growth), longest]; const weldLevel = steps.length - 1;
      const height = (k, z) => (z <= g.up ? z : g.up + ((z - g.up) * (g.zTop - foot[k] - g.up)) / (longest - g.up));
      const lugId = (k, j) => `T:${id}:${k}:${j}`; const director = g.long ? axes.round : axes.along;
      stations.forEach((v, k) => heights.forEach((z, j) => { const [s, x] = put2(v); put(lugId(k, j), place([x, Rm * Math.sin(s / Rm), foot[k] + height(k, z)]), director, axes.out, 'attachment'); }));
      for (let k = 0; k < count - 1; k += 1) for (let j = 0; j < heights.length - 1; j += 1) quad(`TQ:${id}:${k}:${j}`, [lugId(k, j), lugId(k + 1, j), lugId(k + 1, j + 1), lugId(k, j + 1)], 'attachment', g.wall);
      stations.forEach((_, k) => {
        const own = [line[k], lugId(k, 0), ...members[k], ...steps.slice(1).map((__, j) => lugId(k, j + 1))].map((node) => index.get(node)); groups.push(own);
        // Its nodes away from the lug's middle turn freely about their own leg (docs/FATIGUE.md section 11), but for the toe round an end, which is one piece.
        for (const i of [...(k > 0 && k < count - 1 ? edge[k].map((node) => index.get(node)) : []), ...steps.slice(1).map((__, j) => index.get(lugId(k, j + 1)))]) twist.set(i, legDirection(nodes[own[0]], nodes[i]));
      });
      groups.push(stations.map((_, k) => index.get(lugId(k, heights.length - 1))));
      return { g, axes, offsets, padEdge, rings, plug, centre, stations, heights, weldLevel, cap: groups.length - 1, loadPoint: place([0, 0, g.zTop]) };
    }

    // The tube, joined to the footprint node to node, its end one rigid piece.
    const foot = ringAt(g, Rm, lv, 0).map(([s]) => Rm * Math.cos(s / Rm));
    const longest = g.zTop - Math.min(...foot);
    const step = Math.min(input.tubeStep ?? Infinity, longest / lv.tubeLevels, TRUNNION_TUBE_STEP * 2 * g.ro);
    const levels = [0, ...gradedPoints(0, longest, fine, Math.max(fine, step), lv.growth), longest].map((v) => v / longest);
    const tubeId = (q, j) => `T:${id}:${q}:${j}`;
    ringAt(g, Rm, lv, 0).forEach(([s, x], q) => {
      const y = Rm * Math.sin(s / Rm); const l = Math.hypot(x, y);
      const director = add(scale(axes.along, x / l), scale(axes.round, y / l));
      levels.forEach((u, j) => put(tubeId(q, j), place([x, y, foot[q] + u * (g.zTop - foot[q])]), director, axes.out, 'attachment'));
    });
    for (let q = 0; q < m; q += 1) for (let j = 0; j < levels.length - 1; j += 1) quad(`TQ:${id}:${q}:${j}`, [tubeId(q, j), tubeId((q + 1) % m, j), tubeId((q + 1) % m, j + 1), tubeId(q, j + 1)], 'attachment', g.tw);
    for (let q = 0; q < m; q += 1) {
      const pair = [index.get(rings[0][q]), index.get(tubeId(q, 0))];
      if (Math.hypot(...sub(nodes[pair[0]].position, nodes[pair[1]].position)) > 1e-6 * OD) throw new Error(`${id}: its foot does not meet the shell at a mesh node.`);
      groups.push(pair);
    }
    groups.push(rings[0].map((_, q) => index.get(tubeId(q, levels.length - 1))));
    return { g, axes, offsets, rings, plug, centre, levels, cap: groups.length - 1, loadPoint: place([0, 0, g.zTop]) };
  });

  const one = input.shell.ends === 'one';
  const fixed = mesh.nodes.flatMap((n, i) => (n.end === 'A' || (n.end === 'B' && !one) ? [wallIds[i]] : []));
  // With one end clamped, the other keeps its section round and plane (a rigid ring), as branch-fe.js.
  if (one) groups.push(mesh.nodes.flatMap((n, i) => (n.end === 'B' ? [index.get(wallIds[i])] : [])));
  return { level, settings: lv, shell, nodes, elements, groups, twist, fixed, flat, attachments, m, sheet: { quality: mesh.quality, cap: sheet.cap } };
}

/** Solves every attachment's six unit loads (UNIT_LOADS) and reads the points round each attachment under every one of them. */
export function solveVesselFe(input, options = {}) {
  const fe = buildVesselFe(input, options);
  const { nodes, elements, groups, fixed, shell, attachments } = fe;
  const model = createCanonicalLocalShellModel({
    schema: MODEL_SCHEMA, modelIdentity: 'VESSEL_SHELL', modelVersion: '1', sourceAncestry: ['vessel-mesh/1'], units: { ...CANONICAL_UNITS }, formulation: FORMULATION,
    nodes, elements, materials: [{ materialId: 'steel', elasticModulus: options.elasticModulus ?? VESSEL_FE_E, poissonRatio: options.poissonRatio ?? VESSEL_FE_NU, sourceReference: 'steel' }],
    constraints: fixed.flatMap((nodeId) => DOFS.map((dof) => ({ constraintId: `${nodeId}-${dof}`, nodeId, dof, value: 0, sourceReference: 'clamped end' }))),
    loadCases: [{ loadCaseId: 'unit', sourceReference: 'unit', pressureLoads: [], nodalLoads: [] }],
    resultRequests: { ...RESULT_REQUEST, stressSurfaces: [...RESULT_REQUEST.stressSurfaces] }, qualificationProfile: qualificationProfile(), limitations: [...BASE_LIMITATIONS],
  });
  const evidence = buildShellElementEvidence(model);
  const mNodes = model.nodes; // the model sorts them
  const nodeAt = new Map(mNodes.map((node, i) => [node.nodeId, i]));
  const mGroups = groups.map((grp) => grp.map((i) => nodeAt.get(nodes[i].nodeId)));
  const caps = new Set(attachments.map((a) => a.cap).filter((c) => c !== undefined)); if (input.shell.ends === 'one') caps.add(groups.length - 1);
  const crossing = nodesOnTheSide(fe);
  const mTwist = new Map([...fe.twist].map(([i, axis]) => [nodeAt.get(nodes[i].nodeId), axis]));
  const transform = groupTransform(mNodes, mGroups, fixed, placer(fe, caps, crossing), mTwist);
  const dofIndex = new Map(mNodes.flatMap((node, i) => DOFS.map((dof, j) => [`${node.nodeId}:${dof}`, 5 * i + j])));
  const contributions = evidence.map((e) => reduceElement(transform, e.globalDofOrdering.map((d) => dofIndex.get(d)), e.globalStiffness)).filter((c) => c.indices.length);
  const K = assembleSparseSymmetric(transform.size, contributions);
  const diagonal = K.rows.map((row, i) => row.get(i) ?? 0);
  if (diagonal.some((v) => !(v > 0))) throw new Error('The model has a part that nothing holds (a zero stiffness).');
  const sc = diagonal.map((v) => 1 / Math.sqrt(v));
  const solve = factorNestedDissection(K.size, K.rows.map((row, i) => new Map([...row].map(([j, v]) => [j, v * sc[i] * sc[j]]))), transform.blocks);

  const read = reader(fe, evidence, dofIndex);
  const fixedSet = new Set(fixed); const cases = [];
  for (const [k, a] of attachments.entries()) {
    for (const [load, size] of Object.entries(UNIT_LOADS)) {
      const f = Array(transform.size).fill(0);
      const { force, moment, point } = applyUnit(fe, a, load, size, { f, transform, nodeAt });
      const q = solve(f.map((v, i) => v * sc[i])).map((v, i) => v * sc[i]);
      const u = expandOffset(transform, q);
      const full = Array(u.length).fill(0); let energy = 0;
      for (const e of evidence) {
        const ids = e.globalDofOrdering.map((d) => dofIndex.get(d));
        for (let i = 0; i < ids.length; i += 1) {
          let s = 0; for (let j = 0; j < ids.length; j += 1) s += e.globalStiffness[i][j] * u[ids[j]];
          full[ids[i]] += s; energy += 0.5 * u[ids[i]] * s;
        }
      }
      const totals = generalizedTotals(mNodes, full.map((v, i) => (fixedSet.has(mNodes[Math.floor(i / 5)].nodeId) ? v : 0)));
      const appliedMoment = add(moment, cross(point, force));
      const work = 0.5 * q.reduce((s, v, i) => s + v * f[i], 0);
      // The movement of the point each tube is loaded at (its cap is one rigid piece).
      const moved = (b) => {
        if (b.cap === undefined) return null;
        const start = transform.start.get(b.cap); const rotation = q.slice(start + 3, start + 6);
        return { translation: add(q.slice(start, start + 3), cross(rotation, sub(b.loadPoint, transform.ref[b.cap]))), rotation };
      };
      cases.push({
        attachment: a.g.id, load, unit: size, energy, work, cap: moved(a), caps: Object.fromEntries(attachments.map((b) => [b.g.id, moved(b)])),
        equilibrium: { force: add(force, totals.force), moment: add(appliedMoment, totals.moment), appliedForce: force, appliedMoment },
        points: Object.fromEntries(attachments.map((b) => [b.g.id, read(b, u, `${k}:${load}`)])),
      });
    }
  }
  return {
    level: fe.level, solver: solve.evidence, sheet: fe.sheet, mesh: { nodes: nodes.length, elements: elements.length, unknowns: transform.size }, shell,
    attachments: attachments.map(({ g, axes, offsets }) => ({ id: g.id, ...g, axes, offsets })), cases,
  };
}

/** The unit load on an attachment: at a tube's end, or on a plug's middle and first inner ring, as nozzle-shell.js loads it. */
function applyUnit(fe, a, load, size, { f, transform, nodeAt }) {
  const { axes } = a; const none = [0, 0, 0];
  const force = { FA: axes.out, FL: axes.along, FC: axes.round }[load]; const moment = { ML: axes.round, MC: axes.along, MT: axes.out }[load];
  const F = force ? scale(force, size) : none; const M = moment ? scale(moment, size) : none;
  if (a.cap !== undefined) {
    const start = transform.start.get(a.cap); const about = add(M, cross(sub(a.loadPoint, transform.ref[a.cap]), F));
    for (let j = 0; j < 3; j += 1) { f[start + j] += F[j]; f[start + 3 + j] += about[j]; }
    return { force: F, moment: M, point: a.loadPoint };
  }
  const dofsOf = (id) => transform.rows.slice(5 * nodeAt.get(id), 5 * nodeAt.get(id) + 5).map((row) => row[0][0]);
  if (load === 'FA') { const d = dofsOf(a.centre); for (let j = 0; j < 3; j += 1) f[d[j]] += F[j]; return { force: F, moment: M, point: a.loadPoint }; }
  if (load === 'MC' || load === 'ML') { const d = dofsOf(a.centre); f[d[load === 'MC' ? 3 : 4]] += size; return { force: F, moment: M, point: a.loadPoint }; }
  // Along the wall: shared round the first ring inside, each node by its part of the way round.
  const ring = a.plug[1]; const at = ring.map((id) => fe.flat.get(id)); const mid = fe.flat.get(a.centre);
  const angle = at.map(([s, x]) => Math.atan2(x - mid[1], s - mid[0])); const m = ring.length;
  const span = (p, q) => (((q - p) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const share = angle.map((v, q) => (span(angle[(q - 1 + m) % m], v) + span(v, angle[(q + 1) % m])) / (4 * Math.PI));
  const lever = at.map(([s, x]) => Math.hypot(s - mid[0], x - mid[1])); const total = lever.reduce((sum, r, q) => sum + share[q] * r, 0);
  let sum = none; let turn = none;
  ring.forEach((id, q) => {
    const node = fe.nodes.find((n) => n.nodeId === id); const round = [0, node.director[2], -node.director[1]];
    const [fs, fx] = load === 'FC' ? [size * share[q], 0] : load === 'FL' ? [0, size * share[q]] : [(Math.sin(angle[q]) * size * share[q]) / total, (-Math.cos(angle[q]) * size * share[q]) / total]; // about straight out, as a tube's
    const p = add(scale(round, fs), [fx, 0, 0]); const d = dofsOf(id);
    for (let j = 0; j < 3; j += 1) f[d[j]] += p[j];
    sum = add(sum, p); turn = add(turn, cross(node.position, p));
  });
  return { force: sum, moment: turn, point: none };
}

/** Wall nodes just past the side of the sheet that share a triangle with one just before it: the solver's first cut. */
function nodesOnTheSide({ shell, elements, flat }) {
  const half = (Math.PI * shell.Rm); const out = new Set();
  for (const e of elements) {
    const at = e.nodeIds.map((id) => flat.get(id)?.[0]);
    if (at.some((s) => s === undefined)) continue;
    const w = at.map((s) => s - 2 * half * Math.round(s / (2 * half)));
    if (Math.max(...w) - Math.min(...w) > half) e.nodeIds.forEach((id, k) => { if (w[k] < 0) out.add(id); });
  }
  return out;
}

/** Where the solver takes each node to be, on the flat wall, so that its cuts are short: a tube stands outside its ring. */
function placer({ shell, flat, attachments }, caps, crossing) {
  const half = Math.PI * shell.Rm;
  return (members, gi) => {
    const id = members[0].nodeId; const known = flat.get(id);
    const last = caps.has(gi) || members.some((n) => crossing.has(n.nodeId));
    if (known) return { at: [known[1], known[0] - 2 * half * Math.round(known[0] / (2 * half))], last };
    const a = attachments.find((b) => id.startsWith(`T:${b.g.id}:`));
    const p = members[0].position; const d = sub(p, [a.g.x, 0, 0]);
    // Up the tube counts as inwards, under the footprint, where an open tube has no wall and a closed one has a small plug.
    const height = Math.max(0, dot(d, a.axes.out) - shell.Rm) / (a.g.zTop - shell.Rm);
    const s0 = shell.Rm * a.g.theta; const at = [a.g.x + dot(d, a.axes.along) * (1 - 0.9 * height), s0 + dot(d, a.axes.round) * (1 - 0.9 * height)];
    return { at: [at[0], at[1] - 2 * half * Math.round(at[1] / (2 * half))], last };
  };
}

/**
 * The stresses at the points round an attachment: A and B along the shell (− and + x), C and D round it (− and +), outside
 * (u) and inside (l). `edge`: carried straight to the footprint from the first two rings, as nozzle-shell.js reads WRC 537's
 * points. `hot`: the IIW hot spot at the weld's toe, and at a pad's edge, from 0.4 and 1.0 walls beyond it, as
 * trunnion-fe.js reads them: beside a tube that is not open the toe is its toeBeside, NaN where that cannot be read. The shell's own bending as a beam is in all of them.
 */
function reader(fe, evidence, dofIndex) {
  const { m, shell } = fe; const n = m / 4; const byId = new Map(evidence.map((e) => [e.elementId, e]));
  const nodeOf = new Map(fe.nodes.map((node) => [node.nodeId, node.position])); const elementNodes = new Map(fe.elements.map((e) => [e.elementId, e.nodeIds]));
  const columns = { A: 3 * n, B: n, C: 2 * n, D: 0 }; // column 0 is round the shell, a quarter turn each
  /** One element's stress on a face, along the shell, round it and the shear of the two. */
  const stressIn = (id, u, loadCaseId, surface) => {
    const e = byId.get(id); const r = recoverElement(e, { dofIndex }, u, { loadCaseId });
    const mid = elementNodes.get(id).reduce((sum, node) => add(sum, nodeOf.get(node)), [0, 0, 0]); const th = Math.atan2(mid[1], mid[2]);
    const along = inPlane([1, 0, 0], e.localFrame); const round = inPlane([0, Math.cos(th), -Math.sin(th)], e.localFrame); const s = averageSurfaceStress(r, surface);
    return [project(s, ...along), project(s, ...round), shearProject(s, ...round, ...along)];
  };
  /** A block's hot spots the whole way round its weld's toe, one at the middle of every column, turned to the toe's own direction there (toe-round.js). */
  const roundToe = (a, u, loadCaseId) => {
    const { g, offsets, stations, heights, weldLevel, padEdge } = a; const toes = [{ place: 'WELD', from: 0, t: g.Tpad }, ...(g.pad ? [{ place: 'PAD_EDGE', from: padEdge, t: shell.T }] : [])];
    const outline = toeOutline(g, fe.settings);
    const toe = outline.flatMap(({ at, normal }, q) => {
      const next = outline[(q + 1) % m]; const sum = add(normal, next.normal); const [ns, nx] = sum.map((v) => v / Math.hypot(...sum));
      return toes.flatMap(({ place, from, t }) => [['outside', 'TOP'], ['inside', 'BOTTOM']].map(([face, surface]) => {
        const rows = [];
        for (let k = offsets.indexOf(from); k < offsets.length - 1 && (rows.length < 2 || rows.at(-1).d < from + t); k += 1) {
          const [p, r] = ['a', 'b'].map((half) => stressIn(`RQ:${g.id}:${k}:${q}:${half}`, u, loadCaseId, surface));
          rows.push({ d: (offsets[k] + offsets[k + 1]) / 2, value: p.map((v, i) => (v + r[i]) / 2) });
        }
        const [x, h, xh] = hotSpot(rows, from, t);
        return { place, at: add(at, next.at).map((v, i) => v / 2 + from * [ns, nx][i]), normal: [ns, nx], face, across: ns * ns * h + nx * nx * x + 2 * ns * nx * xh, along: nx * nx * h + ns * ns * x - 2 * ns * nx * xh, shear: (x - h) * ns * nx + xh * (ns * ns - nx * nx) };
      }));
    });
    // On the lug, a leg up, over its own thickness; both faces of the plate, at the middle of every column and at its two ends, where
    // bending along the lug is highest: the straight line through the two nearest columns.
    const middles = stations.slice(1).map((v, k) => (v + stations[k]) / 2); const last = middles.length - 1;
    const lug = [['TOP', 'outside', 1], ['BOTTOM', 'inside', -1]].flatMap(([surface, face, sign]) => {
      const each = middles.map((_, k) => {
        const rows = [];
        for (let j = weldLevel; j < heights.length - 1 && (rows.length < 2 || rows.at(-1).d < g.up + g.wall); j += 1) {
          const [p, r] = ['a', 'b'].map((half) => { const e = byId.get(`TQ:${g.id}:${k}:${j}:${half}`); const s = averageSurfaceStress(recoverElement(e, { dofIndex }, u, { loadCaseId }), surface); const out = inPlane(a.axes.out, e.localFrame); const round = inPlane(g.long ? a.axes.along : a.axes.round, e.localFrame); return [project(s, ...out), project(s, ...round), shearProject(s, ...out, ...round)]; });
          rows.push({ d: (heights[j] + heights[j + 1]) / 2, value: p.map((w, i) => (w + r[i]) / 2) });
        }
        return hotSpot(rows, g.up, g.wall);
      });
      const end = (v, k, l) => each[k].map((w, i) => w + ((v - middles[k]) / (middles[k] - middles[l])) * (w - each[l][i]));
      const read = [[stations[0], end(stations[0], 0, 1)], ...middles.map((v, k) => [v, each[k]]), [stations.at(-1), end(stations.at(-1), last, last - 1)]];
      return read.map(([v, [across, along, shear]]) => ({ place: 'WELD_LUG', at: g.long ? [sign * (g.wall / 2), v] : [v, sign * (g.wall / 2)], face, across, along, shear }));
    });
    return [...toe, ...lug];
  };
  return (a, u, loadCaseId) => {
    const { g, offsets } = a; const edge = []; const hot = [];
    const reach = Math.max(...[{ toe: g.toe, t: g.Tpad }, ...(g.pad ? [{ toe: g.toe + g.pad.width, t: shell.T }] : [])].map((p) => p.toe + p.t));
    const beside = g.kind === 'TUBE' ? toeBeside({ ...g, OD: shell.OD, Rm: shell.Rm, T: shell.T }) : null;
    for (const [label, q] of Object.entries(columns)) {
      const rows = [];
      for (let k = 0; k < offsets.length - 1 && (rows.length < 3 || rows.at(-1).d <= reach); k += 1) {
        const row = { d: (offsets[k] + offsets[k + 1]) / 2, u: { x: 0, h: 0, xh: 0 }, l: { x: 0, h: 0, xh: 0 } };
        for (const c of [(q - 1 + m) % m, q]) {
          for (const half of ['a', 'b']) {
            const e = byId.get(`RQ:${g.id}:${k}:${c}:${half}`); const r = recoverElement(e, { dofIndex }, u, { loadCaseId });
            const mid = elementNodes.get(e.elementId).reduce((sum, id) => add(sum, nodeOf.get(id)), [0, 0, 0]); const th = Math.atan2(mid[1], mid[2]);
            const along = inPlane([1, 0, 0], e.localFrame); const round = inPlane([0, Math.cos(th), -Math.sin(th)], e.localFrame);
            for (const [face, surface] of [['u', 'TOP'], ['l', 'BOTTOM']]) {
              const s = averageSurfaceStress(r, surface);
              row[face].x += project(s, ...along) / 4; row[face].h += project(s, ...round) / 4; row[face].xh += shearProject(s, ...round, ...along) / 4;
            }
          }
        }
        rows.push(row);
      }
      const at = (d, face, key) => { let k = 0; while (k < rows.length - 2 && rows[k + 1].d < d) k += 1; const [p, r] = [rows[k], rows[k + 1]]; return p[face][key] + ((r[face][key] - p[face][key]) * (d - p.d)) / (r.d - p.d); };
      const turn = label === 'C' || label === 'D' ? -1 : 1; // WRC 537's sign of shear
      const point = (place, face, value) => { const [x, h, xh] = [value('x'), value('h'), turn * value('xh')]; return { place, location: `${label}${face}`, longitudinal: x, circumferential: h, shear: xh, stressIntensity: tresca(x, h, xh) }; };
      const weld = ((label === 'C' || label === 'D') && beside) || { toe: g.toe, t: g.Tpad, readable: true };
      for (const face of ['u', 'l']) {
        edge.push(point('EDGE', face, (key) => at(0, face, key)));
        hot.push(point('WELD', face, (key) => (weld.readable ? 1.67 * at(weld.toe + 0.4 * weld.t, face, key) - 0.67 * at(weld.toe + weld.t, face, key) : NaN)));
        if (g.pad) { const toe = g.toe + g.pad.width; hot.push(point('PAD_EDGE', face, (key) => 1.67 * at(toe + 0.4 * shell.T, face, key) - 0.67 * at(toe + shell.T, face, key))); }
      }
    }
    return { edge, hot, ...(g.kind === 'BLOCK' ? { round: roundToe(a, u, loadCaseId) } : {}) };
  };
}
