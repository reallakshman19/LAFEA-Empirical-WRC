/**
 * The nozzle cross-check on the CAESAR II nozzle (γ 48): a round, near-rigid attachment (the WRC tab's plug, ROUND_FE_OPTIONS) on a pipe with
 * clamped ends, unit loads P, Mc and Ml. The app's shell FE (src/app/lafea/nozzle-shell.js) as its frozen check runs it
 * (scripts/wrc-nozzle-fe-check.mjs), against CalculiX S8R on its own mesh. Compared: the governing surface stress at
 * each loaded WRC point, read at the same two distances from the edge and extended to it the same way; and the
 * attachment's own movement (push in, tilt), read on its edge.
 */
import { NOZZLE_FE_DEFAULTS, buildNozzleShellSource, solveNozzleShell, wrcLoadsToShell } from '../../../src/app/lafea/nozzle-shell.js';
import { calculateLocalShell, createCanonicalLocalShellModel } from '../../../src/core/local-shell/index.js';
import { EXAMPLE_CASES, deriveWrcGeometry } from '../../../src/app/wrc/wrc-calc.js';
import { ROUND_FE_OPTIONS } from '../../../src/app/wrc/vessel-fe.js';
import { runDeck } from '../lib/ccx.mjs';
import { saddleMesh } from '../lib/saddle.mjs';
import { at, perStep, pipeSurfaceStresses, profile } from '../lib/read.mjs';

const PLUG = ROUND_FE_OPTIONS.plugFactor;
const UNIT = { P: 10000, Mc: 1e7, Ml: 1e7 };
/**
 * Rings of elements next to the attachment that are not read. The wall jumps to the plug's there, and in the first two rings
 * CalculiX's stress along the edge swings by up to 30 % on every mesh, however fine; beyond them it is smooth. The mesh
 * keeps both rings inside the first read distance, so every value is read between two good points.
 */
const EDGE_ELEMENTS = 2;
const { elasticModulus: E, poissonRatio: nu } = NOZZLE_FE_DEFAULTS;
const AXES = { A: [-1, 'x'], B: [1, 'x'], C: [-1, 's'], D: [1, 's'] };

/** The two mean distances from the edge at which the app reads its first two element rings on an axis. */
function readDistances({ source, mesh }) {
  const node = new Map(source.nodes.map((n) => [n.nodeId, n.position]));
  const ringRadius = (k) => {
    const [x, y, z] = node.get(mesh.ringIds[k][mesh.angles.reduce((best, a, i) => (Math.abs(a) < Math.abs(mesh.angles[best]) ? i : best), 0)]);
    return Math.hypot(mesh.R * Math.atan2(y, z), x - mesh.xc);
  };
  return [0, 1].map((k) => (ringRadius(k) + ringRadius(k + 1)) / 2 - mesh.r0);
}

/** Push in (mean) and tilts of the edge circle from nodal movements: rows of { s, x, uz }. */
function movement(rows) {
  const n = rows.length;
  return {
    push: rows.reduce((t, r) => t + r.w, 0) / n,
    aboutAxis: rows.reduce((t, r) => t + r.w * r.y, 0) / rows.reduce((t, r) => t + r.y * r.y, 0),
    along: rows.reduce((t, r) => t + r.w * r.x, 0) / rows.reduce((t, r) => t + r.x * r.x, 0),
  };
}

