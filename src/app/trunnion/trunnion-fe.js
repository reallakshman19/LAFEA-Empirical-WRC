/**
 * Pipe trunnion (dummy leg), the FE cross-check: a shell model of the pipe and the trunnion tube welded to it, for any
 * trunnion up to nearly the pipe's size. Beside the hand checks, never changing them (decision 7: FE and empirical
 * apart). Solved with the LAFEA.4 shell core (CST + DKT triangles, 5 DOF per node); the shared solver is not changed.
 *
 * Why a model of its own: the nozzle cross-check (lafea/nozzle-shell.js) puts a rigid round plug on the shell, its
 * edge a circle on the unrolled shell. That is fine up to WRC 537's β 0.5. A larger trunnion meets the pipe on a saddle:
 * around the pipe its weld line reaches Rm·asin(r/Rm), not r (5 % more at β 0.5, 24 % at r = 0.9·Rm), and the tube
 * itself is flexible. Here both are modelled.
 *
 * The model (x along the pipe, z the trunnion's axis, radial to the pipe at the top; y = x × z... around the pipe):
 *  - the pipe: a cylindrical shell of mean radius Rm = (OD − T)/2, T the corroded wall, clamped at both ends;
 *    on the unrolled shell (s = Rm·θ, x) a polar patch around the trunnion inside a square of half-size a, and a graded
 *    structured grid over the rest of the full circumference and length (as the nozzle model);
 *  - the patch's first ring is the true intersection of the trunnion's mid-surface (radius rt) with the pipe's:
 *    s = Rm·asin(rt·cos φ / Rm), x = rt·sin φ. Rings grow from it by offsets (fine at the weld), then blend to the square;
 *  - the pad (optional): the pipe shell made one shell of the pipe's and the pad's thickness, as Kellogg takes it, out
 *    to the pad's edge, which is the trunnion's outside surface plus the pad width, measured along the shell;
 *  - inside the weld line: the pipe wall (and pad) for a hollow trunnion; a near-rigid plug for a solid one;
 *  - the trunnion: a cylindrical shell of mid radius rt and wall tw from the intersection up to its end, the load point,
 *    `arm` above the pipe's outside surface; a solid trunnion is a tube of wall ro/2 (stiff; the plug carries it);
 *  - joints: the tube's foot nodes and the pipe's first-ring nodes are the same points, joined by exact rigid links
 *    (three translations and three rotations shared; no springs, no drilling stiffness). The tube's end ring is one
 *    rigid cap, where the loads go in.
 * Six unit cases share one factorisation: FA (along the trunnion, away from the pipe), FL (along the pipe), FC (around
 * it), each 1 kN at the end; and ML (about the circumferential axis, bending along the pipe), MC (about the pipe axis)
 * and MT (about the trunnion axis), each 1 kN·m on the cap.
 *
 * What it gives, per unit case:
 *  - the hot-spot stress on the pipe at the four WRC axis points (A, B along the pipe, C, D around it), outside and
 *    inside, at the trunnion weld toe and at the pad's edge: the IIW extrapolation from 0.4·t and 1.0·t beyond the toe
 *    (t the shell's thickness there) of the element stresses along the axis; the toe at the trunnion's outside surface
 *    (no weld leg modelled), and beside the trunnion (C, D) where the two outside surfaces meet (toeBeside); each with the pipe's own beam stress taken away, the beam stress read from the FE's own
 *    section forces far from the trunnion (as the shoe model does), so what is left is what Kellogg and WRC 537 compute;
 *  - the cap's rotation, for the local flexibility (EPRI TR-110162's k);
 *  - force and moment equilibrium, and strain energy against the work done.
 * Limits: TRUNNION_FE_LIMITS. Pure; no DOM. Units: mm, N, MPa.
 *
 * Options for the branch connection (src/app/branch/branch-fe.js), each off by default:
 * `weldLeg` puts a fillet weld's two toes on the mesh and reads the hot spots from its toe; `weldLink: 'RIGID'` also joins
 * the shells over the whole leg instead of at the intersection only: the stiff end of a sensitivity, never the default.
 * `open` (a hollow tube over a hole: nothing inside the weld line), `runEnds: 'one'` (only the end at x = 0 clamped,
 * the other a rigid ring), `tubeStep` and `runStep` (caps on the element length along the tube and the pipe, mm).
 * `station` puts the attachment that far from the x = 0 end of a pipe exactly `pipeLength` long (the WRC 537 tab, wrc/wrc-weld-run.js); without
 * it, it stands in the middle of a pipe made long enough. Every case also reads `junction`: the largest stress intensity in the elements touching the weld line, pipe and tube side,
 * and for an open branch without a pad `junction.beside`: the largest one wall-overlap away from it (besideReader).
 */
import { BASE_LIMITATIONS, CANONICAL_UNITS, DOFS, FORMULATION, MODEL_SCHEMA, RESULT_REQUEST, createCanonicalLocalShellModel } from '../../core/local-shell/index.js';
import { buildShellElementEvidence } from '../../core/local-shell/element.js';
import { recoverElement } from '../../core/local-shell/recovery.js';
import { generalizedTotals } from '../../core/local-shell/loads.js';
import { expandOffset, reduceElement } from '../../core/local-shell/offset-coupling.js';
import { assembleSparseSymmetric } from '../../core/lafea-linear-solve/index.js';
import { qualificationProfile } from '../lafea/nozzle-shell.js';
import { factorNestedDissection } from '../shoe/shoe-fe-solve.js';
import { gradedPoints, groupTransform, legDirection, tresca } from '../shoe/shoe-fe.js';
import { toeRound } from './toe-round.js';

export const TRUNNION_FE_E = 200000;
/** The longest default tube element, as a share of the trunnion's outside diameter (as the branch model's 0.1·do). */
export const TRUNNION_TUBE_STEP = 0.1;
export const TRUNNION_FE_NU = 0.3;
/** Mesh levels for the mesh study: grid divisions per patch side (4n nodes round each ring), the finest ring step as
 * a share of the thinnest wall, and the element growth. */
