/**
 * Decision 25, batch 2a: the pipe-shoe definition and its weld outline.
 *
 * A shoe is a list of plates welded to the pipe (or its pad). Plan coordinates on the pipe surface: x along the pipe
 * axis, y around it (arc length), in mm. A web runs along the pipe, a gusset around it; each is placed by its
 * centre (x, y) and has a length and a thickness. Its weld counts as one line along its centre (the Kellogg line-load
 * convention), or as two lines on its two faces (`faces: 'both'`), which a lone web needs to resist a moment across
 * itself.
 *
 * The presets are the eleven arrangements A–K of the owner's shoe workbook, each built from one consistent geometry
 * (web length L1 along the pipe, gusset length L2 around it). Where the workbook's own formulas for a type do not
 * follow from any one geometry, the check scripts/shoe-outline-benchmarks-check.mjs says exactly how they differ.
 * Pure: no DOM.
 */
import { outlineProperties } from './weld-outline.js';

export const PLATE_KINDS = Object.freeze({ web: 'Web (along the pipe)', gusset: 'Gusset (around the pipe)' });

/** The eleven arrangements and what each is, in words. */
export const SHOE_TYPES = Object.freeze({
  A: 'One web, welded on both faces',
  B: 'L: a web along one edge of a gusset at its end',
  C: 'T: a web on the middle of a gusset at its end',
  D: 'Channel: gussets at both ends, the web along one edge',
  E: 'I: gussets at both ends, the web in the middle',
  F: 'Three webs and a middle gusset',
  G: 'Box: two webs and two end gussets',
  H: 'Box with a middle gusset',
  I: 'Cross: a web and a gusset crossing at their middles',
  J: 'Four webs and a middle gusset',
  K: 'T with its web welded on both faces',
});

const web = (x, y, length, thickness, faces = 'line') => ({ kind: 'web', x, y, length, thickness, faces });
const gusset = (x, y, length, thickness, faces = 'line') => ({ kind: 'gusset', x, y, length, thickness, faces });

/**
 * The plates of arrangement `type` with web length L1 (along the pipe) and gusset length L2 (around it); `thickness`
 * is the plate thickness (for type A it is the distance between its two weld lines).
 */
export function shoePreset(type, { webLength: L1, gussetLength: L2, thickness = 10 }) {
  const t = thickness;
  const plates = {
    A: [web(0, 0, L1, t, 'both')],
    B: [web(L1 / 2, L2, L1, t), gusset(L1, L2 / 2, L2, t)],
    C: [web(L1 / 2, L2 / 2, L1, t), gusset(L1, L2 / 2, L2, t)],
    D: [web(L1 / 2, L2, L1, t), gusset(0, L2 / 2, L2, t), gusset(L1, L2 / 2, L2, t)],
    E: [web(L1 / 2, L2 / 2, L1, t), gusset(0, L2 / 2, L2, t), gusset(L1, L2 / 2, L2, t)],
    F: [web(L1 / 2, 0, L1, t), web(L1 / 2, L2 / 2, L1, t), web(L1 / 2, L2, L1, t), gusset(L1 / 2, L2 / 2, L2, t)],
    G: [web(L1 / 2, 0, L1, t), web(L1 / 2, L2, L1, t), gusset(0, L2 / 2, L2, t), gusset(L1, L2 / 2, L2, t)],
    H: [web(L1 / 2, 0, L1, t), web(L1 / 2, L2, L1, t), gusset(0, L2 / 2, L2, t), gusset(L1 / 2, L2 / 2, L2, t), gusset(L1, L2 / 2, L2, t)],
    I: [web(L1 / 2, L2 / 2, L1, t), gusset(L1 / 2, L2 / 2, L2, t)],
    J: [0, 1, 2, 3].map((i) => web(L1 / 2, (i * L2) / 3, L1, t)).concat([gusset(L1 / 2, L2 / 2, L2, t)]),
    K: [web(L1 / 2, L2 / 2, L1, t, 'both-coincident'), gusset(L1, L2 / 2, L2, t)],
  }[type];
  if (!plates) throw new Error(`Unknown shoe arrangement "${type}": choose one of ${Object.keys(SHOE_TYPES).join(', ')}.`);
  return plates.map((p, i) => ({ id: `${p.kind}-${i + 1}`, ...p }));
}

/**
 * The weld segments of a list of plates: one along each plate's centre line, two on its faces (±t/2) for
 * `faces: 'both'`, or two on its centre line for 'both-coincident' (both fillets counted, no width between them).
 */
export function plateSegments(plates) {
  return (plates ?? []).flatMap((p) => {
    const L = Number(p.length);
    const t = Number(p.thickness) || 0;
    const along = p.kind === 'web';
    const line = (offset) => (along
      ? { x1: p.x - L / 2, y1: p.y + offset, x2: p.x + L / 2, y2: p.y + offset, plate: p.id }
      : { x1: p.x + offset, y1: p.y - L / 2, x2: p.x + offset, y2: p.y + L / 2, plate: p.id });
    if (p.faces === 'both') return [line(-t / 2), line(t / 2)];
    if (p.faces === 'both-coincident') return [line(0), line(0)];
    return [line(0)];
  });
}

/** Problems with a list of plates, as plain sentences (empty when it can be checked). */
export function plateProblems(plates) {
  const problems = [];
  if (!Array.isArray(plates) || !plates.length) return ['Add at least one web or gusset.'];
  plates.forEach((p, i) => {
    const name = `${p.kind === 'gusset' ? 'Gusset' : 'Web'} ${i + 1}`;
    if (!PLATE_KINDS[p.kind]) problems.push(`Plate ${i + 1}: choose web or gusset.`);
    if (!(Number(p.length) > 0)) problems.push(`${name}: its length must be more than 0.`);
    if (!(Number(p.thickness) > 0)) problems.push(`${name}: its thickness must be more than 0.`);
    if (![p.x, p.y].every((v) => Number.isFinite(Number(v)))) problems.push(`${name}: its position is not a number.`);
  });
  const key = (p) => `${p.kind} ${p.x} ${p.y} ${p.length}`;
  const seen = new Set();
  plates.forEach((p, i) => {
    if (seen.has(key(p))) problems.push(`Plate ${i + 1} lies exactly on another plate: move it or delete it.`);
    seen.add(key(p));
  });
  return problems;
}

/**
 * A pad that does not reach the ends of the shoe's weld lines, as a list of one sentence; [] when it does. Kellogg's
 * stress at the shoe adds the pad to the pipe's wall under every weld line, so a line past the pad's edge would be given a
 * wall it does not have. The pad is centred under the shoe, as the plan draws it. Every pad of the standard shoes reaches.
 */
export function padProblem(pad, plates) {
  const s = plateSegments(plates);
  const span = (a, b) => { const v = s.flatMap((x) => [x[a], x[b]]); return Math.max(...v) - Math.min(...v); };
  const along = span('x1', 'x2');
  const around = span('y1', 'y2');
  if (Number(pad.length) >= along - 1e-9 && Number(pad.width) >= around - 1e-9) return [];
  return [`The pad, ${Number(pad.length)} mm along the pipe and ${Number(pad.width)} mm around it, is smaller than the shoe on it: the shoe's welds take ${Number(along.toFixed(1))} by ${Number(around.toFixed(1))} mm. Make the pad at least that size, or take it out.`];
}

/** The weld outline's line properties for a list of plates (see weld-outline.js). */
export const shoeOutline = (plates) => outlineProperties(plateSegments(plates));
