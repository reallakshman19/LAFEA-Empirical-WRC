# Agent handover: LAFEA + Empirical/WRC

**Start here, with section 0 for the FE work since.** Sections 1 to 9 were brought up to date 2026-12-10, when `main` was at `d6bdc03` (PR #57, modelling tool step C3,
merged). CI was green on that PR. The same commit locally gave 353 node checks passing, 12 KNOWN, 0 failing, and
62 browser tests passing. The core of the modelling tool (C0–C3) is done. The next work is six cards for
low-effort agents ([modelling-tool/LOW-EFFORT-PLAN.md](modelling-tool/LOW-EFFORT-PLAN.md)). This file is the
current entry point for any agent picking the work up. It says what the app is, how it is built, the
rules, how to verify a change, where things stand, what comes next, and (§9) a prompt to start the next session.

Then read, as needed:

| File | What it holds |
|---|---|
| [modelling-tool/LOW-EFFORT-PLAN.md](modelling-tool/LOW-EFFORT-PLAN.md) | **What comes next:** the six low-effort cards (K3, K4, K12, K13, K16, K18), step by step against the built core, in four waves, with the rules, the review and the prompt. |
| [SHARED-DRAWING-PLAN.md](SHARED-DRAWING-PLAN.md) | The modelling tool spec (decisions 21 and 22): invariants, architecture, the core C0–C3 (done), every card K3–K18, the order. |
| `docs/modelling-tool/work-packages.json` | The cards in machine-readable form: allowed and denied files, checks, criteria. `wp-scope.mjs` and the coverage check read it. A work package never edits it. |
| [HANDOVER.md](HANDOVER.md) §3 | Component notes, one section per piece of work (§3.1 calculator … §3.3zk shared sketch interaction). Current. Its §1, §2, §4–§7 describe 2026-11-26 and are history. |
| [NEXT-5-CODING-STEPS.md](NEXT-5-CODING-STEPS.md), [PLAN-NEXT-3-PHASES.md](PLAN-NEXT-3-PHASES.md), [HANDOVER-E1-SPHERES.md](HANDOVER-E1-SPHERES.md) | Earlier plans, now done except 8.4 (parked). History. |
| [NEXT-PHASE-PLAN.md](NEXT-PHASE-PLAN.md) | The owner's direction, the roadmap, and **every decision made so far** with dates. |
| [AUDIT-AND-ROADMAP.md](AUDIT-AND-ROADMAP.md) | The original audit, then a dated progress entry for every step, with its checks. |
| [01_WRC537_METHOD_DEFINITION.md](01_WRC537_METHOD_DEFINITION.md) | The WRC 537 method as implemented (inherited spec). |
| [LUG-BENCHMARK-REQUEST.md](LUG-BENCHMARK-REQUEST.md) | The 3 lug cases the owner is asked to run in a licensed program (PL-02). |
| `src/app/status/status-content.js` | The in-app "Status & roadmap" page: known issues (KI-xx), planned items (PL-xx), roadmap stages, open decisions. Every fact on it is checked against its source by `scripts/wrc-app-status-content-check.mjs`. |

---

## 0. The FE work since 10 December (written 2026-12-24)

The rest of this file describes 10 December. Since then the app has gained tabs and a second code. Each part has its own document, which is
the authority; this is the index. The app has two kinds of result, hand methods and shell FE, side by side. **FE never changes a hand number or a verdict.**

