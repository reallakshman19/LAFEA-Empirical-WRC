/**
 * "Solve the whole shell" on the WRC 537 tab (roadmap 3.4b, docs/VESSEL-MESH.md section 5): every attachment of the vessel in one shell
 * model, so that what they do to each other shows. Pure; no DOM, no Worker.
 *
 * Each attachment is modelled as the tab's own cross-check models it (feReferenceFor: the same plug, at the pad's edge where there
 * is a pad), and is solved alone on the same kind of mesh too: the change between the two is the other attachments' doing.
 * It changes no WRC 537 number and no other FE result, and no verdict reads it.
 *
 * Which way things point. The model has x along the shell from the station end, and its angle grows from straight up
 * towards y; the vessel's angle grows the other way (vessel-axes.js: axis × zero). Loads act on the shell as vessel-axes.js has them,
 * the reverse of what a piping program reports on the pipe: P in, Vc along n × L, Vl against L, Mc about L, Ml about n × L,
 * Mt about n. So a positive Ml tips the attachment towards the far end, and WRC 537's A, which it presses, is on that side.
 */
import { meshesOf, judgedItem } from '../convergence/series.js';
import { WRC_FE_MODE } from '../wrc/wrc-calc.js';
import { FE_LOAD_KEYS, feOptionsFor, feReferenceFor } from '../wrc/vessel-fe.js';
import { VESSEL_FE_LEVELS, vesselFeProblems } from './vessel-fe.js';
import { addUpLoads, largestOf } from './vessel-loads.js';

/** The mesh shown, and the two that judge it. */
export const WHOLE_SHELL_SHOWN = 1;
/** WRC 537's points by the model's (its A is on the station end's side). */
const POINT = Object.freeze({ A: 'B', B: 'A', C: 'C', D: 'D' });

/** WRC 537 loads (N, N·mm) as the forces and moments on the shell, in the model's directions. */
export function shellLoads(loads) {
  const v = (key) => Number(loads?.[key] ?? 0);
  return { FA: -v('P'), FL: -v('Vl'), FC: v('Vc'), ML: v('Ml'), MC: v('Mc'), MT: v('Mt') };
}

/**
 * The vessel as one model: { ok, problems, input, cases }. input: solveVesselFe's. cases: one for each load case name, in the
 * order they appear, with every attachment's loads under it; an attachment without a case of that name has none and is listed
 * in `without`. ids are A0, A1, …: the names are the user's.
 */
export function wholeShellModel(vessel) {
  const problems = []; const attachments = []; const names = []; const byName = new Map(); let shell = null;
  vessel.attachments.forEach((a, index) => {
    const id = `A${index}`; const name = a.attachmentName; names.push({ id, index, name });
    const references = a.loadCases.map((_, i) => feReferenceFor(vessel, index, i)); const [first] = references;
    const g = first.geometry;
    if (first.feMode === WRC_FE_MODE.BLOCKED || !g) { problems.push(`${name}: ${first.reasons?.[0]?.text ?? 'its sizes are not complete.'}`); return; }
    if (!(g.L > 0)) { problems.push('Enter the shell\'s length: the whole shell is modelled end to end.'); return; }
    if (a.attachmentAngle === '') { problems.push(`${name}: enter its angle around the shell.`); return; }
    shell ??= { outsideDiameter: 2 * g.Rm + g.T, wall: g.T, length: g.L };
    attachments.push({ id, kind: 'PLUG', station: g.x, angle: -Number(a.attachmentAngle), walls: feOptionsFor(first).plugFactor, ...(g.rectangular ? { halfRound: g.c1, halfAlong: g.c2 } : { radius: g.r0 }) });
    a.loadCases.forEach((c, i) => {
      const key = c.name.trim().toLowerCase();
      if (!byName.has(key)) byName.set(key, { name: c.name, loads: {}, references: {} });
      const at = byName.get(key);
      if (at.loads[id]) { problems.push(`${name} has two load cases named "${c.name}": give each its own name.`); return; }
      if (!FE_LOAD_KEYS.every((k) => Number.isFinite(references[i].loadsBase?.[k]))) { problems.push(`${name}, ${c.name}: enter every load.`); return; }
      at.loads[id] = shellLoads(references[i].loadsBase); at.references[id] = references[i];
    });
  });
  if (vessel.attachments.length < 2) problems.push('Add a second attachment: with one, this is the cross-check below.');
  const input = shell ? { shell, attachments } : null;
  const all = [...new Set(problems)];
  if (!all.length) {
    const said = vesselFeProblems(input, { level: 0 });
    all.push(...said.map((s) => names.reduceRight((text, { id, name }) => text.replaceAll(new RegExp(`\\b${id}\\b`, 'gu'), () => name), s)));
  }
  const cases = [...byName.values()].map((c) => ({ ...c, without: names.filter(({ id }) => !c.loads[id]).map(({ name }) => name) }));
  return { ok: all.length === 0, problems: all, input, cases, names };
}

