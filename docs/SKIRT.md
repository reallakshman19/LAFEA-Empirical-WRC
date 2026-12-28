# Vessel skirt: temperature, growth and junction stress (hand check and axisymmetric FE)

Empirical tab → **Vessel skirt**. Built 2026-12-20 on the owner's go-ahead (survey candidate 7, work-plan row ADV/FEA-24).
Code: `src/app/skirt/`. Checks: `scripts/wrc-skirt-hand-check.mjs`, `scripts/wrc-skirt-fe-check.mjs`. Browser:
`e2e/skirt-calculator.spec.js`.

## 1. The hand check: the CRF workbook

Source: the owner's CRF workbook "vessel skirt temp" (CRF-4-1, *Enhanced stress report / Sample 1*), formulas read with
openpyxl. The reference named on the sheet is K. Escoe, *Piping and Pipeline Assessment Guide*. The workbook's header
names a client and a project; they are not copied here.

| Step | Workbook |
|---|---|
| Inputs | Ta, T (top of skirt = the vessel's design temperature), K (1 fully insulated, 1.7 fireproofed, 2.7 not insulated), h, t, material CS or SS |
| Chart parameter | K·h/√t with h in ft and t in in |
| F | read from a digitised chart (69 points, K·h/√t 0 to 34, F in steps of 1/138), linear between points, held beyond 34 |
| Average temperature | ΔT' = ROUND(F, 3)·(T − Ta) in °F; T' = Ta + ΔT' |
| Growth | h·(ROUND(e(T'), 6) − ROUND(e(Ta), 6)), e from its expansion table (in/100 ft from 70 °F, CS and SS) |

The sample: Ta 25 °C, T 80 °C, K 1, h 3,250 mm, t 18 mm, CS → K·h/√t 12.666, F 0.17995, ΔT' 17.82 °F,
T' 94.82 °F = 34.9 °C, expansions 1.5857e-4 and 4.4722e-5, growth **0.3705 mm**. Reproduced to 1e-9 (check 1, W1).

Found in the workbook:
- One digitised point goes the wrong way: F rises from 14.5 to 15 (0.152 → 0.163). Kept as the workbook has it.
- Its guard says "check input" when T' is over 450 °C, but its expansion table stops at 450 °F (232 °C).
- The expansion table appears to be a code table (ASME B31.3's old Table C-1 values; not verified). It is not copied into
  this public repo: the app takes a mean coefficient α, filled from ASME II-D 2023 for the material chosen
  (`docs/ENGINEERING-DATABASE.md`) or typed. The start, 1.15e-5 /°C, is the slope of the workbook's
  carbon-steel column between 70 and 100 °F; with it the sample grows 0.3700 mm (the workbook's 6-decimal rounding of
  each expansion makes 0.3705).
- CRF's `vessel-skirt.js` uses an exponential decay e^(−K·x/h), not the workbook's chart; it is not used here.

## 2. What the chart is: fin theory

A skirt heated at its top edge and losing heat from its faces is a fin with an adiabatic base:
θ(x)/θ0 = cosh(m(h − x))/cosh(m·h), m² = h_c/(k·t) (h_c the film coefficient of both faces together, k the conductivity),
and its average is F = tanh(m·h)/(m·h). With m·h = c·K·h/√t (ft, in), **c = 0.444** is the best fit to the workbook's
table: RMS 0.0065 in F, worst point 0.026. An exponential decay fits 5.3 times worse (check 3). So K stands for
√(h_c/k) in chart units, and the FE takes its film from K: h_c/k = m²·t.

This fit was found while reading the workbook, before the FE tolerances below were written; it is a finding, not one of
the graded benchmarks.

## 3. Shell theory at the skirt's top

A long cylinder (Timoshenko): D·w'''' + (E·t/R²)·w = (E·t/R)·α·θ(x), θ from the fin, uniform through the wall; the vessel
holds the top at w = R·α·θ0 with no rotation. A rigid vessel, so an upper estimate of the bending at the top for that
temperature (sample: 38.2 MPa).

## 4. The FE

New code, `src/app/skirt/skirt-axi.js`: an axisymmetric eight-node quadrilateral (Q8) for steady heat conduction
(convection on edges, prescribed temperatures) and for linear thermoelasticity (thermal strain on the direct strains),
solved with LAFEA's RCM envelope Cholesky. No upstream solver was changed: the Advanced_Analysis axisymmetric solver
(PR 243) lists "no thermal strain" and is untouched, and no default anywhere moved.

The model (`skirt-fe.js`): the shell's bottom, a solid attachment ring of depth w (straight flange, skirt top and weld
joined), the 2:1 ellipsoidal head and the skirt, Q8 solids, 2 or 4 elements through each wall, graded away from the
junction. Heat: the vessel's inside at T, the skirt's faces losing heat to Ta (film from K, split equally), the rest
adiabatic. Stress: from that temperature above Ta, base held vertically, nothing else. About 0.2 s a mesh.

### Benchmarks (tolerances written 2026-12-20 10:14 Muscat, before the first FE run)

| | Benchmark | Tolerance | Result |
|---|---|---|---|
| W1 | Workbook sample, every intermediate | 1e-9 | pass (exact) |
| T1 | Radial conduction, hollow cylinder (500/520 and 100/200 mm) | 0.1 % of ΔT | pass: 1.3e-9, 2.0e-5 |
| T2 | Skirt as a fin (R 1000, t 18, h 3250; K 1 and 2.7) | 1 % of θ0, F 1 % | pass: 0.004 % / 0.03 %; F 0.010 % / 0.070 % |
| T3 | Long thick cylinder, log temperature, free ends (Timoshenko and Goodier §150) | σθ, σz 2 %; σr peak 3 % | σθ, σz pass (0.64 % inside, 0.12 % outside); **σr peak 3.48 %: a miss** |
| T4 | Thin cylinder (R 1000, t 10), imposed e^(−mx), top held at R·α·θ0, no rotation, vs shell theory | w 2 %; bending at x = t 5 %; hoop 3 % | pass: m 1/150 mm 0.18 %, 0.96 %, 1.76 %; m 1/500 mm 0.06 %, 0.87 %, 2.13 % |
| E1 | Every solve: equilibrium residual, heat in = out | 1e-8; 0.5 % | pass: 1.9e-11; 5.8e-12 |
| J1 | Junction model vs the rigid-vessel shell estimate | comparison only | 20.8 MPa = 0.54 × 38.2 |

The T3 miss: 8 Q8 elements through a wall as thick as the bore's radius; σr is small there (peak 29 MPa against σθ
210 MPa), so 3.5 % of it is 0.5 % of the hoop stress. Not retuned; frozen in the check so it cannot get worse.

**Its cause, 2026-12-23: the mesh.** σr's peak is off by 23.9, 3.48, 0.55 and 0.002 % with 4, 8, 16 and 32 elements, so it
converges on the closed form and is inside the 3 % from 16 elements. The benchmark keeps its 8 elements and its recorded
miss; the skirt model is not changed, because the miss does not reach it. On a skirt's wall (18 mm at 1,000 and 500 mm
inside radius) with the tab's 4 elements, σr's error is 0.07 and 0.13 % of the hoop stress. Held by part 3b of the check.

One bug in the check script, not the FE, was found and fixed on the first run: T1's heat input first summed the
prescribed nodes of both faces (heat in and out), giving zero.

### The workbook's sample on the FE (vessel inside radius 1,000 mm, shell and head 18 mm: example values, not in the workbook)

| | Coarse (2 through the wall) | Fine (4) |
|---|---|---|
| Skirt's top, mid-wall | 78.24 °C | 78.21 °C |
| F (workbook 0.1800, fin 0.1778) | 0.1724 | 0.1723 |
| Growth (workbook 0.3705 mm) | 0.3535 mm | 0.3532 mm |
| Axial bending linearised at the skirt's top (rigid-vessel estimate 38.2) | 21.24 MPa | 20.81 MPa |
| Membrane + bending intensity, half a wall below | 17.99 MPa | 17.75 MPa |
| Highest intensity in the skirt (a sharp corner; does not converge) | 17.1 MPa | 24.9 MPa |

The FE's skirt runs a little cooler than the chart because its top is below the vessel's temperature (heat has to cross
the ring). The bending at the top is about half the rigid-vessel estimate because the shell and head rotate.

## 5. Limits

Listed on the tab (`SKIRT_HAND_LIMITS`, `SHELL_ESTIMATE_LIMITS`, `SKIRT_FE_LIMITS`). In short: no openings, no hot box,
no fluid film, one film coefficient, constant properties, thermal stress only (no pressure, weight, wind or earthquake),
and a 3·S screen only when you enter S. α (one for the growth, one for the stress), E and ν come from ASME II-D 2023 or
are typed; the conductivity ratio comes from K.

## 6. The optional 3·S screen

The workbook has no allowable. On the owner's request (2026-12-20) the tab takes an optional allowable S and screens the
thermal stress range against 3·S: the FE's larger linearised membrane + bending intensity at the skirt's top and half a
wall below, and the rigid-vessel shell estimate. Thermal stress alone; for a real check add the primary stresses at the
same place. On the sample with S 138 MPa: FE 0.043 × 3·S, shell estimate 0.092 × 3·S. Basis in section 7.

Since 2026-12-28 an S_PS from the engineer's own copy of the code can be typed; it then takes the place of 3·S, on the page and in the record, and is named there as typed.

## 7. Basis found on the web (2026-12-20, on the owner's request)

| Point | What was found | Source |
|---|---|---|
| Published skirt temperature profiles | A 1963 paper treats the temperature gradient in skirts of hot vessels: bare, fireproofed and insulated skirts of three thicknesses, with a steady-state formula. Paywalled; its numbers were not read, so **no comparison was made**. Its three cases match the workbook's three K values, which suggests it as the chart's origin (an inference). Jawad and Farr's and Bednar's books were not reachable. | "Temperature Gradients in Skirt Supports of Hot Vessels", ASME *Journal of Engineering for Industry* 85(2), p. 219 (1963): [abstract page](https://asmedigitalcollection.asme.org/manufacturingscience/article-abstract/85/2/219/393565/Temperature-Gradients-in-Skirt-Supports-of-Hot) |
| The method is a fin | A forum answer treats the skirt as a 1-D fin, n = √(h·P / k·A), "any heat transfer book" | [Eng-Tips thread 199156](https://www.eng-tips.com/threads/heat-loss-of-the-vessel-skirt.199156/) |
| K = 1, 1.7, 2.7 | **No source found.** An online calculator uses the same three insulation choices ("Fully Insulated", "Fireback Insulation", "No Insulation") and K·h/t^0.5 with a correction factor, no source. An article gives F = 83.6 / (K·h/t^0.5 + 15.5) with K 1.0 (fire brick) and 1.6 (bare), units not stated, attributed by its author to "ASCE or UBC" and by a reader to "Kellogg's book"; with ft and in it gives F above 1 on the sample, so it is not the workbook's chart. | [piping-designer.com calculator](https://www.piping-designer.com/calcs/avgskirttemp.htm); [whatispiping.com](https://whatispiping.com/column-piping/) |
| What K means (inference) | In fin terms K stands for √(h_c/k). With steel at about 45 W/m·K, K = 1, 1.7, 2.7 mean a film over both faces of about 2.4, 7.0 and 17.7 W/m²·K: plausible for insulated, fireproofed and bare. | This record (sections 2 and 4) |
| Thermal stress is secondary; 3·S | "Thermal stresses are never classed as primary stresses"; primary-plus-secondary limits "assure shakedown to elastic action after a few repetitions of the loading". | ASME, *Criteria of the ASME Boiler and Pressure Vessel Code for Design by Analysis in Sections III and VIII, Division 2* (1969), [MIT OCW copy](https://ocw.mit.edu/courses/22-314j-structural-mechanics-in-nuclear-power-technology-fall-2006/c764fcd4b915ae3cdf368fcbafa1edba_asme_boiler.pdf) |
| 3·S in practice | Table 1-1: Pm + Pb + Qm + Qb ≤ 3·S_E (below 2·Fy); thermal stresses never primary | *Pressure Vessel Design Manual*, chapter 1, publisher's sample chapter: [booksite.elsevier.com](https://booksite.elsevier.com/samplechapters/9780750677400/9780750677400.PDF) |
| Current VIII-2 | Part 5 holds the primary-plus-secondary range to S_PS, the larger of 3·S and 2·Sy, with conditions. From the code as known; the paywalled text was not re-read here, so the tab uses 3·S only. | ASME BPVC Section VIII Division 2, 5.5.6.1 |

## 8. Open for the owner

- Published skirt temperature profiles: the 1963 ASME paper (section 7) is the lead; a copy would allow a comparison.
- Where the workbook's K values (1, 1.7, 2.7) come from: not found on the web; the 1963 paper is the likely origin.
- The 3·S screen is optional and thermal only; an S_PS can be typed. Whether to add primary stresses needs your choice.
