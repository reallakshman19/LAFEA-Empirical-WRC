# Handover to ADV/FEA: repair the shell core

From ADV/CCX, 22 Dec 2026. The owner decided that ADV/FEA fixes the solver in its own PR, with the CalculiX comparison as
the test, and that ADV/JNC waits for it.

> **Status, 22 Dec 2026 (UTC):** done in PR 128, and the records are updated for it: 33 of 70 within 3 %. That is one more than the 32
> below, because PR 124's finer trunnion tube mesh came in between. The rest is kept as it was written, except section 5.
>
> **23 Dec 2026:** 38 of 70. Six of the nozzle's stress misses were ADV/CCX's own reading error in CalculiX, so every nozzle stress
> below that is 14 to 20 % off is wrong, and the nozzle row is too harsh on the app. Section 5 is rewritten with tested causes.
>
> **23 Dec 2026, later:** a solid model now shows which code is nearer the truth (section 5a). **Do not refine the app's mesh or add
> through-wall shear only to match CalculiX's shells** on the trunnion and branch flexibilities.
>
> **23 Dec 2026, evening:** 39 of 70. The nozzle case now takes the plate from the WRC tab, 10 walls thick since PR 151, in both codes.
> The nozzle numbers below are from before that, with 4 walls.

**The short version:** the repair is already written. ADV/JNC's PR 122 has it as an option, off by default. Your job is to
make it the default for the flat triangle, settle the ten checks below with the owner's yes, and take on what is left.
It brings 32 of 70 quantities within 3 % of CalculiX, from 17. The other 38 need something more.

## 1. The fault

`src/core/local-shell/transformation.js`, `fiveDofTransformation` and `samplingPseudoInverse`. A node carries two rotations.
The third, about the wall's normal, is filled by a rigid turn fitted to the element's nodal rotations. On a curved wall the
fit reads part of a real twist as a rigid turn, which adds stiffness that is not there. A finer mesh does not remove it.

Core check, 8 waves round (R 1000, t 10, L 1000 mm, exact answer 7.526 mm):

| Elements, app / CalculiX | App today | CalculiX |
|---|---|---|
| coarse | 5.817 | 7.388 |
| middle | 5.724 | 7.543 |
| fine | 5.700 | 7.551 |

**It errs on the unsafe side.** In all 53 misses the app is the stiffer code: movements and nearly all local stresses read
low, and buckling pressure B2 reads 5.0 % high. ADV/VER's convergence verdict (PR 115, now on main) does not catch this, because the
numbers settle, on the wrong value.

## 2. The repair

PR 122, `normalRotation: 'DISPLACEMENT'`: the third rotation comes from the element's own nodal movements. It is exact for a
rigid motion and adds no unknowns and no factor. Derivation and EPRI tables: `docs/SHELL-NORMAL-ROTATION.md` in that PR.

ADV/CCX wrote the same rule separately before seeing PR 122. The two agree to 1e-14 on 2,000 random curved triangles.
An earlier ADV/CCX trial, dropping the third rotation altogether, is superseded: do not use it. A rigid turn then makes force.

| Case | Within 3 %, today | Repaired | Largest difference, today | Repaired |
|---|---|---|---|---|
| Core check, exact answer | 1 of 3 | 3 of 3 | 24.1 % | 0.4 % |
| Buckling B2 | 1 of 2 | 2 of 2 | 5.0 % | 1.1 % |
| Nozzle, CAESAR II | 3 of 15 | 7 of 15 | 42.5 % | 20.2 % |
| Shoe, 10 in | 0 of 11 | 4 of 11 | 27.3 % | 8.9 % |
| Trunnion | 0 of 18 | 3 of 18 | 33.5 % | 18.3 % |
| Branch | 0 of 9 | 1 of 9 | 18.4 % | 8.5 % |
| Skirt T1 and flange (other solvers) | 12 of 12 | 12 of 12 | 0.0 % | 0.0 % |
| **All** | **17 of 70** | **32 of 70** | | |

