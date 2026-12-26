# Bare pipe on a bearing: validation record, project file and sketch (roadmap R5.2)

R5.2 hands 3D_Converters' placeholder `PIPE.SHELL_INDENTATION` to this app, which has the Bare pipe tab
(`docs/BARE-PIPE.md`). As for the trunnion (R5.1, `docs/TRUNNION-RECORD.md`), it adds 3D_Converters' validation record
standard: a per-case record to print or save as PDF, the case in the project file, a validation suite of benchmark
cases as data, a sketch, and "Input required" for a blank required input.

Owner decision (2026-12-26), which replaces the one after it: shell theory is the check and the workbook's formula stands beside it
([BARE-PIPE.md](BARE-PIPE.md)); the record has them in that order.

Owner decisions (2026-12-21): built here; the CRF workbook's formula stays the check (S = 1.17·f·√R / t^1.5 against
0.67·Sh); shell theory and the shell FE stay beside it as cross-checks. The nominal size still fills R and W from the
workbook's table, with the source shown on each input, and a typed value still wins.

## Criteria, set before any run (2026-12-21)

Expected values come only from the sources named, at their printed precision; a tolerance covers that rounding, or is
the method's own criterion set before its first run, and is never widened. Misses are reported as misses.

| Id | What | Source of the expected value | Pass when |
|---|---|---|---|
| B1 | The workbook's example: f, S and 0.67·Sh (4 in, 3.05 wall, L 100, W 1.778, 1,000 N, Sh 138) | the CRF workbook "Bare Pipe - Local Loading", cached results, full precision | within 1e-9 relative |
| B2 | The pinched cylinder with end diaphragms (R 300, L 600, t 3, E 3e6, ν 0.3, two opposite unit loads): radial deflection under a load, by the shell-theory series | MacNeal and Harder (1985), reference 1.8248e-5 (Belytschko et al. 1985) | within 3 % (the criterion set before PR 96's first run) |
| B3 | Project file: a bare pipe case saved and opened is the same; absent leaves the tab alone; broken is refused in plain words | by construction | every field equal |
| B4 | A blank required input says "Input required" and names it; the pad's inputs only with a pad; nothing filled in silently | by construction | every required input |
| B5 | Sketch: the pipe, the bearing, the load, the pad only with one, each labelled with the case's value | by construction | labels equal the inputs |
| B6 | Record: inputs with their sources, the sketch, each step with its source, the verdict, the shell theory, the suite with expected, result, difference and verdict; repeatable with a fixed date | by construction | all present; two builds byte-identical |

Falsifiers: Kellogg's 1.5 put into the workbook line (S × 1.5), f on L alone (no W), the record without its sketch,
the project file dropping the section. Each must make its check fail.

## Not in R5.2

- A published worked example of a bare pipe on a support with a stress result (none opened yet), and the sources of
  0.67·Sh and the bearing width table (owner's open items from PR 96).
- Pointing 3D_Converters' placeholder at this result (R5.4).

## Results (first run, 2026-12-21, after the criteria above)

- B1: the workbook's f, S and 0.67·Sh within 1e-9. B2: the series gives 1.82593e-5 against 1.8248e-5 (+0.06 %, within
  the 3 % criterion). B3 to B6 pass; falsifiers F1 to F4 each fail as they should. No tolerance was changed.
- The suite is thin: one workbook case and one published shell case. No published worked example of a bare pipe on a
  support with a stress result has been opened yet.
- Not run here: lint, build, the browser test (no installed packages in this workspace). CI runs them.

## Where things are

- `src/app/barepipe/barepipe-sketch.js`, `barepipe-file.js`, `barepipe-suite-cases.js`, `barepipe-suite.js`,
  `barepipe-record.js`; `src/app/project/suite-judge.js` (the one pass rule, shared with the trunnion's suite).
- `scripts/wrc-bare-pipe-suite-check.mjs`: B1 to B6 and the falsifiers.
