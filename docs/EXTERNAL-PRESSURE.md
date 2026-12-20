# Pipe under external pressure: linear buckling by shell FE

Started 2026-12-20 on the owner's pick ("Buckling", from three FEA options offered after the 2026-12-20 handover).
Survey candidate rank 10 (pipe external pressure). Code in `src/app/extpressure/`.

This first pull request adds the FE: a linear buckling analysis (LBA) of a plain pipe between two rings that hold it
round, under external pressure, on the LAFEA shell core (CST + DKT triangles, the same core and solver as the bare pipe
and the trunnion; the shared solver is not changed). Beside it, two published closed-form results. No code check yet:
ASME VIII-1 UG-28 needs the ASME II-D external-pressure charts, which are copyright and not in this repo.

## The FE (`extpressure-fe.js`)

- A cylinder of mean radius Rm = (OD − t)/2 and length L between the rings, a structured mesh of triangles.
- Each end ring held round: no radial or round-the-pipe movement, free along the pipe and free to turn (simply
  supported, the classical case). One node held along the pipe.
- Step 1, the stress before buckling: a linear static solve under a reference external pressure of 1 MPa on the
  barrel; with the "end load" option, also the axial thrust of closed ends, p·π·Rm², on each end ring (hydrostatic).
- Step 2, buckling: K φ = λ (−K_G − K_L) φ. K_G is the geometric stiffness of each triangle from its membrane forces
  (all three displacement components, linear over the triangle); K_L is the load stiffness of the pressure, which
  stays normal to the deformed wall (a follower load), made symmetric. The lowest positive λ is the buckling pressure
  in MPa. Solved by subspace iteration on the factorised K.
- The mode: the number of lobes round the pipe n and of half-waves along it m, read from the mode shape.

## Benchmarks, set 2026-12-20 before the first FE run

Tolerances are fixed here and will not be moved after a result is in. A miss is recorded as a miss.

| # | Case | Reference | Pass when |
|---|---|---|---|
| B1 | Long pipe: Rm/t = 50, L = 40·Rm, lateral pressure | Bresse's ring result for a long tube, p = 3D/Rm³ = E·t³ / (4(1 − ν²)·Rm³) (any text on elastic stability, e.g. Timoshenko and Gere, *Theory of Elastic Stability*, the long tube) | FE within 3 % of it; n = 2 |
| B2 | Moderate length, many lobes: Rm/t = 100, L = Rm, lateral pressure | Donnell's equation for a simply supported cylinder with a membrane state before buckling (Batdorf, NACA TN 1341, 1947): p = D(n² + λ²)² / (Rm³·n²) + E·t·λ⁴ / (Rm·n²·(n² + λ²)²), λ = π·Rm/L, the lowest over n | FE within 5 %; n within 1 of the formula's |
| B3 | Moderate length: Rm/t = 50, L = 2·Rm, lateral pressure | Donnell, as B2 | FE within 5 %; n within 1 |
| B4 | As B2 with the end load (hydrostatic) | Donnell with the axial membrane force −p·Rm/2: n² replaced by n² + λ²/2 in both denominators | FE within 5 %; n within 1 |
| B5 | Mesh study on B3: the coarse and the fine mesh | the fine mesh | the two within 3 % of each other |

D = E·t³ / (12(1 − ν²)), E = 200,000 MPa, ν = 0.3 throughout. Donnell's equation is known to be accurate when n is
large (about 1/n² high), which is why B2 to B4 are cases with many lobes, and why B1 uses Bresse rather than Donnell
(Donnell gives 4D/Rm³ for n = 2, a third too high).

Also checked, as for every FE in this repo: the static step's reactions against the applied load, and the buckling
mode's Rayleigh quotient against λ.
