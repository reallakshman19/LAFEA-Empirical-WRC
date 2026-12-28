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
  published work behind B31J's unreinforced fabricated tee, and not B31J's own numbers. Those were read later, for the moment
  check (section 7), and stand in its table only.

## 3. The shell FE

The trunnion model (`src/app/trunnion/trunnion-fe.js`) with the hole left open (`open: true`): the run and the
branch as thin shells (CST + DKT) on their mid-surfaces, joined on the true saddle intersection by exact rigid links,
moments on a rigid ring at the branch's end. k and C as TR-110996 defines them: k = (φ_FE − φ_beam)·E·Ib/(M·do), the
beam model of its Figure 4-1 (run beam, rigid link to the run surface, branch beam from there; read back from its
Table 4-2 worked numbers), and C = largest stress intensity at the juncture / (M/z), i ≈ C/2
(read where the report reads its own; with a pad, at the weld line: section 4).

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

### The weld leg, as the stiff case (2026-12-23, roadmap 1.3)

The two shells are joined at one line: the joint that gives most. A fillet weld ties them over its legs. Two options of
the trunnion and branch FE, both off by default, bound that (owner, 2026-12-22: the rigid leg is the stiff case of a
sensitivity; the weld-line joint stays the default):

- `weldLeg` (mm) puts both toes on the mesh: the leg along the pipe from the trunnion's outside surface, and up the
  trunnion from the outside surface of the pipe or pad. Hot spots and C are then read outside the toes.
- `weldLink: 'RIGID'` also ties every node between the toes, column by column, as one rigid piece.

There is no factor in it: the leg is an input. A real weld is steel, not rigid, so it lies between the two. Leg equal to the
branch's wall (an example, not a code size), three of EPRI's geometries, support 'one', mesh level 1; k in-plane /
out-of-plane / torsion:

| Model | Shell core rule | Joined at the weld line | Rigid weld leg | Change |
|---|---|---|---|---|
| 11 | before | 9.00 / 52.5 / 1.11 | 7.30 / 44.3 / 1.05 | -19 / -16 / -6 % |
| 13 | before | 4.50 / 15.7 / 0.99 | 2.99 / 11.0 / 0.81 | -33 / -30 / -18 % |
| 33 | before | 3.91 / 10.3 / 0.24 | 2.84 / 8.24 / 0.16 | -27 / -20 / -35 % |
| 11 | repaired (the default) | 9.78 / 57.1 / 1.17 | 8.01 / 48.1 / 1.11 | -18 / -16 / -5 % |
| 13 | repaired (the default) | 4.89 / 17.1 / 1.04 | 3.31 / 11.9 / 0.96 | -32 / -30 / -7 % |
| 33 | repaired (the default) | 4.77 / 13.8 / 0.26 | 3.33 / 10.1 / 0.21 | -30 / -27 / -21 % |

The "repaired" rows were run again on 2026-12-25, when the rigid weld was let twist round the joint (docs/FATIGUE.md section 11); before, 7.99 / 48.1 / 1.10, 3.24 / 11.7 / 0.85 and 3.30 / 9.93 / 0.18.

Putting the toes on the mesh without tying them moves k by about 2 % at most. **The rigid leg is not the way to EPRI's k**: EPRI's
models have no weld leg, our k is already low against them, and the rigid leg lowers it further. No published result with a
modelled weld leg was found to compare with, so this is guarded by the mechanics only: the toes' places, k can only fall,
equilibrium and energy (`scripts/wrc-weld-link-check.mjs` and its falsifiers).

**On the page (2026-12-23, ADV/JNC-06):** the section "How much the weld matters" solves both joints on request, each on up to
three meshes, and shows k, C and the hot spots side by side, with a dimensioned section, convergence verdicts and plots, and
four steps in the printed record (`branch-joint.js`, `branch-joint-view.js`, `branch-joint-panel.js`, on `src/app/joint/`, which
the Pipe trunnion tab uses too). The page's own FE and every hand
number are unchanged.

- The leg is not typed: it is the reinforcement check's own least fillet (B31.3 328.5.4: throat min(0.7·T̄b, 6 mm), leg
  tc·√2). Without a finished reinforcement check there is no comparison.
- Both models have the toes on the mesh, so only the joint differs. C is read in the first elements outside the toes; in
  the rigid case that is a sharp corner, so it is judged as one and never passes.
- The hot spot is the largest stress intensity at the four axis points at the weld toe, on M/Z, from the points 0.4·t and 1.0·t. It is not
  given where a narrow pad puts the outer point past the pad's edge.
