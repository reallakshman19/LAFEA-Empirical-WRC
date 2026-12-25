/**
 * Which way the WRC 537 tab's shell FE cross-check stands along the shell (2026-12-25, docs/VESSEL-MESH.md section 5).
 *  X1. The place: the model starts at the shell's far end; a blank length is 8 mean radii; the result keeps the station typed.
 *  X2. The loads the model puts on the shell, seen along the shell from the station end, are the app's own conversion of global
 *      loads (shell-loads.js): every one of the six, for a round attachment and for a lug. By statics, nothing solved.
 *  X3. Near an end, solved: the 8 points, by name and by sign, are those of the model with a true x (vessel-mesh/vessel-fe.js)
 *      under the same loads, and not those of an attachment as far from the other end.
 *  X4. The picture: a stress is drawn on the side it was read on, with A towards the far end; the lug's highest element too.
 *  X5. The picture on the vessel's unrolled shell: x along it from the attachment, and +s against the way the angle grows. A force that
 *      pushes the shell that way is a positive Vc's, by the vessel's own conversion of what is typed.
 */
import assert from 'node:assert/strict';
import { buildLugShellSource, crossCheckWrc537Rectangular } from '../src/app/lafea/lug-shell.js';
import { buildNozzleShellSource, crossCheckWrc537, solveNozzleShell, wrcLoadsToShell, wrcShellPlace } from '../src/app/lafea/nozzle-shell.js';
import { solveVesselFe } from '../src/app/vessel-mesh/vessel-fe.js';
import { addUpLoads } from '../src/app/vessel-mesh/vessel-loads.js';
import { buildFeContourHtml, triangleAt } from '../src/app/wrc/fe-contour.js';
import { shellLoads } from '../src/app/wrc/shell-loads.js';
import { frameAt, toWrcLoads } from '../src/app/wrc/vessel-axes.js';
import { feFields, feMapPaths, feProbeAt } from '../src/app/wrc/vessel-fe-map.js';
import { EXAMPLE_VESSELS, caseFor, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { positionOf, toScreen, unrolledLayout } from '../src/app/wrc/vessel-unrolled.js';

const ok = (name) => console.log(`PASS ${name}`);
const LOADS = { P: 9000, Vc: -4000, Vl: 6000, Mc: 1.5e6, Ml: 4e6, Mt: -3e6 };
const MESH = { patchDivisions: 12, rings: 8 };

// X1.
assert.deepEqual(wrcShellPlace({ L: 4000, x: 1000, Rm: 500 }), { length: 4000, station: 1000, modelStation: 3000 });
assert.deepEqual(wrcShellPlace({ L: 3000, x: 1500, Rm: 500 }), { length: 3000, station: 1500, modelStation: 1500 }, 'X1 at mid length nothing moves');
assert.deepEqual(wrcShellPlace({ L: NaN, x: 700, Rm: 500 }), { length: 4000, station: 2000, modelStation: 2000 });
ok('X1 the model starts at the far end');

// X2. The net force and moment about the attachment, in the model's axes; along the shell the first of a force and the last two of a moment turn round.
{
  const shell = { meanRadius: 500, thickness: 10, length: 3000, station: 2000 };
  const want = shellLoads(LOADS);
  for (const [name, build, size] of [['round', buildNozzleShellSource, { attachmentRadius: 100 }], ['lug', buildLugShellSource, { halfWidth: 50, halfLength: 100 }]]) {
    const { source } = build({ ...shell, ...size }, { all: wrcLoadsToShell(LOADS) });
    const at = new Map(source.nodes.map((n) => [n.nodeId, n.position])); const F = [0, 0, 0]; const M = [0, 0, 0];
    for (const l of source.loadCases[0].nodalLoads) {
      const f = [l.fx, l.fy, l.fz]; const p = at.get(l.nodeId); const r = [p[0] - shell.station, p[1], p[2] - shell.meanRadius];
      const own = source.nodes.find((n) => n.nodeId === l.nodeId);
      for (let k = 0; k < 3; k += 1) {
        const [a, b] = [(k + 1) % 3, (k + 2) % 3];
        F[k] += f[k]; M[k] += r[a] * f[b] - r[b] * f[a] + l.m1 * own.rotationBasis1[k] + l.m2 * own.rotationBasis2[k];
      }
    }
    const near = (got, expected, what) => assert.ok(Math.abs(got - expected) <= 0.02 * Math.abs(expected), `X2 ${name} ${what}: ${got} against ${expected}`);
    near(-F[0], want.FL, 'Vl'); near(F[1], want.FC, 'Vc'); near(F[2], want.FA, 'P');
    // The sideways forces act a little under the shell's top, all round the plug: at most 2 % of these moments.
    near(-M[1], want.ML, 'Ml'); near(-M[2], want.MT, 'Mt'); near(M[0], want.MC, 'Mc');
  }
}
ok('X2 all six loads act on the shell as the app converts them');

// X5.
{
  const vessel = normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG); const cases = vessel.attachments.map((_, i) => caseFor(vessel, i));
  const layout = unrolledLayout(cases); const p = positionOf(layout, cases[1]);
  const field = { attachmentRadius: 50, halfSize: 200, triangles: [{ v: [120, 80, 140, 80, 120, 100], u: 50, l: 0 }] };
  const fields = feFields([{ index: 1, caseIndex: 0, run: { index: 1 }, result: { field, geometry: { meanRadius: 744 } } }], [1, 1, 1]);
  const degrees = (124 / 744) * (180 / Math.PI); const at = (x, angle) => feProbeAt(fields, cases, layout, p.x + x, p.y + angle);
  assert.deepEqual(at(84, -degrees), { index: 1, inside: false, value: 50 }); assert.equal(at(84, degrees), null); assert.equal(at(-84, -degrees), null);
  const [first] = feMapPaths(fields, cases, layout, 60)[0].d.slice(1).split('L').map((q) => q.split(' ').map(Number));
  const want = toScreen(layout, p.x + 80, p.y - (120 / 744) * (180 / Math.PI));
  assert.ok(Math.hypot(first[0] - want.px, first[1] - want.py) < 0.02, `X5 drawn at ${first}`);
  // Typed on the pipe the way the angle grows: a positive Vc, and the shell is pushed the other way, the FE's +s.
  const here = frameAt(vessel.axes ?? cases[1].axes, 90); const on = frameAt(vessel.axes ?? cases[1].axes, 90.001); const grows = on.n.map((v, k) => v - here.n[k]); const size = Math.hypot(...grows);
  const [Fx, Fy, Fz] = grows.map((v) => v / size); const typed = toWrcLoads({ Fx, Fy, Fz, Mx: 0, My: 0, Mz: 0 }, here);
  assert.ok(typed.Vc > 0.99 && wrcLoadsToShell(typed).Vc > 0.99, 'X5 positive Vc is +s'); assert.ok(shellLoads(typed).FC > 0.99);
}
ok('X5 the unrolled shell has the picture the right way round');

