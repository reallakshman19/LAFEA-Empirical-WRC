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
within 15 % of the regression. Values below are with the tube element length capped at 0.1·d (roadmap step 0.4,
2026-12-22; see "Tube mesh default" below); the earlier values are in that section.

Run again on 2026-12-22 with both of that day's changes: tube elements at most 0.1·d (roadmap step 0.4, PR 124) and the
shell core's repaired rotation rule (docs/SHELL-NORMAL-ROTATION.md). The last two columns are the tube cap alone and the
run of 2026-12-19 (k in-plane / out-of-plane / torsion against EPRI).

| Case | D/T | d/D | d/t | k in-plane FE / EPRI | k out-of-plane FE / EPRI | k torsion FE / EPRI | Tube cap alone | 2026-12-19 |
|---|---|---|---|---|---|---|---|---|
| E1 | 39 | 0.44 | 18 | 5.01 / 5.09 (−1.5 %) | 19.6 / 19.2 (+2.2 %) | 0.630 / 0.657 (−4.1 %) | −10.7 / −4.9 / −8.2 % | −11.5 / −5.1 / −7.9 % |
| E2 | 26.4 | 0.66 | 22.7 | 2.56 / 2.58 (−0.7 %) | 9.30 / 8.79 (+5.8 %) | 0.631 / 0.641 (−1.5 %) | −9.4 / −2.0 / −5.5 % | −9.8 / −2.1 / −5.4 % |
| E3 | 19 | 0.81 | 23.8 | 1.58 / 1.61 (−1.6 %) | 4.54 / 4.36 (+4.2 %) | 0.593 / 0.595 (−0.3 %) | −11.5 / −4.6 / −4.8 % | −11.8 / −4.7 / −4.8 % |
| E4 | 39 | 0.77 | 15 | 5.82 / 6.03 (−3.6 %) | 24.5 / 24.1 (+2.0 %) | 1.301 / 1.289 (+0.9 %) | −8.8 / −3.1 / −3.0 % | −8.9 / −3.1 / −3.0 % |
| E5 | 26.4 | 0.34 | 15.2 | 2.67 / 3.36 (**−20.7 %, miss**) | 7.19 / 9.17 (**−21.7 %, miss**) | 0.387 / 0.424 (−8.5 %) | −33.6 / −30.6 / −14.7 % | −36.6 / −31.7 / −13.5 % |
| E6 | 39 | 0.64 | 14.3 | 6.31 / 6.18 (+2.2 %) | 27.7 / 25.6 (+8.2 %) | 1.107 / 1.095 (+1.1 %) | −3.8 / +2.8 / −3.0 % | −4.0 / +2.8 / −2.9 % |

**16 of 18 within 15 %**, as before, and the 16 are now within 8.5 % (14.7 % with the tube cap alone). E5, the smallest
trunnion at the regression's lower end, misses in-plane and out-of-plane. It is reported as a miss.
All four trunnions past β 0.5 (E2, E3, E4, E6) pass.

**Looking into E5 (2026-12-19, after the criterion was applied; nothing refitted; with the earlier tube mesh and the
rotation rule used before 2026-12-22, so each in-plane gap below is about 16 points smaller now).** On the same pipe (D/T 26.4) the
gap grows steadily as the trunnion gets smaller, and hardly depends on anything else:

**Why E5 stays a miss (ADV/JNC-08, 2026-12-22).** The same model was run in CalculiX 2.21 (S8R, two meshes that agree
within 0.1 point):

| E5 against EPRI's formula | k in-plane | k out-of-plane | k torsion |
|---|---|---|---|
| This FE before the repair | −36.6 % | −31.7 % | −13.5 % |
| This FE, rotation repaired, earlier tube mesh | −23.5 % | −22.7 % | −8.3 % |
| This FE now (repaired, tube elements at most 0.1·d) | −20.7 % | −21.7 % | −8.5 % |
| CalculiX | −16.6 % | −18.5 % | −7.4 % |

