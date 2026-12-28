/**
 * A nozzle on a cylinder as a solid, with its opening, its weld and, where there is one, its reinforcing pad with the pad's own fillet weld; or a rigid round bar,
 * which is what WRC 537 and the WRC 537 tab's shell FE take an attachment to be. Used by pad-edge.mjs. 20-node bricks, half of the vessel in y; mm, N, MPa.
 *
 * Laid out flat, s goes round the MID-surface from the top and x along, as in the app's FE: the pad is a circle there. phi 0: beside the nozzle (D); 90 degrees: along (A).
 * `bonded`: the pad is one piece with the shell over its whole area. Without it the two are joined at the nozzle's wall and at the pad's fillet only, and pass
 * freely by each other between (no contact): a real pad is between the two.
 * `plug`, for a bar: the shell's whole wall under it is rigid too, as in the app's FE.
 * The loads are 1 at the mid-surface: P outwards, VL along, VC round, ML and MC about it, MT twists.
 */
import { join } from 'node:path';
import { runDeck } from '../lib/ccx.mjs';
import { graded } from '../lib/shell-mesh.mjs';
import { Bricks, layers, lerp, nodalStress, solveRigidFaces } from './bricks.mjs';

const EVEN = { P: [2, 1000], VL: [0, 1000], ML: [4, 1e6] }; const ODD = { VC: [1, 1000], MC: [3, 1e6], MT: [5, 1e6] };
export const LOADS = ['P', 'VC', 'VL', 'MC', 'ML', 'MT'];
const GAP = 1e-3; const CUTS = 4;

const FACES = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]; // as CalculiX numbers a brick's faces
/** The same vessel with 1 MPa inside and closed ends: free ends, the end forces as a pull on their metal. */
function pressed(root, name, mesh, { E, nu, threads, cut, ends, top, bore, outer, ri, ro }) {
  const near = (a, b) => Math.abs(a - b) < 1e-4; const at = (id) => mesh.nodes[id - 1]; const inside = ri + 1e-4;
  const tests = [[1, ([x, y, z]) => near(Math.hypot(y, z), bore)], [1, ([x, y]) => Math.hypot(x, y) < inside], [-(ri ** 2) / (ro ** 2 - ri ** 2), ([, , z]) => near(z, top)], [-(bore ** 2) / (outer ** 2 - bore ** 2), ([x]) => near(x, ends)]];
  const loads = mesh.elements.flatMap((n, e) => FACES.flatMap((f, k) => tests.flatMap(([p, on], j) => (f.every((i) => on(at(n[i])) && (j !== 1 || at(n[i])[2] > 0)) ? [`${e + 1}, P${k + 1}, ${p.toPrecision(9)}`] : []))));
  const back = mesh.where(([x]) => near(x, -ends)); const low = back.find((id) => near(at(id)[1], 0) && at(id)[2] < 0);
  const deck = ['*NODE, NSET=NALL', ...mesh.nodes.map((q, i) => `${i + 1}, ${q.map((v) => (Math.abs(v) < 1e-10 ? 0 : Number(v.toPrecision(12)))).join(', ')}`),
    '*ELEMENT, TYPE=C3D20R, ELSET=ALL', ...mesh.elements.map((n, i) => `${i + 1}, ${n.slice(0, 15).join(', ')},\n${n.slice(15).join(', ')}`), '*MATERIAL, NAME=STEEL', '*ELASTIC', `${E}, ${nu}`, '*SOLID SECTION, ELSET=ALL, MATERIAL=STEEL',
    '*BOUNDARY', ...back.map((id) => `${id}, 1, 1, 0.`), ...cut.map((id) => `${id}, 2, 2, 0.`), `${low}, 3, 3, 0.`, '*STEP', '*STATIC', '*DLOAD', ...loads, '*EL FILE', 'S', '*END STEP', ''].join('\n');
  const { dir } = runDeck(root, name, deck, { threads }); const [stress] = nodalStress(join(dir, 'model.frd')); return { stress: (id) => stress.get(id) };
}

