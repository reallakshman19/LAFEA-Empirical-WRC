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

## The start's mill tolerance, and a wall in metres (2026-12-27)

**The tab starts with a mill tolerance of 12.5 %, not 0 %, on the owner's word ("Yes to all three", 2026-12-27; review finding T7-06).** It is
an example value like the rest of the start, and is shown as one. The theory, the FE and UG-28 all take it off the nominal wall, so each number of the starting pipe
moves, and only because its wall goes from 6.35 to 5.556 mm: a 5.55625 mm wall with no tolerance gives the same to the last digit.

| The starting pipe (NPS 24, 6.35 mm, 3,000 mm between rings, closed ends) | At 0 % | At 12.5 % |
|---|---|---|
| Wall used, mm | 6.350 | 5.556 |
| Donnell, MPa (lobes) | 1.325 (2) | 1.014 (2) |
| Bresse, MPa | 0.512 | 0.341 |
| Do/t; factor A, Table G | 96.06; 2.574e-4 | 109.79; 2.119e-4 |
| UG-28 Pa with CS-2 at 20 °C, MPa | 0.3536 | 0.2545 |
| UG-28 Pa with HA-5 at 20 °C, MPa | 0.3533 | 0.2548 |
| Shell FE on its three meshes, MPa (lobes) | 1.471 (3), 1.408 (2), 1.377 (2) | 0.998 (3), 0.989 (3), 0.985 (3) |
| Its convergence | not converged: 2.2 % on the last mesh | pass: 0.4 % |

- **The lobes of the FE** go from two to three: at the thinner wall three lobes buckle first (0.989 against 1.123 MPa on the shown mesh). Donnell's lowest is still at two,
  where it reads a third high.
- **Saved cases** keep their results. One saved with a tolerance keeps it. One saved without a tolerance was calculated at 0 %, and opens at 0 %
  (`EARLIER_MILL_TOLERANCE`). A 0 is shown as "Typed, or the start before 27 December 2026", since a saved case does not say which.
- **The benchmarks** B1 to B6 and U1 to U9 name their own walls and do not move. The checks that ran the start as a pipe of a known wall now ask for 0 % themselves.

**A wall typed in metres** (T7-07) gets the bare pipe tab's warning under the summary and in the record: a nominal wall of less than a thousandth of the outside
diameter. The results are not changed. When corrosion leaves no wall at all, the warning stands beside the refusal.

**The optional head's or sphere's wall** gets its own warning beside its UG-28 result and in the record, on the owner's word ("fix and merge"): a wall of less than a
three-thousandth of the outside radius (`THIN_HEAD_RATIO`). That number is judgement, set between two sides. A carbon steel head there holds 0.0014 MPa by UG-28(d)
with table CS-2, a seventieth of full vacuum, so no head designed for external pressure is near it. Every head thinner than a third of its radius is past it when its
wall is typed in metres.

Check: `scripts/wrc-ext-pressure-start-check.mjs` (24 falsifiers), and a test in `e2e/ext-pressure.spec.js`.

## Lengths in metres (2026-12-27)

On the owner's word ("Build it"). A wall in metres makes a check fail; a length in metres can make it pass. The starting pipe with carbon steel and rings at 3 mm in place of
3,000 mm has a UG-28 Pa of 1.470 MPa in place of 0.254, and only the note "L/Do below 0.05: 0.05 used." So each such length gets a warning beside the results of its part and in
the record. **No result changes and nothing is refused.** Code: `src/app/extpressure/metres-check.js`.

**Which lengths.** Every length on the tab was tried in metres on 1,500 altered cases. These let something through: the ring spacing, the corrosion allowance, the head's radius,
the stayed plate's pitch and two spacings, and on the cone junction the small diameter, both design lengths and the four required walls. The cone's slant and its three used walls
did so in fewer than 1 case in 1,000, and both diameters in metres together do; they are covered too. The pipe's diameter, the stayed plate's wall and the stay's diameter never
did: in metres they stop or fail their check, so they get no warning.

**Where each warning starts.** A length is held against another of the same part, so the limit has no unit.

| Length | Warned about under | What it rests on | Nearest real case |
|---|---|---|---|
| Ring spacing; the cylinders' design lengths at the cone | a twentieth of the outside diameter | Figure G runs from 0.05 to 50 diameters, a thousandfold: any length on it, typed in metres, falls below it | frames at 0.060 diameters (a submarine design range, 405 mm on 6,800) and 0.064 (hull "Seahorse", 360 mm on 5,622) |
| The same, for slender pipes | five walls, if also under a quarter of the diameter | a length past the chart, such as 12 m of NPS 2, is still 12 mm in metres, 3.1 walls | frames at 14.8 walls (a test cylinder, 40 mm on a 2.7 mm wall) |
| Corrosion allowance | a thousandth of the wall | in mm it is less than the wall, so in metres it is always under this | 0.5 mm on a 60 mm wall, a 120th |
| Head's or sphere's radius | three of its walls | the other side of the head's wall warning, which starts at 3,000 | a head as thick as a third of its radius |
| Stayed plate: pitch and spacings | the stay's own diameter; or a tenth of the plate's wall | stays that close would overlap; the second is for a stay typed in metres as well | tubes at 25 mm that stay a 200 mm tubesheet, an eighth of it |
| Cone's end diameters | two of the end's walls | a cylinder that thick has no hole | none |
| Cone's slant length | five of its walls | as the rings | as the rings |
| Cone's and cylinders' used walls | a three-thousandth of the diameter | as the head's wall | Figure G ends at a thousandth |
| Cone's required walls | a hundredth of the wall used | a hundredth of a wall buckles at under a hundred-thousandth of the pressure | none |

- **Closely spaced rings can be real,** so the first limit was tried on 20 framed cylinders before it was fixed: 12 hulls and test cylinders of a TU Delft thesis
  (repository.tudelft.nl, Table A-1), seven design ranges of Oh and Koo (2018, strathprints.strath.ac.uk/74223, each at its closest frames) and a test cylinder of an ANSYS
  example. None is warned about, and all are in metres. The numbers were read by a page reader, not checked against print.
- **A frame closer than a twentieth of the diameter** would be warned about though real. UG-28 has no line there: the tab uses 0.05.
- **Not caught:** a pipe longer than 250 diameters or 5,000 walls, whichever is less, and past 50 diameters (NPS 1/2 Sch 40 longer than about 5 m).
- **All of one part's lengths in metres together** keep their proportions, and with them the result.

Check: `scripts/wrc-ext-pressure-lengths-check.mjs` (34 falsifiers), and a test in `e2e/ext-pressure.spec.js`.