- **Which joint's hot spot to use** (ADV-CCX's sentence, on the page since 2026-12-24): the rigid weld's, for moments along and around the
  run. Against solid models of eight branches with their weld and no pad (`public/calculix/sizes.json`), under the moment round the
  run the weld-line joint read 20 to 40 % low, the rigid weld from 8 % low to 8 % high. Both read the run's side only, and
  the branch's own side is higher (docs/FATIGUE.md section 8), so the tab calls neither the highest stress at the weld.

The workbook's example at 90 degrees, leg 3.02 mm, mesh 2, joined at the line → rigid, in-plane / out-of-plane / torsion:

| | k | C outside the toes | Hot spot |
|---|---|---|---|
| With its pad | 3.05→2.37 / 11.09→8.43 / 0.97→0.92 | 2.96→4.79 / 7.64→13.13 / 1.37→1.38 | 2.94→2.29 / 3.60→4.56 / 1.04→0.98 |
| Without | 5.29→4.15 / 21.75→17.22 / 1.37→1.34 | 5.52→5.80 / 12.65→16.96 / 1.88→1.82 | 5.47→4.09 / 12.49→16.80 / 1.84→1.79 |

These are with the repaired rotation rule, the default since 2026-12-23, and the rigid column with the weld free to twist since 2026-12-25 (docs/FATIGUE.md section 11). Before that, 13 of the 36 pass the page's convergence check;
the others are marked "Not converged" or, at the rigid weld's sharp corner, "Singular". Screens:
[before](branch-joint/before.png), [with the pad](branch-joint/after-pad.png), [without](branch-joint/after-nopad.png),
[the record](branch-joint/record.png). Check: `scripts/wrc-branch-joint-check.mjs` and its falsifiers.

Simplified: the leg up the trunnion is measured along its axis from half the wall above the mid-surface, the same all round,
though at a large d/D the pipe's surface meets the trunnion at a slant.

## 4. Benchmark: EPRI TR-110996's own FE

Criteria written before the first comparison (2026-12-19 17:11 Muscat): k in-plane and out-of-plane within 15 %,
torsion within 25 %; C in-plane and out-of-plane within 25 %, torsion within 30 %. Models with r/R up to 0.9 (26 of
36; the 10 equal tees are outside the FE), mesh level 1, ν 0.28 as EPRI, both supports for k ('one' = its load cases
1–3, 'both' = 7–9), C from 'one'.

Run again on 2026-12-22 with the shell core's repaired rotation rule (docs/SHELL-NORMAL-ROTATION.md). The criteria are
the same; the column "before" is the run of 2026-12-19, with C at the weld line. On 2026-12-23 C moved to where EPRI reads
it (below), and every model was run again: k is the same.

| | Within | Miss | Within, before |
|---|---|---|---|
| k in-plane | 50 of 52 | 2 (model 3) | 25 |
| k out-of-plane | 50 of 52 | 2 (model 3) | 30 |
| k torsion | 42 of 52 | 10 (models 1, 2, 3, 6, 33) | 36 |
| C in-plane | 26 of 26 | 0 | 22 |
| C out-of-plane | 26 of 26 | 0 | 25 |
| C torsion | 26 of 26 | 0 | 26 |

**k** was low by about 17 % on average because of a false stiffness on curved walls; it is now about 7 % low in-plane and
4 % out-of-plane, and only model 3 misses (a run wall thick for its branch: the triangles have no transverse shear;
docs/SHELL-NORMAL-ROTATION.md section 6). CalculiX does not reproduce EPRI's torsion k on models 1, 3, 6 and 33 either.

**C** is within its limits on every model, 21 % low at most (model 1). It is read where the report reads its own, half a
wall from the weld line (next part). Per cent difference from EPRI, per model:

