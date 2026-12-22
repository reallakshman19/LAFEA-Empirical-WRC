# Pipe trunnion (dummy leg): hand checks and shell FE

Started 2026-12-19 on the owner's go-ahead ("ok next", the second candidate in the hand-check-and-FE survey). The
Empirical view's **Pipe trunnion** sub-tab. Code in `src/app/trunnion/`; checks `scripts/wrc-pipe-trunnion-*-check.mjs`;
browser test `e2e/trunnion-calculator.spec.js`.

## Why here

This repo already had the three pieces: the WRC 537 round-attachment calculator (trunnions included), the shell FE
cross-check of a round attachment, and Kellogg's line-load equations checked page by page for the pipe shoe
(docs/PIPE-SHOE-PLAN.md §9). The gaps were:

- WRC 537 stops at β = 0.875·ro/Rm = 0.5, and so did the FE cross-check (its route is blocked when WRC 537 refuses a
  round attachment). A 6 in trunnion on an 8 in pipe is past it.
- The FE cross-check's attachment is a rigid plug whose edge is a circle on the unrolled shell. A trunnion meets the
  pipe on a saddle: around the pipe its weld line reaches Rm·asin(r/Rm), 5 % beyond r at β 0.5 and 24 % at r = 0.9·Rm.
- No Kellogg check for a round weld line.

## The hand checks (`trunnion-kellogg.js`, `trunnion-case.js`)

Kellogg, *Design Manual, Piping Mechanical*, Subject 3810, pages 1 to 7, the same equations as the shoe
(`kelloggStresses`, including the shoe's choice K3 on combining fL and fC), on a round weld line of radius r taken as a
ring of lines: fL = ML/(π r²), fC = MC/(π r²), fA = FA/(2π r). Checked at the trunnion's weld (bending wall = pipe +
pad, pressure wall = pipe) and at the pad's edge (pipe alone). Pressure P·R/2T along and P·R/T around on the pipe wall.
The pipe allowable is factor × Sh (1.5, the CRF workbook's value), held to Kellogg Table B's 30,000 psi (206.84 MPa)
when that box is ticked (the default). The trunnion's own stress is √(ML² + MC²)/Z + |FA|/A against Sh, as the CRF
workbook takes it. Torsion is not in the line-load method: it is shown and noted, not used.

WRC 537 for the same trunnion: the calculator itself, the pipe wall less mill tolerance, every load direction tried
(worst shown), with pressure. Refused past β 0.5 (and γ outside 5 to 300) with the calculator's reason.

### Against the owner's CRF trunnion workbook

"Pipe Trunnion Calculation, Rev A" (CRF-4-1, Extended calc2), its example: trunnion 168.275 × 10.97 on a
228.7 × 35.2 pipe, 3 mm corrosion, 12.5 % mill tolerance, pad 88 × 13, P 58.4 MPa, Sh 137.93 MPa, FA = FC = FL = 10 kN
at arms 300 and 240 mm. The tab's starting case is this example with one arm (300 mm; FL 8 kN gives its ML of
2,400 N·m). Its formulas were read back from its cached results (the .xls holds no readable formulas here):

- **Exact (1e-9):** the line loads at the trunnion and the pad's edge, the walls, and the trunnion's own stress
  (21.03 MPa).
- **The workbook's own conventions** reproduce all 16 of its results and its 3 verdicts (scripts/wrc-pipe-trunnion-kellogg-check.mjs 2b):
  - **W1, pressure:** Lamé, the hoop stress at the inside surface; at the trunnion the outside radius is taken as the
    pipe's plus half the pad. The app uses Kellogg's thin-wall P·R/T on the pipe wall: 240.2 MPa against the
    workbook's 181.4 at the trunnion here (a thick wall, Rm/T 3.6), so the app is higher.
  - **W2, the circumferential line load:** 1.5·(√(fL² + fC²) + fA); Kellogg's is √(fL² + (1.5·fC)²) + 1.5·fA, never
    higher. The app follows Kellogg (13.8 against 12.4 MPa bending at the trunnion here).
  - **W3, the pad's edge:** the workbook bends on pipe + pad there too; Kellogg p. 1 takes the pipe alone beyond the
    pad. The app follows Kellogg: its bending at the pad's edge is 1.6 times the workbook's here.
  - **W4:** the workbook adds pressure to the hoop row only; the app checks SL with P·R/2T as well.
- With the app's (Kellogg's) rules the example fails at the trunnion (SC 252.6 against 206.84 MPa); the workbook
  passes it there (195.2) and fails it at the pad's edge (218.7). The difference is W1, the thick-wall pressure term.

### Against the owner's second CRF trunnion workbook (R5.1, T11 and T12)

