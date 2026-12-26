# LAFEA + Empirical/WRC: audit and roadmap

Audit date: 2026-11-25. App at commit `8efba1b`. The audit was done by:
- running the app in a browser;
- reading the EMP1 core code;
- running the numeric verification scripts.

## Summary

| Area | Verdict |
|---|---|
| Empirical / WRC maths (γ = 5) | **Correct.** The built-in example's governing result, Au = 72.67 N/mm², matches the independent recalculation exactly. |
| Empirical / WRC maths (other γ) | **Correct but blocked.** At γ ≈ 48, the interpolated-γ path matches CAESAR II within 2.0% at all 8 points. The main workflow refuses to run it. |
| Empirical usability | **Weak.** There is no plain entry form and no report. The block reason is hidden. Each stage has to be re-run in order by hand. Work is lost on reload. |
| LAFEA usability | **Broken.** There is no working way to load a model (the extraction made this worse). The start-to-finish FE test fails here and upstream. |
| Look and feel | The whole app renders in Times New Roman, because no base font is set. Upstream has the same problem. |
| Code size | 84 k lines and a 1.9 MB main JS chunk, for 4 FE stages and 1 analytical calc. A great deal of it is "authority/custody" scaffolding. |

## 1. Empirical / WRC (EMP1), audited first

### What it calculates

WRC 537 (2013) local stress in a **cylindrical shell** at a **round attachment**. It reports stress at the 8 standard points (Au/Al … Du/Dl) from P, Vc, Vl, Mc, Ml and Mt.

- The production route is very narrow, in `src/core/emp1/emp1-wrc537-gamma5-zero-dp-route.js`:
  - γ = Rm/T must be **exactly 5**;
  - β = 0.875·r0/Rm must be between 0.05 and 0.5;
  - pressure must be zero;
  - Kn and Kb must be 1;
  - the cylinder must have L ≥ Rm and an end distance ≥ 0.5·Rm.
- Real vessels and pipes have γ between 10 and 300, so **almost no real case can run on the authorised route.**
- An interpolated-γ module already exists in `emp1-wrc537-cylindrical-gamma-interpolation.js`. It is labelled "comparison only, not WRC-source".
- No spherical shells, rectangular attachments, WRC 107/297, pressure stress or code allowables (no PL/PL+Pb/Q check against S).

### Numeric verification (run during this audit)

| Check | Result |
|---|---|
| App example (OD 220 × 20, γ = 5, β = 0.155) | Governing Au **72.67 N/mm²** |
| `emp1-wrc-gamma5-post-authority-independent-refreeze.mjs` | Au **72.6728**. All 8 points match the app. |
| `emp1-wrc-gamma5-full-table5-independent-handcalc.mjs` | Au **72.178**. This is the *older* curve choice (1B‑1/2B‑1), which the refreeze script records as superseded. Stale, not a bug. |
| `emp1-wrc537-caux-interpolated-comparison-check.mjs` (CAESAR II 2017 case, Rm 912.5, T 19, γ 48.0) | Worst point **+2.0%** (Cu). Governing point Du is the same in both. **PASS.** |
| `emp1-wrc-gamma5-zero-dp-route-qualification.mjs` | **Cannot run:** its JSON was not copied in the extraction. |

These numeric scripts are **not in `npm run check:all`** (`*-handcalc`, `*-qualification`, `*-refreeze` do not match its name filter), so a wrong number would not fail CI.

### Browser walk-through findings

| # | Severity | Finding |
|---|---|---|
| E1 | **High** | γ ≠ 5 gives "Local check: BLOCKED · ROUTE LIMIT" with **no visible reason**. The reason codes (`EMP1_LOCAL_METHOD_SCOPED_RUNTIME_NON_TABULATED_GAMMA` …) exist in the DOM but are not shown in plain language. |
| E2 | **High** | The working interpolated-γ result (2% from CAESAR II) is not offered as a run option. The "Interpolated γ · Comparison only" button only shows the domain. |
| E3 | **High** | There is no plain input form. Geometry and loads are edited as rows of a "governed source document" labelled with JSON paths (`document.pipeGeometry.outsideDiameter.value`). Changes also have to be applied group by group ("Apply Pipe geometry changes", "Apply Thickness changes"). Rm, T, γ and β are never shown next to the inputs. |
| E4 | **High** | There is no calculation report. "7 Review & export" has no export: the only export is "More actions → Export current step data" (JSON). There is no table of the 8-point stresses, no figures or curve values used, and no PDF or print. |
| E5 | Medium | After an edit you must re-run in order: load transfer → section check → local check. Only the main button tells you what is next. "Update local-check basis" quietly does nothing until the earlier stages are current. |
| E6 | Medium | The example starts with odd defaults: four pressure definitions, 10 lug/plate reference points and a 35.43 mm attachment OD. Pressure radii stay at 90/110 mm after the OD changes (the app does catch this and offers "Set radii to current wall", which is good). |
| E7 | Medium | Nothing is saved: a reload loses all inputs (localStorage holds only the active tab). |
| E8 | Low | Good: input changes correctly mark results **STALE**, and the out-of-range γ is refused rather than giving a wrong number. |
| E9 | Low | Two EMP1 source-semantics data files were not copied (`cylindrical-stress-semantics-source-reconciliation-v1.json`, `gamma5-zero-dp-route-qualification-v1.json` and others in `validation/emp1/wrc537-2013/`). |

## 2. LAFEA

| # | Severity | Finding |
|---|---|---|
| L1 | **High** (my extraction) | `src/app/app.css` hides `[data-role='lafea-mock']`, which is the **only** "load demonstration model" control. The LAFEA tab therefore opens empty, and the only way in is "Import stage JSON". |
| L2 | **High** (upstream) | Clicking the demo source anyway gives `LAFEA_SOURCE_EDIT_REJECTED` / `LAFEA_PREPARATION_PRODUCER_NOT_QUALIFIED`. Nothing loads. |
| L3 | **High** (upstream) | The start-to-finish e2e test (`lafea-standalone-golden-journey`) fails here and upstream. The solve reports `QUALIFIED`, but `resultReady` stays `false`, so results are never published. |
| L4 | Medium | LAFEA.6 Weld profile is shown but "Not implemented". The boot test expects 6 stages and finds 4 (upstream fails too). |
| L5 | Medium | The screen is crowded with status and custody text: "governed checks", "Technical custody detail", raw `LAFEA_RENDER_*` codes in the viewport. |
| L6 | Low | The EMP1 tab also appears inside the LAFEA view's stage bar. That duplicates the Empirical tab. |

## 3. Whole app

| # | Severity | Finding |
|---|---|---|
| A1 | Medium | There is no base font, so the app renders in Times New Roman. |
| A2 | Medium | One 1.9 MB JS chunk, so the first load is slow. EMP1 alone does not need the FE solver, meshers or the 3D/three.js code. |
| A3 | Medium | 128 checks are skipped as "known". 90 of them are stale upstream assertions, which hide real regressions. |
| A4 | Low | No CI and no hosted build. |

## Progress

**2026-12-25: the nozzle FE's built-in plug is 10 walls (ADV/FEA-43).** On the owner's pick after ADV/FEA-42 and
PR 151. `NOZZLE_FE_DEFAULTS.plugFactor` 20 to 10, the plug the WRC tab passes for a round attachment
(`ROUND_FE_OPTIONS`); lugs keep 4. The 20-wall plug made thin pipes ill-conditioned: on Rm 500, T 10, r0 50, L 4000,
default mesh, P = 10 kN alone, the energy check (element energies against u·K·u, 1e-6 relative) failed on rounding
(about 1.4e-6), with either solver. With 10 walls it passes, by IC(0) alone (governing 130.28 MPa); the coarse and
fine study meshes pass too (the fine one through the PL-08 direct fallback).
- Every app route already passes its plug, so no tab result moves. Only callers that passed none change:
  `wrc-pipe-trunnion-fe-check` section 3 compares a solid trunnion with the nozzle model and now passes
  `plugFactor: 20` explicitly, so its recorded values stay (with 10 walls they would be 9.3, 10.1, 6.5, 6.3, -5.3 and
  -12.3 % apart instead of 8.8, 10.0, 6.1, 6.7, -3.7 and -5.9 %). `lafea-pl08-shell-direct-fallback-check` keeps its
  20-wall stall case the same way. `lafea-modeller-fe-whole-pipe-check` now compares with the tab's round plug and
  still passes.

Checks:
- new `scripts/wrc-nozzle-plug-default-check.mjs` (3 checks): the default is the tab's round 10 and lugs keep 4; the
  energy case above is accepted with the defaults; with a 20-wall plug it is still refused.

**2026-12-24: the rest of the fatigue screen (ADV/FEA-48, roadmap 3.2).** The WRC 537 tab's nozzle, trunnion and lug FE have the
screen too; each hot spot can have its own class; the range can be taken between two load states with the signs kept; it is
now the principal stress within 60° of the perpendicular to the toe, never below the stress straight across; cycles of mixed size
(slope 5, sum 0.5) can be chosen; f(t) is shown. Ranges can only rise (trunnion example's weld toe 9.458 to 11.917 MPa). The 8 WRC
points, every hand number, recorded value, limit and solver default are unchanged. `wrc-fatigue-iiw-check` F11 to F15;
docs/FATIGUE.md section 7.

**2026-12-25: a lug solved with its weld on the WRC 537 tab (ADV/FEA-67, roadmap 3.2).** A plate with a rigid weld round it, read on both sides, so a lug can now get a fatigue verdict. Against 13 new CalculiX
solids the higher side is level to 54 % high under a pull and bending. Torsion is judged on lugs up to 2 shell walls thick (39 to 82 % high) and gets no pass on thicker ones, whose own side reads up to 34 % low. No
WRC 537 number, cross-check or limit changes. `wrc-lug-weld-check` and its falsifiers; docs/FATIGUE.md section 12.

**2026-12-25: the rigid weld may twist round the joint (ADV/FEA-66, roadmap 3.2).** Its stresses drifted without end as the mesh round the weld was refined, because each
cross-section also held the surface's turn about the weld's leg. That turn is now free. Over 30 joints and four loads 42 of 120 readings pass the convergence check (48 until the nozzles were counted again), 19 before. A trunnion's torsion gets
no pass any more: it reads up to 6 % low once settled. Only the rigid weld's numbers move; its six recorded values were recorded again. `wrc-weld-twist-check` and its falsifiers; docs/FATIGUE.md section 11.

**2026-12-24: the Branch tab's fatigue screen reads the run with the rigid weld (ADV/FEA-50, roadmap 3.2).** The main run has
no weld, and its out-of-plane stress read 12 to 21 % low against welded CalculiX solids on 7 of 8 branches. The rigid-weld run
reads from 6.5 % low (two branches, d/D 0.75) to 21 % high, and the tab says so. Without that run there is no fatigue result, and
the reason is given. Its stress seldom converges, so most moments get no allowed range. No solver default, recorded value or limit
moves; the main run's own table is unchanged. Check `wrc-branch-fatigue-weld-check` and its falsifiers; docs/BRANCH.md section 6.

**2026-12-24: fatigue screen, no verdict without convergence (ADV/FEA-46, roadmap 3.2).** A hot spot whose range has not
passed the convergence verdict on three meshes (not converged, singular or not judged) now shows that flag and no cycles,
damage, allowed load or verdict; before, it read "Fits (not converged)". The curve was read in the IIW's 2008 edition
(knee 10⁷, slope 22, constant amplitude), and the screen says that the 2016 edition was not opened. No stress, class,
limit, recorded value or solver setting moves. Check `wrc-fatigue-iiw-check` (F9, F10 new) and its 12 falsifiers;
docs/FATIGUE.md sections 3 and 6.

**2026-12-23: PL-08 step 2 for the shell core (ADV/FEA-42, KI-13).** The nozzle FE with its own default plug (20 walls)
could not finish a small nozzle on a long thin pipe under a radial force: on Rm 500, T 10, r0 50, L 4000 (8·Rm) and the
coarse study mesh (12 / 8), P = 10 kN, IC(0) ran its 50,000 iterations (3 to 5 minutes) and stopped at 0.0061 N against
its internal target of 0.0051 N (tolerance 0.51 N / 100). The 20-wall plug is about 8,000 times stiffer in bending than
the wall, which lifts the rounding floor of the residual above the target; more iterations cannot help. The WRC tab,
the modeller's defaults and the frozen nozzle checks pass a 4-wall plug and solve every thin-pipe case tried
(γ 50 to 300, P alone, three meshes) with IC(0) alone.
- `src/core/local-shell/solver.js`: the IC(0) route gives up after 2,000 iterations without a better true residual
  (`stagnationLimit`, as the continuum solver) and solves directly: RCM envelope Cholesky, then up to 3 steps of
  iterative refinement with compensated residuals. The direct solution must meet the same internal target, or the PCG
  failure stands; an envelope over the memory bound also leaves the PCG failure. Systems IC(0) solves keep exactly
  their result and evidence. The Jacobi route (the other shell tabs) is unchanged.
- The case above: IC(0) stops at 2,700 iterations, the direct solve reaches 0.0011 N, about 8 s for the solve. Ten
  times the 1 kN solution (IC(0) alone) equals the 10 kN direct solution to 5e-8 of the largest movement.
- Still failing, now within seconds and with the reason: with the 20-wall plug and a mostly radial load, some meshes
  miss the energy check (element energies against u·K·u, 1e-6 relative; rounding in those sums is about 1.4e-6 with
  either solver, also on main) or the direct solve's own floor is above the internal target. Neither happens with the
  4-wall plug.

Checks:
- new `scripts/lafea-pl08-shell-direct-fallback-check.mjs` (4 checks): the case above solves by the fallback and
  passes every qualification; the 1 kN case solves by IC(0) alone and agrees; the tab's 4-wall plug needs no fallback;
- `scripts/wrc-app-status-content-check.mjs`: KI-13 text extended.

**2026-12-20: vessel skirt.** A Vessel skirt sub-tab: the CRF workbook's skirt temperature and growth (exact), fin
theory (what its chart is, c = 0.444), shell theory at the skirt's top, and an axisymmetric FE with heat conduction (new
Q8 heat and thermoelastic code). Checks: `wrc-skirt-hand-check` 7/7, `wrc-skirt-fe-check` 7/7 (conduction, fin, thin-shell
theory pass; thick-cylinder σr peak 3.5 % against 3 % a recorded miss). docs/SKIRT.md.

**2026-12-19: bare pipe on a bearing.** A Bare pipe on a bearing sub-tab: the CRF workbook's check (exact), Bijlaard's
shell-theory series and a shell FE. Checks: `wrc-bare-pipe-hand-check` 5/5, `wrc-bare-pipe-series-check` 4/4 (pinched cylinder
+0.06 %, band +0.14 %), `wrc-bare-pipe-fe-check` 5/5 (band −2.2 % pass; pinched cylinder −8.7 % and patch bending along the pipe
−15.6 % recorded misses). docs/BARE-PIPE.md.

