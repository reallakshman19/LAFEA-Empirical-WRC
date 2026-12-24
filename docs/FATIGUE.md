# Fatigue screen from the FE hot spots (roadmap 3.2)

Agent ADV/FEA, 2026-12-23 (work-plan row ADV/FEA-44). Code: `src/app/fatigue/` (`iiw-fatigue.js` the curve and the
screen, `fatigue-ranges.js` the ranges from the FE results, `fatigue-card.js` the section on each tab). Check:
`scripts/wrc-fatigue-iiw-check.mjs` (in `check:all`). Browser test: `e2e/trunnion-calculator.spec.js` (the screen on the trunnion tab, after its FE run).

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
limit 5 %). A hot spot that fits but has not converged says so ("Fits (not converged)"), so a fit on a coarse mesh is
never shown as a plain pass.

**The branch tab** has no loads, so it gives, for 1 kN·m of each moment alone (in-plane, out-of-plane, torsion), the
hot-spot range on the run and the range of that moment the typed cycles allow. Moments that cycle together add their
stresses; that table does not combine them.

## 4. Criteria, written before the first run (2026-12-23)

F1 the curve: 2·10⁶ cycles at FAT, 10⁷ at the knee, the two pieces meet (1e-9), the inverse agrees. F2 slopes 3 and
22. F3 f(t) and γM, and refusals. F4 a worked example by hand: FAT 90, 30 mm, γM 1.15, Δσ 80 MPa, 400,000 cycles:
FAT_d 74.10 MPa, 1.589 million cycles, D 0.252, range allowed 126.70 MPa. F5 the screen's words. F6 a trunnion FE: each
range read again from the raw points, linear in the loads, beam kept in. F7 a branch FE: per-unit ranges. F8 a shoe's
stations: across the toe, signs disregarded. All eight pass. F4's hand value was corrected once before it passed (a rounding slip in the hand working, 74.0961 to 74.0952 MPa); the code did not change.

The tabs' examples, mesh 0 (shown here, not frozen): the trunnion's weld toe 9.5 MPa (pipe and pad 40.8 mm thick) and
pad edge 5.9 MPa at its typed loads.

## 5. Limits (also on each tab)

1. A screen by the IIW hot-spot route from this app's shell FE: not a code fatigue assessment (no ASME VIII-2 5.5,
   B31.3 or EN 13445 check).
2. The range is from zero to the typed loads; a range between two load sets is not taken apart.
3. Signs disregarded: a range never smaller than the true one for the same loads.
4. Stress across the toe only; no pressure in the FE.
5. Steel in air below 100 °C, as-welded, constant amplitude.
6. A thin-shell reading on the mid-surface: the weld's throat and root are not checked.

The IIW knee and the slope after it (10⁷ cycles, 22) are as the 2nd edition gives them for normal stress; they were not
read again from the book for this work (no copy here). Below 10⁷ cycles, the range most piping and supports see, only
FAT and slope 3 matter, which every edition shares.