Within 10 %: 34 of 70 today, 62 of 70 repaired. Three get worse by more than 1 point: the nozzle's longitudinal stress at Cl
under P (-14.9 to -16.2 %), and the example trunnion's longitudinal hot spots under ML at Au (-3.6 to +9.5 %) and Al
(-3.6 to +5.0 %).

## 3. How to switch it on

In `src/core/local-shell/element.js` (PR 122), in `buildShellElementEvidence`, pass the rule to `buildElement`:

```js
{ normalRotation: NORMAL_ROTATION.DISPLACEMENT, ...options }
```

This reaches every tab that uses the flat triangle. **Do not change the default inside `transformation.js`:** the MITC
elements call the same function, and the rule refuses four-node elements. MITC keeps the old rule and has not been looked at.

## 4. Checks that break

74 checks that use the shell core were run on PR 122 with that one line changed: 59 pass. Ten fail because of the change
(all ten pass on PR 122 as it is):

| Check | First failure | Kind |
|---|---|---|
| `wrc-branch-fe-check` | model 2: 13.256, frozen 11.772 | frozen value |
| `wrc-pipe-trunnion-fe-check` | E1 in-plane: 4.971, frozen 4.501 | frozen value |
| `wrc-bare-pipe-fe-check` | B1 deflection: -0.8 %, frozen -1.9 % | frozen value |
| `wrc-nozzle-fe-check` | Mc: 150.69, frozen 145.62 | frozen value |
| `wrc-lug-fe-check` | Mc: 440.84, frozen 401.28 | frozen value |
| `wrc-lug-fe-route-check` | thin plate: 225.70, frozen 199.91 | frozen value |
| `shoe-fe-compare-check` | FE ÷ Kellogg, all 12 ratios | frozen value |
| `wrc-nozzle-fe-shear-check` | Mt at Al: FE/WRC shear 0.732, band 0.75 to 1.20 | **band** |
| `lafea-shell-normal-rotation-check` | its first test, that the default is the old rule | by design |
| `shoe-fe-check` | WC section moment 1.5 % off a uniform beam, limit 1 % | **physics check** |

Each script stops at its first failure, so more values will move behind these. **Every re-freeze needs the owner's yes.**
Two are not frozen numbers. Do not widen their limits without a reason:

- **Shoe section moment.** Nodal force and moment balance still hold (1e-5 or better). At mesh level 1 the moment is higher by
  362 and 368 N·mm at the two rings than with today's rule: the same amount at both, about 0.3 % of F·L/8. That is
  what a shift of the clamped ends' share looks like when the shoe's part of the pipe is more flexible than a uniform beam.
  This is a reading, not a proof. An independent end moment would settle it.
- **Nozzle torsion shear.** It moves from 2.493 to 2.339 MPa at Al and from 3.687 to 3.814 at Cl. The cause of the drop was not
  looked into, and the comparison has no shear quantity yet. ADV/CCX can add one.

Five more fail with and without the change and are in `scripts/known-upstream-failures.json`: `lafea-shell-hole-mesh`,
`lafea-shell-hole-ladder`, `lafea-shell-curved-hole-ladder`, `lafea-tech4-curved-hole-convergence`,
`lafea.4-a4-thickness-applicability`.

`lafea-shell-normal-rotation-check` does not fail cleanly: Node runs out of memory (13.8 GB) writing out the difference
between the two element lists. Change its first test in the same commit as the default, or CI may show a killed job.

**Not run on the changed copy:** 58 other checks whose imports reach the core (most are plane-stress and workbench checks), the
browser tests, and the falsifiers.

## 5. What is left after the repair

This section is about matching CalculiX's shells. Section 5a says where that is the right aim.
`docs/FE-ACCURACY.md` (24 Dec 2026) solves 18 of these numbers on finer meshes: nearer to the shells, no nearer to the solids.

31 quantities stay outside 3 % (23 Dec 2026). They were sorted by changing one thing at a time, on a scratch copy, when there
were 32. The one that went is the nozzle's longitudinal stress at Al under Ml, which passes with the plate 10 walls thick:

