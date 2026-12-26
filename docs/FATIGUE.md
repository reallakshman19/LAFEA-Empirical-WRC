# Fatigue screen from the FE hot spots (roadmap 3.2)

Agent ADV/FEA, 2026-12-23 (work-plan row ADV/FEA-44). Code: `src/app/fatigue/` (`iiw-fatigue.js` the curve and the
screen, `hot-spot-range.js` the range at one hot spot, `fatigue-ranges.js` the ranges from the FE results, `fatigue-card.js`
the section on each tab). Check:
`scripts/wrc-fatigue-iiw-check.mjs`, with its falsifiers (both in `check:all`). Browser tests: `e2e/trunnion-calculator.spec.js`
(after a run on three meshes) and `e2e/branch-calculator.spec.js` (after one). Changed 2026-12-24 (ADV/FEA-46): no verdict
for a hot spot that has not converged, and the source of the curve (sections 3 and 6); and again that day (ADV/FEA-48): the
WRC 537 tab's nozzle and lug, a class for each hot spot, two load states, principal stress and mixed sizes (section 7).

## 1. What it is

The pipe trunnion, pipe shoe and branch tabs already read the IIW structural hot-spot stress from their shell FE: the
stress 0.4·t and 1.0·t from the weld toe, carried in a straight line to the toe. The screen holds that stress range to
an S-N curve and says how many cycles it would take. It sits under each tab's shell FE section, with its own
inputs (load cycles, how they cycle, fatigue class, γM and the two load states, kept in this browser apart from the case). No hand number or verdict changes,
and nothing empirical depends on it (decision 7, the owner's rule of 2026-11-28).

## 2. The choice (roadmap 3.2 named it: VIII-2 5.5 or IIW FAT)

**Default: the IIW structural hot-spot route, FAT 90.** Hobbacher, *Recommendations for Fatigue Design of Welded Joints
and Components*, IIW document XIII-2460-13 / XV-1440-13, 2nd edition, Springer 2016.

- The FE's hot spot *is* this route's stress, read at this route's own points. Nothing new has to be computed.
- ASME VIII-2 5.5.3 (elastic analysis) needs a peak stress with a fatigue strength reduction factor; 5.5.5 (structural
  stress) needs the equivalent structural stress range from the through-wall section, with its own master S-N curve and
  thickness and bending-ratio terms. Both are other quantities. Either can be added on request; the owner can switch the
  default before the merge.
- FAT 90 is the class for a **load-carrying** fillet weld toe: a trunnion, a shoe's plates and a branch all pass the
  load through the weld into the pipe. FAT 100 (non-load-carrying fillet weld or a butt weld) is the other choice.

## 3. The numbers

- S-N curve (characteristic, steel, normal stress): N = 2·10⁶·(FAT_d/Δσ)³ down to the knee at 10⁷ cycles, then slope 22
  (no fatigue limit). FAT_d = FAT·f(t)/γM.
- Thickness: f(t) = (25/t)^0.3 for a wall over 25 mm (as-welded toes of attachments and T-joints), else 1. t is the wall
  the FE reads the hot spot on: pipe and pad together at the weld toe on a pad, the pipe at the pad's edge, the pipe at
  a shoe's or branch's toe.
- γM from 1 (default 1, typed).
- As-welded, no mean-stress or toe-treatment benefit, steel in air below 100 °C, constant amplitude: Miner sum D = n/N
  against 1.

**Range.** The principal hot-spot stress near the perpendicular to the weld toe (section 7). From zero to the loads typed, each
load cycles on its own, so the largest over every sign of the loads is taken; that is never less than the range of the same
loads cycling together, nor than the sum of their sizes straight across the toe, which was the range until 2026-12-24. Across
the toe: at a trunnion's or branch's points A and B (on the pipe's
axis) the stress along the pipe, at C and D the stress around it; at a shoe's toe the one its station names. **The
pipe's own beam stress is kept in**: it is part of the structural stress at the toe (the tables beside Kellogg take it
away only to compare like with like).

**Convergence.** Each range is judged on the run's three meshes with the shared verdict (roadmap 1.1, structural stress
limit 5 %). Only a hot spot that passes gets cycles, damage and a fatigue verdict. One that is not converged, singular or
not judged (fewer than three meshes) shows its range and that flag, and "No verdict". The screen as a whole fits only when
every hot spot has a verdict and fits; one converged hot spot that fails makes it fail, whatever the others say. Until
2026-12-24 such a hot spot was still given its cycles, and read "Fits (not converged)".

**What that means for the tabs' examples** (three meshes, the second shown):

| Tab, load | Hot spot | Range | Over the three meshes | Fatigue |
|---|---|---|---|---|
| Trunnion, as typed | Weld toe | none (11.917 MPa until 2026-12-24) | cannot be read beside the trunnion | no verdict |
| Trunnion, as typed | Pad's edge | 6.035 MPa | slow, 7.2 % left (GCI) | no verdict |
| Branch, in-plane, 1 kN·m (rigid weld) | Weld toe | 45.526 MPa | diverging, -2.6 % on mesh 3 | no verdict |
| Branch, out-of-plane, 1 kN·m (rigid weld) | Weld toe | 161.130 MPa | diverging, +5.2 % on mesh 3 | no verdict |
| Branch, torsion, 1 kN·m (rigid weld) | Weld toe | 16.170 MPa | oscillating, under 0.1 % in all | no verdict |

That was the state on 2026-12-24. Since 2026-12-25 a number that goes up and down between meshes passes when it swings by no more than 2 % in all
(src/core/mesh-convergence/verdict.js, the owner's decision, for every FE number of the app; [MESH-SWINGS.md](MESH-SWINGS.md) lists what newly passes). Torsion loads the toe in shear: until the principal stress was read (section 7) its row was 0.540 MPa and
nearly all mesh.

**The branch tab** has no loads, so it gives, for 1 kN·m of each moment alone (in-plane, out-of-plane, torsion), the
hot-spot range on the run and the range of that moment the typed cycles allow. Since 2026-12-24 (ADV/FEA-50) it reads the
run with the rigid weld ("How much the weld matters") and no other, because the main run, which has no weld, read 12 to 21 %
low out of plane against welded solids; no rigid run, no result. That run seldom converges, so an allowed out-of-plane range
is rare: docs/BRANCH.md, section 6, has the figures before and after. Moments that cycle together add their
stresses; that table does not combine them.

**The trunnion tab reads its main run, and the rigid weld would not help it** (ADV/FEA-50, figures only, taken before the weld toe moved on
2026-12-24: docs/PIPE-TRUNNION.md, "Where the weld toe is read"; on this example the main run now has no weld-toe range at all). Against the welded solid of
the tab's own padded example (public/calculix/sizes.json; whole wall 40.8 mm, too thick for shell theory), stress across the toe:

| Weld leg | Moment round the pipe (MC): no weld / rigid | Along (ML): no weld / rigid | Pull (FA): no weld / rigid |
|---|---|---|---|
| 10.97 mm | -13.1 % / -15.1 % | +41.1 % / +26.7 % | +18.9 % / +29.7 % |
| 20 mm | +1.8 % / -10.9 % | +60.4 % / +24.7 % | +23.7 % / +35.4 % |

The rigid weld reads lower than the main run there under MC, the one low figure. Without a pad (11 trunnions) the main run
reads from 6.8 % low to 60 % high over the three loads. The tab now warns when there is a pad.

## 4. Criteria, written before the first run (2026-12-23)

F1 the curve: 2·10⁶ cycles at FAT, 10⁷ at the knee, the two pieces meet (1e-9), the inverse agrees. F2 slopes 3 and
22. F3 f(t) and γM, and refusals. F4 a worked example by hand: FAT 90, 30 mm, γM 1.15, Δσ 80 MPa, 400,000 cycles:
FAT_d 74.10 MPa, 1.589 million cycles, D 0.252, range allowed 126.70 MPa. F5 the screen's words. F6 a trunnion FE: each
range read again from the raw points, linear in the loads, beam kept in. F7 a branch FE: per-unit ranges. F8 a shoe's
stations: across the toe, signs disregarded. F9 a hot spot that is not converged, singular or not judged gets its flag and
no cycles, damage, allowed range or verdict, in the numbers and on the page (added 2026-12-24, as
is F10). F10 the screen says where the curve was read
and what was not checked. All pass, with F11 to F15 (section 7), and every falsifier is killed. F4's hand value was corrected once before it passed (a rounding slip in the hand working, 74.0961 to 74.0952 MPa); the code did not change.

The tabs' examples, mesh 0 (shown here, not frozen): the trunnion's pad edge 5.9 MPa at its typed loads; its weld toe
cannot be read (docs/PIPE-TRUNNION.md).

## 5. Limits (also on each tab)

1. A screen by the IIW hot-spot route from this app's shell FE: not a code fatigue assessment (no ASME VIII-2 5.5,
   B31.3 or EN 13445 check).