/**
 * shell { outside, wall }, nozzle { outside, wall, leg } or bar { outside }, pad { outside, thickness, leg } or null, length of the shell. `mesh`: side = elements on an
 * eighth of the round, wall = through the shell, fine = the size at a toe ÷ the shell's wall.
 * Returns by load (PR: 1 MPa inside, closed ends) the sections' [round, along, shear] stress { membrane, bending } (bending + on the outside) at every column of the mesh: `edge` at the pad's (or bar's)
 * edge weld toe, through the shell; `neck` at the nozzle's weld toe, through the shell and, apart where they are apart, the pad.
 */
export function solidNozzle(root, name, { shell, nozzle = null, bar = null, pad = null, bonded = true, plug = false, length, E = 200000, nu = 0.3, mesh: options = {}, threads = 2 }) {
  const { side: n = 6, wall = 4, fine = 0.3, coarse = 1 } = options; const m = 2 * n;
  const T = shell.wall; const Ro = shell.outside / 2; const Rm = Ro - T / 2; const tp = pad?.thickness ?? 0; const Rs = Ro + tp;
  const ro = (nozzle ?? bar).outside / 2; const ri = nozzle ? ro - nozzle.wall : ro; const leg = nozzle?.leg ?? 0; const height = nozzle ? 1.5 * nozzle.outside : 0.6 * ro; const top = Rs + height;
  const mesh = new Bricks(); const pipe = layers(Ro - T, Ro, wall);
  const plate = pad ? [...layers(Ro, Ro + pad.leg, CUTS), ...(tp > pad.leg + 0.05 * tp ? [Rs] : [])] : []; if (pad) plate[plate.length - 1] = Rs;
  const both = (map) => { mesh.brick(map); mesh.brick((u, v, w) => { const [x, y, z] = map(u, v, w); return [-x, y, z]; }); };
  const place = ([s, x], R) => [x, R * Math.sin(s / Rm), R * Math.cos(s / Rm)];
  const shellOver = (flat) => { for (let k = 0; k < wall; k += 1) both((u, v, w) => place(flat(u, v), lerp(pipe[k], pipe[k + 1], w))); };
  /** The pad over a patch; `free(u)`: whether its underside is apart from the shell there. */
  const padOver = (flat, free = () => false) => { for (let k = 0; k < plate.length - 1; k += 1) both((u, v, w) => place(flat(u, v), lerp(plate[k], plate[k + 1], w) + (k === 0 && w === 0 && !bonded && free(u) ? GAP : 0))); };
  const phi = (q) => ((Math.PI / 2) * q) / m; const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const foot = (r, p) => [Rm * Math.asin((r * Math.cos(p)) / Rs), r * Math.sin(p)]; // the nozzle is a true cylinder where it stands on the surface
  const away = (p, d) => { const f = foot(ro, p); const h = Math.hypot(...f); return f.map((v) => v * (1 + d / h)); };
  const circle = (r, p) => [r * Math.cos(p), r * Math.sin(p)];

  // Up the nozzle or the bar: the weld's leg first, in the steps it is cut into.
  const share = (v) => v / height; const small = nozzle ? Math.min(nozzle.wall, T) : 0.5 * T;
  const up = [...(leg ? Array.from({ length: CUTS }, (_, i) => (share(leg) * i) / CUTS) : []), ...graded(leg ? share(leg) : 0, 1, { fine: share(0.4 * small), coarse: 0.2, growth: 1.7, at: 'start' })];
  const standing = (plan) => { for (let j = 0; j < up.length - 1; j += 1) both((u, v, w) => { const [y, x] = plan(u, v); return [x, y, lerp(Math.sqrt(Rs * Rs - y * y), top, lerp(up[j], up[j + 1], w))]; }); };
  const wallOf = (plan) => { const flat = (u, v) => { const [y, x] = plan(u, v); return [Rm * Math.asin(y / Rs), x]; }; shellOver(flat); padOver(flat); standing(plan); };
  if (nozzle) {
    const radii = layers(ri, ro, 2);
    for (let k = 0; k < 2; k += 1) for (let q = 0; q < m; q += 1) wallOf((u, v) => circle(lerp(radii[k], radii[k + 1], u), phi(q + v)));
    const onSurface = (p, a) => place(away(p, a * leg), Rs); const onTube = (p, b) => { const y = ro * Math.cos(p); return [ro * Math.sin(p), y, lerp(Math.sqrt(Rs * Rs - y * y), top, share(leg) * b)]; };
    fillet((p, [a, b]) => { const [o, t] = [onSurface(p, 0), onTube(p, b)]; return onSurface(p, a).map((v, i) => v + t[i] - o[i]); });
  } else {
    const c = 0.55 * ro; for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) wallOf((u, v) => [(c * (i + u)) / n, (c * (j + v)) / n]);
    const square = (q) => (q <= n ? [c, (c * q) / n] : [(c * (m - q)) / n, c]); const cut = graded(0, 1, { fine: Math.min(0.3, (2 * fine * T) / (ro - c)), coarse: 0.34, growth: 1.6, at: 'end' });
    for (let k = 0; k < cut.length - 1; k += 1) for (let q = 0; q < m; q += 1) wallOf((u, v) => mix(square(q + v), circle(ro, phi(q + v)), lerp(cut[k], cut[k + 1], u)));
  }
  /** A fillet: a triangle on two legs, cut into three quarters round its middle, each into four. point(phi, [share of one leg, of the other]). */
  function fillet(point) {
    const middle = [1 / 3, 1 / 3]; const face = [0.5, 0.5]; const half = CUTS / 2;
    for (const [a, b, c, d] of [[[0, 0], [0.5, 0], middle, [0, 0.5]], [[0.5, 0], [1, 0], face, middle], [[0, 0.5], middle, face, [0, 1]]]) {
      for (let i = 0; i < half; i += 1) for (let j = 0; j < half; j += 1) for (let q = 0; q < m; q += 1) both((u, v, w) => point(phi(q + v), mix(mix(a, b, (i + u) / half), mix(d, c, (i + u) / half), (j + w) / half)));
    }
  }
  const ringed = (shares, flat, padded) => { // the shell, and the pad on it, between two closed lines
    for (let k = 0; k < shares.length - 1; k += 1) for (let q = 0; q < m; q += 1) {
      const patch = (u, v) => flat(phi(q + v), lerp(shares[k], shares[k + 1], u)); shellOver(patch);
      if (padded) padOver(patch, (u) => !(k === 0 && u === 0 && padded === 'first') && !(k === shares.length - 2 && u === 1 && padded === 'last'));
    }
  };
  const h = fine * T; let edgeAt; const cuts = Array.from({ length: CUTS + 1 }, (_, i) => i / CUTS);
  if (leg) ringed(cuts, (p, t) => away(p, t * leg), pad ? 'first' : '');
  if (pad) {
    const rp = pad.outside / 2; const gap = rp - ro - leg; if (!(gap > 2 * h)) throw new Error('The pad is too narrow.');
    ringed(graded(0, 1, { fine: h / gap, coarse: Math.max((0.5 * T) / gap, 0.12), growth: 1.6, at: 'both' }), (p, t) => mix(away(p, leg), circle(rp, p), t), 'last');
    ringed(cuts, (p, t) => circle(rp + t * pad.leg, p), '');
    fillet((p, [a, b]) => { const [o, t] = [place(circle(rp, p), Ro), place(circle(rp, p), Ro + b * pad.leg)]; return place(circle(rp + a * pad.leg, p), Ro).map((v, i) => v + t[i] - o[i]); });
    edgeAt = (p) => circle(rp + pad.leg, p);
  } else edgeAt = (p) => away(p, leg);
  const reach = (p) => Math.hypot(...edgeAt(p)); const width = 3 * Math.sqrt(Rm * T) * 0.5; // out to a circle, then a square, then a grid
  const far = Math.max(reach(0), reach(Math.PI / 2)) + width; const rings = graded(0, 1, { fine: h / width, coarse: 0.16, growth: 1.4, at: 'start' }); ringed(rings, (p, t) => mix(edgeAt(p), circle(far, p), t), '');
  const square = far * 1.12; const edge = (q) => (q <= n ? [square, (square * q) / n] : [(square * (m - q)) / n, square]);
  for (let k = 0; k < 3; k += 1) for (let q = 0; q < m; q += 1) shellOver((u, v) => mix(circle(far, phi(q + v)), edge(q + v), (k + u) / 3));
  const line = (end) => [...Array.from({ length: n }, (_, i) => (square * i) / n), ...graded(square, end, { fine: (1.3 * square) / n, coarse: Math.max(square / n, 0.4 * Rm * coarse), growth: 1.5, at: 'start' })];
  if (square > 0.8 * Math.PI * Rm) throw new Error('The rings reach too far round the shell.');
  const ss = line(Math.PI * Rm); const xs = line(length / 2);
  for (let i = 0; i < ss.length - 1; i += 1) for (let j = 0; j < xs.length - 1; j += 1) if (i >= n || j >= n) shellOver((u, v) => [lerp(ss[i], ss[i + 1], u), lerp(xs[j], xs[j + 1], v)]);

  const near = (a, b) => Math.abs(a - b) < 1e-5; const cut = mesh.where((q) => near(q[1], 0)); const clamp = mesh.where((q) => near(Math.abs(q[0]), length / 2)).flatMap((id) => [[id, 1], [id, 2], [id, 3]]);
  const inside = (q) => plug && q[2] > 0 && Math.hypot(q[0], Rm * Math.atan2(q[1], q[2])) < ro + 1e-4 && Math.hypot(q[1], q[2]) < Ro + 1e-4;
  const faces = [{ nodes: mesh.where((q) => near(q[2], top) || inside(q)), about: [0, 0, Rm] }]; const common = { E, nu, faces, threads };
  const solved = { ...solveRigidFaces(root, `${name}-even`, mesh, { ...common, held: [...clamp, ...cut.map((id) => [id, 2])], dofs: [0, 2, 4], loads: EVEN }),
    ...solveRigidFaces(root, `${name}-odd`, mesh, { ...common, held: [...clamp, ...cut.flatMap((id) => [[id, 1], [id, 3]])], dofs: [1, 3, 5], loads: ODD }) };

  if (nozzle) solved.PR = pressed(root, `${name}-pressure`, mesh, { E, nu, threads, cut, ends: length / 2, top, bore: Ro - T, outer: Ro, ri, ro });

  /** The stress through one plate at a point of the flat drawing, as membrane and bending of its three components. */
  const section = (load, at, radii, lift = 0) => {
    const [t0, t1] = [radii[0], radii.at(-1)]; const middle = (t0 + t1) / 2; const depth = t1 - t0; const angle = at[0] / Rm; const [c, d] = [Math.cos(angle), Math.sin(angle)]; const membrane = [0, 0, 0]; const bending = [0, 0, 0];
    radii.slice(0, -1).forEach((a, k) => { const b = radii[k + 1]; for (const [R, w] of [[a, 1], [(a + b) / 2, 4], [b, 1]]) {
      const id = mesh.find(place(at, R + (k === 0 && R === a ? lift : 0))); if (!id) throw new Error('A section has no node.');
      const s = solved[load].stress(id); const v = [c * c * s[1] + d * d * s[2] - 2 * c * d * s[4], s[0], c * s[3] - d * s[5]]; const share = ((b - a) / 6) * w;
      for (let i = 0; i < 3; i += 1) { membrane[i] += (v[i] * share) / depth; bending[i] += (6 * v[i] * share * (R - middle)) / depth ** 2; }
    } });
    return { membrane, bending };
  };
  const columns = Array.from({ length: m + 1 }, (_, q) => q); const by = (f) => Object.fromEntries([...LOADS, ...(solved.PR ? ['PR'] : [])].map((l) => [l, columns.map((q) => ({ angle: (90 * q) / m, ...f(l, phi(q)) }))]));
  /** Beside a plug the stress jumps to nothing, and CalculiX gives the mean of the two sides there: read from the next two columns of nodes instead, straight back to the edge. */
  const beside = (l, p) => { const [t1, t2] = rings.slice(1, 3); const [a, b] = [t1, t2].map((t) => section(l, mix(edgeAt(p), circle(far, p), t), pipe)); const back = (k) => a[k].map((v, i) => v + ((v - b[k][i]) * t1) / (t2 - t1)); return { membrane: back('membrane'), bending: back('bending') }; };
  const through = pad && bonded ? [...pipe, ...plate.slice(1)] : pipe;
  return {
    elements: mesh.elements.length, nodes: mesh.nodes.length, ...(solved.PR ? { far: section('PR', [Math.PI * Rm, 0], pipe) } : {}), edge: by(plug ? beside : (l, p) => section(l, edgeAt(p), pipe)),
    ...(nozzle && pad ? { neck: by((l, p) => section(l, away(p, leg), through)), ...(bonded ? {} : { neckPad: by((l, p) => section(l, away(p, leg), plate, GAP)) }) } : {}),
  };
}
