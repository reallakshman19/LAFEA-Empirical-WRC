# Why the shell FE reads stiff: a node's rotation about its own normal

Agent ADV/JNC, 2026-12-22 (ADV/JNC-03). **The repair, `DISPLACEMENT`, is the default of every shell FE tab** (three-node
elements). The rule before it, `NODAL_FIT`, stays available by name. Every recorded number that moved is in section 5.

## 1. The cause

The shell core keeps 5 unknowns a node: three movements and two rotations in the node's tangent plane. A flat triangle on
a curved wall also needs part of the third rotation, about the node's normal, which no node carries.
`src/core/local-shell/transformation.js` fills it by a rigid turn fitted to the three nodes' two rotations (least
squares). On a curved wall the fit reads part of a real twist or bend as a rigid turn about the normal and puts a
false rotation into the bending triangle: stiffness that is not there. A finer mesh does not remove it.

ADV/CCX found the same place independently, against CalculiX (PR 117).

## 2. The test that isolates it

A separate 6-unknown shell solver (Python, outside the repository, sharing no code with the app) ran on the app's own
meshes with the same elements (CST + DKT). One thing was changed at a time.

| Rotation rule | Pinched cylinder, level 1, against theory | EPRI model 3, k ib / ob / tb | EPRI model 11, k ib / ob / tb |
|---|---|---|---|
| The app (recorded) | -8.67 % | -37.2 / -45.5 / -54.9 % | -14.3 / -11.1 / -12.0 % |
| Separate solver, the app's fitted rule | -8.67 % | -37.2 / -45.5 / -54.9 % | -14.3 / -11.1 / -12.0 % |
| Separate solver, third rotation carried by the node (6 unknowns) | -0.79 % | -19.6 / -19.4 / -48.3 % | -6.9 / -3.1 / -7.4 % |
| Separate solver, third rotation left out | -0.79 % | -50.9 / -44.4 / -53.8 % | -9.4 / -14.6 / -7.9 % |
| Separate solver, third rotation from the element's own movements | -0.79 % | -19.6 / -19.4 / -49.3 % | -6.9 / -3.1 / -7.5 % |

Leaving the third rotation out passes on the pinched cylinder but not on a branch: a rigid turn then makes force (4e-4
of the stiffness scale). That is why it is not the repair.

## 3. The repair (`DISPLACEMENT`)

The part of a node's rotation about its normal is taken from the element's own rotation, worked out from its three nodal
movements: the turn of its plane, and the constant-strain in-plane turn (dv/dx - du/dy)/2. No new unknowns, no factor, no
penalty stiffness. It is exact for a rigid motion and changes nothing on a flat plate. It also removes the mechanism of a
closed ring with an even number of lines round it (7 motions without stiffness instead of 6), which the bare pipe model
avoided by forcing an odd number (kept, so that its meshes stay as benchmarked). Guarded by `scripts/lafea-shell-normal-rotation-check.mjs`.

## 4. Results in the app

"Before" is NODAL_FIT, "now" is DISPLACEMENT.

**Bare pipe, against shell theory** (criteria of docs/BARE-PIPE.md, set 2026-12-19):

| Benchmark | Criterion | Before | Now |
|---|---|---|---|
| B1 band round a cylinder, level 2, bending / deflection | 3 % | -2.18 / -1.87 % | -1.25 / -0.80 % |
| B2 pinched cylinder, level 1 | 5 % | -8.67 %, miss | -0.79 %, pass |
| B4 patch, bending round / along | 10 % | -9.58 / -15.60 %, miss | -0.03 / -0.24 %, pass |

**Branch, against EPRI TR-110996** (26 models, both supports, mesh level 1; run by
`scripts/wrc-branch-epri-benchmark.mjs 1`; `--normal-rotation NODAL_FIT` gives the column "before"):

| Quantity | Criterion | Before | Now |
|---|---|---|---|
| k in-plane | 15 % | 25 of 52 | 50 of 52 |
| k out-of-plane | 15 % | 30 of 52 | 50 of 52 |
| k torsion | 25 % | 36 of 52 | 42 of 52 |
| C in-plane | 25 % | 22 of 26 | **17 of 26** |
| C out-of-plane | 25 % | 25 of 26 | **18 of 26** |
| C torsion | 30 % | 26 of 26 | 26 of 26 |

