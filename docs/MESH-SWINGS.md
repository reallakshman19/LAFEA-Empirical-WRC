# Small swings between meshes (2026-12-25, ADV/FEA-69)

Every FE number of the app is judged on three meshes (docs/HANDOVER.md 3.3zz21, `src/core/mesh-convergence/verdict.js`). A number that goes up and
down between them never passed, however little it moved. On 2026-12-25 the owner decided that a swing of up to 2 % may pass.

## 1. The rule

- **A swing passes** when the lowest and the highest of the meshes are within 2 % of each other (`SWING_LIMIT`), as a share of the finest, or within the
  quantity's own limit where that is less: 1 % for a displacement or temperature.
- It has no trend, so it gets no extrapolated value and no estimated error, and the page says so: "Settled to a small swing".
- **Read at a sharp corner** a number still never passes.
- **A drift is not a swing.** A number that moves one way on every mesh, by steps that do not shrink, gets no pass even when it moves by less than 2 % in all:
  three meshes do not say where it stops. 55 of the 392 readings below miss for that.
- The limits, the estimated error (GCI, factor 1.25), the trends and the core's own study are as they were. No number changes: only which of them pass.

**What a pass means after this.** A stress that may still move by 2 % moves a fatigue life by about 6 %, since the life goes with the cube of the stress.

## 2. Beside a weld, against the solid models

43 joints have a solid model (`tools/calculix/solid/`): 10 branches, 10 trunnions, 10 nozzles and 13 lugs, each under a pull (FA), bending along (ML) and round (MC),
and torsion (MT). A reading is one place of one joint under one load. `node tools/calculix/solid/settle.mjs` solves them; `settle.json` has all three meshes of each.

| Readings that pass | Before | Now | of |
|---|---|---|---|
| Branches | 58 | 71 | 104 |
| Trunnions | 46 | 62 | 104 |
| Nozzles | 61 | 69 | 80 |
| Lugs | 79 | 94 | 104 |
| **All** | **244** | **296** | **392** |

The fatigue screens give cycles only where every place of a joint passes. That is so for 71 of 172 joints and loads before and 102 now. **The 31 that are new read
1.09 to 1.59 times the solid's highest stress, none below it.** Torsion stays held where the screens hold it (branches, trunnions, nozzles, and lugs over 2 walls thick), whatever the meshes say.

Of the 52 readings that newly pass, four are below the solid on their own side, by 4 to 7 %, all on the run's side of a branch. On each of those the branch's side
is the higher one, and there the app reads above the solid.

