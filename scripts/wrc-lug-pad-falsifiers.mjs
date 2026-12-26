/** Falsifiers for scripts/wrc-lug-pad-check.mjs (docs/FATIGUE.md section 12, a lug on a pad): each break must fail the check. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const FE = 'src/app/vessel-mesh/vessel-fe.js'; const LUG = 'src/app/wrc/lug-weld.js'; const TEXT = 'src/app/fatigue/not-read.js'; const SCREEN = 'src/app/wrc/wrc-fatigue.js';
const one = (name, file, find, replace) => ({ name, covers: ['WRC-LUG-PAD'], mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-lug-pad-check.mjs';
export const FALSIFIERS = [
  one('the shell under the lug has no pad', FE, "line[k + 1], edge[k + 1][f]], 'shell', g.Tpad);", "line[k + 1], edge[k + 1][f]], 'shell', T);"),
  one('the lug\'s toe is a leg above the shell, not the pad', FE, 'up: Tpad - T / 2 + a.weldLeg', 'up: T / 2 + a.weldLeg'),
  one('the pad\'s edge is no line of the mesh', FE, 'const past = g.pad ? [padEdge, ...', 'const past = g.pad ? [...'),
  one('the pad is thick everywhere', FE, '(offsets[k] + offsets[k + 1]) / 2 < padEdge ? g.Tpad : T', 'true ? g.Tpad : T'),
  one('the pad\'s edge is not read', FE, "...(g.pad ? [{ place: 'PAD_EDGE', from: padEdge, t: shell.T }] : [])", ''),
  one('the edge is read closer than the rule says', FE, 'from: padEdge, t: shell.T', 'from: padEdge, t: 0.7 * shell.T'),
  one('the pad is read over the shell alone', FE, "{ place: 'WELD', from: 0, t: g.Tpad }", "{ place: 'WELD', from: 0, t: shell.T }"),
  one('the weld on the pad has the shell\'s wall', LUG, 'Tpad: T + (pad?.thickness ?? 0), tw', 'Tpad: T, tw'),
  one('the pad does not reach the model', LUG, '...(pad ? { pad } : {}) }] };', '}] };'),
  one('a lug on a pad gets a pass', TEXT, "lugPad: Object.freeze({ withhold: true", "lugPad: Object.freeze({ withhold: false"),
  one('a lug on a pad gets the note of one without', SCREEN, 'Tpad > T ? NOT_READ.lugPad : ', ''),
  one('the page says it reads closer than it does', TEXT, 'edgeLow: 9', 'edgeLow: 4'),
];
if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