**2026-12-19: pipe trunnion.** A Pipe trunnion sub-tab: Kellogg at the trunnion and the pad's edge, the trunnion's own
stress, WRC 537 where it applies, and a shell FE of the pipe and trunnion tube on their saddle weld line that also covers
trunnions past β 0.5. Checks: `wrc-pipe-trunnion-kellogg-check` 8/8, `wrc-pipe-trunnion-fe-check` 4/4 (EPRI TR-110162 flexibility 16 of
18 within the pre-set 15 %; E5 at d/D 0.34 misses by 31 to 34 % with the 0.1·d tube default of step 0.4), `wrc-pipe-trunnion-compare-check` 2/2. docs/PIPE-TRUNNION.md.

**2026-11-25: WRC cleared first.** The new WRC 537 calculator
(`src/app/wrc/`) is now the default Empirical sub-tab. It closes these findings:

| Finding | Fix |
|---|---|
| E1 | Plain reasons and fixes for every block |
| E2 | Interpolated γ is a labelled result tier |
| E3 | Plain input form with live γ/β |
| E4 | Printable and downloadable HTML report |
| E5 | Live calculation, so there are no stages to re-run |
| E7 | Autosave, plus case files |
| E9 | Missing EMP1 data copied (but not the copyrighted PDFs) |
| A1 | Base font set |

`check:all` now includes the WRC hand-calculation scripts and the new `wrc-calculator-check.mjs`.

Still open:
- E6 (odd example defaults, advanced workflow only);
- all LAFEA items;
- A2–A4;
- Phase 2 onward.

**2026-11-25: Phase 2, first part.** Added to the WRC calculator:

| Item | Done |
|---|---|
| 12 | Design pressure (thin-shell membrane p·Rm/T and p·Rm/2T) and Kn/Kb inputs |
| 13 | Code check with user allowables: Pm ≤ S, PL ≤ 1.5S, PL+Pb+Q ≤ SPS (or PL+Pb ≤ 1.5S) |
| 16 | Up to 20 named load cases, with an envelope table and a code check for each case |

All of these are in the report and checked against hand arithmetic in `wrc-calculator-check.mjs`.

Still open in Phase 2:
- **14 spheres and 15 rectangular attachments:** blocked on source data. The extracted EMP1 core
  has only the WRC 537 curves for cylinders with round attachments. The sphere and
  rectangular-attachment curves must be digitised from the bulletin and validated before they
  can be added.
- **17 more benchmarks:** needs CAESAR II or PV Elite output for more γ/β cases.
- **Pressure stress concentration at the opening:** not included (WRC 368 or FE).

**2026-11-25: LAFEA fixed (Phase 3, item 18).** What was actually wrong:

- **L2:** the "demo source" route is refused on purpose. `lafea-preparation-profile.js` hard-codes
  `producerQualified: false`, so the simulated-source import can never qualify. The route that works is
  domain-first: source → analysis domain → geometry evidence → mesh profile → mesh. The upstream A17
  browser journey uses the same route.
- **L3:** not a solver bug. A solve is `QUALIFIED`, but `resultReady` also needs a passed mesh
  **convergence study** (lifecycle artifact `CONVERGENCE`). The upstream golden test never runs one.
  Its triangle fixture also uses a point load, which is singular in 2-D, so a study on it is correctly
  classified `DIVERGENT`. The test's `resultReady = true` expectation is stale, and the test stays on the
  known list.

The fix is a new **example bar** in the LAFEA tab (`src/app/lafea/`):

- **"Load: Cantilever plate"** loads a 200 × 40 × 10 mm plane-stress plate, fixed on the left edge, with
  a −5 MPa end shear traction. It is built on the domain-first route and the 40 mm mesh qualifies.
- **"Solve + convergence study"** solves, then runs the three-level study (40 / 20 / 10 mm) on the tip
  deflection. The study passes (`MONOTONIC_CONVERGING`) and results are published.

Results against hand calculations:

| Quantity | FE | Hand | Difference |
|---|---|---|---|
| Tip deflection, mm (h = 40 / 20 / 10 mm) | −0.4993 / −0.5073 / −0.5082 | −0.5156 (Timoshenko beam) | 1.4% stiffer, as expected for a fully clamped edge |
| Max σx at the root | 150.16 MPa | 6PL/(t·d²) = 150.0 MPa | 0.1% |

A 5 mm level fails: it solves without producing current recovery, likely above the qualified solve size.
That is why the ladder starts at 40 mm.

- **L6:** the duplicate EMP.1 entry is hidden in the LAFEA tab.
- **L4:** LAFEA.6 (weld profile, not implemented) is hidden there too.
- **L1:** the "mock" demo button stays hidden, because it only leads to the refused route.

Covered by `e2e/lafea-example.spec.js`.

**2026-11-25: Shell-FE cross-check of WRC 537 (Phase 3, item 19).** The WRC calculator has a
"Run shell FE cross-check" button. It solves the same geometry with the LAFEA shell core
(`src/core/local-shell`, CST/DKT thin-shell triangles) in a Web Worker and compares stress intensity at
the 8 WRC points. The model is built in `src/app/lafea/nozzle-shell.js`:

- full circumference with clamped ends;
- a graded polar patch around the attachment;
- the attachment as a near-rigid plug (4 × T);
- P, Mc and Ml applied at the plug centre (Vc, Vl, Mt and pressure are not modelled);
- stresses extrapolated from the first two element rings to r0.

CAESAR II nozzle (γ 48, β 0.155), per unit load, maximum stress intensity:

| Load | Shell FE | WRC 537 | FE / WRC | Finer mesh (16 330 DOF) | Plug 8 × T |
|---|---|---|---|---|---|
| Ml 10 kN·m | 57.99 | 60.86 | 0.95 | 57.65 | 58.81 |
| Mc 10 kN·m | 145.62 | 103.87 | 1.40 | 147.98 | 149.55 |
| P 10 kN | 21.58 | 16.83 | 1.28 | 21.88 | 22.91 |

These are the values of 2026-11-26. Since 2026-12-22 (docs/SHELL-NORMAL-ROTATION.md section 5): Ml 68.49 (1.13), Mc 150.69
(1.45), P 21.65 (1.29). Since 2026-12-23, with the round attachment's plug 10 walls thick in place of 4 (owner's approval of
ADV/CCX's request; `ROUND_FE_OPTIONS` in src/app/wrc/vessel-fe.js): Ml 67.05 (1.10), Mc 154.44 (1.49), P 22.99 (1.37).

- **Mesh-independent:** the finer mesh changes the maxima by under 2%.
- **Plug stiffness:** a stiffer plug changes them by up to 6%.
- **Signs:** they agree at every significant point.
- **Where FE and WRC differ:**
  - Under P, FE puts the stress on the circumferential axis (C/D) and much less on A/B.
  - Mc stresses are higher in FE.

  Published FE studies of WRC 107/537 report differences of this kind, so the button reports a
  ratio and does not give a pass/fail.

`scripts/wrc-nozzle-fe-check.mjs` (about 2 min) freezes these values, the sign mapping and superposition.

Shell core tolerances: the Jacobi-PCG solve of a thin shell cannot meet the core's default 1e-8
equilibrium tolerances. The cross-check model therefore uses 0.5 N / 1e-6 for forces and 1e-5 for
moments. The core is unchanged.

**2026-11-26: Phase 5.1, fast first load.** The LAFEA workbench is now loaded only when it is needed.

- `src/app/main.js` no longer imports the standalone controller or `lafea-view.js` statically. A single
  cached `import()` (`loadLafeaModules`) fetches both the first time someone opens the LAFEA tab or the
  "Full EMP.1 workflow (advanced)" sub-tab. "Loading LAFEA…" shows meanwhile. A failed load shows the
  reason and a "Try again" button, and it does not affect the WRC calculator.
- The workbench mounts only once its tab is visible, as before, so it never lays out in a hidden root.
- `globalThis.LafeaEmpApp` keeps the same methods. `whenReady(viewId)` is new. The LAFEA view's
  `loadExample`, `solveExample` and `getState` now return promises, and `getController()` is null until
  the workbench has mounted.
- `scripts/bundle-size-check.mjs` (`npm run check:bundle-size`) walks the static imports of `index.html`
  in `dist/.vite/manifest.json`. It fails if they total more than 500 kB, or if the standalone controller
  is among them. CI runs it after `build`.

| First-load JS | Before | After |
|---|---|---|
| `main-*.js` (app and WRC calculator) | 48.5 kB | 43.6 kB |
| EMP1 WRC 537 table chunk (shared with LAFEA) | in the controller | 56.2 kB |
| `standalone-controller-*.js` | 1,942.7 kB | not loaded (1,886.7 kB, lazy) |
| **Total** | **1,991 kB** (gzip about 529 kB) | **99.8 kB** (gzip 38.6 kB) |

Verification: see the README test table. New e2e tests check that the Empirical tab loads without
requesting the controller, that it is requested when the LAFEA tab opens, and that a failed load can be
retried. The app e2e specs pass on both the dev server and the production build (`vite preview`).

**2026-11-26: Phase 5.2, FE cross-check of all six loads, plus a stress contour.** The shell-FE
cross-check (`src/app/lafea/nozzle-shell.js`) now takes Vc, Vl and Mt as well as P, Mc and Ml.

- **How they are applied:**
  - Vc and Vl are in-plane forces. Mt is a couple of tangential forces, because the shell elements have
    no drilling rotation.
  - All three are spread over the plug ring at 0.75·r0, weighted by the angle each node covers. That
    avoids an in-plane point load, which is singular in a membrane.
- **Signs:**
  - FE shear is reported in WRC's point convention: the (s, x) shear at A/B and its negative at C/D.
  - With Vc, Vl and Mt all mapped with sign +1, FE and WRC shear agree in sign at every loaded point.
    That also reproduces WRC's pattern (Vc and Mt add at A and subtract at B; Vl and Mt subtract at C
    and add at D).
  - WRC gives no normal stress for Vc or Vl, so their direction relative to P, Mc and Ml cannot be
    checked against WRC.

CAESAR II nozzle (γ 48, β 0.155), per unit load, maximum stress intensity, MPa:

| Load | Shell FE | WRC 537 | FE / WRC | FE shear / WRC shear at the WRC points | Finer mesh (16 330 DOF) | Plug 8 × T | Loaded at 0.5·r0 |
|---|---|---|---|---|---|---|---|
| Mt 10 kN·m | 7.38 (Dl) | 6.39 | 1.16 | 0.78–1.15 | 7.37 | 7.38 | 7.39 |
| Vc 10 kN | 2.63 (Cl) | 2.07 | 1.27 | 0.69–0.72 | 2.71 | 2.58 | 2.99 |
| Vl 10 kN | 0.76 (Du) | 2.07 | 0.37 | 0.35–0.37 | 0.77 | 0.79 | 0.75 |

These are the values of 2026-11-26. Since 2026-12-22 (docs/SHELL-NORMAL-ROTATION.md section 5): Mt 7.63 (1.19), Vc 2.51
(1.21), Vl 0.75 (0.36). Since 2026-12-23, with the round plug 10 walls thick: Mt 7.50 (1.17), Vc 2.44 (1.18), Vl 0.78 (0.38).

What the FE shows:

- **Mt:** for a rigid round attachment, the WRC torsion formula τ = Mt/(2π·r0²·T) is exact. FE averages
  within a few percent of it. Shell curvature makes it about 20% lower at A/B and 15% higher at C/D.
