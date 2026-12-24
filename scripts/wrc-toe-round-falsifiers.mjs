/** Falsifiers for scripts/wrc-toe-round-check.mjs (docs/FATIGUE.md section 9): each break must fail the check. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const ROUND = 'src/app/trunnion/toe-round.js';
const FE = 'src/app/trunnion/trunnion-fe.js';
const RANGES = 'src/app/fatigue/fatigue-ranges.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-toe-round-check.mjs';
export const FALSIFIERS = [
  one('the pipe\'s stress is not turned to the toe', ROUND, "put('WELD', angle, face, hotSpot(onPipe, g.toeWeld, g.Tpad), n)", "put('WELD', angle, face, hotSpot(onPipe, g.toeWeld, g.Tpad), [1, 0])"),
  one('the shear turned the wrong way', ROUND, '+ 2 * ns * nx * v[2], along', '- 2 * ns * nx * v[2], along'),
  one('the tube\'s stress up and round it changed over', ROUND, 'hotSpot(onTube, g.weld.up, g.tw), [0, 1]', 'hotSpot(onTube, g.weld.up, g.tw), [1, 0]'),
  one('the pipe\'s wall used on the tube', ROUND, 'hotSpot(onTube, g.weld.up, g.tw)', 'hotSpot(onTube, g.weld.up, g.T / 3)'),
  one('the pad\'s wall used at its edge', ROUND, 'hotSpot(onPipe, g.toePad, g.T)', 'hotSpot(onPipe, g.toePad, g.Tpad)'),
  one('read at 0.4 of a wall, not carried to the toe', ROUND, '1.67 * v - 0.67 * far[i]', 'v'),
  one('the elements inside the rigid weld are read', ROUND, 'let j = g.weldLevel;', 'let j = 0;'),
  one('and on the pipe', ROUND, 'let k = g.weldRing;', 'let k = 0;'),
  one('past the end of the mesh all the same', ROUND, 'toe + wall > rows.at(-1).d', 'false'),
  one('a solid bar\'s stand-in tube is read', ROUND, 'if (g.solid) continue;', ''),
  one('the inside of the tube is the outside again', FE, "[['out', 'TOP'], ['in', 'BOTTOM']].map(([key, surface]) => { const s", "[['out', 'TOP'], ['in', 'TOP']].map(([key, surface]) => { const s"),
  one('the shear up the tube has the wrong sign half the way round', FE, 'const phi = Math.atan2(c[0] - g.xc, c[1]);', 'const phi = Math.atan2(c[0] - g.xc, Math.abs(c[1]));'),
  one('given without a rigid weld', FE, 'const round = g.weld?.link !== WELD_LINK.RIGID ? null', 'const round = !g.weld ? null'),
  one('the branch\'s side left out of the screen', RANGES, "  all[0].round.forEach((p, i) => {\n", "  all[0].round.forEach((p, i) => {\n    if (p.place === 'WELD_TUBE') return;\n"),
  one('the run\'s wall for the branch\'s side', RANGES, 'WELD_TUBE: g.tw', 'WELD_TUBE: g.T'),
  one('a place with a gap takes the largest of what is left', RANGES, 'const read = all.every(', 'const read = true || all.every('),
];
if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
