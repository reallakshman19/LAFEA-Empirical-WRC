# The WRC 537 calculator's usability review (tab 1), and what came of it

On 2026-12-26 the owner's reviewer entered made-up but realistic cases through the page and counted the effort. ADV/FEA checked
each finding against the code and the running page before changing anything. No stress, limit or verdict changed for a case
saved before this.

## The review's cases

- **1A:** shell 1219 × 16 mm, 3 mm corrosion, 1.5 MPa, 150 °C, S = 138 MPa; nozzle NPS 8 Sch 40, A106 Gr.B; pad 380 × 10 mm; weld leg 8 mm.
- **1B:** 1A with NPS 10 Sch 40 at 2500 mm, no pad, every load up by 20 %.

| kN, kN·m | P | VL | VC | ML | MC | MT |
|---|---|---|---|---|---|---|
| Sustained | −12 | 6 | 4 | 8 | 6 | 4 |
| Operating | −18 | 9 | 7 | 14 | 10 | 6 |
| Occasional | −20 | 12 | 10 | 16 | 13 | 7 |

Governing stress intensity, before and after: 1A 183.38, 255.46 and 304.77 MPa; 1B 283.73, 419.78 and 513.42 MPa.

## Taken

| Review | Before | Now |
|---|---|---|
| T1-01 | The paste box was folded above the sketch, and the starting Case 1 stayed after a paste | It sits with the load cases, and an untouched starting case goes. A case changed in any way stays |
| T1-02 | 18 boxes typed again for +20 % | One number and one press, for this case, the attachment or the vessel; one undo |
| T1-03 | A new attachment copied the loads of the selected one | It asks for its loads. "Duplicate N1 with its loads" is its own button |
| T1-07 | The nozzle's wall was checked as typed, with no word about corrosion | It has its own allowance (below) |
| T1-10 | The FE table named the case selected now | It names the attachment and case it was solved for |
| T1-10 | The last column of the FE's stress categories was cut ("by", "D,") at 1440 px too | It is in view, with no sideways scroll |

### The nozzle wall's corrosion

The check of the own wall now takes that wall's corrosion allowance off. **Blank takes nothing off, so no saved case changes.** While
it is blank and the shell has an allowance, the check says so and gives the ratio with the shell's taken off too; one press
does it. It is not filled in by itself, because it would change results, and whether the nozzle corrodes is the user's to say.

| Case 1A, own wall | 8.18 mm, as typed | 5.18 mm, 3 mm off |
|---|---|---|
| Sustained | 56.28 MPa, 0.41 | 87.18 MPa, 0.63 |
| Operating | 83.36 MPa, 0.60 | 128.21 MPa, 0.93 |
| Occasional | 97.01 MPa, 0.59 | 148.93 MPa, 0.90 |

The occasional row is with k = 1.2, the app's own then. With 1, its own since 2026-12-29, it is 0.70 and 1.08 (STRESS-CATEGORIES.md, section 9).

### The effort, counted as the review counts it

A pick from a list is two clicks. "Now" is counted from the steps of `e2e/wrc-tab1-review.spec.js`, not timed with a person.

| Case | Review | Now |
|---|---|---|
| 1A, first entry | 52 clicks, 88 characters, loads typed | 24 clicks, 30 characters and one paste |
| 1B, the change of mind | 28 clicks, 62 characters | 8 clicks, 7 characters |

A paste was there before too, but away from the load cases, so the review found it only on its second run of 1A (21 clicks, with
sizes typed on the sketch).

## Not taken

| Review | Why |
|---|---|
| T1-06, results columns on a phone | The owner's exception of 2026-12-26: no work on phone widths (AGENT-HANDOVER, section 3) |
| T1-08, "Convergence" under its badge on the LAFEA tab | Not seen: at 1440, 1200 and 1000 px the word and the badge stand apart |
| T1-08, opening on the last tab used | Each tab has its own link to bookmark (README, "Links"); which one opens first is the owner's choice |
| T1-04, shorter help | "Help text" already hides it, and the choice is remembered. Which lines to cut is a job of its own |
| T1-05, kN and kN·m by default | Changing a unit does not convert the numbers, so another default would change what the starting numbers mean. A paste reads its units from the header, and a new attachment keeps the units chosen |
| T1-05, load order | WRC 537's order and names stay. A paste takes the columns in any order |
| T1-09, a design code selector | It would choose the allowable's table, and no II-D table is loaded |
| A516 Gr.70 | Its row is needed from the owner (ENGINEERING-DATABASE, "Data needed") |
| Presets for the pad and the weld leg | Each needs a source. UW-16.1 and a pad rule are not on file |
| Editing every case in one grid | The paste does that from a spreadsheet; the multiplier covers the review's own case |
| Folding the inputs into tabs | It changes the whole page, so it is a decision for the owner after the other tabs' reviews |

"+ Add case" still copies the selected case, loads included, as its tooltip says: the boxes it fills are in view.

## Case 1A at the pad's edge (2026-12-28)

WRC 537 passed the sustained case at 0.89 and the shell FE failed it at 1.21, which the review had missed. Solid models agree with WRC 537 there. The owner then chose the ASME
limits at a pad's edge: [STRESS-CATEGORIES.md](STRESS-CATEGORIES.md), sections 3 and 6. The stresses above stand; the ratios at the pad's edge changed.