export const TRUNNION_FE_LEVELS = Object.freeze([
  Object.freeze({ n: 12, fine: 0.5, growth: 1.35, tubeLevels: 10 }),
  Object.freeze({ n: 16, fine: 0.35, growth: 1.3, tubeLevels: 14 }),
  Object.freeze({ n: 24, fine: 0.25, growth: 1.25, tubeLevels: 18 }),
]);
/** How a fillet weld (`weldLeg`) joins the two shells: at the intersection only, or as a rigid piece over both its legs. */
export const WELD_LINK = Object.freeze({ LINE: 'LINE', RIGID: 'RIGID' });
/** The least pipe on each side of a placed trunnion's centre (`station`), times the half size of its patch of mesh. */
export const STATION_ROOM = 1.2;
/** The largest trunnion the model takes: its mid radius at most this share of the pipe's mean radius. */
export const TRUNNION_FE_MAX_RATIO = 0.95;
export const TRUNNION_FE_LIMITS = Object.freeze([
  'Linear elastic thin shells (CST + DKT triangles). No weld bead: the toe is placed at the trunnion\'s outside surface, and beside the trunnion (C, D) where that surface meets the outside of the pipe or its pad.',
  'The pad is one shell with the pipe (their thicknesses added), as Kellogg takes it: no gap and no pad-edge weld of its own.',
  'A solid trunnion is a stiff tube with a near-rigid plug in the pipe under it; a hollow one is its own tube on the pipe wall.',
  'The pipe is clamped at both ends; its beam bending is read from the model\'s own section forces away from the trunnion and taken away.',
  `The trunnion's mid radius must be at most ${TRUNNION_FE_MAX_RATIO} of the pipe's mean radius: an equal-size trunnion is not modelled.`,
  'No pressure in the FE: compare with the hand checks\' stresses without their pressure term.',
]);

const UNIT_FORCE = 1000; // N
const UNIT_MOMENT = 1e6; // N·mm
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** The model's geometry from the inputs (mm): pipe OD, corroded wall T, trunnion OD and wall (0: solid), arm, pad. */
export function trunnionFeGeometry(input) {
  const OD = num(input.pipeOutsideDiameter);
  const T = num(input.pipeWall);
  const d = num(input.trunnionOutsideDiameter);
  const tw0 = num(input.trunnionWall) || 0;
  const H = num(input.arm);
  const pad = input.pad && num(input.pad.width) > 0 && num(input.pad.thickness) > 0 ? { width: num(input.pad.width), thickness: num(input.pad.thickness) } : null;
  const Rm = (OD - T) / 2;
  const ro = d / 2;
  // An open branch (src/app/branch): a hollow tube on a hole in the pipe; nothing inside the weld line.
  const open = input.open === true;
  const solid = !open && !(tw0 > 0);
  const rt = solid ? ro : ro - tw0 / 2;
  const tw = solid ? ro / 2 : tw0;
  const Tpad = pad ? T + pad.thickness : T;
  // A fillet weld's legs on the model: along the pipe from the trunnion's outside surface, up the trunnion from the
  // outside surface of the pipe (or pad), both measured from the mid-surface intersection. 0: no weld in the model.
  const leg = num(input.weldLeg) > 0 ? num(input.weldLeg) : 0;
  const weld = leg ? { leg, link: input.weldLink === WELD_LINK.RIGID ? WELD_LINK.RIGID : WELD_LINK.LINE, along: ro - rt + leg, up: Tpad / 2 + leg } : null;
  return { OD, Ro: OD / 2, T, Rm, d, ro, rt, tw, solid, open, H, pad, Tpad, weld, runEnds: input.runEnds === 'one' ? 'one' : 'both' };
}

/** Problems that stop the model, as sentences. */
export function trunnionFeProblems(input) {
  const g = trunnionFeGeometry(input);
  const out = [];
  if (!(g.OD > 0) || !(g.T > 0) || g.T >= g.OD / 2) out.push('The pipe needs an outside diameter and a corroded wall more than 0, the wall less than half the diameter.');
  if (!(g.d > 0)) out.push('Enter the trunnion outside diameter.');
  if (g.open && !(num(input.trunnionWall) > 0)) out.push('An open branch needs its wall thickness.');
  if (!g.solid && !(g.tw < g.ro)) out.push('The trunnion wall must be less than half its diameter.');
  if (!(g.H > 0)) out.push('The trunnion length from the pipe surface to the load must be more than 0 for the FE model.');
  if (num(input.weldLeg) < 0) out.push('The weld leg must be more than 0, or left out.');
  if (input.weldLink !== undefined && !Object.values(WELD_LINK).includes(input.weldLink)) out.push(`The weld link must be one of ${Object.values(WELD_LINK).join(', ')}.`);
  if (input.weldLink === WELD_LINK.RIGID && !g.weld) out.push('A rigid weld needs its leg.');
  if (g.weld && g.pad && !(g.weld.leg < g.pad.width)) out.push('The weld leg must be shorter than the pad\'s width.');
  if (g.weld && !(g.weld.leg < g.H)) out.push('The weld leg must be shorter than the trunnion.');
  if (out.length) return out;
  if (!(g.rt <= TRUNNION_FE_MAX_RATIO * g.Rm)) out.push(`The trunnion is too large for this model: its mid radius ${g.rt.toFixed(1)} mm is more than ${TRUNNION_FE_MAX_RATIO} of the pipe's mean radius ${g.Rm.toFixed(1)} mm.`);
  return out;
}

/** Mid-surface intersection on the unrolled pipe, at angle φ round the trunnion: [s, x − xc]. */
export function saddlePoint(Rm, r, phi) {
  return [Rm * Math.asin((r * Math.cos(phi)) / Rm), r * Math.sin(phi)];
}

/** The patch of mesh round the trunnion (mm, the geometry above): the weld line, the last toe's place, and the patch's half size. */
function patchOf({ Rm, T, rt, ro, pad, Tpad, weld }) {
  // The toe offsets from the mid-surface weld line (along the shell): the trunnion's outside surface, the pad's edge.
  // With a weld leg the toe is at the end of the leg.
  const toeWeld = weld ? weld.along : ro - rt;
  const toePad = pad ? ro - rt + pad.width : null;
  // The zone of offset rings: past the last toe by 1.5 times its wall, so the IIW points (0.4·t, 1.0·t) lie inside it.
  const zoneEnd = pad ? toePad + 1.5 * T : toeWeld + 1.5 * Tpad;
  const sEdge = Rm * Math.asin(Math.min(1, rt / Rm));
  const reach = Math.max(sEdge, rt) + zoneEnd;
  return { toeWeld, toePad, zoneEnd, sEdge, reach, a: Math.min(0.85 * Math.PI * Rm, Math.max(2.5 * rt, 1.5 * reach)) };
}

/** The sentence that refuses a pad with no room round the pipe, or ''. For inputs that trunnionFeProblems lets through. */
export function padReachProblem(input) {
  const { a, reach } = patchOf(trunnionFeGeometry(input));
  return a > 1.15 * reach ? '' : 'The pad reaches too far round the pipe for this model: make it narrower.';
}

