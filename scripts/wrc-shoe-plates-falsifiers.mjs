/** Falsifiers for scripts/wrc-shoe-plates-check.mjs (docs/FATIGUE.md section 13): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const FE = 'src/app/shoe/shoe-fe.js';
const RANGES = 'src/app/fatigue/fatigue-ranges.js';
const PANEL = 'src/app/shoe/shoe-fe-panel.js';
const TEXT = 'src/app/fatigue/not-read.js';
const one = (name, file, find, replace) => ({ name, covers: ['WRC-SHOE-PLATES'], mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-shoe-plates-check.mjs';
export const FALSIFIERS = [
  one('the two faces of a plate are swapped', FE, "[['+', plus ? 'TOP' : 'BOTTOM'], ['-', plus ? 'BOTTOM' : 'TOP']]", "[['+', plus ? 'BOTTOM' : 'TOP'], ['-', plus ? 'TOP' : 'BOTTOM']]"),
  one('the stress along the plate is taken for the one up it', FE, 'const [near, far] = [0.4, 1].map((f) => at(foot + f * p.thickness, face)); const [across, along, shear]', 'const [near, far] = [0.4, 1].map((f) => at(foot + f * p.thickness, face)); const [along, across, shear]'),
  one('the shear is half of it', FE, 'ua * la * s.sigmaX + ub * lb * s.sigmaY + (ua * lb + ub * la) * s.tauXY]', '0.5 * (ua * la * s.sigmaX + ub * lb * s.sigmaY + (ua * lb + ub * la) * s.tauXY)]'),
  one('the plate is read at the pipe, not above the weld', FE, 'Math.sqrt(outside ** 2 - y ** 2) + leg;', 'Math.sqrt(outside ** 2 - y ** 2) - leg;'),
  one('the reading stops at 0.4 of the thickness', FE, 'near.map((v, j) => 1.67 * v - 0.67 * far[j]);\n        out.push', 'near.map((v) => 1 * v);\n        out.push'),
  one('a plate\'s end counts as its side', FE, "toEnd < 1e-6 * p.length ? 'end'", "toEnd < 1e-6 * p.length ? 'side'"),
  one('the line beside an end counts as its side', FE, "toEnd > leg + p.thickness ? 'side' : null", "'side'"),
  one('the corner of two plates is read', FE, 'met.some((m) => Math.abs(place - m.place) < m.reach) ? null', 'false ? null'),
  one('what is next to a corner reaches the screen', RANGES, 'if (!toe.edge) return;', ''),
  one('the ends and the sides share a row', RANGES, 'const id = `fatigue-plate-${toe.edge}`;', "const id = 'fatigue-plate-side';"),
  one('the plate\'s row has another wall', RANGES, 'thickness: toe.T,', 'thickness: 2 * toe.T,'),
  one('signs are lost between two load states', RANGES, 'scaled(result.cases[c].plateToes[k], v)), signed)', 'scaled(result.cases[c].plateToes[k], v)), false)'),
  one('the tab leaves the plates out', PANEL, '[...shoeStationRanges(...args), ...shoePlateRanges(...args)]', '[...shoeStationRanges(...args)]'),
  one('the shoe\'s screen gives a pass', TEXT, "shoe: Object.freeze({ withhold: true", "shoe: Object.freeze({ withhold: false"),
  one('the page says it reads closer than it does', TEXT, 'plateLow: 36, low: 33', 'plateLow: 36, low: 23'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
