# The reviews of Empirical tabs 2 to 7 (27 Dec 2026)

Another agent used the live site as an engineer would, one report for each tab: pipe shoe, pipe trunnion, bare pipe,
branch connection, vessel skirt and pipe external pressure. This is what was taken from them, and what was not and why.
Tab 1 has a review of its own.

No limit, solver, mesh setting or default was changed for these, and a case that can exist gives the result it gave before
(`scripts/wrc-possible-sizes-check.mjs`, S6, holds the reviews' own cases to the numbers recorded before the change).

## 1. Misleading results

### Sizes that cannot exist

| Tab | What was typed | Before | Now |
| --- | --- | --- | --- |
| Pipe shoe | wall 200 mm on a 323.8 mm pipe | passed, worst ratio 0.34 (Kellogg 0.01 and 0.04) | refused |
| Pipe shoe | pad 100 × 100 mm under a 300 mm shoe; also one size of a size list, by itself | checked as if the pad were there | refused |
| Bare pipe | wall 200 mm on a 161.9 mm radius | the workbook's method gave 0.50 MPa | refused |
| Bare pipe | pad 0 mm, or shorter or narrower than the bearing | no word | refused |
| Branch | wall 200 mm on a 323.8 mm pipe | adequate, 0.006; k out-of-plane −0.01 | refused, no factors |
| Branch | pad 150 mm on a 168.3 mm branch | the pad took area away (−152.6 mm²) | refused |
| Branch | tolerance and corrosion as thick as the wall | two negatives made spare area | refused |
| Skirt | skirt inside radius 900 mm in a vessel of 1,200 mm | shell estimate 111.7 MPa | the estimate is refused; temperature and growth stay |
| Skirt | shell wall 1,500 mm at an inside radius of 1,200 mm | the FE stopped with "Maximum call stack size exceeded" | refused before it is meshed |

The rules, and why each stops where it does:

- **Wall:** the nominal wall must be less than half the outside diameter (`src/app/ui-kit/possible-size.js`). A wall of
  exactly half is a solid bar, not a pipe.
- **Shoe pad:** at least the length and width that the shoe's weld lines take. A pad that just covers them runs. None of the
  197 standard shoes in the database is refused.
- **Branch pad:** its outside diameter must be more than the branch's length on the run, d / sin β.
- **Skirt:** refused only when the skirt's *outside* radius is within the vessel's inside radius. A skirt flush with the
  outside of a thinner shell has its inside radius a little less than Ri, and that is a real detail.

### Passes that the FE does not bear out

When the hand check passes and the FE beside it is over its own limit, a warning now stands under the verdict
(`src/app/convergence/fe-over-limit.js`): on the shoe, trunnion, bare pipe, skirt and external pressure tabs. The verdict and its number stay. The
warning says whether the FE number had settled as the mesh got finer, and it goes when the inputs no longer match the run.

The review's trunnion 3A (NPS 10 Sch 40, NPS 6 Sch 40, thermal): Kellogg 0.89, passes. The FE at the weld is 441.3, 449.2 and
460.7 MPa on the three meshes against 413.6 MPa, and still rising. So the warning says that it has not settled.

The branch tab's FE gives flexibility and stress factors, and no stress to hold against a limit, so it has no such warning.

### Labels and notes

- **Trunnion, "Read at":** without a pad, Cu and Du have the same size once the signs are dropped, and the table named Cu, the first.
  With signs Du is −494.0 MPa and Cu 161.3 MPa. It now names Du, and says that Cu is alike.
- **"The inputs have changed since this run":** it stayed after a new run on the trunnion, branch, bare pipe, skirt and external
  pressure tabs. A new run now clears it.
- **Shoe sketch:** its caption gave the first load case's loads whichever case was picked. It follows the case now.
- **Trunnion sketch:** the arrows turn with the load's sign, so FA −15,000 N points into the pipe.

Checks: `scripts/wrc-possible-sizes-check.mjs`, `scripts/wrc-fe-over-limit-check.mjs`, and their falsifiers.

## 2. Fewer clicks and less typing

A saved case opens with the values and results it was saved with: nothing below fills or follows on opening. On 150 altered
cases a tab, the values were the same as on the version before both changes, and so were the results, except the sizes that section 1 refuses.

| Tab | Before | Now |
| --- | --- | --- |
| Skirt | inside radius 1,018, head wall 18 and attachment depth 18 mm stayed when Ri, shell and skirt became 1,200, 20 and 12 | they become 1,220, 20 and 12, until one is typed over |
| Bare pipe, branch, trunnion, shoe, external pressure | a new pipe size cleared the schedule and the wall | the schedule is kept by its name, with the new size's wall |
| Branch | the same material picked twice, and how it is made | the branch takes the run's, while the two are alike |
| Shoe | "From the database" left size, schedule and both materials on "Choose…"; picking NPS 12 then marked 323.85 mm as an override | the lists name the shoe that was filled in |
| Trunnion | a weld leg alone raised a red "input required" for three weld limits | the leg alone asks for nothing; a leg and one limit ask for the other two |
| External pressure | opened on a red "input required: factor B", and the material did not fill its table | opens without one; carbon and low-alloy steel fill table CS-2 |
| All | the last two sub-tabs lay past the edge at 1,440 px | the strip wraps |

What stands behind each rule:

- **Following:** a size follows only while it still agrees with what it follows. The skirt's three do in the starting case, and the branch's
  material does. Nothing about it is kept in the case.
- **Schedule:** STD stays STD. Where a wall has two names that part in the new size (Sch 40 / STD in NPS 6 is 7.11 mm; in NPS 12 Sch 40
  is 10.31 and STD 9.53), STD, XS or XXS is kept, and the line under the list gives the other wall. Asked for as before: the starting
  example's own schedule, a wall that was typed, and a size without that schedule. The WRC 537 tab is not changed.
- **Shoe:** the shoe tables keep their own diameters (323.85 mm; B36.10M rounds to 323.8), so no result moves. A material is named only when
  the database gives the allowable that was filled. A new temperature then gives new allowables.
- **Table CS-2:** a chart depends on the yield as well as the composition, and the tab knows only the composition. The rule is the table's own
  title in the source in hand (II-D metric 2019, Table CS-2): carbon and low-alloy steel, yield 207 MPa (30 ksi) and over. That condition stands under the choice,
  which can be changed. No other material fills a table: CS-1 and the stainless tables are not in hand, and HA-5 is in hand for one grade.

Check: `scripts/wrc-fewer-clicks-check.mjs` and its falsifiers.

## 3. Small faults left over

Five findings that the first two rounds missed or only half covered.

| Finding | What was seen | Now |
| --- | --- | --- |
| T2-09, shoe | a blank web length, gusset length or plate thickness put NaN in the plan's drawing | a sentence stands in place of the plan; the check waits for the size, as it did |
| T3-09, trunnion | the pad's thickness, cleared to type another, put NaN in the section through the weld | the section is not drawn until it is typed |
| T5-07, branch | the example's allowable showed as 136.55172413793105 | it shows as 136.55; the case and the check keep it whole |
| T7-04, external pressure | the two boxes for a typed factor B stayed with a material table chosen | they are put away; what they hold is kept |
| T4-01, bare pipe | a wall of 0.00953 on a 161.9 mm radius gave its stress without a word | a warning under the verdict and in the record; the result is not changed |

- **T2-09, the other half:** the Plates table does not keep the old length beside a blank one: it goes blank too. For a shoe with plates of its own, as "From the
  database" fills it, the web length box is put away and the plates' own lengths count.
- **T3-09:** ticking the pad does not do it by itself, since its thickness starts at a number. Clearing the thickness does, once a weld leg is typed.
- **T5-07:** the rule is for every tab on the page kit: a number of more than 12 figures is what a conversion left, and shows two decimals or five figures. A shorter one, so any that
  is typed by hand, is shown as it is.
- **T4-01:** the warning starts at a wall of a thousandth of the diameter. That is no limit of the method. It is where the app's UG-28 check stops too (Figure G's last line), and the thinnest
  wall of ASME B36.10M and B36.19M is a 171st. Every wall in those tables, typed in metres, is past it.

