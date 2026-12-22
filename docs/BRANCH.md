# Branch connection: reinforcement, stress intensification and shell FE

Empirical tab → **Branch connection** (loaded when first opened). One welded-on branch on a run pipe. Added
2026-12-19 (work-plan row ADV/FEA-23). Code: `src/app/branch/`. Checks: `scripts/wrc-branch-reinforcement-check.mjs`,
`scripts/wrc-branch-fe-check.mjs` (both in `check:all`); the full benchmark `scripts/wrc-branch-epri-benchmark.mjs`
(about 13 minutes, run by hand). Browser test: `e2e/branch-calculator.spec.js`.

## 1. The hand check: B31.3 304.3.3 (the verdict)

Area replacement for internal pressure exactly as the owner's CRF workbook PEC-EN-VSS-L-3478 computes it (formulas
read cell by cell; it cites B31.3-2008). Every intermediate is on the page. The workbook's own example (NPS 6 Sch 10
run, NPS 4 Sch 10 branch at 45 degrees, 228 × 3.4 mm pad, 3.5 bar g, A312 TP316 at 19.8 ksi) is the tab's starting
case and gives its cached values to 1e-9: A1 = 42.93 mm² required, A2 + A3 + A4 = 690.60 mm² available.

Workbook choices kept as they are (they are also on the page's limits):

- the pad takes the run's allowable and mill tolerance;
- fillets at the least B31.3 328.5.4 sizes, branch throat min(0.7·T̄b, 6 mm) on the nominal wall, pad throat 0.5·T̄r;
- the part of a fillet outside the zone is cut off by a square of the overrun (an approximation);
- A3 = min(A3, A3·Sb/Sh), which for a negative A3 keeps the full negative value.

A second path through 304.3.3, written separately in the check, agrees on three more cases (90 and 60 degrees,
corrosion, Sb below Sh, a pad thicker than the zone).

## 2. The factors (beside the verdict)

- **B31.3 Table D300**, fabricated tee, as it stood before B31.3 took its factors from B31J: h, i_o = 0.9/h^(2/3),
  i_i = 0.75·i_o + 0.25, k = 1, with the pad form of h.
- **EPRI TR-110996** (Wais and Rodabaugh, 1998, public): the i equations (2-7 to 2-12, branch and run) and the branch
  k equations (4-11, 4-18, 4-25), fitted to its 36 shell FE models and Markl-type tests, with its FE range. This is the
  published work behind B31J's unreinforced fabricated tee; B31J itself is paid and was not read, so the page does not
  call these numbers B31J.

## 3. The shell FE

The trunnion model (`src/app/trunnion/trunnion-fe.js`) with the hole left open (`open: true`): the run and the
branch as thin shells (CST + DKT) on their mid-surfaces, joined on the true saddle intersection by exact rigid links,
moments on a rigid ring at the branch's end. k and C as TR-110996 defines them: k = (φ_FE − φ_beam)·E·Ib/(M·do), the
beam model of its Figure 4-1 (run beam, rigid link to the run surface, branch beam from there; read back from its
Table 4-2 worked numbers), and C = largest stress intensity at the juncture / (M/z), i ≈ C/2.

Options added to the trunnion model for this, its own defaults unchanged (the trunnion checks pass unchanged):
`open`, `runEnds: 'one'` (one run end clamped, the other a rigid ring), `tubeStep` and `runStep` (element length
caps), and a `junction` reading (largest stress intensity in the elements touching the weld line, both sides).

### Findings while building it

1. **Long branch elements locked.** With the trunnion model's default tube steps (the tube in 10 to 18 levels), a
   small branch's tube was up to 25 % stiffer than a beam of the same section (CST triangles acting as webs in
   in-plane bending; torsion was right). The branch model uses steps of 0.1·do: the tube then matches the beam within
   1 % (check 2 of `wrc-branch-fe-check.mjs`). The trunnion model now uses the same cap by default (roadmap step
   0.4, 2026-12-22, on the owner's word). On the trunnion's EPRI TR-110162 cases it moved k by about 5 % at most, so
   it explains only about 3 points of the recorded d/D 0.34 miss (docs/PIPE-TRUNNION.md, "Tube mesh default").
2. **The free run end.** With one end clamped and the other left open, k from TR-110996's two support cases differed
   by up to 40 % (EPRI's under 10 %). EPRI loads its run end in cases 4 to 6, so that end must keep its section: it is
   modelled as a rigid ring. This is an inference about EPRI's model, not something the report says.

Both changes were made after the first comparison; each rests on a test that does not use EPRI's numbers.

## 4. Benchmark: EPRI TR-110996's own FE

Criteria written before the first comparison (2026-12-19 17:11 Muscat): k in-plane and out-of-plane within 15 %,
torsion within 25 %; C in-plane and out-of-plane within 25 %, torsion within 30 %. Models with r/R up to 0.9 (26 of
36; the 10 equal tees are outside the FE), mesh level 1, ν 0.28 as EPRI, both supports for k ('one' = its load cases
1–3, 'both' = 7–9), C from 'one'.

Run again on 2026-12-22 with the shell core's repaired rotation rule (docs/SHELL-NORMAL-ROTATION.md). The criteria are
the same; the column "before" is the run of 2026-12-19.

| | Within | Miss | Within, before |
|---|---|---|---|
| k in-plane | 50 of 52 | 2 (model 3) | 25 |
| k out-of-plane | 50 of 52 | 2 (model 3) | 30 |
| k torsion | 42 of 52 | 10 (models 1, 2, 3, 6, 33) | 36 |
| C in-plane | 17 of 26 | 9 (models 1, 3, 5, 6, 7, 8, 15, 33, 34: +28 to +81 %) | 22 |
| C out-of-plane | 18 of 26 | 8 (models 1, 3, 5, 6, 8, 19, 33, 34: +26 to +67 %) | 25 |
| C torsion | 26 of 26 | 0 | 26 |

**k** was low by about 17 % on average because of a false stiffness on curved walls; it is now about 7 % low in-plane and
4 % out-of-plane, and only model 3 misses (a run wall thick for its branch: the triangles have no transverse shear;
docs/SHELL-NORMAL-ROTATION.md section 6). CalculiX does not reproduce EPRI's torsion k on models 1, 3, 6 and 33 either.

**C got worse and is on the high side.** It is the highest element stress on the weld line, which lies inside the run's
wall; read outside the wall overlap it falls below EPRI on most of the small or thin branches tried (same document).
Where EPRI read its C is not known here, so nothing is refitted: the 17 misses are recorded, and the reading place is
ADV/JNC-05. Per cent difference from EPRI, per model:

| Model | d/D | k ib (one / both) | k ob (one / both) | k tb (one / both) | C ib | C ob | C tb |
|---|---|---|---|---|---|---|---|
| 1 | 0.13 | -12.4 / -12.6 | -10.2 / -10.0 | -85.3 / -85.0 | 62.9 | 52.6 | 3.1 |
| 2 | 0.20 | -4.6 / -4.7 | -1.4 / -1.4 | -29.0 / -28.7 | 7.9 | 10.4 | 7.5 |
| 3 | 0.22 | -19.6 / -19.6 | -19.4 / -19.4 | -49.3 / -49.3 | 81.2 | 67.4 | 4.5 |
| 4 | 0.23 | -5.2 / -5.3 | -2.0 / -2.0 | -24.0 / -24.0 | 14.2 | 14.6 | 7.7 |
| 5 | 0.25 | -5.3 / -5.3 | -2.2 / -2.2 | -24.5 / -25.0 | 28.7 | 25.6 | 7.4 |
| 6 | 0.25 | -6.3 / -6.4 | -2.9 / -2.9 | -34.7 / -35.6 | 55.8 | 48.7 | -0.1 |
| 7 | 0.34 | -6.5 / -6.5 | -4.2 / -4.3 | -19.6 / -19.9 | 30.9 | 24.2 | -4.3 |
| 8 | 0.43 | -5.7 / -5.8 | -3.3 / -2.9 | -11.0 / -11.6 | 32.5 | 27.5 | 16.0 |
| 9 | 0.48 | -6.1 / -6.4 | -2.5 / -2.5 | -8.2 / -7.3 | 19.6 | 17.1 | 10.0 |
| 10 | 0.49 | -6.6 / -6.2 | -2.4 / -2.5 | -7.4 / -6.5 | 13.6 | 12.6 | 9.3 |
| 11 | 0.50 | -6.9 / -6.8 | -3.1 / -3.1 | -7.5 / -6.5 | 16.2 | 15.6 | 10.3 |
| 12 | 0.50 | -7.8 / -7.8 | -3.7 / -3.8 | -7.4 / -7.8 | 22.6 | 23.8 | 12.4 |
| 13 | 0.51 | -5.6 / -5.7 | -3.9 / -3.5 | -10.0 / -9.9 | 14.8 | 12.5 | 6.5 |
| 14 | 0.60 | -8.0 / -8.3 | -4.5 / -4.5 | -6.4 / -6.0 | 17.7 | 17.1 | 11.4 |
| 15 | 0.64 | -6.5 / -6.4 | -5.0 / -5.1 | -8.6 / -9.3 | 28.0 | 19.5 | 9.7 |
| 16 | 0.70 | -6.4 / -6.5 | -4.5 / -4.9 | -4.0 / -4.2 | 24.3 | 20.0 | 23.3 |
| 17 | 0.75 | -8.4 / -9.2 | -6.2 / -6.3 | -4.8 / -3.9 | 14.1 | 14.6 | 13.2 |
| 18 | 0.75 | -8.6 / -9.4 | -6.4 / -6.5 | -4.8 / -3.5 | 15.4 | 15.6 | 13.5 |
| 19 | 0.75 | -9.9 / -10.6 | -6.9 / -7.1 | -5.2 / -3.6 | 24.6 | 26.3 | 16.2 |
| 20 | 0.76 | -5.5 / -6.0 | -3.8 / -4.3 | -5.0 / -5.0 | 19.1 | 13.4 | 0.2 |
| 21 | 0.84 | -5.8 / -6.1 | -4.6 / -4.3 | -3.0 / -3.7 | 12.3 | 12.4 | -2.8 |
| 22 | 0.90 | -7.0 / -8.4 | -6.9 / -7.4 | -2.0 / -1.3 | 17.9 | 16.1 | 4.3 |
| 33 | 0.29 | -6.7 / -6.7 | -4.7 / -4.7 | -27.9 / -28.5 | 57.2 | 43.9 | -3.3 |
| 34 | 0.37 | -6.4 / -6.4 | -2.8 / -2.9 | -12.4 / -13.3 | 32.6 | 32.2 | 12.4 |
| 35 | 0.62 | -8.2 / -8.5 | -4.5 / -4.5 | -5.5 / -4.6 | 19.2 | 18.7 | 12.6 |
| 36 | 0.87 | -6.9 / -8.5 | -6.8 / -7.1 | -2.8 / -1.1 | 16.1 | 15.2 | 13.1 |

The table before the repair is in this file's history (commit 3d1958a).

## 5. Limits

On the page, numbered: the hand check's five, the factors' three, the FE's seven. Not done: pressure in the FE, run-end
loads (TR-110996 cases 4 to 6), equal tees, branches off 90 degrees or off the run's axis, B31.3 Appendix H examples
(the edition was not available here).