2. From zero to the typed loads, each load cycles on its own (the worst of their signs); between two load states only those two
   are compared.
3. The principal stress within 60° of the perpendicular to the toe, never less than the stress straight across it.
4. No pressure in the FE.
5. Steel in air below 100 °C, as-welded. One range at a time: for cycles of mixed size the reader adds up the damage of every
   range and holds the sum to 0.5.
6. No verdict for a hot spot that has not passed the convergence verdict on three meshes.
7. The IIW's cap on the hot-spot range, twice the yield strength (2008 edition, section 3.3.1), is not checked: the screen
   asks for no yield strength.
8. The thickness correction uses the wall at the hot spot. The IIW's effective thickness also looks at the attachment's
   length between weld toes (section 3.5.2.1), and that is not worked out.
9. A thin-shell reading on the mid-surface: the weld's throat and root are not checked.

## 6. Where the curve was read (2026-12-24)

The numbers were first written from memory. They were then read in the IIW's own 2008 edition, document IIW-1823-07
(ex XIII-2151r4-07 / XV-1254r4-07), December 2008, typing errors corrected October 2012, as posted at svv.cz:

| In the code | 2008 edition |
|---|---|
| Slope 3, normal stress | section 3.2, page 37 |
| Knee at 10⁷ cycles, constant amplitude | section 3.2, page 37 |
| Slope 22 past the knee, no fatigue limit | section 3.2, page 39, and figure (3.2)-2 (very high cycles) |
| FAT 100 and FAT 90 at the hot spot | table {3.3}-1, pages 72 and 73 |
| Reference 25 mm, exponent 0.3 as welded | section 3.5.2.1 and table {3.5}-1, pages 77 and 78 |

- **There is no cut-off in the code, on purpose.** Figure (3.2)-1 (standard applications) ends at the knee, but the text
  says that newer tests do not bear out a fatigue limit and that the curve goes on about 10 % lower for each ten times the
  cycles. Slope 22 is the careful choice of the two: it never gives endless life.
- **Not confirmed:** the 2nd edition (Springer 2016), which the screen names as its method, was not opened, and a third
  edition is out (2024). Someone with the book should check the curve past 10⁷ cycles, table numbers and the effective
  thickness. The text of the 2008 copy could be read only as extracted text, so the effective thickness rule, whose
  signs did not come through clearly, is listed as a limit and not coded.
- The Miner sum 0.5 for cycles of mixed size: *Welding in the World* (2024), doi 10.1007/s40194-024-01882-7,
  section 2.2, quoting the IIW. Below 10⁷ cycles, the range most piping and supports see,
  only FAT and slope 3 matter.

## 7. Nozzles and lugs, a class for each hot spot, two load states (2026-12-24, ADV/FEA-48)

**The range.** Where the surface has stress both ways, the IIW takes the principal stress that acts within 60° of the
perpendicular to the weld toe (2008 edition, section 2.2.3.1, page 20). `toeRange` takes the larger principal stress of
those within 60°, and never less than the stress straight across the toe: that floor is this app's, on the careful side. So no
range is below what the screen gave before, and one with much shear is higher:

| Tab's example, mesh 2 | Straight across, as before | Now |
|---|---|---|
| Trunnion, weld toe (as read until 2026-12-24) | 9.458 MPa | 11.917 MPa, 37° from straight across |
| Trunnion, pad's edge | 5.905 MPa | 6.035 MPa |
| Branch with its pad, rigid weld, in-plane, 1 kN·m | 45.483 MPa | 45.526 MPa |
| The same, out-of-plane | 161.128 MPa | 161.130 MPa |
| The same, torsion | 0.540 MPa | 16.170 MPa |
| Shoe, Occasional case, at the shoe's toes | 80.963 MPa | 81.743 MPa beyond the ends, 70.810 MPa beside the plates |
| The same, at the pad's edge | 37.746 MPa | 43.122 MPa beyond its end, 35.268 MPa beside it |

**Two load states.** "Between two load states, signs kept" takes the difference of the two states' stresses, whichever comes
first. State A is the trunnion's typed loads, a shoe's load case, or the WRC 537 tab's case shown; the branch, which has no
loads, asks for both. A blank load is asked for, never taken as 0. Trunnion example, FC turned from +10,000 to -10,000 N with
FA and FL at 0 in both: twice FC's own range (15.17 MPa as the toe was read then).

**A class for each hot spot.** Each row has its own choice, FAT 90 or 100, or the screen's. A shoe's toes beside its plates and
beyond their ends are now rows of their own, since their welds can differ.

**How it cycles.** One size: slope 22 past 10⁷ cycles and a Miner sum of 1, as before. Part of a history of mixed sizes: slope 5 past
the knee and a sum of 0.5, as Leitner et al. give them from the IIW recommendations (*Welding in the World*, 2020,
doi 10.1007/s40194-020-00946-8, open access). The cycles shown are then half of the curve's.

**f(t) and γM.** f(t) has a column of its own. γM is from the design code in force: the IIW says so (section 1.6) and gives its own
table by consequence of failure in its section 5.3, whose text could not be read here, so no value of it is quoted.

**The WRC 537 tab.** A nozzle, trunnion or lug there is a stiff plug or plate on the shell, solved for one case's six loads
together. Its hot spots are read on the same element rings as the 8 WRC points (`ring-hot-spots.js`), 0.4 and 1.0 walls from the
attachment's edge, or from the pad's edge where there is a pad, and carried to the edge. The 8 points and the
WRC 537 comparison keep every digit. The loads of a case cycle together (signs kept), from zero or against another
of the attachment's cases once that has been solved. The examples, three meshes, the second shown:

| Example | Along the shell (A, B) | Round it (C, D) |
|---|---|---|
| 10-inch trunnion on a 24-inch pipe | 49.523 MPa, oscillating (0.4 %) | 122.812 MPa, passes |
| Lug 200 by 100 | 108.485 MPa, passes | 66.460 MPa, passes |
| γ = 5 reference case | 59.595 MPa, passes | 55.972 MPa, passes |
| CAESAR II case, γ = 48 | 0.609 MPa, passes | 2.260 MPa, passes |
| 36-inch nozzle, at the pad's edge | 17.764 MPa, passes | 92.239 MPa, passes |

Its limits are on the tab: no weld of its own; against solids of a full bar on 25 pipes this FE's stress intensity at the edge read
from 15 % low to 12 % high at a radius of 30 walls or more, and up to 85 % high on thicker shells (public/calculix/sizes.json); a
lug's corners are not read.

**Criteria.** F11 the range, worked out again by eigenvalues on 2,000 random stresses, and at the 60° limit. F12 slope 5 and the sum of
0.5 by hand, and a class for one hot spot. F13 two states. F14 the rings: a straight-line stress is carried to the edge by the
rule, each axis with its own toe direction, nothing read where the rings end short of one wall. F15 the WRC 537 tab's data. F6 and
F8 now work out the principal stress over every sign of the loads.

PR 160, a second screen built on 2026-12-23, was read as a source for the nozzle and lug rings. No code of it was taken over.

## 8. What the screens do not read (2026-12-24, ADV/FEA-63)

The Branch and Trunnion rows are from before section 9, which reads both sides of the weld there; their warnings are gone. The WRC 537 tab's stand.

Every screen reads the pipe's, run's or shell's side of the weld, at the axis points. CalculiX solids of 30 joints, 10 nozzles among them, and
4 lugs (`tools/calculix/solid/README.md`) show a higher stress elsewhere, so a "Fits" could be wrong:

