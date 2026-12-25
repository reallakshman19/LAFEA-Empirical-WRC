/** Falsifiers for scripts/wrc-several-attachments-check.mjs (roadmap 3.4a), on its quick part (one small model, about 15 s). */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const FE = 'src/app/vessel-mesh/vessel-fe.js'; const LOADS = 'src/app/vessel-mesh/vessel-loads.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-several-attachments-check.mjs';
export const FALSIFIERS = [
  one('every load on the first attachment', FE, '= applyUnit(fe, a, load, size,', '= applyUnit(fe, attachments[0], load, size,'),
  one('every point read round the loaded attachment', FE, 'read(b, u, `${k}:${load}`)', 'read(a, u, `${k}:${load}`)'),
  one('the movement read at the wrong height', FE, 'cross(rotation, sub(b.loadPoint, transform.ref[b.cap]))', 'cross(rotation, sub(transform.ref[b.cap], b.loadPoint))'),
  one('the second tube\'s cap is not one piece', FE, 'groups.push(rings[0].map((_, q) => index.get(tubeId(q, levels.length - 1))));', "groups.push((g.id === 'N2' ? rings[0].slice(0, 8) : rings[0]).map((_, q) => index.get(tubeId(q, levels.length - 1))));"),
  one('the same load taken for each attachment', LOADS, 'loads[c.attachment]?.[c.load]', 'Object.values(loads)[0][c.load]'),
  one('the loads lose their signs', LOADS, 't + factor * c', 't + Math.abs(factor) * c'),
  one('a load on nothing is dropped', LOADS, 'if (!ids.has(id)) throw', 'if (false) throw'),
  one('a load by an unknown name is dropped', LOADS, '!LOAD_KEYS.includes(key) || ', ''),
  one('a load that is not a number is taken', LOADS, ' || !Number.isFinite(value)', ''),
  one('the largest named though a point cannot be read', LOADS, ' || points.some((p) => !Number.isFinite(p.stressIntensity))', ''),
];

if (isMain(import.meta.url)) {
  process.env.SEVERAL_QUICK = '1';
  await runFalsifiersInParallel(CHECK, FALSIFIERS);
}