/** The mesh and everything the solve and the reading need. */
export function buildTrunnionFe(input, { level = 1 } = {}) {
  const problems = trunnionFeProblems(input);
  if (problems.length) throw new Error(problems.join(' '));
  const lv = TRUNNION_FE_LEVELS[level];
  if (!lv) throw new Error(`Mesh level ${level} is not one of 0 to ${TRUNNION_FE_LEVELS.length - 1}.`);
  const g = trunnionFeGeometry(input);
  const { Rm, T, rt, tw, solid, H, pad, Tpad } = g;
  const tMin = Math.min(T, solid ? T : tw);
  const fine = lv.fine * tMin;
  const n = lv.n;
  const m = 4 * n;
  const { weld } = g;
  const { toeWeld, toePad, zoneEnd, a } = patchOf(g);
  const tooFar = padReachProblem(input);
  if (tooFar) throw new Error(tooFar);
  const Lmin = 2 * a + g.OD;
  const placed = Number.isFinite(input.station);
  const L = Number.isFinite(input.pipeLength) && (placed || input.pipeLength >= Lmin) ? input.pipeLength : Math.ceil((2 * a + 4 * g.OD) / 10) * 10;
  const xc = placed ? input.station : L / 2;
  if (placed && !(Math.min(xc, L - xc) >= STATION_ROOM * a)) throw new Error(`The trunnion is too near the end of the pipe for this model: it needs ${Math.ceil(STATION_ROOM * a)} mm of pipe on each side of its centre.`);

  // Grid lines (s periodic over the full circumference, x over the length), as the nozzle model.
  // Optional caps on the element length (mm): along the pipe away from the patch, and along the tube. The defaults are
  // 0.5·Rm along the pipe, and along the tube the finer of lv.tubeLevels steps and TRUNNION_TUBE_STEP·d (see below).
  const runStep = Number.isFinite(input.runStep) && input.runStep > 0 ? Math.min(input.runStep, 0.5 * Rm) : 0.5 * Rm;
  const patchLine = (center) => Array.from({ length: n + 1 }, (_, k) => center - a + (2 * a * k) / n);
  const h0 = (2 * a) / n;
  const grow = (start, end) => {
    const out = [];
    let step = h0 * lv.growth;
    let pos = start;
    const dir = Math.sign(end - start);
    while (Math.abs(end - pos) > step * 1.5) {
      pos += dir * step;
      out.push(pos);
      step = Math.min(step * lv.growth, runStep);
    }
    return out;
  };
  const sPatch = patchLine(0);
  const sLines = [-Math.PI * Rm, ...grow(-a, -Math.PI * Rm).reverse(), ...sPatch, ...grow(a, Math.PI * Rm)];
  const xPatch = patchLine(xc);
  const xLines = [0, ...grow(xc - a, 0).reverse(), ...xPatch, ...grow(xc + a, L), L];

  const nodes = [];
  const index = new Map();
  const put = (nodeId, position, director, b1, part) => {
    index.set(nodeId, nodes.length);
    nodes.push({ nodeId, position, director, rotationBasis1: b1, rotationBasis2: cross(director, b1), sourceReference: part });
    return nodeId;
  };
  const pipeNode = (id, s, x) => {
    const th = s / Rm;
    return put(id, [x, Rm * Math.sin(th), Rm * Math.cos(th)], [0, Math.sin(th), Math.cos(th)], [1, 0, 0], 'pipe');
  };
  const ns = sLines.length;
  const gridId = (i, j) => `G:${(i + ns) % ns}:${j}`;
  const iPatch0 = sLines.indexOf(sPatch[0]);
  const jPatch0 = xLines.indexOf(xPatch[0]);
  const insidePatch = (i, j) => i > iPatch0 && i < iPatch0 + n && j > jPatch0 && j < jPatch0 + n;
  for (let i = 0; i < ns; i += 1) for (let j = 0; j < xLines.length; j += 1) if (!insidePatch(i, j)) pipeNode(gridId(i, j), sLines[i], xLines[j]);

  const square = [];
  for (let k = 0; k < n; k += 1) square.push([iPatch0 + k, jPatch0]);
  for (let k = 0; k < n; k += 1) square.push([iPatch0 + n, jPatch0 + k]);
  for (let k = 0; k < n; k += 1) square.push([iPatch0 + n - k, jPatch0 + n]);
  for (let k = 0; k < n; k += 1) square.push([iPatch0, jPatch0 + n - k]);
  // φ of each column: the square node's angle in (s, x); the weld line point at that φ.
  const phis = square.map(([i, j]) => Math.atan2(xLines[j] - xc, sLines[i]));
  const edge = phis.map((phi) => saddlePoint(Rm, rt, phi));
  const unit = edge.map(([s, x]) => { const l = Math.hypot(s, x); return [s / l, x / l]; });

  // Offset rings: 0 at the weld line, fine at the toes, the toes exact, out to zoneEnd; then blended to the square.
  const keyOffsets = [0, toeWeld, ...(pad ? [toePad] : []), zoneEnd].filter((v, k, arr) => arr.indexOf(v) === k).sort((p, q) => p - q);
  const offsets = [];
  for (let k = 0; k < keyOffsets.length - 1; k += 1) {
    offsets.push(keyOffsets[k], ...gradedPoints(keyOffsets[k], keyOffsets[k + 1], fine, Math.max(fine, 0.5 * T), lv.growth));
  }
  offsets.push(zoneEnd);
  const ringIds = offsets.map((d, k) => edge.map(([s, x], q) => pipeNode(`R:${k}:${q}`, s + d * unit[q][0], xc + x + d * unit[q][1])));
  const blendRings = Math.max(4, Math.round(lv.n / 2));
  const last = offsets.length - 1;
  for (let k = 1; k <= blendRings; k += 1) {
    if (k === blendRings) { ringIds.push(square.map(([i, j]) => gridId(i, j))); continue; }
    const t = (k / blendRings) ** 1.4;
    ringIds.push(square.map(([i, j], q) => {
      const s0 = edge[q][0] + zoneEnd * unit[q][0];
      const x0 = xc + edge[q][1] + zoneEnd * unit[q][1];
      return pipeNode(`B:${k}:${q}`, s0 + t * (sLines[i] - s0), x0 + t * (xLines[j] - x0));
    }));
  }
  // Plug rings inside the weld line: the trunnion's cross-section circle at fractions of rt, projected on the pipe.
  // An open branch has none: the pipe has a hole there.
  const plugRings = g.open ? 0 : Math.max(3, Math.round(lv.n / 4));
  const plugIds = [ringIds[0]];
  for (let k = 1; k <= plugRings; k += 1) {
    const f = 1 - k / (plugRings + 1);
    plugIds.push(phis.map((phi, q) => { const [s, x] = saddlePoint(Rm, f * rt, phi); return pipeNode(`I:${k}:${q}`, s, xc + x); }));
  }
  const centre = g.open ? null : pipeNode('CENTRE', 0, xc);

  const elements = [];
  const tri = (elementId, ids, part, thickness) => {
    const [p, q, r] = ids.map((id) => nodes[index.get(id)]);
    const normal = cross(sub(q.position, p.position), sub(r.position, p.position));
    const d = add(add(p.director, q.director), r.director);
    elements.push({ elementId, nodeIds: dot(normal, d) > 0 ? ids : [ids[0], ids[2], ids[1]], materialId: 'steel', thickness, sourceReference: part });
  };
  const quad = (id, q4, part, thickness) => { tri(`${id}:a`, [q4[0], q4[1], q4[2]], part, thickness); tri(`${id}:b`, [q4[0], q4[2], q4[3]], part, thickness); };
  for (let i = 0; i < ns; i += 1) {
    for (let j = 0; j < xLines.length - 1; j += 1) {
      if (i >= iPatch0 && i < iPatch0 + n && j >= jPatch0 && j < jPatch0 + n) continue;
      quad(`Q:${i}:${j}`, [gridId(i, j), gridId(i + 1, j), gridId(i + 1, j + 1), gridId(i, j + 1)], 'pipe', T);
    }
  }
  // Ring quads: between ring k and k+1. Thickness: with the pad (pipe + pad) up to the pad's edge, the pipe beyond.
  const ringOffset = (k) => (k <= last ? offsets[k] : Infinity);
  for (let k = 0; k < ringIds.length - 1; k += 1) {
    const mid = (ringOffset(k) + ringOffset(k + 1)) / 2;
    const th = pad && mid < toePad ? Tpad : T;
    for (let q = 0; q < m; q += 1) {
      const q1 = (q + 1) % m;
      quad(`RQ:${k}:${q}`, [ringIds[k][q], ringIds[k + 1][q], ringIds[k + 1][q1], ringIds[k][q1]], 'pipe', th);
    }
  }
  const plugThickness = solid ? 20 * Tpad : Tpad;
  for (let k = 0; k < plugIds.length - 1; k += 1) {
    for (let q = 0; q < m; q += 1) quad(`PQ:${k}:${q}`, [plugIds[k + 1][q], plugIds[k][q], plugIds[k][(q + 1) % m], plugIds[k + 1][(q + 1) % m]], 'pipe', plugThickness);
  }
  const innermost = plugIds.at(-1);
  if (centre) for (let q = 0; q < m; q += 1) tri(`PC:${q}`, [centre, innermost[q], innermost[(q + 1) % m]], 'pipe', plugThickness);

  // The trunnion tube: columns at the same φ as the weld line, levels from its foot to the end (fine at the foot).
  const zTop = g.Ro + H;
  const foot = edge.map(([s]) => Rm * Math.cos(s / Rm));
  const longest = zTop - Math.min(...foot);
  // Tube elements longer than about a tenth of its diameter lock in bending (CST triangles act as webs), which made a
  // small tube up to 25 % stiffer than a beam (docs/BRANCH.md, finding 1); the default caps them at TRUNNION_TUBE_STEP·d.
  const defaultTubeStep = Math.min(longest / lv.tubeLevels, TRUNNION_TUBE_STEP * g.d);
  const tubeStep = Number.isFinite(input.tubeStep) && input.tubeStep > 0 ? Math.min(input.tubeStep, longest / lv.tubeLevels) : defaultTubeStep;
  // With a weld leg: a level at the leg's end on every column (the same height there), the rest in proportion above it.
  const up = weld ? weld.up : 0;
  const steps = weld ? [0, ...gradedPoints(0, up, fine, fine, lv.growth), up] : [0];
  const levels = [...steps, ...gradedPoints(up, longest, fine, Math.max(fine, tubeStep), lv.growth), longest].map((v) => v / longest);
  const height = (q, u) => {
    const length = zTop - foot[q];
    const z = u * longest;
    if (!weld) return length * u;
    return z <= up ? z : up + ((z - up) * (length - up)) / (longest - up);
  };
  const tubeId = (q, j) => `T:${q}:${j}`;
  phis.forEach((phi, q) => {
    const director = [Math.sin(phi), Math.cos(phi), 0];
    const [s, x] = edge[q];
    const y = Rm * Math.sin(s / Rm);
    for (const [j, u] of levels.entries()) put(tubeId(q, j), [xc + x, y, foot[q] + height(q, u)], director, [0, 0, 1], 'trunnion');
  });
  for (let q = 0; q < m; q += 1) {
    const q1 = (q + 1) % m;
    for (let j = 0; j < levels.length - 1; j += 1) quad(`TQ:${q}:${j}`, [tubeId(q, j), tubeId(q1, j), tubeId(q1, j + 1), tubeId(q, j + 1)], 'trunnion', tw);
  }

  // Joints: the tube's foot with the pipe's first ring (same points), and the cap (the tube's end ring).
  const groups = [];
  for (let q = 0; q < m; q += 1) groups.push([index.get(ringIds[0][q]), index.get(tubeId(q, 0))]);
  const cap = phis.map((_, q) => index.get(tubeId(q, levels.length - 1)));
  groups.push(cap);
  for (const [p, q] of groups.slice(0, m)) {
    if (Math.hypot(...sub(nodes[p].position, nodes[q].position)) > 1e-6 * g.OD) throw new Error('The trunnion foot does not meet the pipe at a mesh node.');
  }
  // The first free ring and tube level outside the weld (0 and 0 without one).
  const weldRing = weld ? offsets.findIndex((d) => d >= weld.along - 1e-9 * g.OD) : 0;
  const weldLevel = weld ? steps.length - 1 : 0;
  // A rigid weld: at each column its cross-section moves as one piece, from the intersection to both toes. It may still
  // twist round the joint: each node away from the intersection turns freely about its own leg (`twist`). A thin-shell
  // element allows no shear through the wall, so without that turn it resists the twist more and more as the mesh round
  // the weld gets finer (docs/FATIGUE.md section 11).
  const twist = new Map();
  if (weld?.link === WELD_LINK.RIGID) {
    for (let q = 0; q < m; q += 1) {
      for (let k = 1; k <= weldRing; k += 1) groups[q].push(index.get(ringIds[k][q]));
      for (let j = 1; j <= weldLevel; j += 1) groups[q].push(index.get(tubeId(q, j)));
      for (const i of groups[q].slice(2)) twist.set(i, legDirection(nodes[groups[q][0]], nodes[i]));
    }
  }
  // Both pipe ends clamped (default), or (runEnds 'one', the EPRI TR-110996 load cases 1–3) only the end at x = 0.
  const fixed = nodes.filter((node) => node.nodeId.startsWith('G:') && (Math.abs(node.position[0]) < 1e-9 || (g.runEnds === 'both' && Math.abs(node.position[0] - L) < 1e-9))).map((node) => node.nodeId);
  const capGroup = groups.length - 1;
  // With one end clamped, the other (x = L) is free but its section stays round and plane (a rigid ring), as a run end
  // that can carry the run-end loads of TR-110996's cases 4–6 must be.
  if (g.runEnds === 'one') groups.push(nodes.flatMap((node, i) => (node.nodeId.startsWith('G:') && Math.abs(node.position[0] - L) < 1e-9 ? [i] : [])));
  return {
    input, level, nodes, elements, groups, twist, fixed, index,
    geometry: { ...g, L, xc, a, n, m, ns, xLines, sLines, phis, edge, unit, offsets, toeWeld, toePad, zoneEnd, zTop, foot, tubeLevels: levels, tubeHeight: (q, j) => height(q, levels[j]), weldRing, weldLevel, load: [xc, 0, zTop], capGroup, ringCount: ringIds.length },
  };
}