Check: `scripts/wrc-tabs-last-faults-check.mjs` and its falsifiers.

## 4. The last four

Left out at first as new features, small items and layouts; built on the owner's word of 27 Dec 2026 ("Build all four"). No limit, solver, mesh setting or starting value
changed, and a saved case opens with the values and results it had.

| Finding | What was seen | Now |
| --- | --- | --- |
| T3-05, T4-10, T5-10, T6-10, T7-10 (the undo part) | a wrong edit, or "Start again from the example", could not be taken back on tabs 3 to 7 | Undo and Redo, by button and by Ctrl+Z and Ctrl+Y, as on tabs 1 and 2 |
| T2-10, shoe | "From the database" put the table's five load cases over the ones that were typed | "Keep the load cases I typed", ticked at the start |
| T3-10, T6-09, T7-08 | the FE run buttons stayed on with blank or impossible inputs, and refused only after the click | the button is off, and the line under it says what is missing or wrong |
| T2-03, shoe | the plate and load case tables scrolled sideways in the input card | two lines to a plate or a load case, nothing cut off |
| T4-05, bare pipe | the last column of the FE's convergence table, the reason for each verdict, was cut off | the columns stand closer; it fits at 1,440 and at 1,366 px. The same table is on every FE tab |
| Seen after the branch moments, 27 Dec 2026 | "Start again from the example" stood on a second line on the branch tab | the title's line wraps before a button does |

