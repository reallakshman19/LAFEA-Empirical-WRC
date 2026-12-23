/**
 * The local shell FE on the whole host, loaded in CAESAR II's direction and held to limits (roadmap 2.3).
 *  1. The mesh is the whole host: every edge joins two triangles but those of the clamped ends and of an opening, every
 *     triangle faces out, every node is on the mid-wall and the area is the pipe's, for pipes and elbows, rolled, turned
 *     round the host and in space, with and without straight pipe beyond the ends. The fine patch is left as it was.
 *  2. A typed load is the one reported on the pipe: the attachment gets the reverse, all six components, and nothing else.
 *  3. With the same loads the WRC 537 tab's FE gives the same stresses at the edge: the same signs, and close in size.
 *  4. The ends: clamped nearer, the stress is lower; the check solves with both ends twice as far, and a result that moves
 *     more than the meshes' own limit is not confirmed.
 *  5. The limits: the app's stress categories, with the pressure by formula on a straight pipe; an elbow under pressure is
 *     held to none, and says why; a blank S is asked for.
 */
import assert from 'node:assert/strict';
import { buildPhysicalShell } from '../src/app/modeller/physical-shell-build.js';
import { localShellCategories, localVerdicts } from '../src/app/modeller/physical-shell-categories.js';
import { hostEnds } from '../src/app/modeller/physical-shell-host.js';
import { hostCoordinates, physicalShellOperation, preparePhysicalShell } from '../src/app/modeller/physical-shell.js';
import { hostSections, localShellConvergence } from '../src/app/modeller/physical-shell-sections.js';
import { solvePhysicalShellMechanical } from '../src/app/modeller/physical-shell-solve.js';
import { localShellStudy, twiceAsFar } from '../src/app/modeller/physical-shell-study.js';
import { mapLocalLoad, onAttachment } from '../src/app/modeller/local-loads.js';
import { surfaceFrame } from '../src/app/modeller/surface-frame.js';
import { solveNozzleShell, wrcLoadsToShell } from '../src/app/lafea/nozzle-shell.js';

let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const KEYS = ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'];

const sweep = (outer, t, path) => ({ kind: 'annular-sweep', section: { outer, inner: outer - t }, path });
const line = (length) => ({ kind: 'line-path', length });
const pipe = sweep(105, 10, line(500));
const elbow = sweep(105, 10, { kind: 'arc-path', radius: 300, angle: 90 });
const tube = sweep(12, 4, line(70));
const at = (more = {}) => ({ station: 0.5, azimuth: 0, offset: -25, inclination: 0, roll: 0, ...more });
const settings = { patchRadius: 40, sectors: 24, hostRings: 4, tubeRings: 3, hostE: 200000, hostNu: 0.3, tubeE: 200000, tubeNu: 0.3, pressure: 0, boundary: 'fixed', thrustBasis: 'not-applicable' };
/** typed: [Fx … Mz] in the host's directions: along, around, out. */
function planOf({ host = pipe, placement = at(), body = tube, intent = 'external', typed = [0, 0, 1000, 0, 0, 0], set = {}, worldFrame = null } = {}) {
  const f = surfaceFrame(host, placement);
  const basis = worldFrame ? [worldFrame.x, worldFrame.y, worldFrame.z] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const turned = (v) => [0, 1, 2].map((i) => dot(v, basis.map((b) => b[i])));
  const dir = (v) => turned([0, 1, 2].map((i) => v[0] * f.tangent[i] + v[1] * f.transverse[i] + v[2] * f.normal[i]));
  const all = [...dir(typed.slice(0, 3)), ...dir(typed.slice(3))];
  return { host, placement, tube: body, intent, worldFrame, settings: { ...settings, ...set }, load: { state: 'mapped', reference: worldFrame ? add(worldFrame.origin, turned(f.point)) : f.point, global: Object.fromEntries(KEYS.map((k, i) => [k, all[i]])) } };
}
const solve = ({ mesh, axes }) => { let found; const result = solvePhysicalShellMechanical(mesh, (x) => { found = x; }); return { result, ends: mesh.ends, sections: hostSections({ mesh, axes, ...found }) }; };
const study = (plan) => localShellStudy(plan, (s, beyond) => buildPhysicalShell({ ...plan, settings: s }, beyond));

