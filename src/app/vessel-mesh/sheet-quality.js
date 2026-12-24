/**
 * Is a sheet mesh fit to solve? Its shape (least angle, mean ratio) and how it hangs together: every inner edge in two
 * triangles, the outer edges only at the ends and round the holes, no two nodes in one place, the area the sheet's own.
 * Works from the nodes and triangles alone, not from how they were made. Pure.
 */
export const SHEET_LIMITS = Object.freeze({
  leastAngle: 20, // degrees, every triangle
  leastRatio: 0.3, // mean ratio, every triangle (1 = equal sides)
  goodRatio: 0.6, goodShare: 0.99, // and this share of them at least goodRatio
  area: 1e-9, // share of the sheet's area
});

/**
 * @param mesh { width, length, nodes: [{ s, x, hole, end }], triangles }
 * @param outlines [{ id, count }]: each hole and its number of points, whose lines the mesh must have
 */
export function sheetQuality({ width, length, nodes, triangles }, { outlines = [], holeArea = 0, limits = SHEET_LIMITS } = {}) {
  const problems = [];
  const edges = new Map(); const used = new Uint8Array(nodes.length);
  let leastAngle = 180; let leastRatio = 1; let good = 0; let area = 0; let turned = 0;
  const near = (d) => d - width * Math.round(d / width);
  for (const t of triangles) {
    const [a, b, c] = t.map((i) => nodes[i]);
    const p = [[0, 0], [near(b.s - a.s), b.x - a.x], [near(c.s - a.s), c.x - a.x]];
    const twice = p[1][0] * p[2][1] - p[1][1] * p[2][0];
    const l = [0, 1, 2].map((k) => { const [u, v] = [p[(k + 1) % 3], p[(k + 2) % 3]]; return Math.hypot(v[0] - u[0], v[1] - u[1]); });
    if (!(twice > 0)) turned += 1;
    area += twice / 2;
    const ratio = (2 * Math.sqrt(3) * twice) / (l[0] ** 2 + l[1] ** 2 + l[2] ** 2);
    leastRatio = Math.min(leastRatio, ratio);
    if (ratio >= limits.goodRatio) good += 1;
    for (let k = 0; k < 3; k += 1) {
      const [m, n] = [l[(k + 1) % 3], l[(k + 2) % 3]];
      leastAngle = Math.min(leastAngle, (Math.asin(Math.min(1, Math.max(0, twice / (m * n)))) * 180) / Math.PI);
      used[t[k]] = 1;
      const [i, j] = [t[(k + 1) % 3], t[(k + 2) % 3]];
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      const e = edges.get(key); if (e) { e.n += 1; e.sum += i < j ? 1 : -1; } else edges.set(key, { i: Math.min(i, j), j: Math.max(i, j), n: 1, sum: i < j ? 1 : -1 });
    }
  }
  let outer = 0; let shared = 0; let stray = 0;
  for (const { i, j, n, sum } of edges.values()) {
    if (n === 1) {
      outer += 1;
      const same = nodes[i].hole !== null ? nodes[i].hole === nodes[j].hole : nodes[i].end !== null && nodes[i].end === nodes[j].end;
      if (!same) stray += 1;
    } else if (n > 2 || sum !== 0) shared += 1;
  }
  // Each kept line: next to next round every hole and both ends, on exactly one triangle.
  let missing = 0; let lines = 0;
  const rings = new Map();
  nodes.forEach((n, i) => { const key = n.hole !== null ? `hole ${n.hole}` : n.end !== null ? `end ${n.end}` : null; if (key) rings.set(key, [...(rings.get(key) ?? []), i]); });
  for (const list of rings.values()) list.forEach((i, k) => { const j = list[(k + 1) % list.length]; lines += 1; if (edges.get(i < j ? `${i}-${j}` : `${j}-${i}`)?.n !== 1) missing += 1; });
  for (const { id, count } of outlines) if (rings.get(`hole ${id}`)?.length !== count) missing += 1;
  const places = new Set(nodes.map((n) => `${Math.round((n.s < 0 ? n.s + width : n.s) * 1e6)}:${Math.round(n.x * 1e6)}`));
  const unused = used.reduce((sum, u) => sum + (u ? 0 : 1), 0);
  const euler = nodes.length - edges.size + triangles.length; // a tube open at both ends: 0, less one a hole
  const areaError = Math.abs(area / (width * length - holeArea) - 1);
  const goodShare = triangles.length ? good / triangles.length : 0;

  if (turned) problems.push(`${turned} triangle(s) are flat or inside out.`);
  if (shared) problems.push(`${shared} edge(s) do not join exactly two triangles, one on each side.`);
  if (stray || outer !== lines) problems.push(`${stray || Math.abs(outer - lines)} open edge(s) away from the ends and the holes.`);
  if (missing) problems.push(`${missing} of the ends' and holes' own lines are missing.`);
  if (places.size !== nodes.length) problems.push(`${nodes.length - places.size} node(s) stand where another does.`);
  if (unused) problems.push(`${unused} node(s) belong to no triangle.`);
  if (euler !== -outlines.length) problems.push('the triangles do not make one sheet with these holes.');
  if (!(areaError <= limits.area)) problems.push(`the triangles' area is ${(100 * areaError).toPrecision(2)} % off the sheet's.`);
  if (!(leastAngle >= limits.leastAngle)) problems.push(`the least angle is ${leastAngle.toFixed(1)} degrees (at least ${limits.leastAngle}).`);
  if (!(leastRatio >= limits.leastRatio)) problems.push(`the worst triangle's mean ratio is ${leastRatio.toFixed(2)} (at least ${limits.leastRatio}).`);
  if (!(goodShare >= limits.goodShare)) problems.push(`only ${(100 * goodShare).toFixed(1)} % of the triangles have a mean ratio of ${limits.goodRatio} (at least ${100 * limits.goodShare} %).`);
  return { nodes: nodes.length, triangles: triangles.length, leastAngle, leastRatio, goodShare, areaError, problems };
}