Per cent difference from EPRI now, per model (support one / both):

| Model | k ib | k ob | k tb | C ib | C ob | C tb |
|---|---|---|---|---|---|---|
| 1 | -12.4 / -12.6 | -10.2 / -10.0 | -85.3 / -85.0 | 62.9 | 52.6 | 3.1 |
| 2 | -4.6 / -4.7 | -1.4 / -1.4 | -29.0 / -28.7 | 7.9 | 10.4 | 7.5 |
| 3 | -19.6 / -19.6 | -19.4 / -19.4 | -49.3 / -49.3 | 81.2 | 67.4 | 4.5 |
| 4 | -5.2 / -5.3 | -2.0 / -2.0 | -24.0 / -24.0 | 14.2 | 14.6 | 7.7 |
| 5 | -5.3 / -5.3 | -2.2 / -2.2 | -24.5 / -25.0 | 28.7 | 25.6 | 7.4 |
| 6 | -6.3 / -6.4 | -2.9 / -2.9 | -34.7 / -35.6 | 55.8 | 48.7 | -0.1 |
| 7 | -6.5 / -6.5 | -4.2 / -4.3 | -19.6 / -19.9 | 30.9 | 24.2 | -4.3 |
| 8 | -5.7 / -5.8 | -3.3 / -2.9 | -11.0 / -11.6 | 32.5 | 27.5 | 16.0 |
| 9 | -6.1 / -6.4 | -2.5 / -2.5 | -8.2 / -7.3 | 19.6 | 17.1 | 10.0 |
| 10 | -6.6 / -6.2 | -2.4 / -2.5 | -7.4 / -6.5 | 13.6 | 12.6 | 9.3 |
| 11 | -6.9 / -6.8 | -3.1 / -3.1 | -7.5 / -6.5 | 16.2 | 15.6 | 10.3 |
| 12 | -7.8 / -7.8 | -3.7 / -3.8 | -7.4 / -7.8 | 22.6 | 23.8 | 12.4 |
| 13 | -5.6 / -5.7 | -3.9 / -3.5 | -10.0 / -9.9 | 14.8 | 12.5 | 6.5 |
| 14 | -8.0 / -8.3 | -4.5 / -4.5 | -6.4 / -6.0 | 17.7 | 17.1 | 11.4 |
| 15 | -6.5 / -6.4 | -5.0 / -5.1 | -8.6 / -9.3 | 28.0 | 19.5 | 9.7 |
| 16 | -6.4 / -6.5 | -4.5 / -4.9 | -4.0 / -4.2 | 24.3 | 20.0 | 23.3 |
| 17 | -8.4 / -9.2 | -6.2 / -6.3 | -4.8 / -3.9 | 14.1 | 14.6 | 13.2 |
| 18 | -8.6 / -9.4 | -6.4 / -6.5 | -4.8 / -3.5 | 15.4 | 15.6 | 13.5 |
| 19 | -9.9 / -10.6 | -6.9 / -7.1 | -5.2 / -3.6 | 24.6 | 26.3 | 16.2 |
| 20 | -5.5 / -6.0 | -3.8 / -4.3 | -5.0 / -5.0 | 19.1 | 13.4 | 0.2 |
| 21 | -5.8 / -6.1 | -4.6 / -4.3 | -3.0 / -3.7 | 12.3 | 12.4 | -2.8 |
| 22 | -7.0 / -8.4 | -6.9 / -7.4 | -2.0 / -1.3 | 17.9 | 16.1 | 4.3 |
| 33 | -6.7 / -6.7 | -4.7 / -4.7 | -27.9 / -28.5 | 57.2 | 43.9 | -3.3 |
| 34 | -6.4 / -6.4 | -2.8 / -2.9 | -12.4 / -13.3 | 32.6 | 32.2 | 12.4 |
| 35 | -8.2 / -8.5 | -4.5 / -4.5 | -5.5 / -4.6 | 19.2 | 18.7 | 12.6 |
| 36 | -6.9 / -8.5 | -6.8 / -7.1 | -2.8 / -1.1 | 16.1 | 15.2 | 13.1 |