/** Solves the six unit cases and reads the hot spots, the cap rotations and the checks. */
export function solveTrunnionFe(input, options = {}) {
  const fe = buildTrunnionFe(input, options);
  const { nodes, elements, groups, fixed, geometry: g } = fe;
  const source = {
    schema: MODEL_SCHEMA, modelIdentity: 'PIPE_TRUNNION_SHELL', modelVersion: '1', sourceAncestry: ['pipe-trunnion/1'], units: { ...CANONICAL_UNITS }, formulation: FORMULATION,
    nodes, elements, materials: [{ materialId: 'steel', elasticModulus: options.elasticModulus ?? TRUNNION_FE_E, poissonRatio: options.poissonRatio ?? TRUNNION_FE_NU, sourceReference: 'steel' }],
    constraints: fixed.flatMap((nodeId) => DOFS.map((dof) => ({ constraintId: `${nodeId}-${dof}`, nodeId, dof, value: 0, sourceReference: 'clamped pipe end' }))),
    loadCases: [{ loadCaseId: 'unit', sourceReference: 'unit', pressureLoads: [], nodalLoads: [] }],
    resultRequests: { ...RESULT_REQUEST, stressSurfaces: [...RESULT_REQUEST.stressSurfaces] }, qualificationProfile: qualificationProfile(), limitations: [...BASE_LIMITATIONS],
  };
  const model = createCanonicalLocalShellModel(source);
  const evidence = buildShellElementEvidence(model, options.normalRotation ? { normalRotation: options.normalRotation } : {});
  const mNodes = model.nodes;
  const nodeAt = new Map(mNodes.map((node, i) => [node.nodeId, i]));
  const mGroups = groups.map((grp) => grp.map((i) => nodeAt.get(nodes[i].nodeId)));
  const capIndex = g.capGroup;
  const place = (members, gi) => {
    const p = members[0].position;
    const s = g.Rm * Math.atan2(p[1], p[2]);
    // Tube nodes sit above the patch: placed on it, pushed out by their height, so the ordering still cuts sensibly.
    const lift = members[0].nodeId.startsWith('T:') ? Math.max(0, p[2] - g.Rm) : 0;
    const out = lift ? [p[0] + lift * Math.sign(p[0] - g.xc || 1), s + lift * Math.sign(s || 1)] : [p[0], s];
    return { at: out, last: gi === capIndex || members.some((x) => x.nodeId.startsWith('G:0:')) };
  };
  const mTwist = new Map([...fe.twist].map(([i, axis]) => [nodeAt.get(nodes[i].nodeId), axis]));
  const transform = groupTransform(mNodes, mGroups, fixed, place, mTwist);
  const dofIndex = new Map(mNodes.flatMap((node, i) => DOFS.map((dof, j) => [`${node.nodeId}:${dof}`, 5 * i + j])));
  const contributions = evidence.map((e) => reduceElement(transform, e.globalDofOrdering.map((d) => dofIndex.get(d)), e.globalStiffness)).filter((c) => c.indices.length);
  const K = assembleSparseSymmetric(transform.size, contributions);
  const diagonal = K.rows.map((row, i) => row.get(i) ?? 0);
  if (diagonal.some((v) => !(v > 0))) throw new Error('The trunnion model has a part that nothing holds (a zero stiffness).');
  const sc = diagonal.map((v) => 1 / Math.sqrt(v));
  const scaled = K.rows.map((row, i) => new Map([...row].map(([j, v]) => [j, v * sc[i] * sc[j]])));
  const solve = factorNestedDissection(K.size, scaled, transform.blocks);
  const capStart = transform.start.get(capIndex);
  const capRef = transform.ref[capIndex];
  const unitCases = {
    FA: { F: [0, 0, UNIT_FORCE], M: [0, 0, 0] },
    FL: { F: [UNIT_FORCE, 0, 0], M: [0, 0, 0] },
    FC: { F: [0, UNIT_FORCE, 0], M: [0, 0, 0] },
    ML: { F: [0, 0, 0], M: [0, UNIT_MOMENT, 0] },
    MC: { F: [0, 0, 0], M: [UNIT_MOMENT, 0, 0] },
    MT: { F: [0, 0, 0], M: [0, 0, UNIT_MOMENT] },
  };
  const positions = new Map(mNodes.map((node) => [node.nodeId, node.position]));
  const elementNodes = new Map(model.elements.map((e) => [e.elementId, e.nodeIds]));
  const pipeEvidence = evidence.filter((e) => e.elementId.startsWith('RQ:') || e.elementId.startsWith('Q:'));
  const fixedSet = new Set(fixed);
  const beside = besideReader(g, evidence, elementNodes, positions);
  const byElement = new Map(evidence.map((e) => [e.elementId, e]));
  const cases = {};
  for (const [name, { F, M: M0 }] of Object.entries(unitCases)) {
    const f = Array(transform.size).fill(0);
    const M = add(M0, cross(sub(g.load, capRef), F));
    for (let j = 0; j < 3; j += 1) { f[capStart + j] += F[j]; f[capStart + 3 + j] += M[j]; }
    const q = solve(f.map((v, i) => v * sc[i])).map((v, i) => v * sc[i]);
    const u = expandOffset(transform, q);
    const full = Array(u.length).fill(0);
    let energy = 0;
    for (const e of evidence) {
      const ids = e.globalDofOrdering.map((d) => dofIndex.get(d));
      for (let i = 0; i < ids.length; i += 1) {
        let s = 0;
        for (let k = 0; k < ids.length; k += 1) s += e.globalStiffness[i][k] * u[ids[k]];
        full[ids[i]] += s;
        energy += 0.5 * u[ids[i]] * s;
      }
    }
    const support = full.map((v, i) => (fixedSet.has(mNodes[Math.floor(i / 5)].nodeId) ? v : 0));
    const totals = generalizedTotals(mNodes, support);
    const applied = { force: F, moment: add(M0, cross(g.load, F)) };
    const work = 0.5 * q.reduce((s, v, i) => s + v * f[i], 0);
    const stress = new Map();
    for (const e of pipeEvidence) {
      const r = recoverElement(e, { dofIndex }, u, { loadCaseId: name });
      const c = centroid(elementNodes.get(e.elementId), positions);
      const th = Math.atan2(c[1], c[2]);
      const hoop = [0, Math.cos(th), -Math.sin(th)];
      const value = { c };
      for (const [key, surface] of [['out', 'TOP'], ['in', 'BOTTOM']]) {
        const s = averageSurface(r, surface);
        const [la, lb] = inPlane([1, 0, 0], e.localFrame);
        const [ca, cb] = inPlane(hoop, e.localFrame);
        value[key] = { x: project(s, la, lb), h: project(s, ca, cb), xh: la * ca * s.sigmaX + lb * cb * s.sigmaY + (la * cb + lb * ca) * s.tauXY };
      }
      stress.set(e.elementId, value);
    }
    const beam = beamFromSections(g, stress);
    // Every hot spot round the weld, on both sides of it: only where the weld is a rigid piece, whose ends are the toes (docs/FATIGUE.md section 9).
    const round = g.weld?.link !== WELD_LINK.RIGID ? null : toeRound(g, { pipe: (id) => stress.get(id), tube: tubeStress(g, byElement, elementNodes, positions, dofIndex, u, name) });
    const junction = { ...junctionPeaks(g, evidence, dofIndex, u, name), beside: beside ? beside(dofIndex, u, name) : null };
    cases[name] = {
      equilibrium: { force: add(applied.force, totals.force), moment: add(applied.moment, totals.moment), appliedForce: applied.force, appliedMoment: applied.moment },
      energy, work,
      cap: { translation: q.slice(capStart, capStart + 3), rotation: q.slice(capStart + 3, capStart + 6) },
      points: readPoints(g, stress, beam),
      ...(round ? { round } : {}),
      beamSections: beam.sides,
      junction,
    };
  }
  return {
    level: fe.level, solver: solve.evidence,
    mesh: { nodes: nodes.length, elements: elements.length, unknowns: transform.size, aroundTrunnion: g.m, pipeLength: g.L },
    geometry: { Rm: g.Rm, T: g.T, Tpad: g.Tpad, rt: g.rt, ro: g.ro, tw: g.tw, solid: g.solid, open: g.open, runEnds: g.runEnds, OD: g.OD, d: g.d, H: g.H, L: g.L, a: g.a, toeWeld: g.toeWeld, toePad: g.toePad, weld: g.weld, beside: toeBeside(g), beta: (0.875 * g.ro) / g.Rm, dOverD: g.d / g.OD },
    units: { force: 'per 1 kN (FA, FL, FC)', moment: 'per 1 kN·m (ML, MC, MT)', stress: 'MPa' },
    cases, limits: [...TRUNNION_FE_LIMITS],
  };
}

