# Handover report: LAFEA + Empirical/WRC

> **Current entry point: [AGENT-HANDOVER.md](AGENT-HANDOVER.md) (2026-11-30).** In this file, the component notes
> in §3 (3.1 … 3.3p) and §3.4 are kept current. §1, §2 and §4–§7 describe the state on 2026-11-26 and are history.
> §8's rules are restated, complete, in AGENT-HANDOVER.md §3.

Written 2026-11-26 at the end of the first agent's sessions. `main` is at `d15e7e5`, CI is green and Pages is
deployed. Read this file, then [NEXT-PHASE-PLAN.md](NEXT-PHASE-PLAN.md) and
[AUDIT-AND-ROADMAP.md](AUDIT-AND-ROADMAP.md).

- **Repo:** https://github.com/reallakshman19/LAFEA-Empirical-WRC (public)
- **Live app:** https://reallakshman19.github.io/LAFEA-Empirical-WRC/
- **Local checkout:** `D:\CodeE\LAFEA and Empherical`. Windows 11, Node 22, Git Bash and PowerShell.
- **Upstream source:** [reallakshman19/Advanced_Analysis](https://github.com/reallakshman19/Advanced_Analysis) at
  `11eca8e40`. A git-ignored clone is in `_source/`, and the extraction scripts are in `_tools/`.

## 1. What the app is

A Vite 7 vanilla-JS app (ES modules, `base: './'`, no runtime npm dependencies) with two tabs:

| Tab | Code | State |
|---|---|---|
| **Empirical / WRC** (default) | `src/app/wrc/` | WRC 537 calculator for cylinders with round attachments. Has an "advanced" sub-tab with the full EMP.1 workflow. |
| **LAFEA** | `src/app/lafea/` and the upstream workbench | Local FEA workbench, with a working cantilever example. |

Most of `src/` (490 modules) is extracted upstream code. **New code written here** is only:

- `src/app/` — `main.js`, `app.css`, `theme.css`, `ui-tabs.js`, `wrc/*`, `lafea/*`, `status/*`;
- `scripts/wrc-calculator-check.mjs`, `scripts/wrc-nozzle-fe-check.mjs`, `scripts/run-all-checks.mjs`, `scripts/known-upstream-failures.json`;
- `e2e/wrc-calculator.spec.js`, `e2e/lafea-example.spec.js`;
- `.github/workflows/ci.yml`, `.github/workflows/pages.yml`, `.gitattributes`, `index.html`, and the docs.

## 2. Commit history

| Commit | What |
|---|---|
| `4eedc72` | Extracted the import closure of the upstream standalone LAFEA entry, plus EMP1 |
| `8efba1b` | Recorded the 128 known upstream failures, with reasons |
| `4bf669a` | WRC 537 calculator, Phase 1 (the default Empirical view) |
| `1caffcf` | WRC Phase 2: pressure, Kn/Kb, allowables code check, up to 20 load cases |
| `87d2b07` | LAFEA: working example (cantilever, through convergence to published results) |
| `37f9876` | WRC shell-FE cross-check, using the LAFEA shell solver in a Web Worker |
| `f34db44` … `d15e7e5` | CI and the GitHub Pages deploy, the CI fixes, and the Phase 5 plan |

## 3. Components in detail

### 3.1 WRC 537 calculator (`src/app/wrc/`)

- **`wrc-calc.js`** — the pure calculation.
  - `calculateWrc537(input)` wraps the EMP1 core: `buildEmp1Wrc537InterpolatedTable5Ordinates`,
    `evaluateEmp1Wrc537CylindricalTable5` (takes Kn and Kb) and `emp1Wrc537PlaneStressIntensity` (Tresca).
  - **Allowed γ = Rm/T:** exactly 5 is source-qualified; 15, 50, 100 and 300 are tabulated; values in between
    are interpolated (linear in γ by default, or log γ). γ < 5 or > 300, β outside 0.05–0.5, or §4.5.2
    length failures are blocked, with a reason.
  - **Pressure** adds pRm/T (hoop) and pRm/2T (longitudinal) at every point.
  - **PL** is the Tresca of the membrane terms.
  - **`buildCodeCheck`** checks Pm ≤ S, PL ≤ 1.5S, and either PL+Pb+Q ≤ SPS (default 3S, bending class `Q`)
    or PL+Pb ≤ 1.5S (class `PB`). It returns null when S is blank.
  - **`calculateWrcAttachment(input)`** adds the optional reinforcing pad (`padOutsideDiameter`,
    `padThickness`; blank or 0 means no pad). `wrcLocationInputs` turns the input into one location
    (`ATTACHMENT`) or two (`JUNCTION`: OD + 2·tp and t + tp, so T = t − CA + tp; `PAD_EDGE`: the pad diameter as
    the attachment). Each is a plain `calculateWrc537` run. `governing` and `codeCheck` are the worst over the
    locations. WRC 537 has no pad rule: this is the PV Elite two-location practice, and it is labelled as such.
  - **Rectangular attachments** (`attachmentType: 'RECTANGULAR'`, `attachmentLength` = 2·c2 along the shell,
    `attachmentWidth` = 2·c1 around it; rectangular pads use `padLength`/`padWidth`). `wrc537-rectangular.js`
    holds Tables 6–8 and gives each Table 5 term its own β and factor (WRC 537 §4.2.2). `evaluateRectangular`
    in `wrc-calc.js` reads each term at its β and calls the same Table 5 core with β = 1, passing each ordinate
    as (value × C)/β_term. Shear goes through the core with an equivalent radius, π·r = 4·c (equations 50–51).
    Blocked: Mt ≠ 0, β1/β2 outside 0.25–4, Mc/ML below γ 15 on a non-square footprint, any term β outside 0.05–0.5.
  - **`calculateWrc537Cases({loadCases:[{name, loads}]})`** runs each case through `calculateWrcAttachment`.
    It gives the envelope, the governing case (with its location) and the overall code check. Each case's
    stresses are in `cases[i].result.locations[j].result.rows`.
- **`wrc-panel.js`** — the form UI.
  - Load-case tabs (MAX_CASES 20), live γ/β badges, the envelope, the code check and the FE section.
  - Saves to localStorage automatically. Save and Open use `*.wrc.json` files.
  - `normalizeCase` migrates the old single-`loads` format.
- **`wrc-report.js`** — the self-contained HTML report, covering every case, the envelope and the code checks.
- **Verification** (`npm run check:wrc`):
  - the γ = 5 hand calculation matches exactly (Au = 72.67 MPa);
  - against CAESAR II 2017 at γ = 48.03 the worst point is +2.0%, with the same governing point (Du);
  - pressure, Kn/Kb, the code check and the envelope match hand arithmetic;
  - the pad option (`scripts/wrc-pad-check.mjs`) reproduces PV Elite's per-location geometry and pressure
    stress, and hand-calculated torsion shear, at both locations.
  - The FE cross-check, given a pad, compares the pad-edge location (see `wrcFeReference` in `wrc-calc.js`).
    For a lug WRC 537 refuses only for its own lug limits (reasons marked `feRoute`), it runs FE only.
  - lugs (`scripts/wrc-lug-check.mjs`): the tables against the `docs/emp1` extraction; an independent hand
    calculation at γ 100, β1/β2 2; square footprint = round with r0 = c/0.875; interpolation; blocking.

### 3.2 Shell-FE cross-check (`src/app/lafea/nozzle-shell.js`, `nozzle-worker.js`)

- **Model:** a full periodic cylinder with clamped ends, a polar-graded patch around the attachment, and a
  stiff plug (`plugFactor: 4` passed in practice). Loads are applied at the centre node.
- **Element:** the CST+DKT shell core in `src/core/local-shell`, solved by sparse Jacobi PCG above 1536 DOF.
- **Stress recovery:** stresses are extrapolated from rings 0–1 to the attachment radius, at the q nearest
  each WRC axis angle (A = −π/2, B = π/2, C = π, D = 0).
- **Gotchas:**
  - `resultRequests.retainElementMatrices` must be true;
  - the stress field is `combinedStress`;
  - the equilibrium tolerances had to be relaxed. The qualification profile is in the file.
- **Covers P, Mc and Ml only.** On the CAESAR case, FE/WRC is Ml 0.95, Mc 1.40 and P 1.28. A finer mesh
  (16,330 DOF) changes it by less than 2%.
- **Run times:** about 26 s in the browser; `scripts/wrc-nozzle-fe-check.mjs` takes about 2 min.
- **Frozen FE maxima:** P 22.99, Mc 154.44, Ml 67.05 (±1%), with the round plug 10 walls thick since 2026-12-23
  (`ROUND_FE_OPTIONS`; lugs keep 4, `VESSEL_FE_OPTIONS`). With 4 walls: P 21.65, Mc 150.69, Ml 68.49; before 2026-12-22
  P 21.58, Mc 145.62, Ml 57.99.
- **Lugs** (`src/app/lafea/lug-shell.js`, PL-04): the same model with a rectangular footprint.
  - Rings are the footprint scaled out to a patch rectangle, so the corners are nodes.
  - The plug is a structured grid, and the loads go on its interior nodes as statically exact forces.
    A long, narrow plug is not rigid, so a centre load would bend it.
  - A–D are the middle of each edge.
  - `edgePeak` is the highest element value next to the footprint. It sits at a corner and grows with the mesh.
  - The worker picks the model by `geometry.rectangular`.
  - Checks: `scripts/wrc-lug-fe-check.mjs` and `scripts/wrc-lug-fe-route-check.mjs`, about 70 s each.
  - Don't run the refined mesh (24 divisions) on a 100 mm square with three load cases: it hits Node's
    default heap limit.

### 3.3 LAFEA example (`src/app/lafea/lafea-example.js`, `lafea-view.js`)

- **Model:** a 200 × 40 × 10 mm cantilever, E 200 GPa, ν 0.3, with an end shear traction of −5 MPa.
- **Route (domain-first):** source → `issueLafeaSourceAuthority` → `createLafeaContinuumAnalysisDomain` →
  geometry → T6 mesh profile → `generateAnalysisMesh` → `store.prepareContinuumForRun` → run →
  `runContinuumConvergenceStudy` (h = 40, 20, 10 mm).
- **Results:**
  - tip deflection converges to −0.5082 mm, against −0.5156 mm from Timoshenko theory (1.4%);
  - root σx is 150.16 MPa, against 150.0 MPa by hand.
- **Lessons:**
  - `resultReady` needs a CURRENT/PASS convergence artifact;
  - a point load in 2-D gives DIVERGENT;
  - a probe on an element edge is ambiguous, so the probe is at (198.7, 21.3);
  - a 5 mm mesh level fails recovery.
- **API:** `globalThis.LafeaEmpApp` exposes `loadExample`, `solveExample` and `getState`. The e2e tests use it.

### 3.3a App shell, look and keyboard (PL-06 part 1)

- **Colours and controls.** They live in `src/app/theme.css` as `--ui-*` variables. `wrc.css` and `status.css`
  map their own `--wrc-*` / `--st-*` names onto them, so change a colour there, not in each panel. The printed
  WRC report is standalone HTML with its own light styles.
- **Tabs.**
  - `src/app/ui-tabs.js` gives the view tabs and the Empirical sub-tabs the ARIA tabs pattern, with manual
    activation: the arrow keys move the focus and Enter opens a tab. Opening LAFEA loads the 1.9 MB
    workbench, so an arrow key must never open it.
  - The tabs use `aria-selected`, not `aria-pressed`.
- **View links.** `#LAFEA`, `#EMPIRICAL` and `#STATUS` open a view, from a link or the address bar, with no
  reload. `activate()` writes the open view back with `history.replaceState`.
- **WRC layout.** Below 900 px, `.wrc__summary` sticks under the app bar at `--ui-nav-height` (41 px); keep
  that variable equal to the bar's height. Screen readers get `[data-role="wrc-live"]`, one sentence 500 ms
  after typing stops. Do not put `aria-live` back on the whole results panel.
- **Redraws.** `render()` redraws the case buttons. `caseFocus()` / `restoreCaseFocus()` keep the keyboard focus
  on the same case.

### 3.3b WRC units and help text (PL-06 part 2)

- **Storage stays SI.** A case stores lengths in mm and pressure and allowables in MPa whatever `units` says
  (`src/app/wrc/wrc-units.js`), so the calculator, the FE worker and old case files need nothing new. Loads
  are stored as typed with `forceUnit` / `momentUnit`. `FORCE_UNITS` and `MOMENT_UNITS` live in
  `wrc-units.js`, and `wrc-calc.js` re-exports them.
- **The form converts:**
  - `writeForm()` shows stored values in the case's units: 10 significant figures in SI, 7 in US.
  - `readForm()` converts back, but keeps the exact stored value when a box's text is unchanged, so showing a
    value in inches never moves it.
  - Switching systems goes through `convertCaseUnits` (loads to the twin units, full precision).
- **Output in the case's units.** In the panel use `L()` / `S()`, in the report `L()` / `S()`, and in
  `wrc-calc.js` messages `lengthIn()` / `stressIn()`. For the FE contour, `feFieldIn(field, u)` converts the
  field and `buildFeContourHtml` takes `lengthLabel` and `stressDigits`. Never print "mm" or "MPa" directly
  in new output. `scripts/wrc-units-check.mjs` checks the US report has no other "MPa".
- **Help text** comes from `help` in `FIELDS` and `LOADS`, shown as `.wrc__fieldhelp` and linked with
  `aria-describedby`. The load help's physics (+P pushes in; Mc largest at C/D, Ml at A/B) is asserted in
  the units check.

### 3.3c Workbench look, technical details and the plate form (PL-06 part 3)

- **Scope everything to the app.** `src/app/lafea/workbench.css` restyles the upstream workbench only under
  `.app-view`, so `lafea.html` and the upstream e2e specs (which run on it and on the fixture page) see no
  change. The workbench marks many colours `!important`; an override needs `.app-view …` and `!important` too.
  Map colours to `--ui-*` variables; keep the green/amber/red status tones.
- **Technical details.** `src/app/lafea/tech-details.js` puts `app-tech-off` on `<html>` (default) and syncs
  every `[data-tech-switch]`; key `lafea-emp-app/tech-details`. The hide list is in section 2 of
  `workbench.css`. Do not hide by the class `.lafea-workbench__custody-details` alone: in the EMP.1 workflow it
  also wraps working menus ("More actions", "Blocking evidence"). Keep scope and limitation statements visible.
- **Mesh keyboard.** `retained-mesh-overlay.js` uses a roving tabindex (one element at `tabindex=0`).
  `scripts/lafea-ui-guided-discretization-check.mjs` fails if that file mentions triangulate, refine, smooth,
  repair or solver, even in a comment.
- **Plate form units.** As in the calculator: stored in mm and MPa, `units` is display only, `writeBox()` /
  `readBox()` keep an untouched box's exact value, and `dim()` / `lengthText()` / `stressText()` format output.
  SI output text is unchanged except the Kt line, which now names its unit. The help-text key is shared with the
  calculator (`lafea-emp-app/wrc-help`).
- **Not changed:** the advanced workflow's example (E6). 19 checks and the γ = 5 hand calculation are built on
  it. The owner decided on 2026-11-28 to keep it (decision 6 in NEXT-PHASE-PLAN.md), so don't simplify it.
  The WRC calculator's six examples are the plain starting points.

### 3.3d Canvas step A1: the sketch (`src/app/wrc/vessel-sketch.js`)

- **Read only.** `buildVesselSketchHtml(input, { theme })` returns a figure with two SVGs from the case's
  inputs; it never changes the case. `wrc-sketch-check.mjs` asserts the input and the WRC 537 results are
  unchanged for all six examples. Keep it that way: the canvas reads the model, and the WRC core stays as it is.
- **Where it shows.** `render()` in `wrc-panel.js` fills `[data-slot="sketch"]` inside a `<details open>` at
  the top of the results; the report puts it after the geometry table (`theme: 'print'`, plain colours).
- **Units.** Labels use the case's units: 6 significant figures in SI, 4 in US. Dimension labels carry
  `data-dim`, which the check and the e2e test read.
- **Not to scale:** only the attachment's height (`stubHeight()`), which is not an input.
- **FE and empirical stay apart** (owner, 2026-11-28). The canvas is the empirical track; see the canvas plan
  and decisions 7–10 in NEXT-PHASE-PLAN.md.
- **Pdf-Hub ports** keep a header naming the source file and commit (`74fcb94`). Port the math only, as plain
  JS; do not bring in React, Zustand, Konva or three.js.

### 3.3e Canvas step A2: several attachments (`src/app/wrc/vessel-model.js`)

- **The panel's `state` is still one case**: the selected attachment joined with the shell (`caseFor`). Every
  existing piece of the panel works on it unchanged. `sync()` writes it back into `vessel` (`withCase`); call
  it before anything that reads the whole vessel (render, save, add, delete, switching attachment).
- **Shell or attachment?** `SHELL_KEYS` lists what the shell shares; everything else belongs to the
  attachment. A new input must be put on the right side of that list.
- **Units:** `caseFor` converts an attachment's loads to the vessel's units when it is opened, so attachments
  not visited since a units switch still hold their old load units in the stored vessel. That is fine: loads
  are stored with their units.
- **Each attachment is checked on its own** (`checkVessel`). Do not combine attachments' stresses: WRC 537
  does not cover it. The angle around the shell is for the drawing, and since A5 for converting loads
  entered in global axes (§3.3i).
- **Storage:** `lafea-emp-app/wrc-vessel`; the old `lafea-emp-app/wrc-case` is read only when there is no vessel
  yet. `normalizeCase` moved from the panel into `vessel-model.js`.
- **Click targets:** attachment buttons use `data-attachment`, load cases `data-case`; the click handler
  checks `data-case` first, so keep the two apart.

### 3.3f Canvas step A3: moving attachments (`src/app/wrc/vessel-unrolled.js`, `canvas-snap.js`)

- **The view only draws**; the panel moves things. Moving calls `moveTo(x, y)`, which sets the selected
  case's `attachmentStation` (mm) and `attachmentAngle` (degrees), writes those two form boxes and renders.
  Nothing else in the case changes.
- **Listeners are on the slot** (`[data-slot="unrolled"]`), which stays while `render()` redraws the SVG inside it
  on every move; the pointer is captured on the slot too. The scale (`span`) is held in `drag` during a drag so
  the drawing does not rescale under the pointer; it is recomputed on the drop.
- **Pointer to shell:** `getScreenCTM()` of the current SVG, then `toModel(layout, …)`. y is not wrapped there;
  `snapMove` wraps it. Station is held between the shell's ends (`range`).
- **Elements:** each attachment is `g[data-move=i]`, focusable, in index order so Tab goes N1, N2, … The
  selected one is drawn in that order too; where two overlap, `pointerdown` grabs the selected one through
  `elementsFromPoint`. Keep `data-move` apart from `data-attachment` (buttons) and `data-case`.
- **Pdf-Hub ports** keep the header naming the source files and commit `74fcb94`. `snapMove` takes the order
  of `resolveLineEndpoint`: lock, then another attachment, then the grid.
- The e2e test must scroll the drawing into view before `page.mouse` drags, and `screenOf` reads the scale
  from the drawn surface, so it does not hard-code pixels.
- The Vessel box is tall on a tablet: e2e tests that scroll into the form must scroll by the form's position
  (`.wrc__body`), not a fixed distance (see `e2e/app-ui.spec.js`).
- **The layout starts folded** (no `open` on `details.wrc__unrolled`); that took about 500 px off the Vessel box
  on a tablet (1582 → 1081 px for the worked vessel). Its SVG is still rendered while folded, so opening it
  needs no handler. Tests that use it open it first (`beforeEach` in `e2e/wrc-unrolled.spec.js`).

### 3.3g Canvas step A6: 3-D preview (`src/app/wrc/vessel-3d.js`, `software-3d.js`)

- **Loaded on demand:** the panel's `toggle` handler does `await import('./vessel-3d.js')` the first time the
  details opens. Do not import either file statically anywhere, or it joins the first load;
  `wrc-vessel-3d-check.mjs` fails if anything does.
- **View only:** `vesselScene(cases, active)` reads the cases; `renderCanvas()` calls `preview3d.update` when
  the details is open. Heights come from the sketch's `stubHeight`, so 2-D and 3-D agree.
- **Drawing order is by layer, then depth** (`renderScene`): an item is the convex `body` (the shell, split
  face by face by whether it faces the eye) or a part with an `anchor` { p, n } (an attachment, or a pad with
  `under: true`). Keep new parts anchored, or they are drawn on top of everything.
- **Camera:** azimuth 0 looks from −y (the 90° side), positive elevation looks down. The view fits the scene's
  box; `zoom` scales that fit.

### 3.3h Canvas step A4: warnings on the layout (`src/app/wrc/vessel-checks.js`)

- **The rule is the owner's (decision 9), not WRC 537's:** edge gap ≥ 2.5·√(Rm·T), with Rm and T from
  `deriveWrcGeometry` (the corroded shell). Every text that states it says WRC 537 has none. Keep it a warning:
  never block a result or combine two attachments because of it.
- **Gap:** footprints are rounded rectangles (`footprint`: core hx × hs, radius r; the pad where fitted).
  `edgeGap` is exact for these shapes; around is arc on the mean radius, the shorter way round. The unrolled
  view draws on the outside circumference, so the two differ by T/2 over Rm (under 1% for γ ≥ 50).
- **Range flags reuse the calculator's reasons** from `checkVessel`'s batches; vessel-checks adds no limits of its
  own. 'bad' outranks 'close'.
- **Panel:** `renderCanvas()` sets `checks` before drawing; the list (`[data-slot=vesselChecks]`) sits above the
  sketch so it shows with the layout folded. With one attachment nothing is listed (the results say it), but the
  layout is still coloured. `buildUnrolledHtml(…, { flags })` adds `is-close`/`is-bad` and `data-flag`; without
  flags its markup is unchanged.
- **Report:** `vessel.spacing` is HTML from `spacingSentence` (names escaped there).

### 3.3i Canvas step A5: loads in global axes (`src/app/wrc/vessel-axes.js`)

- **Owner decision 10:** CAESAR II's axes, Y up, by default, and configurable. `axes` = { up: 'Y' | 'Z', axis:
  '±X' | '±Y' | '±Z' (the shell axis from the station end), zero: the 0° direction, at right angles to `axis` }.
  It is a shell key (`SHELL_KEYS`), so every attachment shares it. `cleanAxes` fixes a bad value; `withUp`
  swaps the up axis keeping a vertical vessel vertical and a top 0° on top.
