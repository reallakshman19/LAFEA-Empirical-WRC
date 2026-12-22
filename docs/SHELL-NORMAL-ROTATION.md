# Why the shell FE reads stiff: a node's rotation about its own normal

Agent ADV/JNC, 2026-12-22 (ADV/JNC-03). **No default has changed.** The repair is an option, `normalRotation:
'DISPLACEMENT'`, off by default. Making it the default is a solver change and waits for the owner.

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
avoids today by forcing an odd number. Guarded by `scripts/lafea-shell-normal-rotation-check.mjs`.

## 4. Results in the app, option on

**Bare pipe, against shell theory** (criteria of docs/BARE-PIPE.md, set 2026-12-19):

| Benchmark | Criterion | Default | DISPLACEMENT |
|---|---|---|---|
| B1 band round a cylinder, level 2, bending / deflection | 3 % | -2.18 / -1.87 % | -1.25 / -0.80 % |
| B2 pinched cylinder, level 1 | 5 % | -8.67 %, miss | -0.79 %, pass |
| B4 patch, bending round / along | 10 % | -9.58 / -15.60 %, miss | -0.03 / -0.24 %, pass |

**Branch, against EPRI TR-110996** (26 models, both supports, mesh level 1; run by
`scripts/wrc-branch-epri-benchmark.mjs 1 --normal-rotation DISPLACEMENT`):

| Quantity | Criterion | Default | DISPLACEMENT |
|---|---|---|---|
| k in-plane | 15 % | 25 of 52 | 50 of 52 |
| k out-of-plane | 15 % | 30 of 52 | 50 of 52 |
| k torsion | 25 % | 36 of 52 | 42 of 52 |
| C in-plane | 25 % | 22 of 26 | **17 of 26** |
| C out-of-plane | 25 % | 25 of 26 | **18 of 26** |
| C torsion | 30 % | 26 of 26 | 26 of 26 |

Per cent difference from EPRI with the option on, per model (support one / both):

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
how much the largest weld hot spot rises with the option under FA, ML and MC: today's trunnion hot spots read low.

| Trunnion | Default | DISPLACEMENT | Weld hot spot, option over default |
|---|---|---|---|
| E1 | -11.5 / -5.1 / -7.9 % | -2.3 / 2.0 / -4.1 % | +4.2 / +14.5 / +6.0 % |
| E2 | -9.8 / -2.1 / -5.4 % | -1.2 / 5.7 / -1.6 % | +4.3 / +15.6 / +4.2 % |
| E3 | -11.8 / -4.7 / -4.8 % | -2.0 / 4.1 / -0.4 % | +5.9 / +15.4 / +3.1 % |
| E4 | -8.9 / -3.1 / -3.0 % | -3.7 / 1.9 / 0.9 % | +1.1 / +8.4 / +1.2 % |
| E5 | -36.6 / -31.7 / -13.5 % | -23.5 / -22.7 / -8.3 % | +9.0 / +18.1 / +16.6 % |
| E6 | -4.0 / 2.8 / -2.9 % | 2.0 / 8.1 / 1.1 % | +2.3 / +8.8 / +2.6 % |

E5 (d/D 0.34) still misses the 15 % criterion in-plane and out-of-plane.

## 5. The other shell tabs, if it became the default (scratch copy only)

PR 117's comparison with CalculiX 2.21 was rerun in a scratch copy with the option switched on for every three-node
element. Nothing of this is in the app. Its flange and skirt cases do not use this shell core and are left out.

| Case | Within 3 %, today | Within 3 %, repaired | Largest difference, today | Largest, repaired |
|---|---|---|---|---|
| Core check, cylinder with an exact answer | 1 of 3 | 3 of 3 | 24 % | 0.4 % |
| Nozzle, CAESAR II | 3 of 15 | 7 of 15 | 43 % | 20 % |
| Buckling B2 | 1 of 2 | 2 of 2 | 5.0 % | 1.1 % |
| Shoe, 10 in | 0 of 11 | 4 of 11 | 27 % | 8.9 % |
| Trunnion | 0 of 18 | 3 of 18 | 33 % | 18 % |
| Branch | 0 of 9 | 1 of 9 | 18 % | 8.5 % |
| **All** | **5 of 58** | **20 of 58** | | |

Within 10 %: 22 of 58 today, 50 of 58 repaired. Three get worse by more than 1 point: the nozzle's longitudinal stress at
Cl under P (-14.9 to -16.2 %) and the example trunnion's longitudinal hot spots at Au (-3.6 to +9.5 %) and Al (-3.6 to
+5.0 %) under ML.

**What today's default means for a user:** in PR 117's comparison every miss has the app as the stiffer code. Movements
and most local stresses read low, and the buckling pressure reads high (+5.0 % on B2). Low stresses and a high buckling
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
  mid-wall, inside the run's metal. Read only outside the wall overlap, C falls below EPRI instead (option on, in-plane /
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
  corner peak). Until it is settled, roadmap 1.3's "no loss on C" is **not met** with the option on.

## 7. Limits

- The option is wired into the bare pipe, trunnion and branch FE only. The shoe, nozzle, external pressure and modeller FE
  use the same core and carry the same error; the option is not offered there.
- Three-node elements only. The MITC elements use the same fitted rule; not looked at here.
