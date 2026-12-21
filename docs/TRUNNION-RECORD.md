# Pipe trunnion: validation record, project file, weld check and sketch (roadmap R5.1)

Roadmap phase R5 moves the three local stress calcs that 3D_Converters lists as placeholders
(`SUPPORT.TRUNNION.LOCAL_STRESS`, `PIPE.SHELL_INDENTATION`, `SUPPORT.WELDED_SHOE.CHECK`) to this app, which already
has their engines. R5.1 is the trunnion. It adds what 3D_Converters' validation record standard asks for, around the
hand checks of `docs/PIPE-TRUNNION.md`:

- a per-case **record** to print or save as PDF: the inputs with a sketch, each calculation step with its source,
  and each benchmark result against its source;
- the trunnion in the **project file**, so a case can be saved and opened again;
- a **validation suite**: benchmark cases as data, each expected value copied from an independent source;
- a **sketch** of the trunnion on the pipe with the case's dimensions;
- the **weld at the pipe**, a ring of fillet weld, because the owner's TRN-001 hand calcs (VR-01 to VR-03) check it.

Owner decisions (2026-12-21, "Go with your picks"): build here, not in 3D_Converters; WRC 537 between γ 5, 15 and 50
blended linearly as the WRC calculator already does, with the shell FE beside it. The Kellogg form for the pipe wall
is still the owner's to choose; until then the check keeps the form it has (Kellogg 3810 pp. 1 to 7).

## Criteria, set before any run (2026-12-21)

Expected values come only from the sources named, at their printed precision. A tolerance covers the printed
rounding (half a unit in the last printed digit, relative where stated) and is not widened after a run. Misses are
reported as misses.

| Id | What | Source of the expected value | Pass when |
|---|---|---|---|
| T1 | Weld ring section: throat a, area A, I, Z, J for VR-01, VR-02, VR-03 | TRN-001 VR-01 to VR-03 hand calcs, sections 4.1 to 4.6 (printed to 6 to 9 decimals) | within half a unit of the last printed digit |
| T2 | Weld ring screening load R_screen, bending, shear and combined, CS and SS, for the three | the same, sections 5 and 6 (9 decimals, kN) | within 5e-9 kN |
| T3 | Weld ring stresses at R_screen: σb, τ, σeq for the three, CS and SS | the same, section 7 (6 decimals, MPa) | within 5e-7 MPa |
| T4 | Trunnion member: A, I, Z and the bending stress, 114.3 × 6.02 tube, 10 kN at 300 mm | elbow trunnion benchmark R01, "Independent arithmetic reference" (6 decimals) | within half a unit of the last printed digit |
| T5 | Trunnion member stress of the CRF Rev A workbook example | the workbook's cached result, 21.028 MPa (3 decimals) | within 5e-4 MPa |
| T6 | Kellogg line loads at the trunnion and at the pad's edge, Rev A example | the workbook's cached results, as already used in `wrc-pipe-trunnion-kellogg-check` | within 1e-9 relative |
| T7 | Project file: a trunnion case saved and opened is the same case; a project without a trunnion section leaves the tab alone; a broken section is refused in plain words | by construction | every field equal; refusal message names the trunnion |
| T8 | A blank required input stops the check with "Input required" and names the input; nothing is filled in silently | by construction | for every required input of the pipe check and the weld check |
| T9 | Sketch: the pipe, the trunnion, the pad (only when on), the arm and the load arrows, each dimension labelled with the case's value | by construction | labels equal the inputs; no pad drawn without one |
| T10 | Record: every input, the sketch, each step with its source, every suite case with expected, result, difference and verdict; the same case gives the same record | by construction | all present; two builds byte-identical with a fixed date |

| T11 | The owner's second CRF trunnion workbook (Enhanced stress report sample; Kellogg, *Design of Piping Systems*), its example: line loads, the shared 1.17 bending term along the pipe (with pressure off), and the trunnion's bending stress | its cached results, full precision | within 1e-9 relative |
| T12 | The same workbook's own conventions, written out in the check, reproduce all of its results; each place it differs from Kellogg 3810 is named in docs/PIPE-TRUNNION.md | its cached results | within 1e-9 relative |

T11 and T12 were added on 2026-12-21 after the owner chose Kellogg 3810's printed pages as the method ("Kellogg 3810
pages"), before they were run; the workbook is a benchmark, not the method.

Each check has falsifiers: a wrong throat (s instead of s/√2), the ring's I with r² instead of r³, the record built
without the sketch, the project file dropping the trunnion. Each must make its check fail.

## Not in R5.1

- The pipe's local stress at the elbow trunnion (benchmark R01 has no stress result; WRC 537 does not apply to an elbow).
- Pointing 3D_Converters' placeholder at this result (R5.4).

## Results (first run, 2026-12-21, after the criteria above)

- T1 to T6: all 6 cases and all 63 values pass on the first run (VR-01 to VR-03 weld rings, CS and SS; elbow R01
  member; Rev A member stress and line loads). No tolerance was changed.
- T11, T12 (second CRF workbook, after the owner's choice of Kellogg 3810): both cases (5 values) and its 9 results
  through its own conventions pass on the first run. The differences are named in docs/PIPE-TRUNNION.md (X1 to X5).
  The suite now has 8 cases, 68 values.
- T7 to T10 pass. Falsifiers F1 to F5 each fail as they should.
- Not run here: lint, build, the browser test (no installed packages in this workspace). CI runs them.

## Where things are

- `src/app/trunnion/trunnion-weld.js`: the weld ring.
- `src/app/trunnion/trunnion-sketch.js`: the sketch.
- `src/app/trunnion/trunnion-suite-cases.js`, `trunnion-suite.js`: the benchmark cases and their runner, in the
  layout of 3D_Converters' validation suites (id, label, source, inputs, checks with expected, tolerance and unit).
- `src/app/trunnion/trunnion-record.js`: the record (Print record, Download record on the tab).
- `src/app/trunnion/trunnion-file.js`: the project file's trunnion section.
- `scripts/wrc-pipe-trunnion-suite-check.mjs`: T1 to T10 and the falsifiers.
