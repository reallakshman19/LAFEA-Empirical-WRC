# Agent handover: LAFEA + Empirical/WRC

**Start here.** Written 2026-11-30, when `main` was at `efef473` (PR #33 merged), CI was green and the site
deployed. This file is the current entry point for any agent picking the work up. It says what the app is, how it is
built, the rules, how to verify a change, where things stand and what comes next.

Then read, as needed:

| File | What it holds |
|---|---|
| [PLAN-NEXT-3-PHASES.md](PLAN-NEXT-3-PHASES.md) | The next three coding phases, step by step, with "done when" for each. **Proposed: each phase starts only on the owner's yes.** |
| [HANDOVER.md](HANDOVER.md) §3 | Component notes, one section per piece of work (§3.1 calculator … §3.3p direct solver). Current. Its §1, §2, §4–§7 describe 2026-11-26 and are history. |
| [NEXT-PHASE-PLAN.md](NEXT-PHASE-PLAN.md) | The owner's direction, the roadmap, and **every decision made so far (1–12)** with dates. |
| [AUDIT-AND-ROADMAP.md](AUDIT-AND-ROADMAP.md) | The original audit, then a dated progress entry for every step, with its checks. |
| [01_WRC537_METHOD_DEFINITION.md](01_WRC537_METHOD_DEFINITION.md) | The WRC 537 method as implemented (inherited spec). |
| [LUG-BENCHMARK-REQUEST.md](LUG-BENCHMARK-REQUEST.md) | The 3 lug cases the owner is asked to run in a licensed program (PL-02). |
| `src/app/status/status-content.js` | The in-app "Status & roadmap" page: known issues (KI-xx), planned items (PL-xx), roadmap stages, open decisions. Every fact on it is checked against its source by `scripts/wrc-app-status-content-check.mjs`. |

---

## 1. What the app is

A browser app for **local stress at attachments on pressure vessels**, for a mechanical engineer. It has two
independent engines:

- **Empirical (WRC 537):** the published curve method for local stress from nozzle, trunnion and lug loads on a
  cylindrical shell. Fast and closed-form. This is the default tab, and the product's core.
- **LAFEA (local finite elements):** an FE workbench extracted from the owner's larger project. It is used for a
  plate form (plates, plates with a hole, Kt) and for a **shell-FE cross-check** of a single WRC attachment.

Where it is going (owner, 2026-11-26): *a mini empirical solver.* You draw the vessel, place attachments, enter
loads, and the empirical methods solve the local stresses like an FE app would, without a mesh. FE stays available
to check the empirical answer or to go beyond it. See the roadmap stages A–D in `status-content.js` (`ROADMAP`).

- **Repo:** https://github.com/reallakshman19/LAFEA-Empirical-WRC (**public**)
- **Live app:** https://reallakshman19.github.io/LAFEA-Empirical-WRC/ (deployed by `pages.yml` on every push to `main`)
- **Stack:** Vite 7, vanilla JS ES modules, `base: './'`, **no runtime npm dependencies**. Node 22. Playwright for e2e.
- **Upstream:** extracted from [reallakshman19/Advanced_Analysis](https://github.com/reallakshman19/Advanced_Analysis)
  at `11eca8e40` (490 modules under `src/core`, `src/workspace`, `src/lafea-app`).

### 1.1 Tabs

| Tab | Entry | What works |
|---|---|---|
| **Empirical / WRC** (default) | `src/app/wrc/wrc-panel.js` | The canvas: one cylindrical shell with up to 20 attachments (round nozzles and trunnions, rectangular lugs), drawn in side view, end section, unrolled view and 3-D. A WRC 537 calculation per attachment: up to 20 load cases, pads, pressure, Kn/Kb, code check. Loads can be in local WRC axes or global (CAESAR II) axes. Warnings on the layout, the method per attachment, an estimated stress map with a probe, a per-attachment report and a whole-vessel report. A shell-FE cross-check per attachment, on request. SI or US units. An "advanced" sub-tab with the inherited EMP.1 workflow. |
| **LAFEA** | `src/app/lafea/lafea-view.js` | The worked cantilever example, and the plate form (plane stress, a rectangle with an optional central hole, convergence study, Kt). The inherited workbench, lazy-loaded. |
| **Status & roadmap** | `src/app/status/status-panel.js` | Known issues, plans, roadmap and decisions, from `status-content.js`. |

---

## 2. Repository map

**New code written for this app** (everything else is extracted upstream code; change it only for a recorded reason):

| Path | Role |
|---|---|
| `src/app/main.js`, `app.css`, `theme.css`, `ui-tabs.js` | App shell, tabs, theme (`--ui-*` variables; panels map their own names onto these). |
| `src/app/wrc/wrc-calc.js` | **The WRC 537 calculation.** `calculateWrc537` (one location), `calculateWrcAttachment` (adds pad locations), `calculateWrc537Cases` (load cases, envelope, governing), `classifyGamma`, `buildCodeCheck`, `wrcFeReference`, `DEFAULT_CASE`, `WRC_COORDINATES`, `EXAMPLE_CASES`, `WRC_GAMMA_GRID`. Pure functions; no DOM. |
| `src/app/wrc/wrc537-rectangular.js` | WRC 537 Tables 6–8 and the rectangular-attachment term factors (lugs). |
| `src/app/wrc/wrc-panel.js` | The whole WRC UI: form, load-case tabs, vessel table, canvas controls, FE section, save/open, `sync()`. The biggest file (76 kB). |
| `src/app/wrc/wrc-units.js` | SI ⇄ US conversion. **Internal units are always mm, N, N·mm and MPa**; only display converts. |
| `src/app/wrc/wrc-report.js` | The per-attachment HTML report (`attachmentReportParts`, `reportDocument`, `REPORT_STYLE`). |
| `src/app/wrc/vessel-model.js` | The vessel model: shell keys, attachments, `caseFor(vessel, i)`, `normalizeCase`, `EXAMPLE_VESSELS`. |
| `src/app/wrc/vessel-sketch.js`, `vessel-unrolled.js`, `canvas-snap.js` | Side view and end section; the unrolled shell (drag, keyboard, snapping). |
| `src/app/wrc/vessel-3d.js`, `software-3d.js` | The 3-D preview: a software renderer with no WebGL dependency, lazy-loaded. |
| `src/app/wrc/vessel-checks.js` | A4 warnings: `checkVessel`, `vesselChecks(cases, batches)` (refusals, spacing < 2.5·√(Rm·T)), `vesselMessages`. |
| `src/app/wrc/vessel-axes.js` | A5 global axes ⇄ WRC loads per attachment angle (`frameAt`, `toWrcLoads`, `toGlobalLoads`). |
| `src/app/wrc/vessel-methods.js` | B2 method per attachment: WRC_ROUND, WRC_RECT, FE_ONLY, NOT_CALCULATED, with the reason. |
| `src/app/wrc/vessel-stressmap.js` | B3/B4: the estimated stress map, `probeAt`, overlaps, legend. **Labelled as the app's estimate, not WRC 537.** |
| `src/app/wrc/vessel-report.js` | B1 whole-vessel report. |
| `src/app/wrc/fe-contour.js` | Draws the FE stress-intensity contour around one attachment. |
| `src/app/wrc/vessel-fe-map.js` | Phase 7.2: the FE field on the unrolled shell: the envelope per attachment (`feFields`), the shared scale (`sharedScaleMax`, `feBand`), the drawing (`feMapPaths`), the probe (`feProbeAt`), legend and caption. Pure. |
| `src/app/wrc/vessel-fe-report.js` | Phase 7.3: the FE comparison for every attachment as a report chapter (`vesselFeChapterHtml`), with the model's limits (`FE_MODEL_LIMITS`, KI-10). Used by the vessel report and the project report's Part B. Pure. |
| `src/app/wrc/vessel-fe.js` | Phase 7.1: FE for every attachment: the runs (`vesselFeRuns`), the cache key (`feRunKey`), the queue with cancel (`createFeQueue`), FE / WRC (`feComparison`). Pure; the panel supplies the worker. |
| `src/app/lafea/nozzle-shell.js` | **The nozzle shell-FE model** (`buildNozzleShellSource`, `solveNozzleShell`, `crossCheckWrc537`, `wrcLoadsToShell`, `NOZZLE_FE_DEFAULTS`). |
| `src/app/lafea/lug-shell.js` | The same for a rectangular footprint (lugs). |
| `src/app/lafea/nozzle-worker.js` | Web Worker that runs the FE off the main thread; picks nozzle or lug by `geometry.rectangular`. |
| `src/app/lafea/lafea-plate.js`, `lafea-example.js`, `lafea-view.js`, `tech-details.js` | Plate form, cantilever example, LAFEA tab, "Technical details" toggle. |
| `src/app/project/*` | Phase 6: the project file (`project-file.js`, pure), the Project menu (`project-actions.js`), the combined report and the CSV export (loaded on first use), and the plate's storage (`plate-store.js`). |
| `src/app/status/*` | Status page data and panel. |
| `scripts/*-check.mjs` (those starting `wrc-`, and the `lafea-` ones listed in `ci.yml`'s lint step) | This app's checks. |
| `e2e/wrc-*.spec.js`, `e2e/lafea-example|plate|workbench-ui.spec.js`, `e2e/app-*.spec.js` | This app's browser tests (all in CI's e2e job). |

**Upstream code changed here, with reasons recorded:**
- `src/core/lafea-linear-solve/`: `pcg.js` (optional `preconditioner`, `refinement`, `stagnationLimit`; the default
  path is unchanged), `incomplete-cholesky.js` (new), `envelope-cholesky.js` (new).
- `src/core/local-shell/calculate.js`, `solver.js`: the execution option `{ preconditioner: 'IC0' }`.
- `src/core/local-continuum/solver.js`: the direct fallback when PCG does not converge.
- `src/core/lafea-meshing/constrained-delaunay*`: mesher speed fixes (PL-03 / 5.3).
- `validation/bucket-01/12-cantilever-oracle.json`: L4 `solverMethod` only (PL-08 step 2).

### 2.1 Solve paths (what runs when)

| Engine | System size | Solver |
|---|---|---|
| Continuum (plate form, cantilever, workbench) | ≤ 1,536 DOF | Dense Cholesky + 3 refinement steps (compensated residuals) |
| | > 1,536 DOF | Jacobi PCG (`stagnationLimit: 2000`). If it fails to converge → RCM envelope Cholesky (≤ 3e7 entries) + refinement. Systems PCG solves keep their exact PCG result and evidence. |
| Shell (nozzle and lug cross-check) | sparse | Jacobi PCG by default. **The nozzle model asks for IC(0) PCG with `refinement: 1000`** (`NOZZLE_FE_DEFAULTS.preconditioner = 'IC0'`, `'JACOBI'` to opt out). |

### 2.2 Saved data

- Files: `*.wrc.json` (a single-attachment case, older format; still opens) and `*.vessel.json` (the canvas
  model: shell + attachments + load cases). **The vessel file is empirical only** (decision 8): LAFEA does not read it.
- `*.lafea-project.json` (Phase 6): both tabs' inputs in separate sections, `wrc` (a vessel file's content) and `lafea` (the plate inputs); each tab reads only its own (decision 13). See HANDOVER §3.3q.
- localStorage: `lafea-emp-app/active-view`, `lafea-emp-app/empirical-subview`, `lafea-emp-app/wrc-vessel` (the canvas), `lafea-emp-app/wrc-case` (pre-canvas fallback), `lafea-emp-app/lafea-plate`, `lafea-emp-app/wrc-help`. Per tab, per browser (KI-18).

---

## 3. Rules from the owner (follow every time)

**Workflow**
1. **Branch and PR for every change.** Never push to `main`.
2. **Merging is per PR, on the owner's words**, e.g. "Yes, merge when green". Approval for one PR is not approval
   for the next. **Never enable auto-merge.** Merge with `gh pr merge N --merge`, then
   `git checkout main` and `git pull --ff-only`.
3. **Ask before starting each phase or feature.** A plan in a doc is a proposal until the owner says yes.
4. **Commit messages end with** `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
   **PR descriptions end with** `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
5. **The owner follows over Remote Control:** each closing message must stand on its own. Say what was done,
   what failed or was not verified, and end with the one question and its choices.
6. **Plain language** in the UI and docs: say what a thing does, not internal codes. Internal codes stay behind
   "Technical details".

**Engineering**
7. **Keep FE and empirical apart** (owner, 2026-11-28: "do not mix up FE and empirical"). The empirical solver
   never depends on FE at run time. A **one-time** FE run to build data, or to derive an approximation for the
   empirical side, is allowed; PL-07's γ sweep is the example. Keep them as separate tracks in plans, and never
   justify one by the other.
8. **Honest reporting:** a pre-set criterion is not bent after the result is in. PL-07's 10% criterion was missed
   at two points and reported as missed. Say "estimate" when something is the app's estimate (the stress map).
9. **WRC 537 is the authority** for what it covers. The app's own rules (spacing 2.5·√(Rm·T), pad two-location
   practice, interpolated γ) are labelled as the app's.

