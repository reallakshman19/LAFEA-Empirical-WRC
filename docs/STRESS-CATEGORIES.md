# Stress categories at a junction (roadmap 1.2)

What the app does with the shell FE's section forces: it sorts them into Pm, PL, Pb and Q and holds them to the
ASME VIII-2 Part 5 limits. It is a cross-check. No WRC 537 result, solver or frozen value changes.

## 1. Rows

Rows of ASME BPVC Section VIII Division 2, **2025 edition**, Part 5, Table 5.6, confirmed by the owner on 2026-12-22;
the owner named the edition on 2026-12-23. **The row names were not checked against the printed table: do that before
relying on them.** The page says so with every result.

| Junction | Row | Membrane | Bending |
|---|---|---|---|
| Nozzle, shell side | Any shell or head: near nozzle or other opening | PL | Q |
| Trunnion, lug or shoe, and a pad's edge (pipe or shell side) | The same row, by analogy: the table names no welded attachment | PL | Q |
| Skirt to head, mechanical load or pressure | Cylindrical shell: junction with head or flange | PL | Q |
| Skirt to head, thermal | Any shell or head, any location: temperature difference between shell and head | Q | Q |

The page names the row on every result, and says "by analogy" where it is one. The mechanical skirt row is in the
module but not used yet: the skirt FE has temperatures only.

Not classified: the nozzle neck (the shell FE has a near-rigid plug and no neck wall), and a bare pipe on a bearing
(no junction).

## 2. Stresses

- Shell: membrane = N/t, bending = 6·M/t², both surfaces, the stress normal to the wall taken as zero.
- Solid wall (the skirt): membrane = (1/t)·∫σ dx, bending = (6/t²)·∫σ·x dx, for the three normal components; the shear
  has a membrane part only.
- Stress intensity is Tresca, as on the WRC 537 tab. VIII-2 Part 5 itself uses von Mises; Tresca is never lower.
- A design pressure adds p·Rm/T around and p·Rm/(2T) along to every section, as on the WRC 537 tab.
- The sections are at the junction. IIW hot-spot stresses are read further out and are for fatigue: the two are never
  mixed.

## 3. Limits

| Load type | Checks |
|---|---|
| None set | Pm to S; PL to 1.5·S; PL + Pb + Q to S_PS |
| Sustained | Pm to S; PL to 1.5·S; PL + Pb to 1.5·S |
| Occasional | the same as sustained, times the factor k entered (section 9: 1 if blank on the WRC 537 tab) |
| Sustained, at a pad's edge on the WRC 537 tab | Pm to S; PL to 1.5·S; PL + Pb + Q to S_PS |
| Occasional, at a pad's edge on the WRC 537 tab | Pm to k·S; PL to k·1.5·S; PL + Pb + Q to S_PS, which k does not raise |
| Operating | PL + Pb + Q to S_PS |
| Skirt, thermal | Q to S_PS |

- For a sustained or occasional load the shell bending counts as primary. That is **the app's conservative rule, not the
  table's**, and the page says so. It is the rule the WRC 537 tab already had.
- **At a pad's edge the WRC 537 tab follows the table's row since 2026-12-28,** for WRC 537 and the shell FE alike: the owner's choice ("Use the
  ASME limits"), asked because on case 1A of [WRC-TAB1-REVIEW.md](WRC-TAB1-REVIEW.md) WRC 537 passed and the FE failed. The row is used by analogy and **was not yet compared with the
  printed table**; the tab and the report say so. Set "Load bending stress" to Pb to keep 1.5·S there. A nozzle, trunnion or lug where it meets the shell
  (with a pad: shell and pad together), the pipe shoe tab, the Trunnion tab and the modeller keep the app's own rule. Section 6 has what it changes.
- S_PS is the value entered, or 3·S. The code takes the larger of 3·S and 2·Sy, with conditions. Since 2026-12-28 it can be entered on the trunnion, shoe and
  skirt tabs as well (ADV/FEA-92); there it limits PL + Pb + Q or Q and nothing else, and the prints show it as typed.