- **Data:** a load case entered in global axes has `global` { Fx Fy Fz Mx My Mz } beside `loads`, in the
  attachment's force and moment units (`convertCaseUnits` converts both). `loads` is always the WRC loads the
  calculator takes; `withGlobalLoads` recomputes it from `global`, the axes and the angle. `caseFor`,
  `normalizeCase` and the panel's `sync()` call it, so moving an attachment or changing the axes converts again.
  The WRC 537 core is not touched.
- **The rule** (`toWrcLoads`): P = F·n, Vc = −F·c, Vl = F·L, Mc = −M·L, Ml = −M·c, Mt = −M·n, with c = n × L. It
  reproduces CAESAR II's printed WRC loads exactly on the docs/emp1 check case (vessel +Y, nozzle +X; SUS, EXP,
  OCC), which is the `CAESAR_GLOBAL` example vessel. Only that orientation is checked against a piping program;
  every text that states the rule says so. Do not add pressure thrust silently.
- **Panel:** the "Loads entered in" select (`data-act="loadAxes"`) is per load case; switching to global fills
  `global` from the current loads with `toGlobalLoads`, so nothing changes physically. In global mode the WRC
  boxes are read-only and show the conversion (`renderGlobal`). The axes selects are `data-axes`, handled in the
  `change` listener before the other inputs.
- **Drawings** still show every shell lying down with 0° at the top, even a vertical one; the frame line says so.

### 3.3j Stage B1: the vessel report (`src/app/wrc/vessel-report.js`)

- **One source for an attachment's calculation:** `attachmentReportParts(run, options)` in `wrc-report.js` returns
  `{ head, body, limitations }`; `buildWrcReportHtml` puts them in a page (`reportDocument`, `REPORT_STYLE`,
  `limitationsHtml`, `SIGN_HTML`). The vessel report uses the same `body` for every attachment, so a change to the
  single report shows in both. `inVessel: true` leaves out the "one of n on this shell" line.
- **Numbering:** `attachmentSection` renumbers an attachment's `<h2>1. …` to `<h2>4.1 …` and moves every heading
  one level down (h2 → h3 … h4 → h5). Keep the single report's section headings as plain `<h2>n. Title</h2>`.
- **Summary and checks** come from `checkVessel` and `vesselChecks`, as the panel's table does; the report reads
  the vessel and never changes it. The layout is `buildUnrolledHtml(…, { interactive: false })` with active = −1:
  no focus, keys or readout, and `UNROLLED_PRINT_STYLE` gives it print colours (the app's theme variables are
  not in a report).
- **Panel:** the buttons (`data-act="printVessel"`, `"downloadVessel"`) are under the attachments table, so they
  show only with two or more attachments. An FE cross-check run on the current inputs goes in the selected
  attachment's section.

### 3.3k Stage B2: method per attachment (`src/app/wrc/vessel-methods.js`)

- **Read, never decided:** `attachmentMethod(c, batch)` looks only at the calculator's results: every case
  calculated → WRC 537 round or rectangular, with the tier, β and pad; refused cases that are all the
  calculator's FE-only route (`wrcFeReference(...).feMode === FE_ONLY`) → FE only; otherwise not calculated with
  the first reason. Do not add rules of its own here.
- **`vesselChecks` carries it** as `methods[i]`, and an FE-only attachment's flag is `'fe'`, not `'bad'`
  (A4 called every refused attachment "not calculated"). `vesselMessages` lists it at level `'fe'` (mark ◇).
- **Shown in** the table (`td[data-col=method]`, the sentence in `title` and for screen readers), the vessel report
  (Method column, `.fe` colour, `is-fe` on the layout) and the unrolled view (`methods` option: `data-method`, a
  `<title>` tooltip and the label in `aria-label`). Without `methods` the view is unchanged.

### 3.3l Stage B3: the estimated stress map (`src/app/wrc/vessel-stressmap.js`)

- **Owner decision 11: an estimate, labelled as one.** Every place the map shows (the legend, the caption
  `MAP_CAPTION`, the vessel report's layout note and limitations) says it is the app's estimate, not WRC 537. Keep
  that wording with the map; the stresses to rely on are still the eight points.
- **Model:** `attachmentField` takes the attachment's footprint (the pad where fitted, from `footprint` in
  vessel-checks), the largest A/B and C/D stress intensity over every calculated case at the pad edge (or the
  attachment), the bare shell's pressure membrane intensity, Rm and √(Rm·T). `fieldAt` blends by cos²ψ and decays
  as exp(−gap/√(Rm·T)); `null` inside the footprint. An attachment with any refused load case, FE only, or no
  position along has no field.
- **Drawing:** `stressMap(cases, batches, layout)` samples 3 px cells of the unrolled layout, takes the largest
  field (never a sum), puts it in 7 bands of max/8 (below max/8 is bare shell) and merges each row into runs, so the
  SVG stays small (about 100 rects on the worked vessel). `buildUnrolledHtml(…, { map, mapNote })` draws it under
  the grid and attachments, and footprints become plain holes (`vunroll__svg--map`). Colours are the reference
  sequential blue ramp: darkest step lowest on the dark screen (`wrc.css`), lightest lowest in the report.
- **Panel:** `mapOn` (checkbox `data-act="mapToggle"`), recomputed in `renderCanvas()` on every change and move.

### 3.3m Stage B4: probe and overlapping zones (same module)

- **Zones:** an attachment's zone is where its own estimate is at least (max − far)/8 above the far field, the
  map's first band. `stressMap` records cells where two or more zones meet as `overlapRuns` (drawn hatched with
  the `vmap-hatch` pattern) and the pairs as `overlaps`; `overlapMessages` turns them into checks-list items at level
  `'zone'` (mark ≈). The panel keeps `lastMap` even when the map is hidden, so the warning stays.
- **Probe:** `probeAt(map, x, angle)` uses `fieldAt`, so it agrees with the drawing; `probeText` words it. The
  panel reads it on `pointermove` and `pointerdown` over the unrolled slot (not while dragging), in
  `[data-role="stress-probe"]`, which sits outside the slot so a redraw does not clear it. Outside every zone no
  attachment is named.
- The overlap test is cell-based, so a pair that only just touches can come and go with the layout's scale; it is a
  note, not a rule, and A4's spacing warning is the rule.

### 3.3n PL-07: the γ sweep (`scripts/wrc-gamma-sweep-run.mjs`, `wrc-gamma-sweep-check.mjs`)

- **FE once, never at run time:** the run script is the only one that calls the FE model; it is named `-run` so
  `check:all` does not pick it up. The check reads the frozen JSON and recomputes only the WRC side, so a change to
  the curves or the interpolation fails it, and the findings (which interpolation is conservative, where the 10%
  criterion is missed, which geometries FE could not solve) are asserted exactly. If you change the WRC tables or
  the interpolation on purpose, re-read the findings before updating the assertions.
- **Re-running** is resumable: geometries already in the JSON are skipped, and a geometry FE cannot solve is
  recorded as `failed`. Use the app's plug factor (4 for this record; the tab's round plug is 10 since 23 Dec 2026, the module default since ADV/FEA-43). The old module default, 20, does not converge here.
- **Two records:** `gamma-sweep-v1.json` (2026-11-29, Jacobi CG; three thin shells failed) and `gamma-sweep-v2.json`
  (2026-11-30, the PL-08 IC(0) solver; all 24 geometries, about 25 minutes). The check reads v2 for the findings
  and asserts v2 reproduces v1 wherever v1 solved. The run script now writes v2 by default; to re-run into a fresh
  file, give a new path.
- **Decision 12 (2026-11-29):** linear γ stays the default (`DEFAULT_CASE.coordinate = 'LINEAR_GAMMA'`), with log γ
  selectable; the status check asserts both. Don't change the default on the sweep's evidence alone: it is one
  in-house FE model, and log γ is the less conservative choice. Filling the gap (v2) left the findings as they were:
  linear γ conservative at all 45 points, log γ within −8.1% … +0.5%.

### 3.3o PL-08 step 1: incomplete Cholesky for the shell FE (`src/core/lafea-linear-solve/incomplete-cholesky.js`)

- **Opt-in, per caller.** `solveDeterministicJacobiPcg` takes an optional `preconditioner` (`buildIncompleteCholesky`)
  and `refinement`. Without them the Jacobi PCG and its evidence are exactly as before, so every frozen FE result
  and evidence hash outside the nozzle model is untouched (`scripts/lafea-pl08-ic0-pcg-check.mjs` asserts the keys).
- **Who uses it:** only `solveNozzleShell` (`NOZZLE_FE_DEFAULTS.preconditioner = 'IC0'`, `'JACOBI'` to opt out),
  through `calculateLocalShell(model, { preconditioner: 'IC0' })`, an execution option that does not enter the model
  hash. The continuum solver and the LAFEA workbench still use Jacobi.
- **How it works:** IC(0) on D^-1/2 A D^-1/2 (translational and rotational stiffness differ by orders of magnitude),
  with a growing diagonal shift if a pivot breaks down. The shell solver asks for `refinement: 1000`: PCG aims 1000×
  below the target, keeps the best true residual, and stops after 1000 iterations without improvement. That is what
  made γ 75 β 0.1 pass: its Mc moment check had missed by 2% (103 vs 101 N·mm) on the loose Jacobi solve.
- **KI-13 was not fixed by IC(0)** (the cantilever stalls at 3.3e-9 against 1.1e-10: a floating-point floor); step 2
  below fixes it.

### 3.3p PL-08 step 2: the direct fallback (`src/core/lafea-linear-solve/envelope-cholesky.js`)

- **Fallback only.** The continuum solver (`src/core/local-continuum/solver.js`) still tries Jacobi PCG first on
  sparse systems (over 1,536 DOF). Only if PCG fails with `PCG_DID_NOT_CONVERGE` does it solve with
  `factorEnvelopeCholesky` (reverse Cuthill-McKee ordering, envelope storage, fail-closed pivots), then up to 3
  steps of refinement with compensated residuals, as the dense path does. So every system PCG solves keeps its
  exact result, evidence and hashes; only systems that used to fail change. The evidence says
  `method: 'DETERMINISTIC_CHOLESKY'`, `factorStorage: 'SPARSE_ENVELOPE'` and `fallbackFrom` (the PCG attempt).
- **Early exit:** the continuum PCG call passes `stagnationLimit: 2000`, so a stalled PCG gives up after 2,000
  iterations without a better true residual instead of running to its limit (34,816 on the cantilever). This is
  what brought the cantilever check from 328 s to 36 s. A solve that converges is unchanged
  (`scripts/lafea-pl08-direct-solve-check.mjs` asserts it).
- **Memory bound:** `ENVELOPE_MAXIMUM_ENTRIES` = 3e7 (about 240 MB). A larger envelope is refused before
  allocation, and the original PCG failure is reported.
- **The cantilever** (`lafea-bucket-01-cantilever-check.mjs`) passes and is back in `check:all`. Its oracle pinned
  `solverMethod: DETERMINISTIC_JACOBI_PCG` for L4, the level that never converged; that one field now reads
  `DETERMINISTIC_CHOLESKY`. The expected values are unchanged. L4's tip deflection is 0.99760 of the Timoshenko
  value, continuing the monotonic L1–L3 trend.
- **The thick cylinder** (`lafea-plane-strain-bbar-lame-check.mjs`, 120 solves, about 24 minutes) now solves, but
  stops on a separate finding: on the strongly distorted Q8 mesh at ν 0.3, probe LAME-R90-T30-SX converges in an
  oscillating way. It stays KNOWN with that reason; it is a mesh-convergence question, not a solver one.

### 3.3q Phase 6: the project file, report and CSV (`src/app/project/`)

- **Modules:**
  - `project-file.js` (pure; in the first load): `buildProject`, `readProject`, `cleanPlate`, `samePlate`,
    `projectFileName`, `PROJECT_SCHEMA` (`lafea-emp-app/project/v1`);
  - `plate-store.js`: the plate form's storage key, shared with `lafea-view.js`;
  - `project-report.js` and `csv-export.js`, loaded with `import()` on first use;
  - `project-actions.js`: the menu, and the glue between the tabs.
- **Decision 13:** the file has `wrc` (exactly a `.vessel.json` content) and `lafea` (`{schema, plate}` or null).
  Each tab reads and writes only its own section. `readProject` returns `hasPlateSection: false` for a vessel or
  case file, so those leave the plate form alone. A project with `lafea: null` clears it.
- **Without loading LAFEA:** if the LAFEA tab was never opened, the plate inputs come from and go to browser
  storage (`plate-store.js`). If it is open, `lafea-view.js`'s `getPlateInput` / `setPlateInput` (no model build)
  / `getPlateResult` are used. `main.js` mounts the WRC panel hidden if needed (`ensureMounted`).
- **Opening a file:** it is read and checked first (`readProject`); only then comes the confirmation, so a
  wrong file is refused before anything is asked or replaced.
- **Report:** `vesselReportContent` (split out of `buildVesselReportHtml`) gives Part A with `fe: null`.
  `feChapterHtml` (in `wrc-report.js`) gives Part B from the panel's `getCurrentFe()`, the same rule the vessel
  report uses: only if it was run on the current inputs. Part C uses `getPlateResult()` only when `samePlate`
  says it was solved on the current plate inputs. Headings in each part are demoted one level under the part's h1.
- **Plate labels:** these moved to `src/app/lafea/plate-labels.js` (plain data, re-exported by `lafea-plate.js`),
  so the report can label a plate without the FE core.
- **CSV:** RFC 4180 quoting, a UTF-8 BOM, numbers in display units to 6 significant figures, the unit in each
  heading. `parseCsv` is there for the checks. One menu item downloads every table (one file each). That is
  simpler than the plan's button per table.
- **Checks:** `scripts/wrc-project-file-check.mjs` (5), `scripts/wrc-project-report-check.mjs` (6),
  `e2e/app-project.spec.js` (4). Frozen old-format samples are in `validation/project/`.
- **Public API (for tests and scripts):** `LafeaEmpApp.project.snapshot()`, `.apply(parsed)`, `.reportHtml()`,
  `.csvFiles()`.

### 3.3r Phase 7.1: shell FE for every attachment (`src/app/wrc/vessel-fe.js`)

- **Decision 14 (2026-12-03):** one FE model per attachment, using the existing nozzle and lug models. A
  whole-vessel model is deferred. Attachments close together do not affect each other in FE, as in WRC 537.
- **Pure module (no DOM, no Worker):**
  - `vesselFeRuns(vessel, { only })` gives every attachment × load case as a run, each with the **same
    reference the single cross-check builds** (`feReferenceFor` → `wrcFeReference`), plus the runs that cannot
    be made, with a plain reason (WRC blocked, or no loads);
  - `feRunKey(reference)` is the run's cache key: the geometry and `loadsBase` (all the FE reads), plus the
    options, with numbers to 10 significant figures so a units round trip is not a new case;
  - `createFeQueue({ solve, cache })` runs one at a time with `onProgress`. `cancel()` aborts the run in progress
    (the panel terminates its worker) and skips the rest. A failure is reported and the queue goes on. Failures
    and cancelled runs are not cached;
  - `feComparison(run, result)` gives FE / WRC only for COMPARE runs. A lug WRC 537 refuses is FE only;
  - `estimateFeSeconds` gives a rough guide (45 s per nozzle, 120 s per lug run).
- **Panel:**
  - a "Shell FE for every attachment (on request)" box under the vessel table, with "Selected attachment only",
    Run, Cancel, a status line and a table;
  - the table is **worked out only when the box is open**, because it repeats the WRC calculation for every
    case. It always shows the runs on the current inputs, and a result only when the cache holds one for that
    run's key, so an edit makes a row "not run", and undoing the edit shows the kept result again;
  - one `feCache` (a Map, for the page session) is shared with the single cross-check. The single "Run shell FE
    cross-check" uses a kept result without solving, and its results go into the cache. While the queue runs, the
    single button is disabled.
- **What it must not do:** write to the vessel or change any WRC 537 number. The check freezes the vessel and
  compares `checkVessel` before and after.
- **Checks:**
  - `scripts/wrc-vessel-fe-check.mjs` (6 checks, about 1 min). One of them is a real nozzle FE run through the
    queue, equal to the single cross-check: N2 of the example vessel, WRC 58.64, FE 73.83 MPa at Du, FE/WRC 1.26;
  - `e2e/wrc-vessel-fe.spec.js` (2 tests): one nozzle solved, and cancel on the whole vessel.
- **Not yet (later Phase 7 steps):**
  - 7.2: done, §3.3s;
  - 7.3: the FE comparison in the vessel or project report (the report still takes the single cross-check only);
  - 7.4: the benchmark page.

### 3.3s Phase 7.2: the FE field next to the estimate (`src/app/wrc/vessel-fe-map.js`)

- **What:** on the unrolled layout, "Shell FE next to the estimate" draws a second, non-interactive unrolled
  drawing under the estimate (`buildUnrolledHtml(..., { fe: { paths }, id: 'vunroll-fe', interactive: false })`).
  It shows the FE field of every attachment with a kept FE result on the current inputs.
- **Envelope:** `feFields(solved, caseCounts)` takes, per attachment, the larger of the two surfaces (`u`, `l`)
  element by element, over the load cases solved (the same mesh for every case of one attachment). The caption
  says which cases each attachment covers ("2 of 3 load cases"), and which have no FE yet.
- **Placement:** x = station + x, angle = angle + (s / Rm)·180/π, with Rm the FE model's mean radius. FE +s is
  positive Vc, and that is the direction the angle increases: dn/dθ = L × n = −c, and Vc = −F·c. FE +x is +L, the
  direction the station increases. The check confirms this for every axes setting. An element is moved a whole
  turn so its centre is on the drawing, and the drawing clips at the cut.
- **One scale:** the estimate's bands (stressMap `max`, BANDS + 1 steps), so the estimate's drawing is untouched.
  FE above the estimate's top gets `vmap__bover` (amber), and the legend gives the FE peak. If there is no
  estimate (map off, or no attachment has WRC 537 values), the FE's own peak sets the scale, and the caption says so.
- **Probe:** `readProbe` works over either drawing (`pointerAt` takes the drawing's own SVG). With the FE shown,
  it adds "Shell FE: X MPa, from N2's model (no pressure or Kn/Kb)", "inside N2", or "none here (outside every FE
  patch)". `feProbeAt` uses fe-contour's `triangleAt` and `insideAttachment`; where patches overlap it gives the
  larger.
- **Not the same quantity as the estimate:** the FE has no pressure and no Kn/Kb, and covers only its patch,
  about 2.5 attachment radii. The caption says so.
- **Redrawn:** with every render (from `renderVesselFe`), except while an attachment is being dragged.
- **Checks:**
  - `scripts/wrc-vessel-fe-map-check.mjs` (7 checks). One of them is a real N2 FE run: 1,280 elements, element
    peak 90.41 MPa against 73.83 at the 8 points, because the peak is between them. It is drawn in 4 bands, and
    the probe at the peak element reads the peak;
  - `e2e/wrc-vessel-fe-map.spec.js` (1 test).

### 3.3t Phase 7.3: the FE comparison in the reports (`src/app/wrc/vessel-fe-report.js`)

- **What:** `vesselFeChapterHtml(vessel, results, { number, map })` builds one chapter from the FE results the
  panel keeps (`getVesselFeResults()`: a copy of the run key → result map). It reports only runs whose key matches
  the current inputs; a kept result for inputs that have changed shows as "not solved". It returns null when
  nothing is solved, and then no report changes at all.
- **The chapter:**
  - the model's limits (`FE_MODEL_LIMITS`, KI-10) in a box on the page;
  - the coverage ("1 of 6 FE runs solved on the current inputs", the runs not solved, and those that cannot be
    run, with the reason);
  - a table of every run: WRC 537 and FE (highest of the 8 points) and FE / WRC, or "FE only";
  - the FE field on the unrolled shell (7.2), on the estimate's colours when there is an estimate;
  - each solved run's 8-point table (`feChapterHtml` with a `heading` and `contour: false`: the unrolled
    drawing shows the field, so the per-run contours are left out to keep the report small).
- **Vessel report:** the chapter comes after the last attachment's section, numbered on (7 for three attachments).
  The single cross-check's run is in the chapter, so when there is a chapter it is not repeated in its
  attachment's section. Without FE results the report is byte-identical to before.
- **Project report:** Part B is the chapter (B.1) when any run is solved; otherwise the Phase 6 single cross-check,
  if there is one. Part A never has FE in it.
- **Checks:**
  - `scripts/wrc-vessel-fe-report-check.mjs` (7 checks): no chapter without FE; the report outside the chapter
    byte-identical; the limits, coverage and every run; a stale result not reported; the project report; US units;
    a real N2 run (FE 73.83 MPa at Du against WRC 58.64, FE / WRC 1.26; the chapter is 41 kB);
  - `e2e/wrc-vessel-fe-report.spec.js` (1 test): both reports before and after an N2 run.

### 3.3u Phase 7.4: the Benchmarks section (`src/app/status/benchmarks.js`)

- **What:** a read-only "Benchmarks" section on the Status & roadmap tab, after "Today", with one card per frozen
  benchmark: the CAESAR II nozzle at γ 48.03, the γ = 5 hand calculation, the PV Elite 36-inch nozzle (WRC 297),
  the γ sweep (PL-07) and the lug shell-FE model. Each card gives the source, what is compared, the result, the
  tolerance, the checks that guard it (and that they run in CI), the frozen file and the date.
