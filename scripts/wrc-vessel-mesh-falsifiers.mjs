/**
 * Falsifiers for scripts/wrc-vessel-mesh-check.mjs (roadmap 3.5a): each breaks one thing a mesh must have. Run the quick
 * part (six layouts) once each. Those marked "report off" also silence the mesher's own report, to show that the check
 * does not lean on it.
 */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const EXACT = 'src/app/vessel-mesh/exact.js';
const DELAUNAY = 'src/app/vessel-mesh/delaunay.js';
const MESH = 'src/app/vessel-mesh/sheet-mesher.js';
const QUALITY = 'src/app/vessel-mesh/sheet-quality.js';
const quiet = { file: MESH, find: 'if (quality.problems.length) throw', replace: 'if (false) throw' };
const one = (name, file, find, replace, ...more) => ({ name, mutations: [{ file, find, replace }, ...more] });
const LAST = 'const triangles = inside(points, periodicTriangles(space, points));\n  const nodes';

export const CHECK = 'scripts/wrc-vessel-mesh-check.mjs';
export const FALSIFIERS = [
  one('a tie is left to rounding (side)', EXACT, 'return exactOrient(ax, ay, bx, by, cx, cy);', 'return det;'),
  one('a tie is left to rounding (circle)', EXACT, 'return exactInCircle(ax, ay, bx, by, cx, cy, dx, dy);', 'return det;'),
  one('edges are never flipped', DELAUNAY, 'if (s !== 0) return s > 0;', 'if (s !== 0) return false;'),
  one('a hole\'s line is dropped (report off)', MESH, LAST, 'const triangles = inside(points, periodicTriangles(space, points)).filter((t) => !(t.includes(0) && t.includes(1)));\n  const nodes', quiet),
  one('one triangle turned over (report off)', MESH, LAST, 'const triangles = inside(points, periodicTriangles(space, points)).map((t, k) => (k === 40 ? [t[0], t[2], t[1]] : t));\n  const nodes', quiet),
  one('a node twice on the side (report off)', MESH, '  const nodes = points.map(', '  points.push({ ...points.find((p) => p.end === \'A\' && p.s < -0.49 * width), id: \'TWICE\' });\n  const nodes = points.map(', quiet),
  one('a given point is moved (report off)', MESH, 's: wrap(p.s, width), x: p.x, hole: p.hole ?? null', 's: wrap(p.s + (i === 3 ? 0.01 : 0), width), x: p.x, hole: p.hole ?? null', quiet),
  one('the holes are filled in (report off)', MESH, 'const inside = (points, list) => list.filter((t) => !insideHole(points, t, fixed.length, space, shapes));', 'const inside = (points, list) => list;', quiet),
  one('nothing is copied beyond the sides', MESH, 'beyond(grid.width, (s) => s < -half + margin);', ''),
  one('points crowd the holes\' lines (report off)', MESH, 'clear: 0.62,', 'clear: 0.02,', quiet, { file: MESH, find: '< 0.55 * long', replace: '< 0' }, { file: MESH, find: 'poor: 28', replace: 'poor: 0' }),
  one('the poor triangles are left (report off)', MESH, 'fill: 1.25,', 'fill: 1.9,', quiet),
  one('the mesh does not grow finer at the holes', MESH, 'const v = h.local[k] + slope', 'const v = 9 * h.local[k] + slope', quiet),
  one('overlapping holes are taken', MESH, 'if (contains(a, ...b[0]) || contains(b, ...a[0])) return 0;', ''),
  one('holes are compared without going round', MESH, 'const shift = width * Math.round((mid(a) - mid(b)) / width);', 'const shift = 0;'),
  one('a hole over an end is taken', MESH, 's.maxX > length - step', 'false'),
  one('a poor mesh is handed over', QUALITY, 'if (!(leastAngle >= limits.leastAngle))', 'if (false)'),
  one('one run changes the next', MESH, 'const least = SHEET_METHOD.apart * p.h;', 'globalThis.runs = (globalThis.runs ?? 0) + 1; const least = (SHEET_METHOD.apart + 0.05 * ((globalThis.runs >> 9) % 3)) * p.h;'),
];

if (isMain(import.meta.url)) {
  process.env.VESSEL_MESH_QUICK = '1';
  await runFalsifiersInParallel(CHECK, FALSIFIERS);
}