- **Vl (axial shear):** WRC assumes all of the load is carried by shear, τ = Vl/(π·r0·T). FE splits it
  into bearing stress on the loaded side (A/B, about 0.63 of WRC's τ) and shear on the flanks (C/D, 0.37).
  Classical elasticity for a rigid circular inclusion loaded in a flat plate splits the load the same way
  (more as bearing than as shear). So WRC overstates the stress intensity for Vl, here by about 2.7 times,
  which is conservative.
- **Vc (circumferential shear):** the shear at A/B is 0.7 of WRC's. A tangential load also bends the
  curved shell, giving ±2.3 MPa of bending stress at C/D, which WRC 537 does not include at all. The
  governing point moves from A/B (WRC) to C/D (FE). This bending depends on how the attachment carries
  the load (up to 14% between the modelling choices above), so it is reported, not frozen tightly.

The original plan assumed that "the shear-stress formulas are exact, so they should agree closely". That
holds for Mt only. The Vc/Vl differences are differences in kind, and the panel and the report say so.

**Contour:** the FE result now includes the element-average stress intensity of every ring element
between r0 and 2.5·r0. `src/app/wrc/fe-contour.js` draws it as SVG:

- two plots (outside and inside surface) with one sequential 8-band blue scale;
- the 8 WRC points marked, and a hover readout in the app;
- the same markup in the printed or downloaded report. The report now has an FE section (the 8-point
  table with FE σφ, σx and τ, plus the contour) whenever the FE run matches the current inputs.

It is drawn as a small SVG of its own, not with the workbench canvas renderer the plan suggested. That
renderer is part of the lazy-loaded LAFEA chunk (5.1), and the report needs static markup that prints.

**Checks:** the new `scripts/wrc-nozzle-fe-shear-check.mjs` (in `check:all`, about 2 min) checks:

- the solve is accepted;
- shear signs and shear-size bands at every WRC point;
- frozen maxima (±1%) and FE/WRC bands;
- superposition through the app path with all three loads together;
- the contour field.

`e2e/wrc-calculator.spec.js` checks the six-load comparison, both contour plots, the hover readout and
the FE section in the downloaded report.

**2026-11-26: Phase 5.3, LAFEA plate form.** The LAFEA tab has a "Set up a plate" form
(`src/app/lafea/lafea-plate.js`, `lafea-view.js`):

- a rectangular plate, or one with a central round hole;
- dimensions, E and ν;
- each edge's support (free, fixed, roller in x or y) and uniform normal and shear stress;
- the mesh size.

It builds the same domain-first model as the worked example. The hole is a HOLE loop of four clockwise
arcs, which the general mesher already supports. Inputs it cannot use are refused with a plain reason:

- supports that let the plate slide or rotate;
- a load on a fixed edge;
- a hole leaving under 5% of the plate;
- a result point outside the material;
- a mesh whose finest level would exceed about 4,000 elements.

**The mesher was too slow, so three core fixes were needed.** Meshing the plate with a hole took
9.5 s at 1,094 elements, and at h = 10 mm (1,960 elements) it ran for 376 s.

1. **`lawsonFlip` (`src/core/lafea-meshing/constrained-delaunay-t6.js`).**
   - *Problem:* it did one flip per pass, then rebuilt and re-sorted the whole edge index (about
     O(n² log n)).
   - *Fix:* the index and a heap of candidate edges are now kept up to date incrementally. It makes the
     same flips in the same order: the first violating edge in sorted key order.
   - *Evidence:* the meshes of 8 test cases are byte-identical, and 20 random triangulations match a
     copy of the original algorithm.
2. **Flip cycle guard (same file).**
   - *Problem:* the in-circle test uses an absolute 1e-12 threshold on a determinant of about 10⁶ here.
     On a nearly cocircular quad, both diagonals pass in floating point, and the flips alternate until
     the n² pass cap. On the small sub-meshes of interior refinement that cap is only a few thousand,
     so in one h = 14 mesh one edge was flipped 3,496 times, and which diagonal survived depended on the
     cap's parity.
   - *Fix:* an edge that has been flipped away 3 times can no longer come back. In exact arithmetic,
     a Lawson flip never brings back a removed edge.
   - *Effect:* the h = 10 mesh now takes 1.4 s instead of 376 s. Meshes without a cycle are unchanged.
     The h = 14 plate mesh changed, because its old result was a cap-parity artifact; both diagonals
     there are equally Delaunay.
3. **SHA-256 (`src/core/shared-primitives/canonical-json-sha256.js`).** Mesh custody hashes every
   artifact.
   - *Fix:* the hash now uses int32 arithmetic with hoisted constants, and the canonical-JSON writer
     builds its error-path strings only when it throws.
   - *Evidence:* identical to `node:crypto` on 700+ inputs, with the same error messages.

Together: mesh generation is 3–15× faster, and a solve plus a 3-level study of the plate with a hole
takes about 30 s. `check:all` still passes everything it passed before, so no frozen upstream mesh or
hash moved. `scripts/lafea-mesher-speed-check.mjs` keeps all of this.

**Kt result.** The default case is a 400 × 200 × 10 mm plate, d = 20 mm (d/W = 0.1), fixed on the left,
100 MPa on the right, mesh 40 / 20 / 10 mm.

| | FE | Reference | Difference |
|---|---|---|---|
| Kt (finest mesh) | 3.047 | 3.025, finite-width plate in tension (the cubic fit given in Roark's Formulas), gross section | +0.7% |
| Peak σ1 at the hole edge, h = 40 → 10 mm | 307.7 → 304.7 MPa | — | 1.0% change |
| End displacement (study point) | 0.20063 → 0.20070 → 0.20072 mm, MONOTONIC_CONVERGING | σL/E = 0.200 mm | +0.4% (the hole adds compliance) |

With mesh sizes 32 and 28, Kt was 3.023 and 3.052, and the studies passed.

**Finding: the study's result point cannot be the peak stress.**
- *What happens:* the hole edge is meshed by its curvature (15° arcs) at every level, not by h. Direct
  element stresses at or near the edge therefore move up and down by 1–2% between meshes.
- *Tried and dropped:* points at 1.002a, 1.25a and 1.5a passed the governed study on some ladders and
  were OSCILLATORY or DIVERGENT on others.
- *Plain plate:* the stress is exact on every mesh, so a stress point shows only rounding changes,
  which the study also calls OSCILLATORY.
- *Decision:* the automatic study point is the displacement at the most loaded edge, which converges
  steadily. Kt is read from the peak on the coarsest and finest mesh and compared with the reference.
  The strict classifier was not loosened.
- *Possible follow-up:* a mesh-profile option that ties the arc resolution to h would let a point at
  the hole edge itself go through the study.

**Checks:**
- `scripts/lafea-plate-form-check.mjs` (about 65 s) covers validation, the Kt case end to end and the
  plain plate against σL/E.
- `scripts/lafea-mesher-speed-check.mjs` covers the three core fixes.
- `e2e/lafea-plate.spec.js` drives the form in the browser, from validation through build and solve to
  Kt, and checks that the inputs are remembered.

**2026-11-26: Phase 5.5, inherited checks triaged (closes A3 and roadmap item 21).** All 128 checks that
`check:all` skipped as KNOWN were run again and sorted one by one. 13 remain on the list, each with a
plain reason in `scripts/known-upstream-failures.json`.

| What happened | Count | Examples |
|---|---|---|
| Fixed: the test was stale, the code was right | 18 | New `PRESSURE_RADII` input group and Undo wording (EMP1 layout, issue 1743); WRC 537 gate records that moved on upstream but stay BLOCKED; a mesh-quality fixture weaker than the tightened policy (aspect-ratio warning 5 vs 3); the new Convergence workflow step; closed-end pressure cases that must now say whether the axial load includes pressure thrust; a near-zero GCI fixture that no longer counts as near zero under the relative rule; a fake DOM missing `replaceWith` |
| Already pass, or pass with python3 | 5 | B01 registered route (54 runs) and metamorphic route (270 runs) need `python3` for their mesh generator: CI has it, and `check:all` reports them as SKIPPED where it is missing |
| Deleted | 92 | 75 cannot run here: they need modules, data or scripts that were not extracted (the combined-app facade, templates, LFEA, oracle data), upstream exact-head or clean-checkout gates, or `--base <sha>` arguments. 13 only assert upstream source shape (line-count ceilings, regexes on source text). 3 are aggregates whose parts run on their own. 1 tests the superseded V1 B02D polar mesh, which upstream replaced with V2 because V1 blocks T3/T6 quality by design |
| Kept as KNOWN | 13 | 10 real gaps (below); 2 too slow (the full B02D production runs: they timed out upstream and did not finish in 30 minutes here, so pass or fail is not established); 1 helper |

Another 16 files went with them: the source guard and benchmark-custody check that only read deleted
scripts, upstream runner scripts that only call deleted checks, and diagnostics nothing else uses. Four npm
scripts that ran deleted checks were removed. `lafea.4-contract-check` no longer imports the MITC
aggregate, so the CST/DKT shell contracts that the WRC FE cross-check relies on are checked again.

**Real gaps found (all upstream, none caused by this repo):**

| Gap | Affects the app? |
|---|---|
| **Jacobi-PCG stall.** On the slender fine-mesh cantilever (bucket-01) the sparse solver ends at residual 1.2e-8 against a 1.1e-10 target after 34,816 iterations; the plane-strain B-bar thick cylinder stalls the same way. | Possibly: a very slender plate in the plate form uses the same solver. The default and tested plates converge. |
| **B01 negative inputs accepted.** The direct LAFEA.3 route accepts an inverted T3 element and misplaced T6/Q8 midside nodes, and keeps a result accepted after its source changes (4 of 16 negative cases). | Not for app meshes: they come from the mesher, which has its own quality gate. A hand-imported mesh would get through. |
| **LAFEA.4 shell mesher with holes.** Quality blocks for flat and curved shells with holes; the curved-hole contract rejects its own point keys (4 checks). | No: only the full LAFEA.4 workbench uses it. The WRC FE cross-check builds its own nozzle mesh. |
| **Experimental MITC4 at t/L = 0.001** fails its own recovery-energy check (2 checks). | No: the shell FE uses CST+DKT. |
| **B02A definition drift.** The frozen B02A benchmark file was edited upstream after its freeze. | No. |

**2026-11-26: Phase 5.4, partly done: a PV Elite WRC 297 reference.** The only new data was a PV Elite 28
report for one 36-inch nozzle (914.4 × 10 mm) on a 2111 mm ID × 25 mm column shell, with a
1064.4 × 25 mm pad and all six sustained loads. PV Elite evaluated it with **WRC 297**, not WRC 537, so
it cannot be a WRC 537 benchmark: the two methods use different curves. The numbers are frozen in
`validation/emp1/pvelite28-wrc297-36in-nozzle/` (the PDF itself is not committed; `validation/**/*.pdf`
is now ignored), and `scripts/wrc-pvelite-wrc297-reference-check.mjs` checks what does not depend on
the method:

| Check | Result |
|---|---|
| PV Elite's 24 printed stress intensities (vessel at the junction and at the pad edge, nozzle at the junction) from its own summaries, using our Tresca function | all within 6 kPa (rounding of the printed summaries) |
| PV Elite's vessel stresses rebuilt from its printed WRC 297 coefficients | 24 of 24 terms: stress = **1.2 (shell SCF)** × coefficient × load / T² (P) or / (d·T²) (Mc, Ml), × 6 for bending; every implied coefficient within 0.0008 of the printed one |
| Sign of each load term (P, Mc, Ml; membrane and bending) at each of the 8 points, ours vs PV Elite | all 192 term-points (2 locations × 12 terms × 8 points): same sign wherever PV Elite prints a value, zero wherever it prints zero (Mc at A/B, Ml at C/D) |
| Shear from Vc, Vl and Mt | within 1% at all 16 points |
| Linear-γ vs log-γ interpolation, our WRC 537 | same governing point (Cu); 1.8% apart at γ = 21.6, 1.3% at γ = 42.7 |

**Why the stresses differ.** Two reasons, now separated:

1. PV Elite applies the 1.2 shell stress concentration factor from its input to every load stress. With
   Kn = Kb = 1 our results are 1.2 times lower for that reason alone.
2. With the same 1.2 on both sides, the rest is the method. WRC 297 and WRC 537 split the load between the
   two directions differently: at the junction PV Elite's stress normal to the plane is 1.4 to 2.9 times
   ours, while its stress parallel to the plane is 0.3 to 0.6 times ours. Per load term the ratio runs
   from 0.28 to 3.69.

Load-only stress intensity (pressure rows removed from PV Elite), both with the 1.2 SCF:

| Location | γ, β | PV Elite WRC 297 governing | Ours, WRC 537 governing | Ratio |
|---|---|---|---|---|
| Nozzle-to-shell junction (PV Elite adds the pad: T = 50 mm) | 21.6, 0.370 | 42.5 MPa at Bu | 30.6 MPa at Cu | 1.39 |
| Pad edge (T = 25 mm) | 42.7, 0.436 | 153.6 MPa at Cu | 86.4 MPa at Cu | 1.78 |

So for this nozzle our WRC 537 result is lower than PV Elite's WRC 297 result, and at the junction the
governing point is different. That is a property of the two methods, not an error found in either
program, but an engineer comparing the two reports should expect it. Both pad treatments are PV Elite's
WRC 297 choices: at the junction the pad is added to the shell, at the pad edge it is modelled as part of
a thick nozzle (t = 85 mm). Our runs use the same thickness and diameter at each location.

**What this does not settle.** Interpolated γ is still engineering judgement: the only external WRC 537
reference is still the CAESAR II case at γ = 48. 5.4 stays open for WRC 537 output from CAESAR II or
PV Elite.

**2026-11-26: Status & roadmap tab.** A third app tab shows, in the app itself:
- the direction set by the owner: a universal canvas plus an empirical local-stress solver that reads
  like a light FE app;
- what works today;
- 19 known issues (what happens, what to do today, fix status), filterable by area;
- 6 planned improvements, starting with finishing the UI;
- the roadmap in four stages (A canvas, B empirical solver on the canvas, C empirical and FE together,
  D wider coverage) and the decisions only the owner can make.

The content is plain data in `src/app/status/status-content.js`. `scripts/wrc-app-status-content-check.mjs`
checks its structure and that the facts it states (tabulated γ rows, the KNOWN-check count, the PV Elite
ratios) match their sources. `e2e/app-status.spec.js` checks the tab and its filter, and that it does not
load the LAFEA workbench.

**2026-11-27: reinforcing pads in the WRC calculator.** WRC 537 has no pad rule (the bulletin lists pad
guidance as future work). So the calculator uses the two-location practice that PV Elite uses:
- at the attachment, the pad is added to the shell wall on the outside: T = t − CA + t<sub>pad</sub>, with Rm
  the mean radius of that wall;
- at the pad edge, the shell alone is checked, with the pad diameter as the attachment.

Each location gets its own range checks and 8-point table. The governing value, envelope and code check take
the worse location, and the result and report label the method as practice, not a WRC rule. Evidence
(`scripts/wrc-pad-check.mjs`):

| Check | Result |
|---|---|
| Per-location geometry from PV Elite's raw inputs (shell ID 2111, T 25, nozzle 914.4, pad 1064.4 × 25) against its printed values | exact: D 2161 / T 50 / d 914.4 at the attachment, D 2136 / T 25 / d 1064.4 at the pad edge |
| Pressure hoop p·Rm/T against PV Elite's largest hoop pressure stress | 11 317 vs 11 320 kPa (0.03%) and 22 372 vs 22 372 kPa |
| Shear from Vc, Vl and Mt | within 1% at 16/16 points |
| Torsion alone, τ = Mt/(2π r0² T), by hand | exact at 8/8 points at both locations |
| No pad (blank or 0) | identical to the single-location result |
| Shell FE cross-check at the pad edge (pad as the rigid attachment), 36-inch example, all six loads | FE/WRC 1.19 at Cu, same governing point; 7 660 DOF, 21 s (1.17 before 2026-12-22, docs/SHELL-NORMAL-ROTATION.md) |

The check at the attachment (shell + pad) has no FE counterpart in the current shell model.

**2026-11-27: rectangular attachments (lugs).** The rules were read from the licensed WRC 537 PDF (printed
pages 13 and 17, Tables 6–8 on pages 31–32). Each load and stress component gets its own β, read on the same
curves as a round attachment:
- radial load: equations 28–30 with Table 6;
- Mc and ML: §4.2.2.4–5 with Tables 7 and 8;
- shear: equations 50–51.

§4.3 uses "the applicable values of γ and β" both to read each curve and in its stress formula, so each term's
own β appears in both places. The calculator reuses the verified Table 5 core for the signs and the
superposition.

Engineering judgement, labelled in the app and the report:
- Table 7/8 factors between printed rows are interpolated, linearly or in log γ (the user's choice) and in
  log(β1/β2), with factor 1 for a square (§4.2.2.2);
- the Table 6 K for a component (Nφ, Nx, Mφ, Mx) is used at every point where that component is evaluated.
  The round route reads different P curves at A/B and C/D, validated against CAESAR II.

Blocked: torsion on a lug (§4.3.4, "acceptable methods … are not available"), β1/β2 outside 0.25–4, Mc/ML
on a non-square footprint below γ 15 (Tables 7–8 start there), and any term β outside 0.05–0.5. A thin plate
welded straight to the shell (for example 300 × 25 mm, β1/β2 ≈ 0.08) is outside the range. A pad does not
change that at the lug itself.

Evidence (`scripts/wrc-lug-check.mjs`):

| Check | Result |
|---|---|
| Tables 6–8 in code vs the `docs/emp1` extraction | 116 values equal, parentheses (approximate rows) equal |
| Independent hand calculation at γ = 100, β1/β2 = 2 (every factor a printed value), all six terms of P, Mc, ML plus Vc, VL | σφ, σx, τ and SI at 8/8 points to 1e-9 |
| Square footprint vs round attachment with r0 = c/0.875 (equations 26–27), γ 62 | normal stresses identical at 8/8 points; shear V/(4cT) |
| Factor interpolation | exact at printed rows, 1 for a square, continuous through it, approximate rows flagged |

There is no external lug benchmark yet, and the shell FE cross-check has a round footprint only.

**2026-11-27: lug roadmap.** The Status & roadmap tab now lists 10 planned improvements in the
recommended order (details in NEXT-PHASE-PLAN.md):
1. interpolation spread for lugs;
2. a lug benchmark from the owner's licensed program (cases ready in `docs/LUG-BENCHMARK-REQUEST.md`,
   checked to be accepted by the calculator);
3. trunnions;
4. FE for lugs;
5. a code method for thin plate lugs;
6. then the UI finish.

**2026-11-27: PL-01, interpolation spread for lugs.** When a Table 7/8 factor used by a non-zero load is
interpolated, the lug is run again with the printed rows on each side of each bracket instead: lower or upper
β1/β2 row × lower or upper γ row, up to four corner runs. The curves are read exactly as in the main run; only
the factors change. The low–high governing stress is shown under the result and in the report, and flagged
when wider than 10% of the governing value. The corners show how much the judgement matters; they are not a
proven bound.

| Lug (shell OD 1500 × 12 mm, γ 62) | Spread of governing SI |
|---|---|
| 200 × 100 mm footprint (β1/β2 0.5), app example loads | 150.10–156.26 MPa, 4.0% (Table 7/8 ratios printed, γ interpolated) |
| 200 × 60 mm (β1/β2 0.3), Mc only | about 22%: flagged (the 0.25 and 0.5 rows of Table 7 differ a lot) |
| Printed factors only (γ 100, β1/β2 2), or a square footprint | no spread |

So narrow lugs under Mc are where the interpolation judgement matters most. They are the first candidates for
the lug benchmark (PL-02) and FE (PL-04).

**2026-11-27: PL-03, trunnions.** WRC 537 §4.2.2 describes a round attachment on a cylinder only by r0. It
has no solid/hollow or rigid/flexible selector (see `docs/emp1/WRC537_2013_Cylindrical_Attachment_Class_Authority.md`),
and §4.3.4 itself gives "a pipe" as the example round attachment. So a trunnion is the round route with its own labels:
- a solid bar or pipe choice, recorded but not changing the stress;
- a note that a hollow trunnion is treated as rigid;
- a pressure note without the opening-edge remark, since a trunnion does not open the shell;
- "stresses in the trunnion and its weld are not calculated".

`scripts/wrc-trunnion-check.mjs` confirms trunnion = nozzle at all 8 points on the γ = 5 hand calculation and the
CAESAR II case, and solid = hollow. Not done: entering the support load at the trunnion's free end and moving it
to the shell (the moment arm). Its signs need the WRC 537 Figure 2 axes checked first.

**2026-11-27: PL-04, FE for lugs.** `src/app/lafea/lug-shell.js` is the round nozzle model with a rectangular
footprint:
- rings run from the footprint edge out to a rectangle d = 1.5·max(c1, c2)/0.875 further out, so the
  footprint corners are mesh nodes;
- the footprint is a stiff plate (4× the shell thickness, as for the nozzle plug);
- all six loads go onto its interior nodes as statically exact forces about the centre: P uniform, Mc and Ml
  linear, Vc and Vl uniform, Mt as a couple. A long, narrow plug is not rigid, so a centre point load would bend
  it; spreading the load is also how WRC 537's rectangular solution applies it.

Stresses at A–D are extrapolated to the middle of each edge, with the same sign conventions as the nozzle model.
Every single load gives the WRC 537 sign at every point it loads; torsion (refused by WRC 537 on a lug) gives the
sign of WRC 537's round-attachment torsion at all 8 points.

FE / WRC, maximum over the 8 points, one load at a time (shell 1500 × 12, γ 62):

| Footprint | P | Vc | Vl | Mc | Ml |
|---|---|---|---|---|---|
| 200 along × 100 around (the app example, β1/β2 0.5) | 0.75 | 0.37 | 0.52 | 0.72 | 0.78 |
| 200 along × 60 around (β1/β2 0.3) | 0.68 | | | 0.64 | 0.83 |
| 100 along × 200 around (β1/β2 2) | 0.85 | | | 1.01 | 0.64 |
| 100 × 100 square | 0.80 | | | 0.74 | 0.67 |
| WRC-equivalent round plug, r0 = 50/0.875 (nozzle model) | 1.29 | | | 1.31 | 1.16 |

The table, the ratios below and the thin-plate example were re-recorded on 2026-12-22 with the shell core's repaired
rotation rule; the values before are in docs/SHELL-NORMAL-ROTATION.md section 5.

WRC 537 gives a square the stresses of the round attachment with r0 = c/0.875. With both stiff, FE does not. At
the middle of the square's edges it finds 0.57× the round plug's edge stress (Mc). The highest element next to
a corner is 1.42× the round plug's edge stress. So a stiff rectangle carries much of its load at the corners:
WRC 537 overstates the stress at the middle of a lug's edges and understates it at the corners.

The corner of a stiff rectangle is a stress singularity in a shell model, so the corner value is shown
separately and labelled mesh-dependent. Sensitivity, run once (too slow for every check run):
- mesh: 24 divisions and 15 rings (16 050 DOF, against 8 950) change the 8-point maxima by under 1.2%, but the
  corner value by 23–29%;
- plug stiffness: a 12×-thick plug lowers the 8-point maxima by 4–8% on the example, and by up to 13% on a
  28 mm wide thin plate.

On a real lug, the weld fillet sets the corner stress.

The FE route (`wrcFeReference`):
- **Compare.** The lug WRC 537 solves, at the pad edge when there is a pad. That includes a thin plate on a pad:
  the pad edge is still a WRC 537 case even when the shell + pad location is refused.
- **FE only.** A lug refused only for WRC 537's own lug limits: torsion, β1/β2 outside 0.25–4, Mc/ML below γ 15,
  or a term β outside 0.05–0.5. The panel and report then show the FE stresses alone, say why, and remind the
  user to enter a thin plate's weld footprint (plate thickness plus both weld legs).
- **Blocked.** Round attachments outside WRC 537, γ outside the curves, the length rules and input errors stay
  blocked.

Example: a 200 × 28 mm plate with torsion gives FE 225.70 MPa at Au, and its corner value is 482.60 MPa.

Checks:
- `scripts/wrc-lug-fe-check.mjs`: the mesh, the load resultants, signs, frozen maxima and ratios,
  superposition;
- `scripts/wrc-lug-fe-route-check.mjs`: routing, the thin plate, square vs round, report and contour;
- an e2e test for the FE-only route in the browser.

No simple torsion formula was added (see NEXT-PHASE-PLAN.md).

**2026-11-27: PL-06 part 1, one look, layouts and keyboard.** PL-06 (finish the UI) is split into three parts.
This first part covers the app shell, the WRC calculator, the plate form and the status page.

- **One look.** `src/app/theme.css` holds the colours, type and control styles. The calculator's and the status
  page's own variables point at it, and the plate form and example bar now use the calculator's inputs, buttons
  and 14 px text. The printable report keeps its own light styles.
- **Layouts.**
  - Laptop: the form and results stay side by side from 900 px wide, and the form takes at most 40% of the width.
  - Tablet held upright or phone: one column, with a strip under the app bar that keeps the governing result in
    view while the form scrolls. Its "Results ↓" button jumps to the results.
  - Phone: the form no longer runs 58 px off a 375 px screen (fieldsets and long dropdown options now shrink).
  - Tablet: the FE contour readout works by tap (pointer events), and an out-of-range γ, β or β1/β2 chip writes
    out its allowed range instead of only showing it in a tooltip.
- **Keyboard.**
  - The view tabs and the Empirical sub-tabs follow the ARIA tabs pattern. Only the open tab is in the Tab
    order; Left/Right/Home/End move between tabs; Enter opens one. Activation is manual because the LAFEA tab
    loads the large workbench.
  - "Skip to content" is the first stop on the page.
  - Each view is a link (`#LAFEA`, `#EMPIRICAL`, `#STATUS`) that works without a reload, and the browser tab
    title names the open view.
  - Load cases in the envelope table are buttons. After a redraw, the keyboard focus goes back to the case that
    was picked; leaving a box without a change no longer redraws the results.
  - The status page's section buttons move the focus to the section heading.
- **Screen readers.**
  - The results panel was one live region, so every keystroke re-read the whole table. Now one sentence is said
    once typing pauses, such as "Governing stress intensity 72.67 MPa at point Au." The FE run says when it
    starts and finishes, not every second.
  - The plate form's edge-table inputs had no names. Each now says its edge and quantity, for example
    "Left (x = 0) edge: support".
- **Bug fixed.** "Loading LAFEA…" stayed above the advanced EMP.1 workflow after it loaded.

Checks:
- new `e2e/app-ui.spec.js` (4 tests): tabs, links and skip link; the spoken result, the tablet strip and a phone
  with nothing wider than the screen; picking load cases from the keyboard; a name on every control of the
  calculator (four examples) and the status page;
- the plate spec checks every plate input has a name;
- the workflow spec checks the loading line is gone.

Still to do in PL-06:
- **Part 2:** help text on every input, and inch/lbf/psi units in the calculator and its report.
- **Part 3:** the LAFEA workbench and the advanced workflow. Move the custody and authority text into a
  "Technical details" drawer, use plain example defaults, and bring the same look and keyboard checks there.

**2026-11-27: PL-06 part 2, US units and help text in the WRC calculator.**

- **Units.** A case is shown in SI (mm, MPa) or US customary (in, psi). Calculations are unchanged: the case
  still stores lengths in mm and pressure and allowables in MPa, and `units` only chooses the display
  (`src/app/wrc/wrc-units.js`).
  - **Loads** keep their own units, now N, kN, lbf or kip and N·m, kN·m, N·mm, in·lbf, ft·lbf, in·kip or ft·kip.
    All factors are exact (1 in = 25.4 mm, 1 lbf = 4.4482216152605 N).
  - **Switching the system** converts the form and every load case's loads to the matching units (N ↔ lbf,
    N·m ↔ ft·lbf, N·mm ↔ in·lbf), so the physical case is the same. Back in SI, the boxes show the typed values
    again. US boxes show 7 significant figures, and a box left alone keeps its exact stored value.
  - **Follows the units:** the results, code check, envelope, live summary, the calculator's reasons and
    warnings (for example "Attachment OD must lie between 2.22 and 22.21 in"), the report, and the FE table,
    edge-peak text and contour. An inch shows one more decimal than a mm; a psi shows two fewer than a MPa.
  - **Saving:** the choice is saved with the case. An example opens in the units the user has chosen. Old
    cases open in SI.
- **Help text** under every input, linked with `aria-describedby` so screen readers read it with the input. The
  "Help text" box in the bar hides the lines and is remembered.
  - Each line says what the input is and how it is used.
  - Three facts in the load help are checked against the calculator: +P pushes the attachment into the shell
    (compressive membrane at A–D); Mc is largest at C or D; Ml is largest at A or B.
- **Also:** the panel now listens for changes on the bar too, so editing the case title is saved at once.

Checks:
- new `scripts/wrc-units-check.mjs`:
  - exact factors;
  - all six examples go SI → US → SI and give the same stresses;
  - formatting;
  - messages, report and contour in US, with SI text unchanged;
  - the three load-help facts;
- new `e2e/wrc-units-help.spec.js` (3 tests):
  - switching and typing in inches;
  - examples keep the units;
  - every input has a description, and the help toggle.

**2026-11-28: PL-06 part 3, the LAFEA workbench, the advanced workflow and the plate form.** Closes L5 (noisy
workbench screens) and the plate form's share of KI-09 (metric only). E6 (the advanced workflow's example) is
left as it is, pending the owner's decision (below).