| Model | d/D | k ib (one / both) | k ob (one / both) | k tb (one / both) | C ib | C ob | C tb |
|---|---|---|---|---|---|---|---|
| 1 | 0.13 | -12.4 / -12.6 | -10.2 / -10.0 | -85.3 / -85.0 | -21.0 | -19.8 | 4.6 |
| 2 | 0.20 | -4.6 / -4.7 | -1.4 / -1.4 | -29.0 / -28.7 | -2.1 | 2.0 | 3.9 |
| 3 | 0.22 | -19.6 / -19.6 | -19.4 / -19.4 | -49.3 / -49.3 | -18.9 | -14.9 | 3.8 |
| 4 | 0.23 | -5.2 / -5.3 | -2.0 / -2.0 | -24.0 / -24.0 | -6.6 | -4.3 | 4.9 |
| 5 | 0.25 | -5.3 / -5.3 | -2.2 / -2.2 | -24.5 / -25.0 | -6.3 | -3.6 | -2.4 |
| 6 | 0.25 | -6.3 / -6.4 | -2.9 / -2.9 | -34.7 / -35.6 | -8.9 | -5.0 | -2.7 |
| 7 | 0.34 | -6.5 / -6.5 | -4.2 / -4.3 | -19.6 / -19.9 | -8.3 | -6.7 | -5.5 |
| 8 | 0.43 | -5.7 / -5.8 | -3.3 / -2.9 | -11.0 / -11.6 | -5.8 | -3.7 | -3.6 |
| 9 | 0.48 | -6.1 / -6.4 | -2.5 / -2.5 | -8.2 / -7.3 | -3.5 | -0.1 | -3.8 |
| 10 | 0.49 | -6.6 / -6.2 | -2.4 / -2.5 | -7.4 / -6.5 | -2.3 | 0.5 | -7.4 |
| 11 | 0.50 | -6.9 / -6.8 | -3.1 / -3.1 | -7.5 / -6.5 | -3.1 | -1.0 | -3.6 |
| 12 | 0.50 | -7.8 / -7.8 | -3.7 / -3.8 | -7.4 / -7.8 | -3.9 | -0.2 | -3.6 |
| 13 | 0.51 | -5.6 / -5.7 | -3.9 / -3.5 | -10.0 / -9.9 | -4.1 | -3.9 | 2.2 |
| 14 | 0.60 | -8.0 / -8.3 | -4.5 / -4.5 | -6.4 / -6.0 | -3.6 | -0.6 | -4.6 |
| 15 | 0.64 | -6.5 / -6.4 | -5.0 / -5.1 | -8.6 / -9.3 | -5.5 | -5.2 | -4.3 |
| 16 | 0.70 | -6.4 / -6.5 | -4.5 / -4.9 | -4.0 / -4.2 | -2.5 | -1.9 | -5.4 |
| 17 | 0.75 | -8.4 / -9.2 | -6.2 / -6.3 | -4.8 / -3.9 | -4.5 | -0.6 | -6.4 |
| 18 | 0.75 | -8.6 / -9.4 | -6.4 / -6.5 | -4.8 / -3.5 | -5.2 | -0.5 | -6.5 |
| 19 | 0.75 | -9.9 / -10.6 | -6.9 / -7.1 | -5.2 / -3.6 | -4.3 | 1.9 | -7.7 |
| 20 | 0.76 | -5.5 / -6.0 | -3.8 / -4.3 | -5.0 / -5.0 | -2.3 | -2.9 | -4.9 |
| 21 | 0.84 | -5.8 / -6.1 | -4.6 / -4.3 | -3.0 / -3.7 | -1.2 | -3.2 | -4.5 |
| 22 | 0.90 | -7.0 / -8.4 | -6.9 / -7.4 | -2.0 / -1.3 | -4.3 | -2.4 | -6.1 |
| 33 | 0.29 | -6.7 / -6.7 | -4.7 / -4.7 | -27.9 / -28.5 | -11.4 | -9.3 | -1.1 |
| 34 | 0.37 | -6.4 / -6.4 | -2.8 / -2.9 | -12.4 / -13.3 | -5.3 | -0.9 | -1.7 |
| 35 | 0.62 | -8.2 / -8.5 | -4.5 / -4.5 | -5.5 / -4.6 | -3.5 | -0.2 | -4.6 |
| 36 | 0.87 | -6.9 / -8.5 | -6.8 / -7.1 | -2.8 / -1.1 | -3.9 | -1.9 | -13.4 |

The table before the repair is in this file's history (commit 3d1958a).

### Where C is read (2026-12-22, roadmap 1.3)

The page used to read C at the weld line: the intersection of the two mid-surfaces. EPRI does not. TR-110996 section 2.6 and
Figure 2-5 (pages 2-9 and 2-10) size the first element **t/2 along the run and T/2 up the branch**, read the stress at
the far side of that element, and leave out the stress at the intersection as unreliable (citing G. E. O. Widera's studies
for the PVRC). Those two points are the edges of the metal the two walls share, so the weld line lies inside it.

The FE reads C there (`src/app/trunnion/trunnion-fe.js` `besideReader`), and **so does the page since 2026-12-23** (owner),
together with the shell core's repaired rule. The weld line's own reading is kept apart (`CWeldLine`). Nothing is fitted:
both distances are the report's. Within the limits set on 2026-12-19, of 26 models, support 'one', mesh level 1:

| Shell core rule | C read at | In-plane | Out-of-plane | Torsion |
|---|---|---|---|---|
| Before | the weld line (the page before) | 22 | 25 | 26 |
| Before | EPRI's points | 20 | 16 | 26 |
| Repaired (docs/SHELL-NORMAL-ROTATION.md) | the weld line | 17 | 18 | 26 |
| Repaired | EPRI's points (the page) | **26** | **26** | **26** |

