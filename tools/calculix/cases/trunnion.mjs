/**
 * Trunnion: three of the frozen EPRI TR-110162 cases (scripts/wrc-pipe-trunnion-fe-check.mjs, part 2) and the tab's
 * own example with its pad. Compared: the trunnion's local flexibility k (EPRI's definition, from the cap's turn) and,
 * on the example, the hot-spot stress at the weld toe that each load governs.
 */
import { buildTrunnionFe, epriFlexibility, solveTrunnionFe, trunnionFlexibility } from '../../../src/app/trunnion/trunnion-fe.js';
import { feTrunnionInput } from '../../../src/app/trunnion/trunnion-compare.js';
import { DEFAULT_TRUNNION_CASE } from '../../../src/app/trunnion/trunnion-case.js';
import { solveTee } from './tee.mjs';

const IN = 25.4;
/** Pipe wall, trunnion OD and wall in inches, on EPRI's 10.00 in pipe: as the frozen check has them. */
export const EPRI = { E1: [0.25, 4.5, 0.237], E3: [0.5, 8.0, 0.322], E4: [0.25, 8.0, 0.5] };
export const inputOf = ([T, d, t]) => ({ pipeOutsideDiameter: 10 * IN, pipeWall: T * IN, trunnionOutsideDiameter: d * IN, trunnionWall: t * IN, arm: 14 * IN, pipeLength: 39 * IN });
const KEYS = [['inPlane', 'in-plane'], ['outOfPlane', 'out-of-plane'], ['torsion', 'torsion']];
/** The example's hot spots compared: load, point, component. */
const SPOTS = [['FA', 'Cu', 'circumferential'], ['FA', 'Cl', 'circumferential'], ['ML', 'Au', 'totalLongitudinal'], ['ML', 'Al', 'totalLongitudinal'], ['MC', 'Du', 'circumferential'], ['MC', 'Dl', 'circumferential']];
const NAMES = { FA: 'FA 1 kN', ML: 'ML 1 kN·m', MC: 'MC 1 kN·m' };

/** EPRI's own regression for the case (mean diameters, as the frozen check takes them). */
const published = (id) => { const [T, d, t] = EPRI[id]; return epriFlexibility({ D: 10 - T, T, d: d - t, t }); };

export const title = 'Trunnion: EPRI TR-110162 cases and the tab\'s example';
export const quantities = [
  ...Object.keys(EPRI).flatMap((id) => KEYS.map(([k, label]) => ({ id: `${id}:${k}`, quantity: `EPRI ${id}: ${label} flexibility k`, unit: '', known: published(id)[k], knownSource: 'EPRI TR-110162 (1998), section 7 regression of its shell FE' }))),
  ...KEYS.map(([k, label]) => ({ id: `EX:${k}`, quantity: `Example: ${label} flexibility k`, unit: '' })),
  ...SPOTS.map(([c, p, key]) => ({ id: `EX:${c}:${p}`, quantity: `Example, ${NAMES[c]}: ${key === 'circumferential' ? 'circumferential' : 'longitudinal'} hot spot at ${p}`, unit: 'MPa' })),
];

/** For the results page: the model's sizes with their sources, and its sketch. */
export const about = (() => {
  const { pipe, trunnion, pad } = DEFAULT_TRUNNION_CASE;
  return {
    compares: 'A hollow trunnion on a pipe clamped at both ends: how much the joint turns under each moment (EPRI\'s flexibility k) and, on the tab\'s example, the hot-spot stress at the weld.',
    inputs: [...Object.entries(EPRI).map(([id, v]) => ({ label: `${id}: pipe wall, trunnion OD, trunnion wall (pipe OD 10.00 in)`, value: v.join(', '), unit: 'in', source: 'scripts/wrc-pipe-trunnion-fe-check.mjs, for EPRI TR-110162' })),
      { label: 'Example: pipe OD, nominal wall', value: `${pipe.outsideDiameter}, ${pipe.wall}`, unit: 'mm', source: 'the Trunnion tab\'s starting case' }, { label: 'Example: trunnion OD, wall, arm', value: `${trunnion.outsideDiameter}, ${trunnion.wall}, ${trunnion.arm}`, unit: 'mm', source: 'the Trunnion tab\'s starting case' },
      { label: 'Example: pad width, thickness', value: `${pad.width}, ${pad.thickness}`, unit: 'mm', source: 'the Trunnion tab\'s starting case' }],
    sketch: { kind: 'pipe', name: 'E1', D: 254, L: 990.6, t: 6.35, attachment: { width: 114.3, height: 355.6, label: 'OD 114.3', tall: 'arm 355.6' }, load: 'ML, MC, MT' },
  };
})();

export function app({ level = 1, only = null } = {}) {
  const out = {};
  for (const [id, dims] of Object.entries(EPRI)) {
    if (only && only !== id) continue;
    const r = solveTrunnionFe(inputOf(dims), { level });
    const { k } = trunnionFlexibility(r);
    for (const [key] of KEYS) out[`${id}:${key}`] = k[key];
    out.elements = r.mesh.elements;
  }
  if (only) return out;
  const example = solveTrunnionFe(feTrunnionInput(DEFAULT_TRUNNION_CASE), { level: 1 });
  const { k } = trunnionFlexibility(example);
  for (const [key] of KEYS) out[`EX:${key}`] = k[key];
  for (const [c, p, key] of SPOTS) out[`EX:${c}:${p}`] = example.cases[c].points.find((q) => q.place === 'WELD' && q.location === p)[key];
  return out;
}

/** The app's own definition of k, given CalculiX's cap turns. */
export function flexibility(input, L, cases) {
  const ro = input.trunnionOutsideDiameter / 2; const tw = input.trunnionWall; const T = input.pipeWall;
  return trunnionFlexibility({ geometry: { Rm: (input.pipeOutsideDiameter - T) / 2, T, rt: ro - tw / 2, tw, ro, solid: false, H: input.arm, L }, cases }).k;
}

export function calculix(root, opts = {}) {
  const out = {};
  for (const [id, dims] of Object.entries(EPRI)) {
    if (opts.only && opts.only !== id) continue;
    const r = solveTee(root, `trunnion-${id}`, inputOf(dims), { L: 39 * IN, nu: 0.3, cases: ['ML', 'MC', 'MT'], mesh: opts });
    const k = flexibility(inputOf(dims), 39 * IN, r.cases);
    for (const [key] of KEYS) out[`${id}:${key}`] = k[key];
    out.elements = r.elements;
  }
  if (opts.only) return out;
  const input = feTrunnionInput(DEFAULT_TRUNNION_CASE);
  const { L } = buildTrunnionFe(input, { level: 1 }).geometry; // the pipe length the app gives the example
  const r = solveTee(root, 'trunnion-example', input, { L, nu: 0.3, cases: ['ML', 'MC', 'MT', 'FA'], points: true, mesh: opts });
  const k = flexibility(input, L, r.cases);
  for (const [key] of KEYS) out[`EX:${key}`] = k[key];
  for (const [c, p, key] of SPOTS) out[`EX:${c}:${p}`] = r.cases[c].points[`WELD:${p}:${key}`];
  return { ...out, nodes: r.nodes, elements: r.elements };
}