**Repo safety**
10. **The repo is public.** Never put the client project's name in a committed file, not even inside a search
    pattern. The name is deliberately not written anywhere in this repo: ask the owner for it. Before each commit,
    and **after `git add`** (`git grep` searches tracked files only), run `git grep -n -i -E "<the name's words>"`
    over the tracked files. It must find nothing; exit code 1 is success.
11. **Never commit the WRC bulletin or CAESAR/PV Elite PDFs.** `docs/emp1/*.pdf` and `validation/**/*.pdf` are
    git-ignored on purpose. Never commit the PV Elite PDF in `validation/emp1`.
12. **Do not undo the three CI fixes** (HANDOVER §3.4):
    - `.gitattributes` `docs/emp1/*.md text eol=crlf`: EMP1 oracles hash the CRLF bytes;
    - `build:lafea` before `check:all`: one artifact check needs it;
    - `env -u GITHUB_ACTIONS` in front of `check:all`: one upstream check switches on a release gate under Actions.

---

## 4. Machine and tooling notes (the owner's Windows machine)

- Checkout: `D:\CodeD\lafea`. Windows 11, PowerShell 5.1, Node 22. (The path in the header of HANDOVER.md is out of date.)
- **Push** with `git -c credential.https://github.com/.username=reallakshman19 push`. The global git credential
  username differs; don't change the global config. `gh` is logged in as the repo owner.