So the good count before was two errors that cancel: the rule read stress low, the place read it high.
Correcting only one of them made C worse; with both corrected every model passes, and roadmap 1.3's "no loss on C" is
met. Per cent difference from EPRI, in-plane / out-of-plane / torsion:

| Model | Before, weld line | Before, EPRI's points | Repaired, weld line | Repaired, EPRI's points |
|---|---|---|---|---|
| 1 | 14.2 / -2.6 / 2.2 | -36.1 / -46.0 / 3.9 | 62.9 / 52.6 / 3.1 | -21.0 / -19.8 / 4.6 |
| 2 | 10.4 / 5.5 / -0.3 | -3.4 / -3.0 / -3.6 | 7.9 / 10.4 / 7.5 | -2.1 / 2.0 / 3.9 |
| 3 | 37.0 / 18.9 / 2.9 | -26.9 / -38.7 / 2.3 | 81.2 / 67.4 / 4.5 | -18.9 / -14.9 / 3.8 |
| 4 | 3.9 / -7.7 / -1.2 | -9.6 / -14.2 / -3.5 | 14.2 / 14.6 / 7.7 | -6.6 / -4.3 / 4.9 |
| 5 | 0.1 / -3.4 / -0.4 | -30.2 / -32.7 / -10.9 | 28.7 / 25.6 / 7.4 | -6.3 / -3.6 / -2.4 |
| 6 | -1.3 / -1.7 / 0.0 | -44.2 / -47.1 / -0.9 | 55.8 / 48.7 / -0.1 | -8.9 / -5.0 / -2.7 |
| 7 | 8.0 / -6.1 / -6.5 | -24.9 / -31.5 / -5.6 | 30.9 / 24.2 / -4.3 | -8.3 / -6.7 / -5.5 |
| 8 | 12.5 / 5.5 / 7.4 | -24.9 / -29.2 / -10.8 | 32.5 / 27.5 / 16.0 | -5.8 / -3.7 / -3.6 |
| 9 | 20.5 / 16.6 / 9.3 | -3.7 / -1.5 / -8.5 | 19.6 / 17.1 / 10.0 | -3.5 / -0.1 / -3.8 |
| 10 | 16.9 / 15.3 / 9.0 | -0.7 / 2.1 / -9.7 | 13.6 / 12.6 / 9.3 | -2.3 / 0.5 / -7.4 |
| 11 | 8.4 / 2.9 / 3.8 | -19.7 / -23.3 / -17.6 | 16.2 / 15.6 / 10.3 | -3.1 / -1.0 / -3.6 |
| 12 | 21.9 / 12.7 / 1.2 | -20.0 / -25.8 / -23.2 | 22.6 / 23.8 / 12.4 | -3.9 / -0.2 / -3.6 |
| 13 | 8.0 / 1.2 / 1.2 | -6.5 / -8.6 / -3.8 | 14.8 / 12.5 / 6.5 | -4.1 / -3.9 / 2.2 |
| 14 | 17.3 / 9.5 / 5.5 | -15.8 / -22.9 / -18.9 | 17.7 / 17.1 / 11.4 | -3.6 / -0.6 / -4.6 |
| 15 | 13.2 / -2.0 / 8.7 | -16.3 / -26.1 / -10.9 | 28.0 / 19.5 / 9.7 | -5.5 / -5.2 / -4.3 |
| 16 | 23.2 / 12.8 / 14.6 | -13.9 / -23.2 / -14.0 | 24.3 / 20.0 / 23.3 | -2.5 / -1.9 / -5.4 |
| 17 | 23.4 / 9.5 / 3.2 | -11.3 / -18.5 / -17.3 | 14.1 / 14.6 / 13.2 | -4.5 / -0.6 / -6.4 |
| 18 | 24.0 / 11.8 / 3.4 | -12.0 / -21.9 / -17.8 | 15.4 / 15.6 / 13.5 | -5.2 / -0.5 / -6.5 |
| 19 | 39.7 / 29.7 / -0.6 | -9.8 / -22.2 / -24.4 | 24.6 / 26.3 / 16.2 | -4.3 / 1.9 / -7.7 |
| 20 | 12.2 / -2.2 / -7.1 | -10.0 / -19.6 / -11.5 | 19.1 / 13.4 / 0.2 | -2.3 / -2.9 / -4.9 |
| 21 | 14.6 / 11.4 / -7.4 | -10.9 / -1.2 / -11.5 | 12.3 / 12.4 / -2.8 | -1.2 / -3.2 / -4.5 |
| 22 | 33.9 / 18.3 / 7.2 | -5.7 / 3.7 / -16.5 | 17.9 / 16.1 / 4.3 | -4.3 / -2.4 / -6.1 |
| 33 | 13.3 / 0.4 / -3.4 | -35.6 / -42.3 / -0.6 | 57.2 / 43.9 / -3.3 | -11.4 / -9.3 / -1.1 |
| 34 | 15.4 / 8.3 / -2.0 | -29.9 / -34.3 / -18.9 | 32.6 / 32.2 / 12.4 | -5.3 / -0.9 / -1.7 |
| 35 | 24.0 / 13.0 / 4.7 | -14.4 / -23.1 / -20.3 | 19.2 / 18.7 / 12.6 | -3.5 / -0.2 / -4.6 |
| 36 | 32.7 / 10.8 / 13.5 | -5.4 / -2.4 / -21.7 | 16.1 / 15.2 / 13.1 | -3.9 / -1.9 / -13.4 |