// 1. The mesh.
ok(() => {
  const c = Math.cos(0.7); const s = Math.sin(0.7);
  const world = { origin: [400, -250, 900], x: [c, s, 0], y: [-s, c, 0], z: [0, 0, 1] };
  const cases = [
    ...[8, 12, 16, 20, 24, 36].map((sectors) => ({ set: { sectors } })), { intent: 'penetrating' }, { placement: at({ station: 0.3, azimuth: 200, roll: 30 }) }, { placement: at({ roll: 7 }) },
    { host: elbow }, { host: elbow, placement: at({ azimuth: 90, roll: -45 }) }, { host: elbow, placement: at({ azimuth: 180 }), set: { patchRadius: 25 }, intent: 'penetrating' },
    { host: elbow, set: { beyondEnds: 300 }, worldFrame: world }, { set: { beyondEnds: 200 }, worldFrame: world, placement: at({ azimuth: 45 }) },
  ];
  for (const x of cases) {
    const plan = planOf(x);
    const mesh = buildPhysicalShell(plan);
    const { host, placement, settings: set, worldFrame } = plan;
    const name = `${host.path.kind} ${set.sectors} ${plan.intent} ${JSON.stringify(placement)} ${set.beyondEnds ?? 0}`;
    const patch = preparePhysicalShell(host, placement, tube, plan.intent, { ...plan.load, global: onAttachment(plan.load.global) }, set, worldFrame);
    assert.deepEqual([mesh.nodes.slice(0, patch.nodes.length), mesh.elements.slice(0, patch.elements.length), mesh.interfacePairs, mesh.freeEndForces], [patch.nodes, patch.elements, patch.interfacePairs, patch.freeEndForces], `${name}: the patch is as it was`);
    const nodes = new Map(mesh.nodes.map((n) => [n.nodeId, n]));
    assert.equal(nodes.size, mesh.nodes.length, `${name}: node names`);
    const triangles = mesh.elements.filter((e) => e.materialId === 'host');
    const edges = new Map();
    let area = 0;
    for (const { elementId, nodeIds } of triangles) {
      const [p, q, r] = nodeIds.map((id) => nodes.get(id));
      const n = cross(sub(q.position, p.position), sub(r.position, p.position));
      area += Math.hypot(...n) / 2;
      const facing = [p, q, r].map((k) => dot(n, k.director) / Math.hypot(...n));
      assert.ok(facing.every((v) => Math.abs(v) > 0.7 && Math.sign(v) === Math.sign(facing[0])), `${name}: ${elementId} is not on the surface (${facing})`);
      const way = Math.sign(facing[0]);
      for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { const e = [nodeIds[i], nodeIds[j]]; const key = [...e].sort().join(' '); edges.set(key, [...(edges.get(key) ?? []), way * (e[0] < e[1] ? 1 : -1)]); }
    }
    const single = [...edges].filter(([, v]) => v.length === 1).map(([k]) => k.split(' '));
    assert.ok([...edges.values()].every((v) => v.length === 1 || (v.length === 2 && v[0] === -v[1])), `${name}: an edge has more than two triangles, or two on one side`);
    const cut = new Set(mesh.cutNodes);
    const onEnds = single.filter((e) => e.every((id) => cut.has(id)));
    const opening = single.filter((e) => e.every((id) => id.startsWith('H0:')));
    assert.deepEqual([onEnds.length, opening.length, single.length], [cut.size, plan.intent === 'penetrating' ? set.sectors : 0, cut.size + (plan.intent === 'penetrating' ? set.sectors : 0)], `${name}: free edges`);
    // On the mid-wall, and the clamped nodes at the ends asked for.
    const R = (host.section.outer + host.section.inner) / 2;
    const { length } = hostEnds(host, placement);
    const back = (p) => (worldFrame ? [worldFrame.x, worldFrame.y, worldFrame.z].map((b) => dot(sub(p, worldFrame.origin), b)) : p);
    const beyond = set.beyondEnds ?? 0;
    assert.deepEqual(mesh.ends, { start: placement.station * length + beyond, end: (1 - placement.station) * length + beyond });
    const ends = [0, 1].map((station) => { const f = surfaceFrame(host, at({ station, offset: -host.section.outer })); return { centre: add(f.origin, f.tangent.map((v) => (station ? 1 : -1) * beyond * v)), tangent: f.tangent }; });
    const seen = [0, 0];
    for (const n of mesh.nodes.filter((k) => k.sourceReference === 'host')) {
      const p = back(n.position);
      const offEnd = ends.map(({ centre, tangent }) => Math.abs(dot(sub(p, centre), tangent)) < 1e-6 && Math.abs(Math.hypot(...sub(p, centre)) - R) < 1e-6);
      if (cut.has(n.nodeId)) { assert.ok(offEnd[0] !== offEnd[1], `${name}: ${n.nodeId} is clamped away from the ends`); seen[offEnd[0] ? 0 : 1] += 1; } else if (!beyond) near(hostCoordinates(host, p, placement).radius, R, 1e-6, `${name}: ${n.nodeId} off the mid-wall`);
      near(Math.hypot(...n.director), 1, 1e-9, 'director');
    }
    assert.ok(seen[0] === seen[1] && seen[0] >= 8, `${name}: clamped nodes ${seen}`);
    const whole = 2 * Math.PI * R * (length + 2 * beyond) - (plan.intent === 'penetrating' ? Math.PI * 100 : 0);
    assert.ok(area < whole * 1.001 && area > whole * (set.sectors < 16 ? 0.85 : 0.94), `${name}: area ${area} of ${whole}`);
  }
  assert.throws(() => buildPhysicalShell(planOf({ placement: at({ station: 0.1 }) })), /too near an end/u);
}, 'the mesh is the whole host, closed but for its ends and the opening, and the patch is as it was');