- **npm cache:** the global cache points at a missing drive. Set `$env:npm_config_cache` to a scratch folder
  before `npm ci` if npm complains.
- **Commit messages and PR bodies:** write them to a file (UTF-8 **without** BOM), then `git commit -F file` and
  `gh pr create --body-file file`. PowerShell here-strings break on `${`, and `Set-Content -Encoding utf8`
  writes a BOM.
- **PowerShell traps:** `R` is an alias for Invoke-History; quote comma lists (`--json 'state,mergeCommit'`);
  there are no `&&` or `||` chains in 5.1.
- **python3:** not on PATH, so the 2 B01 route checks show as SKIPPED locally. CI has python3.
- **Playwright:** no bundled Chromium. Set `$env:PLAYWRIGHT_BROWSER_CHANNEL='chrome'` and
  `$env:PLAYWRIGHT_SERVER_PORT='5199'`, because another project's dev server may hold 5173 and would be silently
  reused. Use `--workers=2`, and **run `e2e/lafea-plate.spec.js` alone**: it takes about a minute and can time
  out under load.
- **Long jobs:** run `npm run check:all` (about 25 minutes locally) in the background with output to a log file.
  Don't run heavy FE or e2e at the same time, or timings and timeouts suffer.
- **Agent sandbox:** deleting files under `validation/` may be blocked. Write a new versioned file (as PL-07 did
  with `gamma-sweep-v2.json`) and keep the old one as history.
