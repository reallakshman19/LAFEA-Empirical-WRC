# UG-28 / UG-33 external pressure from the code tables

Started 2026-12-20 on the owner's instruction ("convert to table, its in public domain. Needed quality and benchmark").
Code in `src/app/extpressure/ug28-*.js`. This is an empirical (code) calculation. It is kept apart from the FE buckling
result of `EXTERNAL-PRESSURE.md`: the FE never changes a UG-28 number, and UG-28 never changes an FE number. The two
are shown side by side on the same tab, under their own headings.

## Where the numbers come from

| Data | Source | Edition | How it got here |
|---|---|---|---|
| Table G, tabular values for Figure G (factor A from L/Do and Do/t), Do/t 4 to 125 whole and Do/t 150 for L/Do 0.05 to 0.4 | ASME BPVC Section II, Part D (metric), Subpart 3, Table G, as shown in a public Bentley knowledge-base article (KB0048623, "External Pressure Calculation As Per ASME Section VIII, Div. 1") | II-D 2023 (the page is marked "ASME BPVC.II.D.M-2023") | typed in by hand from the article's image, every cell, then checked against the image a second time |
| Table HA-5, tabular values for Figure HA-5 (factor B), 20, 205 and 345 °C | the same Bentley article, its second image | II-D 2023 | typed in by hand, as above |
| Everything else (CS-1, CS-2 and the other material charts; Table G for Do/t above 125) | not in hand from a lawful public source | | not shipped. The user can type in rows of their own chart, or a B value, in the tab |

**Copyright, and whose call it was.** ASME marks Section II Part D as copyrighted. The owner has judged the numeric
table data to be public domain and asked for it to be converted to tables (2026-12-20). The numbers above are in the
repo on that judgement, which is the owner's, not the agent's. Only numbers are copied: no figure, page, text or PDF.

Where Table G stops (Do/t above 125, and above 150 for all L/Do), factor A is computed from the elastic buckling
theory that Figure G is drawn from, but only if check U8 below passes. If U8 fails, the tab refuses Do/t outside the
table and says so. (Written before the run. U8 missed; see Results for what the owner then chose.)

## The method

