# Fatigue screen from the FE hot spots (roadmap 3.2)

Agent ADV/FEA, 2026-12-23 (work-plan row ADV/FEA-44). Code: `src/app/fatigue/` (`iiw-fatigue.js` the curve and the
screen, `fatigue-ranges.js` the ranges from the FE results, `fatigue-card.js` the section on each tab). Check:
`scripts/wrc-fatigue-iiw-check.mjs`, with its falsifiers (both in `check:all`). Browser tests: `e2e/trunnion-calculator.spec.js`
(after a run on three meshes) and `e2e/branch-calculator.spec.js` (after one). Changed 2026-12-24 (ADV/FEA-46): no verdict
for a hot spot that has not converged, and the source of the curve (sections 3 and 6).

## 1. What it is

The pipe trunnion, pipe shoe and branch tabs already read the IIW structural hot-spot stress from their shell FE: the
stress 0.4·t and 1.0·t from the weld toe, carried in a straight line to the toe. The screen holds that stress range to
an S-N curve and says how many cycles it would take. It sits under each tab's shell FE section, with its own three
inputs (load cycles, fatigue class, γM, kept in this browser apart from the case). No hand number or verdict changes,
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

**Range.** The hot-spot stress across the weld toe at the loads typed, taken as the range from zero to them. Every
load's stress is added as its size (signs disregarded), as the tabs' Kellogg comparison does; that is never less than
the range of the same loads cycling together. Across the toe: at a trunnion's or branch's points A and B (on the pipe's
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
| Trunnion, as typed | Weld toe | 9.458 MPa | oscillating, 0.5 % in all | no verdict |
| Trunnion, as typed | Pad's edge | 5.905 MPa | slow, 15.1 % left (GCI) | no verdict |
| Branch, in-plane, 1 kN·m (rigid weld) | Weld toe | 45.483 MPa | diverging, -2.6 % on mesh 3 | no verdict |
| Branch, out-of-plane, 1 kN·m (rigid weld) | Weld toe | 161.128 MPa | diverging, +5.2 % on mesh 3 | no verdict |
| Branch, torsion, 1 kN·m (rigid weld) | Pad's edge | 0.540 MPa | -120 % on mesh 3 | no verdict |

An oscillating number never passes the shared verdict, however small the swing (src/core/mesh-convergence/verdict.js).
That rule is the app's, for every FE number, and is unchanged here; whether a swing well inside the limit should pass is
the owner's to decide. The torsion row shows why the flag matters: the stress across the toe is nearly all mesh there
(torsion loads the toe in shear, which this screen does not read), and the tab used to turn it into an allowed torsion.

**The branch tab** has no loads, so it gives, for 1 kN·m of each moment alone (in-plane, out-of-plane, torsion), the
hot-spot range on the run and the range of that moment the typed cycles allow. Since 2026-12-24 (ADV/FEA-50) it reads the
run with the rigid weld ("How much the weld matters") and no other, because the main run, which has no weld, read 12 to 21 %
low out of plane against welded solids; no rigid run, no result. That run seldom converges, so an allowed out-of-plane range
is rare: docs/BRANCH.md, section 6, has the figures before and after. Moments that cycle together add their
stresses; that table does not combine them.

**The trunnion tab is unchanged, and the rigid weld would not help it** (ADV/FEA-50, figures only). Against the welded solid of
the tab's own padded example (public/calculix/sizes.json; whole wall 40.8 mm, too thick for shell theory), stress across the toe:

| Weld leg | Moment round the pipe (MC): no weld / rigid | Along (ML): no weld / rigid | Pull (FA): no weld / rigid |
|---|---|---|---|
| 10.97 mm | -13.1 % / -15.1 % | +41.1 % / +26.7 % | +18.9 % / +29.7 % |
| 20 mm | +1.8 % / -10.9 % | +60.4 % / +24.7 % | +23.7 % / +35.4 % |

The rigid weld reads lower than the main run there under MC, the one low figure. Without a pad (11 trunnions) the main run
reads from 6.8 % low to 60 % high over the three loads. Whether the tab should warn is the owner's to decide.

## 4. Criteria, written before the first run (2026-12-23)

F1 the curve: 2·10⁶ cycles at FAT, 10⁷ at the knee, the two pieces meet (1e-9), the inverse agrees. F2 slopes 3 and
22. F3 f(t) and γM, and refusals. F4 a worked example by hand: FAT 90, 30 mm, γM 1.15, Δσ 80 MPa, 400,000 cycles:
FAT_d 74.10 MPa, 1.589 million cycles, D 0.252, range allowed 126.70 MPa. F5 the screen's words. F6 a trunnion FE: each
range read again from the raw points, linear in the loads, beam kept in. F7 a branch FE: per-unit ranges. F8 a shoe's
stations: across the toe, signs disregarded. F9 a hot spot that is not converged, singular or not judged gets its flag and
no cycles, damage, allowed range or verdict, in the numbers and on the page (added 2026-12-24, as
is F10). F10 the screen says where the curve was read
and what was not checked. All ten pass, and 12 falsifiers are killed. F4's hand value was corrected once before it passed (a rounding slip in the hand working, 74.0961 to 74.0952 MPa); the code did not change.

The tabs' examples, mesh 0 (shown here, not frozen): the trunnion's weld toe 9.5 MPa (pipe and pad 40.8 mm thick) and
pad edge 5.9 MPa at its typed loads.

## 5. Limits (also on each tab)

1. A screen by the IIW hot-spot route from this app's shell FE: not a code fatigue assessment (no ASME VIII-2 5.5,
   B31.3 or EN 13445 check).
2. The range is from zero to the typed loads; a range between two load sets is not taken apart.
3. Signs disregarded: a range never smaller than the true one for the same loads.
4. Stress across the toe only; no pressure in the FE.
5. Steel in air below 100 °C, as-welded, constant amplitude. For cycles of mixed size the curve past 10⁷ cycles is lower
   and the IIW asks for a smaller Miner sum (0.5): not covered.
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
