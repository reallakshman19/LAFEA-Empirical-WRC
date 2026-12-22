# The app's FE against CalculiX

Runs the app's own finite element cases, solves the same cases with CalculiX on separate meshes, and compares them.
Results page: `public/calculix/` (served at `calculix/` beside the app).

```bash
FLANGE_DIR=../Advanced_Analysis node tools/calculix/run.mjs   # every case, about 2 minutes on 4 cores
node tools/calculix/run.mjs --case shoe,nozzle                # some cases
node tools/calculix/self-test.mjs                             # the gate can fail (no CalculiX needed)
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
| Flange NPS 18 Class 300 | Advanced_Analysis, its own cross-check script, run as it is | CAX8 |

The repository's NC01 shell benchmarks run first, on the same CalculiX.

## Pass mark and gate (`judge.mjs`)

- Within ±3 % of CalculiX: PASS. Otherwise MISS.
- The run exits 1 when a quantity misses that is not in `recorded-misses.json`, when a recorded miss passes or moves by
  more than 1 percentage point, when a number is missing, when an NC01 benchmark fails, or when CalculiX is not there.
- A recorded miss is still a MISS on the page. Recording it keeps the gate useful for the next change; it accepts nothing.

## Files

`cases/` one module a case (`app()`, `calculix()`, `quantities`, `about`); `lib/` decks, meshes and reading;
`run.mjs --write` writes `public/calculix/results.json`; `convergence.mjs` writes `public/calculix/convergence.json`.

## Things to know about CalculiX

- `*EL PRINT` of shell stresses needs `GLOBAL=YES`, or they come in the element's own directions.
- `*BUCKLE` needs a reference load below the buckling load, or it returns a higher mode. It keeps the pressure's first
  direction, so it is compared with the app's value for that, not with the one the app's page shows.
- A shell's `P` acts on its true outer face; the app's on its mid-wall.
- An axisymmetric model is a 2° sector: printed totals × 180 are the full ring.

## What it shows (22 Dec 2026)

| | Within 3 % | Within 10 % |
|---|---|---|
| First comparison | 17 of 70 | 34 of 70 |
| With the repaired shell core (PR 128) | 33 of 70 | 62 of 70 |

CalculiX is within 0.2 % of the exact answer on the core check, and within about 2.5 % of EPRI's own published FE on the
branch bending values. Skirt T1 and the flange use other solvers and agree within 0.02 %.

- **The main cause is repaired.** `src/core/local-shell/transformation.js` read part of a curved wall's real twist as a rigid
  turn about the wall's normal, which added stiffness that is not there, on any mesh. PR 122 has the repair and PR 128 makes it
  the default. The core check went from 24 % low to 0.4 % low, and buckling B2 from +5.0 % to +1.1 %.
- **37 quantities still miss**, in the nozzle, shoe, trunnion and branch models. No cause is proven for all of them; the leads
  are in `HANDOVER-SHELL-CORE.md`, section 5.
- **Which way it errs now:** movements and flexibilities still read low, by up to 17 % (the trunnion tab's example, in-plane).
  Local stresses miss both ways: from 20 % low (nozzle, Ml at Al, circumferential) to 9.5 % high (example trunnion).
- **Three got worse by more than 1 point:** the nozzle's longitudinal stress at Cl under P (-14.9 to -16.2 %), and the example
  trunnion's longitudinal hot spots under ML at Au (-3.7 to +9.5 %) and Al (-3.6 to +5.0 %).

Nothing in the app's solvers was changed by the comparison itself.