- **Shells (UG-28(c)).** A from Table G by L/Do and Do/t, interpolated on logarithms of all three (the chart is drawn
  on log scales). L/Do above 50 is taken as 50; L/Do below 0.05 as 0.05; A above 0.1 as 0.1 (the limits the chart
  shows, as engtool's UG-28 page also states). Then B from the material table at the design temperature; when A is
  left of the material line (below the table's first A at that temperature) Pa = 2AE / (3·Do/t); otherwise
  Pa = 4B / (3·Do/t).
- **Spherical shells and heads (UG-28(d), UG-33).** A = 0.125 / (Ro/t); Pa = B / (Ro/t), and Pa = 0.0625E / (Ro/t)²
  when A is left of the material line. Ro: the sphere's outside radius; for a torispherical head the outside crown
  radius; for an ellipsoidal head Ko·Do with Ko typed in (the shape-factor table UG-33.1 is not in hand; 0.9 is the
  value for 2:1 heads stated in the COMPRESS manual).
- **Factor B.** Within one temperature: interpolated on log A and log B between rows. Between two temperatures:
  linear in temperature at the same A. Above the table's last A at a temperature: the last B (the chart's line is
  flat there). Outside the table's temperatures: refused, not extrapolated.

## Benchmarks, set 2026-12-20 before the first run of the code

Tolerances are fixed here and will not be moved after a result is in. A miss is recorded as a miss.

| # | Case | Reference | Pass when |
|---|---|---|---|
| U1 | The typed tables themselves | the image: every Table G row falls as L/Do rises; every HA-5 row rises with A; row counts as on the page | all hold |
| U2 | Table G and HA-5 at a listed point | the listed value | exact (to 1e-12) |
| U3 | COMPRESS 2021 verification manual, E4.4.1 (from ASME PTB-4-2013): cylinder, Do 92.25 in, L 636 in, t 1 in | COMPRESS A = 0.000192 (the PTB-4 chart reading is 0.00019) | A within 3 % of 0.000192 |
| U4 | U3 with COMPRESS's B = 2761.819 psi | Pa = 39.92 psi | within 0.1 % |
| U5 | COMPRESS E4.4.3 hemispherical head, t 2.8125, Ro 77.3125 in; E4.4.4 torispherical, t 0.5, Ro 72.625; E4.4.5 ellipsoidal, Do 92.25, t 1, Ko 0.8786 | A = 0.004547, 0.000861, 0.001542; with COMPRESS's B (15958.15, 8098.2799, 13924.45 psi) Pa = 580.53, 55.7541, 171.8045 psi | A and Pa each within 0.1 % |
| U6 | Bentley KB0048623 worked example: ellipsoidal head, Do 510, t 5, Ro 448.45 mm, SA-240 S32205, HA-5 at 45 °C | A = 0.001394, B = 129.3957 MPa, Pa = 1.4427 MPa | A within 0.1 %; B and Pa within 1.5 % |
| U7 | engtool's UG-28 page, its default case: Do 48, t 0.375 in, A 0.0005, B 5000 psi | Pa = 52.083 psi | within 0.1 % |
| U8 | Theory against Table G: Figure G recomputed from the elastic buckling formula for every Table G cell with Do/t from 50 to 150 | the Table G cell | every cell within 6 %, and the long-cylinder cells (L/Do of 25 or more) within 2 % |
| U9 | The limits: L/Do 80 and 0.02, an A above 0.1, a temperature outside HA-5 | L/Do 50, 0.05, A 0.1, refusal | all hold |

Notes on the tolerances:
- U3: Table G is a three-figure table and COMPRESS interpolates it with its own scheme; 3 % covers two schemes on a
  three-figure table.
- U6: Bentley does not say how it interpolated between 20 °C and 205 °C. Before setting this tolerance the agent
  worked the case by hand (log A and log B within a temperature, linear in temperature): B about 128.5 MPa, about
  0.7 % under Bentley's. The 1.5 % was set knowing that; it is recorded here so no one takes it for a blind test.
- U8 is judgement: Figure G was drawn from an elastic buckling formula (von Mises's for a cylinder under lateral and
  end pressure, with a whole number of lobes), but ASME does not print the formula or its constants with the table.
  6 % is about one chart line's thickness on the log scale.

Falsifiers (each a deliberate bug the checks must catch) are in `scripts/wrc-ug28-falsifiers.mjs`.

## Results, 2026-12-20

| # | Result | Reference | Verdict |
|---|---|---|---|
| U1 | 240 Table G cells and 33 HA-5 rows; every row falls or rises as on the page; at the same L/Do a thinner wall has the smaller A | the page | pass |
| U2 | every listed point returns its value | the table | pass |
| U3 | A = 0.00018839 | COMPRESS 0.000192 | pass, −1.9 % (3 %) |
| U4 | Pa = 39.918 psi | 39.92 psi | pass |
| U5 | A 0.004547, 0.000861, 0.001542; Pa 580.53, 55.754, 171.80 psi | COMPRESS, the same | pass (0.1 %) |
| U6 | A 0.0013937; B 128.547 MPa; Pa 1.4332 MPa | Bentley 0.001394; 129.3957; 1.4427 | pass, B and Pa −0.66 % (1.5 %) |
| U7 | Pa 52.083 psi | engtool 52.083 | pass |
| U8 | long cylinders within 0.48 %; worst cell **6.4 %** (Do/t 50, L/Do 0.088: 0.0989 computed, 0.0930 in the table) | Table G | **miss** (6 %) |
| U9 | the limits | | pass |

**U8, the miss, recorded as it happened.**
1. First run, von Mises's formula with whole numbers of lobes (as written above): within 0.5 % for long cylinders,
   but up to 22 % high where the lowest lobe number changes (for example Do/t 60, L/Do 4: 0.000787 against 0.000645).
   The table has no such cusps.
2. Second run, the number of lobes taken as continuous (judgement: the chart's curves are smooth through those
   changes): every cell within 3 % except one, 6.4 % at Do/t 50, L/Do 0.088, where A is 0.093, at the top edge of
   the chart.
3. As set beforehand, U8 is a miss, and at first Do/t above 125 was refused on the tab. The recomputed curve
   (continuous lobes) is held by the check where it stands; the miss is not re-scored.
4. **The owner's decision, 2026-12-20:** "Use recomputed, show warning". The tab now takes factor A for Do/t above
   125 (to 1000) from the recomputed Figure G, and every such result carries a warning that A is recomputed from the
   buckling formula, not read from Table G, with the 6.4 % miss named. The module itself still refuses unless asked.

5. **Its cause, 2026-12-23: the one cell, not the formula.** At Do/t 50, L/Do 0.088 the listed A, 0.0930, is out of line
   with its own table. Along a row the curve's slope (log A against log L/Do) eases from the short end: -1.88, -1.76, -1.67
   at Do/t 80. In the Do/t 50 row it goes -1.36, -1.57, -1.32, the only row that does so at its first cell. Every other cell from Do/t 50 to
   150 is within 1.3 % of the formula, and the formula gives 0.0930 at L/Do 0.091. Whether the slip is ASME's or the
   article's is not known: one web search found no second public copy of the cell. **The table's value stays**, as the code's own
   number. It costs nothing: at 0.0930 and at 0.0989 the material curves in hand (HA-5 at 40 and 200 °C, CS-2 at 40, 200 and 400 °C) are on their flat ends, so
   factor B and the allowable pressure are the same. The miss stays recorded. Held by U8b in the check.

Falsifiers: 16, all killed (`scripts/wrc-ug28-falsifiers.mjs`). A one-digit typo in either table is caught by the
tables' digests, taken after the second check against the page.