- Without S (or without k for an occasional load) the page shows INPUT_REQUIRED: stresses, no limits, no verdict.
- A category whose FE number has not passed its three-mesh convergence check reads "Within, unconfirmed" or "Over,
  unconfirmed", with a warning.

## 4. Closed forms

| Case | Agreement |
|---|---|
| Thin cylinder, p·Rm/t | exact |
| Thick cylinder (Lamé, ro/ri = 2), exact stresses linearised: hoop membrane p·ri/t, radial, axial, bending | 1e-9 |
| The same cylinder solved by the axisymmetric FE | 0.2 % |
| The skirt's own linearised sections against this module's | 1e-9 |
| WRC 537's stresses in, the WRC 537 tab's code check out | 160 checks the same |

Lamé bending: (6/t²)·B·[ln(ro/ri) − rm·(1/ri − 1/ro)], with σθ = A + B/r².

## 5. The γ = 5 nozzle, point by point

Shell 220 × 20 mm, nozzle radius 17.7 mm, all six loads, no pressure. Stress intensity in MPa, on the mesh the tab shows.
No acceptance band was set: at Rm/T = 5 both methods are outside thin-shell territory.

| Point | PL, WRC 537 | PL, FE | FE/WRC | PL + Pb + Q, WRC 537 | PL + Pb + Q, FE | FE/WRC |
|---|---|---|---|---|---|---|
| A | 36.25 | 30.72 | 0.85 | 72.67 | 77.31 | 1.06 |
| B | 35.36 | 31.10 | 0.88 | 66.32 | 82.80 | 1.25 |
| C | 36.23 | 44.08 | 1.22 | 60.14 | 64.91 | 1.08 |
| D | 34.79 | 30.01 | 0.86 | 65.43 | 77.24 | 1.18 |

Since 2026-12-25 the nozzle is solved at its true place, 80 mm along this 300 mm shell; it had been solved as if 80 mm from the other end
(docs/VESSEL-MESH.md section 5). Before, the FE columns were A 32.33 / 85.77, B 32.61 / 75.40, C 41.20 / 73.34, D 27.57 / 64.60, and PL + Pb + Q
governed at A; it now governs at B. The highest value moves by 3 %, single points by up to 20 %: the ends are close on so short a shell.

Since 2026-12-23 the round attachment's plug is 10 walls thick in place of 4 (`ROUND_FE_OPTIONS`, src/app/wrc/vessel-fe.js;
the owner's approval of ADV/CCX's request). With 4 walls the FE columns were A 31.84 / 84.00, B 32.60 / 74.89,
C 40.70 / 72.68, D 28.43 / 65.20. PL still governed at C and PL + Pb + Q at A.

These are with the shell core's repaired rule for the rotation about the wall's normal, the default since 2026-12-22
(docs/SHELL-NORMAL-ROTATION.md). PL now governs at C (at A before).

**Before the repair, point B was too low, and it was the shell FE.** With the rule used until 2026-12-22:

| Point | PL, FE | FE/WRC | PL + Pb + Q, FE | FE/WRC |
|---|---|---|---|---|
| A | 39.31 | 1.08 | 85.64 | 1.18 |
| B | 21.00 | **0.59** | 55.03 | 0.83 |
| C | 36.91 | 1.02 | 65.50 | 1.09 |
| D | 30.56 | 0.88 | 60.21 | 0.92 |

Its PL at B fell as the mesh was refined (22.65, 21.00, 15.41 MPa) and the convergence check failed it, and PL at A too.

- Under the longitudinal moment alone, symmetry makes the membrane shear at A and B zero. The old rule gave 4.23 MPa at
  A on the shown mesh, growing with refinement (3.70, 4.23, 5.29). It added at A and took away at B.
- The cause was the one found for the branch and trunnion flexibility: how the shell core filled in the rotation about
  the wall's normal. With the repair that shear is 0.06 MPa and the points come out evenly (the first table).

At a thick shell like this one, a low PL at one point is still not evidence of margin where the WRC 537 value is higher.

## 6. The Pipe trunnion and Pipe shoe tabs (2026-12-23)

