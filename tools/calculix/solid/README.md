# The solids nobody had run (24 Dec 2026)

```
node tools/calculix/solid/more.mjs     # pads, torsion, the whole toe, the tube's side, hollow nozzles: 38 solids, about an hour with --jobs 2
node tools/calculix/solid/more.mjs --app --write     # after a change to the app: its side again, the solids as they are, about 15 minutes
node tools/calculix/solid/thick.mjs     # branches and trunnions as thick as the pipe (26 Dec 2026): 12 solids, about 15 minutes with --jobs 2
node tools/calculix/solid/lugs.mjs     # rectangular lugs: 6 solids, about 10 minutes
node tools/calculix/solid/lugs-weld.mjs     # the same with a fillet weld all round (25 Dec 2026): 15 solids, about 25 minutes with --jobs 3
node tools/calculix/solid/lugs-pad.mjs     # lugs on a pad, with their weld (26 Dec 2026): 10 solids, about 45 minutes with --jobs 2 (docs/FATIGUE.md, section 12)
node tools/calculix/solid/settle.mjs --write     # no solids: the app's own three meshes of every joint above, and what the 2 % swing lets pass (docs/MESH-SWINGS.md), about 25 minutes
node tools/calculix/solid/pad-edge.mjs     # a pad's edge, and a nozzle without a pad, against WRC 537 and its tab's FE (26 Dec 2026): 39 solids, about 75 minutes with --jobs 2 (section 7)
node tools/calculix/solid/pad-edge-mixes.mjs     # what its record says of thousands of mixes of the loads: no solids, under a minute
node tools/calculix/solid/shoe-plates.mjs     # pipe shoes with one plate (25 Dec 2026): 11 solids, about 35 minutes with --jobs 2
node tools/calculix/solid/shoes-crossed.mjs     # shoes whose plates cross or meet (26 Dec 2026): 8 solids of tetrahedra, needs Python with gmsh, about 45 minutes with --jobs 2
```

CalculiX 2.21, 20-node bricks. Neither is part of the gate or of CI, and nothing in the app was changed for them. `--write` writes `more.json`,
`lugs.json`, `lugs-weld.json` and `shoe-plates.json` here. They show nothing on the page. `../README.md` has the solids that judge the gate (`run.mjs`) and the first set of sizes (`sizes.mjs`).

**What is compared.** The largest stress range across the weld's toe as the fatigue screen takes it (`toeRange`: the hot spot carried from 0.4 and 1.0 of the
wall, the principal stress within 60 degrees of the perpendicular), per unit load, on the outside. FA pulls the attachment, ML bends it along the pipe, MC across, MT twists it.
The solids are read at every column of the mesh round the toe; the app at the four axis points, which was all its screens read.
Welds have a leg of half the pipe's wall, and the attachment half the pipe's wall, where not said. Sizes are mean radius over the whole wall (Rm/T), d/D, and the pad's share of the whole wall.

**Settled.** 10 of the 34 sizes are solved again on a finer mesh. All stay within 3 % but for one recorded miss: branch 10, 0.75 with a pad, ML, the largest range round the toe, -9.2 %. The
stresses there settle within 1 %; the range does not, because at 22.5 degrees the principal stress in use crosses the 60 degree limit and the range goes from one
principal stress to the other (6.65 to 5.08 MPa with stresses that hardly change). That jump is in the rule, not in the solid.

## 1. The branch's own side of the weld is the higher one