Each reading: the load, the place, how far it swings in all, and in brackets the app's stress over the solid's (none exists for the pad's edge). "Whole joint": every place
now passes, with the higher side's app over solid.

| Joint: Rm/T, d/D (lug: half width, half length ÷ Rm) | Newly passes | Whole joint |
|---|---|---|
| branch 5 0.55 pad 0.33 | ML tube 0.43 % (1.39), MT tube 0.86 % (1.11) | – |
| branch 10 0.35 pad 0.33 | MC round 0.23 % (1.03) | – |
| branch 10 0.55 pad 0.5 | FA pad edge 1.20 % | FA 1.47 |
| branch 10 0.75 pad 0.33 | MT round 1.34 % (1.03), MT tube 0.21 % (1.44) | MT 1.44 |
| branch 20 0.55 pad 0.33 | FA round 1.97 % (0.95), MC round 1.15 % (0.96) | – |
| trunnion 10 0.35 pad 0.33 | MT pad edge 0.16 % | – |
| trunnion 10 0.55 pad 0.33 | FA pad edge 0.89 % | FA 1.42 |
| trunnion 10 0.55 pad 0.5 | FA tube 0.90 % (1.39), ML tube 0.10 % (1.25) | FA 1.39, ML 1.25 |
| trunnion 10 0.75 pad 0.33 | MC tube 0.65 % (1.35), MT round 0.39 % (1.11), MT pad edge 0.07 % | MC 1.35 |
| trunnion 20 0.55 pad 0.33 | FA tube 1.22 % (1.31), MT round 1.46 % (1.08) | MT 1.14 |
| branch 10 0.35 | FA round 0.47 % (1.16), FA tube 0.27 % (1.59) | FA 1.59 |
| branch 10 0.75 | FA round 0.83 % (0.94), MC round 0.30 % (0.93) | FA 1.29 |
| branch 20 0.55 | FA round 1.63 % (1.05) | – |
| trunnion 10 0.35 | FA round 0.37 % (1.10), FA tube 0.22 % (1.58) | FA 1.58 |
| trunnion 10 0.55 | FA tube 0.20 % (1.47), ML tube 0.04 % (1.33) | FA 1.47 |
| trunnion 10 0.75 | MC tube 0.07 % (1.35) | – |
| trunnion 20 0.55 | FA tube 1.53 % (1.34), MT tube 0.15 % (1.02) | – |
| nozzle 10 0.35 wall 0.5 | FA round 0.47 % (1.16), FA tube 0.27 % (1.59) | FA 1.59 |
| nozzle 10 0.35 wall 1 | MT round 0.61 % (1.31) | MT 1.14 |
| nozzle 20 0.35 wall 0.5 | MT tube 0.54 % (1.10) | MT 1.10 |
| nozzle 20 0.35 wall 1 | FA tube 0.51 % (1.28), MT tube 0.55 % (1.16) | FA 1.15, MT 1.16 |
| nozzle 40 0.5 wall 0.5 | FA round 0.93 % (1.07), MC round 0.65 % (1.05) | FA 1.16, MC 1.12 |
| lug 5 0.1 0.25 leg 0.5 | FA lug 0.62 % (1.38) | FA 1.32 |
| lug 10 0.1 0.25 leg 0.5 | FA pipe 0.71 % (1.40), ML pipe 0.15 % (1.19), MC lug 0.40 % (1.13) | FA 1.40, ML 1.19 |
| lug 10 0.2 0.2 leg 0.5 | MC lug 0.12 % (1.12) | – |
| lug 10 0.05 0.25 leg 0.5 | ML pipe 0.43 % (1.13), MC lug 0.02 % (1.13) | ML 1.09, MC 1.13 |
| lug 10 0.05 0.5 leg 0.5 | MC lug 0.00 % (1.16) | MC 1.16 |
| lug 20 0.1 0.25 leg 0.5 | ML pipe 0.20 % (1.46), MC pipe 0.18 % (1.22) | ML 1.46, MC 1.22 |
| lug 20 0.2 0.2 leg 0.5 | ML pipe 0.40 % (1.54) | ML 1.54 |
| lug 20 0.05 0.25 leg 0.5 | ML pipe 0.19 % (1.27), MC lug 0.20 % (1.11) | ML 1.27, MC 1.09 |
| lug 40 0.2 0.2 leg 0.5 | ML pipe 0.65 % (1.52), MC pipe 0.35 % (1.40) | ML 1.52, MC 1.40 |

Counted again for this table, 25 of the 40 nozzle readings of FATIGUE.md section 11 passed at every place before this change, not 31 as it said; it is corrected there.

## 3. The tabs' own examples

Each tab as it opens, and the WRC 537 tab's examples; "numbers" are those the convergence table judges, with the fatigue screens' ranges. Counted with the cross-check at its true place along the
shell (ADV/FEA-68) and the shoe's plates read (ADV/FEA-70). Before the first of those, the same rule passed 13 of 14 on L1, 12 on N1 and 13 on N2: their stresses moved with their place, and so did
how they settle. "Without the swing" is the old rule on today's stresses.

| Tab, example | Numbers | Pass without the swing | Pass now |
|---|---|---|---|
| Pipe shoe | 39, 6 of them the plates' | 21 | 24 |
| Pipe trunnion, with the rigid weld's ranges for each load alone | 24 | 5 | 10 |
| Branch, with the rigid weld's ranges for each moment alone | 18 | 8 | 9 |
| WRC 537, lug 200 by 100, by itself | 14 | 10 | 13 |
| WRC 537, the same as L1 of the example vessel | 14 | 8 | 10 |
| WRC 537, N1 and N2 of the example vessel | 13 each | 13, 12 | the same |
| WRC 537, reference case with Rm/T 5 | 13 | 7 | 11 |
| WRC 537: the CAESAR II case, the 36-inch nozzle, the 10-inch trunnion | 13 each | 12, 13, 11 | the same |
| Skirt, bare pipe, external pressure | 11, 6, 1 | 4, 1, 0 | the same |

External pressure was counted at its start of then, without a mill tolerance. From 2026-12-27 it opens with 12.5 %, and its one number passes (EXTERNAL-PRESSURE.md).

What newly passes, MPa on the three meshes (the second is shown), and what there is to compare it with. None of these cases has a solid model of its own.

| Number | Meshes | Swing | Beside it |
|---|---|---|---|
| Shoe, sustained: highest membrane at a toe | 23.143 / 23.157 / 23.097 | 0.26 % | |
| Shoe, occasional: highest membrane at a toe | 30.838 / 30.871 / 30.814 | 0.18 % | |
| Shoe, occasional: highest membrane + bending at a toe | 71.738 / 71.795 / 71.578 | 0.30 % | |
| Trunnion: stress intensity at Al | 6.798 / 6.797 / 6.863 | 0.96 % | |
| Trunnion: stress intensity at Bl | 3.992 / 3.979 / 3.997 | 0.47 % | |
| Trunnion, range on its own side: 1 kN pull | 0.4906 / 0.4897 / 0.4923 | 0.53 % | the 10 solid trunnions of section 2: that side reads 1.31 to 1.58 of the solid where it newly passes |
| Trunnion, the same: 1 kN·m along | 9.172 / 9.185 / 9.152 | 0.36 % | 1.25 to 1.33 |
| Trunnion, the same: 1 kN·m round | 9.007 / 8.983 / 8.990 | 0.26 % | 1.35 |
| Branch, with its pad: range of the rigid weld, 1 kN·m of torsion | 39.060 / 39.054 / 39.084 | 0.08 % | the screen gives torsion on a branch no pass all the same |
| Lug 200 by 100: highest of the 8 points, at Au | 107.71 / 107.79 / 107.77 | 0.07 % | WRC 537: 153.4 |
| Lug 200 by 100: at Bu | 95.26 / 95.36 / 95.34 | 0.10 % | WRC 537: 107.8 |
| L1 of the vessel: highest, at Au | 108.66 / 108.78 / 108.71 | 0.11 % | WRC 537: 153.4 |
| Rm/T 5: highest of the 8 points, at Bu | 82.21 / 82.80 / 82.75 | 0.72 % | WRC 537: 66.3 |
| Rm/T 5: at Au | 76.73 / 77.31 / 77.27 | 0.75 % | WRC 537: 72.7 |
| Rm/T 5: at Al | 67.37 / 67.58 / 67.45 | 0.31 % | WRC 537: 66.2 |

On the shoe's mesh table (HANDOVER 3.3zz5) five of the 24 hot spots newly pass, swinging by 0.3 to 1.5 %: W pad edge inside along, WC shoe inside around, and WC pad edge
outside along, outside around and inside along. One that swings by 5.4 %, WL shoe outside along, does not.

**Two meshings of one joint can now get different verdicts.** On the whole-shell model of the trunnion tab's example (VESSEL-MESH.md section 3) the highest stress under a push round
the pipe is 2.582 / 2.580 / 2.571 MPa a kN on the three meshes, and under the moment round it 8.442 / 8.437 / 8.413 a kN·m: one way, by 0.4 and 0.3 % in all, the steps growing, so not converged. The tab's
own model swings there by 0.2 % and passes. `scripts/wrc-vessel-shell-check.mjs` asked that the whole-shell model pass wherever the tab's does. It still does where the tab's number has a trend;
where the tab's only swings, the check now asks that the whole-shell number stay within the same 2 % over the meshes.

## 4. Checks

`scripts/lafea-mesh-convergence-check.mjs` has the rule and its edges (22 falsifiers); `scripts/wrc-mesh-swings-check.mjs` holds section 2 to `settle.json` and solves
one joint again (6 falsifiers); `scripts/shoe-fe-check.mjs` judges the shoe's mesh table with it.