const unreadPoint = (place, location) => ({
  place, location, longitudinal: NaN, circumferential: NaN, shear: NaN, beamLongitudinal: NaN, totalLongitudinal: NaN, stressIntensity: NaN,
  section: { longitudinal: NaN, circumferential: NaN, shear: NaN },
});
/** Whether a result has a stress at every weld toe point: false when the toe beside the trunnion cannot be read. */
export const weldToeRead = (result) => Object.values(result.cases)[0].points.every((p) => p.place !== 'WELD' || Number.isFinite(p.stressIntensity));

/**
 * The largest stress intensity (Tresca, at either surface, element average) in the elements that touch the weld line:
 * the pipe's first ring and the tube's first level. Total stress, nothing taken away. EPRI TR-110996 does not read its C
 * here but a little away from the intersection: besideReader. With a weld leg: the first elements outside its two toes.
 */
function junctionPeaks(g, evidence, dofIndex, u, loadCaseId) {
  const out = {};
  for (const [part, prefix] of [['pipe', `RQ:${g.weldRing}:`], ['tube', 'TQ:']]) {
    let best = { stressIntensity: 0, elementId: null, surface: null };
    for (const e of evidence) {
      if (!e.elementId.startsWith(prefix)) continue;
      if (part === 'tube' && Number(e.elementId.split(':')[2]) !== g.weldLevel) continue;
      const r = recoverElement(e, { dofIndex }, u, { loadCaseId });
      for (const surface of ['TOP', 'BOTTOM']) {
        const s = averageSurface(r, surface);
        const si = tresca(s.sigmaX, s.sigmaY, s.tauXY);
        if (si > best.stressIntensity) best = { stressIntensity: si, elementId: e.elementId, surface: surface === 'TOP' ? 'outside' : 'inside' };
      }
    }
    out[part] = best;
  }
  return out;
}

