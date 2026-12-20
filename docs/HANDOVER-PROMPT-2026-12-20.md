# Handover prompt: LAFEA + Empirical/WRC

Written 2026-12-20. `main` is at `16a993a` (the merge of #102). CI and the site update were both green on it.
This file replaces `HANDOVER-NEXT-3-STEPS.md` and `HANDOVER-NEXT-5-STEPS.md`, which describe 2026-12-18 and 2026-12-16.

**The next agent works in the cloud**, so §5 comes in two parts: the cloud, and the owner's PC. Until its draft pull request is
merged, this file is only on the branch `docs/handover-2026-12-20`, not on `main`.

- **§1** is the prompt to paste into a new session.
- **§2 to §8** are the spec it points to: what the app is, where things stand, the rules, the traps, how to prove a change.
- **Appendix A** holds the next 5 steps, each as a small spec.
- **Appendix B** holds the results of the old browser tests, needed for step 1.

No step in Appendix A is approved. Each one starts on the owner's yes.

---

## 1. The prompt

> You are continuing the LAFEA + Empirical/WRC app, in the cloud: repo `reallakshman19/LAFEA-Empirical-WRC` (public). It is a
> browser app I use for my own jobs: local stress at attachments on vessels and pipes.
>
> Read `docs/HANDOVER-PROMPT-2026-12-20.md` first, all of it. If it is not on `main`, read it from its branch:
> `git fetch origin docs/handover-2026-12-20`, then
> `git show FETCH_HEAD:docs/HANDOVER-PROMPT-2026-12-20.md`. Then read `docs/AGENT-HANDOVER.md` §3 (rules) and §8 (lessons).
> Its §4 is about my PC, not the cloud. Where the two files differ, the handover prompt is newer.
>
> Before you change anything:
> 1. `git fetch`, then check out `main` and fast-forward it. Other sessions merge to this repo too, so compare its
>    commit with the one in the handover and read whatever landed since.
> 2. Read CI on the last commit of `main`, and the list of open pull requests.
> 3. Tell me in a few lines what has changed since the handover, which step of Appendix A you propose to start, and why.
>    Then wait for my yes.
>
> Always:
> - Use a branch and a pull request for every change, cut from `main`. Never push to `main`, and put no feature work on the
>   handover branch.
> - Merge only when I say so for that pull request, with `--match-head-commit`. Never enable auto-merge.
> - Keep finite elements and empirical results apart. FE never changes an empirical number.
> - Never commit PDFs, my workbooks, anything copied from them, or a company name.
> - Write in plain language. Every question to me carries your own suggestion and a one-line reason.
> - Report honestly: what failed, what you did not run, what is judgement.

---

## 2. What the app is

Vite 7, plain JavaScript modules, Node 22, Playwright. No runtime packages on the main page. Live at
https://reallakshman19.github.io/LAFEA-Empirical-WRC/, updated on every push to `main`.

| Screen | Code | What it does | Report | In the project file |
|---|---|---|---|---|
| WRC 537 (default) | `src/app/wrc/` | Nozzles, trunnions and lugs on a cylinder, sphere or head; load cases; code check | Yes | Yes |
| Pipe shoe | `src/app/shoe/` | Kellogg local stress, weld check, standard sizes, many supports, shell FE beside it | Yes | Yes |
| Pipe trunnion | `src/app/trunnion/` | Kellogg and WRC 537, plus a shell FE that also covers β above 0.5 | **No** | **No** |
| Bare pipe | `src/app/barepipe/` | Pipe resting on a bearing: workbook check, shell theory, shell FE | **No** | **No** |
| Branch connection | `src/app/branch/` | B31.3 304.3.3 reinforcement, SIF and k, shell FE | **No** | **No** |
| Vessel skirt | `src/app/skirt/` | Temperature, growth and thermal stress at the skirt junction, axisymmetric FE | **No** | **No** |
| LAFEA | `src/app/lafea/` | Plates, Kt, and the inherited FE workbench | Yes (plate) | Yes (plate) |
| Local modeller (own page) | `modeller.html`, `src/app/modeller/` | 3D solids, WRC link, shell FE, mesh hand-off | — | Own file |

Internal units are always mm, N, N·mm and MPa. Conversion happens only at the edges.

## 3. Where things stand

**Merged on 2026-12-19 and 2026-12-20**

| PR | What |
|---|---|
| #91, #92, #93 | WRC 537: exact "worst of every direction"; maximum curves on a sphere; shear checked on its own |
| #94 | WRC 537 Appendix B: peak stress on the attachment's side of the weld fillet |
| #95 | Pipe trunnion screen |
| #97, #99, #100 | Pipe shoe decisions D2 (weld table is the standard), D3 (316L by default, or 316), D7 (plate of a stainless shoe) |
| #96, #98, #102 | Bare pipe, branch connection and vessel skirt screens |
| #101 | WRC 537: the nozzle's or trunnion's own wall, checked when it has its own allowable |

**Numbers on `main` at `16a993a`, from its CI run**
- Node checks: 490 pass, 12 known gaps, 6 skipped, 0 fail. Skipped means a tool or a private file is not on that machine.
- Browser tests: 197 pass, plus 1 advisory.
- First load: 482.79 of 500 kB. **Only 17 kB is left**, so a new screen must be lazy-loaded.
- Time: checks job 21 minutes (limit 45), browser job 13 minutes (limit 30).

**Other open pull requests:** #64 and #66, both drafts. See step 5.

**The handover branch.** `docs/handover-2026-12-20`, a draft pull request with documents only: this file and four older ones that
were never committed. Those four are history and say so at the top: `docs/HANDOVER-NEXT-3-STEPS.md`,
`docs/HANDOVER-NEXT-5-STEPS.md`, `docs/modelling-tool/MODELLER-PROTOTYPE-PLAN.md` and
`docs/modelling-tool/MODELLER-PROTOTYPE-HANDOVER.md`.

**On the owner's PC only**
- The old trial worktree `D:/CodeE/_cache/wt/b4-layout` (branch `trial/b4-layout-on-main`). It was a trial
  merge of #65, which has since been merged itself.

**Documents that are out of date**
- `docs/AGENT-HANDOVER.md` §7 stops at 2026-12-10. Its rules, machine notes and lessons still hold.
- `docs/HANDOVER.md` uses §3.3zz13 and §3.3zz14 twice, for different features. Search by title, not by number. Next free: §3.3zz18.
- The app's own status page says it was updated 2026-12-15 (`STATUS_UPDATED` in `src/app/status/status-content.js`).

## 4. Rules that are easy to break

1. **One approval covers one pull request.** "Merge when green" for one says nothing about the next.
2. **The repo is public.** These never go in: the WRC bulletin, its guide, CAESAR II or PV Elite PDFs; the owner's
   workbooks, their tables or text; a company name or logo; Google Drive links. The basis documents sit in `docs/basis/`,
   which git ignores except for its README.
3. **Not blindly the workbook** (owner, 2026-12-17). Where a workbook is technically wrong, the app does it right and
   names the difference on screen.
4. **The three CI fixes stay:** the `.gitattributes` line-ending rule for `docs/emp1/*.md`, `build:lafea` before
   `check:all`, and `env -u GITHUB_ACTIONS` in front of `check:all`.
5. **A pre-set criterion is not bent after the result is in.** A miss is recorded as a miss.
6. **Judgement is labelled as judgement**, on screen and in the report.
7. **An option that is off changes nothing.** Old files open with the same numbers. A check proves it.
8. **A check that was asked for and cannot be made must not read as a pass.** Stop the result and say why.
9. **The owner's jobs come first** (decision 24). Polish for other users waits.
10. Don't schedule or poll CI. Do other useful work, then look.

## 5. Where you work

### 5.1 In the cloud

**What is not there.** A fresh clone has none of these. Don't ask for them to be committed.

| Missing | What it means |
|---|---|
| `docs/basis/` PDFs and page images (only its README is in git) | No new reading of WRC 537, Kellogg or the code. The methods already built are described in `docs/`. Ask the owner when a step needs a page. |
| The owner's workbooks and the private benchmark file | The private shoe checks report SKIPPED. That is expected, not a failure and not a pass. |
| The notes this agent kept between sessions | What matters from them is in §4 and §5.3. |
| Logs and probe scripts under `D:\CodeE\_cache\` | Any path starting `D:` in any document is on the owner's PC. |

**Setting up**, as CI does it on Ubuntu with Node 22:

```bash
npm ci
npx playwright install --with-deps chromium
```

- Lint, build and check commands: as in §6. `npm run lint` covers more than CI does, so lint CI's own list.
- The whole set: `npm run build && npm run build:lafea && env -u GITHUB_ACTIONS npm run check:all`. `build:lafea` must come first. CI
  took 21 minutes for its whole checks job. Run it in the background.
- If Chromium can't be installed, say the browser tests were not run here and rely on CI for them. Never report them as passed.
- Files have Unix line endings there. Don't convert any, and leave `docs/emp1/*.md` with the Windows endings git gives them.
- Push as the session is signed in. The credential setting in §5.2 is for the PC.
- The session can end at any time. Commit and push to your branch often, and keep what is done and what is next in the pull request text.

**Which steps fit.** Steps 1, 2 and 3: all of them. Step 4: no, unless the owner supplies the pages privately. Step 5: yes, except
removing the old worktree, which is on the PC.

### 5.2 On the owner's PC

- Caches, browser data, temp files and logs go in `D:\CodeE\_cache\`, logs in its `logs` folder. C: has 13 GB free.
- Most files have Windows line endings on disk. Edit with a tool that keeps them.
- Push: `git -c credential.https://github.com/.username=reallakshman19 push`.
- Browser tests need `PLAYWRIGHT_BROWSERS_PATH=D:/CodeE/_cache/ms-playwright` and a free port, for example
  `PLAYWRIGHT_SERVER_PORT=5193`. Port 5180 belongs to another project. Use 5191 to 5199.
- Many dev servers from other projects run here. Stop only what you started.
- `npm run` has failed in some shells on this PC. Calling `npx` and `node` directly works.
- Run the heavy checks one after another. Side by side, the FE checks run out of memory or time and fail falsely.

### 5.3 Working with the owner

- They often follow from another device. Each closing message must stand on its own, start with the result, and end with one question
  and its choices, with your pick and a one-line reason.
- They answer in a few words. "Merge when green" means: merge this pull request once its checks pass, on the commit you tested.
- When they say a thing "is configurable", they mean: make it a choice, with a sensible default.

## 6. How to prove a change

Run these in order, in the background, with the output in a log file. WRC and shoe together take about 25 minutes on the PC.
The same commands work in the cloud.

```powershell
node scripts/run-all-checks.mjs wrc-
```
```powershell
node scripts/run-all-checks.mjs shoe
```
```powershell
node scripts/run-all-checks.mjs project
```
```powershell
npm run check:boundary
```
```powershell
npx vite build
```
```powershell
node scripts/bundle-size-check.mjs
```
```powershell
npx playwright test wrc project --workers=1 --reporter=line
```

- **Lint:** CI lints the file list on line 23 of `.github/workflows/ci.yml`. A new script must be added there. The list is
  too long for one Windows command, so lint it in blocks of 150 files.
- **Browser tests in CI:** line 65 of the same file. A new spec must be added there, or it never runs.
- **Names:** `check:all` picks up scripts by name (`wrc-…-check.mjs`, `…-falsifiers.mjs`). Another name is silently skipped.
- **Every new calculation gets three things:** a check against an independent calculation (not the same formula again);
  falsifiers that break the code in memory and must each make the check fail (`scripts/lib/falsify.mjs`); a browser test.
- **A falsifier's search text must occur exactly once in its file.** Editing source can make an older falsifier stale.

A recent example to copy: `src/app/wrc/wrc-nozzle-wall.js`, `scripts/wrc-nozzle-wall-check.mjs`,
`scripts/wrc-nozzle-wall-falsifiers.mjs`, `e2e/wrc-nozzle-wall.spec.js` (#101).

## 7. Steps of every change

1. Branch from a fresh `origin/main`.
2. Write the calculation as pure functions in their own module, then the screen, then the report.
3. Write the check, the falsifiers and the browser test. Add them to `ci.yml`.
4. Add a section to `docs/HANDOVER.md` with the next free number: what it does, what is judgement, what is left out, the proof.
5. Run §6. Say in the pull request what was run and what was not.
6. Commit with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. End the pull request with
   `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
7. Ask the owner to merge. After the merge, update local `main`.

Other sessions also edit `ci.yml`, `docs/HANDOVER.md` and `src/app/main.js`, so expect conflicts there. Keep both sides.

## 8. Waiting on the owner

| Wanted | Unblocks |
|---|---|
| ASME B31.3-2014 Table A-1, the A312 TP316L and TP316 lines, and the ASME II-D pages for A240, A283 Gr.C and A387 Gr.11 | Step 4 |
| The shoe drawing for NPS 24 | Step 4: the weld table there looks like a slip (a small shoe with large-pipe loads) |
| 1.5·S for bending in the nozzle's own wall, as a choice? Today it is held to S, the strict side | A small change to #101 |
| Vessel skirt: keep 3·S, or use S_PS (the larger of 3·S and 2·Sy)? | `docs/SKIRT.md` §8 |
| The 3 lug cases and 3 sphere cases, run in a licensed program | `docs/LUG-BENCHMARK-REQUEST.md`, `docs/SPHERE-BENCHMARK-REQUEST.md` |

---

# Appendix A. The next 5 steps

The order is a recommendation. Steps 1, 2, 3 and 5 can start on the owner's yes. Step 4 waits for code pages.

| # | Step | Why now | Blocked by | Size |
|---|---|---|---|---|
| 1 | Settle the 18 browser test files CI never runs | 8 of their tests fail today and nobody would know | — | 1 PR |
| 2 | Report and project file for the four new screens | Their results can't be kept or handed over | — | 2 PRs |
| 3 | Load cases and pasted loads for the pipe trunnion | One load set at a time is slow on a real job | Easier after 2 | 1 PR |
| 4 | Check the shoe allowables against the code | They came from a workbook, not from the code | Code pages | 1 PR |
| 5 | Close #64, decide #66 | Both have been open since 2026-12-11 | Owner's decision | Small, then open |

## Step 1. Settle the 18 browser test files CI never runs

**Goal.** Every browser test file either runs in CI and passes, or is retired with the owner's yes.

**Known.** All 18 were run on this PC at `16a993a`, unchanged: 32 of 40 tests pass, in 2.6 minutes. 13 files are clean.
8 tests fail, in 5 files. Appendix B lists them with what each one found.

**Work**
1. Add the 13 clean files to line 65 of `ci.yml`.
2. Take the 8 failures one by one. Decide first whether the test or the app is wrong, and write the reason down.
   - **Likely old wording or layout:** failures 1, 2, 3, 5 and 8 look for a label, step or digit count the app no longer shows.
     `72.67` against `72.67281564` is one; the full value is still in the table below it. Confirm against the app's intent.
   - **Could be real, look here first:** failure 6 (after three solves the result is not marked ready), failure 7
     (conflicting mesh evidence is not rejected) and failure 4 (supports and loads are not drawn on the mesh).
3. Fix the test where the app is right. Where the app is wrong, stop and tell the owner before touching `src/workspace`,
   `src/core` or `src/lafea-app`: that is inherited code, changed only for a recorded reason.
4. Give the owner a list of any file worth retiring, with the reason. Don't delete one without a yes.

**Out of scope.** New tests; changes to the inherited workbench beyond a proven fault.

**Done when**
- Every `e2e/*.spec.js` is in a CI job or on a retired list the owner approved.
- A small check compares `e2e/` with the workflow files and fails when a spec is in neither, so the gap can't come back.
  It must understand the `e2e/lafea-modeller*.spec.js` pattern. Give it a falsifier.
- CI's browser job stays under its 30 minutes. It took 13 on `main`.

**Ask the owner.** Whether to retire any test that only guards the old EMP.1 release wording. Suggestion: keep them all,
because they run in under 3 minutes.

## Step 2. Report and project file for the four new screens

**Goal.** Pipe trunnion, bare pipe, branch connection and vessel skirt each print and download a report, and a saved project
holds them.

**Known**
- None of the four has a report button. Each saves only to this browser, so clearing it loses the case.
- `src/app/project/project-file.js` knows `wrc`, `lafea` and `shoe`. The project report has the WRC and plate parts only;
  the pipe shoe is not in it.
- The shoe is the pattern: `src/app/shoe/shoe-report.js`, with `reportDocument`, `REPORT_STYLE`, `generatedLine` and
  `limitationsHtml` from `src/app/wrc/wrc-report.js`.

**Work, first pull request: reports**
1. One report builder per screen, pure, in its own module: `trunnion-report.js`, `barepipe-report.js`, `branch-report.js`,
   `skirt-report.js`. Put what they share in one small helper.
2. Contents, in this order: title block; inputs with the source of each value; sketch if the screen has one; hand check with its
   formula names, limit, ratio and PASS or FAIL; FE in its own section; limits; what is judgement.
3. FE appears only when it was run on the present inputs. Otherwise the report says it was not run.
4. "Print report" and "Download report" buttons, worded as on the pipe shoe.

**Work, second pull request: the project file**
1. Add one optional section per screen. A project saved before this must open and leave those screens alone.
2. Keep the four case modules out of the first load. Only 17 kB is left, and they bring their engines with them. Store
   each section as plain data with a schema name, and let the screen's own code check it when it loads.
3. Trap: `getCase()` of these screens returns `null` until the tab has been opened. Read the browser's saved case then, as
   `storedShoeCase()` does, or saving a project would drop it silently.
4. Update the text that says what opening a project replaces (`OPEN_CONFIRM_TEXT`) and the note in the Project menu.

**Out of scope.** Several load cases (step 3); CSV; US units; one combined report for every screen.

**Done when**
- Each report's numbers equal the screen's, checked through the same calculation, for the default case and one failing case.
- With and without an FE run, the hand-check part of each report is byte for byte the same.
- Save, clear the browser, open: all four cases come back the same. An older project file still opens.
- A damaged section gives a plain message and changes nothing on the page.
- First load stays under 500 kB.

**Ask the owner.** Should a screen that was never opened be left out of the project file? Suggestion: yes, so a project
holds only what was used.

## Step 3. Load cases and pasted loads for the pipe trunnion

**Goal.** Check one trunnion for many load cases at once, pasted from a stress program.

**Known**
- The case holds one `loads` object: FA, FL, FC, ML, MC, MT (`src/app/trunnion/trunnion-case.js`, case version 1).
- Two table readers exist: `parseShoeLoads` and `planShoePaste` in `src/app/shoe/shoe-loads.js`, and `parseLoadsTable` in
  `src/app/wrc/loads-paste.js`. Start from the shoe's: it already turns global forces into forces along and around a pipe.
  It reads forces only, and the trunnion needs the moments too.
- `docs/PIPE-TRUNNION.md` lists load cases and a load table under "Not done yet".

**Work**
1. Make it case version 2: a list of named load cases. A version 1 file opens as one case with the same results.
2. Run the hand checks for each case. Show a table with the worst case marked, and the detail of the selected one.
3. Paste a table. Nothing is written until the whole table reads cleanly.
4. Give each case a kind, with the names the pipe shoe already uses (`CASE_KINDS` in `src/app/shoe/shoe-case.js`: sustained,
   thermal, occasional, hydrotest, blast, other). Each limit must have a stated source.
5. Keep the FE for the selected case. Its six unit loads are solved once, so other cases can be combined from them; check
   that this is exact before using it.
6. Carry the cases into the report and the project file of step 2.

**Out of scope.** Many trunnions at once; the same for the other three screens.

**Done when**
- Each case in a list gives exactly what it gives alone.
- The worst case is the true maximum of them, with a falsifier that takes the first one.
- A table with one bad row changes nothing and names the row.
- A version 1 case opens with unchanged numbers.

**Ask the owner.** Which limits for the kinds other than sustained. The screen has one factor today, 1.5 × Sh, from the
owner's workbook. Suggestion: reuse the pipe shoe's load-case kinds and limits, because the method is the same.

## Step 4. Check the shoe allowables against the code

**Goal.** Every allowable the pipe shoe looks up is traced to a code table, or marked as not traced.

**Blocked** until the owner supplies the pages (§8). They are copyright and can't go in the repo, so this step fits the PC better
than the cloud. Don't use values from the web or from memory.

**Known**
- The values are in `src/app/shoe/shoe-db.js`. They came from the workbook, which names ASME B31.3-2014 Table A-1 and ASME II-D.
- 316L has only two values on file, at 200 and 400 °C. Elsewhere the app uses the next hotter one, which is the safe side.
- The 316 row drops at 850 °F and rises again at 900 °F, which no allowable does. The app stops at 427 °C.

**Work**
1. Read the code rows from the pages, twice and independently, and compare the two readings.
2. Compare with the file, value by value. Record each difference and which way it errs.
3. Add the full 316L row, so the rule of the next hotter value is needed only where the row has no value.
4. Correct wrong values. List every standard size whose verdict changes, before asking for the merge.
5. Compare NPS 24 of the weld table with the drawing. Say on screen what is found.

**Out of scope.** Other editions of the code; the duplex and nickel-alloy grades, unless their pages are supplied.

**Done when**
- Each value carries its source table, edition and row, in the file and in the report's source line.
- A check confirms that no allowable rises with temperature within a row.
- The change in verdicts is shown as a table in the pull request: size, old ratio, new ratio.
- The pages are not in the repo, and the confidentiality check passes.

**Ask the owner.** Which edition governs their jobs, if it is not 2014. Suggestion: keep 2014, because the workbook uses it.

## Step 5. Close #64 and decide #66

**Goal.** No draft is left open without a decision.

**Known, checked against `16a993a`**
- **#64** (parametric modeller): every one of its 16 commits is already in `main`. Closing it loses nothing.
- **#66** (local stress modeller, M01 to M05): 96 commits are not in `main`, 200 files, about 9,300 lines added. It conflicts with
  `main` in 7 files: `ci.yml`, `modeller.html`, `src/app/main.js`, and `assembly-editor.js`, `assembly-recipes.js`,
  `modeller.css` and `panel.js` of the modeller. It also renames tabs.

**Work**
1. With the owner's yes, close #64 with a comment saying its commits are in `main`.
2. For #66, list what it adds that `main` still lacks, in plain words, one line each. Mark which lines help the owner's
   own jobs. Much of the modeller has moved on since it was written.
3. Give the owner three choices: take chosen parts in small pull requests; close it and keep the branch; or finish it whole.
4. If parts are taken: one pull request per part, each with its own checks. Never merge #66 as one piece.
5. On the owner's PC only, remove the old worktree: first its `node_modules` link with `rmdir` (so the real folder isn't deleted through it), then
   `git worktree remove --force`, then the branch. Look for uncommitted files first.
6. Bring `docs/AGENT-HANDOVER.md` §7 and the status page up to date in the same small pull request.

**Out of scope.** New modeller features.

**Done when** #64 is closed and #66 has the owner's decision written down. The old worktree can follow from the PC.

**Suggestion for #66.** Take chosen parts and then close it. At 200 files it can't be reviewed properly, and it would undo
newer work in the files that conflict.

## After these five

Both are in the order the owner accepted in decision 24:
- **L3 for WRC 537:** "Open in modeller" for an attachment WRC 537 can't cover. It exists for the pipe shoe only. Do it after
  step 5, since #66 changes the same modeller files.
- **FE stress categories at the junction**, with a mesh-convergence study.

---

# Appendix B. The 18 old browser test files

Run 2026-12-20 on this PC at `16a993a`, one worker, port 5193, nothing changed. 32 pass, 8 fail. The log stayed
on the PC. Each failure was seen once; none was repeated or fixed.

**Clean, 13 files**
- `emp1-analytical-layout`, `emp1-benchmark-evidence`, `emp1-governing-result-headline`, `emp1-issue1743-ui-remediation`,
  `emp1-out-of-domain-refusal`, `emp1-presentation-coherence`, `emp1-professional-release`,
  `emp1-professional-walkthrough-evidence`, `emp1-professional-workflow`, `emp1-qualification-sample-orchestration`,
  `emp1-section-check-advances`, `emp1-stress-units-presentation`
- `lafea-1-pressure-radius-recovery`

**Failing, 8 tests in 5 files**

| # | File and line | What it expects | What it found |
|---|---|---|---|
| 1 | `emp1-workbench-authority` :24 | A button starting "7 Review & Evidence" | No such button; timed out after 30 s |
| 2 | `emp1-workbench-authority` :117 | Step C can be opened | No element for step C |
| 3 | `emp1-workbench-authority` :132 | Governing stress shown as 72.67281564 | Shown as 72.67; the full value is in a second table |
| 4 | `lafea-b02-g3-custody` :6 | Supports and loads drawn on the mesh | The drawing layer is not there |
| 5 | `lafea-standalone-failures` :93 | Button "Advance to numerical preflight" | Button reads "Check solve readiness" |
| 6 | `lafea-standalone-golden-journey` :4 | After three solves the result is ready | Solved and qualified, but not marked ready |
| 7 | `lafea-standalone-golden-journey` :82 | Conflicting mesh evidence is refused | It is not refused |
| 8 | `lafea-standalone` :5 | 6 stages on the standalone page | 4 stages |

To run them again (on the PC, set the two variables of §5.2 first):

```bash
npx playwright test e2e/emp1-*.spec.js e2e/lafea-1-*.spec.js e2e/lafea-b02-*.spec.js e2e/lafea-standalone*.spec.js --workers=1 --reporter=list
```
