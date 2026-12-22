/** Reads shell results from CalculiX: surface stresses at the integration points, along a line on the pipe. */
import { datTables } from './ccx.mjs';

const ROOT3 = Math.sqrt(3);

/**
 * Surface stresses at each in-plane integration point of the printed shell elements: an S8R is solved as a solid with
 * two points through the wall at ±1/√3 of its half thickness, so the two give the straight line to both faces.
 * Returns [{ element, position (mid-wall), out: {x, h, xh}, in: {...} }], x along the pipe, h round it.
 */
export function pipeSurfaceStresses(stressRows, coordRows) {
  if (stressRows.length !== coordRows.length) throw new Error('Stress and coordinate tables differ in length.');
  const byElement = new Map();
  stressRows.forEach((r, i) => {
    if (coordRows[i][0] !== r[0] || coordRows[i][1] !== r[1]) throw new Error('Stress and coordinate rows do not match.');
    if (!byElement.has(r[0])) byElement.set(r[0], []);
    byElement.get(r[0]).push({ s: r.slice(2, 8), p: coordRows[i].slice(2, 5) });
  });
  const out = [];
  for (const [element, points] of byElement) {
    const half = points.length / 2;
    for (let k = 0; k < half; k += 1) {
      const pair = [points[k], points[k + half]];
      const radius = ({ p }) => Math.hypot(p[1], p[2]);
      const [inner, outer] = radius(pair[0]) < radius(pair[1]) ? pair : [pair[1], pair[0]];
      const position = [0, 1, 2].map((d) => (inner.p[d] + outer.p[d]) / 2);
      const th = Math.atan2(position[1], position[2]);
      const [c, s] = [Math.cos(th), Math.sin(th)];
      // Printed order: sxx, syy, szz, sxy, sxz, syz. Hoop direction (0, cos θ, −sin θ).
      const local = ({ s: [xx, yy, zz, xy, xz, yz] }) => ({ x: xx, h: c * c * yy + s * s * zz - 2 * c * s * yz, xh: c * xy - s * xz });
      const [a, b] = [local(outer), local(inner)];
      const face = (sign) => Object.fromEntries(['x', 'h', 'xh'].map((key) => [key, (a[key] + b[key]) / 2 + (sign * ROOT3 * (a[key] - b[key])) / 2]));
      out.push({ element, position, out: face(1), in: face(-1) });
    }
  }
  return out;
}

/** Averages points that share a distance (either side of an axis), sorted by distance: [{ d, out, in }]. */
export function profile(points, distanceOf, merge = 1e-2) {
  const rows = points.map((p) => ({ d: distanceOf(p.position), p })).sort((a, b) => a.d - b.d);
  const groups = [];
  for (const row of rows) {
    const g = groups.at(-1);
    if (g && row.d - g.d0 <= merge) g.items.push(row); else groups.push({ d0: row.d, items: [row] });
  }
  return groups.map(({ items }) => {
    const mean = (f) => items.reduce((t, i) => t + f(i), 0) / items.length;
    const faceOf = (sf) => Object.fromEntries(['x', 'h', 'xh'].map((key) => [key, mean((i) => i.p[sf][key])]));
    return { d: mean((i) => i.d), out: faceOf('out'), in: faceOf('in'), count: items.length };
  });
}

/** A straight line between neighbours of a profile, at distance d (never beyond its ends by more than one step). */
export function at(rows, d, face, key) {
  let k = 0;
  while (k < rows.length - 2 && rows[k + 1].d < d) k += 1;
  const [a, b] = [rows[k], rows[k + 1]];
  return a[face][key] + ((b[face][key] - a[face][key]) * (d - a.d)) / (b.d - a.d);
}

/** Tables of a many-step .dat file by title: one array of rows per step, in step order. */
export function perStep(dat, pattern) {
  return datTables(dat).filter((t) => pattern.test(t.title)).map((t) => t.rows);
}
