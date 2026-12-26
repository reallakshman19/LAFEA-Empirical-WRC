/** Falsifiers for scripts/wrc-shoe-plates-check.mjs (docs/FATIGUE.md sections 13 and 14): each break must fail the check. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const FE = 'src/app/shoe/shoe-fe.js'; const TOES = 'src/app/shoe/shoe-weld-toes.js'; const RUN = 'src/app/shoe/shoe-weld-run.js'; const MEET = 'src/app/shoe/shoe-meet.js';
const RANGES = 'src/app/fatigue/fatigue-ranges.js'; const PANEL = 'src/app/shoe/shoe-fe-panel.js'; const TEXT = 'src/app/fatigue/not-read.js';
const one = (name, file, find, replace) => ({ name, covers: ['WRC-SHOE-PLATES'], mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-shoe-plates-check.mjs';
export const FALSIFIERS = [
  one('the two faces of a plate are swapped', FE, "[['+', plus ? 'TOP' : 'BOTTOM'], ['-', plus ? 'BOTTOM' : 'TOP']]", "[['+', plus ? 'BOTTOM' : 'TOP'], ['-', plus ? 'TOP' : 'BOTTOM']]"),
  one('the stress along the plate is taken for the one up it', FE, '[project(s, ua, ub), project(s, la, lb),', '[project(s, la, lb), project(s, ua, ub),'),
  one('the shear is half of it', FE, 'ua * la * s.sigmaX + ub * lb * s.sigmaY + (ua * lb + ub * la) * s.tauXY]', '0.5 * (ua * la * s.sigmaX + ub * lb * s.sigmaY + (ua * lb + ub * la) * s.tauXY)]'),
  one('the plate is read from the pipe, not from above the weld', TOES, 'const toe = z(weld.level);', 'const toe = z(0);'),
  one('a free edge is given stress along it', TOES, '(each[n][0] - each[l][0]), 0, 0];', '(each[n][0] - each[l][0]), each[n][1], each[n][2]];'),
  one('a plate\'s end counts as its side', TOES, "put(place[0], 'end', end(place[0], 0, 1));", "put(place[0], 'side', end(place[0], 0, 1));"),
  one('the corner of two plates is read on the plates', TOES, 'crossed.some((m) => Math.abs(at - m.place) < m.reach) ? null', 'false ? null'),
  one('the corner of two plates is read on the pipe', TOES, 'boxes.every((o, m) => m === k || clear(', 'boxes.every((o, m) => true || clear('),
  one('a side is not read at the plate\'s ends', TOES, "const ends = edge === 'side' ? [", "const ends = edge === 'none' ? ["),
  one('what is next to a corner reaches the screen', RANGES, 'if (!toe.edge) return;', ''),
  one('the ends and the sides share a row', RANGES, 'const id = `fatigue-plate-${toe.edge}`;', "const id = 'fatigue-plate-side';"),
  one('the plate\'s row has another wall', RANGES, 'thickness: toe.T,', 'thickness: 2 * toe.T,'),
  one('signs are lost between two load states', RANGES, 'scaled(result.cases[c].plateToes[k], v)), signed)', 'scaled(result.cases[c].plateToes[k], v)), false)'),
  one('the tab leaves the plates out', RUN, '[...shoeStationRanges(...args), ...shoePlateRanges(...args)]', '[...shoeStationRanges(...args)]'),
  one('the weld holds the plates\' line only', FE, 'for (const i of [index.get(id(c, 0)), ...own, ...round, ...plate]) union(mid, i);', 'for (const i of [index.get(id(c, 0)), ...round, ...plate]) union(mid, i);'),
  one('the nodes beside the plate are held against turning', FE, 'for (const i of [...own.filter((v) => !block(v)), ...plate]) twist.set(', 'for (const i of plate) twist.set('),
  one('webs keep rows of their own', FE, 'const lev = rowsOf(z0); // with the weld', 'const lev = levels(z0); // with the weld'),
  one('a shoe whose plates meet gets a pass', MEET, 'return plates.some((p, i)', 'return !plates.some((p, i)'),
  one('a plate that just reaches past another one counts as a crossing', MEET, '>= o.thickness / 2 + weldLeg + p.thickness', '>= 0'),
  one('a shoe on a pad gets a pass', TEXT, 'shoe.pad ? NOT_READ.shoePad : ', ''),
  one('the tab gives every shoe the same note', PANEL, 'return input && shoeNotRead(input);', 'return input && NOT_READ.shoe;'),
  one('the page says it reads closer than it does', TEXT, 'crossed: 2, high: Object.freeze([1, 42])', 'crossed: 2, high: Object.freeze([1, 22])'),
  one('a load asks for a new run', RUN, 'key: JSON.stringify(input) }', 'key: JSON.stringify([input, state.cases]) }'),
  one('the run solves the shoe without its weld', 'src/app/shoe/shoe-weld-worker.js', '{ level, weldLink: SHOE_WELD_RIGID }', '{ level }'),
];
if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
