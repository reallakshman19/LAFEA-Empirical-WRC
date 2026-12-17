/**
 * Decision 25, batch 2b: falsifiers for scripts/shoe-engines-check.mjs (SHOE-B2-AC2, SHOE-B2-AC4). Each breaks the
 * Kellogg, weld or WRC 537 bridge in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const K = 'src/app/shoe/shoe-kellogg.js';
const W = 'src/app/shoe/shoe-weld.js';
const B = 'src/app/shoe/shoe-wrc.js';

export const CHECK = 'scripts/shoe-engines-check.mjs';
export const FALSIFIERS = [
  { name: 'the 1.5 on the vertical line load dropped from SL', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: K, find: 'const SL = 1.17 * (fL + 1.5 * fA) * shape', replace: 'const SL = 1.17 * (fL + fA) * shape' }] },
  { name: 'the longitudinal pressure stress taken as P·R/t', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: K, find: '+ (P * R) / (2 * T);', replace: '+ (P * R) / T;' }] },
  { name: 'the pressure stress at the shoe on the pipe and pad, as the workbook (K1)', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: K, find: 'kelloggStresses(f, { t, T: tc, R, P, thermal });', replace: 'kelloggStresses(f, { t, T: t, R, P, thermal });' }] },
  { name: 'a thermal case keeps the 1.5 on fC', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: K, find: 'const k = thermal ? 1 : 1.5;', replace: 'const k = 1.5;' }] },
  { name: 'the shoe place counts the pipe alone, not the pad', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: K, find: 'const tShoe = pad ? tc + lessMillTolerance', replace: 'const tShoe = pad ? tc + 0 * lessMillTolerance' }] },
  { name: 'corrosion allowance not taken off', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: K, find: "- (Number(pipe.corrosionAllowance) || 0);", replace: ';' }] },
  { name: 'mill tolerance in % read as mm', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: K, find: "return mill?.unit === '%' ?", replace: "return false ?" }] },
  { name: 'the pad edge uses the shoe outline', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: K, find: 'lineLoads(padOutline(pad), { ML, MC, W })', replace: 'lineLoads(outline, { ML, MC, W })' }] },
  { name: 'the weld throat taken as the leg', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: W, find: 'const throat = Number(weldLeg) / Math.SQRT2;', replace: 'const throat = Number(weldLeg);' }] },
  { name: 'the section I without the parallel-axis term', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: W, find: 'IL += (h * w ** 3) / 12 + w * h * ((x0 + x1) / 2 - xBar) ** 2;', replace: 'IL += (h * w ** 3) / 12;' }] },
  { name: 'overlapping plates counted twice', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: W, find: 'for (let j = 0; j < ys.length - 1; j += 1) if (filled(i, j)) cells.push([i, j]);', replace: 'for (let j = 0; j < ys.length - 1; j += 1) for (const r of rectangles) { const x = (xs[i] + xs[i + 1]) / 2; const y = (ys[j] + ys[j + 1]) / 2; if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) cells.push([i, j]); }' }] },
  { name: 'the largest load ignores the vertical stress', covers: ['SHOE-B2-AC2'],
    mutations: [{ file: W, find: 'maxWL: SL > 0 ? (Math.abs(Number(loads.WL)) * (S - SA)) / SL', replace: 'maxWL: SL > 0 ? (Math.abs(Number(loads.WL)) * S) / SL' }] },
  { name: 'WRC 537 gets the vertical load as a pull', covers: ['SHOE-B2-AC4'],
    mutations: [{ file: B, find: 'loads: { P: W,', replace: 'loads: { P: -W,' }] },
  { name: 'WRC 537 gets the moments in N·mm', covers: ['SHOE-B2-AC4'],
    mutations: [{ file: B, find: 'Mc: (WC * Number(height)) / 1000,', replace: 'Mc: WC * Number(height),' }] },
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
