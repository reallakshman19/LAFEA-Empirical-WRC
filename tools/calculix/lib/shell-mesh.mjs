/**
 * A small mesh and deck builder for CalculiX quadratic shells (S8R quadrilaterals, S6 triangles). It shares nothing with
 * the app's meshers: only a case's dimensions and loads come from the app. Every node, mid-side nodes too, is placed on
 * the true surface.
 */
const round = (v) => (Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(12)));

export class ShellMesh {
  constructor(tolerance = 1e-5) {
    this.tolerance = tolerance;
    this.nodes = [];
    this.lookup = new Map();
    this.elements = []; // { id, type, nodes, set }
    this.nodeSets = new Map();
  }

  /** The node at a point (one node per point: shells that meet there are joined, translations and rotations). */
  node(p) {
    const cell = p.map((v) => Math.round(v / (10 * this.tolerance)));
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (let k = -1; k <= 1; k += 1) {
      for (const id of this.lookup.get(`${cell[0] + i},${cell[1] + j},${cell[2] + k}`) ?? []) {
        const q = this.nodes[id - 1];
        if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) <= this.tolerance) return id;
      }
    }
    this.nodes.push([...p]);
    const id = this.nodes.length;
    const key = cell.join(',');
    if (!this.lookup.has(key)) this.lookup.set(key, []);
    this.lookup.get(key).push(id);
    return id;
  }

  /** A quadrilateral from its map (u, v in 0..1) to space; `set` names its section. Corner order gives the normal. */
  quad(map, set, tag = null) {
    const at = (u, v) => this.node(map(u, v));
    const nodes = [at(0, 0), at(1, 0), at(1, 1), at(0, 1), at(0.5, 0), at(1, 0.5), at(0.5, 1), at(0, 0.5)];
    // One side shrunk to a point: a six-node triangle.
    const element = { id: this.elements.length + 1, type: 'S8R', nodes, set, tag };
    if (nodes[0] === nodes[3]) { element.type = 'S6'; element.nodes = [nodes[0], nodes[1], nodes[2], nodes[4], nodes[5], nodes[6]]; }
    if (new Set(element.nodes).size !== element.nodes.length) throw new Error(`Element ${element.id} (${set}) has a repeated node.`);
    this.elements.push(element);
    return element;
  }

  /** Nodes for which test([x, y, z]) holds, kept as a named set. */
  nodeSet(name, test) {
    const ids = this.nodes.flatMap((p, i) => (test(p) ? [i + 1] : []));
    if (!ids.length) throw new Error(`Node set ${name} is empty.`);
    this.nodeSets.set(name, ids);
    return ids;
  }

  /** The deck up to the first *STEP: nodes, elements, sets, one elastic material and a section per element set. */
  header(title, { E, nu, thickness }) {
    const out = ['*HEADING', title, '*NODE, NSET=NALL', ...this.nodes.map((p, i) => `${i + 1}, ${p.map(round).join(', ')}`)];
    const sets = [...new Set(this.elements.map((e) => e.set))];
    for (const set of sets) {
      for (const type of ['S8R', 'S6']) {
        const members = this.elements.filter((e) => e.set === set && e.type === type);
        if (members.length) out.push(`*ELEMENT, TYPE=${type}, ELSET=${set}`, ...members.map((e) => `${e.id}, ${e.nodes.join(', ')}`));
      }
    }
    for (const [name, ids] of this.nodeSets) out.push(`*NSET, NSET=${name}`, ...ids.map((id) => `${id},`));
    out.push('*MATERIAL, NAME=STEEL', '*ELASTIC', `${E}, ${nu}`);
    for (const set of sets) {
      if (!(thickness[set] > 0)) throw new Error(`No thickness for ${set}.`);
      out.push(`*SHELL SECTION, ELSET=${set}, MATERIAL=STEEL`, `${thickness[set]}`);
    }
    return out;
  }
}

/** Points from a to b, both kept: sizes from `fine` at the ends asked for, growing by `growth` to at most `coarse`. */
export function graded(a, b, { fine, coarse, growth = 1.4, at = 'both', even = false }) {
  const D = b - a;
  const size = (s) => Math.min(coarse, fine + (growth - 1) * (at === 'both' ? Math.min(s, D - s) : at === 'start' ? s : D - s));
  const N = 2000;
  const cum = [0];
  for (let i = 0; i < N; i += 1) cum.push(cum[i] + D / N / size(((i + 0.5) * D) / N));
  let n = Math.max(1, Math.ceil(cum[N] - 1e-9));
  if (even && n % 2) n += 1;
  const out = [a];
  let i = 1;
  for (let k = 1; k < n; k += 1) {
    const target = (k * cum[N]) / n;
    while (cum[i] < target) i += 1;
    out.push(a + ((i - 1 + (target - cum[i - 1]) / (cum[i] - cum[i - 1])) * D) / N);
  }
  return [...out, b];
}