**Trunnion, against EPRI TR-110162** (six trunnions, mesh level 1; k in-plane / out-of-plane / torsion). The last column is
how much the largest weld hot spot rose under FA, ML and MC: on these six they read low before.

| Trunnion | Before | Now | Weld hot spot, now over before |
|---|---|---|---|
| E1 | -11.5 / -5.1 / -7.9 % | -2.3 / 2.0 / -4.1 % | +4.2 / +14.5 / +6.0 % |
| E2 | -9.8 / -2.1 / -5.4 % | -1.2 / 5.7 / -1.6 % | +4.3 / +15.6 / +4.2 % |
| E3 | -11.8 / -4.7 / -4.8 % | -2.0 / 4.1 / -0.4 % | +5.9 / +15.4 / +3.1 % |
| E4 | -8.9 / -3.1 / -3.0 % | -3.7 / 1.9 / 0.9 % | +1.1 / +8.4 / +1.2 % |
| E5 | -36.6 / -31.7 / -13.5 % | -23.5 / -22.7 / -8.3 % | +9.0 / +18.1 / +16.6 % |
| E6 | -4.0 / 2.8 / -2.9 % | 2.0 / 8.1 / 1.1 % | +2.3 / +8.8 / +2.6 % |

E5 (d/D 0.34) still misses the 15 % criterion in-plane and out-of-plane. These runs were before PR 124 (tube elements at
most 0.1·d). With both on main (re-frozen in `wrc-pipe-trunnion-fe-check`, 2026-12-22): E1 −1.5 / +2.2 / −4.1 %, E2
−0.7 / +5.8 / −1.5 %, E3 −1.6 / +4.2 / −0.3 %, E4 −3.6 / +2.0 / +0.9 %, E5 −20.7 / −21.7 / −8.5 %, E6 +2.2 / +8.2 /
+1.1 %; 16 of 18 within 15 %. The trunnion tab's example reads the same as with the repair alone (weld 6.4 along, 8.0
around, MPa).

## 5. Every recorded number that moved

Before (NODAL_FIT) and now (DISPLACEMENT). Nothing was fitted. Bare pipe, branch and trunnion are in section 4.

**Nozzle, 36 in example** (largest FE stress at the 8 WRC points, MPa, and FE / WRC):

| Load | Before | Now |
|---|---|---|
| P | 21.58, 1.28 | 21.65, 1.29 |
| Vc | 2.63, 1.27 | 2.51, 1.21 |
| Vl | 0.76, 0.37 | 0.75, 0.36 |
| Mc | 145.62, 1.40 | 150.69, 1.45 |
| Ml | 57.99, 0.95 | 68.49, 1.13 |
| Mt | 7.38, 1.16 | 7.63, 1.19 |

With a reinforcing pad, at the pad's edge: FE / WRC 1.17 before, 1.19 now.

**Lug, 200 x 100 mm** (MPa):

| Load | Before | Now |
|---|---|---|
| P | 40.99 | 43.46 |
| Vc | 3.03 | 3.10 |
| Vl | 2.09 | 2.15 |
| Mc | 401.28 | 440.84 |
| Ml | 232.42 | 255.65 |
| Mt | 33.01 | 34.10 |

FE / WRC for P, Mc, Ml by lug shape:

| Shape (along x around, mm) | Before | Now |
|---|---|---|
| 200 x 100 | 0.71, 0.66, 0.71 | 0.75, 0.72, 0.78 |
| 200 x 60 | 0.64, 0.60, 0.74 | 0.68, 0.64, 0.83 |
| 100 x 200 | 0.78, 0.89, 0.50 | 0.85, 1.01, 0.64 |
| 100 x 100 | 0.76, 0.66, 0.57 | 0.80, 0.74, 0.67 |
| Round plug | 1.31, 1.27, 0.92 | 1.29, 1.31, 1.16 |

Thin-plate example: 199.91 MPa before, 225.70 now; its corner value 363.51 before, 482.60 now. The corner grows with the
mesh by 23 to 29 % (21 to 28 % before) and is not a result.

**External pressure:** docs/EXTERNAL-PRESSURE.md, "Results". Largest change B2, 2.181 to 2.100 MPa.

