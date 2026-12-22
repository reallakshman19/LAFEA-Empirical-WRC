# Stress categories at a junction (roadmap 1.2)

What the app does with the shell FE's section forces: it sorts them into Pm, PL, Pb and Q and holds them to the
ASME VIII-2 Part 5 limits. It is a cross-check. No WRC 537 result, solver or frozen value changes.

## 1. Rows

Rows of ASME BPVC Section VIII Division 2, Part 5, Table 5.6, confirmed by the owner on 2026-12-22. **The edition is
not recorded, and the row names were not checked against the printed table: do that before relying on them.**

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
| Occasional | the same as sustained, times the factor k entered |
| Operating | PL + Pb + Q to S_PS |
| Skirt, thermal | Q to S_PS |

- For a sustained or occasional load the shell bending counts as primary. That is **the app's conservative rule, not the
  table's**, and the page says so. It is the rule the WRC 537 tab already had.
- S_PS is the value entered, or 3·S. The code takes the larger of 3·S and 2·Sy, with conditions.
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
| A | 36.25 | 31.84 | 0.88 | 72.67 | 84.00 | 1.16 |
| B | 35.36 | 32.60 | 0.92 | 66.32 | 74.89 | 1.13 |
| C | 36.23 | 40.70 | 1.12 | 60.14 | 72.68 | 1.21 |
| D | 34.79 | 28.43 | 0.82 | 65.43 | 65.20 | 1.00 |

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

## 6. Not covered

- The Trunnion, Shoe and Branch tabs: their FE returns hot-spot stresses only, so it has to give the section at the weld
  toe as well.
- Ratcheting, plastic collapse and fatigue; Sy, and the conditions on S_PS.
- The mechanical loads on a skirt.

## 7. Checks

`scripts/lafea-stress-categories-check.mjs`, its falsifiers (20), and `scripts/wrc-nozzle-categories-check.mjs`, which
holds the FE column of section 5 to 1 %.
