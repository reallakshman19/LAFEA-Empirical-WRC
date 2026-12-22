/**
 * External pressure benchmark B2: a pipe of Rm/t 100 and length Rm between two rings that hold it round, buckling under
 * outside pressure with no end load. The app's linear buckling (src/app/extpressure, one lobe of flat triangles)
 * against CalculiX *BUCKLE on the whole pipe with quadratic shells: the lobes are found, not given.
 */
import { EXT_PRESSURE_FE_E as E, EXT_PRESSURE_FE_NU as nu, extPressureFeSpec, findBucklingPressure, solveExtPressureFe } from '../../../src/app/extpressure/extpressure-fe.js';
import { runDeck, datTables } from '../lib/ccx.mjs';
import { ShellMesh } from '../lib/shell-mesh.mjs';

const B2 = { t: 10, Rm: 1000, L: 1000 };

/** CalculiX's *BUCKLE needs a reference load below the buckling load, or it returns a higher mode. */
const REFERENCE = 0.5; // MPa

export function buckleDeck({ Rm, t, L }, { around = 80, along = 12, modes = 4, reference = REFERENCE } = {}) {
  const mesh = new ShellMesh();
  const xs = Array.from({ length: along + 1 }, (_, i) => (L * i) / along);
  for (let i = 0; i < around; i += 1) {
    for (let j = 0; j < along; j += 1) {
      mesh.quad((u, v) => {
        const a = (2 * Math.PI * (i + u)) / around;
        return [xs[j] + v * (xs[j + 1] - xs[j]), Rm * Math.sin(a), Rm * Math.cos(a)];
      }, 'PIPE');
    }
  }
  mesh.nodeSet('RINGS', (p) => Math.abs(p[0]) < 1e-6 || Math.abs(p[0] - L) < 1e-6);
  mesh.nodeSet('ONE', (p) => Math.abs(p[0]) < 1e-6 && Math.abs(p[1]) < 1e-6 && p[2] > 0);
  const mid = xs[Math.round(along / 2)];
  const ring = mesh.nodeSet('MID', (p) => Math.abs(p[0] - mid) < 1e-6);
  // Each element's normal (u × v: round the pipe × along it) points to the axis, and a positive P pushes along it.
  const deck = [...mesh.header('External pressure buckling, no end load', { E, nu, thickness: { PIPE: t } }), '*BOUNDARY', 'RINGS, 2, 3, 0.', 'ONE, 1, 1, 0.',
    '*STEP', '*BUCKLE', `${modes}, 1e-6`, '*DLOAD', `PIPE, P, ${reference}`, '*NODE PRINT, NSET=MID', 'U', '*END STEP', ''].join('\n');
  return { deck, mesh, ring };
}

/** The lowest buckling pressure and its lobes: the strongest harmonic of the radial movement round the middle ring. */
export function buckleRun(root, name, spec, options = {}) {
  const { deck, mesh, ring } = buckleDeck(spec, options);
  const tables = datTables(runDeck(root, name, deck).dat);
  const at = tables.findIndex((t) => /FACTOR/.test(t.title));
  if (at < 0) throw new Error(`${name}: CalculiX printed no buckling factors.`);
  const factors = tables[at].rows.map((r) => r[1]);
  if (!(Math.min(...factors) > 1)) throw new Error(`${name}: the reference load is not below the buckling load (factor ${Math.min(...factors)}).`);
  const first = tables.slice(at).find((t) => /^displacements/i.test(t.title) && t.rows.length === ring.length);
  const radial = first.rows.map(([id, , uy, uz]) => {
    const [, y, z] = mesh.nodes[id - 1];
    const a = Math.atan2(y, z);
    return [a, uy * Math.sin(a) + uz * Math.cos(a)];
  });
  const size = (k) => Math.hypot(radial.reduce((s, [a, r]) => s + r * Math.cos(k * a), 0), radial.reduce((s, [a, r]) => s + r * Math.sin(k * a), 0));
  const lobes = Array.from({ length: 21 }, (_, k) => k).reduce((best, k) => (size(k) > size(best) ? k : best), 0);
  // CalculiX presses on the wall's true outside face (Rm + t/2); the app on the mid-surface. As mid-surface pressure:
  const face = 1 + spec.t / (2 * spec.Rm);
  return { pressure: factors[0] * (options.reference ?? REFERENCE) * face, lobes, nodes: mesh.nodes.length, elements: mesh.elements.length };
}

export const title = 'External pressure benchmark B2: buckling between two rings';
export const quantities = [
  { id: 'pressure', quantity: 'Buckling pressure, load direction fixed', unit: 'MPa' },
  { id: 'lobes', quantity: 'Lobes round the pipe', unit: '', whole: true },
];

/**
 * CalculiX's *BUCKLE keeps the pressure's direction fixed, so the app is run the same way for the comparison (its own
 * check B6 does this). The app's shown value lets the pressure turn with the wall (n² against n² − 1: about 1.6 % at 8).
 */
/** For the results page: the model's sizes with their sources, and its sketch. */
export const about = {
  compares: 'The outside pressure at which a pipe held round by two rings buckles, and into how many lobes. Compared with the pressure keeping its first direction, as CalculiX has it; the app\'s page shows its value for a pressure that turns with the wall.',
  inputs: [{ label: 'Mean radius', value: B2.Rm, unit: 'mm', source: 'external pressure benchmark B2 (Rm/t 100, L = Rm)' }, { label: 'Wall', value: B2.t, unit: 'mm', source: 'benchmark B2' }, { label: 'Length between rings', value: B2.L, unit: 'mm', source: 'benchmark B2' },
    { label: 'E, ν', value: `${E}, ${nu}`, unit: 'MPa, –', source: 'src/app/extpressure/extpressure-fe.js' }],
  sketch: { kind: 'pipe', D: 2 * B2.Rm + B2.t, L: B2.L, t: B2.t, load: 'outside pressure' },
};

export function app({ level = 1 } = {}) {
  const spec = extPressureFeSpec({ OD: 2 * B2.Rm + B2.t, t: B2.t, L: B2.L, endLoad: false });
  const shown = findBucklingPressure(spec, { level });
  const fixed = solveExtPressureFe(spec, { level, lobes: shown.lobes, stiffness: 'geometric' });
  return { pressure: fixed.pressure, lobes: shown.lobes, shown: shown.pressure, elements: fixed.mesh.elements };
}

export const calculix = (root, options) => buckleRun(root, 'buckling-b2', B2, options);