const geometryOf = () => {
  const g = deriveWrcGeometry({ ...EXAMPLE_CASES.CAESAR_GAMMA48 });
  if (Math.abs(g.x - g.L / 2) > 1e-9) throw new Error('This mesh puts the nozzle at mid-length.');
  return { meanRadius: g.Rm, thickness: g.T, attachmentRadius: g.r0, length: g.L, station: g.x };
};
const LOADS = Object.fromEntries(Object.entries(UNIT).map(([k, v]) => [k, wrcLoadsToShell({ [k]: v })]));
const MOVES = { P: ['push', 'push at its edge', 'mm', 1], Mc: ['aboutAxis', 'tilt round the pipe', 'mrad', 1000], Ml: ['along', 'tilt along the pipe', 'mrad', 1000] };
/** Each load's governing WRC points (outside and inside), where its stress is read. */
const GOVERNING = { P: ['Cu', 'Cl'], Mc: ['Cu', 'Cl'], Ml: ['Au', 'Al'] };
const COMPONENTS = [['circumferential', 'h'], ['longitudinal', 'x']];
const LOAD_NAMES = { P: 'P 10 kN', Mc: 'Mc 10 kN·m', Ml: 'Ml 10 kN·m' };

export const title = 'Nozzle cross-check: the CAESAR II nozzle (γ 48)';
export const quantities = Object.keys(UNIT).flatMap((load) => [
  { id: `${load}:move`, quantity: `${LOAD_NAMES[load]}: the attachment's ${MOVES[load][1]}`, unit: MOVES[load][2] },
  ...GOVERNING[load].flatMap((point) => COMPONENTS.map(([name]) => ({ id: `${load}:${point}:${name}`, quantity: `${LOAD_NAMES[load]}: ${name} stress at ${point}`, unit: 'MPa' }))),
]);

/** For the results page: the model's sizes with their sources, and its sketch. */
export const about = (() => {
  const { shellOutsideDiameter: D, shellThickness: t, attachmentOutsideDiameter: d, cylinderLength: L } = EXAMPLE_CASES.CAESAR_GAMMA48;
  const source = 'the WRC tab\'s CAESAR II benchmark case (src/app/wrc/wrc-calc.js)';
  return {
    compares: 'A round, near-rigid attachment on a pipe clamped at both ends, under a push P and moments round (Mc) and along (Ml) the pipe: its movement, and the surface stress at the WRC points each load governs.',
    inputs: [{ label: 'Pipe outside diameter', value: D, unit: 'mm', source }, { label: 'Pipe wall', value: t, unit: 'mm', source }, { label: 'Attachment outside diameter', value: d, unit: 'mm', source }, { label: 'Pipe length', value: L, unit: 'mm', source },
      { label: 'Attachment stiffness', value: `${PLUG} × pipe wall`, unit: '', source: 'ROUND_FE_OPTIONS, src/app/wrc/vessel-fe.js' }, { label: 'E, ν', value: `${E}, ${nu}`, unit: 'MPa, –', source: 'src/app/lafea/nozzle-shell.js' }],
    sketch: { kind: 'pipe', D, L, t, attachment: { width: d, height: 0.25 * D, label: `OD ${d}` }, load: 'P, Mc, Ml' },
  };
})();

export function app(mesh0 = {}) {
  const geometry = geometryOf();
  const options = { plugFactor: PLUG, ...mesh0 };
  const r = solveNozzleShell(geometry, LOADS, options);
  const { source, mesh } = buildNozzleShellSource(geometry, LOADS, options);
  const full = calculateLocalShell(createCanonicalLocalShellModel(source), { preconditioner: 'IC0' });
  const edge = new Set(mesh.ringIds[0]);
  const position = new Map(source.nodes.map((n) => [n.nodeId, n.position]));
  const out = { elements: mesh.elementCount };
  for (const load of Object.keys(UNIT)) {
    const points = r.cases.find((c) => c.loadCaseId === load).points;
    for (const p of points) for (const [name] of COMPONENTS) out[`${load}:${p.location}:${name}`] = p[name];
    out[`${load}:max`] = Math.max(...points.map((p) => p.stressIntensity));
    const u = full.loadCaseResults.find((c) => c.loadCaseId === load).nodalDisplacements.filter((n) => edge.has(n.nodeId));
    const move = movement(u.map((n) => ({ x: position.get(n.nodeId)[0] - mesh.xc, y: position.get(n.nodeId)[1], w: n.uz })));
    out[`${load}:move`] = move[MOVES[load][0]] * MOVES[load][3];
  }
  return out;
}

