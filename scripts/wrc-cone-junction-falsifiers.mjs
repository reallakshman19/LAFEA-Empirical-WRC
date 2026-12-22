/**
 * Falsifiers for scripts/wrc-cone-junction-check.mjs: each breaks the Appendix 1-8 cone junction check in memory
 * (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const CJ = 'src/app/extpressure/cone-junction.js';
const CASE = 'src/app/extpressure/cone-junction-case.js';
const UG = 'src/app/extpressure/ug28.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-cone-junction-check.mjs';
export const FALSIFIERS = [
  one('a Table 1-8.1 row mistyped', CJ, '[0.005, 7]', '[0.005, 8]'),
  one('Δ read from the row below, not interpolated', CJ, 'return y1 + ((ratio - x1) / (x2 - x1)) * (y2 - y1);', 'return y1 + 0 * x2 * y2;'),
  one('Q_L without f₁', CJ, 'const Q = (P * RL) / 2 + f1;', 'const Q = (P * RL) / 2;'),
  one('P/(Ss·E1) without E1', CJ, 'const ratio = P / (Ss * E1);', 'const ratio = P / Ss;'),
  one('A_rL without the Δ reduction', CJ, '(1 - 0.25 * ((P * RL - Q) / Q) * (delta / alphaDeg))', '(1 - 0 * ((P * RL - Q) / Q) * (delta / alphaDeg))'),
  one('A_rL with the inside radius', CJ, 'const { RL, Rs, tanA, cosA } = common({ DL, Ds, alphaDeg });\n  const Q = (P * RL) / 2 + f1;', 'const { Rs, tanA, cosA } = common({ DL, Ds, alphaDeg });\n  const RL = DL / 2 - ts;\n  const Q = (P * RL) / 2 + f1;'),
  one('M with 2 for 3 in its last term', CJ, '(RL * RL - Rs * Rs) / (3 * RL * tanA);', '(RL * RL - Rs * Rs) / (2 * RL * tanA);'),
  one('F_L without f₁·tan α', CJ, 'const F = P * M + f1 * tanA;', 'const F = P * M;'),
  one('A_TL with the full cone length', CJ, 'const AT = (LL * ts) / 2 + (Lc * tc) / 2 + As;', 'const AT = (LL * ts) / 2 + Lc * tc + As;'),
  one('B without ¾', CJ, 'const B = (0.75 * F * DL) / AT;', 'const B = (F * DL) / AT;'),
  one('A_es without cos α', CJ, 'const Ae = 0.55 * Math.sqrt(Ds * ts) * ((ts - t) + (tc - tr) / cosA);', 'const Ae = 0.55 * Math.sqrt(Ds * ts) * ((ts - t) + (tc - tr));'),
  one('N with 3 for 6 in its last term', CJ, '(RL * RL - Rs * Rs) / (6 * Rs * tanA);', '(RL * RL - Rs * Rs) / (3 * Rs * tanA);'),
  one('I′_s with 14 for 10.9', CJ, 'IsPrime: (A * D * D * AT) / 10.9', 'IsPrime: (A * D * D * AT) / 14'),
  one('A from B without the bisection settling', UG, 'for (let i = 0; i < 200; i += 1) {\n    const mid', 'for (let i = 0; i < 3; i += 1) {\n    const mid'),
  one('a B above the chart let through', UG, "if (at(Math.exp(hi)) < B) return { error:", "if (false) return { error:"),
  one('a negative F passed, not stopped', CASE, 'if (!(end.F > 0)) return { stopped:', 'if (false) return { stopped:'),
  one('α above 60° let through', CASE, 'if (v.alphaDeg > 60) return', 'if (v.alphaDeg > 600) return'),
];

if (isMain(import.meta.url)) {
  runFalsifiers(CHECK, FALSIFIERS, { timeout: 120000 });
}