So in-plane, about 17 of the old 37 points are the gap between an independent shell solver and EPRI's formula, about 13
were the shell core's rotation rule (now repaired), about 3 the long tube elements (now at most 0.1·d) and about 4 are
this element (no transverse shear, and a stiff membrane triangle). The 15 % criterion cannot be met at d/D 0.34 by a better element alone: CalculiX misses it too. The
gap follows d/D and hardly d/t. EPRI's in-plane formula gives d/D almost no weight (exponent 0.058):

| Trunnion on the D/T 26.4 pipe (rotation repaired, earlier tube mesh) | d/D | d/t | k in-plane, FE against EPRI | k out-of-plane | Before |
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

### Tube mesh default (roadmap step 0.4, 2026-12-22)

The branch model found that tube elements longer than about a tenth of the tube's diameter lock in bending (CST
triangles act as webs) and made a small branch's tube up to 25 % stiffer than a beam (docs/BRANCH.md, finding 1). The
trunnion model then split its tube into a fixed 10, 14 or 18 steps (mesh level 0, 1, 2), which on a short, small
trunnion gives elements of about 0.3·d. The default is now the finer of those steps and 0.1·d, as the branch model.

What it changed (level 1, EPRI's 10 in pipe; "old" is the earlier default, reproduced with a large `tubeStep`):

| | E1 | E2 | E3 | E4 | E5 | E6 |
|---|---|---|---|---|---|---|
| k in-plane, old / new | 4.50 / 4.54 | 2.33 / 2.34 | 1.42 / 1.43 | 5.49 / 5.50 | 2.13 / 2.23 (+4.7 %) | 5.93 / 5.94 |
| k out-of-plane, old / new | 18.2 / 18.3 | 8.60 / 8.61 | 4.15 / 4.16 | 23.3 / 23.3 | 6.27 / 6.37 (+1.6 %) | 26.3 / 26.3 |
| k torsion, old / new | 0.605 / 0.603 | 0.606 / 0.606 | 0.567 / 0.567 | 1.251 / 1.250 | 0.366 / 0.361 (−1.4 %) | 1.063 / 1.062 |
| unknowns, old / new | 16,090 / 20,250 | 14,990 / 16,910 | 14,820 / 16,100 | 14,820 / 16,100 | 17,340 / 24,060 | 15,310 / 17,230 |

- **The stiffening was real but small here: about 5 % on E5's in-plane k, under 1 % elsewhere.** It explains about
  3 points of E5's 37 % in-plane gap; E5 still misses (−33.6 % in-plane, −30.6 % out-of-plane). The 25 % from the
  branch model came from longer tubes; the trunnion's arm of 14 in on a 3.5 in tube gives shorter elements.
- **The stresses the tab uses do not move:** the governing hot spots under FA, ML and MC change by under 0.5 % on E5
  and the tab's example, and the nozzle cross-check at β 0.32 reads the same to 0.01 MPa.
- **Convergence along the tube.** On E5 at level 1, halving the cap again (0.05·d) moves in-plane k by +0.6 % and
  out-of-plane by +0.2 %, so 0.1·d is converged for bending. Torsion keeps falling as the tube is refined (0.366,
  0.361, 0.339 for the old default, 0.1·d and 0.05·d), so the torsion k is not yet converged along the tube; at 0.05·d
  E5's torsion would be −20 % against EPRI. Recorded, not chased here. Chased on 2026-12-24: the drift is in
  the tube's own twist, not the joint, and 0.1·d can stay ([FE-ACCURACY.md](FE-ACCURACY.md), section 4).
- The tab's example (β 0.73): in-plane k at levels 0, 1, 2 is 0.305, 0.303, 0.299 (was 0.285, 0.294, 0.297), so the
  three levels now agree within 2 % (was 4 %). Unknowns 12,284 / 19,200 / 37,082 (was 10,604 / 17,600 / 36,122).
- Against CalculiX (tools/calculix, the trunnion case): every k moves towards CalculiX or stays. The example's in-plane
  k goes from −33.5 % to −31.6 %, out-of-plane from −27.1 % to −26.0 %, E1 in-plane from −13.7 % to −12.9 %; the hot
  spots move under 0.2 points. The two example values moved past the gate's 1 point, so the trunnion entries in
  `tools/calculix/recorded-misses.json` and the trunnion rows of the results page were re-recorded from the app with
  the new default (CalculiX's own numbers unchanged). E1 in-plane over the three meshes is now 4.538, 4.542, 4.569 (was
  4.452, 4.501, 4.547; CalculiX 5.216): the app is still stiffer, which the shell core handover
  (tools/calculix/HANDOVER-SHELL-CORE.md) puts down mostly to the shell core, not the tube mesh.

### Beside the nozzle cross-check

At β 0.32 (a solid 4 in trunnion on a 12 in pipe, the same pipe length), where the saddle hardly differs from the
circle, against the existing rigid-plug model: the same signs at every point, 3.7 to 10.0 % apart (the two read their
points differently: extrapolation to the edge against the IIW hot spot). At C and D it was 0.1 to 2.1 % until 2026-12-24, when the
toe there moved (next section); the plug model still has its edge further round the pipe. Frozen in the check.

### Mesh study

On the tab's example (β 0.73 on the FE's wall): from level 1 to level 2 the flexibilities move under 3 % and the
hot spots along the pipe under 10 %, as do the governing ones with a 114.3 mm trunnion on the same pipe (12,284 / 19,200 / 37,082 unknowns with the 0.1·d tube default).

