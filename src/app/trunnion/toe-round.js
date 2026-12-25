/**
 * The hot spots the whole way round a trunnion's or branch's rigid weld, on both sides of it (docs/FATIGUE.md section 9): on the pipe
 * (or its pad), on the tube, and at the pad's edge. One at the middle of every column of the mesh, on both faces. Pure; for trunnion-fe.js.
 *
 * On the pipe the toe is the end of the rigid piece along the shell, and the stress is turned to the toe's own direction at that column; on the tube it
 * is the end of the rigid piece up it. The stress is read 0.4 and 1.0 of a wall on from the toe (the pipe's wall with its pad, the tube's, or
 * the pipe's at the pad's edge), by a straight line between the middles of neighbouring rows of elements, and carried to the toe:
 * the points of joints.js HOT_SPOT_BASIS, as the axis points are read. The elements inside the rigid piece carry no stress and are left out.
 */
const mean = (a, b) => (a + b) / 2;

/** rows: [{ d, value }], d rising. The value 0.4 and 1.0 walls past the toe, carried to it; null where the rows end short of that. */
export function hotSpot(rows, toe, wall) {
  if (rows.length < 2 || toe + wall > rows.at(-1).d) return null;
  const at = (d) => {
    let k = 0;
    while (k < rows.length - 2 && rows[k + 1].d < d) k += 1;
    const [a, b] = [rows[k], rows[k + 1]];
    const share = (d - a.d) / (b.d - a.d);
    return a.value.map((v, i) => v + share * (b.value[i] - v));
  };
  const far = at(toe + wall);
  return at(toe + 0.4 * wall).map((v, i) => 1.67 * v - 0.67 * far[i]);
}

/**
 * g: the model's geometry (buildTrunnionFe). pipe(id), tube(id): one element's { out, in }: { x, h, xh }, along the pipe or up the tube, round it, and the
 * shear. Returns [{ place: 'WELD', 'WELD_TUBE' or 'PAD_EDGE', angle (degrees round the tube: 0 beside it, 90 along the pipe), face: 'outside' or
 * 'inside', across, along, shear }], NaN where the mesh does not reach. A solid trunnion's tube is a stand-in for a bar, so it is not read.
 */
export function toeRound(g, { pipe, tube }) {
  const out = [];
  const quad = (read, id, face) => { const [a, b] = ['a', 'b'].map((half) => read(`${id}:${half}`)[face]); return [mean(a.x, b.x), mean(a.h, b.h), mean(a.xh, b.xh)]; };
  const put = (place, angle, face, v, [ns, nx]) => out.push({
    place, angle, face, ...(v ? { across: ns * ns * v[1] + nx * nx * v[0] + 2 * ns * nx * v[2], along: nx * nx * v[1] + ns * ns * v[0] - 2 * ns * nx * v[2], shear: (v[0] - v[1]) * ns * nx + v[2] * (ns * ns - nx * nx) } : { across: NaN, along: NaN, shear: NaN }),
  });
  for (let q = 0; q < g.m; q += 1) {
    const q1 = (q + 1) % g.m;
    const phi = g.phis[q] + Math.atan2(Math.sin(g.phis[q1] - g.phis[q]), Math.cos(g.phis[q1] - g.phis[q])) / 2;
    const angle = (phi * 180) / Math.PI;
    const toward = [g.Rm * Math.asin((g.rt * Math.cos(phi)) / g.Rm), g.rt * Math.sin(phi)];
    const n = toward.map((v) => v / Math.hypot(...toward));
    const heights = g.tubeLevels.map((_, j) => mean(g.tubeHeight(q, j), g.tubeHeight(q1, j)));
    for (const [face, sf] of [['outside', 'out'], ['inside', 'in']]) {
      const onPipe = [];
      for (let k = g.weldRing; k < g.offsets.length - 1; k += 1) onPipe.push({ d: mean(g.offsets[k], g.offsets[k + 1]), value: quad(pipe, `RQ:${k}:${q}`, sf) });
      put('WELD', angle, face, hotSpot(onPipe, g.toeWeld, g.Tpad), n);
      if (g.pad) put('PAD_EDGE', angle, face, hotSpot(onPipe, g.toePad, g.T), n);
      if (g.solid) continue;
      const onTube = [];
      for (let j = g.weldLevel; j < heights.length - 1; j += 1) {
        onTube.push({ d: mean(heights[j], heights[j + 1]), value: quad(tube, `TQ:${q}:${j}`, sf) });
        if (onTube.length > 1 && onTube.at(-1).d >= g.weld.up + g.tw) break;
      }
      put('WELD_TUBE', angle, face, hotSpot(onTube, g.weld.up, g.tw), [0, 1]);
    }
  }
  return out;
}
