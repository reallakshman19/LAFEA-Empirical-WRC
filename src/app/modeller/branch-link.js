/**
 * Roadmap 2.1: "Open in modeller" both ways for the Branch connection tab: a branch pipe welded over a hole in a run
 * pipe. The pattern is the trunnion's (trunnion-link.js); an edit in either place is the same branch.
 *
 * What travels, both ways: each pipe's outside diameter and nominal wall; the angle between them; the pad (on or off,
 * its diameter along the run and its thickness). Nothing else: pressure, temperature, material, factors, mill tolerance
 * and corrosion stay on the tab. The tab asks for no lengths, so the ones drawn are its shell FE's (the run 4 run
 * diameters long, the branch 1.5 run diameters from the run's surface; longer where a slanting branch needs it), and
 * they never come back. Nor does where the branch sits along and around the run.
 *
 * The pad is drawn round about the branch's own axis, so that along the run it is as wide as the tab's: its ring is the
 * tab's diameter times sin β. One that would reach the side of the run, or is no wider than the hole, cannot be drawn:
 * the model then says so (`tabPad: 'not-drawn'` on the trim) and the tab's pad stays as it is.
 *
 * Exact: everything comes back bit for bit. The angle and the pad are read through a sum or a product, so a value within
 * 1e-9 of the tab's is the tab's own. No solver here: branch-link-fe.js gives the tab's own FE input.
 * Pure; no DOM. Units: mm and degrees.
 */
import { createDocument, createEvaluator } from './document.js';
import { operations } from './analytic-operations.js';
import { assemblyLinks } from './assembly-links.js';
import { buildAssembly } from './assembly-recipes.js';
import { PIPE_IDS, clean } from './pipe-shoe-link.js';
import { normalizeBranchCase } from '../branch/branch-case.js';

export const BRANCH_PREFIX = 'branch';
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const near = (a, b) => Math.abs(a - b) <= 1e-9;
const sine = (angle) => Math.sin((angle * Math.PI) / 180);

/** The model of a branch case: { features, attachment, padDrawn }. Throws a plain Error when it cannot be built. */
export function branchModel(rawCase) {
  const c = normalizeBranchCase(rawCase);
  const [od, wall, d, t, angle] = [c.run.outsideDiameter, c.run.wall, c.branch.outsideDiameter, c.branch.wall, c.design.angle].map(num);
  const [padDiameter, padThickness] = [num(c.pad.outsideDiameter), num(c.pad.thickness)];
  if (!(od > 0) || !(wall > 0) || wall >= od / 2) throw new Error('The run needs an outside diameter and a wall more than 0, the wall less than half the diameter.');
  if (!(d > 0) || !(t > 0) || t >= d / 2) throw new Error('The branch needs an outside diameter and a wall more than 0, the wall less than half the diameter.');
  if (!(angle > 0 && angle <= 90)) throw new Error('The angle between branch and run must be more than 0 and at most 90 degrees.');
  if (d >= od) throw new Error('The branch must be smaller than the run: an equal-size tee is not drawn here.');
  if (d - 2 * t > od - 2 * wall) throw new Error('The branch\'s bore is wider than the run\'s: its hole would cut into the run\'s side wall.');
  if (c.pad.on && !(padDiameter > 0 && padThickness > 0)) throw new Error('The pad needs a diameter and a thickness more than 0, or turn it off.');
  const [R, r, s] = [od / 2, d / 2, sine(angle)];
  const ring = (padDiameter * s) / 2;
  const padDrawn = c.pad.on && ring > r && ring < R;
  const slant = (length) => length / Math.tan((angle * Math.PI) / 180);
  // The branch starts on the run's centre line: below the curve all round, and short of the far wall. Slanting, it comes
  // out of the run's surface that much further along.
  const overlap = R / s;
  const outside = Math.max(1.5 * od, slant(r) + od);
  const halfRun = slant(R) + (padDrawn ? ring : r) / s + od / 2;
  const pipe = [
    { id: PIPE_IDS.section, op: 'annulus', params: { outerRadius: R, thickness: wall }, inputs: [] },
    { id: PIPE_IDS.path, op: 'line-path', params: { length: Math.max(4 * od, 2 * halfRun) }, inputs: [] },
    { id: PIPE_IDS.pipe, op: 'sweep-annulus', params: {}, inputs: [PIPE_IDS.section, PIPE_IDS.path] },
  ];
  const recipe = buildAssembly({
    kind: 'cylinder-nozzle', host: PIPE_IDS.pipe, prefix: BRANCH_PREFIX, station: 0.5, azimuth: 0, offset: -R, inclination: 90 - angle, roll: 0,
    radius: r, thickness: t, length: outside + overlap,
    ...(padDrawn ? { pad: 'yes', padOuterRadius: ring, padThickness } : { pad: 'no' }),
  }, pipe, createEvaluator(operations).evaluate(createDocument(pipe, 0)).values);
  const features = [...pipe, ...recipe.features].map((f) => (f.id === recipe.attachment && c.pad.on && !padDrawn ? { ...f, params: { ...f.params, tabPad: 'not-drawn' } } : f));
  return { features, attachment: recipe.attachment, padDrawn };
}