- **One look.** `src/app/lafea/workbench.css` maps the workbench's colours onto the app theme: its own
  `--workspace-*` variables, then the panels, controls, stage buttons, tables and the main action of each step
  (the app's blue instead of teal and sky blue). The workbench marks many colours `!important`, so the overrides
  do too. Everything is scoped to `.app-view`: the original `lafea.html` page and its upstream tests see no
  change.
- **Technical details** (`src/app/lafea/tech-details.js`). A switch in the LAFEA example bar and above the
  advanced workflow, off by default and remembered. Off, the app hides:
  - the header's custody block and stage line;
  - the "N governed checks" lists, the technical-identifier and qualification-evidence drawers, and the
    advanced mesh evidence;
  - raw render codes and the "Scene Revision" line in the model view;
  - JSON paths and the Source/status column of the input tables;
  - the formula identity, source path and authority columns of the result table, and the solver-evidence line.
  On, everything shows where the workbench puts it. Working menus that share the workbench's custody style
  ("More actions", "Readiness and technical details", "Blocking evidence") are not hidden. The scope statements
  ("Authority: … does not calculate WRC 107/537 …") and the solver limitations stay visible, because they say
  what a result may be used for.
- **Keyboard and screen readers** (an audit of every control in both screens, then three upstream fixes):
  - the model view gave **every mesh element its own Tab stop**: 206 of the 297 Tab stops on the solved
    example, and thousands on a plate. The mesh is now one Tab stop (roving tabindex): arrow keys move between
    elements, Home and End jump to the first and last, Enter selects as before
    (`src/workspace/lafea-canvas/retained-mesh-overlay.js`);
  - the continuum formulation box had no name (`lafea-analysis-settings-view.js`);
  - the model view's drawing had no name; it is now "Model view: geometry, mesh, supports and loads"
    (`hybrid-viewport.js`);
  - everything else already had a name, and no control had a positive tabindex or a duplicate id.
- **Plate form.**
  - **Units:** SI (mm, MPa) or US (in, psi), as in the calculator, reusing `src/app/wrc/wrc-units.js`. The plate
    is stored and solved in mm, N and MPa; `units` only chooses the display. A box left alone keeps its exact
    stored value, so SI → US → SI shows the typed values again. The model is identical in both systems (same
    source hash, domain, mesh and study). In US the Kt example reads 15.75 × 7.874 in, a 0.7874 in hole and
    14504 psi on the right edge, and gives the same Kt = 3.047 (44195 / 14504 psi).
  - **Help text** under every input, the edge table and the result point, linked with `aria-describedby`. The
    "Help text" box shares its setting with the calculator.

**E6, the advanced workflow's example, is not changed.** "Run complete example" loads the γ = 5 qualification
sample (four pressure definitions, ten reference points, a 35.43 mm attachment). 19 checks are built on it,
including the γ = 5 hand calculation (Au 72.6728 MPa) that anchors the WRC 537 core, so making it plain would
cut that evidence. Owner decision 2026-11-28 (NEXT-PHASE-PLAN, decision 6): keep it, and treat the calculator's
six examples as the plain starting points. E6 is closed as "kept by decision", and PL-06 is done.

Checks:
- new `e2e/lafea-workbench-ui.spec.js` (3 tests):
  - workbench: technical details hidden by default and shown and remembered when ticked, the app's background
    and font, a name on every control, the mesh as one Tab stop with the arrow keys;
  - advanced workflow: the same switch, its menus still shown, a name on every control;
  - plate form: SI → US → SI, the build message and the mesh-size reason in inches, a help line on every
    input, the help toggle remembered;
- `scripts/lafea-plate-form-check.mjs`: units default to SI, the reason in inches (SI unchanged), and the units
  do not change the model;
- the upstream source checks on the three changed files still pass.

**2026-11-28: canvas step A1, the sketch of the WRC inputs (roadmap stage A).** The first step of the canvas
plan in NEXT-PHASE-PLAN, on the empirical track. The owner also set a rule: keep FE and empirical work apart
(a one-time FE run to build data or fit an approximation is fine).
- `src/app/wrc/vessel-sketch.js` draws two SVG views of the calculator's inputs:
  - **side view:** the shell along its axis with its wall (dashed), the ends (dashed when no length is given),
    the attachment at its station, a pad, and dimensions for OD, length, station, attachment and pad;
  - **end section:** the wall and the corrosion allowance (dashed), the attachment on top and a pad band, with
    the OD, the attachment width around and the pad width around.
- It is to scale except the attachment's height, which is not an input, and the caption says so. Missing
  inputs give a note instead of a guess: no length, no station, no attachment size, no shell.
- It is redrawn on every input, in the case's units (6 significant figures in SI, 4 in US), and printed in
  the report after the geometry table in black on white. Each view has a name for screen readers that
  states the inputs, and "Sketch" folds it away.
- The sketch only reads the case: the check confirms that the input and the WRC 537 results of all six
  examples are unchanged.
- The dimension lines (extension lines, arrowheads, a label that reads upright) are adapted from Pdf-Hub's
  `DimensionNode.tsx` (MIT). Nothing from React or Konva is used, and nothing is added to the first load
  apart from the sketch code itself.
- The status page's canvas row moves from "not started" to "partial", and the four canvas decisions
  (7–10 in NEXT-PHASE-PLAN) are on the page.

Checks:
- new `scripts/wrc-sketch-check.mjs` (in `check:all`): two named views for the six examples in SI and US with
  finite numbers only; the dimensions read the inputs (lug, γ = 5 case, pad); notes for missing inputs; input
  and results unchanged; the report holds the sketch in plain colours;
- new `e2e/wrc-sketch.spec.js` (2 tests): the default nozzle's dimensions and screen-reader name, redrawing as
  you type, US units, a lug in both views, folding away; no sideways scrolling on a phone.

**2026-11-28: canvas step A2, several attachments on one shell.** Owner decisions 7 and 8: the canvas lives
in the Empirical tab above the calculator form, and the model file is empirical only.
- `src/app/wrc/vessel-model.js`: a vessel is a shell and up to 20 attachments. An attachment joined with the
  shell is exactly the calculator's single case (`caseFor`), so the WRC 537 core is used unchanged. The shell
  holds what one shell shares (size, length, corrosion allowance, pressure, allowables, method settings);
  an attachment holds its name, type, size, pad, position along and around, Kn/Kb and load cases.
- The "Vessel" box above the form: a button per attachment, "+ Add attachment" (a copy a quarter turn round),
  "Delete attachment", the sketch, and with two or more attachments a table of each one's governing stress
  intensity, point, load case and code check, naming the highest. Picking an attachment loads it into the
  form; the focus stays on what was picked.
- Each attachment is checked on its own. WRC 537 does not cover two attachments close together, and the
  table caption says so; the spacing warning is A4 (decision 9).
- The position around the shell is new and used for the drawing only: the loads stay in each attachment's
  own WRC 537 axes (vessel axes are A5, decision 10).
- The sketch draws every attachment: in the side view (seen from the 90° side) as a stub up or down, or as a
  foreshortened footprint on the face (dashed behind the shell); in the end section turned to its angle. The
  selected one is highlighted and dimensioned, with its angle as an arc in the end section.
- Files: `*.vessel.json` (`lafea-emp-app/vessel/v1`); a `*.wrc.json` case from before opens as one
  attachment. The browser copy moves to the key `lafea-emp-app/wrc-vessel`; the old key is read once.
- The report is for the selected attachment, names it ("Attachment N1, one of 3 on this shell") and its
  sketch shows the whole shell.
- New example "Vessel: two nozzles and a lug" (the lug example's shell with N1, N2 and L1).

Checks:
- new `scripts/wrc-vessel-check.mjs` (in `check:all`): the six examples give the same stresses as
  one-attachment vessels (the γ = 5 hand calculation still 72.67 MPa); shell inputs shared and attachment
  inputs kept; add, remove, unique names, angles; US = SI for every attachment, including one not visited
  since the switch; vessel files round-trip, old case files open, others are refused; every attachment equals
  its own single-case result and the highest is named; the sketch and the report show all of them;
- new `e2e/wrc-vessel.spec.js` (2 tests): the canvas above the form; the worked vessel's table; picking from
  the table with the focus kept; shared and own inputs; add, rename, delete; kept after a reload; save to a
  file and open it again; an old case file opens as one attachment with the γ = 5 result.

**2026-11-28: canvas step A3, moving attachments on the unrolled shell.** Approved by the owner after A2 merged.
- `src/app/wrc/vessel-unrolled.js`: the outside of the shell cut along the top (0°) and laid flat, position along
  left to right, angle around top to bottom. Footprints and pads at true size (along × arc length around); one
  that crosses the 0°/360° cut is drawn at both edges. The strip is 150–300 px high: a long thin shell would be
  too thin to scale, so it is stretched around and the caption gives the factor. A grid of a round step along
  (at most 40 cells, in the case's units) and 15° around.
- `src/app/wrc/canvas-snap.js`, ported from Pdf-Hub (MIT, commit 74fcb94) as plain JS: the grid snap
  (`snapToOrthogonalGrid`, one spacing per axis), the one-axis lock (`applyOrthoConstraint`, weighed in pixels),
  lining up with another attachment within an 8 px capture radius (`findSnapTarget`, per axis, the angle the
  short way round), and their order from `resolveLineEndpoint` (lock, then another attachment, then the grid).
- In the panel, under the sketch: drag an attachment to move it (it is picked first); Shift holds one axis, Alt
  or the "Snap" box turns snapping off, Esc puts it back. A wobble under 4 px is a click, not a move. Where
  attachments overlap, the selected one is grabbed. The scale is held during a drag. Each attachment is a
  focusable element: the arrow keys move it to the next grid line, Shift+arrow a small step (1 mm or 0.1 in,
  1°); Enter picks it; the new position is announced. Tab goes through them in order.
- Moving sets the attachment's position along and angle around, the same two inputs as the form, which
  follows; nothing else changes. The angle is for the drawing; position along only enters the §4.5.2
  end-distance check. Positions are held between the shell's ends.

Checks:
- new `scripts/wrc-unrolled-check.mjs` (in `check:all`, 16 checks): the ported snaps behave as in Pdf-Hub;
  `snapMove`'s order, lock, snap-off rounding, the ends and the cut; drawing ↔ shell coordinates round-trip;
  the worked vessel to scale and a long pipe stretched with its caption; the grid step in SI and US; every
  attachment drawn, named, focusable and movable, N1 at 0° shown at both edges; the guides and readout name
  what it lined up with; moving N2 leaves its stresses and the other attachments unchanged, and too near an
  end the §4.5.2 check still applies;
- new `e2e/wrc-unrolled.spec.js` (2 tests): a real mouse drag lands on the grid and updates the form, table and
  sketch; lining up with an off-grid attachment on both axes; Shift; Esc during a drag; snap off; arrow keys,
  Shift+arrow, across 0°, focus kept, the announcement, Tab and Enter, kept after a reload;
- `scripts/wrc-app-status-content-check.mjs`: the canvas row says attachments move on the unrolled view, that
  sizes and loads are still typed, and that A4–A6 are still to come.

**2026-11-28: canvas step A6, a 3-D preview of the vessel.** Approved by the owner after A3 merged. View only.
- `src/app/wrc/vessel-3d.js`: meshes from the same inputs as the sketch, in mm, x along the shell and z up, an
  angle θ pointing along (0, −sin θ, cos θ) so 90° faces the first view as in the side view. The shell's
  outside and inside surfaces (short pieces along) and end rings; round attachments as tubes (a solid trunnion
  capped) and lugs as blocks, each starting exactly where it meets the shell or its pad and reaching the
  sketch's drawn height; pads as curved plates with their edge. Names at the tips, faint when behind the shell;
  "end 1" marks where positions are measured from. A sentence for screen readers says what it shows and from
  where.
- `src/app/wrc/software-3d.js`, ported from Pdf-Hub (MIT, commit 74fcb94) as plain JS on a 2-D canvas: the
  orbit camera, the perspective projection, the scene's centre and span, far-to-near drawing. Changed here,
  each found by looking at the result: the view fits the vessel's box on the canvas (Pdf-Hub's fixed distance
  left it a third of the width); the shade is mixed into the colour, not drawn transparent; a face's normal is
  the mean of its corners' (one corner's striped the shell); a positive tilt looks down (Pdf-Hub's signs put
  the eye below). Sorting alone let a big face of the shell cover a nozzle on top of it, so drawing is in
  layers, each far to near: the shell's faces turned away, parts behind it, its faces toward the eye, pads,
  then attachments on the near side (the shell is convex, so this is exact for parts standing on it).
- Panel: "3-D preview" is folded under the layout; opening it the first time fetches the module (a separate
  chunk; nothing imports it statically). It follows every redraw: typing, picking or moving an attachment.
  Drag or the arrow keys turn it (Shift: 5° steps), + and − zoom, Home or "Reset view" returns to the first view.

Checks:
- new `scripts/wrc-vessel-3d-check.mjs` (in `check:all`, 9 checks): the angle convention; every shell point on
  the outside or inside radius over the length; every attachment point on the shell (or pad) or at its top, on
  its own side; pads on the shell; solid trunnions capped; right is +x, up is +z, a positive tilt is from above,
  the vessel fits the canvas from three views; from above the top nozzle is drawn over the shell and the bottom
  lug under it, the reverse from below, layers in order and each far to near, a pad under its nozzle; the cases
  are not changed; the sentence in SI and US; no static import of the preview;
- new `e2e/wrc-3d.spec.js` (2 tests): nothing fetched until opened, then drawn (pixels differ from the
  background); keys, Home, drag, zoom and "Reset view"; follows the selection and typing; not fetched twice;
  fits a phone screen;
- `scripts/wrc-app-status-content-check.mjs`: the canvas row says A6 is done and only a view, and lists A4 and
  A5 as still to come.

**2026-11-28: the unrolled layout starts folded** (PR #23), like the 3-D preview, which takes about 500 px off
the Vessel box on a tablet.

**2026-11-28: canvas step A4, warnings on the layout.** Owner decision 9: the spacing warning uses an edge gap
of at least 2.5·√(Rm·T). WRC 537 has no spacing rule (§4.5), so the app names the rule as its own. It is a
warning only: each attachment is still checked on its own, and nothing is combined.
- `src/app/wrc/vessel-checks.js` reads the cases and never changes them:
  - **spacing:** each footprint (the pad where fitted) is a rectangle core grown by a radius: a lug is a core
    with r = 0, a round attachment a point with r = D/2. The edge gap between two of them is the gap between
    their cores less both radii, which is exact for these shapes. It is measured on the shell laid flat: along,
    and around as arc on the mean radius, the shorter way round (so across 0°/360°). Rm and T are the corroded
    shell's, from `deriveWrcGeometry`. An attachment with no position along is not checked, and the list says so;
  - **range:** an attachment the calculator refuses for some load case is flagged with the calculator's own
    reasons, each listed once: γ, β, the §4.5.2 length and end-distance rules, or input errors. Not calculated
    outranks too close.
- Panel:
  - a list above the sketch, in view while the layout is folded: not calculated (red ✕), too close or
    overlapping (amber !), no position along (note), or a ✓ line when every pair clears the limit. Nothing is
    listed for a single attachment: the results already explain it;
  - flagged attachment buttons say "not calculated" or "too close";
  - the unrolled view colours them, and their names for screen readers say why;
  - the table gains a "Nearest, edge gap" column, amber under the limit;
  - the report gives the selected attachment's nearest gap and the rule;
  - all of it updates live while dragging.

Checks:
- new `scripts/wrc-vessel-checks-check.mjs` (in `check:all`, 7 checks):
  - the limit, with a corroded wall;
  - edge gaps by hand: circles, rectangles, rectangle to circle, across 0° and the short way round, pads,
    touching and overlapping;
  - the worked vessel by hand. N2 moved to 2850 mm and 170° is 10.06 mm from L1, and both are flagged; also an
    overlap, and positions 0.5 mm either side of the limit;
  - β and §4.5.2 reasons, each given once;
  - no position along, and no length;
  - the messages in SI and US, and the report sentence with names escaped;
  - the view's classes and labels, with the cases and the WRC 537 results unchanged;
- new `e2e/wrc-vessel-checks.spec.js` (2 tests):
  - typing N2 next to L1 flags both on the list, buttons, table, layout and report; then N1 made too large is
    red with its reason; putting both back clears every flag;
  - dragging N2 onto L1 shows the overlap while it is still held, and Esc clears it;
- `scripts/wrc-app-status-content-check.mjs`: A4 done, the rule named as the app's and only a warning, A5 still
  to come, and decision 9 moved from open to made.

**2026-11-29: canvas step A5, loads in global axes.** Owner decision 10: CAESAR II's global axes, Y up, by
default, and configurable. The WRC 537 core does not change: it still takes WRC loads.
- `src/app/wrc/vessel-axes.js`:
  - the axes are shared by the shell: the vertical axis (Y or Z), the shell axis (±X, ±Y, ±Z from the station
    end) and the 0° direction, at right angles to the shell axis. The default is a horizontal vessel along +X,
    0° at the top (+Y). At angle θ, clockwise looking from the station end, the attachment points along
    n = cos θ·zero + sin θ·(axis × zero);
  - the conversion is P = F·n, Vc = −F·c, Vl = F·L, Mc = −M·L, Ml = −M·c, Mt = −M·n, with c = n × L. It gives
    exactly the WRC loads CAESAR II printed on the check case in `docs/emp1` (vessel along +Y, nozzle along +X)
    for all three load cases. It uses only n and L, so it does not depend on how the vessel sits in the global
    axes; but only that orientation has been checked against a piping program, and the texts say so. Pressure
    thrust is not added.
- Model: `axes` is a shell key; a load case may carry `global` { Fx … Mz } beside `loads`, in its force and moment
  units. `caseFor`, `normalizeCase` and the panel's `sync()` recompute `loads` from it, so the WRC loads follow
  the attachment when it moves and when the axes change. Unit switches convert both. Files keep both.
- Panel: a "Loads entered in" choice per load case (WRC 537 axes, or global axes, converted). Switching keeps
  the physical loads. In global mode the axes, the direction cosines (as CAESAR II shows them) and six global
  boxes appear, and the WRC boxes are read-only and show the result. A new example vessel, "Check case: CAESAR
  II loads in global axes", holds the check case's three load cases as CAESAR II imported them.
- Report: the loads as entered, the axes, the direction cosines and the conversion, under the WRC load table.
- The drawings still show every shell lying down, with 0° at the top.

Checks:
- new `scripts/wrc-vessel-axes-check.mjs` (in `check:all`, 7 checks):
  - CAESAR II's numbers exactly, three load cases;
  - the same nozzle at 90° from another 0° direction, and the whole set-up turned to Z up, give the same loads;
  - hand cases on a horizontal vessel: the top, side and bottom nozzles;
  - WRC → global → WRC every 15° on three set-ups;
  - the axes' defaults and repairs, and Y ↔ Z up;
  - the model: the check vessel's sustained case gives the γ = 48 example's stresses; moving, units and files;
  - the report;
- new `e2e/wrc-vessel-axes.spec.js` (2 tests): the check vessel shows CAESAR II's WRC loads read-only, follows a
  quarter turn and a typed global load, and the report lists it all; a case switched to global axes keeps its
  loads, Z up keeps the vessel horizontal, and switching back makes the boxes editable again;
- `scripts/wrc-app-status-content-check.mjs`: A5 done, CAESAR II with Y up and configurable, checked on one
  CAESAR II case only, nothing of stage A left to come, and decision 10 moved from open to made.

**2026-11-29: stage B, step B1, the vessel report.** Stage B (the empirical solver on the canvas) starts with
one report for the whole vessel. Nothing in the calculation changes.
- `src/app/wrc/wrc-report.js` is split into parts: `attachmentReportParts` gives an attachment's sections and
  limitations, and `buildWrcReportHtml` puts them in a page as before. The vessel report reuses the same sections,
  so both reports always agree.
- `src/app/wrc/vessel-report.js`:
  - the shell, with its corroded T, Rm and γ, pressure and allowables;
  - a summary table: each attachment's size, position, nearest edge gap, governing stress intensity, point and
    load case, and code check, with the highest marked; a verdict line (the highest, how many are calculated,
    and which fail the code check);
  - the checks on the layout and the spacing rule, named as the app's;
  - the unrolled layout in print colours, as a picture (`buildUnrolledHtml` gains `interactive: false`);
  - each attachment's full calculation, numbered under it (4, 4.1, …), with its own spacing sentence and, where
    used, its loads in global axes; the limitations once, for all.
- Panel: "Print vessel report" and "Download vessel report" under the attachments table (two or more
  attachments). The bar's report still gives the selected attachment alone.

Checks:
- new `scripts/wrc-vessel-report-check.mjs` (in `check:all`, 6 checks): the worked vessel (summary against
  `checkVessel`, the layout has nothing focusable, each section has its own report's governing line); too close;
  not calculated; allowables pass and fail; US units, global loads and escaping; the single report keeps its parts
  and the vessel is not changed;
- new `e2e/wrc-vessel-report.spec.js` (1 test): no vessel report with one attachment; with three, the download
  holds the summary, the warning, the layout and the three sections, and the bar's report is still one attachment;
- `scripts/wrc-app-status-content-check.mjs`: B1 done, the stress-map question (decision 11) open.

**2026-11-29: stage B, step B2, the method per attachment.** Nothing in the calculation changes.
- `src/app/wrc/vessel-methods.js`: `attachmentMethod` reads the calculator's results for an attachment:
  - every load case calculated: WRC 537 round (Table 5) or rectangular (§4.2.2, Tables 6–8), with how γ was read
    (the γ = 5 row, a tabulated row, or interpolated, shown amber), β or β1/β2, and "pad: 2 locations";
  - refused only through the calculator's FE-only route (a lug with torsion, β1/β2 outside 0.25–4, Mc or ML below
    γ 15, a term β): FE only, with those reasons; with some cases calculated, "WRC 537 rectangular / FE only";
  - otherwise not calculated, with the calculator's first reason.
- `vesselChecks` returns `methods`; an FE-only attachment is flagged `'fe'` (blue, dashed) rather than `'bad'`, and
  listed as "WRC 537 has no result (…); FE only".
- Shown in the attachments table (a Method column with the short reason, the sentence on hover and for screen
  readers), on the attachment buttons ("FE only"), on the unrolled view (label, tooltip, `data-method`) and in the
  vessel report (Method column and layout).

Checks:
- new `scripts/wrc-vessel-methods-check.mjs` (in `check:all`, 7 checks): the worked vessel; γ read as the γ = 5 row,
  a tabulated row (γ = 50) or interpolated; pad and trunnion; a lug with torsion FE only, and mixed load cases;
  a nozzle with β out of range not calculated with the calculator's reason; every example agrees with the
  calculator and no result changes; the view and the report;
- `scripts/wrc-vessel-checks-check.mjs`: the widened lug that A4 called not calculated is now FE only; a nozzle
  made too large still is, and both outrank too close;
- new `e2e/wrc-vessel-methods.spec.js` (1 test): the Method column; torsion on the lug turns it FE only on the
  table, button, list, drawing and report, and back;
- `scripts/wrc-app-status-content-check.mjs`: B2 done, FE only named for what it is.

**2026-11-29: stage B, step B3, the estimated stress map.** Owner decision 11: show a map between the 8 WRC 537
points, labelled as the app's estimate. Nothing in the calculation changes.
- `src/app/wrc/vessel-stressmap.js`:
  - at an attachment's edge (the pad edge where fitted): cos²ψ·SI(A, B) + sin²ψ·SI(C, D), with the larger of A
    and B and of C and D, on either surface, over every load case. A/B and C/D are not placed on a side (the app
    does not define which end A is), so the estimate is symmetric about the attachment. Its peak equals the
    governing SI;
  - away from the edge: decays as exp(−d/√(Rm·T)) to the bare shell's pressure membrane intensity; d is the edge
    gap on the shell laid flat, as the A4 spacing rule measures it (2.5·√(Rm·T) leaves 8% of the excess);
  - several attachments: the larger estimate, never the sum; none for attachments not calculated, FE only or
    without a position along.
- Drawn on the unrolled view under the grid and attachments, in 7 bands of the reference sequential blue ramp
  (below an eighth of the scale is bare shell), as row runs of 3 px cells; a legend in the case's units and the
  caption. On by default; "Stress map" hides it. The vessel report draws it in print colours, with a note in the
  layout and a line in the limitations.

Checks:
- new `scripts/wrc-vessel-stressmap-check.mjs` (in `check:all`, 7 checks): the edge equals the WRC 537 values and
  the peak the governing SI; the cos² blend, symmetry and the 0°/360° wrap; exp decay to p·Rm/T; no value inside a
  footprint and the pad edge as the start; the larger, not the sum, where zones meet; no map where nothing is
  calculated; the drawing, legend, caption and report, with no result changed;
- new `e2e/wrc-vessel-stressmap.spec.js` (1 test): drawn and labelled, follows a moved attachment and US units,
  hides and returns, and is in the vessel report;
- `scripts/wrc-app-status-content-check.mjs`: B3 done and not claimed as WRC 537, decision 11 made.

**2026-11-29: stage B, step B4, the probe and overlapping zones.** Nothing in the calculation changes.
- `vessel-stressmap.js`:
  - an attachment's zone is where its estimate is at least one band of the map (an eighth of the scale above the
    far field) above the far field; cells where two zones meet are drawn hatched and the pair is listed:
    "their estimated stress zones overlap … WRC 537 does not cover this; each is checked on its own and nothing is
    added." The list item is in the panel's checks (≈) and in the vessel report;
  - `probeAt` reads the map at a point: inside a footprint (pointing to the 8 WRC points), or the estimate, the
    attachment it comes from, the gap to that edge, and the zones covering the point; outside every zone no
    attachment is named.
- Panel: a line under the unrolled drawing follows the pointer (or a tap) and says, for example, "estimated
  107.8 MPa, from L1, 15 mm from its edge (its WRC 537 governing value: 153.38 MPa at Au, Case 1). Zones of N2 and
  L1 overlap here …". With the map hidden it asks for it, and the overlap stays listed.

Checks:
- new `scripts/wrc-vessel-probe-check.mjs` (in `check:all`, 4 checks): no overlap as given; N2 next to L1 overlaps,
  each overlap cell in both zones, hatched and keyed; the probe inside, at an edge (the WRC 537 value), between
  two zones and outside every zone, agreeing with `fieldAt`; the messages and report, no result changed;
- new `e2e/wrc-vessel-probe.spec.js` (1 test): the probe with the mouse, the hatching and listed overlap, the map
  hidden, and moved apart again;
- `scripts/wrc-vessel-report-check.mjs` and `e2e/wrc-vessel-checks.spec.js`: the checks list now also carries the
  overlap after the spacing warning;
- `scripts/wrc-app-status-content-check.mjs`: B4 done, overlaps named as outside WRC 537.

**2026-11-29: PL-07, evidence for interpolated γ (a one-time FE sweep for the empirical side).** The WRC 537
calculator does not change and runs no FE; FE built data once, as the owner allows.
- `scripts/wrc-gamma-sweep-run.mjs` (run once, about 30 minutes; not in `check:all`): the app's own nozzle shell-FE
  model with the cross-check's settings (plug factor 4), Rm = 1000 mm, γ = 15, 20, 30, 40, 50, 62, 75, 100 and
  β = 0.1, 0.2, 0.3, one load at a time (P, Mc, ML: the loads read on the curves). It stores the maximum stress
  intensity over the 8 points from FE and from WRC 537 in `validation/wrc-gamma-sweep/gamma-sweep-v1.json`.
- The test: at each interpolated γ, the FE/WRC ratio against the line (in log γ) between the ratios at the
  neighbouring rows (15, 50, 100). The FE model has no rows, so a poor interpolation shows as a jump. The criterion,
  fixed before the run: within 10%.
- Found:
  - **linear in γ (the default):** all 30 deviations negative, −0.8% to −15.4%: WRC 537 is at or above the FE trend,
    so the interpolation is conservative. The 10% criterion is **not met** at β 0.3, ML, γ 30 (−15.4%) and
    γ 40 (−13.2%), both conservative;
  - **log γ:** all 30 within −6.8% … +0.5%.
  - **coverage:** the FE model could not solve three thin-shell geometries (its iterative solver stalls, KI-13):
    γ 75 at β 0.1, γ 100 at β 0.2 and 0.3. So 30 of 45 interpolated points are tested, and γ 50–100 only at β 0.1.
    A first attempt with the FE module's default plug (20 × T, stiffer than the app uses) did not converge at all.
- Decision 12 for the owner: keep linear γ as the default, or switch to log γ.

Checks:
- new `scripts/wrc-gamma-sweep-check.mjs` (in `check:all`, 4 checks, no FE): the record is complete and its WRC 537
  values and tiers are what the calculator gives now; the three unsolved geometries and the 30 tested points; linear
  γ never above the FE trend by more than 1%, outside 10% only at the two points named; log γ within 10% everywhere;
- `scripts/wrc-app-status-content-check.mjs`: PL-07 states the findings as frozen, and decision 12 is open.

**2026-11-29: decision 12, linear γ stays the default.** The owner kept linear-in-γ interpolation as the default,
with log γ still selectable. Reasons: it was conservative at every point the sweep tested; no published source
prescribes either interpolation; and switching would lower some stresses by up to 15% on in-house FE evidence
alone, with γ 50–100 at β 0.2–0.3 untested. No calculation changes.
- `scripts/wrc-app-status-content-check.mjs`: decision 12 is recorded as made and no longer open, the calculator's
  default case uses linear γ, and log γ is still offered.

**2026-11-30: PL-08 step 1, incomplete Cholesky for the shell FE, and the γ sweep completed.** FE work only; the
WRC 537 calculator does not change.
- `src/core/lafea-linear-solve/incomplete-cholesky.js` (new): IC(0) on the diagonally scaled matrix, with a diagonal
  shift if a pivot breaks down. `pcg.js` takes it as an optional `preconditioner`, plus an optional `refinement` (aim
  tighter than required, keep the best true residual, stop on stagnation). Without them the Jacobi PCG is unchanged.
- The WRC nozzle FE model (`solveNozzleShell`) now uses it by default, through an execution option of
  `calculateLocalShell` (no change to model hashes). Measured on the γ sweep: the same FE stresses to 1e-4 at all
  63 points both solvers solved, 1.5–3× faster, and the three thin shells Jacobi could not solve now solve. One of
  them (γ 75, β 0.1) had in fact converged but missed the moment-equilibrium check by 2% (KI-11); the tighter solve
  passes it with a wide margin. The acceptance tolerances are unchanged.
- **Not fixed: KI-13.** On the slender continuum cantilever IC(0) reaches 3.3e-9 against a 1.1e-10 target (Jacobi:
  1.2e-8). Step 2, a direct sparse solve for small models, is the planned fix. The continuum solver is unchanged.
- **γ sweep v2** (`validation/wrc-gamma-sweep/gamma-sweep-v2.json`, about 25 minutes, one-time FE for the empirical
  side): all 24 geometries, so all 45 interpolated points. Findings: linear γ still never below the FE trend
  (−0.3% … −15.4%) and outside 10% only at β 0.3, ML, γ 30 and 40; log γ within −8.1% … +0.5% (worst β 0.3, P,
  γ 75, a new point). Decision 12 stands.

Checks:
- new `scripts/lafea-pl08-ic0-pcg-check.mjs` (7 checks): exact on a tridiagonal matrix, same answer as Jacobi with at
  least 2× fewer iterations on a 2-D Laplacian, invariant to diagonal scaling, the shift on Kershaw's matrix, the
  refinement and its stagnation stop, the Jacobi evidence keys unchanged, bad input fails closed;
- `scripts/wrc-gamma-sweep-check.mjs`: reads v2, checks v2 against v1, and asserts the 45-point findings;
- `scripts/wrc-app-status-content-check.mjs`: PL-08 step 1 done, the nozzle FE default is IC(0), KI-13 not claimed
  fixed; PL-07 states the 45-point findings;
- the frozen nozzle and lug FE checks (`wrc-nozzle-fe*`, `wrc-lug-fe*`) pass unchanged on the new solver.

**2026-11-30: PL-08 step 2, a direct sparse solve where the continuum's iterative solve stalls (KI-13).**
- `src/core/lafea-linear-solve/envelope-cholesky.js` (new): reverse Cuthill-McKee ordering and an envelope
  Cholesky, fail-closed on pivots, with a 3e7-entry memory bound checked before allocation.
- `src/core/local-continuum/solver.js`: when Jacobi PCG fails to converge, solve directly, then refine with
  compensated residuals (as the dense path does). Systems PCG solves are untouched. PCG now gives up after 2,000
  iterations without improvement (`stagnationLimit`, new and opt-in in `pcg.js`) instead of running to its limit.
- **The slender cantilever passes:** `lafea-bucket-01-cantilever-check.mjs` leaves the KNOWN list and runs in
  `check:all` (36 s; 328 s without the early exit). Its oracle's L4 `solverMethod` field changes from Jacobi PCG to
  Cholesky; the expected values do not. L4 deflection ratio 0.99760, monotonic with L1–L3.
- **The thick cylinder** now solves, but its check stops on a separate finding (strongly distorted Q8, ν 0.3,
  probe LAME-R90-T30-SX: oscillatory convergence). It stays KNOWN with that reason.

Checks:
- new `scripts/lafea-pl08-direct-solve-check.mjs` (5 checks): exact on a randomly numbered Laplacian with the natural
  bandwidth recovered, the same as a dense Cholesky on a random SPD matrix, disconnected parts and determinism,
  fail-closed cases, and the PCG early exit (stops a stalled solve, leaves a converging one unchanged);
- `scripts/wrc-app-status-content-check.mjs`: KI-13 fixed for the cantilever and not claimed for the thick
  cylinder; the cantilever no longer KNOWN; PL-08 step 2 done.

**2026-11-30: Phase 6 (PL-10), one project file and one report.** On the owner's go-ahead, with decision 13 as
proposed.
- **The Project menu** in the app bar:
  - **Save project / Open project…:** `*.lafea-project.json`, with a `wrc` section (exactly a vessel file) and a
    `lafea` section (the plate inputs). Each tab reads only its own. Inputs only. Vessel and pre-canvas case
    files still open. A wrong file is refused before the confirmation.
  - **Print project report:** Part A, WRC 537 (the vessel report as on its own, no FE); Part B, the FE
    cross-check (only if run on the current inputs; a ratio); Part C, the plate (results only if solved on those
    inputs). No number moves between parts.
  - **Export tables (CSV):** the vessel summary, every eight-point table, and the plate convergence study, in
    display units.
- **Saving or opening does not download the LAFEA workbench:** when the LAFEA tab was never opened, the plate
  inputs go through browser storage. The report and CSV modules load on first use. First load 262.2 kB (was
  254.5).
- **Refactors:**
  - `vessel-report.js` gains `vesselReportContent`; `buildVesselReportHtml` wraps it, with unchanged output;
  - `wrc-report.js` gains `feChapterHtml`;
  - the plate labels moved to `lafea/plate-labels.js` (re-exported);
  - `lafea-view.js` gains `setPlateInput` / `getPlateResult` and uses `project/plate-store.js` for its storage.
- **One deviation from the plan:** a single "Export tables (CSV)" item downloads every table (one file each),
  rather than a button per table.

Checks:
- new `scripts/wrc-project-file-check.mjs` (5):
  - round trip, with the same results;
  - the frozen vessel and case files open (`validation/project/`);
  - refusals;
  - separate sections;
  - plate comparison;
- new `scripts/wrc-project-report-check.mjs` (6):
  - Part A identical to the vessel report's summary, with no FE in it;
  - parts present only when due;
  - Part C only when solved on the current inputs;
  - headings;
  - CSV round trip in SI and US;
  - quoting and refused cases;
- new `e2e/app-project.spec.js` (4):
  - save, change, open, both tabs restored (LAFEA tab closed, then open);
  - report and CSV downloads;
  - a wrong file refused with nothing changed;
  - phone layout;
- `scripts/wrc-app-status-content-check.mjs`: PL-10 done, decision 13, KI-18 eased.

**2026-12-03: Phase 7 step 7.1, shell FE for every attachment.** The owner chose decision 14: one FE model per
attachment. FE work only; no WRC 537 number changes.

**What was built:**
- A "Shell FE for every attachment" box under the vessel table. It runs the existing single-attachment shell-FE
  cross-check for each attachment and load case, one at a time in the background.
- Progress ("Solving 2 of 3: N2, Operating… 12 s"), Cancel, and an option to run the selected attachment only.
- A table showing WRC 537 and FE governing stress intensity, the FE / WRC ratio, and the mesh, for every run on
  the current inputs.
- Runs that cannot be made, with the reason: WRC blocked, or a load case with no loads.
- **Session cache:** results are kept while the page is open, by geometry and loads.
  - The cache is shared with the single cross-check, so neither solves a case the other already solved.
  - An edit makes a row "not run"; undoing it shows the kept result again.

**Checks:**
- new `scripts/wrc-vessel-fe-check.mjs` (6):
  - every attachment × case is a run, with the single cross-check's own reference;
  - skipped runs with reasons, and the key ignores display units;
  - queue order, progress and cache (a second run solves nothing);
  - cancel and failures;
  - **WRC 537 results identical before and after** (vessel frozen);
  - **a real FE run through the queue equals the single cross-check:** N2 of the example vessel, WRC 58.64,
    FE 73.83 MPa at Du, FE/WRC 1.26, 10 070 DOF.
- new `e2e/wrc-vessel-fe.spec.js` (2):
  - one nozzle solved; the vessel table unchanged; the single check shows the same result without solving; an
    edit and its undo;
  - cancel on the whole vessel: nothing kept.
- `scripts/wrc-app-status-content-check.mjs`: decision 14, and the FE line on the status page.

**Not in this step:**
- 7.2, the FE field next to the estimate on the unrolled shell (done the same day, below);
- 7.3, the FE comparison in the reports (done the same day, below);
- 7.4, the benchmark page.

**2026-12-03: Phase 7 step 7.2, the FE field next to the estimate.** On the owner's go-ahead. FE work only: the
estimate's drawing, the WRC 537 results and the vessel are unchanged.

**What was built:**
- "Shell FE next to the estimate" on the unrolled layout draws every solved attachment's FE stress field on
  the shell, under the estimate. It uses the estimate's colours: a colour is the same stress in both, and FE
  above the estimate's top has its own colour.
- Each element shows the larger surface over the load cases solved. The caption gives the coverage, and says
  that the FE has no pressure or Kn/Kb and covers only a patch around each attachment.
- The probe reads both drawings at the same point.

**Checks:**
- new `scripts/wrc-vessel-fe-map-check.mjs` (7):
  - the envelope and coverage;
  - the shared scale, the "above" band, and the FE-peak scale without an estimate;
  - placement and the cut;
  - **direction: FE +s is the way the angle increases, for all 48 axes settings and angles tested**;
  - the probe;
  - the estimate's drawing unchanged by the new options;
  - a real N2 FE run: 1,280 elements, element peak 90.41 MPa (73.83 at the 8 points), estimate top 153.38 MPa.
- new `e2e/wrc-vessel-fe-map.spec.js` (1):
  - an empty message before any run;
  - N2 solved and drawn, with nothing to move;
  - the legend and coverage caption;
  - the estimate's HTML identical before and after;
  - the probe over both drawings, and far from every patch.
- `scripts/wrc-app-status-content-check.mjs`: the 7.2 line on the status page.

**2026-12-03: Phase 7 step 7.3, the FE comparison in the reports.** On the owner's go-ahead. FE work only: the
WRC 537 sections of both reports are unchanged, byte for byte.

**What was built:**
- Once any FE run is solved on the current inputs, the vessel report ends with a chapter of its own, "Shell FE for
  every attachment (finite elements, a comparison)", and the project report's Part B is that chapter.
- The chapter states the FE model's limits (KI-10) on the page, gives the coverage, lists every run (solved, not
  solved, or cannot be run with the reason) with WRC 537, FE and FE / WRC, draws the FE field on the unrolled
  shell, and gives each solved run's 8-point table.
