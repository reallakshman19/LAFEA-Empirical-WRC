/**
 * Falsifiers for scripts/shoe-fe-check.mjs (batch 5c1, the pipe-shoe shell FE). Each breaks the engine in memory
 * (scripts/lib/falsify.mjs); the check, in its quick part (SHOE_FE_QUICK, about 15 s each), must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const FE = 'src/app/shoe/shoe-fe.js';
const SOLVE = 'src/app/shoe/shoe-fe-solve.js';

export const CHECK = 'scripts/shoe-fe-check.mjs';
export const FALSIFIERS = [
  { name: 'the limit leaves out an arrangement', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: "types: Object.freeze(['B', 'D', 'F', 'G', 'H', 'J'])", replace: "types: Object.freeze(['B', 'D', 'F', 'G', 'H'])" }] },
  { name: 'the tab does not say which plates are joined at the foot only', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: '  ...SHOE_FE_FOOT_ONLY.limits,\n', replace: '' }] },
  { name: 'the IIW extrapolation\'s factors changed', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: 'const hs = (a, b) => 1.67 * a - 0.67 * b;', replace: 'const hs = (a, b) => 1.5 * a - 0.5 * b;' }] },
  { name: 'the toe without the weld leg', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: "        push('shoe', k, 'side', x, b.s0 - leg, [0, -1]);", replace: "        push('shoe', k, 'side', x, b.s0, [0, -1]);" }] },
  { name: 'read at the pipe wall\'s distances on the pad', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: "  const thick = (x, s) => (padBox && x > padBox.x0 && x < padBox.x1 && s > padBox.s0 && s < padBox.s1 ? T : t);", replace: '  const thick = () => t;' }] },
  { name: 'the beam stress not taken away', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: 'local: { x: total.x - beamX, h: total.h, xh: total.xh }', replace: 'local: { x: total.x, h: total.h, xh: total.xh }' }] },
  { name: 'the pad not added to the pipe', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: "      const th = onPad((xs[i] + xs[i + 1]) / 2, sMid) ? T : t;", replace: '      const th = t;' }] },
  { name: 'the load at the pipe, not the shoe\'s base', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: 'load: [cx, cy, zTop]', replace: 'load: [cx, cy, od / 2]' }] },
  { name: 'one pipe end left free', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: 'for (const i of [0, nx - 1]) for (let j = 0; j < ns; j += 1) fixed.push', replace: 'for (const i of [0]) for (let j = 0; j < ns; j += 1) fixed.push' }] },
  { name: 'the torque summed with the wrong sign', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: 'r.T -= txh * t * Rm * ds;', replace: 'r.T += txh * t * Rm * ds;' }] },
  { name: 'the beam stress from the far span on both sides', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: 'const side = x < load[0] ? sides.left : sides.right;', replace: 'const side = sides.left;' }] },
  { name: 'diagonals not mirrored (an unsymmetric mesh)', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: 'const flip = ((xs[i] + xs[i + 1]) / 2 - L / 2) * sMid < 0;', replace: 'const flip = false;' }] },
  { name: 'a load case\'s signs not disregarded', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: "  const loads = { W: Math.abs(num(W) || 0), WL: Math.abs(num(WL) || 0), WC: Math.abs(num(WC) || 0) };", replace: "  const loads = { W: num(W) || 0, WL: num(WL) || 0, WC: num(WC) || 0 };" }] },
  { name: 'a toe read across the pad\'s edge (5c2)', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: FE, find: '    if (!pts.every(([px, ps]) => thick(px, ps) === th)) return;', replace: '' }] },
  { name: 'the factor\'s back substitution skips the diagonal', covers: ['SHOE-B5-AC2'],
    mutations: [{ file: SOLVE, find: '      y[j] /= Lx[Lp[j]];\n    }\n    const out', replace: '    }\n    const out' }] },
];

if (isMain(import.meta.url)) { process.env.SHOE_FE_QUICK = '1'; runFalsifiers(CHECK, FALSIFIERS); }
