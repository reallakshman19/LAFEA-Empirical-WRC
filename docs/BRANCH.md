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

| | Within | Miss |
|---|---|---|
| k in-plane | 25 of 52 | 27 |
| k out-of-plane | 30 of 52 | 22 |
| k torsion | 36 of 52 | 16 |
| C in-plane | 22 of 26 | 4 (models 3, 19, 22, 36: +33 to +40 %) |
| C out-of-plane | 25 of 26 | 1 (model 19: +30 %) |
| C torsion | 26 of 26 | 0 |

The FE is **stiffer** than EPRI's FE: k is about 17 % low on average, 9 to 18 % low for most branches from d/D 0.35
up, and 23 to 45 % low for small branches (d/D below 0.3) and the thinnest branch (model 6, r/t 49.5). Model 11 at mesh
level 2 moves k up by 2 %, so mesh alone does not close the gap. C agrees better (in-plane about 17 % high on
average). These are recorded as misses, not refitted. Per cent difference from EPRI, per model:

| Model | d/D | k ib (one / both) | k ob (one / both) | k tb (one / both) | C ib | C ob | C tb |
|---|---|---|---|---|---|---|---|
| 1 | 0.13 | -31.4 / -31.6 | -36.8 / -36.7 | -92.9 / -92.8 | 14.2 | -2.6 | 2.2 |
| 2 | 0.20 | -15.3 / -15.3 | -9.8 / -9.8 | -35.0 / -34.7 | 10.4 | 5.5 | -0.3 |
| 3 | 0.22 | -37.2 / -37.2 | -45.5 / -45.5 | -54.9 / -54.8 | 37.0 | 18.9 | 2.9 |
| 4 | 0.23 | -15.1 / -15.1 | -11.0 / -11.0 | -29.7 / -29.6 | 3.9 | -7.7 | -1.2 |
| 5 | 0.25 | -18.5 / -18.5 | -17.6 / -17.6 | -30.7 / -31.1 | 0.1 | -3.4 | -0.4 |
| 6 | 0.25 | -28.8 / -28.9 | -32.6 / -32.6 | -41.3 / -41.8 | -1.3 | -1.7 | 0.0 |
| 7 | 0.34 | -16.7 / -16.7 | -17.7 / -17.8 | -25.0 / -25.2 | 8.0 | -6.1 | -6.5 |
| 8 | 0.43 | -15.6 / -15.7 | -17.2 / -16.9 | -16.2 / -16.5 | 12.5 | 5.5 | 7.4 |
| 9 | 0.48 | -11.8 / -12.1 | -6.2 / -6.3 | -11.6 / -10.5 | 20.5 | 16.6 | 9.3 |
| 10 | 0.49 | -12.5 / -12.2 | -7.0 / -7.1 | -10.9 / -9.8 | 16.9 | 15.3 | 9.0 |
| 11 | 0.50 | -14.3 / -14.3 | -11.1 / -11.0 | -12.0 / -10.8 | 8.4 | 2.9 | 3.8 |
| 12 | 0.50 | -17.3 / -17.4 | -16.8 / -16.8 | -14.0 / -13.6 | 21.9 | 12.7 | 1.2 |
| 13 | 0.51 | -13.2 / -13.3 | -11.7 / -11.4 | -14.2 / -13.9 | 8.0 | 1.2 | 1.2 |
| 14 | 0.60 | -15.0 / -15.4 | -13.1 / -13.1 | -10.8 / -9.7 | 17.3 | 9.5 | 5.5 |
| 15 | 0.64 | -14.4 / -14.4 | -16.1 / -16.1 | -14.2 / -13.8 | 13.2 | -2.0 | 8.7 |
| 16 | 0.70 | -12.9 / -13.2 | -14.2 / -14.6 | -9.8 / -8.2 | 23.2 | 12.8 | 14.6 |
| 17 | 0.75 | -13.6 / -14.6 | -13.1 / -13.2 | -8.7 / -6.4 | 23.4 | 9.5 | 3.2 |
| 18 | 0.75 | -13.9 / -14.9 | -13.8 / -13.8 | -8.8 / -6.1 | 24.0 | 11.8 | 3.4 |
| 19 | 0.75 | -16.2 / -17.2 | -18.2 / -18.4 | -11.3 / -7.2 | 39.7 | 29.7 | -0.6 |
| 20 | 0.76 | -12.0 / -12.6 | -12.1 / -12.6 | -11.3 / -9.1 | 12.2 | -2.2 | -7.1 |
| 21 | 0.84 | -11.9 / -12.4 | -11.6 / -11.3 | -9.3 / -7.0 | 14.6 | 11.4 | -7.4 |
| 22 | 0.90 | -11.5 / -12.8 | -12.4 / -12.7 | -9.6 / -3.6 | 33.9 | 18.3 | 7.2 |
| 33 | 0.29 | -23.4 / -23.5 | -28.9 / -28.9 | -33.5 / -33.8 | 13.3 | 0.4 | -3.4 |
| 34 | 0.37 | -20.2 / -20.2 | -22.0 / -22.0 | -19.9 / -20.3 | 15.4 | 8.3 | -2.0 |
| 35 | 0.62 | -15.3 / -15.7 | -14.1 / -14.2 | -10.5 / -8.7 | 24.0 | 13.0 | 4.7 |
| 36 | 0.87 | -11.2 / -12.8 | -12.4 / -12.7 | -8.9 / -3.3 | 32.7 | 10.8 | 13.5 |

## 5. Limits

On the page, numbered: the hand check's five, the factors' three, the FE's seven. Not done: pressure in the FE, run-end
loads (TR-110996 cases 4 to 6), equal tees, branches off 90 degrees or off the run's axis, B31.3 Appendix H examples
(the edition was not available here).
