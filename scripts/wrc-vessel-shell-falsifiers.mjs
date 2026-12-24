/**
 * Falsifiers for scripts/wrc-vessel-shell-check.mjs (roadmap 3.5b): each breaks one thing the model of an attachment on the
 * in-browser mesh must have. Run the quick part (six models built, two solved) once each.
 */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const FE = 'src/app/vessel-mesh/vessel-fe.js';
const one = (name, find, replace) => ({ name, mutations: [{ file: FE, find, replace }] });

export const CHECK = 'scripts/wrc-vessel-shell-check.mjs';
export const FALSIFIERS = [
  one('a circle in place of the saddle', 'Rm * Math.asin((g.rt * cos) / Rm)', 'g.rt * cos'),
  one('the band and the wall do not share their nodes', 'k === last ? name(k, q) : wall(name(k, q), s, x)', "wall(k === last ? `X${name(k, q)}` : name(k, q), s, x)"),
  one('elements too long for the curve', 'export const VESSEL_FE_FACET = 0.11;', 'export const VESSEL_FE_FACET = 0.4;'),
  one('the wall left whole under an open branch', 'if (!g.open) {', 'if (true) {'),
  one('the attachment\'s angle is not turned with it', 'round: [0, Math.cos(g.theta), -Math.sin(g.theta)], out: [0, Math.sin(g.theta), Math.cos(g.theta)]', 'round: [0, 1, 0], out: [0, 0, 1]'),
  one('the moments the wrong way round', '{ ML: axes.round, MC: axes.along,', '{ ML: axes.along, MC: axes.round,'),
  one('the side load turned about', 'FC: axes.round }', 'FC: scale(axes.round, -1) }'),
  one('the load taken at the wrong height', 'const about = add(M, cross(sub(a.loadPoint, transform.ref[a.cap]), F));', 'const about = add(M, cross(sub(add(a.loadPoint, axes.out), transform.ref[a.cap]), F));'),
  one('the points read a quarter turn off', '{ A: 3 * n, B: n, C: 2 * n, D: 0 }', '{ A: 0, B: 2 * n, C: 3 * n, D: n }'),
  one('an end left free', "n.end === 'A' || (n.end === 'B' && !one)", "n.end === 'A'"),
  one('the weld toe beside a tube left on the mid-wall', "g.kind === 'TUBE' ? toeBeside(", 'false ? toeBeside('),
  one('a toe that cannot be read is read', '(weld.readable ? ', '(true ? '),
  one('any size is taken', 'if (!(g.half[0] <= VESSEL_FE_MAX_RATIO * Rm))', 'if (false)'),
  one('a name used twice', 'ids.has(a.id) ||', ''),
];

if (isMain(import.meta.url)) {
  process.env.VESSEL_SHELL_QUICK = '1';
  await runFalsifiersInParallel(CHECK, FALSIFIERS);
}