The Branch tab's fatigue screen read the run only (the rigid weld's run) when this was found. Since later the same day the Branch and Trunnion tabs' screens read both sides,
the whole way round: `more.json` has that as `round` and `tube`, and docs/FATIGUE.md section 9 has the table before and after. The tables below are the old reading. In the solids the toe on the branch, a leg up, has the higher range in every size and
under every load: 1.2 to 2.6 times the run's without a pad, 1.7 to 5.4 times with one. Against what the screen reads it is 1.3 to 3.4 times without a pad
and 1.8 to 6.7 times with one. **So the screen can give a range several times too low, the unsafe side.** All these branches have half the run's wall.
The app's own shells say the same where they read both sides (the stress index C, `branch-fe.js`): at 10, 0.55, half the wall, out of plane, 92 MPa on the branch and 43 on the run, and
about equal at 51 and 50 when the branch is as thick as the run. With a pad the difference is larger: the branch then has half the run's wall but stands on run and pad together.

On a trunnion the tube's side is higher too: 1.1 to 2.6 times the pipe's under FA, ML and MC, and 1.6 to 3.8 under MT. The Trunnion tab read the pipe's side.

## 2. Branches, the rigid weld's run at the run's axis points (what the screen read)

Left: the app over the solid's largest on the run (under 1 is the unsafe side). Right: the solid's branch side over its run side.

| Rm/T, d/D, pad | FA | ML | MC | MT | FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| 5, 0.55, 0.33 | 1.10 | 1.35 | 1.22 | 0.76 | 2.91 | 5.43 | 2.90 | 2.50 |
| 10, 0.35, 0.33 | 1.23 | 1.28 | 1.16 | 0.82 | 2.75 | 4.42 | 2.81 | 3.64 |
| 10, 0.55, 0.33 | 1.04 | 1.21 | 1.04 | 0.90 | 3.10 | 4.95 | 3.06 | 2.63 |
| 10, 0.55, 0.5 | 1.13 | 0.70 | 0.80 | 0.90 | 4.83 | 4.70 | 3.44 | 3.45 |
| 10, 0.75, 0.33 | 0.88 | 1.05 | 0.94 | 0.93 | 3.28 | 4.85 | 3.21 | 1.65 |
| 20, 0.55, 0.33 | 0.86 | 0.85 | 0.89 | 0.47 | 3.32 | 4.36 | 3.41 | 2.63 |

| Rm/T, d/D, no pad | FA | ML | MC | MT | FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| 10, 0.35 | 1.30 | 1.14 | 1.21 | 0.78 | 1.73 | 2.26 | 1.76 | 2.57 |
| 10, 0.55 | 1.12 | 1.05 | 1.13 | 0.82 | 2.04 | 2.34 | 1.97 | 1.85 |
| 10, 0.75 | 0.87 | 1.03 | 0.97 | 0.76 | 2.20 | 2.53 | 2.06 | 1.23 |
| 20, 0.55 | 1.07 | 0.93 | 1.05 | 0.63 | 2.26 | 2.32 | 2.26 | 2.13 |

Torsion reads 7 to 53 % low in every size.

## 3. Trunnions, the tab's main run (no weld)

Left: the app over the solid's largest on the pipe. "none": the toe cannot be read there. Right: the solid's tube side over its pipe side.

| Rm/T, d/D, pad | FA | ML | MC | MT | FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| 5, 0.55, 0.33 | 1.48 | 1.31 | 1.40 | 0.67 | 1.95 | 2.59 | 1.56 | 2.92 |
| 10, 0.35, 0.33 | 1.27 | 1.23 | 1.23 | 0.75 | 1.57 | 2.01 | 1.40 | 3.21 |
| 10, 0.55, 0.33 | 1.29 | 1.13 | 1.26 | 0.66 | 1.55 | 1.85 | 1.38 | 2.84 |
| 10, 0.55, 0.5 | 1.32 | 1.10 | 1.26 | 0.71 | 1.71 | 2.16 | 1.54 | 3.81 |
| 10, 0.75, 0.33 | none | none | none | none | 1.61 | 1.75 | 1.44 | 2.46 |
| 20, 0.55, 0.33 | 1.15 | 0.93 | 1.15 | 0.81 | 1.31 | 1.42 | 1.30 | 3.18 |