/** The branches in a model, by the id of the trimmed attachment: a hollow round attachment on a pipe, with its bore. */
export function branchIds(features) {
  return assemblyLinks(features).filter((l) => !l.rectangle && l.section && l.bore && l.host.op === 'sweep-annulus').map((l) => l.trim.id);
}

/**
 * The branch `id` in a model, as the tab takes it: { run: { outsideDiameter, wall }, branch: { same }, angle,
 * pad: null | { outsideDiameter, thickness } | undefined (the tab's pad, not drawn here) }. Throws a plain Error naming
 * every problem when the model is no longer a branch the tab can take.
 */
export function readBranch(features, id = `${BRANCH_PREFIX}-attachment`) {
  const l = branchIds(features).includes(id) ? assemblyLinks(features).find((x) => x.trim.id === id) : null;
  if (!l) throw new Error(`There is no branch "${id}" with its bore on a pipe in this model: open one from the Branch connection tab, or build a nozzle on a pipe with the assembly tool.`);
  if (l.hostSection?.op !== 'annulus' || l.hostPath?.op !== 'line-path') throw new Error('The branch is not on a straight pipe made here (an annulus swept along a line): the tab can only take a branch on such a pipe.');
  const { placement, pad: band, padPlacement, padSection } = l;
  // A pad whose owner is unclear is not guessed. A pad deleted from the model is simply no pad.
  const deleted = !features.some((f) => f.id === l.trim.params.assemblyLinks?.pad);
  const problems = l.warnings.filter((w) => !(deleted && w.startsWith('Stored pad')));
  const [radius, wall] = [num(l.section.params.outerRadius), num(l.section.params.thickness)];
  const sameAxis = (p) => ['station', 'azimuth', 'inclination'].every((k) => num(p.params[k]) === num(placement.params[k]));
  if (l.sourcePath?.op !== 'line-path') problems.push('The branch is not straight.');
  if (!near(num(l.boreTool.params.radius), radius - wall)) problems.push(`The hole (${l.boreTool.id}) is not the branch's own bore: the tab's is.`);
  if (!sameAxis(l.bore)) problems.push(`The hole (${l.bore.id}) is not centred on the branch: the tab's is.`);
  const [depth, slope] = [-num(placement.params.offset), Math.abs(num(placement.params.inclination))];
  if (!(num(l.sourcePath?.params.length) * sine(90 - slope) > depth)) problems.push('The branch does not reach out of the run.');
  if (!(-num(l.bore.params.offset) >= num(l.hostSection.params.thickness))) problems.push('The hole does not go through the run\'s wall.');
  const angle = clean(90 - slope);

  let pad = l.trim.params.tabPad === 'not-drawn' ? undefined : null;
  if (band) {
    if (padSection?.op !== 'annulus') problems.push(`The pad (${band.id}) is not a round ring.`);
    else if (!near(num(padSection.params.outerRadius) - num(padSection.params.thickness), radius)) problems.push(`The pad's ring (${padSection.id}) does not start at the branch: the tab's pad does.`);
    else if (!sameAxis(padPlacement)) problems.push(`The pad (${padPlacement.id}) is not centred on the branch: the tab's pad is.`);
    else pad = { outsideDiameter: clean((2 * num(padSection.params.outerRadius)) / sine(angle)), thickness: num(band.params.bandThickness) };
  }
  if (problems.length) throw new Error(problems.join(' '));
  return { run: { outsideDiameter: 2 * num(l.hostSection.params.outerRadius), wall: num(l.hostSection.params.thickness) }, branch: { outsideDiameter: 2 * radius, wall }, angle, pad };
}

/** The tab's case with the model's branch in it. Only what changed is written, so an unchanged case comes back as it was. */
export function mergeBranch(rawCase, read) {
  const next = structuredClone(normalizeBranchCase(rawCase));
  const setIf = (obj, key, value) => { if (!near(num(obj[key]), value)) obj[key] = value; };
  for (const pipe of ['run', 'branch']) for (const key of ['outsideDiameter', 'wall']) setIf(next[pipe], key, read[pipe][key]);
  setIf(next.design, 'angle', read.angle);
  if (read.pad) { next.pad.on = true; setIf(next.pad, 'outsideDiameter', read.pad.outsideDiameter); setIf(next.pad, 'thickness', read.pad.thickness); }
  else if (read.pad === null) next.pad.on = false;
  return next;
}

/** What the branch from the model changed on the tab: [{ what, was, now }], in plain words. */
export function branchChanges(rawBefore, rawAfter) {
  const [a, b] = [rawBefore, rawAfter].map(normalizeBranchCase);
  const rows = [
    ['Run outside diameter, mm', (c) => c.run.outsideDiameter], ['Run wall, mm', (c) => c.run.wall],
    ['Branch outside diameter, mm', (c) => c.branch.outsideDiameter], ['Branch wall, mm', (c) => c.branch.wall],
    ['Angle between branch and run, degrees', (c) => c.design.angle],
    ['Pad', (c) => (c.pad.on ? 'on' : 'off')],
    ...(b.pad.on ? [['Pad outside diameter, mm', (c) => c.pad.outsideDiameter], ['Pad thickness, mm', (c) => c.pad.thickness]] : []),
  ];
  return rows.map(([what, of]) => ({ what, was: String(of(a)), now: String(of(b)) })).filter((r) => r.was !== r.now);
}