**Read-out.** Their FE read hot spots only (0.4t and 1.0t, carried to the toe). It now also gives the stress at the toe
itself, on both surfaces, from the wall beyond the toe; the surfaces give the membrane and the bending. At the weld that
wall is the pipe and pad as one plate, at the pad's edge the pipe. No hot spot changed. The pipe's own beam stress is
taken away, as in the comparison with Kellogg on both tabs, so **check it with the piping**.

**The owner's choices, 2026-12-23:**

| | Pipe trunnion | Pipe shoe |
|---|---|---|
| Load type | none on the tab: the row as written. "Thermal case": the range limit only | sustained, hydrotest, blast and other: the sustained rule. Occasional: the same with k = the case's allowable ÷ Sh. Thermal: the range limit only |
| S | the tab's Sh | the tab's Sh |

Sh is a B31.3 allowable of the pipe, **not a VIII-2 allowable**; the page says so. A blank Sh, pressure or trunnion load
gives Input required. An occasional allowable below Sh is refused: k is 1 or more.

**Stresses.** Pressure adds p·Rm/T around and p·Rm/2T along on the pipe's own wall, as Kellogg takes it. The trunnion's
loads keep their signs, at A, B, C and D of the weld and of the pad's edge. The shoe is read at every toe beside its plates
and pad, with WL and WC both ways; the page lists the sections that govern. The corners of plates are left out: the
stress there grows with the mesh.

**Examples, the shown mesh, MPa** (with the shell core's repaired rule, 2026-12-22; before: trunnion 213.2 and 219.0;
shoe 22.5 and 35.0, 51.0, 28.4 and 68.6; the convergence column was judged again with it on 2026-12-23):

| Case | Pm | PL | with Pb (or Q) | Limits | Convergence of the FE numbers |
|---|---|---|---|---|---|
| Shoe, sustained | 20.2 | 23.2 | 35.1 | 120, 180, 180 | passed (PL since 2026-12-25: it swings by 0.3 %) |
| Shoe, thermal | – | – | 52.0 | 360 | passed |
| Shoe, occasional | 20.2 | 30.9 | 71.8 | 159.6, 239.4, 239.4 | passed (both since 2026-12-25: they swing by 0.2 and 0.3 %) |

**The trunnion's example has no categories since 2026-12-24:** beside its trunnion the weld toe cannot be read
(docs/PIPE-TRUNNION.md, "Where the weld toe is read"), so the highest section is not known, and the tab says so. It had Pm 211.0, PL 213.5
and 220.5 with Q. It is over by its pressure alone, as Kellogg finds on the tab (252.6 against 206.8). Of the numbers not passed,
none moves more than 0.3 % between meshes, but their changes do not shrink steadily, which the shared rule (roadmap 1.1)
passes only for a swing of up to 2 % ([MESH-SWINGS.md](MESH-SWINGS.md)). For any other the page says "unconfirmed".

## 7. Not covered

- The Branch tab: it has no branch moments to enter, so its categories would be incomplete.
- Ratcheting, plastic collapse and fatigue; Sy, and the conditions on S_PS.
- The mechanical loads on a skirt.

## 8. Checks

`scripts/lafea-stress-categories-check.mjs`, its falsifiers (20), and `scripts/wrc-nozzle-categories-check.mjs`, which
holds the FE column of section 5 to 1 %. For section 6: `scripts/lafea-toe-categories-check.mjs`, its falsifiers (19), and
`scripts/wrc-toe-section-fe-check.mjs` (about 20 s).

## 6. The ASME limits at a pad's edge (2026-12-28)

`scripts/wrc-pad-edge-limits-check.mjs`. No stress changes. The worst ratio before and after; the review's cases, and case 1A with its loads multiplied:

The occasional rows are with k = 1.2, the app's own then; section 9 has them with 1.