// X3 and X4: 400 mm from the station end of a 1500 mm shell.
const base = { Rm: 490, T: 20, L: 1500, x: 400 };
const OWN = { A: 'B', B: 'A', C: 'C', D: 'D' }; // the true model's A is on the station end's side (whole-shell.js)
function against(name, tab, attachment) {
  const model = solveVesselFe({ shell: { outsideDiameter: 1000, wall: 20, length: 1500 }, attachments: [{ id: 'N', kind: 'PLUG', station: 400, angle: 0, ...attachment }] }, { level: 0 });
  const { edge } = addUpLoads(model, { N: shellLoads(LOADS) }).N;
  const off = (rows) => {
    const top = Math.max(...rows.map((r) => r.fe));
    return Math.max(...rows.flatMap((r) => {
      const p = edge.find((q) => q.location === `${OWN[r.location[0]]}${r.location[1]}`);
      return [[p.longitudinal, r.feLongitudinal], [p.circumferential, r.feCircumferential], [p.stressIntensity, r.fe]].map(([a, b]) => Math.abs(a - b) / top);
    }));
  };
  const far = off(tab.rows);
  console.log(`  ${name}: within ${(100 * far).toFixed(1)} % of the model with a true x`);
  assert.equal(tab.geometry.station, 400, `X3 ${name}: the station typed`);
  return { far, off };
}
{
  const g = { ...base, r0: 109.55 };
  const tab = crossCheckWrc537({ ok: true, geometry: g, loadsBase: LOADS }, { plugFactor: 10, ...MESH });
  const { far, off } = against('round', tab, { walls: 10, radius: 109.55 });
  const other = solveNozzleShell({ meanRadius: g.Rm, thickness: g.T, attachmentRadius: g.r0, length: g.L, station: g.x }, { a: wrcLoadsToShell(LOADS) }, { plugFactor: 10, ...MESH }).cases[0].points
    .map((p) => ({ location: p.location, fe: p.stressIntensity, feCircumferential: p.circumferential, feLongitudinal: p.longitudinal }));
  const turned = off(other);
  console.log(`  as before 2026-12-25: ${(100 * turned).toFixed(1)} %`);
  assert.ok(far < 0.05, `X3 round: ${far}`); assert.ok(turned > 2 * far, `X3 the other end reads ${turned}, no worse than ${far}`);

  // X4. Just past the edge, the picture's outside value on A's side is nearer A's own reading, and on B's side nearer B's.
  const row = (p) => tab.rows.find((r) => r.location === p).fe; const [A, B] = [row('Au'), row('Bu')];
  assert.ok(Math.abs(A - B) > 0.1 * Math.max(A, B), 'X4 the two sides differ enough to tell');
  const [high, low] = [1, -1].map((side) => triangleAt(tab.field, 0.5, side * (g.r0 + 3)).u);
  assert.equal(Math.sign(high - low), Math.sign(A - B), `X4 A ${A}, B ${B}; drawn ${high} towards the far end and ${low} towards the station`);
  const html = buildFeContourHtml(tab.field);
  const y = (label) => Number(html.match(new RegExp(`<text x="[^"]*" y="([^"]*)"[^>]*>${label}</text>`, 'u'))[1]);
  assert.ok(y('A') < 0 && y('B') > 0, 'X4 the picture has x upwards, so A, towards the far end, is at the top');
}
{
  const g = { ...base, rectangular: true, c1: 60, c2: 100 };
  const tab = crossCheckWrc537Rectangular({ geometry: g, loadsBase: LOADS }, { plugFactor: 4, ...MESH });
  const { far } = against('lug', tab, { walls: 4, halfRound: 60, halfAlong: 100 });
  assert.ok(far < 0.1, `X3 lug: ${far}`);
  const p = tab.edgePeak; const beside = triangleAt(tab.field, p.s, p.x);
  assert.equal(beside?.[p.surface], p.value, 'X4 the lug\'s highest element is where the picture has it');
}
ok('X3 near an end the points are those of the model with a true x');
ok('X4 the picture has each stress on its own side');
