/**
 * Two equal nozzles close together in a row along a pipe (roadmap 3.4a, src/app/vessel-mesh/vessel-fe.js): both pulled, one
 * pulled, both bent. The hot spots at the weld toes: facing the other nozzle (B), away from it (A), beside it (C, D). The first
 * nozzle is at the lower x. Sizes: EPRI E1's pipe with two 3 in schedule 40 pipes, centres 1.4 diameters apart, the pipe's
 * wall whole inside the welds. The pair's CalculiX mesh is its own: two squares of saddle.mjs side by side.
 */
import { addUpLoads } from '../../../src/app/vessel-mesh/vessel-loads.js';
import { solveVesselFe } from '../../../src/app/vessel-mesh/vessel-fe.js';
import { trunnionFeGeometry } from '../../../src/app/trunnion/trunnion-fe.js';
import { runDeck } from '../lib/ccx.mjs';
import { perStep, pipeSurfaceStresses } from '../lib/read.mjs';
import { saddleMesh } from '../lib/saddle.mjs';
import { LOADS, hotSpots } from './tee.mjs';

export const PIPE = { outsideDiameter: 254, wall: 6.35, length: 990.6 };
export const NOZZLE = { outsideDiameter: 88.9, wall: 5.49, arm: 200 };
export const APART = 1.4 * NOZZLE.outsideDiameter;
/** The loads on the two nozzles in each case, in unit loads (1 kN, 1 kN·m). */
const STATES = {
  PULL: [{ FA: 1 }, { FA: 1 }], ONE: [{ FA: 1 }, {}], ALONG: [{ ML: 1 }, { ML: 1 }], ACROSS: [{ MC: 1 }, { MC: 1 }],
};
const SAID = { PULL: 'both pulled, 1 kN', ONE: 'only the first pulled, 1 kN', ALONG: 'both bent along the pipe, 1 kN·m', ACROSS: 'both bent across it, 1 kN·m' };
/** [state, nozzle, point, component]. */
const SPOTS = [
  ['PULL', 1, 'Au', 'totalLongitudinal'], ['PULL', 1, 'Bu', 'totalLongitudinal'], ['PULL', 1, 'Cu', 'circumferential'],
  ['ONE', 1, 'Bu', 'totalLongitudinal'], ['ONE', 1, 'Cu', 'circumferential'], ['ONE', 2, 'Cu', 'circumferential'],
  ['ALONG', 1, 'Au', 'totalLongitudinal'], ['ALONG', 1, 'Bu', 'totalLongitudinal'], ['ACROSS', 1, 'Du', 'circumferential'],
];

export const title = 'Two nozzles close together on one pipe (whole-shell FE, roadmap 3.4a)';
export const quantities = SPOTS.map(([state, of, p, key]) => ({ id: `${state}:${of}:${p}`, quantity: `${SAID[state]}: ${key === 'circumferential' ? 'circumferential' : 'longitudinal'} hot spot at ${p} of the ${of === 1 ? 'first' : 'second'}`, unit: 'MPa' }));

export const about = {
  compares: 'Two equal nozzles 1.4 diameters apart in a row along one pipe, in one model: the stress at each weld toe with the other nozzle\'s effect in it. The app\'s model is the whole-shell FE that no tab uses yet.',
  inputs: [
    { label: 'Pipe OD, wall, length', value: `${PIPE.outsideDiameter}, ${PIPE.wall}, ${PIPE.length}`, unit: 'mm', source: 'EPRI TR-110162 E1, as the trunnion case' },
    { label: 'Nozzle OD, wall, length to the load', value: `${NOZZLE.outsideDiameter}, ${NOZZLE.wall}, ${NOZZLE.arm}`, unit: 'mm', source: 'chosen: 3 in schedule 40' },
    { label: 'Between the two centres', value: APART.toFixed(2), unit: 'mm', source: 'chosen: 1.4 nozzle diameters' }],
  sketch: { kind: 'pipe', name: 'one of the two', D: PIPE.outsideDiameter, L: PIPE.length, t: PIPE.wall, attachment: { width: NOZZLE.outsideDiameter, height: NOZZLE.arm, label: 'OD 88.9, two in a row', tall: 'arm 200' }, load: 'FA, ML, MC' },
};

