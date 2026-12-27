# Engineering database

One sourced set of engineering values for every tab, in `src/data/`. Each value carries its standard, edition and table,
and a value that is not in a table is refused with its reason: no nearest size, no nearest grade, nothing past a table's
ends. It is loaded with the tab that uses it, not with the first page.

## What is loaded

| Values | Standard | Where it came from | File |
|---|---|---|---|
| Outside diameter and nominal wall, 44 sizes (NPS 1/8 to 80), 766 walls | ASME B36.10M-2004 | Owner's PipeComponentData, `Piwt/B36-10 2004.csv` | `src/data/pipe-dimensions.js` |
| Outside diameter and nominal wall, 25 sizes (NPS 1/8 to 30), 93 walls | ASME B36.19M-2004 | Owner's PipeComponentData, `Piwt/B36-19 2004.csv` | `src/data/pipe-dimensions.js` |
| Allowable stress S of 14 pipe and 8 plate grades, to 900 °F at most | ASME B31.3-2022 Table A-1 (US customary) | The owner's copy, page by page | `src/data/allowable-stress.js` |
| Quality factor E, weld factor W and coefficient Y of the 14 pipe grades | ASME B31.3-2022 Tables A-1B, 302.3.5 and 304.1.1 | The owner's copy, page by page | `src/data/pressure-factors.js` |
| E of 10 material rows, mean thermal expansion of 7, Poisson's ratio of 9 materials | ASME BPVC Section II Part D, 2023 Edition, Metric: Tables TM-1, TM-3, TM-4, TM-5, TE-1, TE-4, TE-5, PRD | The owner's licensed copy, page by page | `src/data/physical-properties.js` |

The owner confirmed these sources and editions, and publishing the pipe tables in this repository, on 2026-12-22. The
commit and SHA-256 of each source file are in `pipe-dimensions.js`. The source files do not print the standards' table
number, so the source line says "pipe dimension table" and claims none.

How the values are read:

- The two standards give NPS 10 and 12 diameters 0.1 mm apart. The diameter follows the standard of the schedule chosen.
- A schedule the source lists without a wall is not made in that size, so it is not offered.
- S is linear between the table's columns, as 302.3.1 permits, and rounded to 0.01 MPa (1 ksi = 6.894757 MPa). The ksi
  values are used, never mixed with Table A-1M's MPa values (the table's General Note c).
- "A312 TP316/316L" and "A240 TP316/316L" are names in saved cases from before this table. They hold 316's row and are
  offered as "TP316, or certified 316 and 316L". 316L has its own row, which is lower.

### Allowable stress (B31.3-2022)

On 2026-12-24 the owner moved every tab from the retired shoe workbook's B31.3-2014 values to the 2022 edition, and
approved publishing the values the tabs use. The pages are not in this repository.

- **Checked twice.** All 246 values were compared with the book's text and read by eye on their pages. At the 139 columns
  the workbook copied from the 2014 table, 117 are the same and 22 changed; the check names all 22.
- **What changed:** A283 Gr.C is 8 % lower at every temperature (18.3 to 16.8 ksi cold). A516 Gr.60 is 6 % lower at 399 °C.
  A387 Gr.11 Cl.1 is 9 % lower at 482 °C. Titanium Gr.2 is 2.5 % lower at 66 °C. 316 no longer drops at 454 °C:
  where the workbook has 12.1 and 12.4 ksi, the 2022 row has 15.7 and 15.6.
- **No 50 °F columns.** The workbook interpolated 150, 250, 350, 450 and 550 °F and rounded them. The table has them only
  for copper and titanium, so for the others S now runs straight between the printed columns: up to 0.3 % lower.
- **What the row does not cover:** the notes on carbon steel above 427 °C (note 57, graphite), duplex near 316 °C
  (note 25, embrittlement), and each material's minimum temperature (notes 6, 8c and 36) are not checked by the app.
- **S is the basic allowable stress.** The quality factor E and the weld factor W are not in it.

### E, W and Y (B31.3-2022)