**The flag.** `src/app/branch/branch-peak.js` judges both readings over three meshes with the shared convergence module.
The weld line is a sharp corner, so its peak never passes and is SINGULAR when it grows on every mesh; the reading at
EPRI's points passes when it has settled. The word is the module's: in thin-shell theory the weld-line stress has a limit,
but the mesh nears it slowly (model 3 in-plane: 3.03, 3.17, 3.26, then 3.35 and 3.40 on two
finer meshes in a scratch copy) and the place is inside the
metal either way. Repaired, models 11, 12, 13 and 15 have 11 of 12 weld-line peaks SINGULAR (model 13 in torsion goes up
and down). At EPRI's points 9 of the 12 pass. The other three move under 1.5 % over the three meshes, but not steadily, and
the module passed only a steady trend then (a swing of up to 2 % passes since 2026-12-25, [MESH-SWINGS.md](MESH-SWINGS.md)).

With a pad there is no reading at these points: TR-110996 covers unreinforced branches only. The page then reads C at the
weld line, says so, and never marks it Pass (`convergence/branch-series.js`). Guarded by `scripts/wrc-branch-peak-check.mjs` and its falsifiers.

**On the page** (the tab's example turned to 90 degrees, no pad): C 7.30 to 6.22 in-plane, 22.31 to 19.35 out-of-plane, 2.05
to 1.85 in torsion; i = C/2 follows. In-plane and out-of-plane C pass on three meshes; torsion moves 0.3 % on the last mesh
but not steadily, so it is marked not converged. With the pad no number changes, but C at the
weld line is now judged as the sharp corner it is, so it never passes: all three were Pass, Pass and Not converged and are now
Singular. Before and after: `docs/branch-c/`. C at
EPRI's points is on the low side of EPRI's own for most models (21 % at most), where the weld line's was on the high side.

## 5. Limits

On the page, numbered: the hand check's five, the factors' three, the FE's seven. Not done: pressure in the FE, run-end
loads (TR-110996 cases 4 to 6), equal tees, branches off 90 degrees or off the run's axis, B31.3 Appendix H examples
(the edition was not available here). The moment check's limits are in section 7.

## 6. Which run the fatigue screen reads (2026-12-24, ADV/FEA-49 and ADV/FEA-50)

**On 2026-12-25 (ADV/FEA-66) the rigid weld was let twist round the joint, and its stresses now settle (docs/FATIGUE.md section 11).** The tables further down are from before that. The same eight
branches now, mesh 2, against the solids on the run's side at the axis points, and mesh 1 / 2 / 3 under MC:

| Mean radius ÷ wall, d/D, branch wall ÷ run wall | MC before | MC now | ML before | ML now | MC now, mesh 1 / 2 / 3 |
|---|---|---|---|---|---|
| 5, 0.55, 0.5 | +17.0 % | +1.1 % | +31.7 % | +38.1 % | 10.361 / 10.343 / 10.408 |
| 10, 0.35, 0.5 | +21.1 % | +7.6 % | +18.9 % | +26.4 % | 81.425 / 81.684 / 82.149 |
| 10, 0.55, 0.5 | +12.8 % | +2.5 % | +19.1 % | +28.5 % | 39.769 / 39.961 / 40.040 |
| 10, 0.75, 0.5 | -3.0 % | -7.7 % | +24.6 % | +31.1 % | 19.863 / 19.861 / 19.948 |
| 10, 0.75, 1 | +9.5 % | +4.7 % | +15.1 % | +19.3 % | 25.843 / 26.029 / 26.285 |
| 20, 0.35, 0.5 | +13.2 % | +7.6 % | +13.5 % | +18.6 % | 303.868 / 304.981 / 306.253 |
| 20, 0.55, 0.5 | +4.9 % | +2.8 % | +17.2 % | +19.0 % | 144.227 / 144.560 / 145.378 |
| 20, 0.75, 0.5 | -6.5 % | -6.9 % | +19.8 % | +20.1 % | 72.360 / 73.245 / 73.765 |

Under MC the run's side is closer to the solids, under ML further on the safe side. From mesh 2 to 3 MC moves by 0.2 to 1.0 %, where it rose by 3 to 6 %.

**Since later that day (ADV/FEA-64) the screen reads both sides of that run's weld, the whole way round, and the branch's side is the higher one: docs/FATIGUE.md, section 9.
A range with torsion in it gets no pass, because torsion can still read low there.
The tables here are the run's side at the axis points, as the screen read it before.**

The screen (docs/FATIGUE.md) first took its hot spots from the tab's main shell FE, which has no weld. Against CalculiX
solids with the fillet weld (public/calculix/sizes.json, 8 branches without a pad, leg half the run's wall) the stress
across the toe on the run then read low under an out-of-plane moment, the unsafe side. It now reads the run with the rigid
weld (section 3, "The weld leg, as the stiff case"), and no other. Both on mesh 2, as the page shows them:

| Mean radius ÷ wall, d/D, branch wall ÷ run wall | MC before: no weld | MC now: rigid weld | ML before | ML now |
|---|---|---|---|---|
| 5, 0.55, 0.5 | -11.6 % | +17.0 % | +1.5 % | +31.7 % |
| 10, 0.35, 0.5 | -11.8 % | +21.1 % | +0.6 % | +18.9 % |
| 10, 0.55, 0.5 | -14.8 % | +12.8 % | -2.7 % | +19.1 % |
| 10, 0.75, 0.5 | -20.8 % | **-3.0 %** | -3.7 % | +24.6 % |
| 10, 0.75, 1 | +0.6 % | +9.5 % | +10.8 % | +15.1 % |
| 20, 0.35, 0.5 | -12.3 % | +13.2 % | -3.6 % | +13.5 % |
| 20, 0.55, 0.5 | -14.9 % | +4.9 % | -3.0 % | +17.2 % |
| 20, 0.75, 0.5 | -20.8 % | **-6.5 %** | -1.6 % | +19.8 % |

- **Still low on two**, both with a branch three quarters of the run's diameter: the allowed out-of-plane range can be up to
  7 % too large there. The tab says so. In-plane is now 13 to 32 % on the safe side; it was within 4 % before.
- **No run, no result.** A rigid-weld run that is missing, unfinished, stopped, failed or of another case, and a pad too narrow
  to read the toe, give the reason in place of the table. The main run is never used instead: the worker no longer gives
  fatigue numbers for a model without a weld.
- **The convergence verdict is the rigid run's own, and it mostly does not pass.** On all 8 branches its out-of-plane stress
  rises by 3 to 6 % from mesh 2 to mesh 3, and the rise does not shrink; in-plane passes on one of the 8. Such a moment gets
  "No verdict" and no allowed range:

| Branch | MC, no weld, mesh 1 / 2 / 3 | | MC, rigid weld, mesh 1 / 2 / 3 | |
|---|---|---|---|---|
| 5, 0.55, 0.5 | 9.153 / 9.049 / 8.993 | passes | 11.696 / 11.973 / 12.441 | does not |
| 10, 0.35, 0.5 | 67.513 / 66.973 / 66.685 | passes | 89.362 / 91.917 / 95.590 | does not |
| 10, 0.55, 0.5 | 33.492 / 33.194 / 32.915 | passes | 42.385 / 43.965 / 46.516 | does not |
| 10, 0.75, 0.5 | 17.318 / 17.048 / 16.912 | passes | 20.395 / 20.882 / 22.126 | does not |
| 10, 0.75, 1 | 24.903 / 25.005 / 25.164 | passes | 26.566 / 27.234 / 28.455 | does not |
| 20, 0.35, 0.5 | 250.414 / 248.642 / 247.490 | passes | 313.701 / 320.971 / 334.621 | does not |
| 20, 0.55, 0.5 | 120.901 / 119.673 / 119.126 | passes | 145.518 / 147.480 / 152.470 | does not |
| 20, 0.75, 0.5 | 62.500 / 62.312 / 61.859 | does not (0.7 %) | 72.246 / 73.497 / 75.546 | does not |

  Only the number of lines round the branch moves it, not the ring steps beside the toe. The tab's own example without its pad,
  with 48, 64, 96, 128 and 192 lines round: 554.9, 574.7, 594.9, 613.7 and 635.6 MPa per kN·m. That is a fall of the error in
  proportion to the element, too slow for the page's meshes. Carried on so, it would settle near 680 (an estimate), so the
  settled rigid weld would read higher against the solids than the table above. k is steady over the same meshes (17.1, 17.0, 17.1 out of plane).
- **What moves on the page**, the tab's example at 90 degrees, leg 3.02 mm, per 1 kN·m, mesh 2 (the main run's own table and
  every hand number stay as they were):

| Case, moment | Range before, MPa | Range now, MPa | Moment range allowed at 100,000 cycles, FAT 90: before | Now |
|---|---|---|---|---|
| With its pad, in-plane | 33.326 | 45.483 | No verdict | No verdict |
| With its pad, out-of-plane | 124.097 | 161.128 | 1.969 kN·m | No verdict |
| With its pad, torsion | 0.574 | 0.540 | No verdict | No verdict |
| Without, in-plane | 136.832 | 136.942 | 1.785 kN·m | No verdict |
| Without, out-of-plane | 554.591 | 574.692 | 0.440 kN·m | No verdict |
| Without, torsion | 0.871 | 0.811 | No verdict | No verdict |

("Before" is with the rule of ADV/FEA-46, no verdict without convergence.)

Check: `scripts/wrc-branch-fatigue-weld-check.mjs` and its falsifiers: the note's figures are worked out again from
sizes.json, every way of having no rigid run gives no number, and a solved branch gives the rigid run's stress. It fails if
the screen goes back to the run without a weld.

## 7. The moments, checked to B31.3 (2026-12-27, ADV/FEA-87, review finding T5-02)

The pressure check says nothing of the moments a pipe stress analysis gives at a branch. The tab now takes them, for the branch
and for the run, in the three kinds of load B31.3 keeps apart, and gives them a verdict of their own. Every moment is blank at the
start: then the tab, the record and every number are as they were (300 changed cases compared with the version before). The
pressure check, its verdict, the factor table and the FE do not change.

Code: `branch-moments.js` (stresses, limits, verdict), `branch-b31j.js` (the B31J factors), `branch-moment-inputs.js`,
`branch-moment-view.js`. Check: `scripts/wrc-branch-moment-check.mjs` and its falsifiers (53 deliberate breaks).

### What is worked out

| Load | Stress | Limit | Section |
|---|---|---|---|
| Sustained | SL = √((abs(Sa) + Sb)² + (2St)²), indices max(0.75·i, 1), the pressure's own force in Sa | Sh | nominal less corrosion |
| Occasional | SL, plus the same sum for the occasional loads alone | 1.33 Sh | nominal less corrosion |
| Displacement range | SE, the same sum with the factors i themselves | SA = f(1.25 Sc + 0.25 Sh), f = 20·N^(-1/3), 1 at most | nominal |

Sb = √((ii·Mi)² + (io·Mo)²)/Z, St = it·Mt/2Z, Sa = ia·F/A, with each leg's own section. The displacement range has its own row and its own limit and
is never added to the others. One button copies the branch's range into the fatigue screen as zero to that range, so it is typed once.

Choices, each on the safe side where the sources leave room:

- One Sh and one Sc for the connection: the lower of the two pipes'. A W below 1 lowers Sh; E does not enter.
- Sustained indices: 0.75·i. B31J also allows √i for this joint where it is lower; it is not used. With Do/T over 50 the index is
  divided as B31J's general note (d) says. That note is unclear in the 2017 edition, so the 2023 wording is used for both.
- ia for the displacement range is the out-of-plane i. It could not be read what B31.3 says when none is given.
- The pressure's force acts on the bore's area. An axial force typed against it never lowers Sa below either one alone.
- f is never above 1 and B31.3's more liberal range, which adds what the sustained stress leaves unused, is not used.
- 1.33 Sh for occasional loads is the limit the owner's LFEA application already uses.

### Which factors, and what sets the verdict

B31J-2017 and B31J-2023 were both read in the owner's own copies (Table 1-1, Sketches 2.1 to 2.3, notes (7) and (d)). They give different
factors for the same branch, in three places: the run's in-plane factor without a pad, the run's with one, and the least wall ratio in the
branch's out-of-plane factor. Which edition holds is the project's to say, so neither is picked:

- **passes** when it passes with both, **does not pass** when it fails with both;
- **not settled** when they disagree, with both numbers in the verdict.

Table D300 (before B31J) and EPRI TR-110996 stand beside them in the same table and never set the verdict. When one of them would end the
other way, the verdict line says so with its number. Table D300 goes with the older code's effective modulus for a reducing branch,
π·r2²·Ts.

Outside B31J's range (R/T or r/t over 50; a branch more than 5 degrees off square unless D/T is below 50 and d/D is 0.6 or less; under 45
degrees) there is no verdict and the reason is given. The tab's own starting example, at 45 degrees with d/D 0.675, is such a case.