**Gamma sweep, WRC 537 beyond its curves** (24 geometries, 45 points; v2 record kept, v3 added). ML up to 29 % higher.

| Rule | Before, against the trend | Now |
|---|---|---|
| Linear in gamma (the default, decision 12) | -0.3 to -15.4 %; 2 points past 10 % | -0.2 to -14.0 %; 4 points past 10 % |
| Log gamma | -8.1 to +0.5 %; none past 10 % | -12.3 to +0.7 %; 2 points past 10 % |

Every point past 10 % is on the safe side, so decision 12 is unchanged.

**Pipe shoe, 10 in type E on its pad** (MPa per kN on three meshes, and the last change):

| Case, place, surface, direction | Before | Now |
|---|---|---|
| W shoe outside along | 0.318 / 0.326 / 0.329 (1.2 %) | 0.385 / 0.389 / 0.392 (0.8 %) |
| W shoe outside around | 0.646 / 0.614 / 0.570 (7.8 %) | 0.729 / 0.724 / 0.721 (0.5 %) |
| W shoe inside along | 0.357 / 0.363 / 0.354 (2.5 %) | 0.353 / 0.370 / 0.374 (1.1 %) |
| W shoe inside around | 0.580 / 0.584 / 0.585 (0.2 %) | 0.589 / 0.593 / 0.594 (0.3 %) |
| W pad edge outside along | 0.403 / 0.401 / 0.410 (2.3 %) | 0.448 / 0.448 / 0.450 (0.5 %) |
| W pad edge outside around | 0.343 / 0.368 / 0.371 (0.6 %) | 0.378 / 0.397 / 0.399 (0.4 %) |
| W pad edge inside along | 0.132 / 0.144 / 0.155 (7.2 %) | 0.135 / 0.134 / 0.136 (1.4 %) |
| W pad edge inside around | 0.524 / 0.541 / 0.544 (0.6 %) | 0.524 / 0.541 / 0.542 (0.3 %) |
| WL shoe outside along | 0.493 / 0.469 / 0.454 (3.3 %) | 0.620 / 0.588 / 0.592 (0.6 %) |
| WL shoe outside around | 0.517 / 0.571 / 0.584 (2.3 %) | 0.630 / 0.627 / 0.623 (0.6 %) |
| WL shoe inside along | 0.447 / 0.459 / 0.480 (4.3 %) | 0.519 / 0.523 / 0.528 (0.9 %) |
| WL shoe inside around | 0.338 / 0.361 / 0.365 (1.2 %) | 0.313 / 0.321 / 0.322 (0.1 %) |
| WL pad edge outside along | 0.619 / 0.590 / 0.569 (3.6 %) | 0.738 / 0.739 / 0.741 (0.4 %) |
| WL pad edge outside around | 0.407 / 0.426 / 0.434 (1.8 %) | 0.498 / 0.512 / 0.515 (0.5 %) |
| WL pad edge inside along | 0.106 / 0.132 / 0.143 (7.9 %) | 0.048 / 0.045 / 0.044 (1.9 %) |
| WL pad edge inside around | 0.595 / 0.606 / 0.609 (0.6 %) | 0.678 / 0.692 / 0.695 (0.4 %) |
| WC shoe outside along | 1.422 / 1.571 / 1.581 (0.6 %) | 1.424 / 1.586 / 1.592 (0.4 %) |
| WC shoe outside around | 2.773 / 2.645 / 2.506 (5.5 %) | 3.168 / 3.153 / 3.140 (0.4 %) |
| WC shoe inside along | 1.117 / 1.238 / 1.254 (1.3 %) | 1.087 / 1.212 / 1.217 (0.4 %) |
| WC shoe inside around | 1.413 / 1.317 / 1.225 (7.5 %) | 1.648 / 1.632 / 1.634 (0.1 %) |
| WC pad edge outside along | 1.102 / 1.153 / 1.274 (9.5 %) | 1.149 / 1.145 / 1.152 (0.6 %) |
| WC pad edge outside around | 0.939 / 0.936 / 0.934 (0.2 %) | 1.077 / 1.074 / 1.076 (0.1 %) |
| WC pad edge inside along | 0.521 / 0.574 / 0.692 (17.0 %) | 0.475 / 0.471 / 0.475 (0.8 %) |
| WC pad edge inside around | 0.929 / 0.925 / 0.926 (0.0 %) | 1.087 / 1.087 / 1.090 (0.3 %) |