- Hooks on this machine about another project ("TopoFix Oracle", `D:\CodeD\oracle`) are unrelated to this repo.
  Don't act on them here.
- Dev server for the in-app preview: `lafea-dev` on port 5233, from `.claude/launch.json` (local and git-ignored; it runs `npx vite --port 5233 --strictPort`).

---

## 5. How to verify a change

| What | Command | Expect (2026-11-30) |
|---|---|---|
| All node checks | `npm run check:all` | **324 pass** locally (326 in CI), 0 fail, **12 KNOWN** (9 real gaps, 2 slow, 1 helper), 2 SKIPPED locally (python3). |
| One check | `node scripts/<name>.mjs`, or `node scripts/run-all-checks.mjs <substring>` | — |
| WRC only | `npm run check:wrc` | pass: γ = 5 hand calc exact (Au = 72.67 MPa); CAESAR II γ 48 within 2.0%; PV Elite WRC 297 reference |
| Lint | `npx eslint <files>` (CI lints the list in `ci.yml`) | clean |
| Isolation | `npm run check:boundary` | pass |
| Build | `npm run build`, `npm run build:lafea` | pass |
| First-load size | `npm run check:bundle-size` after `build` | about 262.2 kB (limit 500 kB) |
| App e2e | the spec list in `ci.yml`'s e2e job (45 tests) | all pass |
| FE checks (in `check:all`) | `wrc-nozzle-fe-check`, `wrc-nozzle-fe-shear-check`, `wrc-lug-fe-check`, `wrc-lug-fe-route-check` | pass, 1–5 min each |

