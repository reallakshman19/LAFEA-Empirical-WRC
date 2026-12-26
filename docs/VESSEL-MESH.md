# The in-browser shell mesher and the whole-vessel FE (roadmap 3.5 and 3.4)

Agent ADV/FEA, from 2026-12-24. Scope: [WHOLE-VESSEL-FE-SCOPE.md](WHOLE-VESSEL-FE-SCOPE.md). Code: `src/app/vessel-mesh/`.
Nothing in the app uses it yet, so no tab, number, default or limit changes with steps 3.5a and 3.5b.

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
3. Three meshes a case, judged by `judgeConvergence`: the governing value passes where the structured model passes with a trend (since 2026-12-25; where that one
   only swings, within the 2 % a swing may have: `docs/MESH-SWINGS.md` section 3).
4. Equilibrium, and energy equal to work, as `solveTrunnionFe` checks them.
5. Falsifiers: a circle in place of the saddle at d/D 0.9 moves the hot spots past 2 %; an even column count on a free cylinder
   is refused or caught.

**The model** (`vessel-fe.js`): a TUBE (trunnion, or an open branch, with or without a pad) or a PLUG (the WRC 537 tab's, round or
rectangular), at any station and angle. Since 2026-12-25 also a BLOCK, a solid lug with its fillet weld, for the fatigue screen alone (docs/FATIGUE.md section 12). Six unit loads each, one factorisation. Beside a tube the weld toe is read where the
trunnion tab reads it since 2026-12-24 (`toeBeside`), or not at all.

**What came out** (`scripts/wrc-vessel-shell-check.mjs`, about 8 minutes alone; 14 falsifiers). The trunnion is the tab's example with a 114.3 mm tube,
because beside its own 168.3 mm one the toe cannot be read.

| Asked | Measured |
|---|---|
| Stresses at the weld toe (trunnion) and the edge (nozzle) within 2 % | 0.2 to 0.8 % and 0.5 to 1.4 % |
| Stresses at the pad's edge within 2 % | **Missed on mesh 2** under FC, ML and MC (2.0 to 2.3 %); 0.6 to 1.3 % on mesh 3 |
| Branch k within 2 % | In-plane 1.2 %. **Missed on mesh 2** out-of-plane (2.5 %) and in torsion (2.1 %); 0.2 to 1.2 % on mesh 3 |
| Nozzle's strain energy within 1 % | ML 0.7 %. **Missed** under FA (2.0 %) and MC (1.6 %): this model gives more, as CalculiX does (its nozzle moves 4.3 and 3.4 % more than the tab's) |
| Three meshes pass where the tab's do | Yes, every load |
| Equilibrium, energy equal to work | Yes, every load and kind of attachment |

The misses are recorded in the check, not allowed for: a move of half a point fails. They close as the tab's own mesh gets finer.

Two things differ from the hand-over. The facets are held to 5° of the wall, but 7° in an attachment's own rings, where the tab models'
divisions rule. And the free cylinder of falsifier 5 cannot be asked for: both ends are held here, or one held and the other kept round.
An end left free is caught instead.

## 4. Step 3.4a: acceptance, written before its first run

Two or more attachments on one shell, each with its own six unit loads. Copied from the hand-over:

1. Two nozzles far apart (centres beyond 2.5·√(Rm·T) plus both reaches): each within 2 % of its own single run.
2. Two identical attachments placed symmetrically with mirrored loads: the results mirror within 1 %.
3. Two close nozzles against a new CalculiX S8R model (`tools/calculix/cases/pair.mjs`): within 3 % at the hot spots. A miss is recorded with its reason.
4. One attachment on the native Gmsh route and here: strain energy within 2 %, if that is cheap.
5. Falsifiers: swap two attachments' loads and the results swap; take one attachment away and the other returns to its single run.

`solveVesselFe` solves each unit load on each attachment; `vessel-loads.js` adds them up for the loads that act together.

**What came out** (`scripts/wrc-several-attachments-check.mjs`, 10 falsifiers, and the CalculiX case). Two 88.9 mm tubes on a 254 × 6.35 mm pipe:

