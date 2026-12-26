# The solids nobody had run (24 Dec 2026)

```
node tools/calculix/solid/more.mjs     # pads, torsion, the whole toe, the tube's side, hollow nozzles: 38 solids, about an hour with --jobs 2
node tools/calculix/solid/more.mjs --app --write     # after a change to the app: its side again, the solids as they are, about 15 minutes
node tools/calculix/solid/thick.mjs     # branches and trunnions as thick as the pipe (26 Dec 2026): 12 solids, about 15 minutes with --jobs 2
node tools/calculix/solid/lugs.mjs     # rectangular lugs: 6 solids, about 10 minutes
node tools/calculix/solid/lugs-weld.mjs     # the same with a fillet weld all round (25 Dec 2026): 15 solids, about 25 minutes with --jobs 3
node tools/calculix/solid/lugs-pad.mjs     # lugs on a pad, with their weld (26 Dec 2026): 10 solids, about 45 minutes with --jobs 2 (docs/FATIGUE.md, section 12)
node tools/calculix/solid/settle.mjs --write     # no solids: the app's own three meshes of every joint above, and what the 2 % swing lets pass (docs/MESH-SWINGS.md), about 25 minutes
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

## 7. Why torsion reads low everywhere

Mostly for two reasons. Between the axis points the range is higher: 1.0 to 2.7 times the axis points' in the welded solids. And at the axis points themselves the shells
read low too, by less.

## Limits

One Poisson's ratio (0.3), one pipe length, one leg, straight welds with a sharp toe. A branch or trunnion of the pipe's own wall is in `thick.json` (table: docs/FATIGUE.md, section 11). The hot spot on the tube is taken over the tube's own wall, 0.4 and 1.0 of it from the toe.