| Screen | Attachment's own side, against what the screen reads | On the side it reads |
|---|---|---|
| Branch (rigid weld's run), 10 branches with half the run's wall | 1.5 to 3.4 times without a pad, 1.8 to 6.7 with one | torsion up to 53 % low |
| Trunnion (main run), 9 trunnions with half the pipe's wall | up to 2.0 times under a pull or bending, 2.7 to 5.4 under torsion | torsion 19 to 49 % low |
| WRC 537 tab, 10 nozzles | up to 3.8 times under a pull or bending, 1.8 to 5.1 under torsion | torsion 9 to 64 % low, ML up to 46 % low |
| WRC 537 tab, 4 lugs (without a weld; with one: section 12) | not compared | torsion 59 to 77 % low (towards a corner), the rest up to 23 % low |

**What a screen does that has such a warning.** A warning stands above their inputs and results (`src/app/fatigue/not-read.js`). The stress ranges are shown as before, but no cycles, no
damage, no allowed moment and no "Fits" (`withhold`; status `NOT_ALL_READ`). A hot spot that already fails still says "Does not fit", with its
cycles: the stress read is one that acts at the weld, and dropping the failure would hide it. The Branch tab's table of allowed moments never gives a number.

**Why not only a warning.** Life goes with the stress cubed: a stress 2 times too low gives 8 times the cycles, one 6.7 times too low 300 times.
**Why no factor.** The figures come from a few shapes and scatter by 2 to 5 times, so multiplying by them would be a guess. The repair is to read
the attachment's side and the way round the toe. Then the warning goes, tab by tab.

**The shoe** had a warning only until 2026-12-25, because its plates' side had never been compared. Section 13 compares it: it gives no pass now.

The examples and figures in sections 3, 6 and 7 that give cycles or an allowed moment are from before this change.

Check: `scripts/wrc-fatigue-not-read-check.mjs` and its falsifiers. The warnings' figures are worked out again from the solids' result files.

## 9. Both sides of the weld, the whole way round (2026-12-24, ADV/FEA-64)

The "Now" figures below are from before section 11 (2026-12-25), which has today's.

The Branch and Trunnion tabs' screens now read the toe on the pipe (or its pad) and on the tube at every column of the mesh, on both faces, and the pad's
edge the same way (`src/app/trunnion/toe-round.js`). The largest on each side is a row of its own. No factor is applied: each is a stress the FE has there.

- **Which run.** The one with the rigid weld ("How much the weld matters"), on both tabs. Its rigid piece ends at the two toes, so both can be
  read. Without a weld the model has no toe on the tube, and the weld-line joint read 21 to 74 % low there under a pull or bending in a trial on these solids. So the Trunnion tab's screen now needs a weld leg and that run, where it
  read the main run before. No other number on either tab changes.
- **How.** 0.4 and 1.0 of the wall on from the toe, carried to it, as before. On the pipe the stress is turned to the toe's own direction; on the tube the wall is the tube's.
- **A solid trunnion** is a stiff stand-in in this model, so its own side is not read, and its screen still gives no pass.

**Against the solids** (`tools/calculix/solid/more.json`; branch or trunnion of half the pipe's wall, mesh 2). The highest range on either side of the weld, app over solid. Under 1 is the
unsafe side:

| Joint: Rm/T, d/D, pad | Before: FA | ML | MC | MT | Now: FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| branch 5, 0.55, 0.33 | 0.38 | 0.25 | 0.42 | 0.30 | 1.52 | 1.32 | 1.24 | 1.17 |
| branch 10, 0.35, 0.33 | 0.45 | 0.29 | 0.41 | 0.22 | 1.45 | 1.35 | 1.25 | 0.96 |
| branch 10, 0.55, 0.33 | 0.33 | 0.24 | 0.34 | 0.34 | 1.38 | 1.36 | 1.28 | 0.92 |
| branch 10, 0.55, 0.5 | 0.23 | 0.15 | 0.23 | 0.26 | 1.42 | 1.35 | 1.33 | 0.89 |
| branch 10, 0.75, 0.33 | 0.27 | 0.22 | 0.29 | 0.56 | 1.30 | 1.32 | 1.27 | 1.10 |
| branch 20, 0.55, 0.33 | 0.26 | 0.19 | 0.26 | 0.18 | 1.25 | 1.22 | 1.22 | 0.98 |
| trunnion 5, 0.55, 0.33 | 0.76 | 0.51 | 0.90 | 0.23 | 1.44 | 1.22 | 1.31 | 1.26 |
| trunnion 10, 0.35, 0.33 | 0.81 | 0.61 | 0.88 | 0.23 | 1.42 | 1.30 | 1.31 | 1.13 |
| trunnion 10, 0.55, 0.33 | 0.83 | 0.61 | 0.91 | 0.23 | 1.37 | 1.30 | 1.33 | 1.20 |
| trunnion 10, 0.55, 0.5 | 0.77 | 0.51 | 0.82 | 0.19 | 1.36 | 1.26 | 1.31 | 1.22 |
| trunnion 10, 0.75, 0.33 | none | none | none | none | 1.30 | 1.25 | 1.31 | 1.24 |
| trunnion 20, 0.55, 0.33 | 0.88 | 0.65 | 0.88 | 0.26 | 1.29 | 1.22 | 1.29 | 1.12 |
| branch 10, 0.35, none | 0.75 | 0.51 | 0.69 | 0.31 | 1.43 | 1.35 | 1.20 | 0.99 |
| branch 10, 0.55, none | 0.55 | 0.45 | 0.57 | 0.44 | 1.36 | 1.37 | 1.21 | 0.94 |
| branch 10, 0.75, none | 0.40 | 0.41 | 0.47 | 0.62 | 1.27 | 1.33 | 1.18 | 1.19 |
| branch 20, 0.55, none | 0.47 | 0.40 | 0.46 | 0.30 | 1.23 | 1.24 | 1.17 | 1.03 |
| trunnion 10, 0.35, none | 0.97 | 0.85 | 1.12 | 0.32 | 1.42 | 1.34 | 1.30 | 1.09 |
| trunnion 10, 0.55, none | 0.95 | 0.82 | 1.07 | 0.33 | 1.39 | 1.35 | 1.31 | 1.13 |
| trunnion 10, 0.75, none | 0.89 | 0.82 | 1.00 | 0.33 | 1.32 | 1.29 | 1.28 | 1.18 |
| trunnion 20, 0.55, none | 0.99 | 0.85 | 1.00 | 0.37 | 1.31 | 1.27 | 1.27 | 1.03 |

- **Now on the safe side under a pull and bending in all 20:** 17 to 52 % high. Under torsion from 11 % low (a branch on a thick pad) to 26 % high.
- **Torsion on a branch gets no pass (owner's choice, 2026-12-24).** It reads low on 6 of the 10 branches, by up to 11 %, which can make a life 1.4 times
  too long. So on the Branch tab torsion alone, and any two load states whose torsion differs, by however little, get "No verdict" with the reason beside
  it: no "Fits", no cycles, no allowed moment. The range is still shown, and a hot spot that already fails still says so. Torsion that is the same in both
  states has no range and changes nothing, so those two states keep their verdict. Bending alone and the Trunnion tab (3 to 26 % high) are as they were.
- **It reads high because the weld is rigid.** A real weld gives a little. The solids have a weld of the same leg.
- **It settles better than the old reading.** On the 10, 0.55 branch without a pad, mesh 1 to 2 to 3, the largest moves by 0.1 and -1.4 % (ML), -2.6 and -7.3 % (MC), and -0.1 and 0.2 % (MT). On the
  run's side, which the screen read before, MC rises by 3.6 and 5.7 %. A range that does not pass the verdict still gets no cycles.
- **Not compared:** other weld legs (a tube as thick as the pipe: section 11), the inside face, the pad's edge.

**Checks.** `scripts/wrc-toe-round-check.mjs`: the stresses read on the tube carry the load applied (within 8 %), the pipe's agree with the axis points (within
1 %), and a made-up linear stress is read exactly; `wrc-fatigue-not-read-check.mjs`: the figures on the screens, from the solids' file, and that a branch's torsion gets no pass (N7).
The WRC 537 tab's nozzle and pipe trunnion do the same once solved with their weld (section 10), and its lug since 2026-12-25 (section 12); its solid bar still reads the shell's side only (section 8).

## 10. The WRC 537 tab: a nozzle or pipe trunnion solved with its weld (2026-12-24, ADV/FEA-65)

The "Now" figures below are from before section 11 (2026-12-25), which has today's.

The tab's cross-check has a stiff plug, with no wall and no weld, so the attachment's side cannot be read from it. "Solve with the weld", above the fatigue screen, solves
the attachment as the Branch and Trunnion tabs do (`src/app/wrc/wrc-weld-run.js`): a tube of its own wall, open to the shell for a nozzle and closed for a trunnion,
a rigid piece over the weld's leg, three meshes in the background. The screen then reads it as section 9 says.

- **What it needs.** Two inputs under "Attachment": the fillet weld leg (new) and the wall thickness at the shell. Both are saved with the case. No other number uses the leg.
- **Loads.** Solved for unit loads, so one run serves every load case, and the second load state needs no run of its own. The case's loads act where the attachment meets the shell's
  outside surface; the bending that a sideways force would add over the tube's length is taken off again.
- **Without that run** the screen reads the cross-check as before, warns as before and gives no pass. The cross-check itself changes in nothing.
- **Torsion on a nozzle gets no pass,** as on the Branch tab, because it is the same model: low on 7 of the 20 solids of branches and nozzles, by up to 11 %. On the 10 nozzles
  alone it is 1 % low to 12 % high. A trunnion's torsion reads high and is judged.

**Against the solids** (`more.json`; the highest range on either side of the weld, app over solid; under 1 is the unsafe side; a pad was compared on branches only):

| Nozzle: Rm/T, d/D, its wall over the shell's | Before: P | ML | MC | MT | Now: P | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| 10, 0.35, 0.5 | 1.27 | 0.79 | 1.01 | 0.34 | 1.43 | 1.35 | 1.20 | 0.99 |
| 10, 0.35, 1 | 1.81 | 1.54 | 1.55 | 0.53 | 1.31 | 1.18 | 1.18 | 1.06 |
| 20, 0.35, 0.5 | 0.91 | 0.61 | 0.83 | 0.32 | 1.31 | 1.31 | 1.20 | 1.04 |
| 20, 0.35, 1 | 1.41 | 1.14 | 1.37 | 0.54 | 1.17 | 1.11 | 1.11 | 1.12 |
| 20, 0.5, 0.5 | 0.79 | 0.47 | 0.77 | 0.29 | 1.26 | 1.25 | 1.18 | 1.04 |
| 20, 0.5, 1 | 1.32 | 0.92 | 1.36 | 0.49 | 1.12 | 1.10 | 1.08 | 1.12 |
| 40, 0.35, 0.5 | 0.69 | 0.39 | 0.67 | 0.23 | 1.19 | 1.19 | 1.14 | 1.07 |
| 40, 0.35, 1 | 1.20 | 0.77 | 1.26 | 0.41 | 1.08 | 1.07 | 1.05 | 1.07 |
| 40, 0.5, 0.5 | 0.62 | 0.26 | 0.63 | 0.20 | 1.15 | 1.16 | 1.11 | 1.06 |
| 40, 0.5, 1 | 1.12 | 0.54 | 1.22 | 0.35 | 1.05 | 1.06 | 1.02 | 1.04 |

**A lug got no such run, and no pass, until section 12.** Tried on its cross-check: read along the whole of its four sides, up to the corners, the highest range is 7 to 38 % high under a pull and
bending against the 4 solids, but still 22 to 70 % low under torsion, on three meshes alike. And its own side of the weld has never been compared. It needs a model of the plate with
its weld, and solids to hold it to. **A solid bar** has no wall of its own to read in this model.

**Not modelled:** the other attachments on the shell, pressure, other ends than clamped ones. An attachment too near an end is refused.

**Checks.** `scripts/wrc-weld-run-check.mjs` and its falsifiers: the model from the case, the loads by statics and against the cross-check's directions, a case that gives `more.json`'s
numbers, the run's states, the screen with and without it, and that the weld leg moves no WRC 537 number.

## 11. The rigid weld may twist round the joint (2026-12-25, ADV/FEA-66)

**What was wrong.** Most ranges of sections 9 and 10 got no verdict because they missed the convergence check, and a finer mesh did not help: with more columns round
the weld the shell's side kept rising and the tube's side fell faster and faster. On the nozzle 20, 0.5, 1 under MC, MPa per kN·m, with n = 12, 24, 48 and 64 lines on each side
of the square round it (4n columns):

| | 12 | 24 | 48 | 64 |
|---|---|---|---|---|
| Before, on the shell / on the nozzle | 219 / 189 | 230 / 184 | 240 / 164 | 245 / 152 |
| Now | 217 / 192 | 223 / 197 | 224 / 198 | 225 / 197 |

**Why.** The rigid weld moves each cross-section as one piece, and gave every node in it the cross-section's own rotation. When the weld twists round the joint, the surface
at a node away from the intersection has to turn about the weld's leg by a different amount than the cross-section does. A thin-shell element (Kirchhoff) allows no shear
through the wall, so it resisted that difference with a stiffness that grows with the square of the number of columns: the finer the mesh, the less the weld could twist.
Thinning the shells inside the weld to a hundredth, as a trial, made the drift go, which is how the place was found; ring steps, the step across the weld and the shell core's
rotation rule made no difference to it.

**The repair.** Each node of the weld away from the intersection has one more unknown, its own turn about its leg (`twist` in `trunnion-fe.js`, `groupTransform` in `shoe-fe.js`). The
cross-section keeps its shape. There is no factor and nothing was fitted. The mesh, the shell core, the weld-line joint, the convergence rule and its limits, and every other model
are as they were. It changes the numbers of the rigid weld alone: the Branch and Trunnion tabs' "How much the weld matters" and fatigue screens, and "Solve with the weld" on the WRC 537 tab.

**The convergence check.** Three meshes, every place read (both sides, and the pad's edge) has to pass:

| | Before | Now |
|---|---|---|
| 10 nozzles, 4 loads | 13 of 40 | 25 of 40 (31 until it was counted again on 2026-12-25) |
| 20 branches and trunnions, 4 loads | 6 of 80 | 17 of 80 |
| The largest move from mesh 2 to mesh 3, any place | 14.7 % | 5.7 % |

**Most that still miss it now move by 2 % or less** but not steadily in one direction, and the check gives no pass without a steady trend. That rule is the owner's and was not touched then; on 2026-12-25 the owner let a swing of up to 2 % pass ([MESH-SWINGS.md](MESH-SWINGS.md)).

**Against the solids** (`tools/calculix/solid/more.json`, the app's side run again; mesh 2; the highest range on either side of the weld, app over solid; under 1 is the unsafe side):

| Joint: Rm/T, d/D | Before: FA | ML | MC | MT | Now: FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| branch 5, 0.55, pad 0.33 | 1.52 | 1.32 | 1.24 | 1.17 | 1.59 | 1.39 | 1.50 | 1.11 |
| branch 10, 0.35, pad 0.33 | 1.45 | 1.35 | 1.25 | 0.96 | 1.58 | 1.41 | 1.45 | 0.95 |
| branch 10, 0.55, pad 0.33 | 1.38 | 1.36 | 1.28 | 0.92 | 1.43 | 1.35 | 1.38 | 0.93 |
| branch 10, 0.55, pad 0.5 | 1.42 | 1.35 | 1.33 | 0.89 | 1.47 | 1.35 | 1.41 | 0.89 |
| branch 10, 0.75, pad 0.33 | 1.30 | 1.32 | 1.27 | 1.10 | 1.33 | 1.31 | 1.33 | 1.00 |
| branch 20, 0.55, pad 0.33 | 1.25 | 1.22 | 1.22 | 0.98 | 1.28 | 1.22 | 1.26 | 1.04 |
| trunnion 5, 0.55, pad 0.33 | 1.44 | 1.22 | 1.31 | 1.26 | 1.53 | 1.24 | 1.47 | 1.17 |
| trunnion 10, 0.35, pad 0.33 | 1.42 | 1.30 | 1.31 | 1.13 | 1.53 | 1.32 | 1.44 | 1.07 |
| trunnion 10, 0.55, pad 0.33 | 1.37 | 1.30 | 1.33 | 1.20 | 1.42 | 1.28 | 1.40 | 1.13 |
| trunnion 10, 0.55, pad 0.5 | 1.36 | 1.26 | 1.31 | 1.22 | 1.39 | 1.25 | 1.36 | 1.17 |
| trunnion 10, 0.75, pad 0.33 | 1.30 | 1.25 | 1.31 | 1.24 | 1.33 | 1.23 | 1.35 | 1.15 |
| trunnion 20, 0.55, pad 0.33 | 1.29 | 1.22 | 1.29 | 1.12 | 1.31 | 1.20 | 1.31 | 1.06 |
| branch 10, 0.35, no pad | 1.43 | 1.35 | 1.20 | 0.99 | 1.59 | 1.40 | 1.45 | 0.99 |
| branch 10, 0.55, no pad | 1.36 | 1.37 | 1.21 | 0.94 | 1.42 | 1.35 | 1.34 | 0.98 |
| branch 10, 0.75, no pad | 1.27 | 1.33 | 1.18 | 1.19 | 1.29 | 1.31 | 1.26 | 1.20 |
| branch 20, 0.55, no pad | 1.23 | 1.24 | 1.17 | 1.03 | 1.25 | 1.25 | 1.21 | 1.09 |
| trunnion 10, 0.35, no pad | 1.42 | 1.34 | 1.30 | 1.09 | 1.58 | 1.37 | 1.51 | 1.01 |
| trunnion 10, 0.55, no pad | 1.39 | 1.35 | 1.31 | 1.13 | 1.47 | 1.33 | 1.43 | 1.02 |
| trunnion 10, 0.75, no pad | 1.32 | 1.29 | 1.28 | 1.18 | 1.35 | 1.27 | 1.35 | 1.05 |
| trunnion 20, 0.55, no pad | 1.31 | 1.27 | 1.27 | 1.03 | 1.34 | 1.27 | 1.31 | 0.94 |
| nozzle 10, 0.35, wall 0.5 | 1.43 | 1.35 | 1.20 | 0.99 | 1.59 | 1.40 | 1.45 | 0.99 |
| nozzle 10, 0.35, wall 1 | 1.31 | 1.18 | 1.18 | 1.06 | 1.22 | 1.24 | 1.12 | 1.14 |
| nozzle 20, 0.35, wall 0.5 | 1.31 | 1.31 | 1.20 | 1.04 | 1.36 | 1.30 | 1.28 | 1.10 |
| nozzle 20, 0.35, wall 1 | 1.17 | 1.11 | 1.11 | 1.12 | 1.15 | 1.11 | 1.08 | 1.16 |
| nozzle 20, 0.5, wall 0.5 | 1.26 | 1.25 | 1.18 | 1.04 | 1.28 | 1.26 | 1.22 | 1.10 |
| nozzle 20, 0.5, wall 1 | 1.12 | 1.10 | 1.08 | 1.12 | 1.11 | 1.11 | 1.06 | 1.13 |
| nozzle 40, 0.35, wall 0.5 | 1.19 | 1.19 | 1.14 | 1.07 | 1.21 | 1.19 | 1.16 | 1.10 |
| nozzle 40, 0.35, wall 1 | 1.08 | 1.07 | 1.05 | 1.07 | 1.08 | 1.08 | 1.05 | 1.09 |
| nozzle 40, 0.5, wall 0.5 | 1.15 | 1.16 | 1.11 | 1.06 | 1.16 | 1.15 | 1.12 | 1.09 |
| nozzle 40, 0.5, wall 1 | 1.05 | 1.06 | 1.02 | 1.04 | 1.05 | 1.06 | 1.02 | 1.08 |

- **Under a pull and bending all 30 stay on the safe side,** 2 to 59 % high (2 to 52 % before). The higher side, mostly the tube's, reads higher than before, because the finer meshes no
  longer lower it. On the shell's side alone MC reads closer (0.92 to 1.12 of
  the solid, 0.95 to 1.22 before), and FA too on average; ML a little higher.
- **Under torsion** from 11 % low to 20 % high (11 % low to 26 % high before). It is low on 5 of the 10 branches, 1 of the 10 nozzles and **1 of the 10 trunnions: 20, 0.55 without a pad, 6 % low**, on three
  meshes alike. Before, every trunnion read high (3 to 26 %), but on a stiffness that was not there.
- **So a trunnion's torsion gets no pass either,** on its own tab and on the WRC 537 tab, by the rule the owner chose for branches (section 9). Bending and a pull are judged.
- **A very thick pipe** was tried too, with four more solids by the same program (not in `more.json`): trunnions 3, 0.55 with half and all of the pipe's wall, 10, 0.55 with all of it, and the Trunnion
  tab's own example on its pad with a 10.97 mm leg. The highest range reads 9 to 80 % high under a pull and bending and 10 to 30 % high under torsion. On the example the pipe's side alone reads 21 to 24 % low under MC,
  but the trunnion's side is the higher one there.
- **Attachments as thick as the pipe (2026-12-26, ADV/FEA-75,** `tools/calculix/solid/thick.mjs` and its `.json`): 5 branches and 5 trunnions with all of the pipe's wall and a weld leg of half of it. The two solved again on
  a finer mesh move by 1.1 % at most. The app reads **high on all 10, under every load**: 4 to 46 % under a pull and bending, 1 to 20 % under torsion. The notes above both screens now say so in place of "was not
  compared". No verdict, number or limit changed, and a range with torsion in it still gets no pass: that is the owner's rule for these tabs, whatever the wall. Left, the app over the solid, the higher of the two sides; right,
  the solid's tube side over its pipe side, which is lower than with half the wall:

| Rm/T, d/D, pad | FA | ML | MC | MT | FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|
| branch 5, 0.55, none | 1.39 | 1.36 | 1.28 | 1.12 | 0.97 | 1.21 | 0.97 | 1.22 |
| branch 10, 0.35, none | 1.22 | 1.24 | 1.12 | 1.14 | 0.75 | 0.92 | 0.77 | 1.69 |
| branch 10, 0.55, none | 1.17 | 1.30 | 1.09 | 1.11 | 0.90 | 0.99 | 0.87 | 1.12 |
| branch 20, 0.55, none | 1.10 | 1.12 | 1.06 | 1.12 | 0.84 | 0.93 | 0.85 | 1.25 |
| branch 10, 0.55, 0.33 | 1.29 | 1.28 | 1.23 | 1.08 | 1.46 | 1.68 | 1.47 | 1.77 |
| trunnion 5, 0.55, none | 1.46 | 1.35 | 1.14 | 1.20 | 0.99 | 1.03 | 0.78 | 1.37 |
| trunnion 10, 0.35, none | 1.22 | 1.13 | 1.11 | 1.16 | 0.69 | 0.75 | 0.61 | 1.81 |
| trunnion 10, 0.55, none | 1.18 | 1.11 | 1.09 | 1.10 | 0.79 | 0.78 | 0.69 | 1.40 |
| trunnion 20, 0.55, none | 1.08 | 1.07 | 1.04 | 1.07 | 0.65 | 0.68 | 0.64 | 1.62 |
| trunnion 10, 0.55, 0.33 | 1.43 | 1.35 | 1.26 | 1.01 | 1.00 | 1.06 | 0.91 | 1.97 |

**Checks.** `scripts/wrc-weld-twist-check.mjs` and its falsifiers: which nodes turn and about what, that nothing else in the reduced system moves, and that on three meshes the hot spots of one joint
move by 2 % or less, where they moved by up to 14 %. `wrc-toe-round-check.mjs` R1 now counts the tube wall's own bending in the moment it adds up, which it had left out: on a nearly flat
shell the stresses then carry the load within 1 %, with either model. Its limit went from 8 to 5 %. `wrc-weld-link-check.mjs` has the rigid weld's six recorded numbers again (k in torsion +11 %, the others within 4 %).

## 12. The WRC 537 tab: a lug solved with its weld (2026-12-25, ADV/FEA-67)

"Solve with the weld" (section 10) now serves a rectangular lug on a cylinder too, with a model of its own: `src/app/wrc/lug-weld.js`, on the vessel mesh (`vessel-mesh/vessel-fe.js`, kind `BLOCK`).

- **The model.** The lug is a plate along its longer side, as thick as its smaller width. At every column along it, the shell's node under it, the plate's nodes up to a weld leg above
  the shell and the two toe nodes on the shell are one rigid piece, which may twist about its leg as section 11 says. The toe is a rectangle with round corners, a leg away from the lug
  everywhere; the toe round an end moves with that end. The shell under the lug keeps its wall.
- **What is read.** The shell's side the whole way round the toe, in the toe's own direction, 0.4 and 1.0 of the shell's wall out. The lug's side a leg up, 0.4 and 1.0 of its own thickness, on both faces, at every
  column and at its two ends (the straight line through the two nearest columns, because bending along the lug is highest there).
- **What it needs.** The fillet weld leg. WRC 537's footprint has the weld in it, so the lug itself is taken a leg narrower on every side than the width and length typed.
- **Loads** as in section 10. The lug ends 1.5 times its longer side above the weld, in one rigid piece. A shorter one is held against warping by that end and reads as little as 0.4 times as much under
  torsion; from this height on its numbers stay within 1 %. A real lug whose end is held close to the shell is so read high.
- **Refused:** a pad that reaches less than 1.2 of shell and pad together past the weld (its stress could not be read), a footprint no wider than its two weld legs, a place too near an end, and a mesh with angles under 20 degrees (seen on some very long lugs, over the shell's own radius).

**Against the solids** (`tools/calculix/solid/lugs-weld.mjs` and its `.json`: 13 blocks with a fillet weld all round, CalculiX, 2 of them again on a finer mesh, within 2.5 %; the app from a case as the tab has it, mesh 2;
app over solid, under 1 is the unsafe side):

| Rm/T, half width round, half length along (÷ Rm), leg ÷ T | Lug's thickness ÷ T | Higher side: FA | ML | MC | MT | Lug's own side: FA | ML | MC | MT |
|---|---|---|---|---|---|---|---|---|---|
| 5, 0.1, 0.25, 0.5 | 1 | 1.32 | 1.00 | 1.19 | 1.82 | 1.38 | 1.00 | 1.19 | 1.82 |
| 10, 0.1, 0.25, 0.5 | 2 | 1.40 | 1.19 | 1.13 | 1.49 | 1.51 | 0.99 | 1.13 | 1.49 |
| 10, 0.1, 0.25, 1 | 2 | 1.42 | 1.23 | 1.13 | 1.51 | 1.51 | 0.98 | 1.13 | 1.51 |
| 10, 0.2, 0.2, 0.5 | 4 | 1.47 | 1.22 | 1.08 | 1.16 | 0.96 | 0.98 | 1.12 | 0.84 |
| 10, 0.05, 0.25, 0.5 | 1 | 1.32 | 1.09 | 1.13 | 1.66 | 1.39 | 1.09 | 1.13 | 1.66 |
| 10, 0.05, 0.5, 0.5 | 1 | 1.34 | 1.24 | 1.16 | 1.51 | 1.45 | 1.24 | 1.16 | 1.51 |
| 20, 0.1, 0.25, 0.5 | 4 | 1.48 | 1.46 | 1.22 | 1.75 | 1.22 | 0.97 | 1.02 | 1.23 |
| 20, 0.1, 0.25, 0.3 | 4 | 1.49 | 1.46 | 1.24 | 1.67 | 1.12 | 0.97 | 1.00 | 1.22 |
| 20, 0.25, 0.1, 0.5 | 4 | 1.27 | 1.35 | 1.18 | 1.52 | 1.19 | 1.00 | 1.04 | 0.84 |
| 20, 0.2, 0.2, 0.5 | 8 | 1.52 | 1.54 | 1.29 | 1.89 | 0.60 | 0.89 | 1.02 | 0.72 |
| 20, 0.05, 0.25, 0.5 | 2 | 1.39 | 1.27 | 1.09 | 1.57 | 1.58 | 1.10 | 1.11 | 1.57 |
| 20, 0.025, 0.25, 0.5 | 1 | 1.31 | 1.19 | 1.07 | 1.39 | 1.43 | 1.24 | 1.07 | 1.39 |
| 40, 0.2, 0.2, 0.5 | 16 | 1.54 | 1.52 | 1.40 | 1.67 | 0.63 | 0.78 | 1.11 | 0.66 |

- **Under a pull and bending** the higher side reads level with the solid to 54 % high on all 13. The lug's own side alone reads up to 40 % low on thick square blocks, where the solid's stress there is under a fifth of the
  shell's, so the shell's row decides.
- **Under torsion** a lug up to 2 shell walls thick reads 39 to 82 % high. On 4 of the 6 thicker ones its own side reads 16 to 34 % low. The higher of the two sides is still above the solid's on all 13, but the wall correction (section 3)
  counts more on a thick lug than on the shell: with it, the block 10, 0.2, 0.2 on a shell of 25 mm or more would come out 16 % low. **So a range with torsion in it gets no pass on a lug more than 2 shell walls
  thick,** by the owner's rule that what reads low gets none. That limit is where the solids stop supporting it, not a fitted number. A thinner lug's torsion is judged.
- **The convergence check:** 79 of 104 readings pass (13 lugs, 4 loads, 2 sides). The largest move from mesh 2 to 3 is 3.9 %; most that miss it move by under 1 %, but not steadily in one direction. With a swing of up to 2 % allowed (2026-12-25), 94 pass.
  The lug's rows are three times as fine for its thickness as the shell's; with the same share they moved by up to 12 %.
- **Nothing was fitted.** No factor; no WRC 537 number, no cross-check, no other model and no limit changed.

**On a pad (2026-12-26, ADV/FEA-74).** The run takes a pad too: one piece with the shell, their thicknesses added, as far past the weld all round as the pad typed reaches where it reaches least. The weld's toe is then read over both
thicknesses, and the shell past the pad's edge over its own. Against 8 solids of lugs on a pad (`tools/calculix/solid/lugs-pad.mjs` and its `.json`, the pad one piece with the pipe and its edge square; 2 again on a finer mesh, within 3 %),
app over solid, FA / ML / MC / MT, leg 0.5 T:

| Rm/T, half width round, half length along (÷ Rm) | Pad's thickness ÷ T, reach past the weld ÷ both thicknesses | Highest of the three | Beside the weld, on the pad | On the lug | Past the pad's edge |
|---|---|---|---|---|---|
| 10, 0.1, 0.25 | 0.5, 1.6 | 1.42 / 0.99 / 1.08 / 1.58 | 1.42 / 1.21 / 1.10 / 1.96 | 1.39 / 0.99 / 1.08 / 1.58 | 1.15 / 0.98 / 0.94 / 1.80 |
| 10, 0.1, 0.25 | 1, 1.6 | 1.09 / 0.98 / 1.08 / 1.65 | 1.42 / 1.26 / 1.17 / 1.93 | 1.31 / 0.98 / 1.08 / 1.65 | 1.09 / 0.95 / 0.91 / 1.87 |
| 20, 0.1, 0.25 | 0.5, 1.6 | 1.27 / 1.50 / 0.95 / 1.63 | 1.48 / 1.50 / 1.08 / 1.74 | 1.40 / 0.97 / 1.06 / 1.30 | 1.12 / 1.04 / 0.95 / 1.42 |
| 20, 0.1, 0.25 | 1, 1.6 | 1.10 / 1.02 / 0.98 / 1.34 | 1.51 / 1.46 / 0.98 / 1.78 | 1.54 / 0.95 / 1.07 / 1.34 | 1.10 / 1.02 / 0.98 / 1.52 |
| 20, 0.1, 0.25 | 1, 3 | 1.26 / 1.33 / 0.94 / 1.36 | 1.58 / 1.33 / 1.05 / 1.78 | 1.39 / 0.96 / 1.07 / 1.36 | 1.07 / 0.94 / 0.94 / 1.68 |
| 20, 0.25, 0.1 | 1, 1.6 | 1.07 / 1.01 / 0.99 / 1.15 | 1.27 / 1.12 / 1.09 / 1.57 | 1.09 / 1.01 / 0.93 / 1.15 | 1.07 / 1.00 / 0.99 / 1.13 |
| 20, 0.2, 0.2 | 1, 1.6 | 1.14 / 1.06 / 1.00 / 1.11 | 1.48 / 1.50 / 1.10 / 1.84 | 0.67 / 0.94 / 1.06 / 0.77 | 1.14 / 1.05 / 1.00 / 1.29 |
| 20, 0.05, 0.25 | 1, 1.6 | 1.08 / 1.00 / 1.01 / 1.52 | 1.46 / 1.35 / 1.12 / 1.57 | 1.53 / 1.05 / 1.01 / 1.52 | 1.08 / 1.00 / 0.98 / 1.41 |

Beside the weld it reads high, as without a pad. **Past the pad's edge it reads up to 9 % low, and under MC that edge is the highest place on most of them,** so the highest stress comes out up to 6 % low. By the owner's rule what reads low gets no
pass: the screen shows the ranges at all three places, and no cycles (`NOT_READ.lugPad`). A hot spot that already fails still says so. On the 12 branches and trunnions on pads of section 9 the pad's edge reads at most 0.56 of the
highest place under a pull and bending and 0.65 under torsion, so there a miss of that size changes no verdict.

**Not covered:** solids of one height (130 mm on a 120 mm radius), radius over wall 5 to 40, thin lugs 5 to 20 only, a lug on a sphere, partial welds, the weld's throat and root.

**Checks.** `scripts/wrc-lug-pad-check.mjs` and its falsifiers: the pad. `scripts/wrc-lug-weld-check.mjs` and its falsifiers: the model from the case, the toe and the rigid sections, the loads by statics, that the stresses read on the lug carry the pull and both bending moments,
the file's numbers, and the figures on the page. `e2e/wrc-calculator.spec.js` solves the tab's lug example.

## 13. A pipe shoe's own plates (2026-12-25, ADV/FEA-70)

**Before:** the shoe's screen read the pipe's side of the weld only and could say "Fits", with a warning that the plates' side was never compared.

**Now** it is compared, the screen reads the plates too, and it gives no cycles and no pass, because it reads low. **Section 14 replaced this the next day:** the shoe now has a weld, and
the tables of this section are the record of the model without one.

**What is read on a plate** (`plateToes` in `shoe-fe.js`): the plate's own stress a weld's leg above the pipe, 0.4 and 1.0 of its thickness further up, on both faces, at every column of its mesh. Two rows: along the
plates, and at their ends. The last leg and thickness before an end is in neither row, and nor is the line that close to a plate that crosses it: two plates meet there in a corner, where a shell's stress grows with the mesh.
On the tab's own example the plates' ends have 1.5 to 1.6 times the stress of the highest row read before.

**Against the solids** (`tools/calculix/solid/shoe-plates.mjs` and its `.json`): one web along the pipe or one gusset round it, a fillet weld all round, its top held as the shoe's rigid base, 1 kN at the top. CalculiX; 2 of the 9 solved
again on a finer mesh, within 1.5 %. The app on the mesh whose numbers it shows. App over solid, W / WL / WC; under 1 is the unsafe side:

| Plate, Rm/T, length ÷ Rm, thickness ÷ T, leg ÷ T | On the pipe | On the plate | Higher side of both, as read now | The pipe's rows alone, as read before |
|---|---|---|---|---|
| web, 10, 0.8, 0.8, 0.6 | 0.87 / 0.65 / 1.05 | 0.81 / 0.81 / 1.00 | 0.87 / 0.81 / 1.00 | 0.87 / 0.48 / 0.27 |
| web, 10, 1, 0.5, 0.5 | 0.93 / 0.70 / 1.05 | 0.64 / 0.67 / 0.99 | 0.69 / 0.67 / 0.99 | 0.69 / 0.31 / 0.12 |
| web, 14, 2.3, 1.1, 0.65 | 0.78 / 0.71 / 1.02 | 0.87 / 0.88 / 1.04 | 0.78 / 0.71 / 1.04 | 0.78 / 0.71 / 0.54 |
| web, 20, 1, 1, 0.6 | 0.81 / 0.70 / 1.03 | 0.87 / 0.87 / 1.03 | 0.81 / 0.70 / 1.03 | 0.81 / 0.70 / 0.46 |
| web, 20, 2, 1, 0.6 | 0.79 / 0.71 / 1.02 | 0.85 / 0.85 / 1.02 | 0.79 / 0.71 / 1.02 | 0.79 / 0.71 / 0.45 |
| gusset, 10, 0.8, 0.8, 0.6 | 0.66 / 0.99 / 0.65 | 0.80 / 0.91 / 0.85 | 0.80 / 0.91 / 0.85 | 0.49 / 0.24 / 0.52 |
| gusset, 14, 0.9, 1.1, 0.65 | 0.60 / 0.96 / 0.67 | 0.86 / 0.92 / 0.90 | 0.83 / 0.92 / 0.82 | 0.60 / 0.41 / 0.67 |
| gusset, 20, 1, 1, 0.6 | 0.62 / 0.97 / 0.66 | 0.88 / 0.96 / 0.89 | 0.86 / 0.96 / 0.85 | 0.62 / 0.39 / 0.66 |
| gusset, 20, 0.6, 1, 0.6 | 0.65 / 1.00 / 0.70 | 0.84 / 0.94 / 0.88 | 0.71 / 0.94 / 0.73 | 0.65 / 0.38 / 0.70 |

- **The higher side reads from 33 % low to 4 % high.** Only a web pushed across its plane (WC) reads level, 0.99 to 1.04.
- **Before, it read up to 88 % low,** because the higher stress was on the plate: in the solids up to 8.9 times the pipe's. At a third of the stress, the cycles come out 27 times too many.
- **Why low:** this model joins the plates to the pipe along a line and has no weld. In the solids the highest stress under W and under a push along the plate is at the plate's end or just before it, where the weld turns the corner;
  under a push across a web's plane it is in the middle of the side, where the shells read level. The branch, trunnion, nozzle and lug screens got a weld of their own
  (sections 9 to 12) and read level or high under a pull and bending since. The same for a shoe is the repair: section 14.
- **So the screen gives no pass** (`withhold`, section 8), by the owner's rule that what reads low gets none. The ranges are shown, and a hot spot that already fails still says so.
- **Nothing else changed:** no factor, no Kellogg or weld-check number, none of the shoe FE's own numbers.

**Not covered:** plates that cross each other, a shoe on a pad, a plate off the pipe's top, radius over wall outside 10 to 20, a partial weld, the weld's throat and root.

**Checks.** `scripts/wrc-shoe-plates-check.mjs` and its falsifiers: that the stresses read along the toe carry the load, its shear and both moments, what counts as an end, a side or a corner, the rows, the file's numbers, and the figures on
the page. `e2e/shoe-fe.spec.js` has the rows and the warning.

## 14. A pipe shoe solved with its weld (2026-12-26, ADV/FEA-71)

**Before:** the shoe's shells joined the plates to the pipe along a line, read up to 33 % low against solids, and gave no pass (section 13).

**Now** the tab's fatigue screen has a run of its own, "Solve with the weld", as the WRC 537 tab has (sections 10 and 12): the fillet weld is a piece of its own, rigid across each plate at every column and free to twist
along it (section 11), on three meshes in the background. The highest stress it reads is **1 to 42 % high on the 11 solids it is judged by**, so a hot spot that fits can say so. The cross-check above the screen has no weld, as before.

**The model** (`shoe-fe.js` `weldLink: 'RIGID'`; `shoe-weld-toes.js`). At every column of a plate the pipe between the two toes and the plate up to its own toe move as one; the weld round a plate's end goes with its last column. Where
two plates cross, the columns share nodes and become one block. The toes are lines of the mesh. The hot spot is 0.4 and 1.0 of the wall from the toe, on the pipe both sides of each plate and past its ends, on the plate at every
column and at its two ends, where a free edge has no stress along the plate and no shear. Within a weld and a wall of an inside corner of two plates nothing is read.

**One plate, against the solids of section 13.** App over solid, W / WL / WC; under 1 is the unsafe side:

| Plate, Rm/T, length ÷ Rm, thickness ÷ T, leg ÷ T | On the pipe | On the plate | Higher side of both |
|---|---|---|---|
| web, 10, 0.8, 0.8, 0.6 | 1.15 / 0.93 / 1.07 | 1.40 / 1.25 / 1.01 | 1.15 / 1.25 / 1.01 |
| web, 10, 1, 0.5, 0.5 | 1.16 / 1.08 / 1.07 | 1.37 / 1.32 / 1.01 | 1.37 / 1.32 / 1.01 |
| web, 14, 2.3, 1.1, 0.65 | 1.13 / 1.04 / 1.02 | 1.47 / 1.42 / 1.02 | 1.13 / 1.04 / 1.02 |
| web, 20, 1, 1, 0.6 | 1.13 / 1.00 / 1.03 | 1.46 / 1.36 / 1.02 | 1.13 / 1.04 / 1.02 |
| web, 20, 2, 1, 0.6 | 1.13 / 1.02 / 1.02 | 1.47 / 1.45 / 1.03 | 1.13 / 1.02 / 1.03 |
| gusset, 10, 0.8, 0.8, 0.6 | 0.79 / 1.10 / 0.79 | 1.42 / 1.06 / 1.28 | 1.42 / 1.06 / 1.28 |
| gusset, 14, 0.9, 1.1, 0.65 | 0.80 / 1.10 / 0.80 | 1.36 / 1.06 / 1.26 | 1.31 / 1.06 / 1.14 |
| gusset, 20, 1, 1, 0.6 | 0.80 / 1.04 / 0.81 | 1.38 / 1.05 / 1.31 | 1.36 / 1.05 / 1.25 |
| gusset, 20, 0.6, 1, 0.6 | 0.82 / 1.07 / 0.81 | 1.44 / 1.04 / 1.33 | 1.22 / 1.04 / 1.10 |

The pipe's side reads 18 to 21 % low under W and WC beside a gusset, but the plate's side is the higher one there, and that is the one the verdict goes by. Of the 27 highest stresses (9 shoes, 3 loads) 16 pass the three-mesh rule; the
others get no verdict until they do.

**Two plates and more** (`tools/calculix/solid/shoes-crossed.mjs` and its `.json`): solids of tetrahedra made with Gmsh, a quarter of each shoe, solved in CalculiX. `cross`: a web and a gusset through its middle. `I`: a web with a gusset on
each end. `box`: two webs and two gussets that close a rectangle. The one web is there too, as a check on the tetrahedra: they give the bricks' stresses within 6 %. Two are solved again on a finer mesh, within 3 %. The last column is the solid's
stress beside the inside corners, over its highest anywhere the app reads:

| Shoe, Rm/T | On the pipe | On the plate | Higher side of both | Beside the corners |
|---|---|---|---|---|
| one web 10 | 1.18 / 0.97 / 1.10 | 1.32 / 1.20 / 1.00 | 1.18 / 1.20 / 1.00 | 1.00 / 1.00 / 1.00 |
| cross 10 | 0.86 / 1.00 / 0.83 | 1.31 / 1.25 / 1.24 | 1.31 / 1.25 / 1.24 | 1.00 / 1.00 / 1.00 |
| cross 20 | 0.88 / 1.06 / 0.86 | 1.36 / 1.37 / 1.30 | 1.36 / 1.06 / 1.23 | 1.00 / 1.00 / 1.00 |
| I 10 | 0.88 / 1.11 / 0.86 | 1.28 / 1.14 / 1.23 | 1.28 / 1.14 / 1.23 | 1.00 / 1.88 / 1.00 |
| box 10 | 1.10 / 0.94 / 0.95 | 0.90 / 1.03 / 0.81 | 1.10 / 0.94 / 0.95 | 2.34 / 2.77 / 1.77 |
| box 20 | 1.05 / 0.93 / 0.96 | 0.88 / 1.00 / 0.80 | 1.05 / 0.93 / 0.96 | 1.22 / 1.37 / 1.19 |

- **Plates that cross** read 6 % high or more, and beside the corners the solid is no higher than elsewhere. They can get a pass.
- **A plate that ends on another one** (I, box and most of the tab's arrangements) gets no pass: beside the inside corner the solid has up to 2.8 times the highest stress the screen reads, and the box reads up to 7 % low even away from it.
- **A shoe on a pad** gets no pass: this model makes the pad one shell with the pipe, and no solid of a shoe on a pad was run.
- Of the tab's eleven arrangements A (one web) and I (the cross), without a pad, can get a pass. The ranges are shown for all, and a hot spot that already fails still says so.

**The cross-check above the screen** is a model of its own, without the weld. That run changed nothing in it. It had a fault, found on the way and repaired after it (PR 190, 2026-12-26): where a web stands off the
pipe's middle and a gusset crosses it, their rows of nodes stood at different heights, so the two were joined at the pipe and the base only. Now every plate has the same rows, as with the weld, and they are joined all the way up.

What it did, both models on the same 10" shoe (the tab's example, wall 9.27 mm, weld leg 6 mm), mesh level 1, one load at a time: the change by the repair of the highest hot spot on the pipe beside the shoe, along the
pipe (SL) and round it (SC). The other five arrangements have no such crossing and do not change.

| Arrangement, no pad | W: SL, SC | WL: SL, SC | WC: SL, SC |
|---|---|---|---|
| B | +2.9 %, +10.6 % | −2.6 %, −1.9 % | −1.1 %, −2.8 % |
| D | +37.1 %, +11.7 % | +40.0 %, +10.7 % | −2.5 %, −2.9 % |
| F | −1.1 %, −0.7 % | +0.2 %, +0.2 % | −3.5 %, +5.5 % |
| G | +40.2 %, +14.6 % | +41.7 %, +3.2 % | −0.7 %, +14.5 % |
| H | +36.3 %, +12.3 % | +41.6 %, +3.2 % | +3.0 %, +8.4 % |
| J | −1.0 %, −0.7 % | −0.2 %, +0.3 % | −3.5 %, +4.0 % |

On its pad the changes beside the shoe go from −37 % (G, WC, SL) to +26 % (H, W, SL), and at the pad's edge from −18 to +10 %. The higher of the two stresses moves by −8 to +15 %. Of the recorded numbers the 48-inch standard shoe's four
fall by 0.8 to 1.3 %.

**The repaired model is nearer the solids.** The highest stress on the pipe, the cross-check over the CalculiX solids of the two boxes (`shoes-crossed.json`), mesh level 1, before → after:

| Solid | W | WL | WC |
|---|---|---|---|
| Box, radius over wall 10 | 0.74 → 0.79 | 0.74 → 0.83 | 0.84 → 0.89 |
| Box, radius over wall 20 | 0.78 → 0.85 | 0.85 → 0.86 | 0.80 → 0.89 |

Point by point, of the readings above a tenth of the load's highest, 48 of 53 are nearer the solid on the first box and 87 of 103 on the second. The mean difference, in % of that highest stress, falls from 15.8 to 9.7 (W),
13.8 to 8.2 (WL) and 9.8 to 6.4 (WC) on the first, and from 7.1 to 2.9, 11.4 to 5.3 and 5.7 to 1.8 on the second. It still
reads 11 to 21 % low there, as a model without the weld does on every shoe (0.67 to 0.90, but a single web's WC). So the fatigue screen gives no pass from it, and no verdict rests on it.

**Not covered:** several plates side by side against a solid, a shoe on a pad, a partial weld, the weld's throat and root, radius over wall outside 10 to 20.

**Checks.** `scripts/wrc-shoe-plates-check.mjs` and its falsifiers: that the stresses read along the toe carry the load, its shear and both moments; where it is read; the rows; the file's numbers; the figures here and on the page; that the
weld is one piece at every column and crossing plates meet at every row; and which shoes get a pass. `e2e/shoe-fe.spec.js` solves one with its weld and reads the rows.
