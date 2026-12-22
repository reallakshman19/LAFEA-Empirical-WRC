/**
 * Skirt benchmark T1: radial conduction through a hollow cylinder, inside 100 °C, outside 0 °C. The app's axisymmetric
 * Q8 heat solver (src/app/skirt) against CalculiX DCAX8, each on its own mesh. Compared: the wall's mid-radius
 * temperature and the heat flow.
 */
import { addBlock, finishMesh, locate, newBuilder, solveHeat, temperatureAt } from '../../../src/app/skirt/skirt-axi.js';
import { benchT1 } from '../../../src/app/skirt/skirt-bench.js';
import { runDeck, tablesOf } from '../lib/ccx.mjs';

const LENGTH = 50;
const WALLS = [{ id: 'thin wall 500/520', a: 500, b: 520 }, { id: 'thick wall 100/200', a: 100, b: 200 }];
/** CalculiX models an axisymmetric body as a 2° sector and prints that sector's total: × 180 for the full ring. */
const FULL_RING = 180;
const linspace = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

const KNOWN = 'Closed form: T = Ti + (To − Ti)·ln(r/a)/ln(b/a), Q = 2π·k·L·ΔT/ln(b/a)';
export const title = 'Skirt benchmark T1: radial conduction';

/** The app's temperature at mid-radius, on benchT1's own mesh (4 × 2 elements). */
function appMid({ a, b }, nr = 4) {
  const builder = newBuilder();
  addBlock(builder, linspace(a, b, nr), linspace(0, LENGTH, 2), (u, v) => ({ r: u, z: v }));
  const mesh = finishMesh(builder);
  const fixed = new Map();
  mesh.r.forEach((r, i) => { if (Math.abs(r - a) < 1e-9) fixed.set(i, 100); if (Math.abs(r - b) < 1e-9) fixed.set(i, 0); });
  const heat = solveHeat(mesh, { k: 1, fixed });
  const at = locate(mesh, (a + b) / 2 + 1e-9, LENGTH / 2 - 1e-9);
  return temperatureAt(mesh, heat.T, at.e, at.xi, at.eta);
}

/** An own structured mesh of 8-node axisymmetric heat elements: nr through the wall, nz along. */
export function t1Deck({ a, b }, nr = 10, nz = 3) {
  const id = (i, j) => 1 + i + j * (2 * nr + 1);
  const nodes = []; const inner = []; const outer = []; let mid = 0;
  for (let j = 0; j <= 2 * nz; j += 1) {
    for (let i = 0; i <= 2 * nr; i += 1) {
      if (i % 2 && j % 2) continue;
      nodes.push(`${id(i, j)}, ${a + ((b - a) * i) / (2 * nr)}, ${(LENGTH * j) / (2 * nz)}, 0`);
      if (i === 0) inner.push(id(i, j));
      if (i === 2 * nr) outer.push(id(i, j));
      if (i === nr && j === 0) mid = id(i, j);
    }
  }
  const elements = [];
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nr; i += 1) {
      const p = 2 * i; const q = 2 * j;
      elements.push(`${elements.length + 1}, ${[id(p, q), id(p + 2, q), id(p + 2, q + 2), id(p, q + 2), id(p + 1, q), id(p + 2, q + 1), id(p + 1, q + 2), id(p, q + 1)].join(', ')}`);
    }
  }
  return ['*NODE, NSET=NALL', ...nodes, '*ELEMENT, TYPE=DCAX8, ELSET=EALL', ...elements,
    '*NSET, NSET=INNER', ...inner.map((n) => `${n},`), '*NSET, NSET=OUTER', ...outer.map((n) => `${n},`), '*NSET, NSET=MID', `${mid},`,
    '*MATERIAL, NAME=M', '*CONDUCTIVITY', '1.', '*SOLID SECTION, ELSET=EALL, MATERIAL=M', '*STEP', '*HEAT TRANSFER, STEADY STATE',
    '*BOUNDARY', 'INNER, 11, 11, 100.', 'OUTER, 11, 11, 0.', '*NODE PRINT, NSET=MID', 'NT', '*NODE PRINT, NSET=INNER, TOTALS=ONLY', 'RFL', '*END STEP', ''].join('\n');
}

export const quantities = WALLS.flatMap(({ id, a, b }) => [
  { id: `T${a}`, quantity: `Temperature at mid-wall, ${id} mm`, unit: '°C', known: 100 - (100 * Math.log((a + b) / 2 / a)) / Math.log(b / a), knownSource: KNOWN },
  { id: `Q${a}`, quantity: `Heat flow, ${id} mm (conductivity 1)`, unit: 'W', known: (2 * Math.PI * LENGTH * 100) / Math.log(b / a), knownSource: KNOWN },
]);

/** For the results page: the model's sizes with their sources, and its sketch. */
export const about = {
  compares: 'Heat through the wall of a hollow cylinder, inside 100 °C and outside 0 °C: the mid-wall temperature and the heat flow.',
  inputs: [...WALLS.map((w) => ({ label: `Inside and outside radius, ${w.id.split(' ').slice(0, 2).join(' ')}`, value: `${w.a}, ${w.b}`, unit: 'mm', source: 'skirt benchmark T1 (src/app/skirt/skirt-bench.js)' })),
    { label: 'Length', value: LENGTH, unit: 'mm', source: 'skirt benchmark T1' }, { label: 'Conductivity', value: 1, unit: 'W/(m·K) unit value', source: 'skirt benchmark T1' }],
  sketch: { kind: 'wall', a: 100, b: 200, L: LENGTH },
};

export function app({ nr = 4 } = {}) {
  return { elements: 2 * nr, ...Object.fromEntries(WALLS.flatMap((w) => [[`T${w.a}`, appMid(w, nr)], [`Q${w.a}`, benchT1({ a: w.a, b: w.b, length: LENGTH, nr }).heatIn]])) };
}

export function calculix(root, { nr = 10, nz = 3 } = {}) {
  return { elements: nr * nz, ...Object.fromEntries(WALLS.flatMap((wall) => {
    const { dat } = runDeck(root, `skirt-t1-${wall.a}`, t1Deck(wall, nr, nz));
    return [[`T${wall.a}`, tablesOf(dat, /temperatures/i).at(-1).rows[0][1]], [`Q${wall.a}`, Math.abs(tablesOf(dat, /total.*heat/i).at(-1).rows[0][0]) * FULL_RING]];
  })) };
}