| Rm/T, d/D, no pad | FA | ML | MC | MT | FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| 10, 0.35 | 1.23 | 1.27 | 1.21 | 0.77 | 1.26 | 1.50 | 1.08 | 2.43 |
| 10, 0.55 | 1.27 | 1.17 | 1.22 | 0.61 | 1.34 | 1.43 | 1.14 | 1.87 |
| 10, 0.75 | 1.36 | 1.13 | 1.27 | 0.51 | 1.53 | 1.38 | 1.26 | 1.55 |
| 20, 0.55 | 1.10 | 1.01 | 1.11 | 0.70 | 1.11 | 1.20 | 1.11 | 1.90 |

FA and MC read high, ML from 7 % low to 31 % high, torsion 19 to 49 % low.

## 4. Hollow nozzles, the WRC 537 tab's shell with its stiff plate

Left: the app's edge points over the solid's largest on the shell. Right: the solid's nozzle side over its shell side. The last number is the nozzle's wall over the shell's.

| Rm/T, d/D, wall | FA | ML | MC | MT | FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| 10, 0.35, 0.5 | 2.20 | 1.79 | 1.77 | 0.88 | 1.73 | 2.26 | 1.76 | 2.57 |
| 10, 0.35, 1 | 1.81 | 1.54 | 1.55 | 0.91 | 0.75 | 0.92 | 0.77 | 1.69 |
| 20, 0.35, 0.5 | 1.84 | 1.31 | 1.69 | 0.78 | 2.01 | 2.13 | 2.04 | 2.42 |
| 20, 0.35, 1 | 1.41 | 1.14 | 1.37 | 0.74 | 0.75 | 0.83 | 0.77 | 1.37 |
| 20, 0.5, 0.5 | 1.76 | 1.06 | 1.72 | 0.64 | 2.22 | 2.28 | 2.22 | 2.18 |
| 20, 0.5, 1 | 1.32 | 0.92 | 1.36 | 0.61 | 0.82 | 0.91 | 0.83 | 1.26 |
| 40, 0.35, 0.5 | 1.66 | 0.90 | 1.63 | 0.47 | 2.39 | 2.30 | 2.42 | 2.04 |
| 40, 0.35, 1 | 1.20 | 0.77 | 1.26 | 0.43 | 0.78 | 0.83 | 0.80 | 1.05 |
| 40, 0.5, 0.5 | 1.59 | 0.64 | 1.63 | 0.38 | 2.57 | 2.41 | 2.59 | 1.97 |
| 40, 0.5, 1 | 1.12 | 0.54 | 1.22 | 0.36 | 0.83 | 0.89 | 0.84 | 1.03 |

FA and MC read 12 to 120 % high, because the plate is stiffer than the hole a nozzle leaves. ML reads low once d/D times the root of 2 Rm/T is large: up to 46 % low. Torsion reads 9 to 64 % low. A nozzle of half the shell's wall
has 1.7 to 2.6 times the shell's range on its own side; one as thick as the shell mostly has less than the shell.
Solved with its own wall and weld instead (`round` and `tube` in `more.json`), the app reads 2 to 59 % high under FA, ML and MC and 1 % low to 16 % high under MT: docs/FATIGUE.md, section 10.

## 5. Rectangular lugs, the WRC 537 tab's lug

A block welded over its whole footprint, no weld bead. Left: the app over the solid at the same two points, the middles of the sides. Right: the app over the solid's largest anywhere along the sides.

| Rm/T, half width, half length (÷ Rm) | FA | ML | MC | MT | FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| 10, 0.1, 0.25 | 1.10 | 1.02 | 0.83 | 0.46 | 1.02 | 1.02 | 0.83 | 0.23 |
| 20, 0.1, 0.25 | 1.14 | 0.87 | 0.93 | 0.53 | 0.90 | 0.81 | 0.82 | 0.23 |
| 20, 0.25, 0.1 | 0.94 | 0.89 | 0.93 | 0.55 | 0.91 | 0.88 | 0.91 | 0.25 |
| 20, 0.2, 0.2 | 1.05 | 0.96 | 0.97 | 0.67 | 0.89 | 0.77 | 0.85 | 0.41 |