- **The data:** `benchmarks.js` is pure and imports nothing, so no frozen JSON enters the first-load bundle. The
  numbers sit in `BENCHMARK_NUMBERS`; the card text is built from them. Each card carries a kind label
  (`BENCHMARK_KINDS`) that says which side it is on: WRC 537 against a program or a hand calculation, a different
  method, a one-time FE run used as evidence for the empirical side, or the FE model. No number changes.
- **Owner's choice (2026-12-04):** a figure no check holds is listed under "Measured once, not re-checked" rather
  than re-solved on every run. Two such: FE / WRC 1.17 at the 36-inch pad edge, and the four lug footprints'
  0.50–0.89 with the corner's mesh dependence (+21–28%).
- **What the plan said that the checks do not:** found while writing the cards, and fixed in the card text.
  - CAESAR II: the check allows 3% per point; 2.0% is the measured worst point, not the tolerance.
  - PV Elite: WRC 297, a different method; its check asserts PV Elite's arithmetic, signs and shear. The stress
    ratios (0.28–3.69) are printed only, and FE / WRC 1.17 comes from the pad work (AUDIT 2026-11-26), not this check.
  - γ = 5: Au = 72.67 MPa is the reference in `gamma5-post-authority-physical-oracle-v1.json`, rebuilt by
    `emp1-wrc-gamma5-post-authority-independent-refreeze.mjs` and matched by `wrc-calculator-check.mjs`.
    `emp1-wrc-gamma5-full-table5-independent-handcalc.mjs`, named in the plan, holds a historical vector
    (Au 72.18) and is not cited.
  - Lugs: the route check compares FE with FE (the square against the round attachment WRC 537 treats it as);
    the lug example's FE / WRC is held in bands by `wrc-lug-fe-check.mjs`.
- **Checks:**
  - `scripts/wrc-benchmark-page-check.mjs` (8 checks, about 10 s): no imports in the data; every card complete;
    every frozen file exists and is read by a named check; every named check exists, is picked up by `check:all`
    and is not KNOWN; each number re-derived (CAESAR II and γ = 5 by running the calculator on the frozen files;
    PV Elite and the γ sweep from their checks' own output; the lug bands from the lug checks' source, with the
    values recorded in AUDIT inside them; "measured once" figures where they were recorded); the numbers are in
    the card text. Changing any one number makes it fail (tried for four).
  - `scripts/wrc-app-status-content-check.mjs`: five cards; KI-01 and stage C point to the section; the decision.
  - `e2e/app-status.spec.js` (3 tests): the section and its five cards, each check "runs in CI", the "measured
    once" lists; the tab still loads without the LAFEA workbench.

### 3.3v Phase 8.1 (PL-09): "Certify Kt", a study on the hole-edge peak

- **What:** a "Certify Kt" button in the plate form (plates with a hole). It runs a convergence study on the
  peak point at the hole edge (`platePeakPoint`, max principal stress 0.2% of the radius inside the edge, 1.3° off
  the crown) and shows h, the hole-edge segment, σmax and Kt per mesh. The verdict line says "certified" only when
  the study passes (`data-kt-status` CERTIFIED / NOT_CERTIFIED). The normal "Solve + convergence study" is
  unchanged; after a Kt study the workbench holds the Kt study, so its results follow that verdict.
- **The levels** (`plateKtLevels` in `lafea-plate.js`): coarsest h = min(mesh size, d), then h/2, h/4. The hole
  edge is cut at 7.5° × h / d (at most 15°) on each level, so it refines with h. Both from the trial of
  2026-12-04: at h = 40 on a 20 mm hole the reading moved 2% between nearby points and went down then up; from
  h = d down it rises steadily, and with a fixed 15° edge the sequence oscillated.
- **Arc angles that mesh** (`chooseKtArcAngles`, `KT_ARC_TRIALS`): the app's mesher grades only two layers from
  the hole edge to the h lattice, and on 7 of 13 plates tried one level left a poor element where they meet
  (e.g. 11.0° against the 11.5° limit). Before the study, each level is meshed once (no solve, a few seconds) and
  keeps its planned angle if that mesh passes; otherwise the first of 1, 0.9, 1.1, 0.8, 1.2, 1.3, 1.4, 1.5 × the
  planned angle that does (all 7 passed by 1.3×). 0.8–1.5× keeps each level finer than the one before. An
  adjusted angle is marked * in the table. With none, a plain reason.
- **Size limit:** `MAX_KT_FINE_ELEMENTS` = 8000 estimated on the finest level (the Kt example: about 7300
  estimated, 8316 actual, about 3–4 minutes in Node).
- **Upstream change (recorded here as the rules ask):** `src/workspace/lafea-continuum-convergence-study.js`
  accepts an optional `curvatureToleranceDegreesByLevel` in the study request (one angle per declared level,
  0 < a ≤ 180, not increasing as h falls; `LAFEA3_CONVERGENCE_ARC_ANGLE_*` codes), and
  `lafea-continuum-convergence-workbench.js` passes each level's angle to the mesher. **Why:** the study meshed
  every level with the producer's default 15°, so the hole edge did not refine with h and a stress point there
  could not converge. Without the field a definition and its hash are exactly as before (checked against
  `main`), so no other study moves.
- **What it gives today** (Node, frozen in the check):

  | Plate | Levels (mm) | Kt per level | Study | Reference |
  |---|---|---|---|---|
  | Kt example, 400 × 200, d 20 | 20 / 10 / 5 | 3.0018 / 3.0387 / 3.0463 | PASS, MONOTONIC_CONVERGING | 3.0245 (+0.7%) |
  | same, d 40 | 40 / 20 / 10 | 3.1425 / 3.1541 / 3.1471 | not passed, OSCILLATORY | 3.1352 |
  | 100 × 50, d 20 (middle level 3.375°) | 20 / 10 / 5 | 3.6838 / 3.7069 / 3.7358 | not passed, DIVERGENT | 3.7261 (+0.3%) |

  The pass on the Kt example is narrow: its last change (0.25%) is below the point-reading noise found in the
  trial (about 0.5% between nearby points). A steadier verdict needs an averaged or recovered stress reading at
  the hole edge, which the probe contract does not offer today (`PHYSICAL_POINT_DIRECT` only). That is the next
  step for KI-14, which is "eased", not closed.
- **Checks:**
  - new `scripts/lafea-plate-kt-study-check.mjs` (about 5 minutes; `run-all-checks` gives it 600 s): levels,
    refusals, the contract (hash unchanged without the field; bad angle sets refused), the arc-angle rule, and
    the three plates above (verdict and Kt ±0.1%).
  - `e2e/lafea-plate.spec.js`: a second test: no Kt button on a rectangle; on the 100 × 50 plate the table has
    three rows, the adjusted angle is marked, and the verdict names the study (NOT_CERTIFIED, DIVERGENT).
  - `scripts/wrc-app-status-content-check.mjs`: PL-09 done, KI-14 eased, the decision, the Today row.

### 3.3w Phase 8.2: the distorted-Q8 finding, diagnosed (`scripts/lafea-q8-distortion-diagnosis.mjs`)

- **The finding:** `lafea-plane-strain-bbar-lame-check.mjs` (KNOWN) stops on one probe series: LAME-R90-T30-SX
  (σx at r 90 mm, θ 30°) on the strongly distorted Q8 mesh is classed OSCILLATORY on levels L2–L4. σx there does
  not depend on ν, so it is the same series at every ν: the 5 failing series of the 180.
- **The script** (about 90 s; not in `check:all`, it is a diagnosis, not a check): it reuses the check's own
  fixture (`scripts/lib/lafea-plane-strain-bbar-lame-fixture.mjs`) and the Lamé solution, and prints, per level,
  the probe value, its error, the element holding it and its parent coordinates (ξ, η). `--json` for raw output.

  | Level (h mm) | σx (MPa) | Error (MPa) | Error / σθ | Gauss-point max error in that element |
  |---|---|---|---|---|
  | L1 (20) | 0.1604977 | +1.033e-3 | 0.111% | 5.6e-3 |
  | L2 (10) | 0.1594122 | −5.286e-5 | 0.006% | 2.2e-4 |
  | L3 (5) | 0.1594054 | −5.957e-5 | 0.006% | 2.2e-5 |
  | L4 (2.5) | 0.1594444 | −2.060e-5 | 0.002% | 2.6e-6 |
  | L5 (1.25, diagnosis only) | 0.1594592 | −5.856e-6 | 0.001% | — |

  Exact σx 0.159465 MPa, σθ 0.9311 MPa. The check allows 6%.
- **Swapping one cause at a time:**
  - (a) **the probe's mapping:** the inverse map back to the probe point is exact to about 1e-14 mm. ξ drifts
    from −0.13 to −0.19 between levels because the fixture's distortion moves the nodes, not because of the map;
    reading at a fixed (ξ, η) in the containing element gives the same up-down pattern (section 4 of the script).
  - (b) **stress recovery:** the raw Gauss-point errors in the probe's element fall about 10× per level (order
    about 3.3), so the element's own stresses converge cleanly.
  - (c) **the element:** the other probes on the same Q8 STRONG mesh converge (orders 1.8 and 2.3), and so do
    the same probe on Q8 REGULAR (1.75) and MODERATE (1.08) and on T6 STRONG (1.69).
- **The cause: pre-asymptotic, not a fault.** Fitting error ≈ c2·h² + c3·h³ through L3 and L4 gives c2 −4.211e-6,
  c3 +3.655e-7: the two terms are equal at h ≈ 11.5 mm, so on L1–L3 they are of similar size and of opposite sign,
  and the error crosses zero between L1 and L2. The fit predicts L2 (−5.55e-5 against −5.29e-5 observed) and L5
  (−5.865e-6 against −5.856e-6). With L5 added (in memory, not in the frozen ladder) L3–L5 is MONOTONIC_CONVERGING,
  order 1.40.
- **Sweep:** a one-off run of the convergence classification on all 180 probe series (2670 s): 175 pass, the 5
  others are this probe. That run did not repeat the check's equilibrium, stiffness and error-growth assertions.
- **What changed (option 1, the owner's choice of 2026-12-05):** the check's KNOWN reason now carries this
  evidence; KI-13 on the status page says the finding is diagnosed. No solver, element, probe or frozen ladder
  changes, so no frozen result moves. The other options were a named exception inside the check, or a fifth
  level in its frozen ladder; both change an inherited check and were not chosen.

### 3.3x Phase 8.3 (decision 15): plane strain in the plate form

- **What:** an "Analysis" choice in the plate form, plane stress (the default) or plane strain. The results say
  which was used (`data-role="plate-formulation"`), and in plane strain they show σz = ν(σx + σy) on the finest
  mesh, at the hole-edge peak point or near the plate centre (`data-role="plate-sigma-z"`). σz can also be picked
  as the result quantity in plane strain. The project report's Part C names the analysis and carries σz.
- **Decision 15 (the owner, 2026-12-05):** plane strain first, then an off-centre hole, two holes in a row and a
  rectangular cut-out, each on its own go-ahead.
- **The element: the core's displacement element (`PLANE_STRAIN`), not B-bar (`PLANE_STRAIN_BBAR`).** The plan
  named B-bar (the Lamé checks use it). A trial on the Kt example (h 40 / 20 / 10 mm, 2026-12-05) settled it:

  | Kt example | Study on the edge displacement | Kt (finest mesh) |
  |---|---|---|
  | plane stress | PASS, MONOTONIC_CONVERGING | 3.047 |
  | plane strain, B-bar | not passed, DIVERGENT | 2.940 |
  | plane strain, displacement element | PASS, MONOTONIC_CONVERGING | 3.062 |

  At a hole the in-plane stresses barely depend on ν, so plane strain should give nearly the plane-stress Kt.
  B-bar's pressure is constant in each element, so a point stress at the hole edge settles slowly. The
  displacement element is accepted by the core only for ν below 0.45 (`FORMULATION_GUARDS.planeStrainPoissonBlock`;
  it locks nearer 0.5), so the form refuses plane strain at ν ≥ 0.45 with a plain reason
  (`PLANE_STRAIN_MAX_POISSON`). Locking-free plane strain near 0.5 would need B-bar with a recovered stress, later.
- **Old plates:** a plate saved before 8.3 has no `formulation` and opens as plane stress. Its model (source hash,
  domain, mesh, study) is exactly as before, so no plane-stress result moves. `samePlate` treats a missing
  formulation as plane stress. `PLATE_KEYS` in `project-file.js` carries the new key.
- **Thickness** in plane strain is the length of the slice; the stresses do not depend on it.
- **Checks:**
  - new `scripts/lafea-plate-plane-strain-check.mjs` (about 2½ minutes; `run-all-checks` gives it 600 s): old
    plates unchanged; the ν and σz refusals; units do not change the model; uniaxial strain against the closed
    form (ux = (1 − ν²)σ·x/E, uy = −ν(1 + ν)σ·y/E, σz = νσ, to 1e-9; plane stress beside it); the Kt example in
    plane strain passes its study, Kt within 1% of plane stress and 2% of the reference, σz = ν(σx + σy) at the
    peak; frozen Kt 3.0621 and σz 92.206 MPa (±0.5%).
  - `scripts/wrc-project-file-check.mjs`: the formulation round-trips; an older plate is plane stress.
  - `scripts/wrc-project-report-check.mjs`: Part C names the analysis and shows σz; a plane-stress result is not
    reported for a plane-strain plate.
  - `e2e/lafea-plate.spec.js`: a third test: the ν refusal, uniaxial strain with σz = 30.00 MPa, the choice
    remembered after a reload.
  - `scripts/wrc-app-status-content-check.mjs`: KI-12 eased, decision 15, the Today row.

### 3.3y Step E1 (decision 16): spherical shells and heads, WRC 537 section 3

- **Why:** the owner asked (2026-12-05) that the empirical module lean on the bulletin, not on FE. Steps E1–E5:
  E1 spheres and heads; E2 Lamé pressure; E3 Kn/Kb from Appendix B; E4 allowables by load type; E5 an optional
  "last point of the curve" mode. Each on its own go-ahead.
- **Shells:** a "Shell" choice in the form: cylinder (as before), sphere or hemispherical head, ellipsoidal head
  (§3.5.3: the spherical method with the mean radius at the attachment) and torispherical head (the crown read as a
  sphere: common practice, labelled). Heads take the inside radius of curvature at the attachment.
- **Data:** `scripts/emp1-wrc537-spherical-extract.py` (run locally on the licensed PDF; the PDF is never committed)
  writes `src/core/emp1/emp1-wrc537-spherical-data.generated.js`: the curve-fit coefficients of SR-1..3, SP-1..10
  and SM-1..10, and each curve's plotted U range, read from the figure drawing. A fit is used only inside its
  range (past it some fits go negative). Each column is matched to its plotted curve (median log10 error 0.0045 or
  less on the main curves).
- **Core:** `src/core/emp1/emp1-wrc537-spherical.js`: chart selection (rigid SR-2/SR-3; nozzle SP/SM by γ = rm/t and
  τ = T/t, interpolated in γ then τ between charts), the curve reading, and Tables 1–3 (signs, eight points,
  membrane Kn·N/T, bending 6·Kb·M/T², shear V/(π·r0·T) or V/(4·c1·T), torsion MT/(2π·r0²·T)).
- **Calculator:** `src/app/wrc/wrc-sphere-calc.js` (`calculateWrc537Sphere`), called by `calculateWrc537` when the
  shell is not a cylinder. Same result shape as the cylinder. Solid trunnions, square lugs and pad edges use the
  rigid charts; nozzles and pipe trunnions the nozzle charts. Refused, with the reason: non-square lugs, torsion on
  a square, γ or τ outside the nozzle charts, U past a needed curve (the fix gives the size range), loads in global
  axes. Pressure adds p·Rm/2T (labelled; §3.3.5 leaves it out). Notes: Figure A-1 limits (Dm/T ≥ 20, d/Dm ≤ 1/3,
  the thick-shell line Dm/T = 4 + 16·1.82·U), §3.5.1 (shell only), the head notes, and the interpolation spread.
- **Panel and reports:** loads relabelled P, V2, V1, M1, M2, MT with the Table 1 signs; derived chips U, γ, τ, Dm/T;
  table σx radial / σy tangential. The sketch, layout, stress map, 3-D preview and FE cross-check are hidden for a
  sphere (they model a cylinder). The report has a section 3 method line, sphere geometry, the curve values read
  (figure, weight, value) and its own limitations; the vessel report says there is no layout; the CSV names the
  columns tangential and radial.
- **Judgement, declared on the page:** interpolation between nozzle charts (with the single-chart spread); the pad
  edge on the rigid charts; the torispherical crown. The dashed "maximum" curves of §3.5.2 are a choice since §3.3zz10.
- **Checks:** new `scripts/wrc-sphere-check.mjs` (the data against the transcription, signs against Table 1, an
  independent hand sheet against the app at 8 of 8 points to 1e-9, frozen values: nozzle Au 47.746652 MPa, head
  trunnion Au 151.739005 MPa, every refusal, the cylinder γ = 5 case unchanged); `e2e/wrc-sphere.spec.js`;
  `scripts/emp1-wrc537-spherical-method-source-check.mjs` (v1 record frozen, new v2 record
  `validation/emp1/wrc537-2013/spherical-method-source-qualification-v2.json`); the status check (KI-03 eased,
  decision 16, the sphere benchmark asked for).
- **Open:** no licensed-program benchmark for a sphere yet (the bulletin has no worked section 3 example).

### 3.3z Step E2 (decision 17): the pressure stress, thin shell or thick wall (Lamé)

- **Why:** the app added only the thin-shell membrane stress for pressure. On a thick shell (Rm/T below about
  10) the elastic stress at the inside surface is higher than that, and at the outside lower.
- **What:** a "Pressure stress" choice under the design pressure (`pressureStressMethod`, a shell key):
  - `THIN` (the default; every older file): p·Rm/T hoop and p·Rm/2T along on a cylinder, p·Rm/2T both ways on a
    sphere, the same at both surfaces, as before;
  - `LAME`: the thick-wall stress at each surface, with ri = Rm − T/2 and ro = Rm + T/2 (the corroded wall the WRC
    calculation uses). Outside points (Au, Bu, Cu, Du) get the outside value; inside points (Al, Bl, Cl, Dl) the
    inside value. Cylinder (closed ends): σθ = p·ri²(1 + ro²/r²)/(ro² − ri²), σaxial = p·ri²/(ro² − ri²). Sphere:
    σt = p·ri³(1 + ro³/(2r³))/(ro³ − ri³) in both directions.
- **Owner's choices (2026-12-06):** thin shell stays the default; the radial stress (−p inside, 0 outside) is
  named in the note, not added to the stress intensity; PL (the membrane-only row) and Pm keep the thin-shell
  membrane stress. Only the total at the eight points changes.
- **Code:** new `src/app/wrc/wrc-pressure.js` (pure: `WRC_PRESSURE_METHODS`, `pressureMethod`, `lameCylinder`,
  `lameSphere`, `wrcPressureStress`, `pressureAt`). `wrc-calc.js` and `wrc-sphere-calc.js` add the stress of each
  point's surface in `buildRows`; `result.pressureStress` keeps the membrane values (`circumferential`,
  `longitudinal`, `sphere`) for the stress map, plus `method`, `outside`, `inside` and `lame`. The panel field,
  the warning, the report rows and the limitation lines follow the choice. With `THIN` the reports are byte for
  byte as before.
- **FE is not touched:** `wrcFeReference` runs with no pressure, so the choice cannot reach the FE.
- **Check:** `scripts/wrc-lame-pressure-check.mjs` (10 checks): the Lamé values against the constants form A ± B/r²
  worked out separately, σr = −p inside and 0 outside, equilibrium by numerical integration; the thin-wall limit;
  an old case gives exactly the THIN result; no pressure leaves the frozen Au values (72.67 and 47.746652 MPa);
  each point's surface value in the calculator for a cylinder, a sphere and a head; PL and Pm unchanged; a pad's
  two walls; the vessel file; the reports; US units. `e2e/wrc-lame-pressure.spec.js`: the γ = 5 case with
  p = 10 MPa, 111.34 MPa at Du (thin) and 103.70 MPa at Cl (Lamé), the note, the report, and the choice kept after
  a reload.

### 3.3za Step E3 (decision 18): Kn and Kb from WRC 537 Appendix B

