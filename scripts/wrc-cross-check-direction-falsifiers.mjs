/** Falsifiers for scripts/wrc-cross-check-direction-check.mjs: the cross-check turned about again, in whole or in part. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const NOZZLE = 'src/app/lafea/nozzle-shell.js';
const LUG = 'src/app/lafea/lug-shell.js';
const CONTOUR = 'src/app/wrc/fe-contour.js';
const MAP = 'src/app/wrc/vessel-fe-map.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-cross-check-direction-check.mjs';
export const FALSIFIERS = [
  one('the station measured from the wrong end again', NOZZLE, 'modelStation: length - station', 'modelStation: station'),
  one('a nozzle solved at the station typed', NOZZLE, '{ ...geometry, station: modelStation }', '{ ...geometry }'),
  one('a lug solved at the station typed', LUG, '{ ...geometry, station: modelStation }', '{ ...geometry }'),
  one('the result says the model\'s station', NOZZLE, 'attachmentRadius: g.r0, length, station }', 'attachmentRadius: g.r0, length, station: modelStation }'),
  one('the nozzle\'s picture left turned about', NOZZLE, 'fe.cases[0].field && shellwards(fe.cases[0].field)', 'fe.cases[0].field'),
  one('the lug\'s picture left turned about', LUG, 'fe.cases[0].field && shellwards(fe.cases[0].field)', 'fe.cases[0].field'),
  one('the lug\'s highest element left turned about', LUG, 'x: 0 - fe.cases[0].edgePeak.x', 'x: fe.cases[0].edgePeak.x'),
  one('A drawn on the station\'s side', CONTOUR, "{ label: 'A', s: 0, x: shape.a2, dx: 0, dy: -1 }", "{ label: 'A', s: 0, x: -shape.a2, dx: 0, dy: 1 }"),
  one('the unrolled shell drawn with the angle growing along s', MAP, 'a: p.y - (t.v[k] / f.rm) * DEG', 'a: p.y + (t.v[k] / f.rm) * DEG'),
  one('the unrolled shell read with the angle growing along s', MAP, 'const s = (-turn / DEG) * f.rm;', 'const s = (turn / DEG) * f.rm;'),
  one('Ml turned about by itself', NOZZLE, 'Ml: -(loads.Ml ?? 0)', 'Ml: loads.Ml ?? 0'),
  one('Vl turned about by itself', NOZZLE, 'Vl: loads.Vl ?? 0,\n    Mt', 'Vl: -(loads.Vl ?? 0),\n    Mt'),
  one('Mt turned about by itself', NOZZLE, 'Mt: loads.Mt ?? 0,\n  };', 'Mt: -(loads.Mt ?? 0),\n  };'),
];

if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