| Case | WRC 537 before | now | shell FE before | now |
|---|---|---|---|---|
| 1A, sustained | passes, 0.89 | passes, 0.62 at the nozzle | **fails, 1.21** | **passes, 0.61** |
| 1A, operating | passes, 0.62 | the same | passes, 0.88 | the same |
| 1A, occasional | **fails, 1.23** | **passes, 0.89 at the nozzle** | fails, 1.79 | fails, 1.07 |
| 1A × 1.2, sustained | passes, 1.00 | passes, 0.70 at the nozzle | **fails, 1.39** | **passes, 0.69** |
| 1A × 1.2, occasional | fails, 1.42 | fails, 1.04 at the nozzle | fails, 2.09 | fails, 1.26 |
| 1A × 1.5, sustained | **fails, 1.16** | **passes, 0.83 at the nozzle** | **fails, 1.65** | **passes, 0.83** |
| 1A × 1.5, occasional | fails, 1.70 | fails, 1.25 at the nozzle | fails, 2.55 | fails, 1.53 |
| 1A × 2, sustained | fails, 1.44 | fails, 1.04 at the nozzle | fails, 2.09 | fails, 1.05 |
| 1B (no pad), all three | fails | the same | fails | the same |

- **A pass can turn into a fail** only where the S_PS typed is under 1.5·S (under k·1.5·S for an occasional case). Case 1A with S_PS = 200 MPa: sustained 0.89 to 0.92, occasional 1.23 to 1.52.
- **A case saved before** opens with its own inputs and is judged again, so it shows the new verdict. The file never held a verdict.
- **The new passes of case 1A against the solid models** (`tools/calculix/solid/README.md`, section 7; the solid with its real pressure stress, over 1.5·S for the membrane and 3·S for the whole): sustained 0.39 and 0.55, occasional
  0.44 (over k·1.5·S) and 0.85. Both pass.
- **A pass close to the limits rests on less than before.** Held to 1.5·S with the bending in it, WRC 537 never passed a pad whose solid was over 3·S in the load mixes tried. Held to these limits it can: the same section has the shares and the sizes.

## 9. The occasional factor k (2026-12-29)

`scripts/wrc-occasional-factor-check.mjs` and its falsifiers (13). On the WRC 537 tab an occasional case takes **k = 1 unless another is typed**, the owner's
choice ("Draft it"). It was 1.2, the rule of ASME VIII-1 UG-23(d) for wind and seismic loads. NozzlePRO's release notes of August 2014, page 10, say
the 2013 edition of VIII-2 uses 1 by default (Table 5.3), and that some readings of ASCE 7-10 allow 1.2. **That is a published description, not the printed table: compare
Table 5.3 before relying on either.** No stress changes, and a typed 1.2 works as before.

| Case (docs/WRC-TAB1-REVIEW.md) | WRC 537 tab with 1.2 | with 1 |
|---|---|---|
| 1A, occasional | **passes, 0.89** | **fails, 1.07** |
| 1A, the nozzle's own wall checked with 3 mm of corrosion, occasional | **passes, 0.90** | **fails, 1.08** |
| 1A, load bending set primary, occasional | fails, 1.23 | fails, 1.47 |
| 1A × 0.9, occasional | passes, 0.82 | passes, 0.98 |
| 1A × 1.2, occasional | fails, 1.04 | fails, 1.24 |
| 1A × 1.5, occasional | fails, 1.25 | fails, 1.51 |
| 1B, occasional | fails, 2.07 | fails, 2.48 |

- **The rule behind the table:** an occasional case that passed at over 0.83 of a limit of S or 1.5·S now fails. A limit of S_PS never had k in it, so nothing moves where it governs.
- **The shell FE at 1A's pad edge** keeps its verdict: 1.07 of S_PS, which fails with either. Its membrane goes from 0.44 to 0.53 of the limit.
- **A case saved before keeps its 1.2.** The app wrote 1.2 into the box, so nearly every saved case holds it, and the app cannot tell whether anyone typed it. Its verdict does not change by itself:
  the input's line, the check and the print say so. Only a file from before the box existed takes 1.
- **Sustained and operating cases, and cases with no load type,** never used k.
- **Not changed:** the pipe shoe tab's second opinion by WRC 537 keeps 1.2, as its pipe is held to B31.3's Sh; the Trunnion tab has no k; the Branch tab has B31.3's own 1.33; the modeller asks for k.