- **Mesh:** the app's finest mesh run (two to four times the elements) against a finer CalculiX mesh.
- **Shear:** the app's normal mesh against CalculiX without its through-wall shear flexibility. The flexibility was measured by cutting
  CalculiX's G13 and G23 to 0.8 and, as a check, to 0.5. Check on theory: 8 waves on the core-check cylinder, 0.23 % measured, 0.21 %
  by hand. Cutting works; raising G13 and G23 makes the elements lock, so it is no test.

| Cause | Misses | Which |
|---|---|---|
| App mesh too coarse: a finer one alone is within 3 % | 14 | Nozzle P and Mc movement; shoe WL at the pad's end, WC beside the web; E1 both, E3 out-of-plane, E4 both; branch 8 in-plane, 13 torsion, 17 all three |
| Through-wall shear, which the app's element leaves out | 9 | Shoe WC movement, WC at a gusset's end inside; E3 in-plane; example k, all three; branch 8 out-of-plane, 13 both bending |
| Both are needed | 3 | Shoe W at the pad's end, WC at the pad's side; example MC at Dl |
| Not closed by either | 5 | Shoe W at a gusset's end outside; example FA at Cu and Cl, ML at Au and Al |

- **All 14 EPRI trunnion and branch misses close** with the two together: at most 2.1 % is left. Branch 17 is nearly all mesh (in-plane
  -8.0, then -2.6 %, with about 26,000 elements).
- **The example trunnion is nearly all shear:** 14.7 of its 16.6 points in-plane, and all of the 13.0 out-of-plane.
- **The last five are on thick walls.** Halving the walls in both codes takes the shoe's from +4.9 to +2.2 %. At a quarter of the wall
  the example's are within 2.2 %, except ML at Al (-5.9 %), which is not explained. Its wall with the pad is 40.8 mm on a 100 mm
  mean radius, where shell theories differ from each other by more than 3 %. Neither code is right there: section 5a.
- With both changes about 25 of the 31 would be within 3 %. That is an estimate from the separate runs, not a run.

### 5a. Against a solid model (23 Dec 2026)

`solid/` (README) solves the trunnion, the branch and the shoe under W with CalculiX's solid bricks. All numbers are on the results page.

| Quantity | Solid | App against it | CalculiX shells against it |
|---|---|---|---|
| E1 in-plane | 4.974 | +0.7 % | +4.9 % |
| E1 out-of-plane | 19.75 | -0.7 % | +2.8 % |
| E1 torsion | 0.6083 | +3.5 % | +5.0 % |
| E3 in-plane | 1.616 | -1.9 % | +3.8 % |
| E3 out-of-plane | 4.608 | -1.5 % | +1.7 % |
| E3 torsion | 0.5694 | +4.2 % | +5.7 % |
| E4 in-plane | 5.773 | +0.7 % | +7.4 % |
| E4 out-of-plane | 24.17 | +1.5 % | +7.1 % |
| E4 torsion | 1.303 | -0.2 % | +2.9 % |
| Example in-plane | 0.2854 | +29.4 % | +55.0 % |
| Example out-of-plane | 0.4477 | +14.1 % | +31.1 % |
| Example torsion | 0.1455 | +108.2 % | +118.8 % |
| Example FA Cu | 0.1097 | -70.4 % | -72.8 % |
| Example FA Cl | -0.04555 | opposite sign | opposite sign |
| Example ML Au | 2.044 | +22.5 % | +11.9 % |
| Example ML Al | -1.66 | -22.0 % | -25.7 % |
| Example MC Du | 3.672 | -29.4 % | -29.6 % |
| Example MC Dl | -3.504 | -60.3 % | -63.7 % |
| Branch 8 in-plane | 5.164 | +5.2 % | +10.8 % |
| Branch 8 out-of-plane | 20.09 | +4.5 % | +9.7 % |
| Branch 8 torsion | 0.5878 | +3.9 % | +5.4 % |
| Branch 13 in-plane | 4.748 | +3.0 % | +8.7 % |
| Branch 13 out-of-plane | 17.07 | +0.2 % | +5.4 % |
| Branch 13 torsion | 1.008 | +2.7 % | +6.5 % |
| Branch 17 in-plane | 7.725 | -4.2 % | +4.1 % |
| Branch 17 out-of-plane | 35.83 | -5.3 % | +3.5 % |
| Branch 17 torsion | 3.606 | -3.9 % | +3.0 % |
| Shoe, W, gusset end, outside | -0.8508 | -14.9 % | -18.9 % |