// 2. The direction.
ok(() => {
  assert.deepEqual(onAttachment({ Fx: 1, Fy: -2, Fz: 0, Mx: 4, My: 0, Mz: -6 }), { Fx: -1, Fy: 2, Fz: 0, Mx: -4, My: 0, Mz: 6 });
  for (const host of [pipe, elbow]) {
    for (let i = 0; i < 6; i += 1) {
      const plan = planOf({ host, typed: KEYS.map((_, j) => (i === j ? 1000 : 0)) });
      const mesh = buildPhysicalShell(plan);
      const by = new Map(mesh.nodes.map((n) => [n.nodeId, n.position]));
      const F = mesh.freeEndForces.reduce((t, r) => add(t, r.force), [0, 0, 0]);
      const M = mesh.freeEndForces.reduce((t, r) => add(t, cross(sub(by.get(r.nodeId), mesh.reference), r.force)), [0, 0, 0]);
      [...F, ...M].forEach((v, j) => near(v, -plan.load.global[KEYS[j]], 1e-6, `${host.path.kind} ${KEYS[i]} ${KEYS[j]}`));
    }
  }
}, 'the attachment gets the reverse of the typed load, forces and moments');

// 3. Against the WRC 537 tab's FE, the loads through the modeller's own mapping.
ok(() => {
  const host = sweep(205, 10, line(800));
  const placement = at();
  const frame = surfaceFrame(host, placement);
  const typed = [0, 0, 10000, 300000, 700000, 0];
  const { wrc } = mapLocalLoad({ frame: 'attachment', force: typed.slice(0, 3), moment: typed.slice(3), offset: [0, 0, 0] }, frame, 'pipe', 0);
  const tab = solveNozzleShell({ meanRadius: 200, thickness: 10, attachmentRadius: 30, length: 800, station: 400 }, { a: wrcLoadsToShell(wrc) }, { patchDivisions: 8, rings: 5 }).cases[0].points;
  const local = solve(study(planOf({ host, placement, body: sweep(32, 4, line(150)), typed, set: { patchRadius: 70, sectors: 32, hostRings: 8, tubeE: 2e7 } })).jobs[0]);
  // Point A is on the side of the host's end and D on the + transverse side; the stress across the edge is the one compared.
  const across = { end: ['A', 'longitudinal', 1], 'side+': ['D', 'circumferential', 0], start: ['B', 'longitudinal', 1], 'side-': ['C', 'circumferential', 0] };
  let largest = 0;
  for (const { id, section } of local.sections) {
    const [letter, name, i] = across[id];
    for (const [side, suffix] of [['outside', 'u'], ['inside', 'l']]) {
      const [mine, theirs] = [section[side][i], tab.find((p) => p.location === letter + suffix)[name]];
      largest = Math.max(largest, Math.abs(theirs));
      near(mine, theirs, 0.15 * Math.max(Math.abs(theirs), 60), `${id} ${side}`);
    }
  }
  assert.ok(largest > 150, `the loads are felt: ${largest}`);
  const pressed = solve(study(planOf({ host, placement })).jobs[0]).sections;
  assert.ok(pressed[0].section.outside[1] < 0 && pressed[0].section.inside[1] > 0, 'a typed +z pushes the attachment in: the outside is pressed together');
}, 'the same loads give the tab FE\'s stresses at the edge, in sign and size');