export function calculix(root, opts = {}) {
  const geometry = geometryOf();
  const { meanRadius: Rm, thickness: T, attachmentRadius: r0, length: L } = geometry;
  const [d1, d2] = readDistances(buildNozzleShellSource(geometry, LOADS, { plugFactor: PLUG }));
  const { mesh, m, xc, at: place } = saddleMesh({ Rm, L, r: r0, flat: true, inside: 'PLUG', fine: opts.fine ?? 0.025 * T, offsets: [{ to: 1.5 * T, set: 'PIPE', coarse: opts.band ?? 0.2 * T }] }, { side: 10, ...opts });
  const centre = mesh.node(place([0, 0]));
  const flat = ([x, y, z]) => [Rm * Math.atan2(y, z), x - xc];
  mesh.nodeSet('EDGE', (p) => Math.abs(Math.hypot(...flat(p)) - r0) < 1e-6);
  const beside = (q) => [0, m / 4, m / 2, (3 * m) / 4].some((k) => q === k || q === (k - 1 + m) % m);
  const read = mesh.elements.filter((e) => e.tag.band === 'ring' && e.tag.k >= EDGE_ELEMENTS && beside(e.tag.q)).map((e) => e.id);
  const steps = Object.values(LOADS).flatMap((l) => ['*STEP', '*STATIC', '*CLOAD, OP=NEW', ...[[3, l.P], [4, l.Mc], [5, l.Ml]].filter(([, v]) => v).map(([dof, v]) => `${centre}, ${dof}, ${v}`),
    '*EL PRINT, ELSET=READ, GLOBAL=YES', 'S', '*EL PRINT, ELSET=READ', 'COORD', '*NODE PRINT, NSET=EDGE', 'U', '*END STEP']);
  const deck = [...mesh.header('CAESAR II nozzle, near-rigid round attachment', { E, nu, thickness: { PIPE: T, PLUG: PLUG * T } }),
    '*ELSET, ELSET=READ', ...read.map((e) => `${e},`), '*BOUNDARY', 'END0, 1, 6, 0.', 'ENDL, 1, 6, 0.', ...steps, ''].join('\n');
  const { dat } = runDeck(root, 'nozzle', deck, opts.run);
  const stress = perStep(dat, /^stresses/i);
  const coords = perStep(dat, /coordinates/i);
  const moves = perStep(dat, /^displacements/i);
  const out = { nodes: mesh.nodes.length, elements: mesh.elements.length };
  Object.keys(UNIT).forEach((load, step) => {
    const points = pipeSurfaceStresses(stress[step], coords[step]);
    for (const [label, [sign, along]] of Object.entries(AXES)) {
      const near = points.filter(({ position: p }) => { const [s, x] = flat(p); const [u, v] = along === 'x' ? [x, s] : [s, x]; return u * sign > 3 * Math.abs(v); });
      const line = profile(near, (p) => Math.hypot(...flat(p)) - r0, 0.005 * T);
      if (!(line[0].d <= d1)) throw new Error('The rings that are not read reach past the first read distance: use a finer mesh at the edge.');
      for (const [suffix, face] of [['u', 'out'], ['l', 'in']]) for (const [name, key] of COMPONENTS) {
        const [v1, v2] = [at(line, d1, face, key), at(line, d2, face, key)];
        out[`${load}:${label}${suffix}:${name}`] = v1 - ((v2 - v1) * d1) / (d2 - d1);
      }
    }
    const move = movement(moves[step].map(([id, , , uz]) => ({ x: mesh.nodes[id - 1][0] - xc, y: mesh.nodes[id - 1][1], w: uz })));
    out[`${load}:move`] = move[MOVES[load][0]] * MOVES[load][3];
  });
  return out;
}