/** What the answer depends on: the same key, the same answer. */
export function wholeShellKey(model) {
  return model.ok ? JSON.stringify([model.input, model.cases.map(({ name, loads }) => [name, loads])], (_, v) => (typeof v === 'number' ? Number(v.toPrecision(10)) : v)) : null;
}

/** The solves, in order: the whole shell as shown, each attachment alone on that mesh, then the two meshes that judge the whole. */
export function wholeShellJobs(model) {
  const { shell, attachments } = model.input;
  return [
    { id: 'whole-1', label: 'the whole shell', input: model.input, level: WHOLE_SHELL_SHOWN },
    ...attachments.map((a) => ({ id: `alone-${a.id}`, label: `${model.names.find((n) => n.id === a.id).name} alone`, input: { shell, attachments: [a] }, level: WHOLE_SHELL_SHOWN })),
    ...VESSEL_FE_LEVELS.map((_, level) => level).filter((level) => level !== WHOLE_SHELL_SHOWN).map((level) => ({ id: `whole-${level}`, label: `the whole shell, ${level ? 'finer' : 'coarser'} mesh`, input: model.input, level })),
  ];
}

const largest = (result, loads, id) => {
  const top = largestOf(addUpLoads(result, loads)[id].edge);
  return top && { value: top.stressIntensity, location: `${POINT[top.location[0]]}${top.location[1]}` };
};

/**
 * The table: for each load case and attachment the highest stress intensity of WRC 537's 8 points alone and in the whole shell,
 * all with that case's loads on every attachment that has it, and the change. done: the results so far by job id; what is not solved is null.
 */
export function wholeShellRows(model, done) {
  const wholes = VESSEL_FE_LEVELS.map((_, level) => done[`whole-${level}`]);
  const sizes = wholes.every(Boolean) ? meshesOf(wholes.map((r) => r.mesh.unknowns)).sizes : null;
  return model.cases.flatMap((c, k) => model.names.map(({ id, index, name }) => {
    const whole = wholes[WHOLE_SHELL_SHOWN] ? largest(wholes[WHOLE_SHELL_SHOWN], c.loads, id) : null;
    const single = done[`alone-${id}`]; const alone = c.loads[id] && single ? largest(single, { [id]: c.loads[id] }, id) : null;
    const judged = sizes ? judgedItem(sizes, { id: `${k}-${id}`, name: `${name}, ${c.name}`, digits: 2, values: wholes.map((r) => largest(r, c.loads, id).value), quantity: 'WELD_STRUCTURAL_STRESS' }).judged : null;
    return { key: `${k}:${index}`, index, name, caseName: c.name, loaded: Boolean(c.loads[id]), alone, whole, change: alone && whole && alone.value > 0 ? whole.value / alone.value - 1 : null, judged };
  }));
}

/** What a worker sends back: the edge points of every unit load, and the model's size. */
export function slimResult(r) {
  return {
    mesh: r.mesh, attachments: r.attachments.map(({ id }) => ({ id })),
    cases: r.cases.map(({ attachment, load, unit, points }) => ({ attachment, load, unit, points: Object.fromEntries(Object.entries(points).map(([id, { edge }]) => [id, { edge, hot: [] }])) })),
  };
}