// 4 and 5. The ends and the limits.
const thin = (length) => planOf({ host: sweep(205, 5, line(length)), body: sweep(22, 4, line(150)), set: { patchRadius: 60, sectors: 16, hostRings: 4, tubeRings: 4, limits: { loadType: 'SUSTAINED', allowableS: 138 } } });
ok(() => {
  assert.deepEqual(twiceAsFar(pipe, at({ station: 0.3 }), 0), { start: 150, end: 350 });
  const plan = planOf({ placement: at({ station: 0.3 }), set: { beyondEnds: 100 } });
  const { jobs, further } = study(plan);
  assert.deepEqual([jobs.length, jobs[0].mesh.ends, further.mesh.ends], [3, { start: 250, end: 450 }, { start: 500, end: 900 }]);
  assert.equal(further.axes.sectors, 24, 'the ends are moved on the shown mesh');
  assert.equal(study(planOf({ set: { tubeRings: 1 } })).further, null);
  const highest = (o) => Math.max(...o.sections.map((s) => s.section.surfaceIntensity));
  const runs = [240, 480, 960].map((length) => solve(study(thin(length)).jobs[0]));
  const [close, mid, far] = runs.map(highest);
  assert.ok(close < 0.9 * mid && mid < far, `ends 120, 240 and 480 mm away: ${close}, ${mid}, ${far}`);
  // The verdict: the mesh's first; where it passes, the ends decide.
  const p = thin(240);
  const { categories } = localShellCategories(p, runs[0].sections);
  const steady = (base) => localShellConvergence([1.012, 1, 0.997].map((k, i) => ({ result: { reducedDofs: [500, 1000, 2250][i], maximum: { vonMises: 10 } }, sections: base.map((s) => ({ ...s, section: { ...s.section, membraneIntensity: k * s.section.membraneIntensity, outside: s.section.outside.map((v) => v * k), inside: s.section.inside.map((v) => v * k) } })) })));
  const convergence = steady(runs[0].sections);
  const item = categories.items.find((i) => i.id === 'PLPB');
  const verdict = (x) => localVerdicts(p, categories, { convergence, ...x });
  const same = verdict({ further: runs[0].sections });
  assert.deepEqual([same.verdictOf(item).verdict, same.moved.map((m) => [m.id, m.change, m.ok])], ['PASS', [['PL', 0, true], ['PLPB', 0, true]]]);
  const moved = verdict({ further: runs[1].sections });
  assert.deepEqual([moved.verdictOf(item).verdict, moved.verdictOf(item).word, moved.moved[1].ok], ['NOT_CONVERGED', 'Moves with the ends', false]);
  near(moved.moved[1].change, mid / close - 1, 1e-9, 'the change shown');
  assert.equal(verdict({ further: null, furtherError: 'no room' }).verdictOf(item).verdict, 'NOT_JUDGED');
  assert.equal(localVerdicts(p, categories, { convergence: null, further: runs[0].sections }).verdictOf(item), undefined, 'a mesh that was not judged is not confirmed by its ends');
}, 'nearer ends lower the stress; a result that moves with the ends is not confirmed');
ok(() => {
  const p = thin(480);
  const { sections } = solve(study(p).jobs[0]);
  const of = (more, intent = 'external', host = p.host) => localShellCategories({ host, intent, settings: { ...p.settings, ...more } }, sections);
  const loads = of({}).categories;
  assert.deepEqual([loads.status, loads.junction.id, loads.items.map((i) => [i.id, i.limit])], ['CALCULATED', 'WELDED_ATTACHMENT', [['PM', 138], ['PL', 207], ['PLPB', 207]]]);
  near(loads.items[2].value, Math.max(...sections.map((s) => s.section.surfaceIntensity)), 1e-9, 'the highest section');
  // p·Rm/T = 2 × 202.5 / 5 around, half of it along.
  const pressed = of({ pressure: 2 }, 'penetrating').categories;
  assert.deepEqual([pressed.junction.id, pressed.items[0].value], ['NOZZLE_SHELL', 81]);
  pressed.sections.forEach((s, i) => [81, 40.5, 0].forEach((v, k) => near(s.section.membrane[k], sections[i].section.membrane[k] + v, 1e-9, `${s.id} membrane ${k}`)));
  assert.match(pressed.notes.join(' '), /edge of the opening is not included/u);
  assert.match(of({ pressure: 2, thrustBasis: 'excluded' }, 'penetrating').categories.notes.join(' '), /thrust/u);
  assert.match(of({ pressure: 2 }, 'external', elbow).reason, /no sourced pressure stress for an elbow/u);
  assert.equal(of({}, 'external', elbow).categories.status, 'CALCULATED');
  assert.deepEqual(of({ limits: {} }).categories.missing, ['allowable stress S']);
  assert.deepEqual(of({ limits: { loadType: 'OCCASIONAL', allowableS: 138 } }).categories.missing, ['occasional factor k (1 or more)']);
  const op = (more) => physicalShellOperation({ ...settings, ...more }, [{ kind: 'local-load' }]);
  assert.deepEqual([op({}).beyondEnds, op({}).limits, op({ beyondEnds: 250, allowableS: 120 })], [0, {}, { ...op({}), beyondEnds: 250, limits: { allowableS: 120 } }], 'an older model opens as it was');
  for (const bad of [{ beyondEnds: -1 }, { beyondEnds: NaN }, { allowableS: 0 }]) assert.throws(() => op(bad), Error, JSON.stringify(bad));
}, 'the host is held to the app\'s stress categories, with the pressure by formula on a straight pipe only');

console.log(`PASS modeller local shell FE on the whole host (${passed} checks).`);
