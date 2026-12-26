"""
The mesh of a pipe shoe of any plates as a solid of ten-node tetrahedra, for shoes-crossed.mjs. Needs gmsh (python3 -m pip install gmsh); the app never does.

One quarter (x >= 0, y >= 0) of a shoe that is the same on both sides of its two middle planes. It is drawn flat: x along the pipe, s round it on the outside
surface, h out from that surface. A slab for the pipe, a box for each plate, a fillet with equal legs along every foot of a plate, round its free corners,
and in the corners where two plates meet, all fused into one. shoes-crossed.mjs then rolls the nodes up.
In: the path of a JSON file { T, half: [x, s], height, leg, plates: [[x0, x1, s0, s1]] (whole plates, not cut at the middle), fine, coarse } and the path to write.
Out: { nodes: [[x, s, h]], elements: [[10 node numbers from 1, in CalculiX's order]] }.
"""
import json
import sys

import gmsh

spec = json.load(open(sys.argv[1]))
T, (X, S), H, leg = spec["T"], spec["half"], spec["height"], spec["leg"]
plates, fine, coarse = spec["plates"], spec["fine"], spec["coarse"]
SINK = 0.25 * T  # every piece reaches this far into the pipe, so that the fuse has no thin gaps

gmsh.initialize()
gmsh.option.setNumber("General.Terminal", 0)
gmsh.option.setNumber("General.NumThreads", int(spec.get("threads", 1)))
occ = gmsh.model.occ


def prism(points, along):
    """A flat polygon pushed along a vector."""
    tags = [occ.addPoint(*p) for p in points]
    lines = [occ.addLine(a, b) for a, b in zip(tags, tags[1:] + tags[:1])]
    face = occ.addPlaneSurface([occ.addCurveLoop(lines)])
    return [e for e in occ.extrude([(2, face)], *along) if e[0] == 3]


def cone(x, s):
    """The weld round a plate's free corner: a cone standing on the pipe, its foot carried down into it."""
    return [(3, occ.addCone(x, s, 0, 0, 0, leg, leg, 0)), (3, occ.addCylinder(x, s, -SINK, 0, 0, SINK, leg))]


def inside(x, s, skip, grow=0.0):
    return any(k != skip and b[0] - grow < x < b[1] + grow and b[2] - grow < s < b[3] + grow for k, b in enumerate(plates))


parts = []
for k, (x0, x1, s0, s1) in enumerate(plates):
    parts.append((3, occ.addBox(x0, s0, -SINK, x1 - x0, s1 - s0, H + SINK)))
    for x, d in ((x0, -1), (x1, 1)):
        parts += prism([(x, s0, leg), (x + d * leg, s0, 0), (x + d * leg, s0, -SINK), (x, s0, -SINK)], (0, s1 - s0, 0))
    for s, d in ((s0, -1), (s1, 1)):
        parts += prism([(x0, s, leg), (x0, s + d * leg, 0), (x0, s + d * leg, -SINK), (x0, s, -SINK)], (x1 - x0, 0, 0))
    for x in (x0, x1):
        for s in (s0, s1):
            if not inside(x, s, k, 1e-6):
                parts += cone(x, s)
# The upright welds between two plates that meet.
for i, a in enumerate(plates):
    for b in plates[i + 1:]:
        if a[1] < b[0] or b[1] < a[0] or a[3] < b[2] or b[3] < a[2]:
            continue
        web, gusset = (a, b) if a[1] - a[0] > b[1] - b[0] else (b, a)
        for x, dx in ((gusset[0], -1), (gusset[1], 1)):
            for s, ds in ((web[2], -1), (web[3], 1)):
                if web[0] - 1e-6 <= x + dx * leg and x + dx * leg <= web[1] + 1e-6 and gusset[2] - 1e-6 <= s + ds * leg and s + ds * leg <= gusset[3] + 1e-6:
                    parts += prism([(x, s, 0), (x + dx * leg, s, 0), (x, s + ds * leg, 0)], (0, 0, H))
slab = [(3, occ.addBox(0, 0, -T, X, S, T))]
tool = [(3, occ.addBox(0, 0, -2 * T, 2 * X, 2 * S, 4 * T + 2 * H))]
body, _ = occ.fuse(slab, parts)
body, _ = occ.intersect(body, tool)
occ.synchronize()
if len(gmsh.model.getEntities(3)) != 1:
    sys.exit("The shoe did not fuse into one body.")

wide = max(min(p[1] - p[0], p[3] - p[2]) for p in plates)


def size(dim, tag, x, s, h, lc):
    away = min(max(p[0] - x, x - p[1], p[2] - s, s - p[3], 0) for p in plates)
    if h <= 1e-9:
        depth = -h
        return min(coarse, fine + 0.3 * max(0, away - leg - 1.1 * T) + 0.22 * depth + (0.25 * T if away == 0 else 0))
    return min(0.45 * wide + 0.12 * h, fine + 0.3 * max(0, h - leg - 1.1 * wide))


gmsh.model.mesh.setSizeCallback(size)
for name, value in (("MeshSizeExtendFromBoundary", 0), ("MeshSizeFromPoints", 0), ("MeshSizeFromCurvature", 0), ("Algorithm3D", 10), ("ElementOrder", 2), ("SecondOrderLinear", 1), ("Optimize", 1)):
    gmsh.option.setNumber("Mesh." + name, value)
gmsh.model.mesh.generate(3)
tags, xyz, _ = gmsh.model.mesh.getNodes()
number = {int(t): i + 1 for i, t in enumerate(tags)}
nodes = [[round(v, 9) for v in xyz[3 * i:3 * i + 3]] for i in range(len(tags))]
_, _, conn = gmsh.model.mesh.getElements(3)
flat = [number[int(n)] for n in conn[0]]
# gmsh's last two middle nodes are CalculiX's the other way round.
elements = [[*e[:8], e[9], e[8]] for e in (flat[i:i + 10] for i in range(0, len(flat), 10))]
gmsh.finalize()
json.dump({"nodes": nodes, "elements": elements}, open(sys.argv[2], "w"))
print(len(nodes), "nodes", len(elements), "elements")
