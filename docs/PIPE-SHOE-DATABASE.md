# Pipe shoe database: the retired workbook's tables and rules in the app

**Owner's decision (2026-12-17):** the pipe-shoe workbook retires. Its database moves into the app, and is committed
to this public repo. **Where the workbook is technically wrong, the app does not follow it** (the owner, same day):
it does the right thing and says so (section 4). Three things never enter the repo:
- the workbook file;
- its scanned pages;
- its names, calc numbers, customer or project text.

`scripts/shoe-confidentiality-check.mjs` keeps guarding them.

| File | What it is |
|---|---|
| `src/app/shoe/shoe-db.js` | Every table and rule, as data. Written once from the workbook; edit it here from now on. |
| `src/app/shoe/shoe-lookup.js` | The rules applied: a standard shoe from class, NPS, pad, pressure and temperature. |
| `scripts/shoe-db-check.mjs` (+ falsifiers) | Runs in CI: the tables are whole, the ODs are the published ones, and the rules work as computed by hand. |
| `scripts/shoe-db-oracle-check.mjs` | Private, on the owner's PC only. Every table cell equals the workbook's, and every case set up from the workbook's own inputs gives the workbook's looked-up values. |

## 1. The tables

| Database part | Workbook source | Content |
|---|---|---|
| `classes` | sheet "Material" | 10 classes (CS, LT, AL, AY, SS, SA, DS, SD, CN, TI) and the grade of each part: pipe, shoe, line stop welded to pipe or to shoe, trunnion. |
| `classGrade` | calc sheet | Pipe grade per class of the local-stress check: CS, SS, DSS, SDSS, CRA. |
| `weldClassGrade` | weld sheet | Pipe grade per class of the weld check: CS, SS. |
| `classHotAllowable` | calc sheet | The workbook's own Sh (MPa) per class at 200 and 400 °C. |
| `outsideDiameters` | calc sheet | Pipe OD (mm) for NPS 0.5–60: the inch OD × 25.4, as Kellogg uses it. |
| `schedule` | sheet "Schedule" | For NPS 0.5–48: the schedule name, OD and wall for CS and SS; pad schedule and thickness; pad width. "calc" = (OD + pad t)·3.14/3, a 120° wrap; the other width is the standard one. |
| `allowables` | sheet "Basic Allowable Stress", ASME B31.3-2014 Table A-1 | S (ksi) of 14 grades at 17 temperatures (°F). The first column is "−20 to 100 °F". `interpolated` lists the columns the workbook marks in italics as interpolated. **No tab reads it since 2026-12-24:** the app takes S from B31.3-2022 (`src/data/allowable-stress.js`), and this copy proves the app against the workbook. |
| `hotYield` | sheet "Allowable Stress (Hot Yield)", ASME II-D Table Y-1 | Hot yield (ksi), 10 grades. |
| `yields` | sheet "Allowable Stress (Yield)", ASME B31.3 Table A-1 | Sut and Syt (ksi), 13 grades. |
| `shoeTables.localStress` | calc sheet | Standard shoes for CS, and for SS (also used for DSS and CRA), NPS 0.5–48. |
| `shoeTables.weld` | weld sheet | Standard shoes for CS (shoes SH-01 and SH-02) and SS (shoe SH-03), NPS 1.5–48. |

## 2. Column map: shoe tables → calculator

Each row is `[nps, W, H, L, WT, padWidth, padLength, longitudinal, circumferential, axial]`.

| Table column | Calculator field | Note |
|---|---|---|
| W | Shoe → web length L1 | The weld sheet's d. |
| H | Shoe → gusset length L2 | The weld sheet's b2. |
| L | Shoe → height | 200 mm in every row of the local-stress table. The weld check uses a lever arm of 200 mm whatever this column says. |
| WT | Shoe → plate thickness | The weld sheet's b1. |
| padWidth, padLength | Pad → width, length | |
| longitudinal | Load case → WL | N → kN. |
| circumferential | Load case → WC | N → kN. |
| **axial** | **Load case → W (vertical)** | The workbook calls the vertical load "axial force". N → kN. |

A blank force counts as 0, as in the workbook (only NPS 0.5 CS has one). The lookup says so.

