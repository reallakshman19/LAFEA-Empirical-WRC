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

## What the first comparison found (22 Dec 2026)

Skirt T1 and the flange agree within 0.02 %. The shell cases do not: 53 quantities are outside 3 %, and in every one the
app is the stiffer code. CalculiX is within 0.2 % of the exact answer on the core check, and within about 2.5 % of EPRI's
own published FE on the branch bending values.

- **One cause is located** in the shared shell core, `src/core/local-shell/transformation.js`. Each element's rigid turn
  is estimated from its three nodes by least squares, and on a curved wall part of the real twist is read as a rigid turn
  about the wall's normal, which adds stiffness that is not there. It does not go away with a finer mesh (core check: 24 %
  low on every mesh tried).
- **A trial outside the repository**, dropping that third component, took the core check to 0.2 % of exact, buckling B2
  from +5.0 % to +1.1 %, and the nozzle's three movements from -7, -9 and -19 % to -4, -3 and -2 %. The core's own
  acceptance checks had to be loosened for it, so it is a diagnosis, not a fix.
- **Something else remains** in the trunnion and branch models. With the trial, branch in-plane flexibility went from
  -15 to -9 % on model 8 but from -13 to -15 % on model 13. The cause is not found.
- **Which way it errs:** movements, flexibilities and nearly all local stresses read low, and the buckling pressure reads high.

Nothing in the app's solvers was changed for this comparison.