- A result kept for inputs that have since changed is not reported.

**Checks:**
- new `scripts/wrc-vessel-fe-report-check.mjs` (7), including a real N2 run (FE / WRC 1.26);
- new `e2e/wrc-vessel-fe-report.spec.js` (1): the vessel and project reports before and after an N2 run;
- `scripts/wrc-app-status-content-check.mjs`: the 7.3 line on the status page.

**2026-12-04: Phase 8 step 8.1 (PL-09), "Certify Kt".** On the owner's choice to finish it as built, with
the verdict shown as the study gives it. The normal plate study, every WRC 537 number and every other frozen FE
result are unchanged.

**What was built:** a "Certify Kt" button in the plate form: a convergence study on the hole-edge peak, levels
from h = min(mesh size, d), the hole edge cut at 7.5° × h / d on each level (an optional, per-level arc angle in
the upstream study request; absent, definitions and hashes are unchanged). Before the study each level is meshed
once, and a nearby angle is used where the planned one leaves a poor element (7 of 13 plates tried).

**Findings:** the Kt example passes (Kt 3.0018 / 3.0387 / 3.0463, reference 3.0245); the same plate with d = 40
mm oscillates (3.1425 / 3.1541 / 3.1471) and a 100 × 50 mm plate with d = 20 mm diverges (3.6838 / 3.7069 /
3.7358), though its finest Kt is within 0.3% of the reference. A stress read at one point moves by about 0.5%
between nearby points (trial, 12 points per level), which is as large as the last change on the Kt example. So
KI-14 is eased, not closed: the next step is an averaged reading at the hole edge.