### Where each part comes from

| Part | Source | Read in the code itself |
|---|---|---|
| Factors i, their bounds and range | ASME B31J-2017 pp. 3, 4, 9 to 11; B31J-2023 pp. 3 to 5, 10 to 12 | yes |
| B31.3 takes its factors from B31J | ASME B31.3-2020, summary of changes | yes |
| SL and its limit, nominal wall less corrosion | B31.3 320.2 and 302.3.5(c) as described at stressandintegrity.com, pipingtoolset.com (2024 edition) and littlepeng.com | **no** |
| 1.33 Sh | B31.3 302.3.6(a) as described at pipingtoolset.com | **no** |
| SE and SA | B31.3 319.4.4 and 302.3.5(d), equations (17) and (1a), as described at stressandintegrity.com and pipingtoolset.com | **no** |
| f = 20·N^(-1/3) from the 2022 edition, before that 6·N^(-0.2) | blog.vibrationdata.com | **no** |

**To confirm in a paid copy of the edition a project works to:** 302.3.5(c) and (d), 302.3.6(a), 319.4.4 (the axial factor when none is
given), 320.2, and which edition of B31J that B31.3 names. The two forms of f agree (both 1) up to 7,776 cycles.

### Typed from your own copy (2026-12-28, ADV/FEA-92)