/**
 * An open branch without a pad: the largest stress intensity where EPRI TR-110996 reads it (section 2.6 and Figure 2-5,
 * pages 2-9 and 2-10): along the run half the branch's wall from the intersection of the mid-surfaces, up the branch
 * half the run's wall. The stress at the intersection itself is left out there as unreliable. Those two points are the
 * edges of the metal the two walls share. Each quad's two triangles are averaged in the shell's own directions (along
 * and around), and the components run straight between the quads' middles on either side of the point, column by column.
 * With a pad the report gives no point, and its models have no weld leg, so there is no reading (null).
 */
function besideReader(g, evidence, elementNodes, positions) {
  if (!g.open || g.pad || g.weld) return null;
  const at = { pipe: g.tw / 2, tube: g.T / 2 };
  const byId = new Map(evidence.map((e) => [e.elementId, e]));
  const middles = (list) => list.slice(1).map((v, k) => (v + list[k]) / 2);
  const bracket = (mids, target) => {
    const k = Math.max(0, mids.findIndex((v) => v >= target) - 1);
    const share = (target - mids[k]) / (mids[k + 1] - mids[k]);
    if (!(share >= 0 && share <= 1)) throw new Error(`No mesh rows on both sides of ${target} mm from the weld line.`);
    return { k, share };
  };
  const pipe = bracket(middles(g.offsets), at.pipe);
  const columns = Array.from({ length: g.m }, (_, q) => {
    const length = g.zTop - (g.foot[q] + g.foot[(q + 1) % g.m]) / 2;
    const tube = bracket(middles(g.tubeLevels.map((v) => v * length)), at.tube);
    return {
      pipe: { share: pipe.share, quads: [`RQ:${pipe.k}:${q}`, `RQ:${pipe.k + 1}:${q}`] },
      tube: { share: tube.share, quads: [`TQ:${q}:${tube.k}`, `TQ:${q}:${tube.k + 1}`] },
    };
  });
  return (dofIndex, u, loadCaseId) => {
    const quadStress = (id, part, surface) => {
      const sum = { sigmaX: 0, sigmaY: 0, tauXY: 0 };
      for (const half of ['a', 'b']) {
        const e = byId.get(`${id}:${half}`);
        const s = averageSurface(recoverElement(e, { dofIndex }, u, { loadCaseId }), surface);
        const c = centroid(elementNodes.get(e.elementId), positions);
        const angle = part === 'pipe' ? Math.atan2(c[1], c[2]) : Math.atan2(c[0] - g.xc, c[1]);
        const [along, around] = part === 'pipe' ? [[1, 0, 0], [0, Math.cos(angle), -Math.sin(angle)]] : [[0, 0, 1], [Math.cos(angle), -Math.sin(angle), 0]];
        const [la, lb] = inPlane(along, e.localFrame);
        const [ca, cb] = inPlane(around, e.localFrame);
        sum.sigmaX += project(s, la, lb) / 2;
        sum.sigmaY += project(s, ca, cb) / 2;
        sum.tauXY += (la * ca * s.sigmaX + lb * cb * s.sigmaY + (la * cb + lb * ca) * s.tauXY) / 2;
      }
      return sum;
    };
    const out = {};
    for (const part of ['pipe', 'tube']) {
      let best = { stressIntensity: 0, column: null, surface: null };
      for (const [q, column] of columns.entries()) {
        const { share, quads } = column[part];
        for (const surface of ['TOP', 'BOTTOM']) {
          const [a, b] = quads.map((id) => quadStress(id, part, surface));
          const v = (key) => a[key] + share * (b[key] - a[key]);
          const si = tresca(v('sigmaX'), v('sigmaY'), v('tauXY'));
          if (si > best.stressIntensity) best = { stressIntensity: si, column: q, surface: surface === 'TOP' ? 'outside' : 'inside' };
        }
      }
      out[part] = { ...best, distance: at[part] };
    }
    return out;
  };
}

