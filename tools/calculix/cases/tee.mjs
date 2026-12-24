/**
 * The pipe with a tube on it, for the trunnion (pipe wall kept inside the weld line) and the branch (open hole). The app
 * solves both with one model (src/app/trunnion/trunnion-fe.js), so CalculiX does too: its own S8R mesh, the tube's end
 * a rigid cap that carries the unit moments, the pipe's ends clamped (or, 'one', x = L a rigid ring).
 */
import { toeBeside, trunnionFeGeometry } from '../../../src/app/trunnion/trunnion-fe.js';
import { runDeck } from '../lib/ccx.mjs';
import { saddleMesh } from '../lib/saddle.mjs';
import { at, perStep, pipeSurfaceStresses, profile } from '../lib/read.mjs';

const AXES = { A: [-1, 'x'], B: [1, 'x'], C: [-1, 's'], D: [1, 's'] };
/** Unit loads on the cap, as the app's: forces of 1 kN, moments of 1 kN·m; [rigid node, dof, value]. */
export const LOADS = { FA: ['REF', 3, 1000], FL: ['REF', 1, 1000], FC: ['REF', 2, 1000], ML: ['ROT', 2, 1e6], MC: ['ROT', 1, 1e6], MT: ['ROT', 3, 1e6] };

/** The app's hot-spot readings round the tube at x = xc, from the surface stresses of the rings there. */
export function hotSpots(all, { g, weld, xc, toe, padEdge, thin }) {
  const flat = ([x, y, z]) => [g.Rm * Math.atan2(y, z), x - xc]; const points = {};
  for (const [label, [sign, along]] of Object.entries(AXES)) {
    const start = along === 's' ? weld(0)[0] : g.rt;
    const near = all.filter(({ position: p }) => { const [s, x] = flat(p); const [u, v] = along === 'x' ? [x, s] : [s, x]; return u * sign > 3 * Math.abs(v); });
    // The app's own reading points: beside a trunnion its toe is where the outside surfaces meet, not half the tube's wall on.
    const weldToe = (along === 's' && toeBeside(g)) || { toe, t: g.Tpad, readable: true };
    const places = [...(weldToe.readable ? [['WELD', weldToe.toe, weldToe.t]] : []), ...(g.pad ? [['PAD_EDGE', padEdge, g.T]] : [])];
    for (const [place, from, t] of places) {
      // Only points beyond this toe: the wall changes thickness at a pad's edge.
      const line = profile(near, (p) => Math.hypot(...flat(p)) - start, 0.02 * thin).filter((r) => r.d > from - 0.02 * t && r.d < from + 1.6 * t);
      for (const [suffix, face] of [['u', 'out'], ['l', 'in']]) for (const [key, name2] of [['h', 'circumferential'], ['x', 'totalLongitudinal']]) {
        points[`${place}:${label}${suffix}:${name2}`] = 1.67 * at(line, from + 0.4 * t, face, key) - 0.67 * at(line, from + t, face, key);
      }
    }
  }
  return points;
}

/** Runs the asked unit cases. input: the app's own model input; L: its pipe length. */
export function solveTee(root, name, input, { L, E = 200000, nu, cases, points = false, mesh: options = {} }) {
  const g = trunnionFeGeometry(input);
  if (g.solid) throw new Error('Only hollow tubes are built here.');
  const toe = g.ro - g.rt;
  const thin = Math.min(g.T, g.tw);
  const fine = (options.fine ?? 0.35) * thin;
  const padEdge = g.pad ? toe + g.pad.width : null;
  const offsets = g.pad
    ? [{ to: toe, set: 'PAD', coarse: 2 * fine }, { to: toe + 1.5 * g.Tpad, set: 'PAD', coarse: 0.4 * g.Tpad }, ...(padEdge > toe + 1.5 * g.Tpad + 1e-6 ? [{ to: padEdge, set: 'PAD', coarse: g.Tpad }] : []), { to: padEdge + 1.5 * g.T, set: 'PIPE', coarse: 0.4 * g.T }]
    : [{ to: toe, set: 'PIPE', coarse: 2 * fine }, { to: toe + 1.5 * g.T, set: 'PIPE', coarse: 0.4 * g.T }];
  if (g.pad && padEdge < toe + 1.5 * g.Tpad) offsets.splice(1, 1, { to: padEdge, set: 'PAD', coarse: 0.4 * g.Tpad });
  const top = g.Ro + g.H;
  const { mesh, m, xc, weld } = saddleMesh({ Rm: g.Rm, L, r: g.rt, offsets, inside: g.open ? null : g.pad ? 'PAD' : 'PIPE', fine, tubeTop: top }, options.saddle);
  const ref = mesh.node([xc, 0, top + 1e-3]);
  const rot = mesh.node([xc, 0, top + 2e-3]);
  const rigid = [`*RIGID BODY, NSET=CAP, REF NODE=${ref}, ROT NODE=${rot}`];
  const ends = ['END0, 1, 6, 0.'];
  if (g.runEnds === 'one') {
    const a = mesh.node([L + 1e-3, 0, 0]); const b = mesh.node([L + 2e-3, 0, 0]);
    rigid.push(`*RIGID BODY, NSET=ENDL, REF NODE=${a}, ROT NODE=${b}`);
  } else ends.push('ENDL, 1, 6, 0.');
  const beside = (q) => [0, m / 4, m / 2, (3 * m) / 4].some((k) => q === k || q === (k - 1 + m) % m);
  const read = points ? mesh.elements.filter((e) => e.tag.band === 'ring' && beside(e.tag.q)).map((e) => e.id) : [];
  const nodeOf = { REF: ref, ROT: rot };
  const deck = [...mesh.header(name, { E, nu, thickness: { PIPE: g.T, PAD: g.Tpad, TUBE: g.tw } }),
    `*NSET, NSET=ROT`, `${rot},`, ...(read.length ? ['*ELSET, ELSET=READ', ...read.map((e) => `${e},`)] : []), ...rigid, '*BOUNDARY', ...ends,
    ...cases.flatMap((c) => ['*STEP', '*STATIC', '*CLOAD, OP=NEW', `${nodeOf[LOADS[c][0]]}, ${LOADS[c][1]}, ${LOADS[c][2]}`, '*NODE PRINT, NSET=ROT', 'U',
      ...(read.length ? ['*EL PRINT, ELSET=READ, GLOBAL=YES', 'S', '*EL PRINT, ELSET=READ', 'COORD'] : []), '*END STEP']), ''].join('\n');
  const { dat } = runDeck(root, name, deck, options.run);
  const turns = perStep(dat, /^displacements/i);
  const stress = perStep(dat, /^stresses/i);
  const coords = perStep(dat, /coordinates/i);
  const out = { nodes: mesh.nodes.length, elements: mesh.elements.length, cases: {} };
  cases.forEach((c, step) => {
    const result = { cap: { rotation: turns[step][0].slice(1, 4) }, points: {} };
    if (points) {
      const all = pipeSurfaceStresses(stress[step], coords[step]);
      result.points = hotSpots(all, { g, weld, xc, toe, padEdge, thin });
    }
    out.cases[c] = result;
  });
  return out;
}