The branch tab fills these (the owner's word, 2026-12-24). All were compared with the book's text and read by eye.

- **E and W follow how the pipe is made,** a new dropdown with the ways Table A-1B lists for the material's
  specification (p. 362 to 365). It is filled in only where there is one way: A106 is always seamless.
- **W is 1 for seamless pipe:** 302.3.5(e) applies it at longitudinal and spiral welds only. For welded carbon steel and
  304 and 316 it is 1 up to 482 °C, where the database's S stops too (Table 302.3.5 and its General Note a).
- **Y** is 0.4 for every grade up to 482 °C and linear between the columns above it (Table 304.1.1), for a pressure
  thickness below D/6. Duplex and S31254 have no row of their own, so they stop at 482 °C.
- **Asked for, with the reason on the page:** E of B423 (alloy 825), which Table A-1B does not list although the book's
  index calls it seamless (p. 165): the owner keeps it typed (2026-12-24); W of welded duplex and S31254, which needs the start of the creep range from
  Section II Part D.
- **E is the basic factor.** The higher ones for extra examination (Table 302.3.4) are typed.

### E, expansion and Poisson's ratio (II-D 2023, metric)

On 2026-12-23 the owner confirmed this source and edition, and publishing the values the tabs use. The scanned pages are
not in this repository. All 353 numbers were compared with the text of their pages (1116, 1119, 1126, 1130, 1133, 1148,
1152, 1153, 1154), and those pages were read by eye.

- **Material names are the tables' own** (a nominal composition or a UNS number), not a grade: which composition a grade
  is comes from Table 1A, which is not loaded, so the user picks it. The names in brackets (304, S31803...) are the
  owner's index of these pages.
- **Interpolation** is linear between temperatures, as p. 1115 permits. Nothing is given past the ends of a row.
- **Mean expansion between two temperatures.** The table's coefficient B is the mean from 20 °C, so from Ta to T it is
  [B(T)·(T − 20) − B(Ta)·(Ta − 20)] / (T − Ta), to 4 figures. The tables start at 20 °C: below it α is typed.
- **Accuracy.** P. 1115 calls all these values typical, neither average nor minimum, and gives the expansion ±10 %.
- **Refused, with the reason on the page:** expansion of 25Cr–7.5Ni–3.5Mo–N–Cu–W (S32760), which TE-1 does not list;
  expansion of 90Cu–10Ni, which TE-3 gives at 275 °C only; Poisson's ratio of the nickel, copper and titanium alloys,
  whose Table PRD rows are not on p. 1154.
- **A slip in the print, not used here:** Group 2's coefficient C on p. 1116 repeats 11.1 at 750 and 775 °C, so its last
  three values do not fit B·(T − 20). Only B is loaded.

## Data needed

Nothing below is loaded. Until its source and edition are confirmed, a tab asks for the value.

| Value | What is missing |
|---|---|
| S of A516 Gr.70 plate (asked for by the tab 1 review, 2026-12-26) | Its row of B31.3-2022 Table A-1, near A516 Gr.60 on p. 179: a scan of the page with its stresses, from the owner. For a vessel to ASME VIII: its row of II-D Table 1A or 5A, with the edition |
| S of any other grade not listed | Its Table A-1 row: B31.3-2022 is on file, so name the grade |
| Sy at temperature | Section II Part D Table Y-1: the shoe workbook has 10 rows but states no edition |
| Poisson's ratio of nickel, copper and titanium alloys | II-D 2023 (metric) Table PRD, the page after 1154 |
| Expansion of S32760, and of 90Cu–10Ni over a range of temperatures | II-D 2023 has none: another source, with its edition |
| Flange and bolt S and E | Section II Part D 2013: only unofficial copies are on file |
| Flange dimensions, NPS 24 and below | ASME B16.5 with its edition |
| Flange dimensions, above NPS 24 | ASME B16.47 with its edition |
| Gasket m and y | Section VIII Division 1 Appendix 2 with its edition |
| E of B423 pipe (alloy 825) | Table A-1B has no row for it; typed, as the owner decided, unless another source gives it |
| W of welded duplex and S31254 | Section II Part D: the temperature where their creep range starts |

## Agreement with the shoe tab

The 47 walls the shoe tab's tables share with these are equal. One was not: the retired shoe workbook gave NPS 10 Sch 10S
a wall of 4.49 mm, B36.19M-2004 gives 4.19 mm. The owner had it corrected on 2026-12-23 (`docs/PIPE-SHOE-DATABASE.md`, D8).

## Using it on a tab

`src/data/pipe-choice.js` holds the whole behaviour of a pipe chosen from the database, so every tab does the same:

- `pipePaths(key, overrides)`: where the tab keeps the pipe's size, schedule, material, diameter, wall and S.
- `pipeChoiceFields(key, group)`: the three dropdowns, as page-kit fields.
- `pipeSources(case, pipes, temperaturePath)`: the `database` and `note` of `fieldStates()`.
- `withPipeInput(before, path, value, pipes, temperaturePath)`: the case after one input changed. A new size clears the
  schedule and wall; a new temperature refills S unless it was overridden; what the database cannot give is left blank
  and shows INPUT_REQUIRED.
- `pipeSchedules(case, pipes)`: the options that follow another choice: the schedules, and how the pipe is made.
- A tab with a pressure thickness adds the paths `seam`, `E`, `W` and `Y`; the others get none of them.
- `savedPipe(pipe)`: a case saved before the database keeps its numbers, with its choices blank.

The three choices are optional, so a pipe outside the tables can still be typed.

| Tab | Chosen from the database | Its own point |
|---|---|---|
| Branch | Run and branch: size, schedule, material each | The workbook example's pipes are NPS 6 and 4, Sch 10 |
| Trunnion | Pipe and trunnion: size and schedule each; one material | One allowable serves both, as the check has always taken it |
| Bare pipe | Pipe: size, schedule, material | It keeps the outside radius, half the diameter. The bearing width is the CRF workbook's table, whose own source is not stated, so it is never shown as a database value |
| External pressure | Pipe: size, schedule; the material table for factors A and B | The tables are the ones the tab already had (II-D 2019 and 2023, as recorded in `ug28-tables.js` and `ug28-tables-more.js`), now named beside the dropdown. The material fills E (at the design temperature) and ν for the theory and the FE. UG-28 asks for the E of its own material chart: CS-2 has it, and the other cases use the E on the page. The stayed plate and the cone junction keep their typed inputs, since no VIII-1 allowable is loaded |
| Pipe shoe | Pipe: size, schedule, material; the shoe's material; the design temperature | One pipe material fills Sc and Sh. "From the database" still fills a whole standard shoe from the retired workbook's tables, with those as its sources. Corrosion, mill tolerance and the shoe's own sizes are typed, since they are the job's |
| WRC 537 | A cylindrical shell and a round attachment: size, schedule, material each; the design temperature | The materials' S is B31.3's, for piping: S for a vessel to ASME VIII is typed, since no II-D value is loaded. A rolled shell, a head, a pad and a lug have no table, so their sizes are typed. In US units the same values read in inches, psi and °F. The report lists where every input came from. A blank load, pressure, Kn or Kb is asked for; before, the form read it as 0 or 1 |
| Vessel skirt | The material: two expansion coefficients, E, ν | The growth takes α from Ta to the skirt's average temperature T′; the stress takes α from Ta to the top temperature T, and E at T, since it is worst at the top. With one α up to T′ a 350 °C carbon steel example has its bending 12 % low. The start is still the CRF workbook's slope, so its sample is unchanged. The insulation dropdown sets the workbook's K, which has no source of its own, so it is never shown as a database value. S is typed |
| LAFEA plate | The material: E, ν | The metal temperature sets E only: the form works out no thermal stress. The loads are stresses on the edges, so E changes the displacements and not Kt; ν changes the stresses only near a fixed edge. The start is still the Kt example's 200,000 MPa and 0.3, and a plate saved before the dropdown opens unchanged. The project report says where E and ν came from |

A material's physical properties work the same way, from `src/data/material-choice.js`: `physicalMaterialOptions()` for
the dropdown, `elasticModulus()`, `meanExpansion()` and `poissonsRatio()` for the answers, `materialNote()` for the line
under the dropdown, and `withMaterialFilled()` for the case after one input changed.

## Changing it

Run `node scripts/build-pipe-dimensions.mjs <Piwt folder> <commit>` to write the pipe tables again; do not edit them by
hand. `scripts/wrc-engineering-db-check.mjs` pins them and `wrc-engineering-db-falsifiers.mjs` proves the check notices.