| Asked | Measured |
|---|---|
| Far apart, each within 2 % of its single run | 320 mm between centres: 0.1 to 0.4 %. At 190 mm, about the distance asked for: 0.6 to 1.4 %, and **2.2 % under FA: missed**, recorded. The other nozzle does stiffen the shell there |
| Mirrored loads, mirrored results within 1 % | Yes, at 124, 190 and 320 mm |
| Close together (124 mm, 1.4 diameters), within 3 % of CalculiX | All 9 hot spots, the furthest 1.9 % |
| Swapped loads swap the results; one alone is its single run | Yes. Each also moves under the other's load as the other does under its own (reciprocity) |
| Strain energy against the native Gmsh route | Not run: that route takes one attachment made in the modeller, and section 3 holds this model against three others already |

**What it shows about nozzles near each other.** 2.5·√(Rm·T) is the distance at which each nozzle's *own* loads read as if it were alone. It is
not the distance at which the other's loads stop mattering: at 190 mm the second nozzle's pull still puts 28 % of its own highest stress
beside the first, at 320 mm 15 %. At 124 mm, both pulled, the stress beside the first is 41 % above what it is pulled alone.

## 5. Step 3.4b: "Solve the whole shell" on the WRC 537 tab

A box under "Shell FE for every attachment" (`whole-shell.js`, `whole-shell-panel.js`, `whole-shell-worker.js`; loaded when it is first opened). For each
load case and attachment it shows the highest stress intensity of WRC 537's 8 points **alone** and **in the whole shell**, and the change:
what the other attachments do. The whole shell is judged on three meshes. It changes no WRC 537 number, no other FE result and no verdict.

- **Each attachment is the tab's own cross-check model of it:** the same plug (10 walls round, 4 for a lug), at the pad's edge where there is a pad.
- **Load cases act together by name**, whatever their capitals. An attachment without a case of that name is not loaded, and the table says so.
- **Refused in words:** one attachment only, overlaps, a sphere, a missing length, angle or load, two cases of one name on an attachment.

**Which way things point.** With one attachment the signs of the sideways loads and moments only matter between themselves. With two they decide whether a
nozzle tips towards its neighbour. The model takes them from the app's own conversion of global loads (`vessel-axes.js`), and the check holds it to
that at 15 positions: the loads on the shell are exactly the reverse of the forces typed, which act on the pipe.

**Found on the way, and corrected on 2026-12-25 (ADV/FEA-68, the owner's go-ahead).** By that same conversion a positive Ml tips the attachment
towards the *far* end, so WRC 537's A is on that side. The tab's own cross-check had A towards the end the station is measured from, so it solved an
attachment as if it stood as far from the other end. It now measures the station from the far end of its model (`wrcShellPlace`, nozzle-shell.js), for
round attachments and lugs, on the WRC 537 tab and in the modeller. At mid length, or with no length typed, every stress is exactly what it was.

| Highest of the 8 points, example vessel (4000 mm long) | Before | Now | Change |
|---|---|---|---|
| N1, 1000 mm along | 95.27 MPa at Du | 98.98 MPa at Du | +3.9 % |
| N2, 2400 mm along | 81.62 MPa at Du | 81.05 MPa at Du | −0.7 % |
| L1, a lug 3000 mm along | 107.04 MPa at Au | 108.78 MPa at Au | +1.6 % |
| The lug's highest element beside the footprint | 372.66 MPa | 370.31 MPa | −0.6 % |

400 mm along a 1500 mm shell, all six loads: every stress at the 8 points is within 1.0 % of the largest in this section's model (a lug within 3.7 %);
before, up to 13.5 % away. Two pictures were turned about with it and are put right: the contour (A, towards the far end, is now at the top) and the FE field on
the unrolled shell, which was half a turn round about each attachment: along the shell for the reason above, and round it because the loads typed act on
the pipe and the shell gets their reverse. No WRC 537 number, limit, band or verdict rule changes. Check: `scripts/wrc-cross-check-direction-check.mjs`
and its 13 falsifiers.

## 6. Limits

Cylinders only: no head, sphere or cone. An attachment's radius at most 0.95 of the shell's. The size round the cylinder is at most a twelfth of the way round. Holes need at least two of
their own steps between them, and one step to an end.