The owner's second trunnion workbook (CRF-4-1, Enhanced stress report sample) names Kellogg's *Design of Piping
Systems* as its basis. Its example: a 406.4 × 12.7 trunnion on a 508 × 12.7 pipe with a 12.7 mm pad, no corrosion, no
mill tolerance, P 7.8 MPa, Sh 219 MPa, FL 34 kN, FC 7 kN, FA 7.5 kN at 896 mm. The owner chose Kellogg 3810's printed
pages as the method (2026-12-21, "Kellogg 3810 pages"), so this workbook is a benchmark, not the method.

- **The same as the app (T11, 1e-9):** the line loads fL, fC, fA; the bending term along the pipe,
  1.17 (fL + 1.5 fA) √R / t^1.5 = 35.49 MPa; the trunnion's bending √(ML² + MC²)/Z = 20.75 MPa.
- **Its own conventions (T12)** reproduce all 9 of its results to 1e-9:
  - **X1:** no mill tolerance; t = pipe wall − corrosion + pad. The app takes off the mill tolerance as typed.
  - **X2, around the pipe:** 2.34·fC only (fL left out), plus 1.5·1.17·fA. Kellogg 3810 (the app) uses
    √(fL² + (1.5 fC)²) + 1.5 fA, combined as the shoe check does (K3): bending 37.1 MPa against the workbook's 15.4.
    Read strictly, Kellogg p. 7 note 2 would take fL and fC apart here (fL ≥ 3 fC): 11.9 MPa.
  - **X3, pressure:** on the pipe plus the pad, P·R/2t and P·R/t (39 and 78 MPa). Kellogg pp. 1, 2 and 13 (the app,
    and the shoe's K1) take the pipe wall alone: 78 and 156 MPa. This is the largest difference.
  - **X4, allowable:** 1.5·Sh = 328.5 MPa with no limit. The app holds it to Kellogg's 206.84 MPa (Table B).
  - **X5, the trunnion:** bending only. The app (and the Rev A workbook) adds |FA|/A.
- Result on the same inputs: the app's SC is 193.1 MPa against the workbook's 93.4 MPa around the pipe; both pass
  their own allowables (206.84 and 328.5 MPa).

## The shell FE (`trunnion-fe.js`)

The pipe and the trunnion tube as thin shells (CST + DKT, the LAFEA.4 shell core; the shared solver unchanged):

- the pipe clamped at both ends; a polar patch round the trunnion whose first ring is the true intersection of the two
  mid-surfaces (s = Rm·asin(rt·cos φ/Rm), x = rt·sin φ), rings by offset along the shell (fine at the toes, the toes
  exact), blended into the structured grid of the rest of the pipe;
- the pad as one shell with the pipe out to its edge; a hollow trunnion on the pipe wall, a solid one as a stiff tube
  with a near-rigid plug under it;
- the tube's foot and the pipe's first ring joined by exact rigid links (the shoe model's `groupTransform`), the tube's
  end a rigid cap where six unit cases go in (FA, FL, FC at the end; ML, MC, MT on the cap), one factorisation
  (nested dissection, as the shoe);
- read: the IIW hot spot (from 0.4·t and 1.0·t beyond the toe) at the four WRC axis points, outside and inside, at the
  weld toe and the pad's edge, with the pipe's own beam stress (from the model's section forces away from the trunnion)
  taken away; the cap's rotations for the flexibility.

Limits (on the tab, numbered): thin shells, no weld bead, pad one with the pipe, solid trunnion as a stiff tube, the
trunnion's mid radius at most 0.95 of the pipe's mean radius, no pressure.

### Benchmark: EPRI TR-110162 flexibility

EPRI TR-110162 (1998), *Stress Indices for Straight Pipe with Trunnion Attachments*, section 7: regression equations
for the local flexibility factor k (eq. 6-4: k = (φ_FE − φ_beam)·E·It/(M·do)) from 22 shell FE models, D/T 19–49,
d/D 0.34–0.85, d/t 9–49, standard deviation about 2 to 3 % against its own FE. Its models: a 10.00 in pipe, 19.5 in
from the junction to each end. The table values are not reproduced here (copyright); the regression equations are.

Six trunnions on that pipe (both ends clamped, arm 14 in, mesh level 1). **Criterion set before the run:** each k
within 15 % of the regression.

Run again on 2026-12-22 with the shell core's repaired rotation rule (docs/SHELL-NORMAL-ROTATION.md); the last column is the
run of 2026-12-19.

| Case | D/T | d/D | d/t | k in-plane FE / EPRI | k out-of-plane FE / EPRI | k torsion FE / EPRI | Before |
|---|---|---|---|---|---|---|---|
| E1 | 39 | 0.44 | 18 | 4.97 / 5.09 (−2.3 %) | 19.6 / 19.2 (+2.0 %) | 0.630 / 0.657 (−4.1 %) | −11.5 / −5.1 / −7.9 % |
| E2 | 26.4 | 0.66 | 22.7 | 2.55 / 2.58 (−1.2 %) | 9.29 / 8.79 (+5.7 %) | 0.631 / 0.641 (−1.6 %) | −9.8 / −2.1 / −5.4 % |
| E3 | 19 | 0.81 | 23.8 | 1.58 / 1.61 (−2.0 %) | 4.53 / 4.36 (+4.1 %) | 0.593 / 0.595 (−0.4 %) | −11.8 / −4.7 / −4.8 % |
| E4 | 39 | 0.77 | 15 | 5.81 / 6.03 (−3.7 %) | 24.5 / 24.1 (+1.9 %) | 1.300 / 1.289 (+0.9 %) | −8.9 / −3.1 / −3.0 % |
| E5 | 26.4 | 0.34 | 15.2 | 2.57 / 3.36 (**−23.5 %, miss**) | 7.09 / 9.17 (**−22.7 %, miss**) | 0.388 / 0.424 (−8.3 %) | −36.6 / −31.7 / −13.5 % |
| E6 | 39 | 0.64 | 14.3 | 6.30 / 6.18 (+2.0 %) | 27.7 / 25.6 (+8.1 %) | 1.106 / 1.095 (+1.1 %) | −4.0 / +2.8 / −2.9 % |

**16 of 18 within 15 %**, as before, and the 16 are now within 8.3 % (13.5 % before). E5, the smallest trunnion at the
regression's lower end, misses in-plane and out-of-plane. It is reported as a miss.
All four trunnions past β 0.5 (E2, E3, E4, E6) pass.

**Why E5 stays a miss (ADV/JNC-08, 2026-12-22).** The same model was run in CalculiX 2.21 (S8R, two meshes that agree
within 0.1 point):

| E5 against EPRI's formula | k in-plane | k out-of-plane | k torsion |
|---|---|---|---|
| This FE before the repair | −36.6 % | −31.7 % | −13.5 % |
| This FE now | −23.5 % | −22.7 % | −8.3 % |
| CalculiX | −16.6 % | −18.5 % | −7.4 % |

So in-plane, about 17 of the old 37 points are the gap between an independent shell solver and EPRI's formula, about 13
were the shell core's rotation rule (now repaired) and about 7 are this element (no transverse shear, and a stiff
membrane triangle). The 15 % criterion cannot be met at d/D 0.34 by a better element alone: CalculiX misses it too. The
gap follows d/D and hardly d/t. EPRI's in-plane formula gives d/D almost no weight (exponent 0.058):

| Trunnion on the D/T 26.4 pipe | d/D | d/t | k in-plane, FE against EPRI | k out-of-plane | Before |
|---|---|---|---|---|---|
| 6.625 × 0.28 in (E2) | 0.66 | 22.7 | −1 % | +6 % | −10 / −2 % |
| 5.5 × 0.216 in | 0.55 | 24.5 | −3 % | +2 % | −14 / −7 % |
| 4.5 × 0.216 in | 0.44 | 19.8 | −10 % | −7 % | −22 / −16 % |
| 3.5 × 0.216 in (E5) | 0.34 | 15.2 | −24 % | −23 % | −37 / −32 % |
| 3.5 × 0.14 in | 0.35 | 24.0 | −24 % | −24 % | −38 / −34 % |
| 3.5 × 0.30 in | 0.33 | 10.7 | −25 % | −24 % | −38 / −32 % |

- Not the mesh: level 2 gives E5 −21.9, −21.7 and −10.0 %.
- k is the small difference between the FE rotation and the trunnion's beam rotation, so a small error in either moves k a
  lot when the trunnion is small.
- What it means for use: the FE's flexibility is within 10 % of EPRI for d/D 0.44 and above. Below that EPRI's formula
  gives a higher k than two shell solvers do; the table rows behind it (copyright, not read here) would settle it.

### Beside the nozzle cross-check

At β 0.32 (a solid 4 in trunnion on a 12 in pipe, the same pipe length), where the saddle hardly differs from the
circle, against the existing rigid-plug model: the same signs at every point, 0.1 to 5.9 % apart (1.8 to 10.9 % before 2026-12-22) (the two read their
points differently: extrapolation to the edge against the IIW hot spot). Frozen in the check.

### Mesh study

On the tab's example (β 0.73 on the FE's wall): from level 1 to level 2 the flexibilities move under 3 % and the
governing hot spots under 10 % (10,604 / 17,600 / 36,122 unknowns; about 4, 8 and 20 s in Node).

## Not done yet

- A published worked example of Kellogg's trunnion pages (3810 pp. 12–13): the owner's private copy has them; the
  app uses pages 1 to 7 only, as the shoe does.
- Several load cases and a load table (the shoe has them).
- Done in roadmap R5.1 (docs/TRUNNION-RECORD.md): the sketch, the trunnion in the project file, the weld at the pipe
  (TRN-001 VR-01 to VR-03), "Input required" for a blank input, and the validation record with its benchmark cases
  (`scripts/wrc-pipe-trunnion-suite-check.mjs`).
- E5's miss against EPRI: explained above. EPRI's own table rows for d/D near 0.34, or another published flexibility source
  for small trunnions, would settle how far its formula is off there.
