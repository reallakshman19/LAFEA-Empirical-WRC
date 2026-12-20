# Handover: where things stand and the next 5 steps

> **History, not instructions.** Kept for the record. Start from `docs/HANDOVER-PROMPT-2026-12-20.md` instead.
> #65 is merged and the shoe is in the 3D modeller since this was written. #64 and #66 are still open.

Written 2026-12-16 at 21:56. Main is at `0c6292f`, the merge of #79.

Read `docs/AGENT-HANDOVER.md` first for the standing rules. In short:
- Use a branch and PR for every change, and never push to main.
- Merge only on the owner's words, with `--match-head-commit`. Never enable auto-merge.
- FE never changes an empirical number.
- No Google Drive or Docs links, no client name, and no PDFs or shoe-workbook content in the repo.
- Keep the three CI fixes.

## 1. Where things stand

**Pipe shoe (Decision 25).** Batches 0–3 and 6 are done and merged.
- **B3c (#76):** pasting loads, allowable loads and the load factor.
- **B6a (#77):** many supports.
- **B6b (#78):** one shoe over a list of pipe sizes.
- **B6c (#79):** the printed and downloaded report.
- **Not started:** Batch 5, the shoe in the 3D modeller with an FE cross-check.

**Modeller PRs (Batch 4): reviewed, nothing merged or closed.** The four PRs are one stack:

| PR | What | CI | State |
|---|---|---|---|
| #62 | Two sample models | green | Contained in #65; conflicts with main on its own |
| #64 | Parametric modeller (1,800 lines) | green | Contained in #65; still targets #63's merged branch; adds 1 Drive link |
| #65 | One-screen modeller layout | **e2e fails** | Contains #62 and #64; needs a test fix and an update from main |
| #66 | M01–M05 local-stress modeller (9,270 lines, 200 files) | green | Draft, "No merge"; contains #65; renames two app tabs; about 60 Google links |

**Why #65's e2e fails.** Test 16 in `e2e/lafea-modeller-analysis.spec.js` hangs on CI twice in a row:
- The test is "actual extrados mechanical shell worker returns equilibrium evidence".
- It passes locally in 49 s.
- #65's new layout puts the "Run mechanical shell FE" button inside closed panels.
- #66's version of that spec opens the Mesh tab and "Advanced shell FE tools" first, and #66's CI passes.

**Trial merge of #65 into main.** It is in the worktree `D:/CodeE/_cache/wt/b4-layout`, branch `trial/b4-layout-on-main`, commit `b7551fa`. It was never pushed.
- The CI lists in `ci.yml` were resolved as a union of both sides.
- Lint (224 files), the modeller checks (73/73), the shoe checks (24/24) and the boundary check all pass.
- First load is 491 of 500 kB.

**Google links.** Main itself has 3 Google Docs links in `agents/PR59_workreport.md`.

**The machine.** C: is about 98% full, and the heavy lug and nozzle FE checks time out in the full gate but pass alone.

## 2. The next 5 steps (recommended order)

### Step 1: fix #65 and merge it (with the owner's yes)

1. On `feat/modeller-layout`, merge `origin/main`. Resolve `.github/workflows/ci.yml` exactly as in trial commit `b7551fa`:
   - **Line 23:** main's lint and check list plus #65's added scripts.
   - **Line 65:** #65's e2e block, with the `e2e/lafea-modeller*.spec.js` glob and producer checkouts, and main's shoe and loads specs appended.
2. Take #66's version of `e2e/lafea-modeller-analysis.spec.js`. Check that it uses only #65's layout, for example the Mesh tab and "Advanced shell FE tools". If it needs #66's `e2e/helpers/wrc-roundtrip.js`, bring that over or keep #65's WRC steps.
3. Remove every Google link: the 3 in `agents/PR59_workreport.md` and the 1 in `agents/PR64_workreport.md`. Replace each with "(owner's private copy)".
4. Run lint (in chunks of 150 files; the Windows command line is too long for one), `check:boundary`, `run-all-checks modeller`, `run-all-checks shoe`, the size check and the modeller e2e specs. Then push and wait for CI.
5. Merge only when the owner says so.

### Step 2: tidy the rest of the stack

- After #65 merges, close #62 and #64 with a comment that says their commits landed in #65.
- Retarget #66 to `main`.
- Remove the trial worktree:
  ```
  rmdir D:/CodeE/_cache/wt/b4-layout/node_modules
  git worktree remove --force D:/CodeE/_cache/wt/b4-layout
  git branch -D trial/b4-layout-on-main
  ```

### Step 3: decide #66's future with the owner

- **Ask first:** does the owner want the tab names "WRC 537 calculator" and "3D Model/Mesh/View Result"?
- **Remove its Google links:** about 60, in `agents/PR66_workreport.md`.
- **Update its body:** the line saying tests were "not independently executed" is out of date, because CI ran them.
- **Then split it** into small PRs, one per M-stage. Each needs its own checks and owner review.
- The one new spec that CI doesn't run, `lafea-guided-wrc-benchmarks`, needs adding to the list.

### Step 4: close the CI coverage gap

Main's CI runs only 47 of its 69 e2e spec files. The 22 that never run are the older `emp1-*`, `lafea-standalone*` and `native-*` specs, plus `lafea-1-pressure` and `lafea-b02-g3-custody`.
1. Run each locally.
2. Add the passing ones to ci.yml line 65.
3. List any failing ones for the owner: fix or retire.

### Step 5: Batch 5 of the pipe shoe (after the modeller lands)

- Put the shoe in the 3D modeller, then add an FE cross-check of the Kellogg local stress.
- Templates stay benchmarks only, and FE never changes an empirical number.
- Plan it in `docs/PIPE-SHOE-PLAN.md` and ask the owner before starting.
- **Other option:** US units for the shoe form.

## 3. Open questions for the owner

- **#65's description mentions a "decision on counting pads in WRC" left open by #64.** It isn't written down anywhere in the repo or the PR comments.
- **Free space on C:.** The heavy FE checks fail in the full gate from memory pressure, not code.