**Checks:** new `scripts/lafea-plate-kt-study-check.mjs` (about 5 minutes); a second test in
`e2e/lafea-plate.spec.js`; `scripts/wrc-app-status-content-check.mjs`.

**2026-12-15: decision 24 and step L1, paste a table of loads.** The owner decided the app is for their own jobs,
so time saved on a real job comes first. Step L1: a table copied from a spreadsheet or a piping program report
fills every attachment's load cases at once, in global or WRC 537 axes, with units in the headers and the load
type from a CAESAR II tag. It shows a preview first and refuses any bad row with its line number. Apply is one
undo step. CAESAR II's own check case, pasted in global axes, gives CAESAR II's WRC loads and the frozen result.
No calculation changes. Checks: `wrc-loads-paste-check.mjs` with 13 falsifiers (all killed), and
`e2e/wrc-loads-paste.spec.js` (3 tests). Details: HANDOVER §3.3zm.

**2026-12-16: step L2, allowable loads and what to change.** For the selected load case: the factor its loads can
be multiplied by before the code check fails, the largest of each load on its own (+ and −), and the first shell
or pad thickness at which every case passes (the shell over every attachment). The search is exact because the
check's worst ratio is convex in a factor on the loads; shown values are rounded down. No calculation changes.
Checks: `wrc-allowable-loads-check.mjs` with 13 falsifiers (all killed), and `e2e/wrc-allowable-loads.spec.js`
(3 tests). Details: HANDOVER §3.3zn.

