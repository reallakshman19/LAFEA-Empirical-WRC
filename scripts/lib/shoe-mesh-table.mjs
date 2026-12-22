/**
 * The pipe shoe's mesh table, read from docs/HANDOVER.md 3.3zz5 (its only copy): 24 hot-spot maxima of the 10" type E
 * shoe on its pad, MPa per kN, on mesh levels 0, 1 and 2, with the last change. scripts/shoe-fe-check.mjs solves the
 * meshes and compares; scripts/lafea-mesh-convergence-check.mjs judges the rows.
 */
import fs from 'node:fs';

const text = fs.readFileSync(new URL('../../docs/HANDOVER.md', import.meta.url), 'utf8');
const ROW = /^\s*\| (W|WL|WC) (shoe|pad edge) (outside|inside) (along|around) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) % \|\s*$/u;

export const SHOE_MESH_TABLE = Object.freeze(text.split('\n').map((line) => ROW.exec(line)).filter(Boolean).map((m) => Object.freeze({
  name: `${m[1]} ${m[2]} ${m[3]} ${m[4]}`,
  key: `${m[1]} ${m[2] === 'shoe' ? 'shoe' : 'padEdge'} ${m[3] === 'outside' ? 'out' : 'in'} ${m[4] === 'along' ? 'x' : 'h'}`,
  values: Object.freeze([m[5], m[6], m[7]].map(Number)),
  lastChange: Number(m[8]),
})));
/** The unknowns of those three meshes (shoe-fe-check.mjs holds them). */
export const SHOE_MESH_UNKNOWNS = Object.freeze([31008, 65642, 125182]);