## 3. Calculator fields → where they come from

| Field | Rule (`rules` in shoe-db.js) |
|---|---|
| Pipe OD | `outsideDiameters` at the NPS |
| Pipe wall | `schedule`: CS wall for CS, SS wall for every other class |
| Corrosion allowance | CS 1 mm, other classes 0 |
| Mill tolerance (pipe and pad) | NPS above 24: 0.3 mm, otherwise 12.5 % |
| Pad thickness | `schedule`: CS pad thickness for CS, SS pad thickness otherwise |
| Arrangement (local stress) | NPS below 3: A; below 30: E; otherwise F |
| Shoe section (weld) | NPS up to 4: section A (one web); otherwise B (web with end gussets) |
| Sc | The class's pipe grade in B31.3-2022 Table A-1's first column (up to 100 °F) × 6.894757; SS by the stainless choice (D3) |
| Sh | The grade's B31.3-2022 row, interpolated between neighbouring columns (D3, D5). |
| Shoe allowable | The support material at the design temperature (D4): CS → A283 Gr.C; SS → A240 316/316L, or by choice (D7) A387 Gr.11 Cl.1 from 450 °C, else A283 Gr.C, except NPS up to 1.5, which takes the material table's line-stop plate grade |
| Load cases | Five: Sustain, Thermal, Hydrotest, Occasional and Blast. Each gets the table's three loads and the design pressure. |
| Criteria ("Shoe workbook rules") | Sustain 2·Sh; Thermal 1.25·Sc + 0.25·Sh; Hydrotest 2.4·Sc; Occasional 1.5·(Sc + Sh); Blast 2·Sc; each at most 206.84 MPa (30,000 psi: Kellogg 3810 Table B note 1, which the workbook leaves out; K2 in `docs/PIPE-SHOE-PLAN.md` §9) |
| Weld leg | 6 mm |

