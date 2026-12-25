# The app's FE against CalculiX

Runs the app's own finite element cases, solves the same cases with CalculiX on separate meshes, and compares them.
Results page: `public/calculix/` (served at `calculix/` beside the app).

```bash
FLANGE_DIR=../Advanced_Analysis node tools/calculix/run.mjs   # every case, about 2 minutes on 4 cores
node tools/calculix/run.mjs --case shoe,nozzle                # some cases
node tools/calculix/self-test.mjs                             # the gate can fail (no CalculiX needed)
node tools/calculix/solid/run.mjs                             # the solid model, about 5 minutes; not in CI
node tools/calculix/solid/sizes.mjs                           # joint stresses by size against solids, about 15 minutes; not in CI
```

CalculiX: `ccx` on the path, or its path in `CCX`. The numbers here are from CalculiX 2.21.

| Case | App code | CalculiX |
|---|---|---|
| Core check, cylinder with an exact answer | `src/core/local-shell` | S8R |
| Skirt T1 | `src/app/skirt` | DCAX8 |
| Buckling B2 | `src/app/extpressure` | S8R, `*BUCKLE` |
| Nozzle, CAESAR II γ 48 | `src/app/lafea/nozzle-shell.js` | S8R |
| 10 in shoe | `src/app/shoe/shoe-fe.js` | S8R |
| Trunnion | `src/app/trunnion/trunnion-fe.js` | S8R |
| Branch | `src/app/branch/branch-fe.js` | S8R |
| Two nozzles close together | `src/app/vessel-mesh/vessel-fe.js` (whole-shell FE, docs/VESSEL-MESH.md) | S8R |
| Flange NPS 18 Class 300 | Advanced_Analysis, its own cross-check script, run as it is | CAX8 |

The repository's NC01 shell benchmarks run first, on the same CalculiX.

## Pass mark and gate (`judge.mjs`)

- Within ±3 % of the judge: PASS. Otherwise MISS. The judge is CalculiX's shells, and the solid model where `solid.json` has the
  quantity: the joints and thick walls of the trunnion, the branch and the shoe's gusset end (28 of the 79). The owner decided this on 24 Dec 2026,
  because there two shell codes can agree and both be wrong. The 3 % did not move, nor did any mesh.
- The run exits 1 when a quantity misses that is not in `recorded-misses.json`, when a recorded miss passes or moves by
  more than 1 percentage point, when the app moves by more than 1 point against CalculiX's shells on a quantity the solid judges (the solids
  are not run in CI, the shells are; `recorded-misses.json`, "shells"), when a number is missing, when an NC01 benchmark fails, or when CalculiX is not there.
- A recorded miss is still a MISS on the page. Recording it keeps the gate useful for the next change; it accepts nothing.

## Files

`cases/` one module a case (`app()`, `calculix()`, `quantities`, `about`); `lib/` decks, meshes and reading;
`solid/` the solid model; `run.mjs --write` writes `public/calculix/results.json`; `solid/run.mjs --write` writes `public/calculix/solid.json`, `solid/sizes.mjs --write` writes `sizes.json` beside it; `convergence.mjs` writes `public/calculix/convergence.json`.

## Things to know about CalculiX

- `*EL PRINT` of shell stresses needs `GLOBAL=YES`, or they come in the element's own directions.
- `*BUCKLE` needs a reference load below the buckling load, or it returns a higher mode. It keeps the pressure's first
  direction, so it is compared with the app's value for that, not with the one the app's page shows.
- A shell's `P` acts on its true outer face; the app's on its mid-wall.
- An axisymmetric model is a 2° sector: printed totals × 180 are the full ring.
- **Do not read shell stresses in the first two elements beside a jump in wall thickness.** The stress along the edge swings
  there, by the same amounts on every mesh. Nozzle under P, along the edge at Cu, MPa, at the points of the first two elements
  and the first beyond them:

  | First element, mm | 1st | 2nd | 3rd | 4th | Beyond |
  |---|---|---|---|---|---|
  | 4.4 | -9.15 | -7.23 | -6.64 | -6.97 | -7.06 |
  | 2.5 | -9.17 | -7.26 | -6.65 | -6.99 | -7.12 |
  | 1.2 | -9.19 | -7.30 | -6.67 | -7.01 | -7.15 |
  | 0.6 | -9.20 | -7.33 | -6.71 | -7.01 | -7.15 |

  A finer mesh only moves the swing closer to the edge. `cases/nozzle.mjs` leaves those two rings out and stops when the mesh is
  too coarse to do so. Its stresses then agree within 1.7 % on six meshes, 0.8 % between the one used and the finest at the edge.

## The solid model (`solid/`)

Both codes in the comparison treat a wall as a shell, so where they differ neither is the judge. `solid/` solves the trunnion and
branch cases, and the shoe under W, with CalculiX's 20-node bricks (C3D20R), from the same inputs. `solid/run.mjs`'s values are the judge of
those quantities ("Pass mark and gate"); it is not run in CI. `solid/run.mjs` exits 1, and writes nothing, when a finer mesh moves a value by more than 3 %, when the reactions are
not reciprocal, or when the thin-wall control fails: with every wall of the example trunnion at a tenth, its bending flexibility
must be the CalculiX shells' within 1 %.