The largest last change was 17.0 %, now 1.9 %. The stricter verdict of roadmap 1.1 also asks for a steady trend: 11 rows
passed before, 10 pass now, because small changes of 0.1 to 1.4 % still swing or grow. The FE beside Kellogg for the 10,
24 and 48 in shoes is in docs/HANDOVER.md 3.3zz6.

**Trunnion tab, its own example** (MPa on three meshes; the tab shows the second):

| Hot spot | Kellogg | Before | Now | Verdict before | Verdict now |
|---|---|---|---|---|---|
| Weld, along the pipe | 6.54 | 6.78 / 7.09 / 7.31 | 6.40 / 6.37 / 6.43 | Pass | Not converged (oscillating, 0.9 %) |
| Weld, around the pipe | 12.37 | 7.01 / 6.80 / 6.62 | 8.11 / 7.96 / 7.90 | Pass | Pass |
| Pad edge, along the pipe | 3.38 | 1.79 / 1.90 / 1.94 | 2.00 / 1.96 / 2.03 | Pass | Not converged (oscillating, 3.0 %) |
| Pad edge, around the pipe | 5.86 | 5.02 / 5.09 / 5.06 | 5.86 / 5.90 / 5.97 | Not converged (oscillating, 1.4 %) | Not converged (slow, last change 1.1 %, 24.6 % estimated left) |

Every row now moves 3 % or less on the last mesh, but roadmap 1.1's rule calls any swing "not converged" whatever its
size, so more rows carry that flag. On the Branch tab's example (branch at 90 degrees) the k verdicts stay "not converged"
(last changes 3.0, 4.3, 5.4 % before; 1.7, 1.9 % and slow now) and C under torsion goes from Pass to "not converged" on a
change of 0.2 %. The rule is ADV/VER's and is not changed here. The weld stress along the pipe falls
(7.09 to 6.37 MPa) and is now just below Kellogg; the one around the pipe rises.

Screenshots before and after: docs/shell-default/.

**Two results held by browser tests:** CAESAR II nozzle, all six loads, FE 2.16 to 2.23 MPa at Du (WRC 537 1.78). Sample
vessel, nozzle N2, FE 73.83 to 79.45 MPa (WRC 537 58.64; ratio 1.26 to 1.35).

### Three criteria that had to change

None is widened. ADV/FEA (22 Dec) replaced ADV/JNC's first proposal for two of them (shoe: 2 % of the ring's own
moment; Mt: each surface 0.70 to 1.25), which loosened limits that CalculiX does not back: CalculiX's own ring moment is
2.1 % off the uniform beam at the inner ring, and its surface shears run 0.51 to 1.42 of WRC.

