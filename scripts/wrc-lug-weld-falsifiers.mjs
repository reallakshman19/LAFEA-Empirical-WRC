/** Falsifiers for scripts/wrc-lug-weld-check.mjs (docs/FATIGUE.md section 12): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const FE = 'src/app/vessel-mesh/vessel-fe.js';
const LUG = 'src/app/wrc/lug-weld.js';
const RUN = 'src/app/wrc/wrc-weld-run.js';
const SCREEN = 'src/app/wrc/wrc-fatigue.js';
const TEXT = 'src/app/fatigue/not-read.js';
const one = (name, file, find, replace) => ({ name, covers: ['WRC-LUG-WELD'], mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-lug-weld-check.mjs';
export const FALSIFIERS = [
  one('the footprint is taken for the lug itself', RUN, '[g.c1 - leg, g.c2 - leg]', '[g.c1, g.c2]'),
  one('width and length are swapped', RUN, '[g.c1 - leg, g.c2 - leg]', '[g.c2 - leg, g.c1 - leg]'),
  one('the lug\'s place along the shell is lost', RUN, 'station: known ? g.x : 4 * g.Rm, halfRound', 'station: g.L / 2, halfRound'),
  one('a lug on a pad is solved as if it had none', RUN, '...(pad ? { pad } : {}) };', '};'),
  one('a pad reaches as far as on its widest side', RUN, '? { width: Math.min((Number(c.padWidth)', '? { width: Math.max((Number(c.padWidth)'),
  one('a pad too narrow to be read is let through', RUN, 'if (pad && !(pad.width > LUG_PAD_REACH', 'if (false && !(pad.width > LUG_PAD_REACH'),
  one('the rigid end is close to the weld', RUN, 'LUG_ARM * 2 * Math.max(', 'LUG_ARM * Math.min('),
  one('a footprint no wider than its welds is let through', RUN, 'if (!(halfRound > 0 && halfAlong > 0))', 'if (false)'),
  one('every attachment gets the trunnion\'s worker', RUN, 'startWorker(c);', 'startWorker();'),
  one('the leg is not asked for on a lug', 'src/app/wrc/wrc-inputs.js', "only: 'ROUND TRUNNION RECTANGULAR'", "only: 'ROUND TRUNNION'"),
  one('the weld is left out of the toe', FE, 'half: lug.map((v) => v + a.weldLeg)', 'half: lug'),
  one('the toe\'s corners are twice as round', FE, 'corner: a.weldLeg, leg', 'corner: 2 * a.weldLeg, leg'),
  one('the lug is half as thick', FE, 'wall: 2 * lug[1 - long]', 'wall: lug[1 - long]'),
  one('the weld may not twist', FE, 'twist.set(i, legDirection(nodes[own[0]], nodes[i]));', '{}'),
  one('the weld does not hold the lug\'s side', FE, '...members[k], ...steps.slice(1).map((__, j) => lugId(k, j + 1))]', '...members[k]]'),
  one('the lug is read from the shell, not from the weld\'s toe', FE, 'return hotSpot(rows, g.up, g.wall);', 'return hotSpot(rows, 0, g.wall);'),
  one('the lug\'s two ends are not read', FE, "const read = [[stations[0], end(stations[0], 0, 1)], ...middles.map((v, k) => [v, each[k]]), [stations.at(-1), end(stations.at(-1), last, last - 1)]];", 'const read = middles.map((v, k) => [v, each[k]]);'),
  one('the toe\'s own direction is lost', FE, 'across: ns * ns * h + nx * nx * x + 2 * ns * nx * xh', 'across: nx * nx * h + ns * ns * x + 2 * ns * nx * xh'),
  one('the shell is read over the lug\'s thickness', LUG, 'Tpad: T + (pad?.thickness ?? 0), tw: 2 * Math.min(halfRound, halfAlong)', 'Tpad: T + (pad?.thickness ?? 0), tw: T'),
  one('a thin lug\'s torsion is held as a trunnion\'s', SCREEN, '(lug ? (tw', '(false ? (tw'),
  one('a thick lug\'s torsion gets a pass', SCREEN, 'tw <= LUG_TORSION_WALLS * T * (1 + 1e-9)', 'true'),
  one('torsion is judged on thicker lugs than the solids allow', TEXT, 'LUG_TORSION_WALLS = 2', 'LUG_TORSION_WALLS = 4'),
  one('a lug gets the trunnion\'s note', SCREEN, 'return lug ? (Tpad > T ? NOT_READ.lugPad : NOT_READ.lugWeld) : open', 'return open'),
  one('the page says it reads closer than it does', TEXT, 'bending: Object.freeze([0, 54])', 'bending: Object.freeze([0, 40])'),
  one('the cross-check alone gives a pass', SCREEN, '? NOT_READ.lug : NOT_READ.nozzle', '? NOT_READ.lugWeld : NOT_READ.nozzle'),
];
if (isMain(import.meta.url)) { process.env.LUG_WELD_QUICK = '1'; runFalsifiers(CHECK, FALSIFIERS); }
