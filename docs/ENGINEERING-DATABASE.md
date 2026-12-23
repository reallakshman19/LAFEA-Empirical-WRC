# Engineering database

One sourced set of engineering values for every tab, in `src/data/`. Each value carries its standard, edition and table,
and a value that is not in a table is refused with its reason: no nearest size, no nearest grade, nothing past a table's
ends. It is loaded with the tab that uses it, not with the first page.

## What is loaded

| Values | Standard | Where it came from | File |
|---|---|---|---|
| Outside diameter and nominal wall, 44 sizes (NPS 1/8 to 80), 766 walls | ASME B36.10M-2004 | Owner's PipeComponentData, `Piwt/B36-10 2004.csv` | `src/data/pipe-dimensions.js` |
| Outside diameter and nominal wall, 25 sizes (NPS 1/8 to 30), 93 walls | ASME B36.19M-2004 | Owner's PipeComponentData, `Piwt/B36-19 2004.csv` | `src/data/pipe-dimensions.js` |
| Allowable stress S of 10 pipe grades, −20 to 900 °F | ASME B31.3-2014 Table A-1 | Owner's retired shoe workbook | `src/app/shoe/shoe-db.js` (`allowables`) |

The owner confirmed these sources and editions, and publishing the pipe tables in this repository, on 2026-12-22. The
commit and SHA-256 of each source file are in `pipe-dimensions.js`. The source files do not print the standards' table
number, so the source line says "pipe dimension table" and claims none.

How the values are read:

- The two standards give NPS 10 and 12 diameters 0.1 mm apart. The diameter follows the standard of the schedule chosen.
- A schedule the source lists without a wall is not made in that size, so it is not offered.
- S is linear between the table's columns and rounded to 0.01 MPa (1 ksi = 6.894757 MPa). Where the workbook marked a
  column as its own interpolation, the source line says so.
- The row "A312 TP316/316L" holds 316's values. It is offered as "TP316, or certified 316 and 316L" and stops at 427 °C,
  as the owner settled for the shoe tab (`docs/PIPE-SHOE-DATABASE.md`, D3). 316L has no row here.

## Data needed

Nothing below is loaded. Until its source and edition are confirmed, a tab asks for the value.

| Value | What is missing |
|---|---|
| S of 316L, and of any grade not listed | A Table A-1 row with its edition |
| Sy at temperature | Section II Part D Table Y-1: the shoe workbook has 10 rows but states no edition |
| E and thermal expansion alpha | A table with its edition |
| Flange and bolt S and E | Section II Part D 2013: only unofficial copies are on file |
| Flange dimensions, NPS 24 and below | ASME B16.5 with its edition |
| Flange dimensions, above NPS 24 | ASME B16.47 with its edition |
| Gasket m and y | Section VIII Division 1 Appendix 2 with its edition |
| Quality factor E, weld factor W, coefficient Y | ASME B31.3 Tables A-1B, 302.3.5 and 304.1.1 with their edition |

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
- `pipeSchedules(case, pipes)`: the schedule options, which follow the size.
- `savedPipe(pipe)`: a case saved before the database keeps its numbers, with its choices blank.

The three choices are optional, so a pipe outside the tables can still be typed.

| Tab | Chosen from the database | Its own point |
|---|---|---|
| Branch | Run and branch: size, schedule, material each | The workbook example's pipes are NPS 6 and 4, Sch 10 |
| Trunnion | Pipe and trunnion: size and schedule each; one material | One allowable serves both, as the check has always taken it |
| Bare pipe | Pipe: size, schedule, material | It keeps the outside radius, half the diameter. The bearing width is the CRF workbook's table, whose own source is not stated, so it is never shown as a database value |
| External pressure | Pipe: size, schedule; the material table for factors A and B | The tables are the ones the tab already had (II-D 2019 and 2023, as recorded in `ug28-tables.js` and `ug28-tables-more.js`), now named beside the dropdown. E is typed: no sourced E is loaded. The stayed plate and the cone junction keep their typed inputs, since no VIII-1 allowable is loaded |
| Pipe shoe | Pipe: size, schedule, material; the shoe's material; the design temperature | One pipe material fills Sc and Sh. "From the database" still fills a whole standard shoe from the retired workbook's tables, with those as its sources. Corrosion, mill tolerance and the shoe's own sizes are typed, since they are the job's |
| WRC 537 | A cylindrical shell and a round attachment: size, schedule, material each; the design temperature | The materials' S is B31.3's, for piping: S for a vessel to ASME VIII is typed, since no II-D value is loaded. A rolled shell, a head, a pad and a lug have no table, so their sizes are typed. In US units the same values read in inches, psi and °F. The report lists where every input came from. A blank load, pressure, Kn or Kb is asked for; before, the form read it as 0 or 1 |
| Vessel skirt | Nothing yet: no sourced E, expansion or plate allowable is loaded | The insulation dropdown sets the CRF workbook's K, which has no source of its own, so it is never shown as a database value |

## Changing it

Run `node scripts/build-pipe-dimensions.mjs <Piwt folder> <commit>` to write the pipe tables again; do not edit them by
hand. `scripts/wrc-engineering-db-check.mjs` pins them and `wrc-engineering-db-falsifiers.mjs` proves the check notices.