## Where the weld toe is read (ADV-CCX's finding, approved by the owner 2026-12-23, changed 2026-12-24)

Beside the trunnion (C and D) the pipe falls away, so its outside surface meets the trunnion's at the angle asin(ro/Rs), Rs the
radius of the outside surface (of the pad, if there is one). The model had the toe half the tube's wall on from the weld line along
the mid-wall, as at A and B: further round the pipe, where the stress has already dropped. Against CalculiX solid models without
a weld (tools/calculix/solid, `sizes.json`) that read 6 to 69 % low. `toeBeside` now puts it where the surfaces meet. It is
geometry only: no factor, and the model, its solution and k are unchanged.

Stress round the pipe outside, app ÷ solid − 1, on the 18 sizes (`public/calculix/sizes.json`, CalculiX 2.21):

| Solid without a weld | FA before → now | MC before → now |
|---|---|---|
| No pad, Rm/T 10 and 20 (8) | -8 to -26 % → -4 to +3 % | -6 to -19 % → -3 to +3 % |
| No pad, Rm/T 3 and 5 (7) | -15 to -69 % → +4 to +17 % | -9 to -33 % → +6 to +15 % |
| Pad a third of the whole wall, d/D 0.55 (2) | -10 to -16 % → +13 to +20 % | -7 to -9 % → +11 to +18 % |
| Pad a third of the whole wall, d/D 0.75 (1) | -20 % → cannot be read | -14 % → cannot be read |

**Against a trunnion with its weld it now reads high, by a lot on thick walls.** The old place happened to be near where a real weld
ends. Stress across the toe on the 11 welded solids without a pad, main run: FA -7 to +26 % before, +10 to +57 % now; MC -5 to +38 %
before, +10 to +101 % now; ML unchanged at +6 to +60 %. That is the safe side.

CalculiX's own shells, read at the same new points, agree within 1.1 % at all four points tried (Rm/T 10, d/D 0.55).

- **Not moved:** A and B; the rigid-weld column of "How much the weld matters", which agrees with the solids where it is; the
  Branch tab, which was not part of the approval.