- **Why:** Kn and Kb were typed by the user (default 1). Appendix B gives them from the weld fillet radius.
- **Source:** read from the licensed PDF (SHA-256 698fcdc3…27b2, not committed), Appendix B printed pages 171–178
  (PDF 183–190). Record: `validation/emp1/wrc537-2013/appendix-b-scf-calculator-source-v1.json`.
  - Kn: eq. B.54, 1 + [1/(5.6·r/h)]^0.65 (the "tension" curve of Figure B-2);
  - Kb: eq. B.56, 1 + [1/(9.4·r/h)]^0.80 (the "bending" curve; B.2 prefers it to Heywood's B.55);
  - h = 2T for the shell (B.2), so both depend only on r/T; r is r_A at point A of Figure B-4; B.4 treats
    structural attachments like nozzles.
  - Not used: B.52/B.53 (finite H/h), B.57–B.60 (tapered shoulder, needs Peterson's charts), B.3.2/B.3.3 and point C
    of B.4 (stresses in the nozzle, pipe or attachment).
- **What:** a "Kn and Kb" choice per attachment (`scfMethod`: `TYPED` default, `APPENDIX_B`) and a "Fillet radius
  r" field (`filletRadius`, mm) shown only for Appendix B (the panel's new `when` field rule). Each location uses its
  own wall: with a pad, shell + pad at the attachment and the shell alone at the pad edge. Chips show r/T, Kn, Kb.
- **Owner's choice (2026-12-06):** the factors multiply the membrane and bending load stresses in both directions,
  as eq. 1 and typed values do. §B.3.1 applies them only perpendicular to the weld, so this is conservative; the
  note says so, and that §2 gives them for brittle materials and fatigue.
- **Limits:** a blank, zero or negative radius is refused; r/T outside 0.04–3.5 (the span of Figure B-2) is warned
  and the formulas are still used.
- **Code:** new `src/app/wrc/wrc-scf.js` (pure: `WRC_SCF_METHODS`, `APPENDIX_B_RANGE`, `scfMethod`,
  `appendixBTension`, `appendixBBending`, `appendixBFactors`, `resolveScf`, `scfWarnings`), used by `wrc-calc.js`
  and `wrc-sphere-calc.js`; `result.stressConcentration` gains `method` and `appendixB`. Report rows only for
  Appendix B, so typed reports are byte for byte as before. `wrcFeReference` forces `TYPED` with 1 and 1, so FE is
  not touched. The core unity-only record (`emp1-wrc537-stress-concentration-authority.js`) and its two blocked
  ledgers are unchanged; `docs/01_WRC537_METHOD_DEFINITION.md` had wrong secondary-copy formulas, now corrected.
- **Check:** `scripts/wrc-appendix-b-scf-check.mjs` (11 checks): the hand sheet (r/T = 1: Kn 1.512091,
  Kb 1.289949); three readings of the printed Figure B-2; old cases unchanged and the frozen values kept; Appendix B
  equal to typing the same factors for a nozzle, a lug and a sphere; a pad's two walls; the FE reference; the
  limits; the vessel file; the reports; US units. `e2e/wrc-appendix-b-scf.spec.js`: the γ = 5 case with r = 20 mm,
  72.67 → 89.85 MPa, the chips, the notes, the report, kept after a reload.

### 3.3zb Step E4 (decision 19): allowables by load type

- **Why:** one rule (Pm ≤ S, PL ≤ 1.5S, PL+Pb+Q ≤ SPS) was used for every load case. Real checks give each case a
  type with its own limits.
- **What:** a "Load type" per load case (`loadType` on the load case: none, `SUSTAINED`, `OCCASIONAL`, `OPERATING`;
  none is stored as no key) and an "Occasional factor k" under Allowables (`occasionalFactor`, a shell key, default
  1.2). The case is still all its loads with the design pressure; the type picks the limits only.
- **Owner's choices (2026-12-06), as proposed:**
  - not set: the old rule, so every older file and result is unchanged;
  - Sustained: Pm ≤ S, PL ≤ 1.5S, PL+Pb ≤ 1.5S (the load bending counted as primary);
  - Occasional: those limits × k (ASME VIII-1 UG-23(d) practice, as WRC programs use), k = 1.2 editable;
  - Operating / expansion: PL+Pb+Q ≤ SPS only (the secondary range on the total, as the CAESAR II WRC summary).
- **Limits:** k below 1 or not a number is refused, only for an occasional case with S entered.
- **Code:** new `src/app/wrc/wrc-load-types.js` (pure: `WRC_LOAD_TYPES`, `WRC_LOAD_TYPE_TEXT`, `loadTypeOf`,
  `occasionalFactor`, `occasionalFactorProblem`, `codeCheckItems`). `buildCodeCheck` (cylinder) and
  `buildSphereCodeCheck` both use `codeCheckItems`; the code check gains `loadType` and `k` only for a typed case.
  `calculateWrc537Cases` passes each case's type and returns it on the case. `normalizeCase` keeps it. The panel
  has a type select per case (copied by "+ Add case"), a Type column in the envelope, and the type in the code check
  heading and caption. The report shows a Load type column, a line per case and k, only when a case has a type.
- **Check:** `scripts/wrc-load-types-check.mjs` (7 checks): each type's items, values and limits by hand on the
  γ = 5 case (p = 5 MPa, S = 40 MPa: sustained fails on PL+Pb 89.70 > 60, untyped passes on PL+Pb+Q 89.70 < 120);
  a typed k and SPS; no type exactly as before and a type never moving a stress; the envelope's worst ratio; a sphere
  and a pad; k's limits; the vessel file and a units switch; the reports. `e2e/wrc-load-types.spec.js`.

### 3.3zc Step E5 (decision 20): hold at the last plotted point of a curve

- **Why:** past a curve's plotted range the calculator refuses. Some users would rather read the curve at its last
  plotted point and see the result labelled.
- **What:** a setting "Past a curve end" (`curveEnd`, a shell key): `REFUSE` (the default, as before) or `HOLD`.
- **Owner's choice (2026-12-07):** spheres and cylinder.
- **With HOLD:**
  - cylinder: γ = Rm/T outside 5–300 is read on the end row (5 or 300), for the curves and the Table 7/8 factors;
    β outside 0.05–0.5 is read at 0.05 or 0.5 (a round attachment, or each term of a rectangular one);
  - sphere or head: each chart curve past its own U range is read at the end of that range;
  - only the curve value is held: the stress formula keeps the real β, Rm, T and r0 (so a moment stress on a held
    β is the end-point stress × end/β);
  - the result's tier is `HELD` ("Past the end of a WRC 537 curve…"), its first note lists each held read, and the
    report lists them with the curves and in a design-data row.
- **Still refused with HOLD:** the length rules (§4.5.2), β1/β2 outside 0.25–4, torsion on a rectangle, moments on a
  non-square lug below γ 15, and the sphere nozzle chart grid (γ and τ). None of those is a curve.
- **FE:** the shell-FE reference forces `REFUSE`, so the cross-check is unchanged.
- **Code:** new `src/app/wrc/wrc-curve-end.js` (pure). The empirical core is not changed: `wrc-calc.js` passes the
  held β or γ to the core's curve readers and the real β to the Table 5 evaluator; `wrc-sphere-calc.js` reads the
  sphere curves through `readSphOrdinatesHeld`. `wrcTierText` gives the method line. `TIER_ORDER` puts `HELD`
  between `INTERPOLATED` and `BLOCKED`, so an attachment with one held location is held.
- **Check:** `scripts/wrc-curve-end-check.mjs` (7 checks): off, every example and refusal as before and an older file
  the same; β held (P stresses equal the β = 0.5 case, moment stresses × 0.5/β); γ held (the core's own ordinates at
  γ = 300); rectangular terms; sphere curves at their U ends; the labels, a pad, the vessel table and FE; the file and
  the reports. `e2e/wrc-curve-end.spec.js`.

### 3.3zd Sphere benchmark request (step 5 of the empirical plan)

- **Why:** the sphere route (step E1) is checked against a hand sheet only; no other program has run it.
- **What:** `docs/SPHERE-BENCHMARK-REQUEST.md` with 3 cases, frozen in
  `validation/emp1/sphere-benchmark-request/sphere-benchmark-cases-v1.json`:
  - S1, the sphere nozzle example (γ 15, τ 2, exactly on SP-6/SM-6);
  - S2, the head trunnion example (a solid trunnion at the centre of a 2:1 ellipsoidal head, ID 2000, crown radius 1800;
    rigid charts SR-2/SR-3);
  - S3, a nozzle between charts (OD 262.5, wall 12.5: γ 10, τ 1.6, four charts).
- **Our results are frozen first** (`calculatorAtRequest`: U, the charts, the 8-point stress intensity, and for S3 the
  spread read on each chart alone, 54.35–74.12 MPa), so the comparison cannot be tuned to the answer.
- **Benchmarks card** `sphere-hand` (kind HAND): the hand sheet (8 points to 1e-9; nozzle 47.75 and head trunnion
  151.74 MPa at Au) and "Outside benchmark: requested, not yet run".
- **Checks:** `scripts/wrc-sphere-check.mjs` part 7 (every case consistent, accepted, as frozen, and in the doc);
  `scripts/wrc-benchmark-page-check.mjs` (six cards; the sphere numbers re-derived); the status check (the open
  question, KI-03 and the request agree); `e2e/app-status.spec.js` (six cards).
- **Next, when the owner sends the runs:** freeze each report's numbers as a JSON reference and check our 8 points
  against it, as for the CAESAR II nozzle; then the card gets a result and a tolerance.

### 3.3ze Canvas steps S1 and S2: select and edit on the sketch

- **What:** on screen the sketch is no longer only a picture. A click (or Enter) on another attachment selects
  it; a double-click (or Enter or F2) on a dimension opens a number box on it.
- **How, in `vessel-sketch.js`:** `buildVesselSketchHtml(input, { others, otherIndexes, interactive: true })`
  gives each dimension `data-field="<form key>"` (with `tabindex`, `role="button"` and an `aria-label` from
  `SKETCH_FIELD_NAMES`) and wraps each other attachment in `<g data-attachment="i" class="vsketch__att">`.
  Without `interactive`, and with `theme: 'print'` even with it, the output is byte-for-byte what it was, so the
  report is unchanged.
- **How, in `wrc-panel.js`:** the box (`[data-role="sketch-editor"]`) is placed over the dimension inside
  `.wrc__sketch` (kept inside its edges). It **writes to the form box** for that field and fires `input`, so
  `readForm()`, the unit conversion, `render()`, saving and every check work as if the user had typed in the
  form; there is no second path into the model. It refuses only what the form box would not take: not a number,
  below 0 for an unsigned field, or empty for a field that is not optional. Physical limits (a wall thicker than
  the radius) are the calculator's, shown in the result as before. Enter keeps the value, Esc cancels, Tab and
  Shift+Tab keep it and open the next or previous dimension, and leaving the box keeps a good value. Selection
  goes through the existing `[data-attachment]` click handler.
- **Not editable on the sketch:** loads; the angle when the attachment is at 0° (there is no angle dimension
  then; use the form or the unrolled view); spheres and heads (they have no sketch yet).
- **Checks:** `scripts/wrc-sketch-check.mjs` part 6 (every dimension names its field, for a nozzle, a lug, a pad
  with a corrosion allowance and a turned lug with a pad; the other attachments are selectable in both views;
  no hooks unless interactive on screen; the printed sketch ignores `interactive`); `e2e/wrc-sketch.spec.js`, a
  third test (Enter, Esc, Tab, refused values, an emptied optional input, US units, a click elsewhere, selecting
  by click and by keyboard, the angle).

### 3.3zf Shared drawing step K1: the drawing pieces move to `src/app/sketch/` (decision 21)

- **Why:** the owner's plan for one drawing tool used by both the WRC and LAFEA sides
  ([SHARED-DRAWING-PLAN.md](SHARED-DRAWING-PLAN.md), steps K1 to K11). K1 changes nothing on screen.
- **Frozen first:** `scripts/wrc-drawing-freeze-check.mjs` holds fingerprints (SHA-256, 16 hex) of every example's
  side view and end section (on screen, printed, and with the S1/S2 editing hooks; SI and US), its unrolled shell,
  and every `<svg>` in its whole-vessel report (fixed date). They were taken on main (e83fa9d) before anything moved,
  and they still match after. A change to `ARROW` was tried and caught. A later step that changes a drawing on
  purpose updates the fingerprints and says why.
- **Moved, unchanged:** from `vessel-sketch.js` to `src/app/sketch/svg-kit.js`: `PALETTES`, `FONT`, `ARROW`, `r2`,
  `esc`, `svg`, `line`, `text`, `circlePath`, `dimension` (with the Pdf-Hub attribution). `src/app/wrc/canvas-snap.js`
  moved to `src/app/sketch/canvas-snap.js` (`git mv`); `wrc-panel.js` and `scripts/wrc-unrolled-check.mjs` import it
  from there. `vessel-sketch.js` keeps the WRC layout: `sketchGeometry`, the two views, `editable`, `selectable`,
  `padBand`, `angleDimension`, `SKETCH_FIELD_NAMES`.
- **Guard:** `scripts/wrc-sketch-kit-source-guard.mjs`: every import in `src/app/sketch/` is another file there (no
  `wrc/`, `lafea/`, `project/`, `core/` or npm); `svg-kit.js` and `canvas-snap.js` use no DOM, storage or network;
  `vessel-sketch.js` has no own copy of the kit; nothing imports the old snapping path. An engine import was tried
  and caught.
- **Status page:** stage A of the roadmap no longer says "one saved model format read by both" or that the forms
  are replaced; it says one drawing tool for both, each with its own model and file, and the forms stay. Decision 21
  is recorded. `scripts/wrc-app-status-content-check.mjs` asserts both.

### 3.3zg Shared drawing step K2: undo and redo (decision 21)

- **What:** "Undo" and "Redo" in the WRC bar, and Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z), for every change to the
  vessel's inputs. Selecting an attachment or a load case is not a change (the owner's answer 3). Not saved.
- **The stack, `src/app/sketch/history.js`:** `createHistory(initial, { limit = 100 })` with `record(snapshot, key)`,
  `seal()`, `replace(snapshot)`, `undo()`, `redo()`, `canUndo`, `canRedo`. Snapshots are opaque strings, so it is
  engine-free (the source guard holds it to no imports and no DOM). Steps with the same key one after another are
  one step; `seal()` ends the run; a run that ends where it started is no step; the same snapshot is no step.
- **In `wrc-panel.js`:** `render()` ends with `recordStep()`: the snapshot is `inputsOf(vessel)` (shell and
  attachments as JSON, without `active` and each attachment's `activeCase`). The key of the edit being drawn
  (`editKey`) is set by the `input` listener (`input <attachment> <case> <the box's data-*>`) and by `moveTo` while
  dragging (`drag <attachment>`); every other render has none, so it is a step of its own. `change` (leaving a box),
  a value committed on the sketch, and the end of a drag call `seal()`. A drag cancelled with Esc records the start
  under the drag key, so it leaves no step. The first render starts the stack, so loading the page is not a step.
- **Going back, `restoreStep`:** the snapshot replaces the vessel and goes through `writeForm()` and `render()`,
  as opening a file does, so the results and any FE answer are looked up for the inputs shown (`feRunKey`). The
  selected attachment and load case stay where they still exist. While it draws, `restoring` makes `recordStep`
  call `replace()`, so the read-back is the present and nothing to redo is lost.
- **Keys:** a listener on the document handles Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z when the panel is shown and the
  focus is in it or on the page itself, not in a text box (a box keeps its own undo while typing).
- **Checks:** `scripts/wrc-sketch-history-check.mjs` (the stack: order, redo dropped by a new step, same snapshot,
  runs and `seal`, a run back to its start, `replace`, the limit); `e2e/wrc-undo.spec.js` (typing as one step,
  a sketch value, adding an attachment and selecting not being a step, Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z, a new edit
  dropping redo, an example, the units, a drag as one step, a drag put back with Esc as none); the status check.

### 3.3zh Modelling tool step C0: the falsifier harness and scope guard (decision 22)

- **Why:** the spec (docs/SHARED-DRAWING-PLAN.md) hands work packages to low-effort agents; their checks are
  trusted only if breaking the code makes them fail. Details of the design: the spec's §4 C0.
- **Files:** `scripts/lib/mutate-register.mjs` (loaded with `--import`; patches `fs.readFileSync` and
  `fs.promises.readFile`, then `syncBuiltinESMExports`), `scripts/lib/mutate-hooks.mjs` (the `load` hook; a stale
  mutation keeps the module's exports and puts `process.exit(3)` first, so it still links),
  `scripts/lib/falsify.mjs` (`falsify`, `runFalsifiers`, `occurrences`, `isMain`), `scripts/lib/work-packages.mjs`
  (`loadPackages`, `globToRegExp`, `scopeProblems`, `falsifierFileOf`, `coverageProblems`),
  `scripts/wp-scope.mjs`, `docs/modelling-tool/work-packages.json` (22 packages, 87 criteria),
  `scripts/lib/fixtures/falsify-toy/` (the harness's own fixtures; `run-all-checks` reads `scripts/` only, so
  they are not run as checks).
- **Outcomes:** killed (exit 1 with an assertion), survived (exit 0), stale (find not exactly once; exit 3 or
  caught on disk first), crashed (anything else). Only killed passes.
- **Checks:** `wrc-falsify-harness-check.mjs` (C0-AC1…6 on the toy fixtures), `wrc-sketch-falsifier-coverage-check.mjs`;
  falsifier files for both, and for the freeze check (2), the source guard (4) and the undo stack (6). 22
  falsifiers, all killed. Two weak spots they found are fixed: the harness check now tests that "found twice" is
  caught before the run, and K2 now lists the source guard that holds its purity criterion.
- **Cost:** each falsifier is one more run of its check (about 1 s each, about 3 s for the freeze check).

### 3.3zi Modelling tool step C1: the scene model, renderer and hit-testing

- **Why:** every sketch (WRC now, the LAFEA plate from K3, the FE layer from K7) is to be one shared kind of
  thing, so selecting, editing, keys and layers are written once. Spec §4 C1.
- **Files:** `src/app/sketch/scene.js` (`validateScene`, `isInteractive`, `walkItems`, the kinds and layers),
  `src/app/sketch/render-svg.js` (`renderScene`), `src/app/sketch/hit.js` (`hitTest`, `tabOrder`, `boundsOf`,
  `pathPoints`), `svg-kit.js` (`dimensionBadge`, factored out of `dimension`, same output).
- **The WRC sketch:** `vessel-sketch.js` builds its two views as scenes (`vesselSketchScenes`) and draws them
  with `renderScene`. Colours are palette keys, so one scene draws screen and print. The layout maths did not
  change. `buildVesselSketchHtml` keeps its signature and output; the panel, the report and the 3-D preview are
  untouched.
- **Byte-identical:** the 50 fingerprints are unchanged. The falsifiers found that the examples never drew an
  unnamed attachment or a rectangular one on the shell's face, so 10 variant fingerprints (each attachment
  turned to 45°, 90°, 180°, 270°, and unnamed) were taken on main (4df990e) before the move and now hold too.
- **Rules the renderer keeps** (they are what makes the bytes match): each top-level item is one line of the SVG
  body; a turned group is one line; another group's children are lines of their own (wrapped on screen when it
  selects something); empty text keeps its line; the stroke, fill and dash attributes keep the old order.
- **Checks:** `wrc-sketch-scene-check.mjs` (C1-AC2…4, and every WRC scene valid, with the keyboard reaching
  every hook), 14 falsifiers; the freeze check (C1-AC1), 3 new falsifiers; the source guard (C1-AC5: the new
  files are pure, the WRC sketch writes no SVG element), 3 new falsifiers. All killed.

### 3.3zj Modelling tool step C2: the adapter contract

- **Why:** each engine (WRC now, the LAFEA plate from K3, the FE layer from K7, heads from K9) gets its own
  adapter, written by a low-effort agent; the contract is what makes such an adapter safe to accept. Spec §4 C2.
- **Files:** `src/app/sketch/adapter-contract.js` (`checkAdapter`, pure), `src/app/sketch/adapters.json` (the
  registry, paths only), `wrcVesselAdapter` and `WRC_SKETCH_FIELDS` in `src/app/wrc/vessel-sketch.js`,
  `scripts/wrc-vessel-sketch-fixtures.mjs` (17 fixture models), `scripts/wrc-sketch-adapter-contract-check.mjs`.
- **The WRC adapter:** model = the vessel. `scene` gives the side or end view in SI or US; `value` is the form's
  display value (a length in the case's units); `commit` writes the form box `[data-k=field]` and fires `input`
  (nothing when unchanged); `selected` sets `active`; `snapshot` is the undo snapshot of step K2 (no `active`, no
  `activeCase`). The panel does not call it yet; C3 does.
- **Checks:** every registered adapter passes on its fixtures; each of the 8 rules is shown to catch its break on
  a toy adapter; the WRC adapter's units, snapshot and commit. 14 falsifiers on the contract check, 2 more on the
  source guard (the contract is pure and imports no adapter). All killed.

### 3.3zk Modelling tool step C3: shared interaction

- **Why:** the number box, the selecting and the undo keys were the WRC panel's own; the LAFEA plate (K3) and the
  other adapters need them unchanged. With C3 the core of the spec (C0 to C3) is done. Spec §4 C3.
- **Files:** `src/app/sketch/interact.js` (`mountSketch`, `valueProblem`, `bindUndoKeys`; DOM, imports nothing).
  `wrc-panel.js` lost `openSketchEditor`, `commitSketchEditor`, `cancelSketchEditor`, `sketchValueProblem`, its
  Ctrl+Z handler and `inputsOf`; it now mounts the sketch slot with `wrcVesselAdapter`, binds the shared undo
  keys, redraws the sketch with `sketchUi.draw(html)` and takes its undo snapshot from the adapter.
  `wrcVesselAdapter.commit` now returns whether it wrote, so only a changed value is sealed as an undo step.
- **Behaviour:** unchanged. The refusals are the same messages, now from `adapter.fields` (min 0 on every WRC
  sketch field; the pad and the cylinder length and position optional). A click on another attachment on the
  sketch is handled by the sketch and no longer reaches the panel's general click handler (it did the same).
- **Checks:** `wrc-sketch-interact-check.mjs` (C3-AC2, C3-AC3), 9 falsifiers, all killed. C3-AC1: the sketch,
  undo, vessel and unrolled e2e pass with no edit to their spec files.

### 3.3zl The local stress modeller (decision 23)

- **Why:** the owner's task R05: a 3-D modeller for local stress at one attachment, with geometry ready to mesh
  and to solve. Built in PR #59 (stages 1–51) and on `feat/ls01-stage52-common-trace` (stages 52–65), and landed
  as one PR on the owner's go-ahead (2026-12-11). It is outside the modelling-tool spec (decision 22), which still
  governs the shared SVG sketch.
- **Files:** `modeller.html` (its own page, a third Vite entry; "Local modeller" in the app menu);
  `src/app/modeller/*` (the feature graph, the OpenCascade worker through `replicad`, placement on shell surfaces,
  welds, junction loads, the WRC and legacy-FE links, the shell FE of the welded pair, the mesh hand-off and the
  native shell workspace); `tools/lafea-mesh/*` (Python and Gmsh 4.15.2, run outside the app);
  `src/core/local-shell/offset-coupling.js` (new) and `recovery.js` (AGENT-HANDOVER §2, upstream code changed);
  the stage-by-stage report `agents/PR59_workreport.md`.
- **Links to the rest of the app:** a round radial attachment on a straight pipe becomes a WRC case, calculated by
  the unchanged `calculateWrc537` or saved as a `.wrc.json` case. The legacy shell-FE request keeps the same
  junction loads. Nothing in the modeller writes to the vessel file or changes an empirical number.
- **Limits:** the patch shell FE joins the pair with an ideal rigid offset joint and takes mechanical loads only;
  the native shell route also takes explicit wall-pressure zones. Both are labelled "mesh/domain convergence
  pending"; there is no pass/fail or code acceptance anywhere in the modeller. Native meshing needs Gmsh outside
  the browser.
- **Checks:** `scripts/lafea-modeller-*-check.mjs` and `-falsifiers.mjs` (in `check:all`);
  `lafea-offset-joint-check.mjs` (a hand calculation of the joint: reduced stiffness, solution, equilibrium and
  work); `lafea-physical-shell-mechanics-check.mjs`; and two bridge checks moved out of the WRC checks when the
  work landed: `lafea-modeller-wrc-bridge-check.mjs` (the γ = 5 oracle built in the modeller, 8 points to 1e-9)
  and `lafea-modeller-legacy-fe-bridge-check.mjs`. Browser: `e2e/lafea-modeller*.spec.js` in the e2e job.
- **UI audit fixes (2026-12-11):** the straight-pipe envelope seam turned away from the attachment (trims of
  35 mm radius and up at 0° used to fail and vanish); failed bodies stay on the canvas faded orange with a plain
  OpenCascade message; a WRC screen built on failed geometry says so; a section axis with no offset cuts at 0.
  Findings and the open items for the layout rework: [modelling-tool/MODELLER-UI-AUDIT.md](modelling-tool/MODELLER-UI-AUDIT.md).
- **Samples (2026-12-11):** two icons at the left of the modeller toolbar load a sample model (replacing the
  current one, as Open model does): a solid trunnion on a pipe, and a nozzle through a pipe wall built by the
  cylinder-nozzle recipe. Both end in a WRC 537 screen. `src/app/modeller/samples.js`;
  `scripts/lafea-modeller-samples-check.mjs` (clean evaluation, round trip, governing WRC stress frozen);
  `e2e/lafea-modeller-samples.spec.js`.
- **Layout (2026-12-11):** the modeller page follows the WRC calculator's layout: one bar (samples, file, edit,
  Help, Recover edits, a Settings drop-down for display, history and kernel tolerances), then three columns that
  each scroll on their own. Left: Features, plus the analysis tools, all closed. Centre: a view strip, then the 3-D
  view and the drawing side by side ("3D share" sets the split), then a Results card with the WRC rows first.
  Right: properties, assembly, picking. From 851 px wide the page is one screen; 851–1199 px stacks the 3-D view
  over the drawing; at 850 px or less it is one scrolling column. The intro and long hints show only with Help.
  Every id, label and button name is kept: three buttons show shorter text and keep the full name as
  `aria-label`. The drawing scrolls in `.model-drawing-pane`, not in `#vessel-drawing`, so the number box still
  lands on its dimension. `e2e/lafea-modeller-layout.spec.js`.
