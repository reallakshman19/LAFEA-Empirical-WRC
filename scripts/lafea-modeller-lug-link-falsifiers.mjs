/**
 * Falsifiers for scripts/lafea-modeller-lug-link-check.mjs (roadmap 2.1). Each breaks the lug's "Open in modeller" in
 * memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const LINK = 'src/app/modeller/lug-link.js';
const FE = 'src/app/modeller/lug-link-fe.js';
const covers = ['ADV-MOD-2.1'];
const one = (name, file, find, replace) => ({ name, covers, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/lafea-modeller-lug-link-check.mjs';
export const FALSIFIERS = [
  one('length and width change places', LINK, 'along: footprint.length, around: footprint.width', 'along: footprint.width, around: footprint.length'),
  one('a value read through a product written over the tab\'s own', LINK, 'Math.abs(a - b) <= 1e-9', 'Math.abs(a - b) < 0'),
  one('the foot not sunk below the shell\'s curve', LINK, 'const overlap = trunnionOverlap(od / 2, around / 2);', 'const overlap = 0.01;'),
  one('a drawn length taken as typed', LINK, 'length: untouched ? undefined : drawn', 'length: drawn'),
  one('a drawn position taken as typed', LINK, 'station: untouched || (stationBlank && middle) ? undefined : at', 'station: untouched ? undefined : at'),
  one('a lug moved on a shell with no length sent back without one', LINK, 'same(length, drawn) && middle;', 'same(length, drawn);'),
  one('the lug put into whichever attachment is selected', LINK, 'if (from >= 0) return from;', ''),
  one('a nozzle turned into the lug', LINK, 'if (isRectangular(cases[vessel.active])) return vessel.active;', 'return vessel.active;'),
  one('a shared shell not called shared', LINK, 'after.attachments.length > 1 ?', 'false ?'),
  one('an inclined lug taken as square', LINK, 'if (num(p.inclination) !== 0)', 'if (false)'),
  one('a turned lug taken as in line', LINK, 'if (!footprint) problems', 'if (false) problems'),
  one('the lug\'s angle lost', LINK, "if (!same(cleanAngle(lug.attachmentAngle), read.angle)) lug.attachmentAngle = read.angle;", ''),
  one('the FE run on the tab\'s sizes, not the model\'s', FE, 'const vessel = mergeLug(tabVessel, readLug(features, id));', 'const vessel = mergeLug(tabVessel, readLug(features, id)) && tabVessel;'),
  one('a case with no loads run', FE, 'if (!FE_LOAD_KEYS.some((k) => reference.loadsBase?.[k])) return', 'if (false) return'),
  one('a case WRC 537 cannot read run', FE, 'if (reference.feMode === WRC_FE_MODE.BLOCKED) return', 'if (false) return'),
  one('other FE options than the tab\'s', FE, 'options: { ...VESSEL_FE_OPTIONS }', 'options: { plugFactor: 5 }'),
  one('a ratio beside a WRC 537 value near zero', FE, 'wrc > 0.05 * wrcGoverning.stressIntensity', 'true'),
  one('the first load case run, not the one selected', FE, 'feReferenceFor(vessel, vessel.active, c.activeCase)', 'feReferenceFor(vessel, vessel.active, 0)'),
  one('the load type lost on the way to the stress categories', FE, 'case: { ...c, loadType: active.loadType }', 'case: c'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