- **Sometimes there is nothing to read.** On a large trunnion or a thick pad the first reading point falls inside the shells' own
  weld line: from a pad of about 20 % of the whole wall at d/D 0.75, 40 % at 0.65, never up to 60 % at 0.55 (tube wall half the
  pipe's). The tab's own example (d/D 0.74, pad 32 %) is one. Those points then have no number, and the tab, its stress
  categories, the fatigue screen, the weld comparison and the modeller name no governing stress: what is left may not hold it.
- **It converges less often.** The stress is steeper nearer the weld. With a 114.3 mm trunnion on the example's pipe and pad, the
  weld rows pass on three meshes before and not after, so the fatigue screen gives no verdict there more often.
- **With a pad the tab warns.** No padded trunnion with its weld can be compared at the new place: the one solved, the tab's
  example, cannot be read. At the old place it read 13 % low under MC.

Check: `scripts/wrc-trunnion-toe-check.mjs`, 17 falsifiers.

## How much the weld matters (roadmap 1.3, ADV/JNC-06, 2026-12-23)

The section "How much the weld matters" on the tab, as on the Branch tab (docs/BRANCH.md section 3), solves the same trunnion
twice on request, each on up to three meshes: joined at the weld line, and rigid over the fillet weld's leg (`weldLink`
'LINE' and 'RIGID'). It shows both side by side with a dimensioned section, convergence verdicts and plots, and adds a
section 7 to the printed record. The tab's own FE and every hand number are unchanged.

- The leg is the one typed under "Weld at the pipe". The app holds no leg for a trunnion, so a blank one is "Input
  required" and nothing is filled in. The weld's limits are not needed for this.
- k is EPRI TR-110162's (eq. 6-4), the same whatever the loads. It is not given for a solid trunnion.
- The hot spots are put together for the loads typed as the FE table is, but from the weld's own toe at the end of the leg, so
  they differ from that table; beside the trunnion the weld-line joint's toe is where the outside surfaces meet, a leg further out
  (the section above), and the rigid weld's stays half the tube's wall and the leg on. New loads need no new solve. None is given where a narrow pad puts the outer reading point
  past the pad's edge, or while a load is blank.

Mesh 2, a 6 mm leg, the example's loads, joined at the line → rigid:

| | k in-plane / out-of-plane / torsion | Weld toe along / around the pipe, MPa | Weld toe, stress intensity, MPa | Pad's edge along / around, MPa |
|---|---|---|---|---|
| The tab's example (thick pipe, with its pad) | 0.37→0.17 / 0.51→0.29 / 0.30→0.13 | 5.1→6.5 / 6.9→7.5 | 9.0→8.9 | 2.0→1.9 / 5.9→5.1 |
| 168.3 × 7.11 on 273 × 9.27, no pad, no corrosion | 3.64→2.85 / 16.19→12.77 / 0.72→0.66 | 110.8→100.9 / 215.6→282.2 | 215.2→282.2 | |

The rigid column was run again on 2026-12-25, when that weld was let twist round the joint (docs/FATIGUE.md section 11).
So a rigid weld lowers k by 8 to 22 % on the thin pipe and raises its largest hot spot by about a third. On the thick example
k is close to 0, so its 43 to 57 % are small changes in rotation. Before that change, **5 of these 28 numbers pass the page's convergence
check;** the others are marked "Not converged". On the third mesh the thin pipe's move by up to 3.7 %, the example's by up
to 11.9 % (torsion k, rigid). Read the differences as sizes, not exact values. No published test or model with this weld was
found to compare with.

Screens: [before](trunnion-joint/before.png), [the example](trunnion-joint/after-pad.png),
[the thin pipe](trunnion-joint/after-nopad.png), [the record](trunnion-joint/record.png). Code: `trunnion-joint*.js` on the
shared `src/app/joint/`, which the Branch tab uses too. Checks: `scripts/wrc-trunnion-joint-check.mjs`, its 15 falsifiers, and
`scripts/wrc-trunnion-joint-solve-check.mjs`.

## Not done yet

- A published worked example of Kellogg's trunnion pages (3810 pp. 12–13): the owner's private copy has them; the
  app uses pages 1 to 7 only, as the shoe does.
- Several load cases and a load table (the shoe has them).
- Done in roadmap R5.1 (docs/TRUNNION-RECORD.md): the sketch, the trunnion in the project file, the weld at the pipe
  (TRN-001 VR-01 to VR-03), "Input required" for a blank input, and the validation record with its benchmark cases
  (`scripts/wrc-pipe-trunnion-suite-check.mjs`).
- E5's miss against EPRI: explained above. EPRI's own table rows for d/D near 0.34, or another published flexibility source
  for small trunnions, would settle how far its formula is off there.