/** One tube element's stress up the tube (x), round it (h) and the shear, on both faces, worked out when it is asked for. */
function tubeStress(g, byElement, elementNodes, positions, dofIndex, u, loadCaseId) {
  const kept = new Map();
  return (id) => {
    if (!kept.has(id)) {
      const e = byElement.get(id);
      const r = recoverElement(e, { dofIndex }, u, { loadCaseId });
      const c = centroid(elementNodes.get(id), positions);
      const phi = Math.atan2(c[0] - g.xc, c[1]);
      const [ua, ub] = inPlane([0, 0, 1], e.localFrame); const [ca, cb] = inPlane([Math.cos(phi), -Math.sin(phi), 0], e.localFrame);
      kept.set(id, Object.fromEntries([['out', 'TOP'], ['in', 'BOTTOM']].map(([key, surface]) => { const s = averageSurface(r, surface); return [key, { x: project(s, ua, ub), h: project(s, ca, cb), xh: ua * ca * s.sigmaX + ub * cb * s.sigmaY + (ua * cb + ub * ca) * s.tauXY }]; })));
    }
    return kept.get(id);
  };
}

function centroid(ids, positions) {
  return [0, 1, 2].map((k) => ids.reduce((s, id) => s + positions.get(id)[k], 0) / ids.length);
}
function averageSurface(r, surface) {
  const sum = { sigmaX: 0, sigmaY: 0, tauXY: 0 };
  for (const p of r.integrationPoints) {
    const s = p.surfaces.find((row) => row.surface === surface).combinedStress;
    sum.sigmaX += s.sigmaX; sum.sigmaY += s.sigmaY; sum.tauXY += s.tauXY;
  }
  const k = r.integrationPoints.length;
  return { sigmaX: sum.sigmaX / k, sigmaY: sum.sigmaY / k, tauXY: sum.tauXY / k };
}
function inPlane(v, frame) {
  const a = dot(v, frame.ex);
  const b = dot(v, frame.ey);
  const l = Math.hypot(a, b);
  return [a / l, b / l];
}
const project = (s, a, b) => a * a * s.sigmaX + b * b * s.sigmaY + 2 * a * b * s.tauXY;

/**
 * The pipe's section forces (N, My, Mz) from the FE stresses on rings of grid elements at four stations, two each side
 * well away from the trunnion, and the beam stress at any point by a straight line through each side's two.
 */
function beamFromSections(g, stress) {
  const { xLines, sLines, L, xc, a, Rm, T } = g;
  const ns = sLines.length;
  const left = xc - a;
  const right = xc + a;
  const column = (x) => { let j = 0; while (j < xLines.length - 2 && xLines[j + 1] < x) j += 1; return j; };
  const ring = (j) => {
    let N = 0; let My = 0; let Mz = 0;
    for (let i = 0; i < ns; i += 1) {
      const s0 = sLines[i];
      const s1 = i + 1 < ns ? sLines[i + 1] : Math.PI * Rm;
      const ds = s1 - s0;
      for (const half of ['a', 'b']) {
        const v = stress.get(`Q:${i}:${j}:${half}`);
        if (!v) continue;
        const sx = (v.out.x + v.in.x) / 2;
        const f = (sx * T * ds) / 2; // two triangles share the cell
        N += f; My += f * v.c[2]; Mz -= f * v.c[1];
      }
    }
    return { x: (xLines[j] + xLines[j + 1]) / 2, N, My, Mz };
  };
  const sides = { left: [ring(column(left / 3)), ring(column((2 * left) / 3))], right: [ring(column(right + (L - right) / 3)), ring(column(right + (2 * (L - right)) / 3))] };
  const line = ([r1, r2], k, x) => r1[k] + ((r2[k] - r1[k]) * (x - r1.x)) / (r2.x - r1.x);
  const A = 2 * Math.PI * Rm * T;
  const I = Math.PI * Rm ** 3 * T;
  const stressAt = (x, y, z) => {
    const side = x < xc ? sides.left : sides.right;
    return line(side, 'N', x) / A + (z * line(side, 'My', x) - y * line(side, 'Mz', x)) / I;
  };
  return { stress: stressAt, sides };
}

/**
 * The weld toe beside the trunnion (C and D), along the shell from its weld line, and the wall to step off from it. There the
 * pipe falls away from the trunnion, so the two outside surfaces meet at the angle asin(ro / Rs), Rs the radius of the
 * outside surface (of the pad, if there is one): nearer the top than the weld line's asin(rt / Rm) plus half the tube's
 * wall, which is where A and B have it and where C and D were read until 24 Dec 2026, 6 to 69 % low against solid models
 * (tools/calculix/solid). A weld leg is laid off on the outside surface. Distances are the same angles on the mid-wall.
 * `readable`: the first reading point, 0.4 of the wall on, is outside the shells' own weld line. On a large trunnion or a
 * thick pad it is not, and there is no stress to read.
 * Null where the toe stays as it was: a branch (`open`), and a rigid weld, whose stress there agrees with the solids and
 * whose rigid piece covers this toe.
 */
export function toeBeside(g) {
  if (g.open || g.weld?.link === WELD_LINK.RIGID) return null;
  const Rs = g.OD / 2 + (g.Tpad - g.T);
  const toe = g.Rm * (Math.asin(g.ro / Rs) + (g.weld ? g.weld.leg : 0) / Rs - Math.asin(g.rt / g.Rm));
  const t = (g.Tpad * g.Rm) / Rs;
  return { toe, t, readable: toe + 0.4 * t >= 0 };
}

/**
 * The hot spots at the four WRC axis points: A (−x) and B (+x) along the pipe, C (−s) and D (+s) around it, outside
 * ('u') and inside ('l'), at the weld toe and (with a pad) at the pad's edge. Along each axis, the ring elements that
 * straddle it give a value at each ring's mid-offset; the IIW points 0.4·t and 1.0·t beyond the toe are read by a
 * straight line between neighbours, and extrapolated to the toe.
 * `section` (roadmap 1.2) is the stress at the toe itself, for the stress categories, not a hot spot: the two rings of
 * elements next beyond the toe, on that side's wall, carried straight to it. The beam stress is taken away there too.
 * Beside the trunnion the weld toe is toeBeside's; where that cannot be read every stress of the point is NaN, never 0.
 */