- **`check:all`** runs every `scripts/*{-check,-self-test,-source-guard,-falsifiers,-handcalc,-refreeze}.mjs`
  whose name contains `lafea`, `emp1` or `wrc`, minus those in `scripts/known-upstream-failures.json` (each with a
  plain reason). So **a new check must be named to match**, or it won't run.
- **CI** (`ci.yml`): the checks job runs lint → `check:boundary` → `build` → `build:lafea` →
  `env -u GITHUB_ACTIONS npm run check:all`, about 10 min. The e2e job runs the app specs on Chromium, about 2 min.

### 5.1 Recipe for a typical step

1. `git checkout main; git pull --ff-only; git checkout -b feat/<step>`.
2. Write the code. Keep calculation code pure (no DOM) and in its own module, like `vessel-methods.js`.
3. **Add a node check** `scripts/wrc-<step>-check.mjs` (or `lafea-…`) that asserts the behaviour, including the
   refusals. Add an **e2e spec** `e2e/wrc-<step>.spec.js` if there is UI.
4. Add both to `ci.yml`: the lint file list, and the e2e list.
5. **Status page:** update `src/app/status/status-content.js` (`STATUS_TODAY`, `KNOWN_ISSUES`,
   `PLANNED_IMPROVEMENTS`, `DECISIONS_MADE`, `OPEN_DECISIONS`, `STATUS_UPDATED`), and add assertions for the new
   facts to `scripts/wrc-app-status-content-check.mjs`. The page must never claim more than the checks show.
6. **Docs:**
   - README: the feature bullet, and the "Tests" section's counts and date;
   - HANDOVER.md: a new §3.3x component note;
   - NEXT-PHASE-PLAN.md: the step's state, and any decision with its date;
   - AUDIT-AND-ROADMAP.md: a dated progress entry, with its checks.
7. Run the client-name grep, lint, `check:all` (in the background), the affected e2e specs, and `check:bundle-size`
   if the UI grew.
8. Commit (with the trailer), push (with the credential override), and open the PR (with the footer). State what
   was measured and anything not verified.
9. **Stop and ask the owner** to merge.

---

## 6. Invariants: things that must stay true

- **Frozen results:** many inherited checks hash solver evidence and results. The Jacobi PCG default path, and
  its evidence keys, must not change (`scripts/lafea-pl08-ic0-pcg-check.mjs` pins the keys). New solver behaviour
  is opt-in, or a fallback only where the old path failed.
- **Inherited oracles** are edited only for a recorded reason (so far, one field in the cantilever oracle).
- **WRC sign conventions:** WRC Figure 2 axes. The FE mapping is `wrcLoadsToShell` (P and ML change sign; see the
  comment there). Global ⇄ WRC: P = F·n, Vc = −F·c, Vl = F·L, Mc = −M·L, Ml = −M·c, Mt = −M·n, with n the attachment
  direction, L the shell axis and c = n × L. Exact against CAESAR II's own WRC loads on its check case.
- **γ rows:** 5 (source-qualified), 15, 50, 100, 300 tabulated; interpolated between them, **linear in γ by
  default** (decision 12), log γ selectable. Outside 5–300 or β 0.05–0.5: refused, with the reason.
- **The stress map is an estimate:** edge value cos²ψ·SI(A,B) + sin²ψ·SI(C,D), decaying as exp(−d/√(Rm·T)) to the
  pressure stress. Where zones meet it shows the larger, **never the sum**. It must stay labelled as the app's.
