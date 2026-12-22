# External pressure, more data and more checks: CS-2, Table G to Do/t 1000, stayed plates

Started 2026-12-20 on the owner's instruction ("implement these", with the CS-2 and Table G data below). Builds on
`UG28-EXTERNAL-PRESSURE.md` (PR 105). Everything here is an empirical (code) calculation. None of it reads the FE
buckling result of `EXTERNAL-PRESSURE.md`, and the FE reads none of it.

## Where the numbers come from

| Data | Source (as the owner supplied it) | Edition | How it got here |
|---|---|---|---|
| Table CS-2, factor B for carbon and low-alloy steel (yield 207 MPa and over), 150, 260, 370, 425 and 480 °C, with E at each | a Scribd upload of an ASME II-D (metric) excerpt (the owner's source S4) | II-D Metric 2019 | the owner's CSV, typed into `cs2-tableg-2019.js` |
| Table CS-2, customary points at 300, 500 and 700 °F (partial) | Eng-Tips thread and a Scribd upload (S1, S5) | not stated | kept for a cross-check only, not used to calculate |
| Table G, Do/t 150, 200, 250, 300, 400, 500, 600, 800 and 1000 | Scribd uploads of II-D (metric) excerpts (S6: 2015; S7: 2019; the owner notes the two agree on every row they share) | II-D Metric 2015 and 2019, per row | the owner's CSV, each row keeping its edition |
| Gaps in those rows | the owner's gaps list | | Do/t 200 between L/Do 2 and 12; 250 above 14; 400 between 0.08 and 0.4; 500 between 1 and 12; 800 between 0.10 and 0.6 |
| HA-1 (304 stainless) | not supplied | | not shipped: the PDF's 304 shells and heads can't be benchmarked (a gap, not invented) |

**Copyright, and whose call it was.** ASME marks Section II Part D as copyrighted. The owner has judged the numeric
table data to be public domain and supplied it (2026-12-20), as for PR 105. The numbers are in the repo on that
judgement, which is the owner's. Only numbers are copied: no figure, page, text or PDF.

**Editions.** The Table G rows up to Do/t 125 are the 2023 edition (PR 105); the new rows are 2015 and 2019. Check G1
below compares the one row both sets have (Do/t 150, L/Do 0.05 to 0.4).

## The method

**Factor A, Table G to Do/t 1000.** Rows up to 125 as before; from 150 to 1000 the new rows. Between rows of Do/t and
between points of L/Do: on logarithms, as before. Two places have no tabulated point:
- **A gap inside a row** (the owner's gaps list).
- **Past the last point of a row that stops before L/Do 50.** Rows 400 to 1000 stop where their line leaves the
  bottom of Figure G (A about 0.00001); row 250 is cut off at 14.

There, A is the recomputed Figure G (PR 105's buckling formula) **anchored to the table**: the recomputed A times the
ratio table ÷ recomputed at the gap's two ends, that ratio taken linear in log L/Do across the gap (past a row's end,
the ratio at its last point). Every such result carries a warning. Decided before any run (judgement): the anchor
removes most of the formula's own offset from the table, which check U8 showed reaches 6.4 %.

**Factor B, CS-2.** As HA-5: log A, log B within a temperature, linear in temperature. Left of a curve's first point,
B = A·E/2 with that curve's own E from the table (the code's rule Pa = 2AE / 3(Do/t)). Below 150 °C the 150 °C curve
is used: II-D labels its top curve "up to 150 °C" (300 °F). That label is the agent's reading of the chart, not in the
supplied data; confirm it. Above 480 °C: refused.

**Half-pipe jacket, Appendix EE: dropped.** It was built and passed J1 to J3 below, then taken out on the owner's
word ("ignore this calc", 2026-12-20, in reply to the request for the EE factor K charts). The criteria and results
stay here as the record.

**Stayed flat plates, UG-47(a) and UG-50.**
- Required plate t = p·√(P / (S·C)), or the largest pitch p = t·√(S·C / P). p is the maximum pitch as UG-47
  defines it, typed in; C typed in for the stay type (2.2 in the PDF).
- Load on a stay W = P × (the area it carries, horizontal × vertical spacing), taken on the full pitch with no
  deduction for the stay's own section (the safe side). Stress W / (π·d²/4) against the stay's allowable.
- Dimpled or embossed jackets: the same formula with the user's C. Appendix 17 and proof testing (UG-101), which the
  code also has for them, are not done.

**Cone-to-cylinder junction under external pressure, Appendix 1-8: not built.** No public source with the code's own
equations was found (the PDF uses Bednar's handbook method instead). It waits on the owner's pages.

## Benchmarks, set 2026-12-20 before the first run of the code

Tolerances are fixed here and will not be moved after a result is in. A miss is recorded as a miss.

| # | Case | Reference | Pass when |
|---|---|---|---|
| G1 | The new Do/t 150 row against PR 105's 2023 partial row, L/Do 0.05 to 0.4 | the 2023 values | all 8 equal |
| G2 | The new rows as typed | every row falls as L/Do rises; at the same L/Do a larger Do/t has the smaller A; the rows that run to L/Do 50 end at the long-cylinder value 1.1 / (Do/t)² | all hold; the long-cylinder ends within 1 % |
| G3 | The gap fill, tried where the answer is known: points held back from whole rows and filled as a gap or a cut-off tail. Gaps: Do/t 150 and 300, L/Do 2 to 12 and 2 to 14; Do/t 600, 0.10 to 0.4 and 1 to 8.4 (tail past 1); Do/t 1000, 0.09 to 0.7; tails: Do/t 150 past 16, Do/t 600 past 4 | the held-back values | each within 3 % |
| G4 | Figure G recomputed (not anchored) against every new cell | the table | reported, no pass mark: it decides nothing now that the formula is used only in gaps |
| G5 | Every listed new point | its value | exact (to 1e-12) |
| C1 | CS-2 metric as typed | each curve: B rises with A, then flat; at the same A a hotter curve has the lower B; E falls with temperature | all hold |
| C2 | CS-2 customary points against the metric ones (300 °F with 150 °C, 500 °F with 260 °C, 700 °F with 370 °C) | psi × 0.0068948 | A equal, B within 0.5 % |
| C3 | CS-2 at a listed point | its value | exact |
| J1 | The PDF, half-pipe jacket at 30 psi (page 24): shell OD 48 in, t 0.188, S 18,350 psi, vessel P 0; NPS 3 half-pipe, OD 3.5, t used 0.189, Sₚ 17,100 psi; K 105 | F 27,525 psi; P′ 262 psi; half-pipe t 0.003 in; R 23.812 in | F and R within 0.1 %; P′ within 0.5 % (printed to 3 figures); t within the PDF's rounding (0.0025 to 0.0035) |
| J2 | The same at 45 psi in the jacket and 45 psi in the vessel (page 30) | S′ 2,850 psi; F 24,675 psi; P′ 235 psi; shell t 0.084 in; half-pipe t 0.005 | S′ and F within 0.1 %; P′ within 0.5 %; t within rounding |
| J3 | The weld rule of the PDF | 0.266 in from t 0.188 | within 0.5 % |
| S1 | The PDF, stayed plate (page 26): t 0.164 in, S 18,350 psi, C 2.2, P 30 psi, spacing 6 × 6 in, pin 0.5 in | largest pitch 6.016 in; pin load 1,080 lb; pin stress 5,500 psi | pitch within 0.1 %; load exact; stress within 0.1 % |
| S2 | UG-47's formula both ways | t from p, then p from that t | the same p (to 1e-12) |

Notes on the tolerances:
- G3 is judgement: 3 % is half of U8's 6 %, and less than one Table G figure's rounding over a gap of five points.
- J1 and J2 come from one source with known slips (see below), so they cross-check, not prove.

## What is known to be wrong in the PDF

The coordinator's reading of it found: the cone summary gives an FE factor of 5.8 where its FE page gives 2.56; a term
"US" looks copied wrong; a ring weld spacing is negative. Its dimpled jacket page shows C = 3 in the formula and 2.2 in
the worked line. None of these are used here.

## Results, 2026-12-20 (first run of the code; nothing moved)

| # | Result | Verdict |
|---|---|---|
| G1 | Do/t 150, L/Do 0.05 to 0.4: 8 of 8 equal (2015 and 2023) | pass |
| G2 | every row falls; at the same L/Do a larger Do/t has the smaller A (4 to 1000); long-cylinder ends within 0.18 % of 1.1/(Do/t)² | pass |
| G3 | anchored fill, worst 0.43 % (Do/t 600 past L/Do 4); each trial: gap 2–12 at 150 −0.34 %, 2–14 at 300 +0.20 %, 0.1–0.4 at 600 +0.08 %, 1–8.4 at 600 −0.35 %, 0.09–0.7 at 1000 +0.17 %, past 16 at 150 −0.21 %, past 4 at 600 +0.43 % | pass (3 %) |
| G4 | Figure G recomputed, not anchored, against every new cell: worst per row 0.3 to 0.5 % (worst −0.5 % at Do/t 800, L/Do 5). For the record, a plain log-log line across the same gaps would have missed by up to 7.8 % | report |
| G5 | every new point returns its value; fills carry the warning and are refused unless asked | pass |
| C1 | CS-2 rises then is flat, falls with temperature, E falls | pass |
| C2 | 4 customary points: A equal, B within 0.22 % | pass |
| C3 | listed points exact; below 150 °C the top curve; above 480 °C refused | pass |
| J1 | F 27,525 psi; P′ 262.1 psi; half-pipe t 0.0032 in; R 23.812 in | pass (check since dropped) |
| J2 | S′ 2,850; F 24,675; P′ 235.0 psi; shell t 0.0836 in; half-pipe t within rounding | pass (check since dropped) |
| J3 | weld leg 0.2658 in (0.266) | pass (check since dropped) |
| S1 | largest pitch 6.016 in; load 1,080 lb; stress 5,500 psi | pass |
| S2 | t from p and back | pass |

What these results change:
- **Table G now covers Do/t 10 to 1000.** The recomputed Figure G is used only in the gaps of the excerpts in hand,
  and past where rows 250 to 1000 stop. U8 (PR 105) is unchanged: its 6.4 % miss was at Do/t 50, inside the 2023
  table, where the formula is no longer used.
- **The formula fits the high Do/t rows closely** (G4, within 0.5 %), so its 6.4 % miss is a short, thick-pipe effect.
  Anchoring the fill makes the gap values meet the table at both ends.
- **CS-2's first points.** A·E/2 at each curve's first A differs from the tabulated B by −1.5 to +4.9 % (the table
  rounds B to 1.72 MPa, 250 psi, at every temperature). Left of the line the code's own rule with the table's E is
  used, so B can step by that much where A crosses a curve's first point. Reported, not corrected.

Falsifiers: `scripts/wrc-ug28-tables-more-falsifiers.mjs` 15 of 15 killed; `scripts/wrc-stayed-plate-falsifiers.mjs`
6 of 6 killed. While the jacket check was in, one of its falsifiers (P′ written as F·K/11,025, which equals F/K only
at K = 105) survived the first run, and the check gained a "twice K, half P′" assertion; that check has since gone
with the jacket.

PR 105's own check (`scripts/wrc-ug28-check.mjs`) changed where the new data changes what it asserted: Do/t 200 is no
longer refused (it is in the table now), CS-2 is no longer "not in hand", and the tab's thin-wall example now falls in
the Do/t 200 row's gap and carries the new warning. Its benchmarks U1 to U9 and their tolerances are unchanged.

# Part 2: cone-to-cylinder junction under external pressure, Appendix 1-8 (2026-12-22)

Started 2026-12-22 on the owner's "do one by one" (this task first). The equations, Table 1-8.1 and the worked example
come from the owner's package of public excerpts (2026-12-21, kept outside the repo), which lists its sources: ASME
VIII-1 Mandatory Appendix 1 excerpts (2001, 2004, 2010-2011a, 2017, 2023), the code's Nonmandatory Appendix L example,
a Bentley AutoPIPE Vessel (Microprotol) verification manual that reruns that example, and PV Elite reports. Only
numbers and equations are used; no text, page or PDF is committed. The owner's public-domain judgement covers the
table's numbers, as for Part 1.

## The method (as the package gives it; judgement marked)

With R_L, R_s the outside radii (the example uses D/2 of the outside diameters), α the half-apex angle, P the external
pressure, f₁ and f₂ the axial line loads other than pressure, added to the pressure term as the package gives it (the example's are positive; the sign convention is the code's, and the package does not spell it out: the tab says so), k ≥ 1 (1 unless
a ring of another material is used):

**Large end, area.** Q_L = P·R_L/2 + f₁. Δ from Table 1-8.1 at P/(S_s·E₁), linear between rows (60° from 0.35 on).
If Δ < α: A_rL = (k·Q_L·R_L·tan α / (S_s·E₁))·[1 − ¼·((P·R_L − Q_L)/Q_L)·(Δ/α)];
A_eL = 0.55·[√(D_L·t_s)·(t_s − t) + √(D_L·t_c / cos α)·(t_c − t_r)]. Acceptable when A_eL ≥ A_rL (or a ring makes
up the difference, typed as its area). If Δ ≥ α no added area is needed.

**Large end, line of support.** M = −R_L·tan α/2 + L_L/2 + (R_L² − R_s²)/(3·R_L·tan α); F_L = P·M + f₁·tan α;
A_TL = L_L·t_s/2 + L_c·t_c/2 + A_s; B = ¾·F_L·D_L / A_TL; A from the material chart at that B (the elastic line
A = 2B/E left of the curve); I_s = A·D_L²·A_TL / 14 (ring alone), I′_s = A·D_L²·A_TL / 10.9 (ring with the shell and
cone). Acceptable when the I (or I′) typed in is at least that.

**Small end.** Q_s = P·R_s/2 + f₂; A_rs = k·Q_s·R_s·tan α / (S_s·E₁) (no Δ reduction);
A_es = 0.55·√(D_s·t_s)·[(t_s − t) + (t_c − t_r)/cos α]. Line of support: F_s = P·N + f₂·tan α, B = ¾·F_s·D_s / A_Ts,
then A, I_s and I′_s with D_s and A_Ts.
- **Judgement, two small-end terms the package does not give:** N = R_s·tan α/2 + L_s/2 + (R_L² − R_s²)/(6·R_s·tan α)
  and A_Ts = L_s·t_s/2 + L_c·t_c/2 + A_s, by symmetry with the large end. Before this doc was written they were worked by
  hand against the Appendix L example's published F_s = 7,745 lb/in and A_Ts = 108.139 in² (with t_s = 0.375 in, which
  the example's published A_es = 0.765 in² implies). K2 below tests them; it is not a blind test.
- **Not done:** the code's rule when F_L or F_s is negative (the package's clause is cut off): such a case is stopped
  with that reason, not passed. Half-apex angles above 60° (Table 1-8.1's range). Minimum cylinder lengths next to the
  junction (not in the package). The cone wall itself, UG-33(f): no source for its effective length and thickness was
  found; the external pressure PDF's cone page uses a simplified length and HA-1, so it can't check the code's method.
- t and t_r (required cylinder and cone thickness at the junction) and the available I or I′ are typed in, as the
  code leaves them to the designer.

## Benchmarks, set 2026-12-22 before the first run of the code

Tolerances are fixed here. A miss is recorded as a miss.

| # | Case | Reference | Pass when |
|---|---|---|---|
| K1 | Appendix L example, large end (as the Bentley manual reruns it, VIII-1 2010-2011a): D_L 202.5, D_s 50.75 in, α 29.98°, L_L 250, L_c 150.522, t_s = t_c 1.25 in, P 50 psi, S_s 17,500 psi, E₁ 0.85, f₁ 249.901 lb/in, k 1, no ring | Q_L 2,781.151 lb/in; Δ 5.91°; A_rL 10.48 in²; F_L 7,675.12 lb/in; A_TL 250.327 in²; B 4,656.55 psi | Q_L, F_L, A_TL, B within 0.1 %; Δ within 0.01°; A_rL within 0.5 % (printed to 4 figures) |
| K2 | The same example, small end: L_s 75 in, t_s 0.375, t 0.325, t_c 1.25, t_r 1.017 in, f₂ 62.518 lb/in, E₁ 1.0 (the example's A_rs implies it) | Q_s 696.893 lb/in; A_rs 0.583; A_es 0.765 in²; F_s 7,745 lb/in (the code's own example, 4 figures); A_Ts 108.139 in²; B 2,726.46 psi | Q_s, A_Ts, B within 0.1 %; F_s within 0.1 %; A_rs and A_es within 0.5 % |
| K3 | K1's line of support with the manual's A 0.000368 typed in | I′_s 346.49 in⁴; with the example's I′ 64.39 in⁴ the junction fails | I′_s within 0.2 %; verdict FAIL |
| K4 | K1 with A from CS-2 at 650 °F (343.3 °C) and B 4,656.55 psi (32.106 MPa), the app's own chart reading | the manual's A 0.000368 (a chart reading, 2010 edition, customary chart) | within 5 % |
| K5 | Table 1-8.1 | its rows | each row exact; linear between; 60° from 0.35 on |
| K6 | A from B, then B from that A (CS-2, every curve, and between curves) | the B given | within 1e-9 relative |
| K7 | K2's line of support: I′_s against the example's I′ 1.17 in⁴ | the example says the small end fails (ring required) | verdict FAIL |

Notes:
- K4: the manual reads A off the 2010 customary chart; the app interpolates the 2019 metric table between its 260 and
  370 °C curves. 5 % is about one line's width on the chart's log scale, as for U8.
- K1 and K2 come from one worked example in two tellings (the code's and the manual's); the PV Elite and COMPRESS
  reports in the package give too few inputs to rerun, so they are not used.

## Results, part 2, 2026-12-22 (first run of the code; nothing moved)

| # | Result | Verdict |
|---|---|---|
| K1 | Q_L 2,781.151; Δ 5.908°; A_rL 10.479 in²; F_L 7,675.39 lb/in (+0.003 %); A_TL 250.326 in²; B 4,656.72 psi (+0.004 %) | pass |
| K2 | Q_s 696.893; A_rs 0.5829; A_es 0.7654 in²; F_s 7,746.5 lb/in (+0.02 %); A_Ts 108.139 in²; B 2,726.58 psi (+0.004 %) | pass |
| K3 | I′_s 346.56 in⁴ (346.49, +0.02 %); fails with the example's I′ 64.39 | pass |
| K4 | A from CS-2 at 343 °C: 3.780e-4 against the example's chart reading 3.68e-4, +2.7 % | pass (5 %) |
| K5 | Table 1-8.1 rows exact, linear between, 60° from 0.35 | pass |
| K6 | A from B and back within 1e-9 on every CS-2 curve and between; above the chart refused; left of it 2B/E | pass |
| K7 | small end I′_s 5.68 in⁴ with the app's A, above the example's 1.17: fails, as the example says | pass |

The small-end N and A_Ts (judgement) give the example's F_s within 0.02 % and its A_Ts exactly. Falsifiers:
`scripts/wrc-cone-junction-falsifiers.mjs` 17 of 17 killed (one crashed on the first run because the check read a
result before asserting the case ran; the check now asserts that first).
