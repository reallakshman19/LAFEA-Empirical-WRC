# Pipe shoe: validation record and sketch (roadmap R5.3)

R5.3 hands 3D_Converters' placeholder `SUPPORT.WELDED_SHOE.CHECK` to this app, which has the Pipe shoe tab
(`docs/PIPE-SHOE-PLAN.md`, decision 25). As for the trunnion (R5.1, `docs/TRUNNION-RECORD.md`) and the bare pipe
(R5.2, `docs/BARE-PIPE-RECORD.md`), it adds 3D_Converters' validation record standard: a per-case record to print or
save as PDF, a validation suite of benchmark cases as data, a sketch, and "Input required" for a blank required input.
The shoe is already in the project file (decision 25, batch 3a).

Owner decisions (2026-12-21): built here; the owner's private shoe workbook and its cases stay out of the records (its
own checks stay private, as before). The app's method is unchanged: Kellogg Subject 3810 line loads, Blodgett's weld as
a line, WRC 537 as a second opinion, the shell FE as a cross-check.

## Sources of the benchmark cases

- **The CRF workbook "Welded Shoe Final, Rev A"** (the owner's public CRF repository, `Extended calc2/`), its example:
  168.3 × 12.7 pipe, 12.5 % mill tolerance, 6 mm corrosion; pad 350 along × 140 around × 12; a 300 mm web with three
  100 mm gussets 150 mm apart, 100 mm high; 100 bar g; 10 kN along, around and radial. This is not the owner's private
  shoe workbook: it is a one-sheet calculation in a public repository. Its cached results are used at full precision.
  It shares with Kellogg 3810 (and the app) the outlines as lines, the line loads and the stress along the pipe; it
  differs elsewhere (S7).
- **Kellogg, *Design Manual, Piping Mechanical*, Subject 3810 (February 1996)**: p. 1 ¶2 (1.17·f·√R / t^1.5),
  pp. 4 to 7 and Table A (f₁ = fL + 1.5·fA; f₂ = √(fL² + (1.5·fC)²) + 1.5·fA, the 1.5 on fC dropped for thermal
  expansion), pp. 1, 2 and 13 (pressure on the pipe's own wall), Table B note 1 (30,000 psi at most). A hand
  calculation from these equations on the CRF example's geometry, written separately from the app's code.
- **Blodgett, *Design of Welded Structures* (1966), section 7.4**: the weld treated as a line; for a box b × d,
  I = d²(3b + d)/6 about the axis parallel to b, Sw = bd + d²/3. A hand calculation for a single web welded all round.

No published worked example of a pipe shoe with a stress result has been found; the hand calculations check the
arithmetic of the published equations, not the equations themselves.

## Criteria, set before any run (2026-12-21)

Expected values come only from the sources named, at their printed precision; a tolerance covers that rounding and is
never widened. Misses are reported as misses. Hand calculations are given to 9 significant figures, so 1e-8 relative.

| Id | What | Source of the expected value | Pass when |
|---|---|---|---|
| S1 | Shoe and pad outlines as lines: I_L, I_C, Z_L = I_L/c_L, Z_C = I_C/c_C, weld line length | CRF workbook, cached | within 1e-9 relative |
| S2 | Line loads fL, fC, fA at the shoe and on the pad's outline | CRF workbook, cached | within 1e-9 relative |
| S3 | At the pad's edge: the pipe's wall less mill tolerance and corrosion, and SL with and without pressure | CRF workbook, cached (Kellogg 3810 gives the same equation) | within 1e-9 relative |
| S4 | At the shoe (t = pipe + pad, pressure on the pipe's own wall): SL, SC, and SC for a thermal case; at the pad's edge: SC | hand calculation, Kellogg 3810 | within 1e-8 relative |
| S5 | The limit on any allowable, 2.4·Sc with Sc 137.9 | Kellogg 3810 Table B note 1: 30,000 psi = 206.8427 MPa | within 0.005 MPa (the app keeps 0.01) |
| S6 | Weld and shoe section of one 300 × 10 web welded all round, leg 6, 10 kN each way at 100 mm: Z_L, Z_C, A and the two stresses, for the weld and the section | hand calculation, Blodgett 7.4 | within 1e-8 relative |
| S7 | Where the CRF workbook differs from Kellogg 3810: its own conventions reproduce its cached stresses at the shoe and the pad's edge from the shared line loads (X1 to X5 below) | CRF workbook, cached | within 1e-9 relative |
| S8 | A blank required input says "Input required" and names it; the pad's inputs only with a pad; the shoe's dimensions only for an arrangement; nothing filled in silently | by construction | every required input |
| S9 | Sketch: the plates, the pad only with one, the pipe and the height and loads, labelled with the case's values | by construction | labels equal the inputs |
| S10 | Record: inputs with their sources, the sketch, each step with its source for each load case, the verdict, the WRC 537 line, the suite with expected, result, difference and verdict; repeatable with a fixed date | by construction | all present; two builds byte-identical |

Falsifiers: the pressure stress at the shoe on t again (K1 undone), the 1.5 on fC kept for a thermal case, the pad
inside t at the pad's edge, the record without its sketch, a blank load filled with 0, the suite judged against the
app's own value. Each must make its check fail.

**X1 to X5, the CRF workbook against Kellogg 3810** (named in S7, not followed by the app):

- X1: at the shoe, t is the pad alone, less its mill tolerance; Kellogg takes the pipe's corroded wall plus the pad.
- X2: SC's bending is 1.17·1.5·(fC + fA), with no fL; Kellogg's resultant is √(fL² + (1.5·fC)²) + 1.5·fA.
- X3: no pressure stress at the shoe (the pipe is assumed to carry it at the pad's edge); Kellogg adds P·R/2T and P·R/T.
- X4: the allowable is 1.5·Sh with no limit (206.85 MPa here); Kellogg Table B, with 30,000 psi at most.
- X5: its "resultant" line is 1.17·1.5·(fL + fC + fA)·√R/t^1.5, not used in its verdict.

## Not in R5.3

- A published worked example of a pipe shoe with a stress result (none found).
- Pointing 3D_Converters' placeholder at this result (R5.4).

## Results (first run, 2026-12-21, after the criteria above)

- S1 to S6: 6 cases, 34 values, all within their tolerances on the first run. No tolerance was changed.
- S7: the CRF workbook's 9 cached stresses and its allowable follow exactly from the shared line loads with its own
  conventions X1 to X5; the app and the workbook agree on SL at the pad's edge (106.84 MPa) and differ around the pipe.
- On Kellogg 3810, the CRF example does not pass at the shoe: SC 221.28 MPa against 1.5 × Sh = 206.85 MPa (ratio
  1.07), where the workbook reports 102.52 MPa. The difference is X1 to X3: the pressure stress P·R/T (164.6 MPa) on
  the pipe's own wall, which the workbook leaves out at the shoe, and fL in the resultant.
- S8 to S10 pass; falsifiers F1 to F6 each fail as they should.
- Not run here: lint, build, the browser test (no installed packages in this workspace). CI runs them.

## Where things are

- `src/app/shoe/shoe-required.js` (Input required), `shoe-sketch.js`, `shoe-suite-cases.js`, `shoe-suite.js`,
  `shoe-record.js`; "Print record" and "Download record" on the Pipe shoe tab (`shoe-panel.js`).
- `src/app/project/suite-judge.js`: the one pass rule, shared with the other suites.
- `scripts/shoe-record-suite-check.mjs`: S1 to S10 and the falsifiers; the browser test is in `e2e/shoe-report.spec.js`
  (CI runs a fixed list of spec files).
