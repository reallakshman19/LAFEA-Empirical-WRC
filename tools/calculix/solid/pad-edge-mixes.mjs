/**
 * What a WRC 537 result at a pad's edge, or at a nozzle without a pad, is worth when the loads act together: reads pad-edge.json, needs no CalculiX. See README.md, section 7.
 *   node tools/calculix/solid/pad-edge-mixes.mjs [--file <record>]
 *
 * MIXES random mixes of the six loads for each size, always the same ones: P, MC and ML each up to the size that alone gives the same stress, VC, VL and MT up to 0.15 of that, either way.
 * First table: the highest intensity by WRC 537 and by the app's FE over the solid's, all at the four points A to D, without pressure.
 * Second table: the loads and the pressure are scaled until WRC 537, with p·Rm/T added as the tab adds it, reads exactly 1.5·S. What the solid then reads, over the same 1.5·S:
 * its whole stress with its own pressure stress (the table's limit for that is 2), and its membrane part alone (limit 1). Hoop stress of the pressure: 0, a third and two thirds of S.
 * Third table, pads only: WRC 537, then the FE, is scaled until it only just passes the ASME limits that the WRC 537 tab uses at a pad's edge (docs/STRESS-CATEGORIES.md, section 3): membrane to 1.5·S and the
 * whole to 3·S. What the solid then reads over each limit, its own pressure stress included, and the share of the mixes in which it is over either.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { faces, fourPoints, highest, together } from './pad-edge.mjs';
import { option } from './jobs.mjs';
import { LOADS } from './nozzle-pad.mjs';

const MIXES = 2000; const SMALL = ['VC', 'VL', 'MT']; const POINTS = ['A', 'B', 'C', 'D'];
const record = JSON.parse(readFileSync(option('--file', join(dirname(fileURLToPath(import.meta.url)), 'pad-edge.json')), 'utf8'));
let seed = 7; const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const plus = (q, p, k) => ({ membrane: q.membrane.map((v, i) => v + k * p.membrane[i]), bending: q.bending.map((v, i) => v + k * p.bending[i]) });
const times = (four, k) => POINTS.map((p) => ({ membrane: four[p].membrane.map((v) => k * v), bending: four[p].bending.map((v) => k * v) }));
const most = (list) => Math.max(...list.flatMap(faces)); const membraneOf = (list) => list.map((q) => ({ membrane: q.membrane, bending: [0, 0, 0] }));
const spread = (list) => { const s = [...list].sort((a, b) => a - b); return (t) => s[Math.round(t * (s.length - 1))].toFixed(2).padStart(6); };

const used = (list) => [most(membraneOf(list)) / 1.5, most(list) / 3]; // over the two ASME limits, in S
const first = []; const second = []; const third = [];
for (const r of record.rows) {
  const T = r.shell.wall; const thin = (r.shell.outside - T) / 2 / T; const { fe, wrc } = r.app; const solid = fourPoints(r.solid.edge, fe);
  const pressure = POINTS.map((p) => (p < 'C' ? r.solid.edge.PR.at(-1) : r.solid.edge.PR[0])); const nominal = { membrane: [1, 0.5, 0], bending: [0, 0, 0] };
  const alone = Object.fromEntries(LOADS.map((l) => [l, 1 / highest(solid[l])]));
  const mixes = Array.from({ length: MIXES }, () => { const mix = Object.fromEntries(LOADS.map((l) => [l, (2 * chance() - 1) * (SMALL.includes(l) ? 0.15 : 1) * alone[l]])); return [solid, wrc, fe].map((by) => together(by, mix)); });
  const [w, f] = [1, 2].map((k) => spread(mixes.map((m) => highest(m[k]) / highest(m[0]))));
  first.push(`${r.name.padEnd(20)} WRC 537 ÷ solid: least${w(0)}  5 %${w(0.05)}  median${w(0.5)}  most${w(1)}   FE ÷ solid: least${f(0)}  5 %${f(0.05)}  median${f(0.5)}  most${f(1)}`);
  second.push(`${r.name.padEnd(20)}${[0, 1 / 3, 2 / 3].map((part) => { // everything over S
    const got = mixes.map(([s, m]) => {
      const reads = (k) => most(times(m, k).map((q) => plus(q, nominal, part))); let low = 0; let high = 1; while (reads(high) < 1.5) high *= 2;
      for (let i = 0; i < 40; i += 1) { const k = (low + high) / 2; if (reads(k) < 1.5) low = k; else high = k; }
      const real = times(s, low).map((q, i) => plus(q, pressure[i], part / thin)); return [most(real) / 1.5, most(membraneOf(real)) / 1.5];
    });
    const [all, membrane] = [0, 1].map((k) => spread(got.map((g) => g[k]))); return ` | whole:${all(0.5)}${all(0.95)}${all(1)}  membrane:${membrane(0.95)}${membrane(1)}`;
  }).join('')}`);
  if (r.pad) [['WRC 537', 1], ['FE', 2]].forEach(([who, at]) => third.push(`${r.name.padEnd(20)}${who.padEnd(8)}${[0, 1 / 3, 2 / 3].map((part) => {
    const got = mixes.map((m) => {
      const reads = (k) => Math.max(...used(times(m[at], k).map((q) => plus(q, nominal, part)))); let low = 0; let high = 1; while (reads(high) < 1) high *= 2;
      for (let i = 0; i < 40; i += 1) { const k = (low + high) / 2; if (reads(k) < 1) low = k; else high = k; }
      return used(times(m[0], low).map((q, i) => plus(q, pressure[i], part / thin)));
    });
    const [membrane, all] = [0, 1].map((k) => spread(got.map((g) => g[k])));
    return ` | membrane:${membrane(0.5)}${membrane(0.95)}${membrane(1)}  whole:${all(0.5)}${all(0.95)}${all(1)}  over: ${((100 * got.filter((g) => Math.max(...g) > 1).length) / MIXES).toFixed(0).padStart(2)} %`;
  }).join('')}`));
}
console.log(`${first.join('\n')}\n\nWith WRC 537 at 1.5·S, the solid over 1.5·S (whole: median, 95 %, most; membrane: 95 %, most), for a pressure of 0, a third and two thirds of S\n${second.join('\n')}\n\nJust passing the ASME limits at a pad's edge, the solid over 1.5·S (membrane) and 3·S (whole): median, 95 %, most; the share of mixes over either; for the same three pressures\n${third.join('\n')}`);