| Check | Before | Now | Why |
|---|---|---|---|
| Shoe WC, pipe moment against a uniform beam | 1 % of the ring's own moment | 1 % of the beam's clamped-end moment F·L/8 at every ring, and the moment's slope within 1 % of the shear | The inner ring is near where the moment crosses zero (31,352 against F·L/8 = 118,750 N·mm), so 1 % of its own value was 0.26 % of F·L/8 there. Both rings now rise by the same 216 and 217 N·mm (0.18 % of F·L/8; 1.46 % of the inner ring's value): the shoe's stretch of pipe is softer than a uniform beam. CalculiX S8R (same shoe, ring moments from its stresses) is 0.51 to 0.53 % of F·L/8 above the beam at the app's rings; the app now 0.24 to 0.42 %, before 0.01 to 0.20 %. |
| Nozzle Ml, FE / WRC | 0.85 to 1.05 | 1.02 to 1.22, the same width | Now 1.13; CalculiX gives 70.5 MPa, 1.16 (the app read 57.99, −17.7 % against CalculiX, before; 68.49, −2.8 %, now). |
| Nozzle Mt shear against WRC | 0.75 to 1.20 on each surface | 0.75 to 1.20 on the mean of the two surfaces (WRC's τ = Mt/(2π·r0²·T) is even through the wall); sign still on each surface | Each surface now 0.73 to 1.19. CalculiX (Mt as forces on the plug at 0.75·r0, two meshes agree to 0.3 %): surfaces 0.51 to 1.42, means 0.800 at A and 1.160 at C. The app's means: 0.797 and 1.151 now, 0.815 and 1.133 before. The surface band was set from this FE's own numbers, not from a second code. |

### Against CalculiX 2.21

PR 117's comparison was rerun with the new default. Its flange and skirt cases do not use this shell core and are left
out.

| Case | Within 3 %, before | Within 3 %, now | Largest difference, before | Largest, now |
|---|---|---|---|---|
| Core check, cylinder with an exact answer | 1 of 3 | 3 of 3 | 24 % | 0.4 % |
| Nozzle, CAESAR II | 3 of 15 | 7 of 15 | 43 % | 20 % |
| Buckling B2 | 1 of 2 | 2 of 2 | 5.0 % | 1.1 % |
| Shoe, 10 in | 0 of 11 | 4 of 11 | 27 % | 8.9 % |
| Trunnion | 0 of 18 | 3 of 18 | 33 % | 18 % |
| Branch | 0 of 9 | 1 of 9 | 18 % | 8.5 % |
| **All** | **5 of 58** | **20 of 58** | | |

Within 10 %: 22 of 58 before, 50 of 58 now. Three get worse by more than 1 point: the nozzle's longitudinal stress at
Cl under P (-14.9 to -16.2 %) and the example trunnion's longitudinal hot spots at Au (-3.6 to +9.5 %) and Al (-3.6 to
+5.0 %) under ML.

**What the old rule meant for a user:** in PR 117's comparison every miss had the app as the stiffer code. Movements
and most local stresses read low, and the buckling pressure read high (+5.0 % on B2). Low stresses and a high buckling
pressure are on the unsafe side.

## 6. What is left

- **Transverse shear (model 3, -19.6 %).** Its run wall is thick for its branch (0.527 in against a branch mean radius
  of 1.05 in), and DKT has no transverse shear. In the separate solver a better membrane triangle (Felippa's OPT) gives
  -16.4 / -17.2 %; adding transverse shear (Katili's DKMT, shear factor 5/6) gives +0.3 / -0.9 %. CalculiX gives -1.2 /
  -1.6 %. So this is the second cause for thick walls. Nothing for it is in the app.
- **Torsion of small branches.** CalculiX does not reproduce EPRI's torsion k either: model 1 -92 %, model 3 -52 %, model
  6 -40 %, model 33 -31 %. So those misses are not this FE's. One contributor can be computed: EPRI's beam takes
  1.3/(E·I) for twisting, a pipe at ν 0.28 has 1.28, and the difference, 0.02·Lb/do, is 0.22 of model 1's k of 0.306
  and 0.13 of model 3's 0.313. Whether EPRI's own FE carries the same difference is not known.
- **C gets worse on small thin branches.** C is the highest element stress at the weld line. That line is at the run's
  mid-wall, inside the run's metal. Read only outside the wall overlap, C falls below EPRI instead (in-plane /
  out-of-plane):

  | Model | Read at the weld line | Read outside the overlap |
  |---|---|---|
  | 1 | +62.9 / +52.6 % | -22 / -26 % |
  | 3 | +81.2 / +67.4 % | -18 / -15 % |
  | 6 | +55.8 / +48.7 % | -17 / -14 % |
  | 11 | +16.2 / +15.6 % | -1 / +1 % |
  | 13 | +14.8 / +12.5 % | -6 / -10 % |
  | 33 | +57.2 / +43.9 % | -37 / -34 % |

  Where EPRI read its C is not established here, so no reading is chosen to fit. It is a question for ADV/JNC-05 (the
  corner peak). Until it is settled, roadmap 1.3's "no loss on C" is **not met**.

## 7. Limits

- Three-node elements only. The experimental MITC3 and MITC4 elements keep the fitted rule; not looked at here.
- Only the bare pipe, trunnion and branch FE take `normalRotation` as an option (for comparisons); the pages offer no choice.
