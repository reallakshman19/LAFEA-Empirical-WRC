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

**Added after B1 to B5 were in, its tolerance set before its own run:** B6, the pressure's load stiffness. B1 again
with K_G alone (the pressure keeps its direction as the wall moves): ring theory gives 4D/Rm³ for a load that keeps
its direction (Timoshenko and Gere, the ring under a uniform load of constant direction), a third above Bresse.
Pass when within 3 % of 4D/Rm³. This shows the load stiffness K_L is what brings the FE down to Bresse.

## Results (the default mesh, level 1, one-lobe model)

Re-recorded 2026-12-22 with the shell core's repaired rotation rule (docs/SHELL-NORMAL-ROTATION.md); the last column is the
result before the rule changed, with the end-thrust correction below (both re-solved 2026-12-22). The FE is now below Donnell on B2 to B4 instead of above it. In CalculiX B2 is 1.1 % below this FE.

| # | FE, MPa | Reference, MPa | FE ÷ reference | n (FE / reference) | Verdict | Before |
|---|---|---|---|---|---|---|
| B1 | 0.4478 | Bresse 0.4396 | +1.9 % | 2 / 2 | pass (3 %) | 0.4479, +1.9 % |
| B2 | 2.100 | Donnell 2.119 | −0.9 % | 8 / 8 | pass (5 %) | 2.181, +2.9 % |
| B3 | 5.624 | Donnell 5.713 | −1.6 % | 5 / 5 | pass (5 %) | 5.761, +0.8 % |
| B4 | 1.948 | Donnell 1.968 | −1.0 % | 8 / 8 | pass (5 %) | 2.024, +2.9 % (2.022 before the correction below) |
| B5 | coarse 5.650, fine 5.624 | | 0.46 % apart | 5 / 5 | pass (3 %) | coarse 5.787, fine 5.761, 0.45 % apart |
| B6 | 0.5965 (K_G alone) | 4D/Rm³ 0.5861 | +1.8 % | 2 | pass (3 %) | 0.5967, +1.8 % |

Every run: t = 10 mm, Rm = Rm/t × 10. The static step's hoop stress at mid-length is within 0.5 % of p·Rm/t; energy
equals work to 1e-13; the mode's Rayleigh quotient equals λ to 1e-11. Every case buckles in one half-wave along.

**Corrected 2026-12-22, on the owner's word.** (1) The closed ends' thrust gave the lobe's two edge lines a full share
each, not half, so the seam line carried double: B4 2.022 to 2.024 MPa, and the tab's example 1.4126 to 1.4131 MPa.
Cases without closed ends do not change. (2) The mode shape was read in the order the mesh was built, though the model
sorts its nodes by name, so the shape drawn on the tab was jagged; the pressure never used it, and the lobes and
half-waves read from it were the same. No tolerance was changed. The check now also needs the thrust to be p·π·Rm²
and the shape round the pipe to be one smooth wave of the lobes read.

**How the model got there (judgement, recorded):** the first run used the whole ring with 8 lines a lobe and read
21 % above Donnell on B3. Refining round the pipe brought it down steadily (16 lines a lobe +5 %, 32 +1.3 %, 48 +0.9 %,
extrapolated +0.6 %): the flat triangles are stiff when the wall bends into lobes. So the model takes one lobe,
θ from 0 to 2π/n, its last line of nodes tied to its first turned by 2π/n (cyclic symmetry, exact for a perfect round
pipe), with 33 or 49 lines across it, and searches n: it starts at Donnell's n and steps to fewer or more lobes while
the pressure falls, then solves one more each side. Donnell's n is only where the search starts; the answer is the
FE's own minimum. A half-lobe with planes of symmetry was tried first and failed: the shell core's triangles then
have a free mode (the same one an even number of lines round the whole ring has).