**Every standard size** ("Fill the whole shoe and every standard size"): one size row per NPS of the chosen table
and class. Each row brings what the rules above set by NPS: the OD, wall, pad size and thickness, mill tolerance, the
arrangement (or, for the weld table, the weld sheet's plates), the shoe allowable and the table's three loads, which go
into every load case. What does not change with the NPS (the class's Sc and Sh, the pressure, the criteria, the load
cases' names and kinds, pad on or off) is the shoe's own. A size whose own shoe material has no allowable at the
temperature (the small duplex sizes, whose line stop is the class's material) is left out with a note, never
given another size's allowable. The sizes the table gives no loads for (local-stress NPS 0.5 to 1.5) are checked
with 0, as the workbook does, and named in a note: their pass is for pressure alone.

## 4. What the workbook does differently, and what the app does

| Id | In the workbook | In the app |
|---|---|---|
| D2 | Its two shoe tables disagree: for the 26 sizes in both, most dimensions differ, and the loads range from 0.07× to 11×. So it checks local stress and the weld on different shoes. Its "Standard / High" switch on the weld sheet feeds no formula. | Both tables are kept exactly, named after their sheets, and the lookup sets a shoe up from either. **Settled by the owner, 2026-12-19: the weld table is the standard**, for the pipe and the weld alike. It is the default; the other is named "(older)" and its shoes say so. Only the older one has the other classes and NPS 0.5 to 1. |
| D3 | The SS hot allowable at 200 and 400 °C is 316L's, while its own row "A312 TP316/316L" holds 316's, which are higher (about 111 against 91 MPa at 400 °C). CRA's value matches no row. CS and SDSS equal their rows; DSS is 0.03 % off. | **SS, settled by the owner 2026-12-19: a choice, 316L by default or 316**, one set for Sc, Sh and the small shoes' plate. The workbook mixed them: 316L's Sh with 316's Sc and plate. **Since 2026-12-24 each reads its own B31.3-2022 row up to 900 °F (482 °C).** The workbook's two SS values are the 316L row's, to 0.02 MPa. Before, 316L had only those two and used the next hotter one in between and for Sc, and 316 stopped at 427 °C, where the workbook's row drops and rises again. **CRA is alloy 825, settled by the owner 2026-12-24.** The workbook names alloy 625 (B444 N06625), but its Sh, 160.64 MPa, is 23.3 ksi: alloy 825's (B423 N08825). Its Sc was alloy 625's 275.8 MPa, 1.7 times too high. Now Sc and Sh are both alloy 825's, at any temperature up to 482 °C, and the small shoes' plate is B424 N08825. |
| D4 | The weld check uses a fixed shoe temperature (CS 206 °C, SS 450 °C), not the design temperature. The fillet sits on the pipe, so on a hotter pipe this is unconservative. | The shoe is checked at the design temperature, or at a shoe temperature you set and justify, and the source says so. This shows what the workbook hid: A283 Gr.C, the CS shoe plate, has no tabulated allowable above 750 °F (399 °C), so at 400 °C you are asked for it. The private check proves the workbook's SH at its own fixed temperature. |
| D5 | Sh uses the 400 °C value at every temperature except exactly 200 °C, which is unconservative above 400 °C. | Interpolates the grade's row at the design temperature, and refuses outside the table or at a blank. At 400 °C this equals the workbook for CS. |
| D6 | The weld sheet interpolates allowables between whole hundreds of °F, skipping the 50 °F columns. | Interpolates between neighbouring columns. It is equal for CS (A283 Gr.C at 206 °C); the SS shoe (A387 at 450 °C) differs, and the private check proves the workbook's way gives its number. |
| D7 | Its material table gives an SS shoe A240 316/316L plate; its weld check takes A283 Gr.C, or A387 Gr.11 from 450 °C. | **A choice, settled by the owner 2026-12-19:** stainless plate by default, by the 316L or 316 choice (D3), or carbon steel by the weld check's rule, with a note. DSS, SDSS and CRA follow the weld check's rule: there is no allowable on file for their own plates. |
| D8 | Its NPS 10 Sch 10S wall is 4.49 mm; ASME B36.19M-2004 gives 4.19 mm. The thicker wall is unconservative. | **Corrected by the owner, 2026-12-23**, for every class but CS, in both shoe tables. `corrections` in shoe-db.js keeps the workbook's value, a filled shoe says which wall it has, and the private checks compare with the workbook at its own wall and pad. Its pad thickness for the same size goes to 4.19 mm with it, since every SS pad in the table is as thick as its pipe (owner, same day); the calculated pad width follows, the standard widths do not change. |

**What the two tables look like when run (2026-12-19, 19.6 bar g, 200 °C, with a pad).** Not used by the app:

- The older table's CS loads land almost on Kellogg's limit (0.9 to 1.12 of it at all but the two smallest sizes), and its sideways loads are always 0.3 of
  the vertical one. They look like a table of allowable loads. The workbook does not say so.
- In the weld table, NPS 24 keeps the shoe of NPS 20 and 22 but takes the loads of the large sizes (sideways 100 against 12 kN),
  so it fails for CS (1.59) and SS (2.52), well above its neighbours. It may be a slip in the table: check it against the shoe
  drawing.
- The weld table's height column is 100 or 150 mm for CS NPS 1.5 to 6, but the weld sheet bends every shoe at 200 mm. The app fills in
  200 mm, the safe side, and says so.

## 5. Proof

**`scripts/shoe-db-oracle-check.mjs`** (owner's PC) gives:
- 1,477 table cells equal the workbook's;
- 580 local-stress cases, set up from the workbook's own inputs (class, NPS, pad, load case, pressure, temperature), give its 10,150 looked-up values;
- 104 weld cases give its 1,300 (the shoe allowable taken at the workbook's fixed shoe temperature, D4);
- 52 SS shoe allowables differ only by D6.

**`scripts/shoe-db-check.mjs`** (CI) checks:
- the 33 ODs against the published inch sizes;
- the pad widths;
- the workbook's own hot allowables against their rows;
- every rule, as computed by hand.

Its falsifiers break the database and the rules 12 ways. Each break must fail the check.

**`scripts/shoe-sizes-db-check.mjs`** (CI): for both tables, every class, 300 and 400 °C, with and without a pad,
all 756 standard size rows check exactly as filling that NPS by hand (496 to a verdict; the rest stop at the same
input problem either way, D3 or D4). Its 18 falsifiers break the size rows, the pasted loads and the report's title
block.