The owner has these paragraphs compared by hand. Where an edition differs, the engineer types its value under "Moments: from your own copy of the code"; blank,
the app's own stands and nothing changes (`CODE_VALUES` in `branch-moments.js`, kept in the case as `moments.code`).

| Typed | Blank takes | Paragraph |
|---|---|---|
| Sustained limit, × Sh | 1 | 302.3.5(c) |
| Occasional limit, × Sh | 1.33 | 302.3.6(a) |
| Allowable displacement range SA, MPa (then Sc and N are not used) | f(1.25 Sc + 0.25 Sh) | 302.3.5(d) |
| Sustained index on moments, × i | 0.75, never below an index of 1 | 320.2 |
| Sustained index on the axial force | 1 | 320.2 |
| Displacement range, factor on the axial force | the higher bending factor | 319.4.4 |
| Edition of ASME B31J | both: a check has to pass with each | the project's |

- With an edition chosen, that edition alone sets the verdict. The other stands beside it, and is named when it would end the other way.
- What was typed is named in the verdict, at the bars and in the record: its input row, its step and its source. The limits say it was not checked here.
- A value of 0 or less is refused by name.
- A record of a case with none of them typed is the same, letter for letter, as the version before: 150 altered cases compared.

Check: `scripts/wrc-code-values-check.mjs` and its falsifiers, which also hold S_PS on three other tabs (STRESS-CATEGORIES.md).