- **Undo:** a step is the whole case, so a list goes back with what it filled in and what followed it. The typing in one box is one step. A project that was opened
  and a case sent back from the modeller can be taken back too. The steps are for the visit; they are not saved. The fatigue screen's own boxes and an FE run
  are no part of the case, so Undo leaves them alone.
- **Load cases:** they are the user's own once one differs from the starting example and from what a database fill, or a standard size opened from the
  sizes table, put there. Otherwise a fill replaces them, as before. With kept loads "every standard size" checks each size with them, and the source line and the report claim
  nothing of the table's loads. Unticked, the box gives the fill as it was.
- **Run buttons:** on the trunnion tab "Compare the two joints" waits as well. A blank load on that tab stops nothing: its FE solves unit loads, and the numbers follow the loads.
  Two sizes that cannot be were run before as something else, and now wait: a pad 0 mm wide or thick (run as no pad), and a trunnion wall below 0 (run as a solid one).

Check: `scripts/wrc-tabs-last-four-check.mjs` and its falsifiers; the layouts and the keys in the browser tests.

## 5. The owner's to decide

- **Mill tolerance on external pressure starts at 0 %** (T7-06). On the review's case (NPS 24, 9.53 mm wall, 6,000 mm between rings)
  Pa is 0.590 MPa at 0 % and 0.400 MPa at 12.5 %. **Decided 2026-12-27:** it starts at 12.5 %, and a saved case keeps its own (EXTERNAL-PRESSURE.md).
- **Moments on the branch tab, with a B31.3 stress check.** Today they are typed in the fatigue screen only. It is a new check, not a repair.
  **Decided 2026-12-27:** built, as a check of its own with every moment blank at the start (T5-02; [BRANCH.md](BRANCH.md), section 7).

## 6. Not taken

- **Phone layout** (T2-06, T3-04, T4-04, T5-06, T6-06): out of scope for this app, by the owner.
- **FE results that do not settle** (T3-07, T4-09, T6-07): a mesh or model change. The tabs already say so beside each number.
- **US units on every tab, load cases on the trunnion tab** (T2-05, T3-05, T4-10, T5-10, T6-10, T7-10): new features. Undo was taken after all (section 4).
- **Tabs that open on an example** (T2-08, T3-06, T4-07, T5-03, T6-08): the starting values are defaults.
- **Material by grade on the skirt and external pressure tabs** (T6-04, T7-02): needs a source for each grade's composition and chart.
- **Metres typed as millimetres on the external pressure tab** (T7-07): taken after all on 2026-12-27, with the bare pipe tab's warning (section 3, T4-01; EXTERNAL-PRESSURE.md).
- **Smaller ones left as they are:** a pressure unit for the shoe (T2-05), a pad size
  for a new branch (T5-08), the vessel's diameter in place of its radius (T4-06, T6-05), a full
  vacuum button (T7-09), and moving the UG-47 and Appendix 1-8 checks out of the external pressure tab (T7-05).