`solid/sizes.mjs` takes the same solid through many sizes and reads the app's stress at the toe against it: beside a trunnion
without a weld, at a fillet weld on a trunnion or a branch, and round the nozzle check's attachment, which is a full bar in the solid. At a
weld it reads three runs of the app: both joints the tabs compare, and the tabs' main run, which has no weld. The main run is read as the
stress across the toe, which a fatigue check uses. After a change to the app, `--app --write` runs only the app's side again. Eight of the solids are
solved again on a finer mesh, with the same 3 % rule. The one welded joint with a pad is the Trunnion tab's example. Branches with a pad,
torsion, the tube's side of the weld, hollow nozzles and rectangular lugs: `solid/README.md`.

Limits of `solid/run.mjs`: no weld bead, so a toe is a sharp corner and its stress is evidence, not an exact value; the pad is joined to the pipe
over its whole face, as both shell codes take it.

## What it shows (23 Dec 2026)

| | Within 3 % | Within 10 % |
|---|---|---|
| First comparison | 17 of 70 | 34 of 70 |
| With the repaired shell core (PR 128) | 33 of 70 | 62 of 70 |
| With the nozzle's CalculiX stresses read correctly | 38 of 70 | 68 of 70 |
| With the nozzle's plate 10 walls thick, as the WRC tab has it since PR 151 | 39 of 70 | 68 of 70 |
| With the trunnion's weld toe where the outside surfaces meet (24 Dec 2026) | 42 of 70 | 68 of 70 |
| With joints and thick walls judged against the solid model (24 Dec 2026) | 46 of 70 | 64 of 70 |
| With two nozzles close together added, 9 quantities, all within 2 % (24 Dec 2026) | 55 of 79 | 73 of 79 |

CalculiX is within 0.2 % of the exact answer on the core check, and within about 2.5 % of EPRI's own published FE on the
branch bending values. Skirt T1 and the flange use other solvers and agree within 0.02 %.

- **The main cause is repaired.** `src/core/local-shell/transformation.js` read part of a curved wall's real twist as a rigid
  turn about the wall's normal, which added stiffness that is not there, on any mesh. PR 122 has the repair and PR 128 makes it
  the default. The core check went from 24 % low to 0.4 % low, and buckling B2 from +5.0 % to +1.1 %.
- **Six nozzle misses were this comparison's own error, not the app's.** They were read in the two elements described above. They
  showed the app 14 to 20 % low; read correctly it was within 1.6 %. The tilt under Mc went the other way, from 2.9 % to 3.1 % low.
- **24 quantities still miss:** the nozzle 2, the shoe 7, the trunnion 9, the branch 6. `HANDOVER-SHELL-CORE.md`, section 5, sorts the 31
  there were against the shells before 24 Dec 2026 by tested cause.
- **What the solid judge changed:** 8 of the 28 quantities it judges were within 3 % of the shells, 12 are within 3 % of the solid. Nine
  misses became passes (six EPRI trunnion bending values, three of branch 13) and five passes became misses (torsion of E1, E3 and branch 8, 3.5 to 4.2 %
  high; the inside stresses beside the trunnion without a pad, 5 and 8 % low). The example trunnion misses by more than before: its whole wall is
  40 % of its mean radius, too thick for any shell, and k is close to 0 there.
- **Beside a trunnion the app had the weld toe too far round the pipe,** and this comparison had its reading points at the same wrong
  place, so the two agreed and only the solids showed it. Both now read where the outside surfaces meet (`toeBeside`). The example
  trunnion has no stress to read there, so its four quantities at C and D were replaced by the same four on a trunnion without a pad
  (Rm/T 10, d/D 0.55): all within 1.2 % of CalculiX's shells, and within 2 % of the solid outside, 5 to 8 % low inside. Three of the four replaced ones were misses,
  so the three misses fewer come from the change of case, not from a better match of the two shell codes. `docs/PIPE-TRUNNION.md`, "Where the weld toe is read".
- **A miss is not always the app's error.** Against the solid model the app is nearer than CalculiX's shells on 11 of the 14 EPRI
  flexibility misses. On the example trunnion neither is right: its wall is too thick for a shell, and the app's hot spots beside
  the trunnion under MC read 29 % (outside) and 60 % (inside) low until 24 Dec 2026, and cannot be read since. Handover, section 5a.
- **Which way it errs now:** movements and flexibilities still read low, by up to 17 % (the trunnion tab's example, in-plane).
  Local stresses miss both ways, from 5.1 % low (the shoe) to 9.5 % high (the example trunnion).
- **Two got worse by more than 1 point with the repair:** the example trunnion's longitudinal hot spots under ML at Au
  (-3.7 to +9.5 %) and Al (-3.6 to +5.0 %).

Nothing in the app's solvers was changed by the comparison itself.
