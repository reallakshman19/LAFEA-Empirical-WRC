/**
 * Loads on the whole shell (roadmap 3.4a, docs/VESSEL-MESH.md section 4): the unit solutions of vessel-fe.js added up for
 * each attachment's own loads, and what the attachments do to each other. Pure; no DOM.
 */
import { tresca } from '../lafea/nozzle-shell.js';
import { UNIT_LOADS } from './vessel-fe.js';

const KEYS = ['longitudinal', 'circumferential', 'shear'];

/** The model's own directions (vessel-fe.js): FA straight out, FL along x, FC round, ML about round, MC about x, MT about out. */
export const LOAD_KEYS = Object.freeze(Object.keys(UNIT_LOADS));

/**
 * The points round every attachment under loads = { [attachment id]: { FA, FL, FC (N), ML, MC, MT (N·mm) } }, all acting
 * together. A load left out is 0; a load on an attachment the model does not have is refused, never dropped.
 */
export function addUpLoads(result, loads) {
  const ids = new Set(result.attachments.map((a) => a.id));
  for (const [id, own] of Object.entries(loads)) {
    if (!ids.has(id)) throw new Error(`The model has no attachment "${id}".`);
    for (const [key, value] of Object.entries(own)) if (!LOAD_KEYS.includes(key) || !Number.isFinite(value)) throw new Error(`${id}: the load ${key} is not one of ${LOAD_KEYS.join(', ')} with a number.`);
  }
  const parts = result.cases.map((c) => ({ c, factor: (loads[c.attachment]?.[c.load] ?? 0) / c.unit })).filter(({ factor }) => factor !== 0);
  const sum = (id, list) => result.cases[0].points[id][list].map((p, i) => {
    const total = Object.fromEntries(KEYS.map((key) => [key, parts.reduce((t, { c, factor }) => t + factor * c.points[id][list][i][key], Number.isFinite(p[key]) ? 0 : NaN)]));
    return { place: p.place, location: p.location, ...total, stressIntensity: tresca(total.longitudinal, total.circumferential, total.shear) };
  });
  return Object.fromEntries([...ids].map((id) => [id, { edge: sum(id, 'edge'), hot: sum(id, 'hot') }]));
}

/** The largest stress intensity of a list of points, and where; null where one of them could not be read. */
export function largestOf(points) {
  if (!points.length || points.some((p) => !Number.isFinite(p.stressIntensity))) return null;
  return points.reduce((top, p) => (p.stressIntensity > top.stressIntensity ? p : top));
}