- **The 14 EPRI flexibility misses:** the app is nearer the solid on 11, and within 3 % of it on 9 (one only just: 2.998 %). Its mesh
  and missing shear make it stiffer than CalculiX's shells, and the shells are softer than the solid, so the app's errors partly
  cancel. Closing only the mesh and shear part moves most of these away from the solid.
- **Branch 17 is the exception.** Its wall is the thinnest and the app is 4 to 5 % stiff. A finer mesh is right there.
- **The example trunnion:** neither shell code is right. Under MC the solid's hot spot at Du is 3.67 MPa per kN·m; the app has 2.59 and
  the shells 2.58. At Dl it is -3.50, and the app has -1.39. **The app reads low there, on the unsafe side.** One reason:
  a shell places its toe on the mid-wall, further round the pipe than the toe on the outside. The tab sets no
  thickness limit. Whether it should warn, and from which thickness, is the owner's decision. Only this example was run.
- **The shoe's gusset end:** like for like (pad centred on the wall, read at the shells' spot) the app is within 2 % of the solid and
  the shells 6 % low. At the real toe the app is 15 % low.
- **Control:** with every wall of the example at a tenth, CalculiX's shells give the solid's bending flexibility within 1 %.
- **Not covered here:** nozzle, shoe WC and WL. No weld bead is modelled.
- **Many sizes** (`solid/sizes.mjs`; the results page, "By size"): trunnions without and with a weld, welded branches, and the nozzle
  check's attachment. They show which misses belong to the wall theory and which to where a tab reads or how rigid it makes the attachment.

**Peak stresses against EPRI get worse.** ADV/JNC found C in-plane within its 25 % goes from 22 to 17 of 26 models, and
out-of-plane from 25 to 18. The owner should see this next to the gains before saying yes.

**Added when the records were updated (PR 128):**

- **Largest model.** The generic solve (`calculateLocalShell`: the nozzle, and the core check here) hashes all element records as
  one text. The repaired rule makes a record about 5 % longer (17,136 to 17,988 characters on the nozzle), so the text reaches Node's
  length limit sooner: a cylinder of 18,528 elements solved before and now stops with "Invalid string length"; 12,880 still solves.
  The nozzle's own mesh here has 3,808.
- **Mesh, again.** With the repair the nozzle's movement also climbs with the mesh: 0.8626, 0.8696, 0.8752 mrad under Ml (0.8885).
- **A narrow pass.** EPRI E4 torsion passes at -2.99 %. A small later change can turn it into a new miss, and the gate red.

## 6. The test

```bash
FLANGE_DIR=../Advanced_Analysis node tools/calculix/run.mjs
```

- About 2 minutes on 4 cores, with CalculiX 2.21 (`apt-get install calculix-ccx` on Ubuntu 24.04).
- **The CalculiX CI job will go red on your PR, and should.** The gate fails when a recorded miss passes or moves by over 1 point.
  Tell ADV/CCX when the solver is final: we update `recorded-misses.json` and the results page in the same PR, with the reason.
- Step 1.4 is done when all 70 are within 3 %. The repair alone does not reach that.

## 7. Order and neighbours

1. PR 117 (this comparison), then PR 122 (the option, off), then your PR (the default). Each waits for the owner's yes.
2. **PR 124 (your trunnion tube mesh)** re-freezes the same E1 to E6 values. Settle it first, or they are frozen twice.
3. **PR 125 (ADV/VER)** fixes the closed-end thrust in `extpressure-fe.js` that ADV/CCX also measured (3.0 % and 2.0 % too high on
   mesh levels 0 and 1). Nothing to do for it here.
4. **ADV/JNC** waits for your PR before its junction work.
5. Tabs whose numbers will change: nozzle and vessel, lug, shoe, trunnion, branch, bare pipe, external pressure and the
   modeller's shell. Saved results from before the change will not match a rerun.