### Compared with

- ASME B31.3-2006, Appendix S, Example 3 (published numbers held in the owner's LFEA repository): four displacement stresses within
  0.1 %, and its SA. It has no branch in it, so it tests the stress sum and not the factors.
- A second path for the factors, written apart from the first: 144 geometries at three angles, both editions, to 1e-12.
- The review's two cases worked by hand. NPS 12 × 9.53 run, NPS 6 × 7.11 branch, A106 Gr.B, 2 MPa, 150 °C; 5, 3 and 2 kN·m in-plane,
  out-of-plane and torsion on the branch. MPa; Sh 137.9, SA 206.8. The review did not say which kind of load they are, so both are shown:

| Case | Taken as | B31J-2017 | B31J-2023 | Table D300 | EPRI | Limit | Verdict |
|---|---|---|---|---|---|---|---|
| 5A, no pad | displacement range | 172.4 | 159.0 | 149.7 | 189.7 | 206.8 | passes |
| 5A, no pad | sustained | 139.9 | 129.9 | 123.0 | 152.9 | 137.9 | not settled |
| 5B, 300 × 9.53 pad | displacement range | 125.7 | 125.7 | 79.7 | none | 206.8 | passes |
| 5B, 300 × 9.53 pad | sustained | 105.0 | 105.0 | 70.6 | none | 137.9 | passes |

No published worked example of a B31J branch with its stresses was found open to read.

### Not covered

- The moments are typed. They are not worked out, and the branch's are not carried into the run.
- The other limits on occasional loads at high temperature, and the one on yield strength; creep; any f above 1.
- The pad's own stress and welds, a branch weld ground to a radius, integrally reinforced fittings, equal tees made as fittings.
- Local stress under a large axial force: B31.3's sustained index for it is 1. The WRC 537 tab is for that.