The app reads the middles only. Under torsion the solid's largest is towards a corner, so the app reads 59 to 77 % low; at the middles themselves it is 33 to 54 % low.
Under the other loads it is 2 to 23 % off the largest, mostly low.

**With a fillet weld all round** (`lug-weld.mjs`, 13 sizes; the block's corners have a radius of 0.2 of the wall, so the toe is a rectangle with round corners), against the app's plate with its weld: the table is in docs/FATIGUE.md, section 12.
Higher side, app over solid: 1.00 to 1.54 under FA, ML and MC, 1.16 to 1.89 under MT. The lug's own side under MT is 0.66 to 0.84 on 4 of the 6 blocks more than 2 walls thick.
Two sizes solved again on a finer mesh move by 2.4 % at most.

## 6. Pipe shoes with one plate

`shoe-plates.mjs` (numbers in `shoe-plates.json`; `--app` runs only the app's side again): 5 webs and 4 gussets with a fillet weld all round, built by `lug-weld.mjs` as a thin block, against
the Pipe shoe tab's shells. Without a weld (`line` in the file) the higher side reads from 33 % low to 4 % high (docs/FATIGUE.md, section 13); solved with its weld (`app`, since 26 Dec 2026) 1 to 42 % high (section 14). In the solids the plate's side has 0.5 to 8.9 times the pipe's stress.

`shoes-crossed.mjs` (`shoes-crossed.json`) has a web and a gusset that cross, a web with a gusset on each end, and a box, as quarters meshed with Gmsh by `shoe-tets.py`. Beside an inside corner where a plate ends on another one the solid has up to 2.8 times the highest stress the app reads, and the app does not read that corner. Table: docs/FATIGUE.md, section 14.

## 7. A pad's edge: WRC 537, the tab's FE and the solid (26 Dec 2026)

Asked by the review of the WRC 537 tab: on its case 1A (shell 1219 x 16 mm with 3 mm corrosion, nozzle 219.1 x 8.18 on a pad 380 x 10, 1.5 MPa, S 138) WRC 537 passes at the pad's edge at 0.89 and the
shell FE fails at 1.21. Without pressure the FE reads 1.60 times WRC 537. The solid has the nozzle, its opening, the pad and both fillet welds. Its stress is the membrane and bending of the wall under the toe
of the pad's weld, so it is the same quantity as WRC 537's and the FE's, not a hot spot. Stresses are Tresca's intensity, the highest of the points A to D.

**Case 1A at the pad's edge, all six loads, MPa.** With 1.5 MPa inside, WRC 537 and the FE add p·Rm/T to the shell, as the tab does; the solid has its own pressure stress.

| | WRC 537 | the tab's FE | solid |
|---|---|---|---|
| loads alone | 113.9 | 177.9 | 113.8 |
| with the pressure as p·Rm/T | 183.4 | 247.1 | 183.2 |
| with the pressure's real stress there | not in the method | not in the method | 227.3 |

The FE here is on a shell of 4000 mm with the nozzle in the middle; on the case's own 6000 mm it reads 181.7 and 251.0.

**Where the 1.60 comes from.** All six loads, everything over the solid with the real nozzle and pad:

| Size | rigid bar welded on | rigid plug through the wall | the tab's FE | WRC 537 | pad joined at its two edges only |
|---|---|---|---|---|---|
| 1A | 1.28 | 1.56 | 1.56 | 1.00 | 0.99 |
| 273 no pad | 1.14 | 1.47 | 1.42 | 0.92 |  |
| pad 30 0.42 | 1.45 | 1.78 | 1.78 | 1.37 | 0.98 |
| pad 100 0.28 | 1.51 | 1.84 | 1.74 | 1.09 | 0.97 |

- **The FE solves its own model rightly.** A solid with the same rigid plug through the whole wall reads what the FE reads: P, MC and ML within 7 %, all six within 5 %.
- **The plug is the cause.** A real pad and nozzle bend, and so does the shell under them. Both ease the stress at the edge, most for P and MC.
- **WRC 537's curves are lower than any rigid attachment gives,** and end close to a real nozzle and pad. That is how they fall, not a proof that the curves are right for a pad.
- **Adding the loads changes little:** the FE over WRC 537 is 1.57 for MC alone and 1.60 for all six on case 1A.

**Every size,** over the solid; the six loads are case 1A's, with moments in proportion to the nozzle. Under 1 is the unsafe side.

| Size | Rm/T | Edge's diameter ÷ shell's | WRC 537: P | MC | ML | all six | FE: P | MC | ML | all six | Pressure's stress at the edge ÷ p·Rm/T | WRC 537 at the nozzle on the pad, all six |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1A | 46 | 0.32 | 1.40 | 0.95 | 0.94 | 1.00 | 2.08 | 1.47 | 0.83 | 1.56 | 1.63 | 0.90 |
| 273 no pad | 46 | 0.23 | 1.03 | 0.92 | 1.08 | 0.92 | 1.43 | 1.40 | 1.10 | 1.42 | 3.15 |  |
| pad 15 0.28 | 15 | 0.32 | 1.51 | 1.10 | 1.44 | 1.15 | 2.05 | 1.49 | 1.48 | 1.60 | 1.37 | 1.19 |
| pad 30 0.15 | 30 | 0.17 | 1.34 | 0.99 | 1.27 | 1.06 | 1.70 | 1.37 | 1.39 | 1.46 | 1.33 | 1.14 |
| pad 30 0.28 | 30 | 0.32 | 1.49 | 1.02 | 1.27 | 1.07 | 2.05 | 1.45 | 1.05 | 1.55 | 1.52 | 0.96 |
| pad 30 0.42 | 30 | 0.48 | 2.36 | 1.29 | 1.06 | 1.37 | 2.85 | 1.67 | 0.69 | 1.78 | 1.88 | 0.93 |
| pad 46 0.15 | 46 | 0.17 | 1.25 | 0.91 | 1.20 | 0.97 | 1.67 | 1.33 | 1.31 | 1.42 | 1.33 | 1.05 |
| pad 46 0.42 | 46 | 0.48 | 3.08 | 1.39 | 0.75 | 1.48 | 3.39 | 1.79 | 0.53 | 1.91 | 2.04 | 0.88 |
| pad 75 0.28 | 75 | 0.32 | 1.54 | 1.00 | 0.78 | 1.05 | 2.31 | 1.57 | 0.60 | 1.66 | 1.82 | 0.83 |
| pad 100 0.15 | 100 | 0.17 | 1.09 | 0.82 | 1.07 | 0.86 | 1.68 | 1.33 | 1.06 | 1.41 | 1.45 | 0.86 |
| pad 100 0.28 | 100 | 0.32 | 1.71 | 1.04 | 0.70 | 1.09 | 2.56 | 1.65 | 0.49 | 1.74 | 1.94 | 0.79 |
| pad 46 0.28 narrow | 46 | 0.32 | 1.14 | 0.93 | 1.00 | 0.95 | 1.69 | 1.43 | 0.86 | 1.47 | 1.67 | 0.86 |
| pad 46 0.28 wide | 46 | 0.32 | 1.68 | 0.97 | 0.92 | 1.06 | 2.50 | 1.50 | 0.80 | 1.65 | 1.64 | 0.95 |
| pad 46 0.28 thin | 46 | 0.32 | 1.68 | 1.03 | 0.81 | 1.10 | 2.50 | 1.58 | 0.70 | 1.71 | 1.59 | 0.96 |
| pad 46 0.28 thick | 46 | 0.32 | 1.20 | 0.91 | 1.17 | 0.94 | 1.78 | 1.41 | 1.02 | 1.47 | 1.67 | 0.82 |
| nozzle 15 0.28 | 15 | 0.32 | 1.29 | 1.12 | 1.37 | 1.12 | 1.76 | 1.52 | 1.41 | 1.56 | 2.20 |  |
| nozzle 30 0.15 | 30 | 0.17 | 1.30 | 1.05 | 1.23 | 1.06 | 1.66 | 1.45 | 1.35 | 1.47 | 2.14 |  |
| nozzle 30 0.28 | 30 | 0.32 | 1.13 | 1.04 | 1.36 | 1.03 | 1.55 | 1.48 | 1.12 | 1.49 | 3.37 |  |
| nozzle 30 0.42 | 30 | 0.48 | 1.19 | 1.14 | 1.29 | 1.13 | 1.44 | 1.47 | 0.84 | 1.47 | 4.60 |  |
| nozzle 46 0.42 | 46 | 0.48 | 1.22 | 1.10 | 0.99 | 1.09 | 1.35 | 1.41 | 0.69 | 1.41 | 5.85 |  |
| nozzle 75 0.28 | 75 | 0.32 | 0.91 | 0.89 | 0.92 | 0.88 | 1.36 | 1.40 | 0.71 | 1.40 | 5.64 |  |
| nozzle 100 0.28 | 100 | 0.32 | 0.87 | 0.86 | 0.83 | 0.85 | 1.31 | 1.36 | 0.58 | 1.36 | 6.52 |  |
| nozzle 46 0.28 thin | 46 | 0.32 | 1.10 | 1.12 | 0.78 | 1.02 | 1.64 | 1.72 | 0.68 | 1.58 | 5.21 |  |
| nozzle 46 0.28 thick | 46 | 0.32 | 0.84 | 0.85 | 1.08 | 0.84 | 1.26 | 1.31 | 0.94 | 1.31 | 3.45 |  |

- **The FE is not an upper bound.** It is 31 to 91 % high for the six loads together, but under ML alone it is as much as 51 % low once the attachment is large and the shell thin, with a pad and without.
- **WRC 537** is 14 % low to 48 % high at a pad's edge for the six loads and 16 % low to 13 % high at a nozzle without a pad. It gets lower as the shell gets thinner. ML at a pad's edge is 30 % low at Rm/T 100.
- **Neither has the pressure's own stress at the edge.** It is 1.3 to 2.0 times p·Rm/T at a pad's edge and 2.1 to 6.5 times beside an opening without a pad (which the pressure design has to reinforce).

**Which limit.** For a section near a nozzle under an external load or pressure, Table 5.6 of VIII-2 has the membrane part as PL (1.5·S) and the bending as Q (with PL, 3·S). `docs/STRESS-CATEGORIES.md` has the row, its
use at a pad's edge by analogy, and that its name was not checked against the printed table. The app holds PL and bending of a sustained load together to 1.5·S: its own, stricter rule. Case 1A by the table's rule: the
FE 247.1 of 414, WRC 537 183.4 of 414, the solid with its real pressure stress 227.3 of 414, and the solid's membrane part 80.7 of 207.

**What a pass by WRC 537 is worth** (`pad-edge-mixes.mjs`; 2000 mixes of the six loads on each size, each with three pressures). The loads are scaled until WRC 537, bending counted, reads exactly 1.5·S. Then, on all 14 pads:

- the solid's whole stress, its real pressure stress in it, was at most 1.87 times 1.5·S: under the table's 2 in every mix;
- the solid's membrane part was within 1.5·S in more than 95 % of the mixes on every one. The most was 1.12 times it for pads up to a third of the shell's diameter with Rm/T up to 50, and 1.43 beyond (Rm/T 75 and
  100, or a pad of half the shell's diameter), where ML governs. Without pressure a ratio of 0.70 or less by WRC 537 covers the worst of them;
- against the app's stricter rule the solid was over in part of the mixes on every size: WRC 537 at 1.00 was up to 1.63 times 1.5·S without any pressure.

**And with the ASME limits, which the tab has at a pad's edge since 28 Dec 2026** (`docs/STRESS-CATEGORIES.md`, section 3). The same mixes, scaled until the method only just passes them: membrane to 1.5·S and the whole to 3·S. The solid,
its real pressure stress included, is then over one of the two in this share of the mixes, and by at most this factor (the three pressures together):

| Pad | WRC 537: share over | most | the FE: share over | most |
|---|---|---|---|---|
| 1A | 20 to 27 % | 1.87 | 7 to 11 % | 1.36 |
| pad 15 0.28 | 2 to 4 % | 1.28 | 1 % | 1.06 |
| pad 30 0.15 | 3 to 9 % | 1.21 | 0 % | 1.02 |
| pad 30 0.28 | 6 to 14 % | 1.45 | 6 to 9 % | 1.23 |
| pad 30 0.42 | 7 to 8 % | 1.58 | 5 to 7 % | 1.51 |
| pad 46 0.15 | 12 to 22 % | 1.37 | 1 to 3 % | 1.08 |
| pad 46 0.42 | 8 to 11 % | 2.29 | 5 to 7 % | 1.78 |
| pad 75 0.28 | 22 to 30 % | 2.02 | 8 to 11 % | 1.60 |
| pad 100 0.15 | 34 to 48 % | 1.53 | 7 to 12 % | 1.21 |
| pad 100 0.28 | 20 to 27 % | 2.07 | 7 to 9 % | 1.72 |
| pad 46 0.28 narrow | 34 to 38 % | 1.73 | 8 to 12 % | 1.27 |
| pad 46 0.28 wide | 15 to 18 % | 1.73 | 7 to 10 % | 1.43 |
| pad 46 0.28 thin | 14 to 17 % | 1.77 | 5 to 8 % | 1.59 |
| pad 46 0.28 thick | 28 to 32 % | 1.66 | 11 to 15 % | 1.19 |

- So a pass by WRC 537 close to these limits is not proof: the solid was over one of them in up to 48 % of the mixes and by up to 2.3 times. For pads up to a third of the shell's diameter with Rm/T up to 50 the most is 1.87 times, and 95 % of the
  mixes stay within 1.27 times. It is the membrane part, mostly under ML, that WRC 537 reads low. The FE is over less often, up to 15 % of the mixes, but by up to 1.8 times, for the same reason.
- Case 1A itself is well inside: sustained 0.55 and occasional 0.85 of the limits by the solid.

**Settled:** four sizes solved again on a finer mesh move by 0.7 % or less under every load and the pressure. The far shell carries p·ri/T within 2 %.

**Not covered.** A pad free of the shell between its edges, without contact, gives the same at the pad's edge (1 to 3 % less) but 1.75 to 1.83 times the bonded stress in the pad's own plate beside the nozzle's weld: a real pad
is between the two, and WRC 537's figure at the nozzle, for shell and pad as one wall, is up to 21 % under the bonded one. The nozzle's own wall, spheres, rectangular pads and a nozzle near a shell's end are not in it.

## 8. Why torsion reads low everywhere

Mostly for two reasons. Between the axis points the range is higher: 1.0 to 2.7 times the axis points' in the welded solids. And at the axis points themselves the shells
read low too, by less.

## Limits

One Poisson's ratio (0.3), one pipe length, one leg, straight welds with a sharp toe. A branch or trunnion of the pipe's own wall is in `thick.json` (table: docs/FATIGUE.md, section 11). The hot spot on the tube is taken over the tube's own wall, 0.4 and 1.0 of it from the toe.
