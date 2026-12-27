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

## 2. The owner's to decide

- **Mill tolerance on external pressure starts at 0 %.** On the review's case (NPS 24, 9.53 mm wall, 6,000 mm between rings)
  Pa is 0.590 MPa at 0 % and 0.400 MPa at 12.5 %. Changing a default waits for the owner.
- **Moments on the branch tab, with a B31.3 stress check.** Today they are typed in the fatigue screen only. It is a new check, not a repair.

## 3. Not taken

- **Phone layout** (T2-06, T3-04, T4-04, T5-06, T6-06): out of scope for this app, by the owner.
- **FE results that do not settle** (T3-07, T4-09, T6-07): a mesh or model change. The tabs already say so beside each number.
- **Undo on every tab, US units on every tab, load cases on the trunnion tab** (T2-05, T3-05, T4-10, T5-10, T6-10, T7-10): new features.
- **Tabs that open on an example** (T2-08, T3-06, T4-07, T5-03, T6-08): the starting values are defaults.
- **Material by grade on the skirt and external pressure tabs** (T6-04, T7-02): needs a source for each grade's composition and chart.
- **Metres typed as millimetres** (T4-01, T7-07): a wall too thick for the pipe is refused now; a guess at the unit is not made.
