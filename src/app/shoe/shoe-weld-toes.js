/**
 * The hot spots beside a shoe's rigid weld (shoe-fe.js `weldLink`), on both sides of it, the whole way along every plate and at its two ends
 * (docs/FATIGUE.md section 14). Pure; for shoe-fe.js.
 *
 * As toe-round.js reads a trunnion's: one at the middle of every column of the mesh, from the middles of neighbouring rows of elements, 0.4 and 1.0 of
 * the wall past the toe, carried to it (hotSpot). The elements inside the weld carry no stress and are left out.
 */
import { hotSpot } from '../trunnion/toe-round.js';

const mean = (a, b) => (a + b) / 2;
const NEAR = 1e-6;

/** The toe on the pipe (or its pad): [{ plate, edge, toe: [x, s], dir, T, rows: [{ d, at: [x, s], id }] }], d from the toe. `boxes`: each plate's foot. */
export function pipeToes(fe, boxes) {
  const { plates, leg, Rm, xs, ss, padBox, t, T } = fe.geometry; const near = NEAR * Rm; const out = [];
  const wall = ([x, s]) => (padBox && x > padBox.x0 && x < padBox.x1 && s > padBox.s0 && s < padBox.s1 ? T : t);
  const clear = (b, [x, s], far) => x < b.x0 - leg - far || x > b.x1 + leg + far || s < b.s0 - leg - far || s > b.s1 + leg + far;
  plates.forEach((p, k) => {
    const web = p.kind === 'web'; const b = boxes[k];
    for (const [edge, alongX] of [['side', web], ['end', !web]]) {
      // The toe's line runs along x or round s; the rows of elements go away from it the other way.
      const [run, off] = alongX ? [xs, ss] : [ss, xs]; const [from, to] = alongX ? [b.x0, b.x1] : [b.s0, b.s1]; const [lo, hi] = alongX ? [b.s0, b.s1] : [b.x0, b.x1];
      for (const sign of [-1, 1]) {
        const toe = sign < 0 ? lo - leg : hi + leg; const start = off.findIndex((v) => Math.abs(v - toe) < near);
        const line = [];
        for (let i = 0; i < run.length - 1; i += 1) {
          if (run[i] < from - near || run[i + 1] > to + near) continue;
          const mid = mean(run[i], run[i + 1]); const spot = (v) => (alongX ? [mid, v] : [v, mid]); const thick = wall(spot(toe + sign * near)); const rows = [];
          for (let j = start; j + sign >= 0 && j + sign < off.length && (rows.length < 2 || rows.at(-1).d < thick); j += sign) {
            const at = spot(mean(off[j], off[j + sign])); if (wall(at) !== thick) break; // the 1.0 point stays on the toe's own wall, or the toe is not read
            const cell = Math.min(j, j + sign); rows.push({ d: Math.abs((alongX ? at[1] : at[0]) - toe), at, id: alongX ? `PE:${i}:${cell}` : `PE:${cell}:${i}` });
          }
          if (rows.length < 2 || rows.at(-1).d < thick) continue;
          line.push({ mid, T: thick, rows });
        }
        // A side is read at the plate's two ends too, where bending along the plate is highest: the straight line through its two nearest columns.
        const past = (at, near2, next) => (near2 && next && near2.T === next.T ? [{ ...near2, mid: at, next, share: (at - near2.mid) / (near2.mid - next.mid) }] : []);
        const ends = edge === 'side' ? [...past(from, line[0], line[1]), ...past(to, line.at(-1), line.at(-2))] : [];
        // Where two plates meet, their toes make an inside corner, where a shell's stress grows with the mesh: not read within a wall of it.
        for (const { mid, ...st } of [...line, ...ends]) {
          const spot = (v) => (alongX ? [mid, v] : [v, mid]);
          if ([0.4, 1].every((f) => boxes.every((o, m) => m === k || clear(o, spot(toe + sign * f * st.T), st.T)))) out.push({ place: 'shoe', plate: k, edge, toe: spot(toe), dir: alongX ? [0, sign] : [sign, 0], ...st });
        }
      }
    }
  });
  return out;
}

/** What one such toe reads: { out, in } from `value(id)`, one quad of elements' own { out, in } of { x, h, xh }. */
export function readPipeToe(st, value) {
  const at = ({ rows }, sf) => hotSpot(rows.map(({ d, id }) => { const [a, b] = ['a', 'b'].map((half) => value(`${id}:${half}`)[sf]); return { d, value: [mean(a.x, b.x), mean(a.h, b.h), mean(a.xh, b.xh)] }; }), 0, st.T);
  return Object.fromEntries(['out', 'in'].map((sf) => {
    const own = at(st, sf); const next = st.next && at(st.next, sf);
    const [x, h, xh] = next ? own.map((v, i) => v + st.share * (v - next[i])) : own;
    return [sf, { x, h, xh }];
  }));
}

/**
 * The toe on each plate, a weld's leg above the pipe: at the middle of every column on both faces, and at the plate's two ends, the straight line
 * through the two nearest columns. `value(id)`: one element's own { '+', '-' } of [up it, along it, the shear]. `edge` null within a weld and a plate's
 * thickness of a plate that crosses it.
 */
export function plateWeldToes(fe, met, value) {
  const { plates, xs, ss, Rm, weld } = fe.geometry; const height = new Map(fe.nodes.map((n) => [n.nodeId, n.position[2]])); const out = [];
  plates.forEach((p, k) => {
    const web = p.kind === 'web'; const name = web ? `W${k}` : `G${k}`; const cols = weld.plates[k]; const start = web ? p.x - p.length / 2 : p.y - p.length / 2;
    const place = cols.map((c) => (web ? xs[c] : Rm * Math.sin(ss[c] / Rm)) - start); const crossed = met(p, k);
    const middles = cols.slice(1).map((_, n) => mean(place[n], place[n + 1])); const last = middles.length - 1;
    for (const face of ['+', '-']) {
      const each = middles.map((_, n) => {
        const z = (m) => mean(height.get(`${name}:${cols[n]}:${m}`), height.get(`${name}:${cols[n + 1]}:${m}`)); const toe = z(weld.level); const rows = [];
        for (let m = weld.level; height.has(`${name}:${cols[n]}:${m + 1}`) && (rows.length < 2 || rows.at(-1).d < p.thickness); m += 1) {
          const [a, b] = ['a', 'b'].map((half) => value(`${name}:${cols[n]}:${m}:${half}`)[face]);
          rows.push({ d: mean(z(m), z(m + 1)) - toe, value: a.map((v, i) => mean(v, b[i])) });
        }
        return hotSpot(rows, 0, p.thickness);
      });
      // The end itself is a free edge: nothing pulls along the plate there and it has no shear, so only the stress up the plate is carried to it.
      const end = (at, n, l) => [each[n][0] + ((at - middles[n]) / (middles[n] - middles[l])) * (each[n][0] - each[l][0]), 0, 0];
      const put = (at, edge, [across, along, shear]) => out.push({ plate: k, face, place: at, edge: crossed.some((m) => Math.abs(at - m.place) < m.reach) ? null : edge, T: p.thickness, across, along, shear });
      put(place[0], 'end', end(place[0], 0, 1));
      middles.forEach((at, n) => put(at, 'side', each[n]));
      put(place.at(-1), 'end', end(place.at(-1), last, last - 1));
    }
  });
  return out;
}