**2026-12-16: decision 25 (pipe shoes) and its batch 1, foundations.** The owner wants pipe shoes checked as their
shoe workbook does (Kellogg line loads for the pipe, the weld group for strength), on a shoe built and edited in the
canvas and the 3D modeller; WRC 537 refused 7 of 8 standard shoes tried. The workbook is company copyright, so it
stays out of the repo: git ignores spreadsheets in validation/, Excel recalculates it into a private benchmark file
outside the repo (580 local-stress and 104 weld cases), and checks that need it are SKIPPED where it is absent (exit
code 78 in the check runner). A confidentiality check holds the workbook's identifying words only as hashes. Plan:
PIPE-SHOE-PLAN.md. Details: HANDOVER §3.3zo.

**2026-12-16: decision 25, batch 2a, the shoe and its weld outline.** A shoe is a list of plates; its weld outline's
line properties are worked out exactly for any arrangement, and the eleven arrangements A–K of the owner's workbook
are presets built from one consistent geometry each. Against the workbook (private, 102 cases): seven types equal it
to 1e-9; for A, F, J and K the workbook's own formulas do not follow from one geometry, and the check proves each
difference exactly. Type F (30" and up) matters on real sizes: its sustained longitudinal stress reads up to about 60 %
low but still passes. Checks: `shoe-outline-check.mjs` (10 falsifiers, all killed) and
`shoe-outline-benchmarks-check.mjs` (private). Details: HANDOVER §3.3zp.

**2026-12-16: decision 25, batch 2b, the Kellogg, weld and WRC 537 engines.** Local stress at the shoe and the pad's
edge (Kellogg line loads), the weld and the shoe's own section for any arrangement of plates, and the shoe through
WRC 537 as a second opinion. Against the owner's workbook (private): 1,916 stresses, every verdict and 1,392 weld-sheet
values equal it to 1e-9; its double-gusset section leaves out a parallel-axis term (conservative). Type F is three webs
of L1 (the owner's answer). Checks: `shoe-engines-check.mjs` (13 falsifiers, all killed) and
`shoe-engines-benchmarks-check.mjs` (private). Details: HANDOVER §3.3zq.

**2026-12-16: decision 25, batch 3a, the pipe-shoe calculator.** A "Pipe shoe" sub-tab on the Empirical tab:
- the pipe, pad, allowables, arrangement A–K and load cases go in;
- every case is checked by Kellogg, the weld and section, and WRC 537 as a second opinion;
- a criteria set (a·Sc + b·Sh per kind) ships labelled "Example, set your own" and is remembered as the owner's own;
- the case is saved in the project file.

Checks: `shoe-case-check.mjs` (12 falsifiers, all killed), `shoe-case-benchmarks-check.mjs` (private: 308 benchmark
cases give the workbook's numbers) and `e2e/shoe-calculator.spec.js`. Details: HANDOVER §3.3zr.

**2026-12-16: decision 25, batch 3b, editing the shoe on the plan view.**
- Plates are dragged on a 5 mm grid, moved with the arrow keys, added, removed and typed in a plate table.
- Undo and redo step through one edit at a time.
- Its own plates give exactly the arrangement's results.

Checks: `shoe-edit-check.mjs` (13 falsifiers, all killed) and `e2e/shoe-plan-edit.spec.js`. Details: HANDOVER §3.3zs.

**2026-12-16: decision 25, batch 3c, pasting loads and the allowable loads of a shoe.**
- A table of loads (the shoe's W WL WC, or global Fx Fy Fz from a restraint report) pastes in as load cases, as one
  undo step.
- Each case shows how many times its loads can be multiplied, and the largest W, WL and WC. The search is exact,
  because every stress grows with the loads.
- The weld and section now use load sizes, so an uplift never takes stress away.

Checks: `shoe-loads-check.mjs` (12 falsifiers, all killed) and `e2e/shoe-loads.spec.js`. Details: HANDOVER §3.3zt.

**2026-12-16: decision 25, batch 6a, many supports at once.**
- Paste the loads of every support of a job (by tag or node). Each support gets its verdict with the shoe on screen,
  the same as checking it alone.
- Worst first, and Open for the detail. The supports are saved with the case.

Checks: `shoe-supports-check.mjs` (11 falsifiers, all killed) and `e2e/shoe-supports.spec.js`. Details: HANDOVER
§3.3zu.

**2026-12-16: decision 25, batch 6b, one shoe over a list of pipe sizes.**
- Paste a size table: OD, wall, and optionally pad and plate sizes, in mm or inches.
- Each size gets its verdict with the shoe's load cases, the same as typing it in. On request, each size also shows
  how much more load it takes.
- Open puts a size into the shoe.

Checks: `shoe-sizes-check.mjs` (11 falsifiers, all killed) and `e2e/shoe-sizes.spec.js`. Details: HANDOVER §3.3zv.

**2026-12-16: decision 25, batch 6c, the pipe-shoe report.**
- Print or download a report holding every number on the screen with its method label: the inputs, criteria, each
  case's Kellogg, weld, section and WRC 537 results, the allowable loads, supports, sizes, methods and benchmark
  status.
- A browser test finds every number shown on the screen in the downloaded report.

Checks: `shoe-report-check.mjs` (10 falsifiers, all killed) and `e2e/shoe-report.spec.js`. Details: HANDOVER §3.3zw.

**2026-12-11: the local stress modeller lands (decision 23).** On the owner's go-ahead, PR #59 (stages 1–51) and
its follow-on stages 52–65 are merged as one PR: a separate page, `modeller.html`, with a 3-D feature graph,
OpenCascade solids (replicad, WebAssembly), placement on shell surfaces, welds, junction loads, a WRC 537 link and
shell FE of the welded pair, plus a native mesh hand-off with Gmsh outside the app. Reviewed before landing: no
WRC, EMP1 or frozen data changes; the modeller's γ = 5 case gives the frozen oracle at all 8 points to 1e-9; the
new joint's hand calculation re-derived; the main page's first-load JS 395.0 → 397.8 kB. Landing fixes: the CI
trigger on the feature branch removed, the two bridge checks moved out of the WRC checks, three lint warnings
fixed, records added. Still open: the native mesh CI steps cannot fail the build. Details: HANDOVER §3.3zl.

**2026-12-10: handover after the core, and the low-effort agents' plan.** The agent handover is brought up to date
(main at PR #57; 353 checks pass, 62 browser tests). The first six cards (K3, K4, K12, K13, K16, K18) were checked
against the built core and corrected where they did not match it. They are now in a step-by-step plan with four
waves and a review: docs/modelling-tool/LOW-EFFORT-PLAN.md. The corrections were the plate's supports, where the
sketch's CSS lives, and what K4, K12 and K13 need from the panels. Docs and card file only; no code changes.

**2026-12-08: modelling tool step C3, shared interaction; the core is ready.** The sketch's number box, selecting
and undo keys moved out of the WRC panel into the shared `interact.js`, driven by the adapter: its refusals come
from the adapter's fields and its writes go through the adapter's one writer. The sketch and undo e2e pass with no
edit to them. With C0 to C3 done, the cards K3 onwards can be handed to low-effort agents. No result changes.
Details: HANDOVER §3.3zk.

**2026-12-08: modelling tool step C2, the adapter contract.** Every drawing adapter is now a plain object with
one shape (scene, fields, value, commit, selected, snapshot), listed by path in a registry and checked against 8
rules on its fixtures, in SI and US: valid scenes, fields that agree, values that parse, no change to the model,
the same scene twice, read-only means no writer, a snapshot without the selection, a clean printed drawing. The
WRC sketch has its adapter; the panel moves onto it in C3. No result changes. Details: HANDOVER §3.3zj.

**2026-12-08: modelling tool step C1, the scene model.** The WRC sketch is now built as two scenes (items with
palette keys, the field each dimension edits, the attachment each other attachment selects) and drawn by a shared
renderer, byte for byte as before. Hit-testing and the keyboard order work on any scene. The falsifiers showed
the frozen drawings never covered an unnamed attachment or a rectangular one on the shell's face; 10 variant
fingerprints taken on main first now cover them. No result changes. Details: HANDOVER §3.3zi.

**2026-12-08: modelling tool step C0, the falsifier harness.** On the owner's approval of the spec (decision 22):
falsifiers that break code in memory and must see the check fail (killed, survived, stale, crashed); a card file
for every package with its allowed files and criteria; a coverage check (every built package's falsifiable
criteria have a falsifier); `wp-scope` for a work package's changed files. The K1/K2 checks got 12 falsifiers;
the harness and coverage checks 10 more; all 22 are killed. Two weak spots found by them are fixed. No app code
changes. Details: HANDOVER §3.3zh.

**2026-12-08: the modelling tool as a spec.** On the owner's request, docs/SHARED-DRAWING-PLAN.md is rewritten as a
spec: invariants tied to their checks, a core (C0 falsifier harness and scope guard, C1 scene model, C2 adapter
contract, C3 shared interaction) for a high-effort agent, then work packages K3–K18 that a low-effort agent can
carry out from the card, each with allowed files, numbered criteria, tests and falsifiers. The owner approved it
with the four recommended answers (decision 22). No code changes.

**2026-12-08: shared drawing step K2, undo and redo.** On the owner's go-ahead: Undo and Redo (buttons, Ctrl+Z, Ctrl+Y)
for every change to the WRC inputs: typing (one box is one step), the sketch, a drag, adding or deleting, the
units, an example or a file. Selecting is not a change, and the steps are not saved (the owner's answers 3). Going
back takes the same path as opening a file. Nothing in the calculator, FE or the drawings changes. The undo stack
is `src/app/sketch/history.js`, engine-free, for the LAFEA side too. Details: HANDOVER §3.3zg.

**Checks:** new `scripts/wrc-sketch-history-check.mjs` and `e2e/wrc-undo.spec.js`; the source guard; the status check.

**2026-12-08: shared drawing step K1 (decision 21).** The owner asked for one SVG drawing tool for the WRC and LAFEA
sides, planned with an agent as steps K1 to K11 (docs/SHARED-DRAWING-PLAN.md), with the recommended answers to its
five decisions. K1: the drawings are frozen by fingerprint, then the drawing pieces and the snapping move, unchanged,
to `src/app/sketch/`, a folder that imports no engine code. Nothing on screen or in any report changes. The stage A
roadmap is reworded: one drawing tool, each engine with its own model and file. Details: HANDOVER §3.3zf.

**Checks:** new `scripts/wrc-drawing-freeze-check.mjs` and `scripts/wrc-sketch-kit-source-guard.mjs`; the status
check.

**2026-12-08: canvas steps S1 and S2, select and edit on the sketch.** On the owner's go-ahead: a click on another
attachment in the sketch selects it, and a double-click on a dimension opens a number box that writes to the same
form box, so units, checks, results and saving are as if typed in the form. The printed sketch is unchanged.
Nothing in the calculator or FE changes. Details: HANDOVER §3.3ze.

**Checks:** `scripts/wrc-sketch-check.mjs` part 6; a third test in `e2e/wrc-sketch.spec.js`; the status check.

**2026-12-07: the sphere benchmark request.** On the owner's go-ahead: 3 cases (S1 a nozzle on one chart, S2 a
trunnion on a head, S3 a nozzle between charts) in `docs/SPHERE-BENCHMARK-REQUEST.md`, frozen with our own results
before any outside run, and a sphere card in Benchmarks that says the outside benchmark is requested. Nothing in the
calculator changes. Details: HANDOVER §3.3zd.

**2026-12-07: step E5, hold at the last plotted point of a curve (decision 20).** On the owner's choice of spheres
and cylinder: an optional setting, off by default, reads a curve past its plotted range at its last plotted point,
lists every held read and labels the result as judgement. Off, nothing moves. The empirical core and FE are not
touched.

**Checks:** new `scripts/wrc-curve-end-check.mjs` (7 checks) and `e2e/wrc-curve-end.spec.js`; the status check
(decision 20). Details: HANDOVER §3.3zc.

**2026-12-06: step E4, allowables by load type (decision 19).** On the owner's go-ahead, as proposed: each load
case can be Sustained, Occasional (× k = 1.2) or Operating / expansion, each with its own limits; no type keeps the
old rule, so no saved result moves. The type picks the limits only. FE is not touched.

**Checks:** new `scripts/wrc-load-types-check.mjs` (7 checks) and `e2e/wrc-load-types.spec.js`; the status check
(decision 19). Details: HANDOVER §3.3zb.

**2026-12-06: step E3, Kn and Kb from WRC 537 Appendix B (decision 18).** On the owner's go-ahead, as proposed:
typed values stay the default, so no saved result moves; "From fillet radius" works out Kn (eq. B.54) and Kb
(eq. B.56) from r/T, read from the licensed PDF; both directions are multiplied (conservative). The method
document's formulas, from a secondary copy, were wrong and are corrected. FE is not touched.

**Checks:** new `scripts/wrc-appendix-b-scf-check.mjs` (11 checks) and `e2e/wrc-appendix-b-scf.spec.js`; the status
check (decision 18). Details: HANDOVER §3.3za.

**2026-12-06: step E2, the pressure stress: thin shell or thick wall (Lamé) (decision 17).** On the owner's
go-ahead, as proposed: thin shell stays the default, so no saved result moves; the radial stress is named in the
note, not added; PL and Pm keep the membrane stress. FE is not touched.

**What was built:** a "Pressure stress" choice (a shell key); the Lamé stress at each surface for cylinders,
spheres and heads; the note, report rows and limitation lines follow the choice.

**Checks:** new `scripts/wrc-lame-pressure-check.mjs` (10 checks) and `e2e/wrc-lame-pressure.spec.js`; the status
check (KI-05 eased, decision 17). Details: HANDOVER §3.3z.

**2026-12-05: step E1, spherical shells and heads from WRC 537 section 3 (decision 16).** On the owner's go-ahead,
after they asked that the empirical module lean on the bulletin rather than FE. No cylinder result moves (the γ = 5
case is still Au 72.67 MPa), and FE changes no empirical number.

**What was built:** a Shell choice (cylinder, sphere, ellipsoidal head by §3.5.3, torispherical crown as common
practice); the section 3 curves read from the licensed PDF with each curve's plotted U range; rigid and nozzle
charts, interpolated between nozzle charts as labelled judgement; Tables 1–3; the panel, report, vessel report and
CSV for spheres. Refused with a reason: non-square lugs, torsion on a square, off-grid γ or τ, U past a curve,
global-axes loads.

**Checks:** new `scripts/wrc-sphere-check.mjs` and `e2e/wrc-sphere.spec.js`; the spherical source check now also
asserts the v2 record; the status check. Details: HANDOVER §3.3y.

**2026-12-05: Phase 8 step 8.3, plane strain in the plate form (decision 15).** On the owner's go-ahead, with
decision 15 as proposed (plane strain first). LAFEA only; no WRC 537 number moves, and plane-stress plates build
exactly the model they did.

**What was built:** an "Analysis" choice (plane stress / plane strain) in the plate form; results name it, and
plane strain shows σz = ν(σx + σy). It uses the core's displacement plane-strain element, not B-bar: on the Kt
example B-bar gave Kt 2.940 and a DIVERGENT study, the displacement element 3.062 and a passing one (plane stress
3.047). The displacement element needs ν below 0.45, and the form says so. Old project files open as plane stress.

**Checks:** new `scripts/lafea-plate-plane-strain-check.mjs` (closed-form uniaxial strain to 1e-9, the Kt example in
plane strain, old plates unchanged); the project-file, project-report and status checks; a third e2e test in
`e2e/lafea-plate.spec.js`. Details: HANDOVER §3.3x.

**2026-12-05: Phase 8 step 8.2, the distorted-Q8 finding diagnosed.** On the owner's go-ahead, with option 1
(reclassify with evidence). No code under `src/` changes, and no WRC 537 or FE number moves.

**Finding:** in `lafea-plane-strain-bbar-lame-check.mjs` probe LAME-R90-T30-SX on the strongly distorted Q8 mesh is
OSCILLATORY because it is still pre-asymptotic: its errors on L2–L4 are −5.3e-5, −6.0e-5 and −2.1e-5 MPa (at most
0.006% of the hoop stress, against 6% allowed). Not the probe mapping (exact to 1e-14), not recovery (Gauss-point
errors fall about 10× per level), not the element (every other probe on that mesh converges). The h² error term
nearly cancels there, so the h³ term matters down to h ≈ 11.5 mm. With a fifth level (h 1.25 mm) it is
MONOTONIC_CONVERGING. Details: HANDOVER §3.3w.

**Changes:** new `scripts/lafea-q8-distortion-diagnosis.mjs` (a diagnosis, not in `check:all`); the check's reason
in `scripts/known-upstream-failures.json`; KI-13 and a decision on the status page;
`scripts/wrc-app-status-content-check.mjs` asserts them.

**2026-12-04: Phase 7 step 7.4, the Benchmarks section.** On the owner's go-ahead. Read-only: no calculation code
changes, and no WRC 537 or FE number moves.

**What was built:**
- A "Benchmarks" section on the Status & roadmap tab with five cards: CAESAR II nozzle (γ 48.03), γ = 5 hand
  calculation, PV Elite 36-inch nozzle (WRC 297), the γ sweep, and the lug shell-FE model. Each gives the source,
  what is compared, the result, the tolerance, the checks that guard it, the frozen file and the date.
- Each card says only what its check asserts. The owner chose (2026-12-04) to show FE figures no check holds as
  "measured once, not re-checked": FE / WRC 1.17 at the 36-inch pad edge (this file, 2026-11-26), and the four lug
  footprints' FE / WRC 0.50–0.89 with the corner's +21–28% from 16 to 24 divisions (2026-11-27).
- Corrections to the plan's wording, found by reading the checks: the CAESAR II tolerance is 3% per point (2.0% is
  the measured worst point); the PV Elite check does not assert the stress ratios; Au = 72.67 MPa is held by the
  post-authority γ = 5 reference and its refreeze script, not the full-Table-5 hand calculation (a historical
  vector, Au 72.18); the lug route check compares FE with FE.

**Checks:**
- new `scripts/wrc-benchmark-page-check.mjs` (8): every number re-derived from its frozen file, its check's
  output, or the band in its check's source; each named check exists, runs in `check:all` and is not KNOWN;
  altering any of four sample numbers makes it fail;
- `e2e/app-status.spec.js` (3, one new): the five cards, every check "runs in CI", the "measured once" lists, and
  the tab still loads without the LAFEA workbench;
- `scripts/wrc-app-status-content-check.mjs`: five cards, KI-01 and stage C point to the section, the decision.

## Roadmap

Ordered by value to an engineer using the Empirical calc. Sizes: S = under ½ day, M = 1–2 days, L = 3+ days.

### Phase 0: stop the bleeding (S, ~1 day)
1. Fix L1: un-hide the LAFEA demo button (or give LAFEA its own "Load example").
2. Fix A1: set a base font in `src/app/app.css`.
3. Fix E9: copy the missing `validation/emp1/wrc537-2013/*.json` and make the route-qualification script run.
4. Add the numeric WRC scripts (refreeze, CAUX comparison, route qualification) to `check:all`, so that a wrong stress fails the run.
5. Add CI (build, boundary check, `check:all`) and a GitHub Pages deploy.

### Phase 1: make the Empirical calc usable for real jobs (M–L, ~1 week)
6. **Plain input form** (E3): one panel with
   - shell OD, thickness and corrosion allowance;
   - attachment OD, cylinder length and attachment position;
   - P, Vc, Vl, Mc, Ml and Mt in WRC axes, with units;
   - Rm, T, γ and β shown live, with green or red range badges.

   It writes into the existing governed source, so all the checks stay.
7. **One "Calculate" button** (E5): runs load transfer → section → local in order. The current per-stage buttons move under "Advanced".
8. **Show why it is blocked** (E1): map each reason code to a sentence and a fix, for example "γ = 49.5; WRC tables are exact only at γ = 5, 15, 50…; use interpolated γ".
9. **Interpolated-γ results as a selectable route** (E2). Label it clearly as "Interpolated γ, engineering judgement, not WRC-source", and show the CAESAR II 2% comparison as evidence. This is the single change that makes the calc useful for most real geometries.
10. **Calculation report** (E4): a printable HTML/PDF page with
    - inputs and derived γ/β;
    - the WRC figures and curve values used;
    - the 8-point stress table (membrane, bending, total, stress intensity);
    - the governing point, limitations and the reviewer sign-off.
11. **Save and load** (E7): autosave to localStorage, plus "Save case / Open case" as a JSON file.

### Phase 2: widen the Empirical method (L, 2–4 weeks; each needs source data and validation)
12. Pressure stress (zero-ΔP is the current limit) and a Kn/Kb stress-concentration input.
13. Code check: PL / PL+Pb / PL+Pb+Q against S, 1.5S and 3S, with user-entered allowables.
14. Spherical shells (WRC 537 spherical tables).
15. Rectangular attachments (lugs) and reinforcing pads: done 2026-11-27 (FE cross-check for lugs still open).
16. A batch of load cases (sustained, operating, occasional) with an envelope table.
17. More benchmarks: at least 3 more CAESAR II / PV Elite cases across γ = 10–300 and β = 0.05–0.5.

### Phase 3: LAFEA (L; decide whether it is worth it)
18. Fix L2/L3 so that one example model goes all the way: load → mesh → solve → contour plot.
19. Use LAFEA as a **cross-check** for the Empirical result, with the same nozzle-on-cylinder case solved by shell FE (LAFEA.4). This is the natural link between the two tabs.
20. Hide or remove LAFEA.6 until it exists. Remove the EMP1 entry from the LAFEA stage bar.

### Phase 4: housekeeping (M, ongoing)
21. Triage the 90 stale upstream checks: fix, update or delete each, then shrink the known list to the real gaps.
22. Split the bundle: load the FE solver and meshers only when the LAFEA tab opens (target: Empirical first load under 500 KB).
23. Trim the custody/authority UI text from the main screens into a "Technical details" drawer.

### Suggested order
Do Phase 0, then items 6–9 (the Empirical tab becomes usable on real γ), then 10–11 (reports and saving). After that, decide between Phase 2 (more methods) and Phase 3 (LAFEA) based on which jobs come in.