- **Changes made when it landed:** the CI trigger on the feature branch removed; the two bridge checks moved into
  their own files, so `wrc-calculator-check.mjs` and `wrc-nozzle-fe-check.mjs` are back to main's text; three
  lint warnings fixed; these records added.
- **Was open, done 2026-12-23 (roadmap 3.1):** the native mesh steps were diagnostics that could not fail
  (`continue-on-error`, `|| echo`). They are now a gate in `native-mesh.yml` (§3.4), with the paired FE's density
  sweep judged by the convergence verdict (docs/NATIVE-MESH-GATE.md).

### 3.3zm Step L1: paste a table of loads (decision 24)

- **Why:** the owner's own jobs come first (decision 24), and every job starts with typing each attachment's
  loads, case by case. Now a table copied from a spreadsheet or a piping program report fills them all at once.
- **Files:** `src/app/wrc/loads-paste.js` (pure: `parseLoadsTable`, `planLoadsPaste`, `pasteSummary`), a
  "Paste loads" section under the attachment buttons in `wrc-panel.js`, styles in `wrc.css`.
- **The table:**
  - **Columns,** found by their header in any order: Attachment (or Nozzle, Node, Tag), Case, Type (optional),
    then either Fx Fy Fz Mx My Mz (global axes, cylinders only) or P Vc Vl Mc Ml Mt (WRC 537 axes).
    On a sphere or head the load columns are P V2 V1 M1 M2 MT, the form's names. Cylinder names are refused on a
    sphere, and sphere names on a cylinder, so no load lands in the wrong box.
  - **Matching:** attachments by name, letter case ignored. A known case name is replaced, and a new one adds a
    case (at most 20 per attachment).
  - **Units:** a unit in a header ("Fx (kN)", "Mx [ft·lb]") is that column's unit. Other columns use the force
    and moment units chosen with the paste, which start as the selected attachment's. Every load is stored in
    the attachment's own units, as if typed there.
  - **Load type:** with no Type column, a CAESAR II tag in the case name, "(SUS)", "(OCC)", "(OPE)" or "(EXP)",
    sets the type; EXP is operating / expansion, as in step E4. Otherwise an updated case keeps its type.
  - **Separators:** tabs (a spreadsheet copy), else semicolons, else commas, else spaces.
- **Behaviour:** a preview lists every row (replace or add, the type, the loads as the attachment will hold
  them). Apply stays off while there is any problem, and each problem names its line. Apply goes the same way as
  opening a file and is one undo step. No calculation changes.