export function app({ level = 1 } = {}) {
  const attachment = (id, x) => ({ id, kind: 'TUBE', station: PIPE.length / 2 + x, angle: 0, ...NOZZLE });
  const r = solveVesselFe({ shell: PIPE, attachments: [attachment('1', -APART / 2), attachment('2', APART / 2)] }, { level });
  const units = Object.fromEntries(r.cases.map((c) => [c.load, c.unit]));
  const out = { elements: r.mesh.elements };
  for (const [state, loads] of Object.entries(STATES)) {
    const at = addUpLoads(r, Object.fromEntries(loads.map((own, i) => [`${i + 1}`, Object.fromEntries(Object.entries(own).map(([k, v]) => [k, v * units[k]]))])));
    for (const [of, n, p, key] of SPOTS) if (of === state) out[`${state}:${n}:${p}`] = at[n].hot.find((q) => q.place === 'WELD' && q.location === p)[key === 'circumferential' ? 'circumferential' : 'longitudinal'];
  }
  return out;
}

export function calculix(root, opts = {}) {
  const g = trunnionFeGeometry({ pipeOutsideDiameter: PIPE.outsideDiameter, pipeWall: PIPE.wall, pipeLength: PIPE.length, trunnionOutsideDiameter: NOZZLE.outsideDiameter, trunnionWall: NOZZLE.wall, arm: NOZZLE.arm });
  const toe = g.ro - g.rt; const thin = Math.min(g.T, g.tw); const fine = (opts.fine ?? 0.35) * thin; const top = g.Ro + g.H;
  const offsets = [{ to: toe, set: 'PIPE', coarse: 2 * fine }, { to: toe + 1.5 * g.T, set: 'PIPE', coarse: 0.4 * g.T }];
  const { mesh, m, centres, weld } = saddleMesh({ Rm: g.Rm, L: PIPE.length, r: g.rt, offsets, inside: 'PIPE', fine, tubeTop: top, pair: true, square: APART / 2 }, opts.saddle);
  const ends = centres.map((x) => ({ REF: mesh.node([x, 0, top + 1e-3]), ROT: mesh.node([x, 0, top + 2e-3]) }));
  const beside = (q) => [0, m / 4, m / 2, (3 * m) / 4].some((k) => q === k || q === (k - 1 + m) % m);
  const read = mesh.elements.filter((e) => e.tag.band === 'ring' && beside(e.tag.q)).map((e) => e.id);
  const deck = [...mesh.header('pair', { E: 200000, nu: 0.3, thickness: { PIPE: g.T, TUBE: g.tw } }), '*ELSET, ELSET=READ', ...read.map((e) => `${e},`),
    ...ends.map((n, i) => `*RIGID BODY, NSET=${i ? 'CAP2' : 'CAP'}, REF NODE=${n.REF}, ROT NODE=${n.ROT}`), '*BOUNDARY', 'END0, 1, 6, 0.', 'ENDL, 1, 6, 0.',
    ...Object.values(STATES).flatMap((loads) => ['*STEP', '*STATIC', '*CLOAD, OP=NEW', ...loads.flatMap((own, i) => Object.entries(own).map(([k, v]) => `${ends[i][LOADS[k][0]]}, ${LOADS[k][1]}, ${v * LOADS[k][2]}`)),
      '*EL PRINT, ELSET=READ, GLOBAL=YES', 'S', '*EL PRINT, ELSET=READ', 'COORD', '*END STEP']), ''].join('\n');
  const { dat } = runDeck(root, 'pair', deck, opts.run);
  const [stress, coords] = [perStep(dat, /^stresses/i), perStep(dat, /coordinates/i)];
  const out = { nodes: mesh.nodes.length, elements: mesh.elements.length };
  Object.keys(STATES).forEach((state, step) => {
    const all = pipeSurfaceStresses(stress[step], coords[step]);
    for (const [i, xc] of centres.entries()) {
      const points = hotSpots(all.filter(({ position: [x] }) => (x < PIPE.length / 2) === (i === 0)), { g, weld, xc, toe, padEdge: null, thin });
      for (const [of, n, p, key] of SPOTS) if (of === state && n === i + 1) out[`${state}:${n}:${p}`] = points[`WELD:${p}:${key}`];
    }
  });
  return out;
}
