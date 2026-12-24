# The in-browser shell mesher and the whole-vessel FE (roadmap 3.5 and 3.4)

Agent ADV/FEA, from 2026-12-24. Scope: [WHOLE-VESSEL-FE-SCOPE.md](WHOLE-VESSEL-FE-SCOPE.md). Code: `src/app/vessel-mesh/`.
Nothing in the app uses it yet, so no tab, number, default or limit changes with step 3.5a.

## 1. What it does (3.5a)

It meshes a cylinder's wall laid flat, with any number of holes, into triangles that the shell core takes as they are. Every FE
tab today has its own mesher for one attachment; none takes a second hole.

- **In:** the distance round (`width`), the length, the holes (closed lines of points, anticlockwise), the largest element size and
  the growth from one element to the next.
- **Out:** nodes and triangles, with the holes' points exactly as given and in their own order, and a quality report. A mesh
  that misses a limit is an error in words, never handed over.
- **No seam.** The two sides of the sheet are one line on the cylinder. Points near one side are copied beyond the other
  before they are joined up, so a hole can lie across it and the mesh is the same quality everywhere.

| File | What |
|---|---|
| `exact.js` | Which side of a line, inside or outside a circle: exact, by BigInt when floating point is too close to call |
| `delaunay.js` | Delaunay triangulation of points on a whole-number grid; ties cut the same way for copies |
| `sheet-mesher.js` | Sizes, points on the ends, filling, smoothing, mending the poor triangles; refusals in words |
| `sheet-quality.js` | The limits, and whether a mesh meets them |

**Method.** Points go into the largest triangles until none is too large for its place, are moved towards the middle of their
neighbours, and the few triangles with an angle under 28° are then mended one by one. A hole's own lines are never split, so
that the rings of an attachment can share its nodes. They survive because no free point may stand in the circle on a line.
Written here with no new dependency. The holes will be the outer edges of the ring bands the trunnion model uses (section 3).

## 2. The limits, and what was measured

Written down before the code: [WHOLE-VESSEL-FE-SCOPE.md](WHOLE-VESSEL-FE-SCOPE.md) section 3 (20°) and the 3.5 hand-over of 2026-12-24.

| Asked | Measured on the 20 random layouts of the check (244,467 triangles) |
|---|---|
| Least angle 20° | 28.0° |
| Mean ratio 0.3 for every triangle, 0.6 for 99 % | 0.59 the least; every layout passes the 99 % |
| Every edge in two triangles, every given line kept, no node twice, the area right | Yes |
| The same input, the same mesh | Yes |
| The shell core's patch test (constant strain and curvature) | Error 2·10⁻¹⁴ |
| Under 2 s for 50,000 triangles (a wish, not a limit) | **Missed:** about 4 s on the build machine (40,600 triangles in 3.8 s). The solve takes far longer |

Check: `scripts/wrc-vessel-mesh-check.mjs` (about 35 s), 17 falsifiers. A size limit was added while the check was written: no
triangle is more than 1.5 times the size asked for at its place. It failed first (1.51); a second round of filling mended it.

## 3. Step 3.5b: acceptance, written before its first run

One attachment solved through the new mesh: the trunnion model's own rings, plug and tube round the hole, the new mesher outside the
rings, rolled up. Copied from the hand-over:

1. The WRC 537 nozzle case of `scripts/wrc-nozzle-fe-check.mjs` (Rm 912.5, T 19, r0 161.9) with the tab's plug (10 walls) and the
   same loads: each WRC point stress within 2 % of `nozzle-shell.js` at matched density, strain energy within 1 %.
2. The trunnion tab's example and EPRI TR-110996 model 13: hot spots within 2 % of `trunnion-fe.js`, branch k within 2 % of
   `branch-fe.js`.
3. Three meshes a case, judged by `judgeConvergence`: the governing value passes where the structured model passes.
4. Equilibrium, and energy equal to work, as `solveTrunnionFe` checks them.
5. Falsifiers: a circle in place of the saddle at d/D 0.9 moves the hot spots past 2 %; an even column count on a free cylinder
   is refused or caught.

## 4. Step 3.4a: acceptance, written before its first run

Two or more attachments on one shell, each with its own six unit loads. Copied from the hand-over:

1. Two nozzles far apart (centres beyond 2.5·√(Rm·T) plus both reaches): each within 2 % of its own single run.
2. Two identical attachments placed symmetrically with mirrored loads: the results mirror within 1 %.
3. Two close nozzles against a new CalculiX S8R model (`tools/calculix/cases/pair.mjs`): within 3 % at the hot spots. A miss is recorded with its reason.
4. One attachment on the native Gmsh route and here: strain energy within 2 %, if that is cheap.
5. Falsifiers: swap two attachments' loads and the results swap; take one attachment away and the other returns to its single run.

## 5. Limits

Cylinders only: no head, sphere or cone. The size round the cylinder is at most a twelfth of the way round. Holes need at least two of
their own steps between them, and one step to an end.