- **Checks:**
  - `wrc-loads-paste-check.mjs`:
    - the CAESAR II check case's global loads, pasted, give CAESAR II's own WRC loads and the frozen governing
      stress;
    - units, matching, load types, separators;
    - 18 refusals, each leaving nothing to apply.
  - 13 falsifiers, all killed (criteria L1-AC1 to L1-AC5 in the file's header).
  - `e2e/wrc-loads-paste.spec.js` (3 tests): the paste fills three attachments; typing the same loads by hand
    gives the same governing stress; one undo takes the paste back; a bad row is refused and changes nothing;
    global loads in kN with the type from a CAESAR II tag.
- **Next (decision 24):** L2, allowable loads and what to change. A direct reader for the owner's CAESAR II
  report text waits for a sample of it.

### 3.3zn Step L2: allowable loads and what to change (decision 24)

- **Why:** on a job, after the check comes the question "how much more can it take, and what do I change if it
  fails?" Until now that meant trial and error in the form.
- **Files:**
  - `src/app/wrc/allowable-loads.js` (pure): `scaleLimit`, `loadDirections`, `loadLimits`, `thicknessStep`,
    `thicknessToPass`;
  - an "Allowable loads and what to change" section under the code check in `wrc-panel.js`;
  - styles in `wrc.css`.
- **What it finds** for the selected attachment and load case, with its pressure, allowables and load type:
  - **Factor:** how far the case's loads can be multiplied before the code check fails, and which check item
    fails first past it.
  - **Each load on its own:** the largest + and − value with the others zero. They are given in WRC 537 axes, or in
    global axes when the case is entered that way, with the sphere names on a sphere.
  - **Thickness:** the first shell thickness, in 0.5 mm steps (1/16 in in US units), at which every load case of
    every attachment passes. The shell is shared, so every attachment is checked. With a pad, the first pad
    thickness for this attachment's cases is also given.
- **Why the search is exact:**
  - The WRC 537 stresses at each point are linear in the loads, and the pressure stress does not change with them.
  - So each point's stress state is affine in a factor k on the loads. Its Tresca intensity is convex in k.
  - The code check's worst ratio is a maximum of such terms over the points and locations (or Pm, which is fixed),
    so it is convex too.
  - The factors that pass therefore form one interval, and bisection finds its end to 1e-4.
  - Shown values are rounded down to 4 figures, so each shown value passes.
  - The thickness search steps upward and does not assume a monotonic answer.
- **Behaviour:**
  - It runs only on the button, because it runs the calculation a few hundred times (about 1 s).
  - Any change to the inputs turns the answer into "press again".
  - It says plainly when there is no allowable S, when the pressure alone fails, when WRC 537 does not cover the
    attachment, or when no thickness within 200 steps passes.
  - No calculation changes; FE is untouched.
- **Checks:**
  - `wrc-allowable-loads-check.mjs`:
    - with no pressure the factor is 1 / ratio, since the stresses are proportional to the loads;
    - with pressure the factor passes and 0.02 % more fails, and the worst ratio is convex in the factor on a grid
      that crosses zero;
    - every single load, both signs;
    - every global limit on a nozzle turned to 45°, pasted back through the loads paste, gives a ratio of 1;
    - the thickness found is the first that passes, on one attachment and on the whole vessel, in SI and US;
    - every other answer, and the input left unchanged.
  - 13 falsifiers, all killed (L2-AC1 to L2-AC4 in the file's header).
  - `e2e/wrc-allowable-loads.spec.js` (3 tests):
    - loads × factor × 0.999 pass and × 1.001 fail in the app's own check;
    - the largest P on its own does the same;
    - the shell thickness found passes all three attachments, and half a millimetre less does not;
    - global-axes cases get global-axes limits.
- **Next:** the pipe-shoe batches of decision 25 (`docs/PIPE-SHOE-PLAN.md`), then settle the modeller PRs.

### 3.3zo Decision 25, pipe shoes: batch 1, foundations

- **Why:** the owner wants pipe shoes checked as their shoe workbook does: Kellogg line loads for the local stress
  in the pipe, and the weld group and shoe section for strength. The checks run on a shoe built and edited in the
  canvas and the 3D modeller. The plan, in batches with pass criteria, is `docs/PIPE-SHOE-PLAN.md`.
- **The workbook is private:** it is company copyright and holds the names of the engineers who made it.
  - Never commit it, its tables, text or numbers, and never name the company.
  - `.gitignore` covers `validation/*.xlsx`, `*.xlsm` and `*.xls`.
- **Private benchmarks:**
  - A script kept outside the repo (`D:\CodeE\_cache\shoe-oracle\extract-oracle.ps1`) has Excel open a read-only copy,
    with links off and nothing saved. It sets each case's inputs and recalculates, then writes every cell to
    `oracle.json` next to it.
  - It covers 580 local-stress cases (every template size × CS/SS × pad yes/no × five load cases) and 104 weld cases.
  - `scripts/lib/private-benchmarks.mjs` finds the oracle (`SHOE_ORACLE`, else that path) and validates it.
    `requireShoeOracle()` exits 78 where it is absent, and `run-all-checks.mjs` reports exit 78 as SKIPPED with the
    reason, never as a pass.
- **Checks:**
  - `shoe-confidentiality-check.mjs`:
    - spreadsheets in validation/ are ignored and none is tracked;
    - no tracked text file holds the workbook's identifying words, which are held only as SHA-256 hashes of words
      and word pairs;
    - the scan finds a planted canary.

    It has 3 falsifiers.
  - `shoe-private-benchmarks-harness-check.mjs`: a missing oracle is SKIPPED, and the validator names each fault in a
    made-up oracle. It has 6 falsifiers.
  - `shoe-private-benchmarks-check.mjs`: on the owner's machine, the oracle is complete and every case was
    recalculated with its own inputs. It prints counts only.
- **Next:** B2, the shoe definition and the Kellogg and weld engines, proven by hand calculations and by every
  private benchmark.

### 3.3zp Decision 25, pipe shoes: batch 2a, the shoe and its weld outline

- **Files:**
  - `src/app/shoe/weld-outline.js`:
    - `outlineProperties`: the length, centroid, I_L, I_C, c_L and c_C of straight weld lines, exactly;
    - `lineLoads`: f = M·c/I and W/length, refusing a moment across a lone line.
  - `src/app/shoe/shoe-model.js`:
    - plates (webs along the pipe, gussets around it), each placed by its centre, with its weld as one line or
      both faces;
    - `shoePreset` builds the eleven arrangements A–K from one consistent geometry each;
    - `plateProblems`.
- **Checks:**
  - `shoe-outline-check.mjs`:
    - one line;
    - the rectangle's section modulus b²/3 + b·d (the published weld-line value the workbook uses at the pad edge);
    - a sloping segment against numerical integration;
    - moving and turning;
    - all 11 arrangements against hand formulas;
    - line loads and refusals.

    It has 10 falsifiers, all killed.
  - `shoe-outline-benchmarks-check.mjs` (private; SKIPPED in CI) runs 102 cases: the real sizes and every type forced
    on four sizes.
    - B, C, D, E, G, H and I equal the owner's workbook to 1e-9.
    - A, F, J and K differ, each by one exact formula that the check proves:
      - **A:** the workbook counts one line, and I_C = L1·L2²/8.
      - **F:** the workbook's I belong to three webs L2 long, while its c and length belong to three webs L1 long.
      - **J:** I_C = L2³/12 + 5·L2²/8, which is dimensionally a length short.
      - **K:** the centroid divides by L1 + 2·L2.
- **For the owner:** type F is the workbook's type for 30" and up. With either consistent geometry, the sustained
  longitudinal stress at the shoe is up to about 60 % higher than the workbook's on the standard sizes, but it still
  passes. Which geometry is right is the owner's call, from the shoe drawing.
- **Next:** batch 2b (§3.3zq).

### 3.3zq Decision 25, pipe shoes: batch 2b, the Kellogg, weld and WRC 537 engines

- **Files:**
  - `src/app/shoe/shoe-kellogg.js`, the local stress at the shoe and at the pad's edge by Kellogg's line-load method,
    as the owner's workbook applies it:
    - SL = 1.17(fL + 1.5fA)√R/t^1.5 + PR/2t;
    - SC = 1.17(√(fL² + (k·fC)²) + 1.5fA)√R/t^1.5 + PR/t, with k = 1 in a thermal case;
    - at the shoe t is the pipe plus the pad, each less its mill tolerance (and the pipe less corrosion); at the pad
      edge t is the pipe alone, on the pad's rectangle of lines;
    - the allowable comes in already chosen for the load case (the criteria set is batch 3).
  - `src/app/shoe/shoe-weld.js`, the weld and the shoe's own section, for any arrangement of plates (cut into cells on
    the grid of plate edges, so overlaps count once):
    - the weld runs round the footprint: Z = (h/√2)·I/c and A = (h/√2)·perimeter;
    - the section uses the footprint's area: A and Z = I/c;
    - SL + SA and SC + SA are each checked against the allowable;
    - the largest horizontal loads fill the allowable.
  - `src/app/shoe/shoe-wrc.js`, the shoe through the WRC 537 calculator as a second opinion:
    - the footprint's bounding box goes in as a rectangular attachment, and the pad as the pad;
    - the loads map as P = +W, Vl = WL, Vc = WC, Ml = WL·height and Mc = WC·height;
    - where WRC 537 refuses (a 10" shoe with a pad: γ 7.8), its own reasons are passed on.
- **Checks:**
  - `shoe-engines-check.mjs`:
    - every formula by hand on made-up numbers;
    - the thermal case, the 1.75 branch, no pad, mill tolerance in % and in mm, and refusals;
    - the stresses scale with the loads when there is no pressure;
    - the weld and the section by the published formulas, with the parallel-axis term;
    - the WRC 537 input, a refusal and a run.

    It has 13 falsifiers, all killed.
  - `shoe-engines-benchmarks-check.mjs` (private; SKIPPED in CI):
    - 1,916 Kellogg stresses and every PASS/FAIL equal the owner's workbook to 1e-9;
    - 308 cases also equal it with the engine's own outline;
    - 1,392 weld-sheet values equal it.
    - The workbook's double-gusset (type B) section leaves out its gussets' parallel-axis term. The check proves that
      is the only difference, in 92 cases. The workbook's section is then the weaker one, so it is conservative.
- **Owner decision, 2026-12-16 ("Yes, webs of L1"):** type F is three webs of the web length L1 along the pipe, spaced
  across the gusset length L2, with one gusset across. That is the app's preset.
- **Gate fix:** `run-all-checks.mjs` ran only scripts named lafea, emp1 or wrc, so no `shoe-*` check had run in
  `check:all` (batch 1's included). It now takes `shoe` too (and `wrc-benchmark-page-check.mjs` with it). All 11 shoe
  checks pass locally; the private ones are SKIPPED in CI.
- **Next:** batch 3, the shoe in the calculator (templates, criteria set, results).

### 3.3zr Decision 25, pipe shoes: batch 3a, the pipe-shoe calculator

- **Where:** Empirical tab, a third sub-tab "Pipe shoe" (`src/app/shoe/shoe-panel.js`, `shoe.css`).
  - It is its own calculator, not an attachment type in the WRC vessel model as the plan first said. A shoe check
    has its own load cases, criteria and methods, and the vessel model would have had to carry all of them for no
    gain.
  - It uses the WRC calculator's classes for its look.
- **The case (`shoe-case.js`):**
  - Inputs:
    - the pipe and an optional pad, the design pressure, and Sc, Sh and the shoe material's hot allowable;
    - the arrangement A–K with L1, L2, plate thickness, height and weld leg;
    - the load cases: name, kind, W, WL, WC in kN, and an optional pressure of their own.
  - Units are fixed for now: mm, kN, bar(g), MPa.
  - `runShoeCase` runs every case through Kellogg, the weld and section, and WRC 537 (load type for sustained and
    occasional, against Sh).
  - An empty load-case list stays empty and is reported; it is never filled with example loads.
- **Criteria:**
  - Each kind of load case has an allowable of a·Sc + b·Sh.
  - The shipped set is labelled "Example, set your own". Editing it, or "Remember as my criteria", turns the label
    off.
  - My criteria are kept in this browser and used for every new case.
- **Saved:** in this browser, and in the project file as a `shoe` section (`project-file.js`). A project saved
  before it has no such section and leaves the shoe alone; a broken section is refused with a plain reason.
- **Results:**
  - the verdict with the worst ratio and where it is;
  - a table of every case;
  - for the picked case: Kellogg at the shoe and the pad's edge (t, line loads, SL, SC, ratios), the weld and shoe
    section (Z, A, stresses, largest WL and WC), and WRC 537 or its own reasons for refusing;
  - a plan view of the plates.
- **Checks:**
  - `shoe-case-check.mjs`: the case gives exactly what the engines give by hand (units, pressures, thermal, pad,
    criteria, weld allowable, WRC 537), plus the worst ratio, problems and the project section. It has 12
    falsifiers, all killed.
  - `shoe-case-benchmarks-check.mjs` (private; SKIPPED in CI): 308 of the owner's benchmark cases, typed into the
    case as the form holds them, give the workbook's 952 stresses and every verdict.
  - `e2e/shoe-calculator.spec.js` (4 tests):
    - the table equals the engine;
    - a FAIL, the criteria and a named problem;
    - arrangements, load cases, the pad switch, a reload and the project file;
    - the keyboard, and a phone width with no sideways scroll.
- **Next:** 3b, editing on the plan view (drag plates, type dimensions, add or remove plates, undo). Then 3c if
  needed (the loads paste and allowable loads for shoes).

### 3.3zs Decision 25, pipe shoes: batch 3b, editing the shoe on the plan view

- **The case:** it can hold the shoe's own plates (`shoe.plates`; null while it is an arrangement).
  - Its own plates need no arrangement dimensions.
  - Choosing an arrangement or a starting shoe goes back to one.
  - A saved project keeps the plates.
- **Editing** (`shoe-edit.js`, pure: move with snap, add, remove, update, `createHistory`; wired in `shoe-panel.js`):
  - drag a plate on the plan: it snaps to 5 mm, or moves freely with Alt held;
  - the arrow keys move the focused plate (Shift: 1 mm), Delete takes it away, and Enter or a double-click types
    its size;
  - a plate table where every value is typed (kind, x, y, length, thickness, one line or both faces);
  - add a web or a gusset.

  Editing any plate turns the arrangement into the shoe's own plates.
- **Undo and Redo** (buttons, Ctrl+Z, Ctrl+Y) cover every input of the shoe panel:
  - one step per edit: one drag, a run of arrow presses on one plate, or the typing in one field;
  - redrawing the plan does not end a step;
  - the focus comes back to the same control after an undo.
- **Checks:**
  - `shoe-edit-check.mjs`:
    - own plates give exactly the arrangement's results (5 types, saved in the project);
    - moves snap and equal the engines by hand;
    - ids stay unique;
    - plate problems are named;
    - undo is one step per edit, with redo.

    It has 13 falsifiers, all killed.
  - `e2e/shoe-plan-edit.spec.js` (4 tests):
    - a real mouse drag, then one undo and redo;
    - the keyboard, with Ctrl+Z per edit;
    - add, type, double-click and remove a plate, and go back to an arrangement;
    - a reload, the project file, and a phone width.
- **Next:** 3c if needed (the loads paste and allowable loads for shoes); then batch 4.

### 3.3zt Decision 25, pipe shoes: batch 3c, pasting loads and the allowable loads of a shoe

- **Paste** (`shoe-loads.js`; a "Paste loads" box under the load cases). A header row, then one row per case:
  - Columns: Case, Type (optional), the loads, and P (optional, bar).
    - Type takes SUS, EXP, OPE, OCC or HYD, or the full words. With no Type column, a CAESAR II tag in the name sets
      it.
    - The loads are W WL WC (the shoe's own) or Fx Fy Fz (global, from a restraint report). For global loads,
      W, WL and WC are the sizes of the forces along the vertical and pipe axes chosen with the paste.
  - Units in brackets (N, kN, lbf, kip), or the unit chosen with the paste; everything is stored in kN.
  - "Replace the load cases", or "Add or update by name" (case ignored). An updated case keeps the kind and
    pressure the table leaves out.
  - Every problem is named, and nothing is applied until the table reads cleanly. A paste is one undo step.
- **Allowable loads** (`shoe-limits.js`; a section in the results, worked out while it is open):
  - for each load case, the factor on all its loads together, and the largest W, WL and WC with the other two as
    they are;
  - statuses: OK, PRESSURE_FAILS, OTHERS_FAIL, NO_LOADS, NO_LIMIT;
  - covers Kellogg, the weld and the section, but not WRC 537, which is left out as it is from the verdict;
  - exact: each stress grows with every load, so the worst ratio passes 1 at one point. A bisection finds it to
    1e-10, and the value shown is on the passing side.
- **`runShoeCase` refactor:** it now uses `prepareShoeCase` and `checkLoadCase` (with `{ wrc: false }` for the
  search).
- **Weld and section:** they now use the sizes of W, WL and WC. An uplift or reversed load is as bad as the same
  push, and never takes stress away. The owner's benchmarks are all positive, so they are unchanged.
- **Checks:**
  - `shoe-loads-check.mjs`: reading, problems, merge and replace, the limits exact with every status, and uplift in
    the weld. It has 12 falsifiers, all killed.
  - `e2e/shoe-loads.spec.js` (3 tests): a restraint report pasted with one undo, a bad table, and the limits
    checked in the page.
  - Acceptance IDs SHOE-B3-AC5 and AC6 are added to the plan.

### 3.3zu Decision 25, pipe shoes: batch 6a, many supports at once

- **What it does:** a "Many supports" section in the shoe's results. Paste the loads of every support of a job, as
  one table, and each support is checked with this shoe: the pipe, pad, allowables, criteria and plates set on the
  left.
- **The table** (`parseShoeLoads(text, { supports: true })`):
  - columns: Support (or Tag, Node, Restraint), Case, Type (optional), W WL WC or Fx Fy Fz, and P (optional, bar);
  - a blank Support cell is the row above's, as a restraint report prints a node once over its cases;
  - a case name repeats across supports but not within one;
  - at most 200 supports and 50 cases per support.
- **Kinds and pressures:** from the table. Where the table has none, from the shoe's load case of the same name, so
  the kinds are set once in the load cases. Failing that, Sustained and the design pressure.
- **Engine** (`shoe-supports.js`):
  - `supportsFromPaste` turns the table into supports, and `runSupports` checks them;
  - each support's verdict, worst ratio, where and case are those of `runShoeCase` on its loads alone
    (SHOE-B6-AC1), plus the worst Kellogg, weld and section ratios;
  - WRC 537 is left out, as it is from the verdict;
  - a support with a bad load is not checked and says why, while the rest still are;
  - 200 supports × 5 cases take about 0.1 s, so the table updates live while the section is open.
- **In the app:**
  - "Worst first" sorts the table;
  - "Open" puts a support's loads in the load cases to see its detail, as one undo step;
  - the supports are kept in the case (`supports`, empty for an older file), so they are saved in this browser and
    the project file.
- **Fix found on the way:** the WRC `.wrc__summary` bar is hidden at desktop width (it is the phone's sticky bar),
  so the supports' verdict line has its own `.shoe__verdict` style.
- **Checks:**
  - `shoe-supports-check.mjs`: the table against the single checks one by one, reading, problems, kept, blocked. It
    has 11 falsifiers, all killed.
  - `e2e/shoe-supports.spec.js` (2 tests). All 13 shoe browser tests pass.

### 3.3zv Decision 25, pipe shoes: batch 6b, one shoe over a list of pipe sizes

- **What it does:** an "Every pipe size" section in the shoe's results. Paste a size table, and each size is the
  shoe on screen with that row's dimensions put in (`caseForSize`; a blank keeps the shoe's own). Each size is
  checked with the shoe's load cases: Kellogg, the weld and the section, not WRC 537.
- **Columns** (`parseShoeSizes`):
  - required: Size, OD;
  - optional: Wall, Pad width, Pad length, Pad thickness, L1, L2, Plate thickness, Height, Weld leg;
  - lengths are in mm, or "(in)" in a header;
  - at most 100 sizes.
- **Own plates:** a shoe of its own plates keeps them. L1, L2 and Plate thickness then do nothing, and the page says
  so.
- **Each size equals the shoe with that size typed in by hand** (SHOE-B6-AC1). A size with a bad dimension is not
  checked and says why, while the rest still are.
- **"How much more load each size takes"** (`sizeFactor`, on request): the smallest factor of the size's load cases,
  from shoe-limits.js. It is 0 when the pressure alone fails. It is slower (about 15 ms a load case per size), so it
  is a checkbox.
- **Open** puts a size's dimensions into the shoe, as one undo step. The sizes are kept in the case and the project
  file (`sizes`, empty for an older file).
- **Shared code:** `shoeVerdict` and `tally` now live in shoe-supports.js, so supports and sizes give their verdicts
  through one function. Two 6a falsifiers were pointed at it.
- **Checks:**
  - `shoe-sizes-check.mjs`: 11 falsifiers, all killed, including a size where the weld governs.
  - `e2e/shoe-sizes.spec.js`: 2 tests. All 15 shoe browser tests pass.

### 3.3zw Decision 25, pipe shoes: batch 6c, the report

- **What it does:** "Print report" and "Download report" in the shoe's bar.
  - The page is self-contained HTML in the WRC report's look (`REPORT_STYLE`, `reportDocument`, sign lines).
  - Print opens it in a new window (or downloads it if a window cannot open); "Save as PDF" in the print dialog
    makes a PDF.
- **Contents** (`buildShoeReportHtml`, pure):
  - the verdict, the inputs and the plates, the criteria (example criteria flagged), and the load cases;
  - the results summary;
  - for every load case, the Kellogg table with ML and MC and the formulas, the weld and section table, and the
    WRC 537 line or its reasons;
  - the allowable loads;
  - the supports and each one's loads, and the sizes (with load factors when the screen asks), when the case has
    them;
  - the methods with the benchmark status, the limitations, and the sign lines.
- **Same formatting as the screen:** numbers use the screen's formats (`fmt` from shoe-report.js). The labels
  (`KELLOGG_LABEL`, `WELD_LABEL`, `WRC_LABEL`) are shared, so the screen and the report say the same; the screen now
  shows the weld label too.
- **SHOE-B6-AC2 is checked two ways:**
  - `shoe-report-check.mjs` checks every report table cell by cell against the engines. It has 10 falsifiers, all
    killed.
  - `e2e/shoe-report.spec.js` reads every number shown on the screen, across all load cases, the limits, supports
    and sizes, and finds each in the downloaded report (more than 80 numbers).
- **First load:** the report code (with the WRC report pieces it uses) loads only when a report is asked for, by a
  dynamic import. Importing it at startup took the first load to 502.27 kB, over the 500 kB limit; it is now 490.92
  kB. The labels live in `shoe-labels.js` so the screen still has them. Print opens its window inside the click, so a
  popup blocker allows it, and the report is written in once loaded.
- **Also:** the lug FE checks get 10 minutes in `run-all-checks.mjs`. They took about 140 s alone on 2026-12-16 and
  timed out at 5 minutes inside the busy 6b gate, while passing alone.

### 3.3zx Pipe shoes: the retired workbook's database in the app (PR 1 of the retirement plan)

- **Owner's decision (2026-12-17):** the shoe workbook retires; its database moves into the app and the public repo.
  The file itself, its scanned pages and its names stay out (`shoe-confidentiality-check.mjs` still guards them).
- **`src/app/shoe/shoe-db.js`:** every table and rule of the workbook as data: material classes, ODs, schedule,
  B31.3 allowables and yields, II-D hot yields, the workbook's own hot allowables, its two standard shoe tables, and
  its rules (arrangement and section by NPS, corrosion allowance, mill tolerance, support material and temperature,
  the five load cases' criteria). Written once from the workbook by a private script; edit it in the repo from now on.
- **`src/app/shoe/shoe-lookup.js`:** `standardShoe()` sets a shoe up from class, NPS, pad, pressure and temperature,
  saying where every field came from; `valueAt()` interpolates a grade at a temperature; `hotAllowable()` applies
  D3 and D5; the shoe allowable is taken at the design temperature (D4: the owner's rule, "the workbook is not
  followed where it is technically wrong"). No screen yet (PR 2).
- **`docs/PIPE-SHOE-DATABASE.md`:** the map (workbook → database → calculator field) and the workbook's own
  inconsistencies D2–D6, each with what the app does.
- **Checks:** `shoe-db-check.mjs` (CI; 12 falsifiers) and the private `shoe-db-oracle-check.mjs`: 1,477 table cells
  equal; 580 local-stress and 104 weld cases set up from the workbook's own inputs give its 10,150 and 1,300
  looked-up values; 52 SS shoe allowables differ only by D6.

### 3.3zy Pipe shoes: "From the database" in the calculator (PR 2 of the retirement plan)

- **Owner's rule (2026-12-17):** "We will not use blindly the workbook when technically wrong." Where the workbook
  is wrong the app does it right and names the difference (D-numbers in `docs/PIPE-SHOE-DATABASE.md`).
- **The screen:** a "From the database" section at the top of the shoe form. It loads with the database only when
  opened (`shoe-standard.js`, a lazy chunk), like the report.
  - **Fill the whole shoe:** table, class, NPS, pad, design pressure, design temperature and an optional shoe
    temperature give the pipe, pad, shoe, allowables, the "Shoe workbook rules" criteria and the five load cases
    (Sustain, Thermal, Hydrotest, Occasional, Blast) with the table's loads. One undo step. The weld table gives
    the weld sheet's own section as plates.
  - **Fill only Sc, Sh and the shoe allowable:** from a pipe grade, a shoe grade and the temperatures.
  - **Where it came from:** the case keeps a `source` (saved with the project). A note above the form says what was
    filled, what has changed since (old → new), and what to look at (for example "type Sh" for stainless away from
    200 and 400 °C, D3; "type the shoe allowable" when the shoe material is beyond its table, D4).
- **Blast** is a kind of load case (its own criteria rule; the loads paste reads it).
- **Checks:** `shoe-standard-check.mjs` (CI, 9 falsifiers); `e2e/shoe-standard.spec.js` (3 tests); and the
  private `shoe-workbook-parity-check.mjs`: every workbook case, set up from its own inputs through the screen's
  functions and run by `runShoeCase`, gives the workbook's results (580 local-stress cases, 1,520 stresses and
  verdicts equal; 200 of types A and F differ only by the outline; 104 weld cases, 1,400 values equal; type B's
  section along the pipe left out, the workbook's missing term; 52 SS verdicts at the workbook's SH, D6).
- **First load:** 495.42 kB of 500 kB (the source note and its helpers); the database stays in the lazy chunk.

### 3.3zz Pipe shoes: every standard size and the report's title block (PR 3 of the retirement plan)

- **Every standard size:** "From the database" → "Fill the whole shoe and every standard size" fills the chosen NPS and
  puts one size row per NPS of the table and class into "Every pipe size" (one undo step). A size row now also carries
  its arrangement or plates, mill tolerance, shoe allowable and loads (`normalizeSize` keeps them only when given, so
  older projects are unchanged); `caseForSize` puts them in. A pasted size table reads W, WL, WC too (kN or "(N)").
- **Report:** a title block (calculation no., revision, date, project, prepared, checked, approved; `case.report`,
  saved with the project) at the top and in the sign-off; "Where the inputs came from" with each source and what has
  changed since; each size's loads and settings.
- **Shared words:** the form's fields and their labels moved to `shoe-fields.js` (panel and report).
- **Not blindly the workbook:** sizes the table gives no loads for are checked with 0, as the workbook does, and named:
  their pass is for pressure alone.
- **Checks:** `shoe-sizes-db-check.mjs` (CI, 18 falsifiers): 740 size rows equal filling each NPS by hand;
  `e2e/shoe-standard.spec.js` gains the every-size and title-block test.

### 3.3zz1 Pipe shoes: the screen loads when its tab is first shown

- `src/app/shoe/shoe-lazy.js` mounts a placeholder; the Pipe shoe tab's first showing loads `shoe-panel.js` (and what
  only it needs) with `import()`. Until then `getCase()` reads the case saved in this browser and `setCase()` (opening a
  project) saves it, so the screen starts from it. The engines and `shoe-case.js` stay in the first load: the project
  file needs them.
- First load: 498.47 → 440.97 kB of 500 kB. `scripts/bundle-size-check.mjs` now also fails when the shoe screen is not
  its own lazy chunk or is in the first load (proved both ways). `e2e/shoe-lazy.spec.js` checks nothing of the screen
  loads before the tab, a project's shoe set before then reaches it, and a reload on the tab loads it at once.

### 3.3zz2 Pipe shoes: checked against Kellogg Subject 3810 (PR 4 of the retirement plan)

- The 13 Kellogg pages in the owner's workbook were read from a private copy (never committed) and the method checked
  equation by equation: `docs/PIPE-SHOE-PLAN.md` §9 has every agreement and difference, by page.
- **K1:** the pressure stress is on the pipe's own wall T, not the pipe and pad (`kelloggStresses(f, { t, T, ... })`;
  each place returns `t` and `T`; the screen and report show both). **K2:** a criteria set may carry `cap`, the most
  any allowable may be (`allowableFor`, `isCapped`, `KELLOGG_TOTAL_LIMIT_MPA` = 206.84 MPa); the workbook's rules
  carry it, with its source; the criteria editor has the field and marks "(the limit)". **K3:** the resultant is kept
  (safe side), named in the label. The owner chose all three (2026-12-17).
- Effect on the workbook's 580 local-stress cases: K1 changes 14 verdicts, K2 43; the private checks prove those are
  the only differences. The method label now says "checked against Kellogg Subject 3810".

### 3.3zz3 Pipe shoes: the shoe in the 3D modeller (batch 5a)

- The modeller's assembly tool has "Pipe shoe (from the Pipe shoe tab)": prefix, host, station and azimuth (180 =
  underneath). It takes the shoe the Pipe shoe tab has saved in this browser (`pipe-shoe-source.js`: `shoePlates`,
  height, pad, outside diameter) and builds it with `pipeShoeAssembly` (`pipe-shoe-recipe.js`) as ordinary features:
  per plate a `polygon-extrude` and a `translate`, joined by `union`, `place-on-surface` and `trim-exterior`; with a
  pad, a `curved-pad` band (the pad, a body of its own) and a second band under the plates' footprint that cuts them
  so they stand on the pad. The overlap before the trim is worked out (the pipe's fall under the footprint + 1 mm).
- It refuses in plain words: another pipe size, not a straight pipe, no plates or height, a pad as thick as the shoe or
  smaller than its plates, past the pipe's end, a prefix in use. Hooks: one line each in `assembly-recipes.js` and
  `assembly-editor.js` (plus the editor's two fields), so #66 rebases over them.
- Proof: `scripts/shoe-3d-recipe-check.mjs` (22 shoes, A–K with and without a pad, each feature against the
  calculator's plates, evaluating cleanly; refusals) with 12 falsifiers; `e2e/shoe-3d.spec.js` builds a type E shoe
  on its pad with the solid kernel (the pad's volume equals the exact wrapped band), one undo, a refusal.

### 3.3zz4 Pipe shoes: "Open in modeller" both ways (batch 5b)

- The Pipe shoe tab's "Open in modeller" saves the case and opens `modeller.html#pipe-shoe`. The modeller then
  builds `shoeModel(case)` (`pipe-shoe-link.js`): a straight pipe from the tab's outside diameter and wall, the shoe
  or pad length plus 2 × OD long, and the `pipe-shoe` recipe at station 0.5, azimuth 180, prefix `shoe`. It replaces
  the model as one history step (Undo brings the old model back) and drops the hash. The Assembly card has the same
  as a button, "Open the Pipe shoe tab's shoe".
- "Send the shoe to the Pipe shoe tab" (`pipe-shoe-link-ui.js`) reads the shoe back with `readShoe` (each plate's
  kind, position, length and thickness; the height; the pad; the pipe's OD and wall), merges it into the tab's case
  with `mergeShoe` (only what changed is written; plates no longer the arrangement's become the shoe's own), writes
  `lafea-emp-app/pipe-shoe/from-modeller` `{ before, after, changes }` and opens the Pipe shoe sub-tab. The tab reads
  that record once: one Undo puts the case back, and a note lists what changed.
- To make the round trip exact the 5a recipe now puts each plate at its own plan position and of its typed size, and
  a `-centred` translate moves the whole shoe so its footprint is at the placement. The height and the pad width are
  rounded to 1e-9 mm when read back. `readShoe` refuses in plain words: no shoe, not on a straight pipe made here, a
  plate no longer a rectangle or lifted, plates of different heights, a pad and its cut of different thickness, a pad
  footprint as wide as the pipe.
- Proof: `scripts/shoe-open-in-modeller-check.mjs` (56 shoes round-trip exactly: A–K with and without a pad on 4" to
  48" pipes, and own plates with odd decimals; edits come back; loads, materials, criteria and weld leg never change;
  refusals) with 18 falsifiers; `e2e/shoe-open-in-modeller.spec.js` drives both buttons in the browser.

### 3.3zz5 Pipe shoes: the shell FE engine (batch 5c1)

- `src/app/shoe/shoe-fe.js` (pure): `solveShoeFe(shoe, { level })` builds and solves a pipe shoe as thin shells with the
  LAFEA.4 shell core (CST + DKT; the shared solver unchanged). The pipe (mean radius, clamped ends, shoe or pad length
  plus 2 × OD long), each plate a flat shell from the pipe's mid-surface to the base, the pad as pipe-plus-pad
  thickness, plates and pipe joined by exact rigid links where their nodes meet (a group of 6 unknowns per joint, so a
  web, a gusset and the pipe can share a point), the base one rigid body. Three unit cases (W, WL, WC of 1 kN at the
  weld group's centroid at base height) from one factorisation. A structured grid, graded fine at every plate foot,
  plate end, toe and pad edge, with the shoe's middle lines as grid lines and mirrored diagonals, so a symmetric shoe
  has a symmetric mesh.
- `shoe-fe-solve.js`: sparse Cholesky with nested dissection by coordinates (the seam and the base last). The finest
  10" mesh (125,000 unknowns) solves in about 50 s; the shared envelope Cholesky would need over 30 M entries, and
  IC(0) conjugate gradients took 26 minutes.
- What it gives, per unit case: IIW hot spots across each weld toe (toe = plate face + weld leg; read 0.4·T and 1.0·T
  out; T = pipe + pad on the pad), outside and inside, total, beam and local (total − beam). The beam stress comes from
  the shell's own section forces either side of the shoe (linear in each unloaded span by statics). Side toes are read
  only on the straight run (leg + T clear of the ends) and clear of other plates' toes. `shoeFeHotSpots(result, loads)`
  combines a load case, signs disregarded as Kellogg does. `cornerPeak` is reported and not used.
- Proof: `scripts/shoe-fe-check.mjs` (about 2½ min): five arrangements solve in equilibrium with energy = work; the
  new solve equals the envelope Cholesky; away from the shoe WC's moment and torque match a uniform clamped–clamped
  beam to 1 % (since 2026-12-22 the moment to 2 %, and its slope to 1 %) and WL's axial force exactly, W's moments follow statics; toes placed, read and combined as stated;
  type E is symmetric to 1e-11; level-0 numbers held; refusals. 12 falsifiers run its quick part (`SHOE_FE_QUICK=1`).
- The mesh study (10" type E on its pad, MPa per kN, levels 0, 1, 2 and the last change; solved again 2026-12-22
  with the shell core's repaired rotation rule, docs/SHELL-NORMAL-ROTATION.md, where the values before are listed). None
  moves more than 2 % (17 % before). 5c2 shows each FE number with its last change.

  | Case, place, surface, direction | Level 0 | Level 1 | Level 2 | Last change |
  |---|---|---|---|---|
  | W shoe outside along | 0.385 | 0.389 | 0.392 | 0.8 % |
  | W shoe outside around | 0.729 | 0.724 | 0.721 | 0.5 % |
  | W shoe inside along | 0.353 | 0.370 | 0.374 | 1.1 % |
  | W shoe inside around | 0.589 | 0.593 | 0.594 | 0.3 % |
  | W pad edge outside along | 0.448 | 0.448 | 0.450 | 0.5 % |
  | W pad edge outside around | 0.378 | 0.397 | 0.399 | 0.4 % |
  | W pad edge inside along | 0.135 | 0.134 | 0.136 | 1.4 % |
  | W pad edge inside around | 0.524 | 0.541 | 0.542 | 0.3 % |
  | WL shoe outside along | 0.620 | 0.588 | 0.592 | 0.6 % |
  | WL shoe outside around | 0.630 | 0.627 | 0.623 | 0.6 % |
  | WL shoe inside along | 0.519 | 0.523 | 0.528 | 0.9 % |
  | WL shoe inside around | 0.313 | 0.321 | 0.322 | 0.1 % |
  | WL pad edge outside along | 0.738 | 0.739 | 0.741 | 0.4 % |
  | WL pad edge outside around | 0.498 | 0.512 | 0.515 | 0.5 % |
  | WL pad edge inside along | 0.048 | 0.045 | 0.044 | 1.9 % |
  | WL pad edge inside around | 0.678 | 0.692 | 0.695 | 0.4 % |
  | WC shoe outside along | 1.424 | 1.586 | 1.592 | 0.4 % |
  | WC shoe outside around | 3.168 | 3.153 | 3.140 | 0.4 % |
  | WC shoe inside along | 1.087 | 1.212 | 1.217 | 0.4 % |
  | WC shoe inside around | 1.648 | 1.632 | 1.634 | 0.1 % |
  | WC pad edge outside along | 1.149 | 1.145 | 1.152 | 0.6 % |
  | WC pad edge outside around | 1.077 | 1.074 | 1.076 | 0.1 % |
  | WC pad edge inside along | 0.475 | 0.471 | 0.475 | 0.8 % |
  | WC pad edge inside around | 1.087 | 1.087 | 1.090 | 0.3 % |

### 3.3zz6 Pipe shoes: the shell FE beside Kellogg, and the weld in the modeller (batch 5c2)

- **On the tab:** "Shell FE cross-check: Kellogg beside a shell model of this shoe" (`src/app/shoe/shoe-fe-panel.js`),
  loaded only when opened. "Run the shell FE" solves the tab's shoe in a Web Worker (`shoe-fe-worker.js`): a coarse
  mesh (about a minute) and then, by default, a finer one (about two), with a Stop button. For each load case a table:
  Kellogg without its pressure term, the shell FE hot spot, FE ÷ Kellogg, the beam stress taken away, the change with
  the mesh, and where it was read; the corner peak (not used) and the model's limits below. An edit after a run says
  the run is out of date. A cross-check only: no number on the tab changes (SHOE-B5-AC3, checked).
- **The pairing** (`shoe-fe-compare.js`), checked on Kellogg 3810: SL is the stress in the longitudinal direction (p. 1,
  its pressure part PR/2T), SC the circumferential one (p. 2, PR/T). So SL sits beside the FE's hot spot along the pipe
  (toes across it: gusset sides, web ends, the pad's ends) and SC beside the one around it. The FE has Kellogg's walls
  (the pipe less mill tolerance and corrosion; the pad less its mill tolerance), the tab's plates, height, pad and weld
  leg; signs disregarded in both; the FE value is the larger of the outside and inside surfaces.
- **A third finding in the engine:** a plate toe closer to the pad's edge than 1.0·T is not read: IIW needs both read
  points on the toe's own wall. On the 24" standard shoe the gussets' outer toes are 13 mm from the pad's ends
  (1.0·T = 15.7 mm); read anyway, the finer mesh found no value there. Their inner toes are read.
- **The weld in the modeller:** the shoe's model has one weld interface, `shoe-weld`, a fillet of the tab's weld leg
  joining the plates (their trim) to the pipe, the modeller's convention for any attachment (its trunnion sample). The
  weld leg travels both ways with the shoe (a weld made bigger in the modeller comes back as the leg, listed; a model
  without the weld leaves the tab's leg). The pad's own edge weld is not a modeller feature: the weld op takes a trimmed
  attachment and a pipe.
- **SHOE-B5-AC2, the standard shoes** (carbon steel, from the database's local-stress table, the Sustained case; the
  three other kinds have the same loads). The finer mesh, its change from the coarser, MPa:

  | Shoe | Place | Kellogg SL | FE along | FE ÷ SL | Change | Kellogg SC | FE around | FE ÷ SC | Change |
  |---|---|---|---|---|---|---|---|---|---|
  | 10" E, pad | at the shoe | 28.0 | 37.4 | 1.34 | 2.8 % | 170.8 | 95.0 | 0.56 | 1.1 % |
  | 10" E, pad | pad's edge | 33.5 | 65.4 | 1.95 | 1.5 % | 41.6 | 41.8 | 1.01 | 0.9 % |
  | 10" E, no pad | at the shoe | 87.6 | 136.9 | 1.56 | 0.7 % | 534.8 | 302.7 | 0.57 | 2.5 % |
  | 24" E, pad | at the shoe | 67.3 | 67.4 | 1.00 | 2.9 % | 150.0 | 228.0 | 1.52 | 1.2 % |
  | 24" E, pad | pad's edge | 87.0 | 153.8 | 1.77 | 0.6 % | 96.6 | 99.3 | 1.03 | 3.1 % |
  | 24" E, no pad | at the shoe | 210.1 | 272.9 | 1.30 | 10.2 % | 468.5 | 654.2 | 1.40 | 7.3 % |
  | 48" F, pad | at the shoe | 53.3 | 26.0 | 0.49 | 1.2 % | 54.4 | 72.8 | 1.34 | 1.5 % |
  | 48" F, pad | pad's edge | 41.1 | 47.0 | 1.14 | 0.2 % | 43.2 | 40.1 | 0.93 | 0.3 % |
  | 48" F, no pad | at the shoe | 164.6 | 144.2 | 0.88 | 7.1 % | 168.0 | 170.1 | 1.01 | 2.3 % |

  What it says, unfitted: Kellogg is neither always above nor always below the shell's hot spot (FE ÷ Kellogg 0.49 to
  1.95; the table was solved again on 2026-12-22, 0.44 to 1.78 before). It is well above it around the pipe at the 10" shoe (Kellogg puts the resultant of fL and 1.5·fC into SC);
  it is below it along the pipe on the 10" shoe and its pad's edge (by up to 1.95 ×), and around the pipe at the 24"
  and 48" shoes on their pads (1.34–1.52 ×). The 24" shoe without a pad has not settled (7–10 % between the meshes).
  The two are not the same quantity (Kellogg's is a line-load bending stress at the attachment's edge, the FE's the
  IIW structural stress at the weld toe), so the gap is a finding to weigh, not a correction: nothing on the tab uses
  it. `scripts/shoe-fe-compare-check.mjs` holds the coarse mesh's FE ÷ Kellogg for the three padded shoes.
- **Proof:** `scripts/shoe-fe-compare-check.mjs` (about 2 minutes; the pairing, the walls, Kellogg less exactly its
  pressure terms, the larger surface, signs, the change between meshes, a thermal case, the tab unchanged, refusals,
  the held benchmarks) and 13 falsifiers (10 on the comparison, 3 on the weld leg's round trip);
  `scripts/shoe-fe-check.mjs` gains the pad-edge rule (a short pad) and its falsifier; the 5a and 5b checks gain the
  weld; `e2e/shoe-fe.spec.js` runs a 6" shoe in the browser's worker.

### 3.3zz7 WRC 537 on a sphere: a published worked example, and load directions

- **A published worked example as an independent check.** The owner brought "Engineering Practices with WRC 537
  Hemispherical Nozzle Evaluations" (January 2025; kept outside the repository). Its example, a 10 in. nozzle in a
  100 in. hemisphere with all six loads, is run through the sphere engine by `scripts/wrc-sphere-directions-check.mjs`:
  the same γ, ρ (τ here) and U, the same four charts and interpolation, seven of eight dimensionless values within its
  three printed figures (the eighth, Mx·√(Rm·T)/M, 0.0844 here against 0.0836, 1.0 %), the stress intensity at the
  eight points within 0.4 % (1099.7 psi against 1100.0 at Au), PL exactly (525.42 psi), and its Appendix B factors
  for a 0.25 in. fillet to nine figures. The guide also confirms the eight-point sign table entry for entry. Its own
  labels of the two Kb equations (Heywood, Peterson) are ambiguous, and its page 9 lists moment values its page 11
  does not use; the check compares the values its tables use.
- **Load directions (sphere and heads).** *(Superseded by §3.3zz9: with design pressure this version was unsafe.)* The engine always took each load's sign as entered (WRC 537 Table 3), as the
  guide does. New choice under the calculator's options, "Load directions": "As entered" (the default; every number
  as before) or "Worst of every direction" (not a WRC 537 rule), for loads whose directions are not known or that
  reverse. It is exact and cheap: reversing M1 with V1 (M2 with V2) only swaps C with D (A with B), and reversing every
  load leaves each stress intensity as it was, so the direct stresses of all loads positive cover every direction and
  only the shear's sign at a point can differ; at each point the shear from V and from MT are added. The check proves it
  equals the largest of all 64 sign combinations on four load sets. The result's notes and the report say when it is
  used. Cylinders are not touched (their own sign handling is a separate question).
- Proof: `scripts/wrc-sphere-directions-check.mjs` and 10 falsifiers; `e2e/wrc-sphere.spec.js` gains the choice.

### 3.3zz8 An ellipsoidal head's radius, worked out from the head

- WRC 537 §3.5.3 asks for "the mean shell radius at the attachment" in an ellipsoidal head without saying how. The
  common practice (and the published hemispherical-nozzle walkthrough of §3.3zz7) is ASME VIII-2 4.3.7.1's equivalent
  crown radius L = D·(0.44·k + 0.02), k = D/(2h): 0.9·D for a 2:1 head. New optional inputs for an ellipsoidal head:
  the head's inside diameter D, its inside depth h (empty: 2:1) and the attachment centre's distance from the head's
  axis. The form then shows k, L, the knuckle radius D·(0.5/k − 0.08), where the crown ends, and for comparison the
  true ellipsoid's two radii at the attachment (D at the centre of a 2:1 head, so L is 10 % smaller there). "Use L as
  the radius at the attachment" fills the radius box as one undo step.
- The result notes and the report (row `report-head-radius`) say the radius is L only while it is; a radius typed by
  hand is left alone. When the attachment's edge (a square footprint's corner) reaches past the crown, a note warns
  that the spherical method is less accurate there. k outside 1.7–2.2 (ASME's range): no L is offered.
- Proof: `scripts/wrc-head-radius-check.mjs` (the crown's end proven by geometry, the true radii against the
  parametric ellipse at 21 points) and 13 falsifiers; `e2e/wrc-sphere.spec.js` gains the helper.

### 3.3zz9 The worst of every direction, made exact, on any shell (fixes a fault in pull request 89)

- **The fault (unsafe).** The sphere's "Worst of every direction" of §3.3zz7 took every load positive and added the
  shear from V and from MT. That is the worst only without pressure: reversing every load then leaves each stress
  intensity as it was, but pressure does not reverse with the loads. With design pressure the option could fall below
  the true worst, and even below "As entered". The check proved the shortcut without pressure only, so it missed this.
  "As entered", the default, was never affected, nor any case without pressure. Stress intensity, MPa:

  | Example | p, MPa | As entered | The option before | The true worst, and the option now |
  |---|---|---|---|---|
  | SPHERE_NOZZLE | 0.5 | 60.37 | **42.43** | 60.37 |
  | SPHERE_NOZZLE | 2 | 98.25 | **80.31** | 98.25 |
  | HEAD_TRUNNION | 0.5 | 147.65 | **147.67** | 180.00 |
  | HEAD_TRUNNION | 2 | 232.40 | **232.42** | 264.75 |

  Any sphere or head result saved or printed with that option and a design pressure should be run again.
- **Now an exact search** (`src/app/wrc/wrc-directions.js`): every sign combination of the loads that are not zero (up
  to 64), with the pressure as entered; the one with the highest code-check ratio is kept, or the highest stress
  intensity when there is no allowable. Each stress component is proportional to one load, sign included, so the
  as-entered run holds all the search needs; the governing combination is then run in full, and every number shown is
  from that run. At most two runs for each location, not 64. With a pad, each location has its own governing directions.
- **Cylinders too.** Over 40 random load sets for each example the worst signs are at most 5 % above as entered without
  pressure, and up to 47 % with it (10 in. trunnion), so the choice is now offered on every shell. A cylinder saved with
  the choice on (set on a sphere first) ignored it before and follows it now.
- **The ranking leaves Pm out:** it is the pressure's alone, the same in every direction, and would hide the items that
  differ. When another direction has a higher stress intensity but a lower ratio (PL governing under large shears), the
  note says so and gives it: the stress intensity shown can then be below "As entered", the code check never.
- The notes name the directions that govern; the report has a table of the governing loads for each case and location;
  the inputs stay as typed. The shell FE comparison keeps the loads as entered, and says so. The allowable loads stay
  exact: the largest of convex ratios is convex.
- Proof: `scripts/wrc-load-directions-check.mjs` (brute force of the 64 runs on six shells, five pressures including
  Lamé and external, by stress intensity and by code check; the table above held) and 18 falsifiers;
  `scripts/wrc-sphere-directions-check.mjs` keeps the published example and the engine's pressure-free envelope, which
  the calculator no longer uses; `e2e/wrc-sphere.spec.js` covers a head and a cylinder.

### 3.3zz10 The maximum curves of §3.5.2, on a sphere or head (a choice, off by default)

- WRC 537 §3.5.2: some stresses peak slightly away from the attachment. The charts draw that peak as a dashed curve, and
  the designer may use it for a conservative result, though stresses from different places are then combined. The data
  was read in step E1 and not used. New choice under the calculator's options, shown for a sphere or head: "At the
  attachment" (the default; every number as before) or "Peak near the attachment". Key `maximumCurves`, shared by the
  shell; `src/app/wrc/wrc-maximum-curves.js` and `raiseEmp1Wrc537SphOrdinates` in the engine.
- **The read:** each chart uses its maximum curve where one is drawn at U and is above the regular one, with the chart's
  own interpolation weight. The published walkthrough of §3.3zz7 is met: Nx·T/P 0.0664 → 0.0948.
- **Two printed fits have a pole:** SP-1 My(max) at U 0.0519 and SM-7 Mx(max) at U 0.0502, inside the 0.05 they were
  taken to start from. The bulletin draws both, and SP-2 My(max) and SP-4 Mx(max), from U ≈ 0.055 only, where the fits
  agree with the drawing; they are read from there (`EMP1_WRC537_SPH_MAX_START`).
- **Plain substitution is not always conservative.** Where a raised stress opposes another (membrane against bending at
  one surface, P against a moment, a load against the pressure) it lowers the total: at 196 of 864 points in the check it
  is below the regular result. So each point keeps whichever choice of raised values gives its highest stress intensity,
  and PL is taken the same way on its own. The option can never be below the regular curves. With "Worst of every
  direction" the choice is made inside the search, for each combination of signs.
- **What it changes:** over 15,016 random cases (Dm/T 40–300, U 0.05–1.25) the governing stress intensity rose by at
  most 4 % and the governing PL by at most 34 %; the highest code-check ratio (bending classed Q) by at most 4 %.
- **What it does not cover:** Nx(max) is drawn to U ≈ 0.8 only and on several charts ends well above the regular curve
  (SP-9 4 times, SP-10 7 times). Past there the regular curve is used; the notes name each such curve. A maximum curve
  that ends within 7 % of the regular one has met it, and is not named. A regular curve not drawn at U still refuses.
- Figure SR-1 (the abridged §3.6 for a rigid attachment) combines SR-2 and SR-3 and adds nothing here; still not used.
- Proof: `scripts/wrc-maximum-curves-check.mjs` (brute force over every choice of raised values at 864 points, and over
  the 64 sign combinations in 96 cases) and 23 falsifiers; `e2e/wrc-sphere.spec.js` gains the choice.

### 3.3zz11 The shear stress on its own in the code check (a choice, off by default, any shell)

- The shear was always part of the stress intensity but had no limit of its own. New under Allowables, "Shear stress":
  "Not checked on its own" (the default) or "Checked on its own", with the limit as a share of S: 0.6, the strict end of
  the usual 0.6 to 0.8 (the walkthrough of §3.3zz7); editable, above 0 and at most 1. Keys `shearCheck` and `shearFactor`, shared
  by the shell; `src/app/wrc/wrc-shear-check.js`. Common practice, not a WRC 537 rule, and the screen and report say so.
- **The value is the highest shear anywhere around the attachment, not at the eight points.** On a round attachment
  WRC 537 eqs. 19, 48 and 49 vary as sin θ and cos θ, so both shear forces together reach their resultant between the
  points: √(V1² + V2²)/(π·r0·T), plus the torsion. The eight points hold each force alone and can be 1/√2 of it. On a
  square or rectangular footprint each face carries one force, so the points hold the peak. The walkthrough reads the
  points: 243.70 psi; the app gives 254.93 psi, and a note names both values whenever they differ.
- **Limits by load type:** factor·S; k·factor·S occasional; no item for an operating case (secondary range only).
- **When it decides:** PL ≤ 1.5·S already keeps the shear at the points to 0.75·S, so with one shear force the new item is at
  most 1.25 times stricter than PL; with two, up to 1.77 times, because the stress intensities are read at the points only.
- Kn, Kb, the pressure and the maximum curves do not touch it. Reversing a load does not change it, so "Worst of every
  direction" ranks without it, like Pm. The allowable loads include it (proportional to the loads, so still exact).
- Proof: `scripts/wrc-shear-check.mjs` (WRC 537's distribution walked round at 64 locations on 7 shapes) and 24
  falsifiers; `e2e/wrc-load-types.spec.js` gains the choice.

### 3.3zz23 The tab 1 usability review (2026-12-26)

Record, with what was not taken and why: docs/WRC-TAB1-REVIEW.md.

- **The attachment's own corrosion** (`attachmentCorrosion`, `src/app/wrc/wrc-attachment-wall.js`): `attachmentWall(input)` is the one
  place that takes it off, for the own-wall check, the fillet's stress (§B.4), the sphere's nozzle charts and the fatigue
  screen's run with its weld. **Blank takes nothing off,** so no saved case moves. It is never filled in from the shell's: the
  own-wall check says so (`uncorroded` on its result: the shell's allowance and the check with it), and "Take … off this wall
  too" copies it on the user's press. It comes off the inside; the outside diameter stays.
- **Loads:** the paste box moved into the load case section. An untouched starting case (`isUntouchedCase`: its name, no type, not
  global, its loads all blank or still the starting numbers) makes way for pasted ones. `loads-scale.js` multiplies loads.
- **A new attachment asks for its loads:** `addAttachment(vessel, i)` gives one case with blank loads; `{ loads: true }` duplicates.
- **An FE run carries its owner** (`fe.of`: attachment, case). The table's caption names that, not the selection, unless the run is
  on the inputs shown now.
- `--ui-nav-height` follows the app bar's real height (`main.js`).
- Proof: `wrc-nozzle-wall-check`, `wrc-loads-paste-check`, `wrc-loads-scale-check` with their falsifiers, `wrc-vessel-check`;
  `e2e/wrc-tab1-review.spec.js`.

### 3.3zz22 Stress categories at the junction (roadmap 1.2, 2026-12-22)

- `src/core/stress-categories/`: `section.js` (N and M on a section to membrane and bending, or a solid wall
  linearised), `table-5-6.js` (the ASME VIII-2 Table 5.6 rows the owner confirmed, by junction), `categories.js` (Pm, PL,
  PL + Pb, PL + Pb + Q or Q against S, 1.5·S and S_PS by load type; the same rules as the WRC 537 tab's code check).
- `src/app/stress-categories/`: the adapters for the nozzle, trunnion and lug shell FE and for the skirt, and the view.
  `nozzle-view.js` is loaded when an FE run starts, not with the page (the first load is near its 500 kB limit); the
  reports are handed its renderer. The convergence series has four more numbers, the membrane at A, B, C and D.
- No solver, frozen value or WRC 537 number changed. The Branch and Bare pipe tabs are not covered.
- 2026-12-23, the Trunnion and Shoe tabs: `trunnion-fe.js` and `shoe-fe.js` also give the stress at the toe itself
  (`section`, beside the hot spots, which are unchanged); `trunnion-categories.js` and `shoe-categories.js` sort it. S is
  the tab's Sh. The modeller's trunnion page does not show them.
- Checks: `lafea-stress-categories-check` and its falsifiers, `wrc-nozzle-categories-check` (the γ = 5 nozzle, about
  10 s), `lafea-toe-categories-check` and its falsifiers, `wrc-toe-section-fe-check`. Browser: in `wrc-calculator`, `wrc-vessel-fe-report` and `skirt-calculator`. Record: docs/STRESS-CATEGORIES.md.

### 3.3zz21 One convergence verdict for every FE number (roadmap 1.1, 2026-12-22)

- `src/core/mesh-convergence/`: `sequence.js` (the core's own classifier, moved out of
  `lafea-continuum-probe-convergence.js` word for word, and the same classes for meshes whose size ratios differ, by
  the general order equation of Celik et al. 2008, ASME J. Fluids Eng. 130(7) 078001), `verdict.js`
  (`judgeConvergence`: PASS, NOT_CONVERGED, SINGULAR or NOT_JUDGED). The limits and the accepted trends are read from
  `runContinuumConvergenceStudy`'s policy, not typed again.
- **The rule.** Pass = a publishable trend, the last change within the policy's limit, **and** the grid convergence
  index (factor 1.25, three meshes) within the same limit. The third condition is new here: the skirt's axial bending
  moves 1.7 % on its last mesh but has about 10 % left. Oscillating passed never, however small the
  swing, until 2026-12-25: since then it passes when it swings by no more than 2 % in all (the owner's decision; docs/MESH-SWINGS.md). A peak
  that keeps growing at a sharp corner (the shoe's corner, the skirt's corners, the attachment's edge) is SINGULAR.
- `src/app/convergence/`: the chip, the plot and table, and one file per tab saying which numbers are judged and
  against which limit. Unknowns N give the mesh size as N^(-1/2).
- **The number shown has not changed.** Every tab shows mesh 2 (`SHOWN_MESHES`), as it did; mesh 3 only judges. The
  nozzle and lug solve and show their default mesh first, then a coarser and a finer one (12, 16 and 24 patch
  divisions); if one of those fails, the numbers stay and read "Not judged". New finest levels: the skirt (8 elements
  through the wall) and the external pressure lobe (73 lines); the other tabs already had three.
- The buckling pressure is compared at the lobes of the number shown: the example's first mesh finds 3 lobes, the
  others 2, and a trend through two different modes means nothing.
- Two faults found in `extpressure-fe.js` on the way (the drawn buckled shape, the end thrust on the seam line) are
  corrected: see 3.3zz18.
- What it found on the tabs' own examples: the shoe's corner stress and the skirt's peaks are singular; the bare pipe's
  peak, trunnion point Au and the shoe's SC still move by growing steps on the finest mesh, all within 8 %; the
  external pressure is about 4 % above its extrapolated value, the unsafe side.
- Proof: `scripts/lafea-mesh-convergence-check.mjs` with 16 falsifiers (the first three let an oscillating series
  through), `scripts/lafea-convergence-wiring-check.mjs` (the shown mesh, the failure path, the skirt from solve to
  plot), `scripts/shoe-fe-check.mjs` part 5b (reproduces 3.3zz5's mesh table to its printed digits and judges every
  row), and the tabs' browser specs. The plate's Kt study is unchanged.

### 3.3zz20 External pressure, more: Table G to Do/t 1000, CS-2, stayed plates, cone junctions (2026-12-20, 2026-12-22)

- `src/app/extpressure/ug28-tables-more.js`: Table G for Do/t 150 to 1000 (140 cells; II-D metric 2015 and 2019, each
  cell keeping its source) and Table CS-2 metric (2019; 150 to 480 °C, 47 points, E per curve), as the owner supplied
  them in CSV with sources and a gaps list. Customary CS-2 points are kept for a cross-check only.
- `ug28.js`: Table G now runs to Do/t 1000 (`TABLE_G_ROWS`). Where a row has no value (the owner's gaps; past where
  rows 250 to 1000 stop) A is the recomputed Figure G anchored to the table at the gap's ends (`rowFactorA`), with
  `UG28_FILLED_WARNING`; refused unless `allowTheory`. CS-2 is offered for factor B (`MATERIAL_CHARTS`); its top
  curve is used below 150 °C ("up to 150 °C", the agent's reading of the chart's label); left of a curve its own E.
- `stayed-plate.js`, `stayed-plate-case.js`: UG-47 stayed plate with the UG-50 stay stress, with its own inputs in a
  fold on the Pipe external pressure tab. An Appendix EE half-pipe jacket check was built, passed its benchmarks, and
  was dropped on the owner's word ("ignore this calc", 2026-12-20).
- Benchmarks set first (docs/EXTERNAL-PRESSURE-MORE.md), all passed on the first run: the gap fill within 0.43 % on
  held-back points; Figure G recomputed within 0.5 % of every new cell; the public external pressure example's stayed
  plate (6.016 in, 1,080 lb, 5,500 psi). U8 of 3.3zz19 is unchanged.
- Proof: `scripts/wrc-ug28-tables-more-check.mjs` (15 falsifiers), `scripts/wrc-stayed-plate-check.mjs`
  (6 falsifiers), `e2e/ext-pressure-more.spec.js`.
- `cone-junction.js`, `cone-junction-case.js` (2026-12-22): Appendix 1-8 cone-to-cylinder junction under external
  pressure, large and small ends: area (Table 1-8.1 for Δ) and line of support (B, then A by `factorAFromB` in
  `ug28.js`, then I_s and I'_s). From the owner's package of public excerpts (kept out of the repo). Small-end N and A_Ts
  are the agent's reading by symmetry (judgement, labelled). K1-K7 against the code's Appendix L example all passed on
  the first run (A from CS-2 2.7 % above the example's chart reading). `scripts/wrc-cone-junction-check.mjs`,
  17 falsifiers, a test in `e2e/ext-pressure-more.spec.js`.
- Not done: the cone wall (UG-33(f): no source for its Le and Te), negative F_L or F_s (stopped), α above 60°;
  half-pipe jackets (dropped); HA-1 (so the example's 304 shells and heads are not benchmarked);
  Appendix 17 dimpled assemblies; UW-19 welded stays.

### 3.3zz19 UG-28 / UG-33 external pressure by the chart method, from tables (2026-12-20)

- `src/app/extpressure/ug28-tables.js` (Table G, Do/t 4 to 125 whole and 150 in part, 240 cells; HA-5 at 20, 205 and
  345 °C; ASME II-D metric 2023, typed in by hand from the public Bentley article KB0048623 and checked twice against
  it), `ug28.js` (factor A on logarithms of L/Do, Do/t and A; B on logarithms within a temperature and linear between
  temperatures; UG-28(c)(1) shells and UG-28(d)/UG-33 heads, the elastic rule left of the material line),
  `ug28-case.js` (the tab's case; takes nothing from the FE modules). Shown on the Pipe external pressure tab under its
  own heading, apart from the theory and the FE; no ratio between them is shown.
- **Copyright.** ASME marks II-D as copyrighted. The owner judged the numeric data public domain and asked for the
  tables (2026-12-20). Only numbers are in the repo. If that judgement changes, delete `ug28-tables.js` and the tab
  falls back to B typed in (Table G would need another source).
- Benchmarks set first (docs/UG28-EXTERNAL-PRESSURE.md): COMPRESS 2021 E4.4.1, E4.4.3 to E4.4.5; Bentley's head
  (B 0.7 % under theirs, inside the 1.5 % set knowing it); engtool's default. **U8 missed**: Figure G recomputed from
  von Mises's formula is within 0.5 % for long cylinders and 3 % for all but one cell, 6.4 % at Do/t 50, L/Do 0.088,
  against the 6 % set. The owner then chose (2026-12-20) to use the recomputed curve for Do/t 125 to 1000 on the
  tab, with a warning on every such result; the module refuses unless asked (`allowTheory`).
- Proof: `scripts/wrc-ug28-check.mjs` (digests of both tables, so a changed cell fails), 16 falsifiers,
  the second test in `e2e/ext-pressure.spec.js`.
- Not done: Do/t below 10 (UG-28(c)(2)), CS-1, CS-2 and the other material tables (not in hand; B typed in), the
  UG-33.1 Ko table (Ko typed in through Ro), cones, stiffening rings (UG-29), a report.

### 3.3zz18 Pipe under external pressure: linear buckling by shell FE (2026-12-20)

- `src/app/extpressure/`: `extpressure-theory.js` (Bresse's long tube; Donnell's equation, simply supported, lateral
  or with the closed ends' thrust), `extpressure-fe.js` (new: a linear buckling analysis on the LAFEA shell core, the
  shared solver unchanged: a static step at 1 MPa, then K φ = λ G φ with G = −(K_G + K_L), K_G each triangle's
  geometric stiffness from its membrane forces, K_L the follower pressure's load stiffness made symmetric; subspace
  iteration on the nested-dissection factor), `extpressure-case.js`, `extpressure-panel.js` (lazy,
  `extpressure-lazy.js`; FE in `extpressure-worker.js`). Its own sub-tab, "Pipe external pressure".
- The model is one lobe, θ from 0 to 2π/n, its last line of nodes tied to its first turned by 2π/n (cyclic symmetry,
  exact for a perfect round pipe), 33 or 49 lines across it; n is searched from Donnell's n while the pressure falls.
  Why: on the whole ring the flat triangles need about 48 lines a lobe (8 lines a lobe read 20 % high). A half lobe
  with planes of symmetry has a free mode in the shell core, as an even number of lines round a whole ring does.
- What is judgement: the follower load (the classical tube results assume it; without it a long tube reads a third
  high, B6); ends held round and free to turn (simply supported); no code check (UG-28 needs the ASME II-D charts).
- Proof: `scripts/wrc-ext-pressure-fe-check.mjs` (B1 to B6 set before the first run and all passed; the theory
  against Donnell written in wavenumbers; the static hoop stress, energy and Rayleigh quotient; one lobe against the
  whole ring; the search from a poor start), 16 falsifiers in its quick part; `e2e/ext-pressure.spec.js`.
  Record: docs/EXTERNAL-PRESSURE.md.
- Corrected 2026-12-22, on the owner's word: the mode shape was read in the order the mesh was built, though the model
  sorts its nodes by name, so the drawn shape was jagged (the pressure was right, and the lobes and half-waves read from
  it were too on every benchmark); and the closed ends' thrust was doubled on the lobe's seam line (B4 2.022 to
  2.024 MPa; the tab's example under 0.1 %). The check now holds the shape to one smooth wave and the thrust to
  p·π·Rm².
- Not done: UG-28 (needs the charts), stiffener rings of finite stiffness, out-of-roundness or collapse (nonlinear),
  a report and the project file.

### 3.3zz17 The strength of the nozzle's or trunnion's own wall (off by default)

- Enter "Allowable of the nozzle or trunnion" (an attachment input, `nozzleAllowable`) and the attachment's own wall is checked
  where it meets the shell: `src/app/wrc/wrc-nozzle-wall.js`, `nozzleWall` on an attachment's result. Not a WRC 537 rule (§3.5.1
  only warns of it) but the ordinary section check: ±M/Z − P/A, the highest section shear plus torsion, all at one point (the
  safe side), and in a nozzle the pressure: hoop, −p/2 through the wall, and its end pull both with and without, because the
  loads entered may or may not hold it. Tresca.
- **Limit: S of the attachment, k·S for an occasional case.** No 1.5·S for bending and no secondary range for an operating
  case: judgement, the strict side.
- **One verdict.** The wall is a row of the code check and counts in its PASS or FAIL, so the list of attachments, the load
  cases, the CSV and the vessel report follow. The shell's stresses do not change. Asked for without a usable wall thickness,
  the attachment is not calculated, with the reason, so an unmade check never sits beside a PASS. With no S for the shell
  there is no code check at all, and the block says so.
- The limits search covers it. No shell or pad thickness mends a failing wall, so `thicknessToPass` answers `WALL`.
- Not for lugs (the footprint holds the weld legs). Not included, and said: the local bending at the joint itself (FE), stress
  concentration, buckling, the weld.
- Proof: `scripts/wrc-nozzle-wall-check.mjs` (sections summed, Tresca by turning a cut plane, the stress walked round the wall, a
  hand sheet) and falsifiers; `e2e/wrc-nozzle-wall.spec.js`.
- **Its corrosion (2026-12-26):** `attachmentCorrosion`, 3.3zz23.

### 3.3zz16 Pipe shoes: the plate of a stainless pipe's shoe is a choice (D7)

- The workbook disagrees with itself: its material table gives an SS shoe A240 316/316L plate, its weld check A283 Gr.C (A387 from
  450 °C). The owner, 2026-12-19: configurable. Stainless is the default, as proposed to them: 316L is the lower one at 300 °C (91 against 107 MPa).
- "Shoe plate" in the "From the database" form, for class SS only (`SHOE_PLATES`, `supportMaterial(cls, nps, tempC, plate)`). It is kept
  with the case and named in its source line; carbon steel also gets a note. The plate's allowable follows the stainless choice (D3).
- D4 and D5 stay as built (the shoe at the design temperature, Sh interpolated); the owner was told on 2026-12-19. DSS, SDSS and CRA still
  follow the workbook's carbon steel rule: the database has no allowables for their own plates.

### 3.3zz15 Pipe shoes: stainless is 316L or 316, by choice (D3 settled)

- The owner, 2026-12-19: configurable, 316L by default. "Stainless values" in the "From the database" form shows when the pipe
  or the shoe is 316/316L; the choice is kept with the case and named in its source line.
- One set for Sc, Sh and the plate (`STAINLESS`, `stainlessAt`, `allowableAt` in `shoe-lookup.js`). The workbook mixed 316L's Sh with
  316's Sc, which is too high for a 316L pipe in every limit that uses Sc.
- 316L: only the values at 200 and 400 °C are on file. Elsewhere the next hotter one is used, the safe side; above 400 °C it is
  typed. 316: its row, up to 800 °F. Detail in `docs/PIPE-SHOE-DATABASE.md`, D3.
- `WORKBOOK_STAINLESS` reproduces the mixture for the two private checks against the workbook. It is never offered.
- Saved cases keep their numbers. Wanted: B31.3 Table A-1's TP316L row. Open: D4, D5.

### 3.3zz14 Pipe shoes: the weld table is the standard (D2 settled)

- The owner, 2026-12-19: of the workbook's two shoe tables, the weld sheet's is the standard. `STANDARD_TABLE` in
  `shoe-lookup.js` is the default of `standardShoe()` and of the "From the database" form, for the pipe and the weld alike.
- The local-stress table stays, named "(older)" in the list, the source line, the size rows and the report, and a note with
  each of its shoes (`olderTableNote`). It is the only one with DSS, SDSS, CRA and NPS below 1.5.
- Saved cases keep the table and numbers they were filled with.
- A table height that is not the weld sheet's 200 mm lever arm (CS NPS 1.5 to 6) is said.
- NPS 24 of the weld table looks like a slip (small shoe, large-pipe loads): `docs/PIPE-SHOE-DATABASE.md` §4. Open: D3 to D5.

### 3.3zz13 The attachment's side of the weld fillet (WRC 537 Appendix B §B.4)

- With Kn and Kb "From fillet radius" (step E3), the calculator now also gives the stress at the other end of the fillet, in
  the attachment itself: peak = Kn·|P|/A + Kb·M/Z, M the resultant of both moments, with the factors taken on the
  attachment's outside diameter (h = dn, §B.2). `src/app/wrc/wrc-attachment-side.js`, `attachmentSide` on an attachment's result;
  a block under the code check and one for each load case in the report. Nothing to switch on, and no other number changes.
- **Not the walkthrough's shortcut.** The guide of §3.3zz7 suggests the higher of the shell's and the nozzle's factors on the
  shell stresses. §B.3.1 gives the shell its own factors, and §B.4 puts the attachment's on the attachment's own P/A and
  M·c/I stress, so that is what the app does. Its two factors are met: 4.9307 and 4.5621.
- **Where no stress is given, with the reason:** a thin wall, because §B.4 says the method "would not be proper" for a thin,
  flexible nozzle (no number there; rm/t above 10 is used, judgement), so most standard pipe is told so; a hollow one with no wall
  entered; a lug, whose footprint includes the weld legs. Thicker hollow ones carry the caution.
- The wall thickness box, for spheres only until now, also shows on a cylinder when the factors come from the fillet. It is
  used for nothing else there.
- A peak stress for a fatigue check: no limit, not in the code check. Torsion, shear and pressure are not part of §B.4.
- Proof: `scripts/wrc-attachment-side-check.mjs` (the section summed over fibres) and 22 falsifiers;
  `e2e/wrc-appendix-b-scf.spec.js` gains it.
- The bulletin, the guide and the other basis documents are now in `docs/basis/` on the owner's PC, ignored by git; only the
  list, `docs/basis/README.md`, is committed.

### 3.4 CI and Pages

- **`ci.yml`:**
  - **checks job:** lint → `check:boundary` → `build` → `build:lafea` → `env -u GITHUB_ACTIONS npm run check:all`;
  - **e2e job:** the app specs on Chromium: wrc-calculator, lafea-example, lafea-plate, app-status, app-ui.
    Since decision 23 it also runs the modeller specs. Time limit 45 minutes, and 35 for one run of the tests (2026-12-26).
- **`native-mesh.yml`** (decision 23; a gate since roadmap 3.1, docs/NATIVE-MESH-GATE.md): the native mesh route
  (Gmsh in a venv; the native mesh, shell and paired-route returns, and the paired FE on three densities judged by the
  convergence verdict), after the two modeller specs that write their inputs under `reports/`. Runs on a PR that
  changes the route or is labelled `native-mesh`, by hand (Actions → Native mesh gate → Run workflow) and weekly
  (Monday 03:00 UTC). Every step fails the job when it fails; the evidence is the `native-solid-mesh-evidence` artifact.
- **`pages.yml`:** builds `dist/` and deploys after CI passes on `main` (since 2026-12-22; before, every push to `main` deployed at once). It can also be run by hand.
- **Three non-obvious fixes. Do not undo them:**
  1. **`.gitattributes` `docs/emp1/*.md text eol=crlf`.** The EMP1 oracle checks hash these files, and the
     stored hashes were taken from the CRLF copies.
  2. **`build:lafea` before `check:all`.** One artifact check needs that build.
  3. **`env -u GITHUB_ACTIONS`.** One upstream check switches on Advanced_Analysis's exact-head release gate
     when it sees GitHub Actions. An empty env override does not work.

## 4. Test state at handover

| Suite | Command | Result |
|---|---|---|
| Node checks | `npm run check:all` | 278 pass, 0 fail, 128 KNOWN (see `scripts/known-upstream-failures.json`) |
| WRC | `npm run check:wrc` | pass |
| FE cross-check | `node scripts/wrc-nozzle-fe-check.mjs` | pass, about 2 min. Not in CI. |
| e2e (all) | `npx playwright test` | 38 pass, 8 fail. All 8 also fail upstream and run on `lafea.html`. |
| e2e (new) | `e2e/wrc-calculator.spec.js`, `e2e/lafea-example.spec.js` | pass |
| Isolation / build | `npm run check:boundary`, `build`, `build:lafea` | pass |

**Local e2e tips:**
- the bundled Chromium is not installed, so set `PLAYWRIGHT_BROWSER_CHANNEL=chrome`;
- if the cold Vite server times out, start `npm run preview` (or a warm dev server) and set
  `PLAYWRIGHT_SERVER_PORT` to its port. 5180 was used.

**Windows shell tips:**
- Bash heredocs with backticks break, so write patch scripts to a file first;
- the in-app browser pane failed to navigate, so use Playwright probe scripts instead.

## 5. Current bundle (why 5.1 is next)

| Chunk | Size |
|---|---|
| `standalone-controller-*.js` (LAFEA and EMP.1 workbench) | **1,943 kB** |
| `main-*.js` (app and WRC calculator) | 49 kB |
| `nozzle-worker-*.js` (already a separate chunk) | 99 kB |
| EMP1 product-execution and qualification-sample chunks | 28 kB, 7 kB |

`src/app/main.js` statically imports `LafeaStandaloneController` and `mountLafeaView`, so every visitor
downloads 1.9 MB before WRC appears.

## 6. Next work: Phase 5 (details in NEXT-PHASE-PLAN.md)

### 5.1 Fast first load (next; about ½ day; no input needed from the owner)

1. In `src/app/main.js`, replace the static imports of the controller and `lafea-view.js` with a cached
   `import()`. Trigger it the first time someone opens the LAFEA tab or the "Full EMP.1 workflow (advanced)"
   sub-tab, and show "Loading LAFEA…" while it loads.
2. Keep the WRC calculator in the first load. Confirm that `wrc-calc.js` → EMP1 core does not pull the
   workbench back in. Check the Vite build output and the chunk graph.
3. Create one controller and share it between both views. Keep `globalThis.LafeaEmpApp` working, with its
   methods awaiting the lazy load. Update the e2e specs to wait for the tab rather than for page load.
4. Add `scripts/bundle-size-check.mjs`. Fail when the JS the first load needs (the entry chunk and its
   static imports, from `dist/.vite/manifest.json` or by parsing `dist/index.html`) is over 500 kB. Run it
   in CI after `build`.
5. **Done when:**
   - the first-load JS is under 500 kB;
   - `check:all` still shows 278 pass;
   - check:wrc and the two new e2e specs pass;
   - CI is green and the live site is smoke-tested (γ = 5 → 72.67 MPa, the LAFEA example loads and solves).
   - README test table and AUDIT-AND-ROADMAP progress are updated.

### Later items

- **5.2** — add Vc, Vl and Mt to the FE cross-check, plus an FE stress-intensity contour.
- **5.3** — a LAFEA input form for plates and plates with holes (Kt ≈ 3 check).
- **5.4** — benchmarks. Needs the owner's data.
- **5.5** — clean up the 90 stale upstream checks, and possibly `lafea.html`.
- **5.6** — spheres and rectangular attachments. Needs the owner's decision and their licensed bulletin.

## 7. Open questions for the owner

1. Can they supply CAESAR II or PV Elite WRC 537 outputs (inputs and the 8-point table) for 3 or more nozzles?
2. Are spheres or rectangular attachments needed now, or later?
3. Should `lafea.html` and its upstream-only e2e specs be kept or removed?

## 8. Working rules the owner set

- **Commit trailer:** end every commit message with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Remote Control:** the owner follows over Remote Control, so each closing message must stand alone and
  carry its question with the choices.
- **Status header:** the owner's hook asks for a status header (time, progress-page line, `⚙ NEXT:` effort
  line) at the top of every closing message. The hook output gives the exact lines.
- **Approval:** ask before starting a new phase. Keep plain language in the docs and the UI.
- **Copyright:** do not commit the WRC 537 bulletin or CAESAR training PDFs. They are git-ignored on
  purpose.

### 3.3zz12 The pipe trunnion (2026-12-19)

- `src/app/trunnion/`: `trunnion-kellogg.js` (Kellogg on a round weld line, reusing `shoe-kellogg.js`; the trunnion's
  own stress), `trunnion-case.js` (the case, each input's source, WRC 537 via the calculator), `trunnion-fe.js` (pipe and
  tube shells on the saddle weld line, rigid joints and cap, six unit cases, IIW hot spots, EPRI k),
  `trunnion-compare.js`, `trunnion-panel.js` (lazy, `trunnion-lazy.js`; FE in `trunnion-worker.js`).
- `shoe-fe.js`: `groupTransform` is exported for the trunnion model; nothing else changed there.
- Checks: `wrc-pipe-trunnion-kellogg-check` (the CRF workbook: line loads and trunnion stress exact; its conventions W1–W4 written
  out reproduce its 16 results), `wrc-pipe-trunnion-fe-check` (equilibrium; EPRI TR-110162 flexibility 16 of 18 within the
  pre-set 15 %, E5 a recorded miss; beside the nozzle model at β 0.32; mesh study; about 1¾ min), `wrc-pipe-trunnion-compare-check`.
  Browser: `e2e/trunnion-calculator.spec.js`. Record: docs/PIPE-TRUNNION.md.

### 3.3zz13 Bare pipe on a bearing (2026-12-19)

- `src/app/barepipe/`: `barepipe-hand.js` (the CRF workbook's S = 1.17·f·√R / t^1.5 ≤ 0.67·Sh and its table; the ring
  constant; Kellogg's 1.5 for comparison), `barepipe-series.js` (Bijlaard's double series with Morley's equation; the
  beam stress; the long-cylinder band), `barepipe-fe.js` (the pipe as CST + DKT shells, diaphragm ends, a graded
  structured grid with an odd number of lines round the pipe, the bearing as nodal pressure), `barepipe-case.js`,
  `barepipe-panel.js` (lazy, `barepipe-lazy.js`; FE in `barepipe-worker.js`).
- The shell core is unchanged. Found in it: a zero-stiffness mode on an even number of columns round a free cylinder,
  hoop elements must be under about 0.3·√(R·t), and the triangle split matters (docs/BARE-PIPE.md).
- Checks: `wrc-bare-pipe-hand-check`, `wrc-bare-pipe-series-check`, `wrc-bare-pipe-fe-check` (about 1¾ min). Browser:
  `e2e/bare-pipe.spec.js`. Record: docs/BARE-PIPE.md.

### 3.3zz14 Vessel skirt (2026-12-20)

- `src/app/skirt/`: `skirt-hand.js` (the CRF workbook's chart method, its digitised table kept as it is; fin theory,
  c = 0.444; the long-cylinder shell estimate at the skirt's top), `skirt-axi.js` (new: axisymmetric Q8 for steady heat
  conduction with convection, and linear thermoelasticity; LAFEA's envelope Cholesky), `skirt-fe.js` (shell bottom,
  attachment ring, 2:1 head and skirt as Q8 blocks joined by position; linearised sections), `skirt-bench.js` (T1 to T4
  models and closed forms), `skirt-case.js`, `skirt-panel.js` (lazy, `skirt-lazy.js`; FE in `skirt-worker.js`).
- No upstream solver changed. The workbook's expansion table (a code table) is not in the repo: α is typed.
- An optional allowable S screens the thermal range against 3·S (`RANGE_FACTOR`); the sources found are `SKIRT_BASIS` on
  the tab and docs/SKIRT.md section 7.
- Checks: `wrc-skirt-hand-check` (W1 exact), `wrc-skirt-fe-check` (about 1 s; T3 σr peak a recorded miss). Browser:
  `e2e/skirt-calculator.spec.js`. Record: docs/SKIRT.md.