function readPoints(g, stress, beam) {
  const { phis, m, offsets, toeWeld, toePad, T, Tpad, pad } = g;
  const axes = { A: -Math.PI / 2, B: Math.PI / 2, C: Math.PI, D: 0 };
  const places = [{ id: 'WELD', toe: toeWeld, t: pad ? Tpad : T }];
  if (pad) places.push({ id: 'PAD_EDGE', toe: toePad, t: T });
  const beside = toeBeside(g);
  const out = [];
  for (const [label, angle] of Object.entries(axes)) {
    const gap = (b) => Math.abs(Math.atan2(Math.sin(b - angle), Math.cos(b - angle)));
    const q = phis.reduce((best, b, k) => (gap(b) < gap(phis[best]) ? k : best), 0);
    const cols = [(q - 1 + m) % m, q];
    const row = (k) => {
      const ids = cols.flatMap((c) => ['a', 'b'].map((h) => `RQ:${k}:${c}:${h}`));
      const acc = { d: (offsets[k] + offsets[k + 1]) / 2, out: { x: 0, h: 0, xh: 0, bx: 0 }, in: { x: 0, h: 0, xh: 0, bx: 0 } };
      for (const id of ids) {
        const v = stress.get(id);
        for (const sf of ['out', 'in']) {
          acc[sf].x += v[sf].x / ids.length; acc[sf].h += v[sf].h / ids.length; acc[sf].xh += v[sf].xh / ids.length;
          acc[sf].bx += beam.stress(v.c[0], v.c[1], v.c[2]) / ids.length;
        }
      }
      return acc;
    };
    const rows = [];
    for (let k = 0; k < offsets.length - 1; k += 1) rows.push(row(k));
    for (const place of places) {
      const moved = place.id === 'WELD' && (label === 'C' || label === 'D') ? beside : null;
      const p = moved ? { ...place, ...moved } : place;
      if (moved && !moved.readable) {
        for (const suffix of ['u', 'l']) out.push(unreadPoint(p.id, `${label}${suffix}`));
        continue;
      }
      const at = (d, sf, key) => {
        let k = 0;
        while (k < rows.length - 2 && rows[k + 1].d < d) k += 1;
        const r1 = rows[k]; const r2 = rows[k + 1];
        return r1[sf][key] + ((r2[sf][key] - r1[sf][key]) * (d - r1.d)) / (r2.d - r1.d);
      };
      const hot = (sf, key) => {
        const v04 = at(p.toe + 0.4 * p.t, sf, key);
        const v10 = at(p.toe + 1.0 * p.t, sf, key);
        return 1.67 * v04 - 0.67 * v10;
      };
      const first = Math.min(rows.length - 2, offsets.findIndex((v) => v >= p.toe - 1e-9));
      const toe = (sf, key) => {
        const [r1, r2] = [rows[first], rows[first + 1]];
        return r1[sf][key] + ((r2[sf][key] - r1[sf][key]) * (p.toe - r1.d)) / (r2.d - r1.d);
      };
      for (const [suffix, sf] of [['u', 'out'], ['l', 'in']]) {
        const beamX = hot(sf, 'bx');
        const x = hot(sf, 'x');
        const h = hot(sf, 'h');
        const xh = (label === 'C' || label === 'D' ? -1 : 1) * hot(sf, 'xh');
        const lx = x - beamX;
        out.push({ place: p.id, location: `${label}${suffix}`, longitudinal: lx, circumferential: h, shear: xh, beamLongitudinal: beamX, totalLongitudinal: x, stressIntensity: tresca(lx, h, xh), section: { longitudinal: toe(sf, 'x') - toe(sf, 'bx'), circumferential: toe(sf, 'h'), shear: toe(sf, 'xh') } });
      }
    }
  }
  return out;
}

/**
 * Local flexibility k of the trunnion junction, as EPRI TR-110162 defines it (eq. 6-4): k = (φ_fea − φ_beam)·E·It / (M·do),
 * do the trunnion's outside diameter and It = π/4·(ro⁴ − ri⁴) its moment of inertia. φ_beam is the rotation of the same
 * pipe and trunnion as beams (a rigid link from the pipe's axis to its surface, no spring): the trunnion from the pipe's
 * outside surface to the cap, and the pipe a clamped–clamped beam of length L loaded at its middle. Shell section
 * properties (thin wall) are used for the beams, as the shell model has them.
 */
export function trunnionFlexibility(result, { elasticModulus = TRUNNION_FE_E, poissonRatio = TRUNNION_FE_NU } = {}) {
  const g = result.geometry;
  const E = elasticModulus;
  const G = E / (2 * (1 + poissonRatio));
  const Ip = Math.PI * g.Rm ** 3 * g.T;
  const Itb = Math.PI * g.rt ** 3 * g.tw; // the tube's thin-wall inertia (as modelled)
  const ri = g.ro - (g.solid ? g.ro : g.tw);
  const ItEpri = (Math.PI / 4) * (g.ro ** 4 - ri ** 4);
  const M = UNIT_MOMENT;
  const H = g.H;
  const L = g.L;
  const beam = {
    inPlane: (M * H) / (E * Itb) + (M * L) / (16 * E * Ip),
    outOfPlane: (M * H) / (E * Itb) + (M * L) / (4 * G * 2 * Ip),
    torsion: (M * H) / (G * 2 * Itb) + (M * L) / (16 * E * Ip),
  };
  const fea = { inPlane: result.cases.ML.cap.rotation[1], outOfPlane: result.cases.MC.cap.rotation[0], torsion: result.cases.MT.cap.rotation[2] };
  const k = Object.fromEntries(Object.keys(beam).map((key) => [key, ((fea[key] - beam[key]) * E * ItEpri) / (M * 2 * g.ro)]));
  return { k, fea, beam, ItEpri };
}

/** EPRI TR-110162 section 7 regression equations for k (D/T 19–49, d/D 0.34–0.85, d/t 9–49). */
export function epriFlexibility({ D, T, d, t }) {
  const DT = D / T;
  const dD = d / D;
  const dt = d / t;
  return {
    inPlane: 0.34 * DT ** 1.351 * dD ** 0.058 * dt ** -0.76,
    outOfPlane: 0.321 * (1.47 * dD - dD ** 2.45) * DT ** 1.86 * dD ** -0.14 * dt ** -0.75,
    torsion: 0.56 * DT ** 0.75 * dD ** 0.998 * dt ** -0.61,
    inRange: DT >= 19 && DT <= 49 && dD >= 0.34 && dD <= 0.85 && dt >= 9 && dt <= 49,
  };
}