- **Units:** internal mm / N / N·mm / MPa everywhere; `wrc-units.js` converts at the edges only.
- **The status page is checked:** if you change a fact on it, change its assertion too, and the reverse.

---

## 7. Where things stand (2026-11-30; Phase 7.1 added 2026-12-03)

**Done:**
- Phase 5 (5.1 fast first load; 5.2 the full FE cross-check; 5.3 the plate form; 5.5 inherited-check clean-up).
- PL-01 … PL-08:
  - pads, lugs, the lug FE and its route;
  - the UI work (PL-06);
  - the γ sweep (PL-07, all 45 points);
  - the stronger solvers (PL-08: IC(0) for the shell FE, a direct fallback for the continuum).
- **Stage A (canvas): A1–A6.** **Stage B (empirical solver on the canvas): B1–B4.**

**Decisions made:** 1–14, in NEXT-PHASE-PLAN.md "Decisions needed from you", each with its date.

**Open, waiting on the owner (don't start without their input):**
- **Benchmarks:** WRC 537 output (inputs and the 8-point table) from CAESAR II or PV Elite for more nozzles.
- **PL-02:** the 3 lug cases in `docs/LUG-BENCHMARK-REQUEST.md`, run in a licensed program.
- **PL-05:** the thin-plate lug method needs their copy of EN 13445-3 (clause 16) or PD 5500 (Annex G), and which
  one to follow.
- **Stage D spheres** need their licensed WRC 537 bulletin's spherical curves.

**Phase 6 (PL-10, one project file and one report) is done** (2026-11-30, decision 13).

**Phase 7 (stage C's first half):** decision 14 taken 2026-12-03 (one FE model per attachment). Step 7.1 (FE for
every attachment: queue, cache, cancel) is done, see HANDOVER §3.3r. Step 7.2 (FE next to the estimate on the
unrolled shell) is done, see §3.3s. Step 7.3 (the FE chapter in the reports) is done, see §3.3t. Step 7.4
(benchmark page) waits on the owner's yes.

**Ready to plan, no input needed:** Phase 8 (PL-09 and LAFEA reach; decision 15 before its plate shapes). See
[PLAN-NEXT-3-PHASES.md](PLAN-NEXT-3-PHASES.md).

**Known issues that matter most** (all 19 are on the status page):
- **KI-01**, interpolated γ is judgement (evidence: PL-07). **KI-03**, cylinders only.
- **KI-06/KI-07:** WRC shear is pure shear, and stresses only at 8 points.
- **KI-10:** the FE cross-check is a simplified model (a ratio, not a pass/fail).
- **KI-12:** the plate form covers one shape family.
- **KI-18:** work is saved per tab, per browser.
- **KNOWN thick-cylinder check:** on the strongly distorted Q8 mesh one probe converges in an oscillating way
  (a mesh-convergence question, not a solver one).

---

## 8. Lessons that cost time (read before you hit them)

- **FE run times:** a nozzle solve is about 25–60 s (IC(0)), lug checks up to about 5 min. The refined lug mesh
  (24 divisions) on a 100 mm square with three load cases exceeds Node's default heap.
- **Under PCG the acceptance check that bites is often summed equilibrium, not the per-DOF residual:** a small
  residual times a 1–4 m lever arm. Solve tighter (refinement); don't loosen tolerances.
- **An iterative solve has a floating-point floor.** If it stalls just above its target, a better preconditioner
  may not help; a direct solve does.
- **Mobile layout:** an `sr-only` span inside a table cell overflowed the phone width by 7 px. The cell needs
  `position: relative`.
- **aria labels:** e2e specs match label text. Keep the pattern "… selected. Method: X." when extending.
- **Adding a warning or message** can break other specs that count list items (B4 did). Search the specs for the
  list before adding to it.
- **e2e flakes under load:** re-run with 2 workers before debugging. Run the plate spec alone.
- **Buffered output:** a long node script started in the background may show nothing until it ends. Log to a file
  with `appendFileSync`, as the sweep script does.
- **Don't trust a summary of an old session for numbers:** re-run the check, or read the frozen JSON.
