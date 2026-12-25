# What the CalculiX misses mean, and the trunnion's torsion mesh

2026-12-24, agent ADV/FEA (roadmap 1.4). A study: no solver, mesh, default, recorded value or limit changed.

**Decided by the owner on 2026-12-24:** the meshes stay, and joints and thick walls are judged against the solid models, not CalculiX's shells
(`tools/calculix/judge.mjs`; 46 of 70 quantities then pass the unchanged 3 %).

31 of the 70 numbers compared with CalculiX's shells are more than 3 % apart (`tools/calculix/recorded-misses.json`).
`tools/calculix/HANDOVER-SHELL-CORE.md`, section 5, sorts them: 14 a finer mesh, 9 through-wall shear, 3 both, 5 neither.
This page asks the next question: **does closing them make the app more right?** The solid (3-D) CalculiX models are the judge.

## 1. A finer mesh does not bring the app nearer to the solids

The 18 flexibilities k of EPRI's trunnions E1, E3, E4 and branches 8, 13, 17, solved again on finer meshes. "Rows" is a
shorter element along the run, 0.25 of its radius in place of 0.5 (`runStep`). "Mesh 3" is the tab's finest (level 2).

| Mesh | Elements | Mean gap to CalculiX's shells | Within 3 % of the shells | Mean gap to the solids | Within 3 % of the solids | Largest gap to a solid |
|---|---|---|---|---|---|---|
| Compared now (mesh 2) | 6,600 to 9,000 | 4.5 % | 4 of 18 | 2.7 % | 10 of 18 | 5.3 % |
| Mesh 2, rows | 7,000 to 9,900 | 4.0 % | 7 of 18 | 2.8 % | 9 of 18 | 5.4 % |
| Mesh 3 | 12,200 to 15,800 | 3.2 % | 7 of 18 | 2.5 % | 9 of 18 | 6.7 % |
| Mesh 3, rows | 12,400 to 16,900 | 2.8 % | 10 of 18 | 2.7 % | 9 of 18 | 6.9 % |

Gap to CalculiX's shells / to the solid, %, in-plane, out-of-plane, torsion:

| Model | Mesh 2 (now) | Mesh 3, rows |
|---|---|---|
| E1 | -3.9 / +0.7, -3.4 / -0.7, -1.4 / +3.5 | -2.9 / +1.8, -2.0 / +0.8, -1.5 / +3.4 |
| E3 | -5.5 / -1.9, -3.1 / -1.5, -1.4 / +4.2 | -3.8 / -0.2, -1.9 / -0.3, -1.2 / +4.5 |
| E4 | -6.2 / +0.7, -5.2 / +1.5, -3.0 / -0.2 | -3.8 / +3.3, -2.5 / +4.4, -1.9 / +1.0 |
| Branch 8 | -5.0 / +5.2, -4.8 / +4.5, -1.4 / +3.9 | -3.5 / +6.9, -2.9 / +6.5, -1.0 / +4.4 |
| Branch 13 | -5.2 / +3.0, -4.9 / +0.2, -3.6 / +2.7 | -4.1 / +4.3, -3.1 / +2.1, -2.1 / +4.2 |
| Branch 17 | -8.0 / -4.2, -8.5 / -5.3, -6.7 / -3.9 | -4.2 / -0.3, -3.8 / -0.4, -3.3 / -0.4 |

- Twice the elements bring the app nearer to CalculiX's shells and, on average, no nearer to the solid.
- **Branch 17 is the exception:** thin walls, so shells are right and the finer mesh is too (5.3 to 0.4 %). The tab
  reaches it already, with "Also solve two finer meshes" ticked.
- The number of divisions round the attachment does most of it. Shorter rows along the run add 0.1 to 1.5 % for 2 to 10 % more
  elements. Finer rings at the weld change k by 0.6 % at most (tried on E1, branch 13 and branch 17).
- **The shoe** on its third mesh (50,480 elements): WC beside the web goes from +3.9 to +2.3 % of CalculiX's shells; WL at the
  pad's end from -3.9 to -3.3 %; WC's movement from -4.7 to -4.5 %. No solid was run for these three.
- **The nozzle's** two movements were not solved again here: section 5 of the hand-over has them.

## 2. Through-wall shear would make most of these worse

Shear flexibility can only make a shell softer. On 13 of the 18 the app on its finest mesh here is already softer than the solid, and on
the tab's example it is 30 % (in-plane) and 12 % (out-of-plane) softer. CalculiX's shells have that flexibility and are further from the solid there: 55
and 31 %. A likely reason: at a thick joint a shell leaves out the joint's own metal, which would make it stiffer, not softer.

## 3. What follows

- Matching CalculiX's shells within 3 % on all 70 is not a good aim: most of the way there leads away from the solids.
- Proposed for step 1.4: keep the mesh and the element, keep the 31 recorded misses as the gate, and judge the app
  against solid models. This is the owner's decision: it changes the step's target.
- The numbers that matter more are the ones low on the unsafe side: the branch's out-of-plane hot spot and the trunnion's with its
  pad. A finer mesh repairs neither.

## 4. Trunnion torsion: the joint has converged

`docs/PIPE-TRUNNION.md` recorded that the torsion k keeps falling as the elements along the tube get shorter. The joint is
not the cause. EPRI's k is the end's turn less the turn of a plain thin tube of the same length. That tube's turn is 87 % of the
end's on E1, so a small error in it is about 6.5 times as large in k. The model's own tube, read on its free length, twists 0.2 to
0.9 % less than the thin-tube formula, and more so with shorter elements. A real tube twists 0.31 % less on E1.

| Longest tube element | E1: k as reported | E1: k with the model's own tube | E3: as reported | E3: own tube | E5: as reported | E5: own tube |
|---|---|---|---|---|---|---|
| 0.1·d (the default) | 0.630 | 0.638 | 0.593 | 0.599 | 0.387 | 0.405 |
| 0.05·d | 0.627 | 0.639 | 0.593 | 0.599 | 0.382 | 0.405 |
| 0.025·d | 0.614 | 0.639 | 0.588 | 0.599 | 0.359 | 0.405 |

- With the model's own tube taken away, k holds within 0.2 % on all three. **The default of 0.1·d can stay.**
- On the default mesh, k as reported is 1 to 4 % lower than that. Reporting it with the model's own tube would be more exact, but EPRI's published values
  use the thin-tube formula, so the comparison would change with it. Not done: a change this small is the owner's call.
- Why the tube's twist drifts with short elements was not traced. At 0.025·d it is 0.3 to 0.5 % past the exact tube.
- No stress is involved: k is a flexibility.

## 5. How to repeat it

`tubeStep` and `runStep` are inputs of `solveTrunnionFe` and `solveBranchFe` (mm); `level` is 0 to 2. The models are
`tools/calculix/cases/trunnion.mjs` and `branch.mjs`; the values compared against are `public/calculix/results.json` (shells) and
`solid.json`. Each solve takes 12 to 70 s. The free tube's twist came from the mean turn of its rings between half and 95 % of
its length, read in a copy of the solver, not in the app.