| Part | Code | Read | Checked by |
|---|---|---|---|
| Pipe trunnion tab | `src/app/trunnion/` | [PIPE-TRUNNION.md](PIPE-TRUNNION.md) | EPRI TR-110162, solid models, CalculiX |
| Branch tab (the trunnion's model with the hole open) | `src/app/branch/` | [BRANCH.md](BRANCH.md) | EPRI TR-110996, solid models, CalculiX |
| Pipe shoe, bare pipe, skirt, external pressure tabs | `src/app/shoe/`, `barepipe/`, `skirt/`, `extpressure/` | PIPE-SHOE-PLAN, BARE-PIPE, SKIRT, EXTERNAL-PRESSURE | Their own checks, CalculiX for the shoe, a skirt and a buckling case |
| Three meshes and a verdict for every FE number | `src/core/mesh-convergence/`, `src/app/convergence/` | HANDOVER §3 | `*convergence*` checks |
| The convergence verdict of every FE number, and the 2 % swing | `src/core/mesh-convergence/`, `src/app/convergence/` | HANDOVER 3.3zz21, [MESH-SWINGS.md](MESH-SWINGS.md) | `lafea-mesh-convergence`, `wrc-mesh-swings` |
| Stress categories; fatigue screen (IIW hot spots) | `src/app/stress-categories/`, `src/app/fatigue/` | [STRESS-CATEGORIES.md](STRESS-CATEGORIES.md), [FATIGUE.md](FATIGUE.md) | `lafea-toe-categories`, `wrc-fatigue-*` |
| Several attachments in one model | `src/app/vessel-mesh/` | [VESSEL-MESH.md](VESSEL-MESH.md) | `wrc-vessel-mesh`, `wrc-vessel-shell`, `wrc-several-attachments`, `wrc-whole-shell` |
| The second code, CalculiX: shells in CI, solids by hand | `tools/calculix/`, page `public/calculix/` | [tools/calculix/README.md](../tools/calculix/README.md), [FE-ACCURACY.md](FE-ACCURACY.md) | `.github/workflows/calculix.yml` |
| Materials, pipe sizes, pressure factors | `src/data/` | [ENGINEERING-DATABASE.md](ENGINEERING-DATABASE.md) | Each table page by page |

**Rules that came with it**

- A solver, mesh or model default, a frozen value, a limit or a tolerance moves only on the owner's own words for that change. A miss is recorded and stays a miss.
- Write the acceptance down before the first run, and give every check falsifiers (`scripts/lib/falsify.mjs`, `falsify-parallel.mjs`).
- A file runs in CI only if its name holds `wrc`, `lafea`, `emp1` or `shoe`; a new browser test also goes in `ci.yml`'s list.
- The judge of a joint or a thick wall is the solid model, not another shell code (owner, 2026-12-24).
- A shell has no weld and no wall at its foot. Where a stress cannot be read the app says so (`toeBeside`, 2026-12-24); it never shows the nearest number.
- The repository is public: no code-book text, no company file.

**Open, as of 2026-12-24**

- The pipe shoe's fatigue screen gives no pass: its shells have no weld and read up to 33 % low beside a plate (FATIGUE.md section 13). A weld with its own stiffness, as the other tabs have, is the repair.
- Six shoe checks need data that is only on the owner's PC.
- The Branch tab's rigid-weld run does not settle under most moments, so the fatigue screen gives no range there. A weld with its own stiffness was offered, not decided.
- Database: yield at temperature, flange and bolt data, some Poisson's ratios (ENGINEERING-DATABASE, "Data needed").
- 3D_Converters' own step R5.4 waits on that project.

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
- **Live app:** https://reallakshman19.github.io/LAFEA-Empirical-WRC/ (deployed by `pages.yml` after CI passes on `main`)
- **Stack:** Vite 7, vanilla JS ES modules, `base: './'`, **no runtime npm dependencies on the main page**. The separate modeller page (`modeller.html`, decision 23) bundles `replicad` 0.23.1 and `replicad-opencascadejs` 0.23.0 (OpenCascade as WebAssembly, about 11 MB, loaded by its worker only); see `docs/modelling-tool/THIRD-PARTY-KERNEL.md`. Node 22. Playwright for e2e.
- **Upstream:** extracted from [reallakshman19/Advanced_Analysis](https://github.com/reallakshman19/Advanced_Analysis)
  at `11eca8e40` (490 modules under `src/core`, `src/workspace`, `src/lafea-app`).

### 1.1 Tabs

| Tab | Entry | What works |
|---|---|---|
| **Empirical / WRC** (default) | `src/app/wrc/wrc-panel.js` | The canvas: one cylindrical shell with up to 20 attachments (round nozzles and trunnions, rectangular lugs), drawn in side view, end section, unrolled view and 3-D. A WRC 537 calculation per attachment: up to 20 load cases, pads, pressure, Kn/Kb, code check. Loads can be in local WRC axes or global (CAESAR II) axes. Warnings on the layout, the method per attachment, an estimated stress map with a probe, a per-attachment report and a whole-vessel report. A shell-FE cross-check per attachment, on request, and (Phase 7) the same FE for every attachment and load case in one queued run, its stress field drawn on the unrolled shell next to the estimate, and its comparison as a chapter of the vessel and project reports. SI or US units. An "advanced" sub-tab with the inherited EMP.1 workflow. |
| **LAFEA** | `src/app/lafea/lafea-view.js` | The worked cantilever example, and the plate form (plane stress, a rectangle with an optional central hole, convergence study, Kt). The inherited workbench, lazy-loaded. |
| **Status & roadmap** | `src/app/status/status-panel.js` | Known issues, plans, roadmap and decisions, from `status-content.js`. |
| **Local modeller** (own page, decision 23) | `modeller.html` → `src/app/modeller/panel.js` | A 3-D feature graph for one local attachment: native shell hosts (pipe, elbow, sphere and others), attachments placed on the surface, trimmed and welded, loads at the junction; OpenCascade solids in a worker; a WRC 537 link (round radial attachment on a straight pipe, to the unchanged calculator or a `.wrc.json` case); shell FE of the welded pair (ideal joint, convergence pending); the native mesh hand-off with Gmsh outside the app (`tools/lafea-mesh`). HANDOVER §3.3zl. |

---

## 2. Repository map

**New code written for this app** (everything else is extracted upstream code; change it only for a recorded reason):

| Path | Role |
|---|---|
| `src/app/main.js`, `app.css`, `theme.css`, `ui-tabs.js` | App shell, tabs, theme (`--ui-*` variables; panels map their own names onto these). |
| `src/app/wrc/wrc-calc.js` | **The WRC 537 calculation.** `calculateWrc537` (one location), `calculateWrcAttachment` (adds pad locations), `calculateWrc537Cases` (load cases, envelope, governing), `classifyGamma`, `buildCodeCheck`, `wrcFeReference`, `DEFAULT_CASE`, `WRC_COORDINATES`, `EXAMPLE_CASES`, `WRC_GAMMA_GRID`. Pure functions; no DOM. |
| `src/app/wrc/wrc537-rectangular.js` | WRC 537 Tables 6–8 and the rectangular-attachment term factors (lugs). |
| `src/app/wrc/wrc-panel.js` | The whole WRC UI: form, load-case tabs, vessel table, canvas controls, FE section, save/open, `sync()`. The biggest file (76 kB). |
| `src/app/wrc/wrc-inputs.js` | The WRC form's fields, which apply, what the engineering database fills, each value's source, and the required blanks. Pure. |
| `src/app/wrc/wrc-lazy.js` | Loads the WRC screen when its tab is first shown; until then a project saves and opens the vessel kept in the browser. |
| `src/app/wrc/wrc-units.js` | SI ⇄ US conversion. **Internal units are always mm, N, N·mm and MPa**; only display converts. |
| `src/app/wrc/wrc-report.js` | The per-attachment HTML report (`attachmentReportParts`, `reportDocument`, `REPORT_STYLE`). |
| `src/app/wrc/vessel-model.js` | The vessel model: shell keys, attachments, `caseFor(vessel, i)`, `normalizeCase`, `EXAMPLE_VESSELS`. |
| `src/app/wrc/vessel-sketch.js`, `vessel-unrolled.js` | Side view and end section (the WRC adapter); the unrolled shell (drag, keyboard). |
| `src/app/sketch/svg-kit.js`, `canvas-snap.js`, `history.js` | Shared drawing steps K1 and K2 (decision 21): the drawing pieces, the snapping and the undo stack, used by both sides. No engine imports (`wrc-sketch-kit-source-guard.mjs`). |
| `src/app/sketch/scene.js`, `render-svg.js`, `hit.js` | Modelling tool C1: a drawing as plain data (`validateScene`, items, layers), drawn to SVG (`renderScene`, screen or print; editing hooks on screen only), hit-testing and tab order. Pure. |
| `src/app/sketch/adapter-contract.js`, `adapters.json` | C2: the rules every drawing adapter keeps (`checkAdapter`) and the list of adapters, each checked on its fixtures. Never edited by a work package. |
| `src/app/sketch/interact.js` | C3: what a person does on any sketch: the number box, selecting, F2, focus after a redraw (`mountSketch`), Ctrl+Z and Ctrl+Y (`bindUndoKeys`), refusals from the adapter's fields (`valueProblem`). The only DOM file in the folder. |
| `scripts/lib/falsify.mjs`, `scripts/wp-scope.mjs`, `scripts/*-falsifiers.mjs` | C0: falsifiers break the code in memory and must see their check fail; `wp-scope` checks a branch's files against its card. |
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
| `src/app/status/*` | Status page data and panel. `benchmarks.js` (Phase 7.4): the Benchmarks cards, pure and import-free; every number is re-derived by `scripts/wrc-benchmark-page-check.mjs`. |
| `scripts/*-check.mjs` (those starting `wrc-`, and the `lafea-` ones listed in `ci.yml`'s lint step) | This app's checks. |
| `src/core/emp1/emp1-wrc537-spherical.js`, `emp1-wrc537-spherical-data.generated.js` | Step E1: WRC 537 section 3 core (chart selection, curve reading inside each curve's plotted U range, Tables 1–3) and its data, generated by `scripts/emp1-wrc537-spherical-extract.py` from the licensed PDF (run locally; never commit the PDF). |
| `src/app/wrc/wrc-curve-end.js` | Step E5: past the end of a curve, refuse (default) or hold at the last plotted point. Pure. |
| `src/app/wrc/wrc-load-types.js` | Step E4: the load type of each load case and the code-check limits it sets. Pure. |
| `src/app/wrc/wrc-scf.js` | Step E3: Kn and Kb, typed (default) or from the fillet radius by WRC 537 Appendix B (eqs. B.54, B.56). Pure. |
| `src/app/wrc/wrc-pressure.js` | Step E2: the pressure stress added at the eight points, thin shell (default) or thick wall (Lamé) at each surface. Pure. |
| `src/app/wrc/wrc-sphere-calc.js` | Step E1: the calculator for spheres and heads (`calculateWrc537Sphere`), called by `calculateWrc537` when `shellType` is not `CYLINDER`. |
| `scripts/wrc-sphere-check.mjs`, `e2e/wrc-sphere.spec.js` | Step E1: data against the transcription, signs, an independent hand sheet, frozen values, refusals; the browser test. |
| `scripts/lafea-plate-plane-strain-check.mjs` | Phase 8.3 (decision 15): plane strain in the plate form: closed-form uniaxial strain, the Kt example in plane strain against plane stress, old plates unchanged. About 2½ minutes (HANDOVER §3.3x). |
| `scripts/lafea-q8-distortion-diagnosis.mjs` | Phase 8.2: the diagnosis of the distorted-Q8 finding in the KNOWN thick-cylinder check (per level: probe value, error, parent coordinates, Gauss-point errors; a fifth level in memory). About 90 s. A diagnosis, not a check, so not in `check:all` (HANDOVER §3.3w). |
| `scripts/lafea-plate-kt-study-check.mjs` | Phase 8.1 (PL-09): "Certify Kt", the study on the hole-edge peak; three plates' verdicts frozen. About 5 minutes. The per-level arc angle it uses is an optional field in the upstream study request (HANDOVER §3.3v). |
| `e2e/wrc-*.spec.js`, `e2e/lafea-example|plate|workbench-ui.spec.js`, `e2e/app-*.spec.js` | This app's browser tests (all in CI's e2e job). |
| `modeller.html`, `src/app/modeller/*`, `tools/lafea-mesh/*` | Decision 23: the local stress modeller (PR #59 and stages 52–65). Its checks are `scripts/lafea-modeller-*` (with falsifiers), `lafea-offset-joint-check.mjs`, `lafea-physical-shell-mechanics-check.mjs`, and the two bridges `lafea-modeller-wrc-bridge-check.mjs` and `lafea-modeller-legacy-fe-bridge-check.mjs`; its browser tests are `e2e/lafea-modeller*.spec.js` and `e2e/native-*.spec.js`. Stage-by-stage report: `agents/PR59_workreport.md`. HANDOVER §3.3zl. |

**Upstream code changed here, with reasons recorded:**
- `src/core/lafea-linear-solve/`: `pcg.js` (optional `preconditioner`, `refinement`, `stagnationLimit`; the default
  path is unchanged), `incomplete-cholesky.js` (new), `envelope-cholesky.js` (new).
- `src/core/local-shell/calculate.js`, `solver.js`: the execution option `{ preconditioner: 'IC0' }`.
- `src/core/local-continuum/solver.js`: the direct fallback when PCG does not converge.
- `src/core/lafea-meshing/constrained-delaunay*`: mesher speed fixes (PL-03 / 5.3).
- `validation/bucket-01/12-cantilever-oracle.json`: L4 `solverMethod` only (PL-08 step 2).
- `src/core/local-shell/offset-coupling.js` (new, decision 23): the modeller's ideal joint between two shell nodes
  whose directors are not parallel (shared translation and spatial rotation, eliminated exactly; no penalty
  springs). Hand-checked by `scripts/lafea-offset-joint-check.mjs`. Nothing else in the core calls it.
- `src/core/local-shell/recovery.js` (decision 23): `recoverElement` is exported for the modeller's per-element
  stresses, and a DOF identity is split at its last `:` so node ids that contain `:` (the modeller's namespaced
  bodies) work. Existing node ids have no `:`, so their results are unchanged.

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
   for the next. **Never enable auto-merge.** Merge with `gh pr merge N --merge --match-head-commit <sha>`, then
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

**Exception: no work on phone widths** (owner, 2026-12-26: "skip mobile mode optimization, add this as exception to this repo")
- Do not improve, restyle or test further for phone widths. A review's phone-width finding is recorded as "not taken, by this
  exception" and not acted on.
- The phone support and its browser tests that are already here stay as they are: do not remove or break them.
- Clipped, overlapping or hidden content at laptop and desktop widths is still a defect to fix.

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
    - `env -u GITHUB_ACTIONS` in front of `check:all`: one upstream check switches on a release gate under Actions;
    - the two parts of the `checks` job (`--shard=1/2`, `2/2`): on a slow runner the whole list does not fit in 45 minutes.

---

## 4. Machine and tooling notes (the owner's Windows machine)

- Checkout: `D:\CodeE\LAFEA and Empherical` (note the space and the spelling; earlier notes said `D:\CodeD\lafea`,
  which is out of date). Windows 11, PowerShell 5.1 and Git Bash, Node 22.
- **Line endings:** the working tree uses CRLF for most files. A plain string replace that assumes `\n` fails
  silently or mixes endings. Edit with a tool that keeps the file's endings, or normalise to `\n`, edit, and write
  back with the original endings. Git normalises on commit (the "LF will be replaced by CRLF" warning is harmless).
- **Push** with `git -c credential.https://github.com/.username=reallakshman19 push`. The global git credential
  username differs; don't change the global config. `gh` is logged in as the repo owner.
- **npm cache:** the global cache points at a missing drive. Set `$env:npm_config_cache` to a scratch folder
  before `npm ci` if npm complains.
- **Commit messages and PR bodies:** write them to a file (UTF-8 **without** BOM), then `git commit -F file` and
  `gh pr create --body-file file`. PowerShell here-strings break on `${`, and `Set-Content -Encoding utf8`
  writes a BOM.
- **PowerShell traps:** `R` is an alias for Invoke-History; quote comma lists (`--json 'state,mergeCommit'`);
  there are no `&&` or `||` chains in 5.1.
- **python3:** now on PATH locally (3.14, seen 2026-12-04), so the 2 B01 route checks run, and on this machine
  they hit the 180 s limit and show as TIMEOUT. They pass in CI.
- **Playwright:** no bundled Chromium. Set `$env:PLAYWRIGHT_BROWSER_CHANNEL='chrome'` and
  `$env:PLAYWRIGHT_SERVER_PORT='5199'`, because another project's dev server may hold 5173 and would be silently
  reused. Use `--workers=2`, and **run `e2e/lafea-plate.spec.js` alone**: it takes about a minute and can time
  out under load. Since 2026-12-03 it times out locally **even on `main`** (it passes in CI), so leave it to CI.
- **Warm dev server for e2e:** start `npx vite --port 5199 --strictPort` in the background first, and request
  `/index.html` once. A cold server makes the first tests' `beforeEach` time out. Stopping the background task
  may leave the `node` child running and holding the port: find it with `netstat -ano | grep ":5199 "` and stop it
  with `taskkill //PID <pid> //T //F`.
- **FE in e2e:** each spec that solves FE solves one small nozzle (N2 of the example vessel, about 20–60 s) and
  sets `test.setTimeout(240_000)`. Keep it that way: CI time matters.
- **Long jobs:** run `npm run check:all` (about 25 minutes locally) in the background with output to a log file.
  Don't run heavy FE or e2e at the same time, or timings and timeouts suffer.
- **Agent sandbox:** deleting files under `validation/` may be blocked. Write a new versioned file (as PL-07 did
  with `gamma-sweep-v2.json`) and keep the old one as history.
- Hooks on this machine about another project ("TopoFix Oracle", `D:\CodeD\oracle`) are unrelated to this repo.
  Don't act on them here.
- Dev server for the in-app preview: `lafea-dev` on port 5233, from `.claude/launch.json` (local and git-ignored; it runs `npx vite --port 5233 --strictPort`).

---

## 5. How to verify a change

| What | Command | Expect (2026-12-08) |
|---|---|---|
| All node checks | `npm run check:all` | **353 pass** (2026-12-08, PR #57's commit), 0 fail, **12 KNOWN** (9 real gaps, 2 slow, 1 helper). About 13 min in CI, about 25 min locally. |
| One check | `node scripts/<name>.mjs`, or `node scripts/run-all-checks.mjs <substring>` | — |
| WRC only | `npm run check:wrc` | pass: γ = 5 hand calc exact (Au = 72.67 MPa); CAESAR II γ 48 worst point 2.0% (tolerance 3%); PV Elite WRC 297 reference |
| Lint | `npx eslint <files>` (CI lints the list in `ci.yml`) | clean |
| Isolation | `npm run check:boundary` | pass |
| Build | `npm run build`, `npm run build:lafea` | pass |
| First-load size | `npm run check:bundle-size` after `build` | under the 500 kB limit (about 283 kB at PR #38; the modelling tool adds a few kB) |
| App e2e | the spec list in `ci.yml`'s e2e job (**62 tests in 27 files**) | all pass in CI (4.5 min) and locally (2.4 min) |
| Modelling tool | `node scripts/run-all-checks.mjs wrc-sketch`; `node scripts/wrc-sketch-falsifier-coverage-check.mjs`; `node scripts/wp-scope.mjs <card>` | pass; coverage: 6 built cards, 32 criteria |
| Phase 7 FE checks | `wrc-vessel-fe-check` (6), `wrc-vessel-fe-map-check` (7), `wrc-vessel-fe-report-check` (7) | pass; the map and report checks each solve N2 once (about 30 s) |
| FE checks (in `check:all`) | `wrc-nozzle-fe-check`, `wrc-nozzle-fe-shear-check`, `wrc-lug-fe-check`, `wrc-lug-fe-route-check` | pass, 1–5 min each |

- **`check:all`** runs every `scripts/*{-check,-self-test,-source-guard,-falsifiers,-handcalc,-refreeze}.mjs`
  whose name contains `lafea`, `emp1` or `wrc`, minus those in `scripts/known-upstream-failures.json` (each with a
  plain reason). So **a new check must be named to match**, or it won't run.
- **Falsifiers** (modelling tool spec, step C0): a check under the spec has a sibling `…-falsifiers.mjs` that
  breaks the code in memory (`scripts/lib/falsify.mjs`) and must see the check fail. Run one with
  `node scripts/<name>-falsifiers.mjs`; all are in `check:all`. `wrc-sketch-falsifier-coverage-check.mjs` holds
  every built package's falsifiable criteria to a falsifier. `node scripts/wp-scope.mjs <id>` checks a work
  package's changed files against its card (`docs/modelling-tool/work-packages.json`).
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

## 7. Where things stand (2026-12-10)

**`main` is at `d6bdc03`** (PR #57, modelling tool step C3, merged 2026-12-08). CI was green on that PR: the
checks job passed in 13 minutes, the e2e job in 4.5 minutes. The same commit's full local run gave 353 pass,
12 KNOWN, 0 fail, and 62 browser tests passing.

### 7.1 Done, by track

**Empirical (WRC 537) track:**
- the calculator (cylinders), pads, lugs, load cases and the code check;
- spheres and heads (E1, PR #44);
- thin-shell or Lamé pressure stress (E2, PR #45, decision 17);
- Kn and Kb from Appendix B (E3, PR #46, decision 18);
- allowables by load type (E4, PR #47, decision 19);
- the optional hold at a curve's last plotted point (E5, PR #48, decision 20);
- the sphere benchmark request (PR #49).

**FE track (kept apart, decision 7 and rule 7):**
- the nozzle and lug shell FE cross-check, with IC(0) PCG;
- FE for every attachment (7.1);
- the FE field next to the estimate (7.2);
- the FE chapter in the reports (7.3);
- the benchmarks page (7.4);
- plane strain (8.3), Certify Kt (8.1) and the Q8 diagnosis (8.2).

**Canvas (vessel):**
- stage A (A1–A6) and stage B (B1–B4);
- one project file and one report (Phase 6);
- S1 (select on the sketch) and S2 (edit a dimension on the sketch), PR #50.

**The modelling tool** ([SHARED-DRAWING-PLAN.md](SHARED-DRAWING-PLAN.md), decisions 21 and 22):

| Step | PR | What it gave | HANDOVER |
|---|---|---|---|
| K1 | #51 | The drawings frozen (fingerprints); the drawing pieces moved to `src/app/sketch/` | §3.3zf |
| K2 | #52 | Undo and redo (`history.js`) | §3.3zg |
| spec | #53 | The plan rewritten as a spec: core C0–C3, then cards K3–K18 with tests and falsifiers | — |
| C0 | #54 | The falsifier harness (`scripts/lib/falsify.mjs`, in-memory mutations), the coverage check, the scope guard (`wp-scope.mjs`), the cards (`docs/modelling-tool/work-packages.json`) | §3.3zh |
| C1 | #55 | The scene model (`scene.js`), the renderer (`render-svg.js`), hit-testing (`hit.js`); the WRC sketch drawn through them, byte-identical | §3.3zi |
| C2 | #56 | The adapter contract (`adapter-contract.js`) and its suite, the registry (`adapters.json`), the WRC adapter (`wrcVesselAdapter`) | §3.3zj |
| C3 | #57 | Shared interaction (`interact.js`: `mountSketch`, `bindUndoKeys`, `valueProblem`); the WRC panel on the adapter, with the sketch and undo e2e unedited | §3.3zk |

**The core is done.** Every built card's falsifiable criteria are covered by a falsifier: 6 built cards, 32
criteria (`wrc-sketch-falsifier-coverage-check.mjs`).

### 7.2 Next (each on the owner's yes)

**Decision 24 (2026-12-15) sets the order now:** the app is for the owner's own jobs, so what saves time on a real
job comes first. Step L1 (paste a table of loads, HANDOVER §3.3zm) and step L2 (allowable loads and what to
change, §3.3zn) are built. Next, each on the owner's yes:
1. the pipe-shoe batches of decision 25 (`docs/PIPE-SHOE-PLAN.md`): B1 foundations is done (HANDOVER §3.3zo);
   B2a the shoe and its weld outline (§3.3zp) and B2b the Kellogg, weld and WRC 537 engines (§3.3zq) are done.
   B3a, the "Pipe shoe" sub-tab (§3.3zr), B3b, editing on the plan view (§3.3zs), and B3c, pasting loads and the
   allowable loads (§3.3zt), are done. The owner chose B6 next (6a many supports, §3.3zu, and 6b every size,
   §3.3zv, merged; 6c the report, §3.3zw); B4 (settle the modeller PRs) after, on the owner's yes. The owner's shoe workbook is company copyright: never
   commit it, its tables, text or numbers. Its benchmarks are private (`scripts/lib/private-benchmarks.mjs`);
2. settle the open modeller PRs (#62, #64, #65, #66);
3. L3, "Open in modeller" for an attachment WRC 537 cannot cover;
4. FE stress categories at the junction.

Everything below this paragraph that is aimed at other users waits, starting with the low-effort K cards (the
plate sketch K3 and K16 first). NEXT-PHASE-PLAN.md decision 24 has the full list.


**The modelling tool, order 2:** the six low-effort cards. Each one runs on its own branch, gets its own PR and a
high-effort review, and is merged by the owner. The plan, written against the built code:
[modelling-tool/LOW-EFFORT-PLAN.md](modelling-tool/LOW-EFFORT-PLAN.md). It runs in four waves:

| Wave | Cards | Files (disjoint within a wave) |
|---|---|---|
| A | K3 plate adapter; K18 keyboard help | `plate-sketch.js`, `lafea-view.js`, `adapters.json` / `interact.js`, `wrc.css` |
| B | K16 plate undo; K13 export | `lafea-view.js` / `export.js`, `interact.js`, `wrc-panel.js` |
| C | K4 two-way highlight | `interact.js` and the two panels' mount options |
| D | K12 layers panel | `render-svg.js` (one option), `vessel-sketch.js`, `wrc-panel.js`, `interact.js` |

After those come order 3 (K5, K6, K7, K8, K9, K14, K15, K17, at medium effort) and order 4 (K10 and K11, both
optional).

**Corrections made on 2026-12-10, before anyone starts:** the first draft of these cards did not match the built
code, so the cards in `work-packages.json` and the spec's §6 were changed:
- **K3:** the plate's supports are FREE, FIXED, ROLLER_X and ROLLER_Y (not "pinned" and "symmetry").
- **CSS:** the sketch's styles live in `wrc.css`; there is no `sketch.css`.
- **K4:** needs a `boxOf(field)` option from each panel.
- **K12:** needs a `hidden` option in `renderScene`.
- **K13:** gets its scene from `adapter.scene()`, with the units and title from the panel.

The plan's §6 gives the details.

**Parked:** 8.4, a direct solve for small shell models (KI-11).

**Open, waiting on the owner (don't start without their input):**
- Benchmarks: WRC 537 output (inputs and the 8-point table) from CAESAR II or PV Elite for more nozzles.
- PL-02: the 3 lug cases in `docs/LUG-BENCHMARK-REQUEST.md`, run in a licensed program.
- PL-05: the thin-plate lug method needs their copy of EN 13445-3 (clause 16) or PD 5500 (Annex G), and which
  one to follow.
- The sphere benchmark: the 3 cases in `docs/SPHERE-BENCHMARK-REQUEST.md` (our results are frozen with the
  request).

**Known gap:** the 7.2 plan also put an 8-point WRC 537 / FE table under the FE drawing. The app shows each run's
governing value only; the 8-point tables are in the reports.

### 7.3 Known issues that matter most (all 19 are on the status page)

- **KI-01:** interpolated γ is judgement (evidence: PL-07).
- **KI-03:** cylinders, spheres and heads only; no WRC 297 or saddles.
- **KI-06 and KI-07:** WRC shear is pure shear, and stresses are given only at 8 points.
- **KI-10:** the FE cross-check is a simplified model (a ratio, not a pass/fail).
- **KI-12:** the plate form covers one shape family.
- **KI-18:** work is saved per tab, per browser.
- **The KNOWN thick-cylinder check:** on the strongly distorted Q8 mesh, one probe converges in an oscillating
  way. That is a mesh-convergence question, not a solver one.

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
- **The FE result cache is shared** between the single cross-check and the vessel queue (one `Map` in the panel,
  keyed by `feRunKey`). Anything that reports FE must look results up by the *current* inputs' key, so an edited
  attachment never shows an old answer (7.3's check asserts this).
- **"FE never changes empirical" is tested byte for byte:** the vessel report with and without FE, the estimate's
  drawing before and after an FE run. A new FE feature should add the same kind of assertion.
- **The unrolled drawing is reused** for the FE map (`buildUnrolledHtml(..., { fe, id })`). Each drawing on a page
  needs its own `id`, or the two share one clip path.
- **e2e hovers need `scrollIntoViewIfNeeded()`** first: a second drawing below the first can be off-screen, and
  the hover then hits nothing.
- **An e2e that compares HTML** must set the selection first: selecting an attachment changes the drawing.

**From the modelling tool core (C0–C3, 2026-12-08):**
- **A falsifier's `find` text must occur exactly once in its file.** If it occurs twice the harness reports it as
  stale; if it occurs nowhere, the same. The harness normalizes line endings to LF before matching, so write
  a multi-line `find` with `\n`.
- **The source guard scans falsifier files too.** A forbidden word inside a mutation's text (an engine name, a DOM
  call) trips it. Split the string (`'docu' + 'ment'`) rather than weaken the guard.
- **A falsifier that survives** usually means the check is too weak, not that the falsifier is wrong. C1's freeze
  falsifiers survived until 10 more fingerprints were added, taken on `main` in a separate worktree.
- **Python edits on CRLF files:** read the bytes, normalize to LF, edit, put the CRLF back. Don't write
  backslash escapes (`\n`, `\\`) inside Python strings that end up in JS source or docs: they turn into real
  newlines or wrong escapes (this very note was garbled that way once). Use the editor tool for those lines.
- **`wp-scope` flags `work-packages.json` on a core PR:** that file is denied to every card, so the agent can't
  mark itself built. The reviewer flips the status. Say so in the PR body.
- **The LAFEA plate e2e can time out under load** (C2 hit it). Run it alone before debugging.
- **A Node check can't import a file that imports CSS.** Keep CSS imports in the panels (`wrc-panel.js`,
  `lafea-view.js`), never in `src/app/sketch/`.

---

## 9. Prompts to start the next sessions

**For a high-effort session (the coordinator and reviewer).** Paste this:

> You are continuing the LAFEA + Empirical/WRC app (repo reallakshman19/LAFEA-Empirical-WRC, public; local
> checkout `D:\CodeE\LAFEA and Empherical`). Read `docs/AGENT-HANDOVER.md` first, all of it, and follow its
> rules (§3) every time:
> - a branch and PR for every change; merge only on my words; never auto-merge;
> - ask before each step; plain language;
> - keep FE and empirical apart;
> - no client name in any committed file, and no bulletin or CAESAR/PV Elite PDFs.
>
> The modelling tool's core (C0–C3) is merged. Then read `docs/modelling-tool/LOW-EFFORT-PLAN.md`. Your job is:
> - to hand its cards to low-effort agents, wave by wave (§3), with the prompt in its §7;
> - to review each of their PRs by its §5;
> - after review, to mark each card built in `docs/modelling-tool/work-packages.json`.
>
> Before anything else: check out `main`, pull, confirm CI is green on the last merge, and tell me in a few lines
> which wave you propose to start and how you will check it. Then wait for my yes.

**For a low-effort agent on one card:** use the prompt in
[modelling-tool/LOW-EFFORT-PLAN.md](modelling-tool/LOW-EFFORT-PLAN.md) §7, with the card id filled in.
