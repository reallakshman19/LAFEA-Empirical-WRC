/**
 * Trunnion: three of the frozen EPRI TR-110162 cases (scripts/wrc-pipe-trunnion-fe-check.mjs, part 2), the tab's own
 * example with its pad, and a trunnion on a thinner pipe without one. Compared: the trunnion's local flexibility k (EPRI's
 * definition, from the cap's turn) and the hot-spot stress at the weld toe that each load governs: along the pipe on the
 * example, round the pipe on the thinner one, as beside the example's large trunnion the app has no stress to read (toeBeside).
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
/** The trunnion without a pad: Rm/T 10, d/D 0.55, its wall half the pipe's: 'trunnion 10 0.55 0.5' of ../solid/sizes.mjs. mm. */
export const BESIDE = { pipeOutsideDiameter: 254, pipeWall: 127 / 10.5, trunnionOutsideDiameter: 0.55 * 254, trunnionWall: 127 / 21, arm: 355.6, pipeLength: 990.6 };
/** The hot spots compared: case, load, point, component. */
const SPOTS = [['EX', 'ML', 'Au', 'totalLongitudinal'], ['EX', 'ML', 'Al', 'totalLongitudinal'], ['BE', 'FA', 'Cu', 'circumferential'], ['BE', 'FA', 'Cl', 'circumferential'], ['BE', 'MC', 'Du', 'circumferential'], ['BE', 'MC', 'Dl', 'circumferential']];
const spotsOf = (id, read) => Object.fromEntries(SPOTS.filter(([of]) => of === id).map(([, c, p, key]) => [`${id}:${c}:${p}`, read(c, p, key)]));
const NAMES = { FA: 'FA 1 kN', ML: 'ML 1 kN·m', MC: 'MC 1 kN·m' };

/** EPRI's own regression for the case (mean diameters, as the frozen check takes them). */
const published = (id) => { const [T, d, t] = EPRI[id]; return epriFlexibility({ D: 10 - T, T, d: d - t, t }); };

export const title = 'Trunnion: EPRI TR-110162 cases, the tab\'s example and one without a pad';
export const quantities = [
  ...Object.keys(EPRI).flatMap((id) => KEYS.map(([k, label]) => ({ id: `${id}:${k}`, quantity: `EPRI ${id}: ${label} flexibility k`, unit: '', known: published(id)[k], knownSource: 'EPRI TR-110162 (1998), section 7 regression of its shell FE' }))),
  ...KEYS.map(([k, label]) => ({ id: `EX:${k}`, quantity: `Example: ${label} flexibility k`, unit: '' })),
  ...SPOTS.map(([id, c, p, key]) => ({ id: `${id}:${c}:${p}`, quantity: `${id === 'EX' ? 'Example' : 'No pad'}, ${NAMES[c]}: ${key === 'circumferential' ? 'circumferential' : 'longitudinal'} hot spot at ${p}`, unit: 'MPa' })),
];

/** For the results page: the model's sizes with their sources, and its sketch. */
export const about = (() => {
  const { pipe, trunnion, pad } = DEFAULT_TRUNNION_CASE;
  return {
    compares: 'A hollow trunnion on a pipe clamped at both ends: how much the joint turns under each moment (EPRI\'s flexibility k) and the hot-spot stress at the weld: along the pipe on the tab\'s example, round the pipe on a trunnion without a pad. Beside the example\'s trunnion the app has no stress to read: it is large and its wall thick, so the toe is too close to the shells\' own weld line.',
    inputs: [...Object.entries(EPRI).map(([id, v]) => ({ label: `${id}: pipe wall, trunnion OD, trunnion wall (pipe OD 10.00 in)`, value: v.join(', '), unit: 'in', source: 'scripts/wrc-pipe-trunnion-fe-check.mjs, for EPRI TR-110162' })),
      { label: 'Example: pipe OD, nominal wall', value: `${pipe.outsideDiameter}, ${pipe.wall}`, unit: 'mm', source: 'the Trunnion tab\'s starting case' }, { label: 'Example: trunnion OD, wall, arm', value: `${trunnion.outsideDiameter}, ${trunnion.wall}, ${trunnion.arm}`, unit: 'mm', source: 'the Trunnion tab\'s starting case' },
      { label: 'Example: pad width, thickness', value: `${pad.width}, ${pad.thickness}`, unit: 'mm', source: 'the Trunnion tab\'s starting case' },
      { label: 'No pad: pipe OD, pipe wall, trunnion OD, trunnion wall, arm', value: [BESIDE.pipeOutsideDiameter, BESIDE.pipeWall, BESIDE.trunnionOutsideDiameter, BESIDE.trunnionWall, BESIDE.arm].map((v) => Number(v.toFixed(2))).join(', '), unit: 'mm', source: 'tools/calculix/solid/sizes.mjs, Rm/T 10, d/D 0.55' }],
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
  const beside = solveTrunnionFe(BESIDE, { level: 1 });
  for (const [id, r] of [['EX', example], ['BE', beside]]) Object.assign(out, spotsOf(id, (c, p, key) => r.cases[c].points.find((q) => q.place === 'WELD' && q.location === p)[key]));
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
  const r = solveTee(root, 'trunnion-example', input, { L, nu: 0.3, cases: ['ML', 'MC', 'MT'], points: true, mesh: opts });
  const beside = solveTee(root, 'trunnion-no-pad', BESIDE, { L: BESIDE.pipeLength, nu: 0.3, cases: ['FA', 'MC'], points: true, mesh: opts });
  const k = flexibility(input, L, r.cases);
  for (const [key] of KEYS) out[`EX:${key}`] = k[key];
  for (const [id, of] of [['EX', r], ['BE', beside]]) Object.assign(out, spotsOf(id, (c, p, key) => of.cases[c].points[`WELD:${p}:${key}`]));
  return { ...out, nodes: r.nodes, elements: r.elements };
}
