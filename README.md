# LAFEA + Empirical/WRC

> **Working on this repo (people or agents)?** Start with [docs/AGENT-HANDOVER.md](docs/AGENT-HANDOVER.md): what the
> app is, the rules, how to verify a change and where things stand. The next 5 coding steps are planned in
> [docs/NEXT-5-CODING-STEPS.md](docs/NEXT-5-CODING-STEPS.md) (the phases behind them in
> [docs/PLAN-NEXT-3-PHASES.md](docs/PLAN-NEXT-3-PHASES.md)).

A standalone app with two working views and a status page, extracted from
[reallakshman19/Advanced_Analysis](https://github.com/reallakshman19/Advanced_Analysis)
at `11eca8e40` (main, 2026-11-25):

| View | What it is | Controller config |
|---|---|---|
| **LAFEA** | Local finite-element analysis workbench (2D continuum, shell, trunnion footprint, weld profile…) | `LafeaStandaloneController`, `initialStage: 'LAFEA.3'` |
| **Empirical / WRC** | Opens on the **WRC 537 calculator** (below). The full governed EMP1 workflow is kept as the "Full EMP.1 workflow (advanced)" sub-tab. | calculator: `src/app/wrc/`; workflow: same controller, `presentationMode: 'ANALYTICAL_CALC'`, `analyticalOnly: true`, `initialStage: 'LAFEA.1'` |
| **Status & roadmap** | The app's vision, what works today, **known issues** (what happens, what to do today, fix status; filter by area), **improvements planned** and the **future roadmap** toward a universal canvas and an empirical local-stress solver. | `src/app/status/`; the content is plain data in `status-content.js` |

The LAFEA tab and the advanced EMP1 workflow use the same two configurations the
upstream combined app uses for its `LAFEA` and `EMPIRICAL` tabs
(`src/workspace/bootstrap.js` upstream). They run without the combined workspace,
LFEA, pipe-model, event bus, mock data or benchmark panels.

**First load.** Opening the app downloads the shell and the shared calculations (about 290 kB of JS). Each calculator's
screen, the WRC 537 one included, is downloaded the first time its tab is shown.
The LAFEA workbench (about 1.9 MB) is downloaded the first time you open the LAFEA tab or
the "Full EMP.1 workflow (advanced)" sub-tab; "Loading LAFEA…" shows meanwhile. If that
download fails, the tab says so and offers "Try again". `npm run check:bundle-size` fails
the build in CI if the first-load JS grows past 500 kB. `globalThis.LafeaEmpApp` still works;
`await LafeaEmpApp.whenReady('LAFEA')` waits for the workbench, and the LAFEA view's
`loadExample`, `solveExample` and `getState` now return promises.

**Screens and keyboard.**
- **One look.** The calculator, the plate form, the status page, the LAFEA workbench and the advanced EMP.1
  workflow share one look (`src/app/theme.css`; the workbench's colours are mapped in
  `src/app/lafea/workbench.css`, so the original `lafea.html` page keeps its own).
- **Technical details.** The LAFEA workbench and the advanced workflow hide their internal codes, JSON paths,
  custody and qualification records until you tick "Technical details" (in the LAFEA example bar or above the
  workflow). The choice is remembered.
- **Screen sizes.** On a laptop the WRC form and results sit side by side. On a tablet held upright or a phone
  they stack, and a strip under the app bar keeps the governing result in view.
- **Links.** Each view has a link: `#LAFEA`, `#EMPIRICAL` or `#STATUS`.
- **Keyboard.** The tabs work with the arrow keys and Enter, and "Skip to content" is the first Tab stop. In
  the LAFEA model view the whole mesh is one Tab stop; the arrow keys move between its elements.
- **Screen readers.** They hear the governing result as one sentence when typing pauses.
- **Project menu** (Phase 6, `src/app/project/`), at the right of the bar:
  - **Save project / Open project…:** one `*.lafea-project.json` file holds both tabs' inputs, in separate
    sections: the vessel (WRC) and the plate (LAFEA). Each tab reads only its own (decision 13). Inputs only:
    results are recomputed on opening, and FE results are not saved. Vessel and older case files open too.
    A wrong file is refused before anything is replaced.
  - **Print project report:** one report in three independent parts.
    - Part A, the WRC 537 vessel report as on its own;
    - Part B, the shell-FE cross-check, only if it was run on the current inputs, as a ratio;
    - Part C, the plate, with its results only if they were solved on those inputs.
    No number moves between the parts.
  - **Export tables (CSV):** the vessel summary, every eight-point table, and the plate's convergence study,
    in the display units, with the unit in each column heading.
  - Saving or opening a project does not download the LAFEA workbench: when that tab was never opened, the plate
    inputs are read and written in browser storage.

## LAFEA example

The LAFEA tab has an example bar:

- **Load: Cantilever plate, end shear.** A 200 × 40 × 10 mm plane-stress plate, fixed on the left
  edge, with a uniform end shear traction. It is mounted on the qualified domain-first route, and its
  mesh is generated and qualified.
- **Solve + convergence study.** Solves, then runs the governed three-level mesh study (40 / 20 / 10 mm)
  on the tip deflection. The workbench publishes results only after this study passes.
  - Tip deflection converges to −0.508 mm, which is 1.4% from Timoshenko beam theory.
  - Root bending stress is 150.2 MPa, against 150.0 MPa by hand.

You can also use the workbench's own Run and Convergence steps after loading.

## LAFEA plate form

"Set up a plate", under the example bar, builds your own plane-stress plate without writing JSON:

- **Shape:** a rectangular plate, or a plate with a central round hole.
- **Inputs:** length, height, thickness, hole diameter, E and ν.
- **Each edge:** a support (free, fixed, or a roller in x or y) and a uniform normal stress (+ = tension)
  and shear stress.
- **Mesh size h:** the convergence study solves h, h/2 and h/4. Near a hole the mesh is finer
  automatically.
- **Checks:** it explains any input it can't use. For example, supports that let the plate slide or
  rotate, a load on a fixed edge, a hole that is too big, or a mesh that would take too long.
- **Saving:** the inputs are remembered in the browser.
- **Units:** SI (mm, MPa) or US (in, psi). The model is always built and solved in mm, N and MPa; the units
  only change what the form and the results show, and switching back shows the typed values again.
- **Help text** under every input, read by screen readers with it. "Help text" hides the lines; the choice is
  shared with the WRC calculator.

It uses the same domain-first route as the example. "Solve + convergence study" then reports:

- **The convergence study,** on the total displacement at the middle of the most loaded edge, or on a
  point and quantity you choose. When it passes, the workbench publishes the results.
- **For a hole, Kt:** the peak principal stress just inside the hole edge, 90° from the load, divided
  by the applied stress. It is read on the finest and coarsest mesh, and compared with the
  finite-width reference for uniaxial tension (3.0 for an infinite plate).

**Kt check (the default):** a 400 × 200 × 10 mm plate with a 20 mm hole (d/W = 0.1), fixed on the left,
with 100 MPa on the right.
- The study passes (MONOTONIC_CONVERGING), and Kt = 3.047, against 3.025 from the reference (+0.7%).
- The peak moves 1% between the 40 mm and 10 mm meshes.
- It takes about 30 s in the browser.

**Why Kt is not the study's result point:** the hole edge is meshed by its curvature (15° segments) at
every level, so the stress there wobbles by 1–2% between meshes instead of following a trend. The
governed study correctly refuses to call that convergence. See
[docs/AUDIT-AND-ROADMAP.md](docs/AUDIT-AND-ROADMAP.md).

## WRC 537 calculator

This calculates WRC Bulletin 537 (2013) local stress in a **cylindrical shell** at a
**round attachment** (nozzle, trunnion) or a **rectangular attachment** (lug, plate), at the 8 WRC points
(A–D, outside/inside surface).

- **Units:** SI (mm, MPa; loads in N or kN, and N·m, kN·m or N·mm) or US customary (in, psi; loads in lbf or
  kip, and in·lbf, ft·lbf, in·kip or ft·kip).
  - Switching converts the form and the loads, and the results, report and FE contour follow.
  - The calculation itself always runs in mm, N and MPa (`src/app/wrc/wrc-units.js`).
  - The choice is saved with the case, and an example opens in the units you chose.
- **Help text** under every input says what it is and how it is used, for example which way +P points. Screen
  readers read it with the input. "Help text" in the bar hides it.
- **Sketch** (canvas step A1, `src/app/wrc/vessel-sketch.js`): a side view and an end section of what you
  entered, with dimensions:
  - the shell's OD, length and wall, and the corrosion allowance (dashed);
  - the attachment at its station, and a pad;
  - drawn to scale except the attachment's height, which is not an input;
  - redrawn as you type, in the case's units, and printed in the report;
  - each view is named for screen readers, and "Sketch" folds it away.

  The sketch only reads the case, so the results are the same with or without it. Its dimension lines are
  adapted from Pdf-Hub (MIT). They are drawn with the shared drawing pieces in `src/app/sketch/`, which the LAFEA
  side will use too (decision 21, [docs/SHARED-DRAWING-PLAN.md](docs/SHARED-DRAWING-PLAN.md)); that folder holds no
  engine code.

  **Editing on the sketch** (canvas steps S1 and S2):
  - double-click a dimension, or focus it with Tab and press Enter: a number box opens on it, in the case's
    units. Enter keeps the value, Esc puts the old one back, Tab keeps it and opens the next dimension, and a
    click elsewhere keeps it;
  - every dimension can be changed: the shell's OD, length, wall and corrosion allowance, the attachment's size,
    position and angle, and the pad's size;
  - the box writes to the form box for that input, so the units, the result and the saved file are the same
    as typing in the form. A value the form would not take (not a number, below 0, or empty when it is needed)
    is refused with a message;
  - a click on another attachment, or Enter on it, selects it, as its button does;
  - the printed report's sketch has none of this and is unchanged.

  **Undo and redo** (shared drawing step K2): "Undo" and "Redo" in the bar, or Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z),
  for every change to the inputs: typing in the form (one box, typed and left, is one step), a value typed on the
  sketch, a drag (one step however far; a drag put back with Esc is none), adding or deleting an attachment or a
  load case, the units, a loaded example or file. Selecting an attachment or a load case is not a change. While
  you type in a box, Ctrl+Z is that box's own undo. The steps are kept for this visit only, not in the file or the
  browser's storage. The undo stack is `src/app/sketch/history.js`, shared with the LAFEA side.
- **Several attachments on one shell** (canvas step A2, `src/app/wrc/vessel-model.js`), in the "Vessel" box
  above the form:
  - up to 20 attachments, each with its name, type, size, pad, position along and around the shell, Kn/Kb
    and load cases. The shell, pressure, allowables and method settings are shared by all of them;
  - pick one to edit it in the form. "+ Add attachment" starts a new one with the selected one's type and size, a quarter
    turn round, and blank loads for you to enter; "Duplicate N1 with its loads" copies it whole; "Delete attachment";
  - the sketch shows all of them, the selected one highlighted and dimensioned (its angle in the end section);
  - with two or more, a table gives each one's governing stress intensity, point, load case and code check,
    and names the highest;
  - each attachment is checked on its own, exactly as a single case: WRC 537 does not cover two attachments
    close together. The position around the shell is used for the drawing only;
  - the report is for the selected attachment, says which one it is, and its sketch shows the whole shell.
- **Layout: the shell unrolled** (canvas step A3, `src/app/wrc/vessel-unrolled.js`, `src/app/sketch/canvas-snap.js`), folded
  under the sketch until opened: the outside of the shell cut along the top and laid flat, position along left
  to right and angle around top to bottom:
  - every attachment and pad at its true size; one that crosses the 0°/360° cut shows at both edges. A long
    thin shell is stretched around to stay workable, and the caption says by how much;
  - drag an attachment to move it. It snaps to a grid (a round step along, 15° around) and lines up with the
    other attachments; Shift moves it only along or only around, Alt moves it freely, Esc puts it back, and
    "Snap" turns snapping off;
  - or focus it and use the arrow keys: one grid line at a time, a small step with Shift;
  - moving changes the attachment's position along and around, the same two inputs as in the form, and
    nothing else. The grid, lock and snap logic is ported from Pdf-Hub (MIT).
- **3-D preview** (canvas step A6, `src/app/wrc/vessel-3d.js`, `software-3d.js`), folded under the layout:
  - the shell (wall and open ends), every attachment and pad, the selected one highlighted, names at the
    tips (faint for one behind the shell), and "end 1" where the positions are measured from;
  - drag to turn it, or focus it and use the arrow keys (Shift for small steps); + and − zoom; Home or
    "Reset view" goes back to the first view, from the 90° side like the sketch;
  - view only: it reads the inputs and follows them as you type or move an attachment;
  - its code is fetched the first time it is opened, so the first load does not grow. The renderer is ported
    from Pdf-Hub (MIT) as plain JS on a 2-D canvas, with no WebGL or three.js.
- **Warnings on the layout** (canvas step A4, `src/app/wrc/vessel-checks.js`), live as you type or drag:
  - an attachment the calculator does not calculate for some load case (γ or β out of range, the §4.5.2
    length and end-distance rules, input errors) is red on the layout and its button, with the reason;
  - two attachments closer than an edge gap of **2.5·√(Rm·T)** are amber. The gap is between footprints
    (pads where fitted), on the shell laid flat: along, and around on the mean radius, the shorter way round.
    Rm and T are the corroded shell's, as the calculator derives them;
  - the list stays in view above the sketch, the table gives each attachment's nearest neighbour and gap, and
    the report gives the selected one's;
  - WRC 537 has no spacing rule (§4.5), so this one is the app's (owner decision 9). It is a warning only:
    each attachment is still checked on its own, and nothing is combined.
- **Paste a table of loads** (step L1, `src/app/wrc/loads-paste.js`, owner decision 24), beside the load cases:
  - copy rows from a spreadsheet or a piping program report, header row first: Attachment, Case, Type
    (optional), then Fx Fy Fz Mx My Mz (global axes) or P Vc Vl Mc Ml Mt (WRC 537 axes);
  - every attachment's load cases fill at once. A known case is replaced and a new name adds one. The starting Case 1 goes
    if you never changed it; a case you changed in any way stays;
  - a unit in a header ("Fx (kN)") is that column's unit, and a CAESAR II tag such as "(SUS)" sets the load type;
  - a preview shows every row first, any bad row is refused with its line number, and one undo takes the whole
    paste back.
- **Multiply loads** (`src/app/wrc/loads-scale.js`): one number (1.2 for 20 % more) times the loads of this case, every case
  of the attachment, or every case of every attachment, as one undo step. Pressure is not touched; a blank load stays blank.
- **Allowable loads and what to change** (step L2, `src/app/wrc/allowable-loads.js`, owner decision 24), for the
  selected attachment and load case, on a button under the code check:
  - how far the case's loads can be multiplied before the code check fails, and which check item fails first;
  - the largest of each load on its own, + and −, in WRC 537 or global axes as the case is entered;
  - the first shell thickness (0.5 mm or 1/16 in steps) at which every case of every attachment passes, and the
    pad thickness for this attachment when it has a pad.
- **Loads in global axes** (canvas step A5, `src/app/wrc/vessel-axes.js`, owner decision 10):
  - any load case can be entered as global forces and moments (Fx Fy Fz, Mx My Mz), as a piping program
    reports them for the nozzle. They are converted to that attachment's WRC 537 loads from its angle around
    the shell, shown in the WRC boxes, and converted again when the attachment moves;
  - the axes are shared by the shell: CAESAR II with Y up by default (a horizontal vessel along +X, 0° at the
    top). The vertical axis (Y or Z), the shell axis (±X, ±Y, ±Z from the station end) and the 0° direction
    are settings, so a vertical vessel works too. The direction cosines are shown as CAESAR II shows them;
  - the rule is P = F·n, Vc = −F·c, Vl = F·L, Mc = −M·L, Ml = −M·c, Mt = −M·n (L the shell axis, n the
    attachment direction, c = n × L). It gives exactly the WRC loads CAESAR II printed on its check case in
    `docs/emp1` (a vertical vessel, sustained, expansion and occasional). Other orientations follow from the
    same rule but have not been checked against a piping program. Pressure thrust is not added;
  - the report lists the loads as entered, the axes, the direction cosines and the conversion. The drawings
    still show the shell lying down.
- **Vessel report** (stage B, step B1, `src/app/wrc/vessel-report.js`): with more than one attachment,
  "Print vessel report" and "Download vessel report" under the table give every attachment in one report:
  - the shell (with its corroded T, Rm and γ), and a summary table: each attachment's size, position, nearest
    edge gap, governing stress intensity, point and load case, and code check, with the highest marked and a
    one-line verdict;
  - the checks on the layout (not calculated, too close), and the unrolled layout drawn black on white;
  - then each attachment's full calculation, exactly as its own report gives it, numbered under it (4, 4.1, …);
    the limitations once, for all. Each attachment is still checked on its own; nothing is combined.
  "Print report" in the bar still gives the selected attachment alone.
- **Method per attachment** (stage B, step B2, `src/app/wrc/vessel-methods.js`), read from the calculator's own
  results, in the table's "Method" column, the vessel report, and the drawing (label and tooltip):
  - **WRC 537 round** (Table 5) for a nozzle or trunnion, **WRC 537 rectangular** (§4.2.2, Tables 6–8) for a lug,
    when every load case is calculated, with how γ was read (the γ = 5 row, a tabulated row, or interpolated:
    amber), β or β1/β2, and "pad: 2 locations";
  - **FE only** (blue, dashed) for a lug WRC 537 refuses only for limits the shell FE model has not got: torsion,
    β1/β2 outside 0.25–4, Mc or ML below γ 15, a term β. It is the calculator's own FE-only route; the FE model is
    run from the form;
  - **not calculated** (red), with the calculator's first reason, otherwise.
- **Stress map** (stage B, step B3, `src/app/wrc/vessel-stressmap.js`, owner decision 11): blue shading on the
  unrolled view (on by default, "Stress map" to hide it) and in the vessel report, with a legend in the case's
  units. It is **this app's estimate, not WRC 537**, which gives the 8 points only, and every place it appears
  says so:
  - at an attachment's edge (the pad edge where fitted) it blends the WRC 537 stress intensity on the two axes,
    cos²ψ·SI(A, B) + sin²ψ·SI(C, D): the larger of A and B, and of C and D, on either surface and over every load
    case. A/B and C/D are not placed on a side, so the map is symmetric; its peak is the governing SI;
  - away from the edge it decays as exp(−d/√(Rm·T)) to the pressure membrane stress (p·Rm/T);
  - where two zones meet it shows the larger, never the sum; attachments not calculated or FE only have none.
- **Probe and overlapping zones** (stage B, step B4): point at the unrolled shell, or tap it, and the line under
  the drawing reads the estimate there: which attachment it comes from, how far from its edge, and that
  attachment's WRC 537 governing value and load case; inside a footprint it points to the 8 WRC points; outside
  every zone it says the stress is about the pressure stress. An attachment's zone is where its estimate is at
  least one band of the map above the far field; where two zones overlap the map is hatched and the pair is
  listed with the checks (and in the vessel report): WRC 537 does not cover it, and nothing is added.
- **Inputs:**
  - shell OD, thickness and corrosion allowance;
  - the corrosion allowance of a nozzle's or pipe trunnion's own wall, taken off it wherever that wall is used. Blank takes
    nothing off, as before it existed; while the shell corrodes, the check of the own wall then says so, gives the ratio with
    the shell's allowance taken off too, and offers that as one press;
  - attachment type: nozzle or trunnion (OD; a trunnion is a solid bar or a pipe), or rectangular (length along
    and width around the shell);
  - optional reinforcing pad (round: outside diameter; rectangular: length and width; and thickness);
  - optional cylinder length and attachment position;
  - P, Vc, Vl, Mc, Ml and Mt in WRC axes, or global forces and moments (A5), as **up to 20 named load cases**;
  - design pressure, and stress concentration factors Kn and Kb;
  - optional allowables S and SPS.
- **Live results:** T, Rm, γ and β are shown live, with range badges. Results update as you type.
- **Which γ it accepts:**

  | γ = Rm/T | Result |
  |---|---|
  | exactly 5 | WRC 537 source-qualified range |
  | 15, 50, 100 or 300 | tabulated WRC row; β limit 0.05–0.5 assumed, because the source does not print it |
  | between those rows | **interpolated** between the two nearest rows; linear in γ by default (conservative) or log γ. Labelled engineering judgement, not a WRC rule. A one-time shell-FE sweep (PL-07) found linear γ never below the FE trend and up to 15% above it, and log γ within 8.1% of it (all 45 points, γ 15–100, β 0.1–0.3; see `scripts/wrc-gamma-sweep-check.mjs`). |
  | below 5 or above 300, β outside 0.05–0.5, or §4.5.2 length/end-distance limits not met | **not calculated**, with a plain reason and a suggested fix |

- **Output:** circumferential, longitudinal and shear stress, membrane stress intensity (PL)
  and total stress intensity (Tresca), at each point. The governing point is highlighted.
  With more than one load case, an envelope table shows each case's governing point.
- **Reinforcing pad:** WRC 537 has no pad rule, so the shell is checked twice, as PV Elite does:
  - **at the attachment**, with the pad added to the shell wall on the outside (T = t − CA + t<sub>pad</sub>,
    and Rm of that combined wall);
  - **at the pad edge**, with the shell alone and the pad diameter as the attachment.

  Each location has its own γ/β badges, range checks, 8-point table and code check. The governing value,
  envelope and code check take the worse location. This assumes the pad is fully welded and acts with the
  shell; it is common practice, not a WRC rule. Pad welds and stress in the pad are not checked.
- **Trunnions:** checked as a round attachment of their outside diameter, so a trunnion gives exactly the shell
  stress of a nozzle with the same OD. WRC 537 §4.2.2 has no solid/hollow selector for cylindrical shells; the
  choice is recorded and a hollow trunnion gets a note that it is treated as rigid. The notes, report and limits say
  trunnion: a trunnion does not open the shell (no opening-edge pressure note), and stresses in the trunnion and its
  weld are not calculated. The FE cross-check works as for a nozzle.
- **Rectangular attachments (lugs):** WRC 537 §4.2.2 gives each load and stress component its own β, read
  on the same curves as a round attachment:
  - radial load P: equations 28–30 with the Table 6 K factor for Nφ, Nx, Mφ or Mx;
  - Mc: β = ∛(β1²β2) for membrane, multiplied by Cc; Kc·∛(β1²β2) for bending (Table 7);
  - ML: β = ∛(β1β2²) for membrane, multiplied by CL; KL·∛(β1β2²) for bending (Table 8);
  - shear: Vc/(4·c1·T) and VL/(4·c2·T) (equations 50–51).

  The β of each term is used both to read its curve and in its stress formula, and a table shows each one.
  **Blocked, with the reason:** torsion Mt on a lug (WRC 537 §4.3.4: no method); a footprint with β1/β2
  outside 0.25–4 (Tables 6–8), which rules out most thin plates welded straight to the shell; Mc or ML on a
  non-square footprint below γ = 15 (Tables 7–8 start there); any equivalent β outside 0.05–0.5.
  Table 7/8 factors between printed rows are interpolated in γ and in log(β1/β2), with factor 1 for a square.
  This is labelled engineering judgement, and factors from rows printed in parentheses are flagged as approximate.
  The result also shows the **interpolation spread**: the governing stress with the printed rows on each side
  of each interpolation instead (up to four corner runs). It is flagged when wider than 10%; a narrow lug under
  Mc can reach about 22%.
  The FE cross-check works for lugs too (see below). It also gives the only answer, labelled FE only, for a lug
  WRC 537 blocks for its own lug limits: a thin plate, torsion, Mc/ML below γ 15, or a term β out of range.
- **Pressure:** adds the thin-shell membrane stress p·Rm/T (hoop) and p·Rm/2T (longitudinal)
  at every point. This is common practice, not part of WRC 537. The extra pressure stress at
  the edge of the opening is **not** included.
- **Code check (when S is entered):** a screening check using the ASME VIII-2 Part 5 categories:
  Pm ≤ S, PL ≤ 1.5S, and PL+Pb+Q ≤ SPS (default 3S). Shell bending from the nozzle loads is
  Q by default (VIII-2 Table 5.6); you can treat it as primary Pb (PL+Pb ≤ 1.5S) instead.
- **Report:** "Print report" or "Download report" produces a self-contained HTML report:
  - geometry, pressure, Kn/Kb, allowables, all load cases and derived γ/β;
  - the load-case envelope and each case's code check;
  - the WRC curve values used;
  - the 8-point table and limitations;
  - prepared/checked sign-off lines.
- **Saving:** the vessel is saved automatically in the browser. "Save file" writes a `*.vessel.json` file
  (`lafea-emp-app/vessel/v1`, empirical only), and "Open file…" reads it. A `*.wrc.json` case saved before
  canvas A2 still opens, as a vessel with one attachment.
- **Shell FE cross-check:** "Run shell FE cross-check" solves the same geometry with LAFEA's shell
  solver in the background, taking about 30 s. The model is a rigid round attachment on a clamped cylinder,
  with all six loads (P, Vc, Vl, Mc, Ml, Mt), but not pressure or Kn/Kb. The table shows WRC and FE stress intensity at the 8
  points, and names the attachment and load case it was solved for, also after you select another. Below it, a **stress-intensity contour** of the shell around the attachment (outside and inside
  surface, with a hover readout) shows where the FE peak really is. A downloaded or printed report includes
  the FE table and the contour, as long as the run matches the current inputs.
  On the CAESAR II case, FE/WRC (one load at a time) is:
  - Ml 0.95, Mc 1.40, P 1.28 and Mt 1.16, mesh-independent within 2%;
  - Vc 1.27 and Vl 0.37. WRC 537 treats both as pure shear, but FE also finds bearing stress on the loaded
    side, and for Vc, shell bending at C/D. The Vc value moves by up to 14% with how the attachment is modelled.

  With a pad, the FE model checks the pad edge: the pad is the rigid attachment on the bare shell. The
  check at the attachment (shell + pad) has no FE counterpart. On the 36-inch pad example, FE/WRC at the
  pad edge is 1.17, with the same governing point (Cu).
- **Shell FE for every attachment (Phase 7.1):** under the vessel table, one click runs the same cross-check
  for every attachment and load case, one at a time in the background, with progress and Cancel (or for the
  selected attachment only). Each attachment has its own FE model (decision 14). A table shows WRC 537 and FE
  side by side with FE / WRC. Results are kept while the page is open, so an unchanged run is not solved
  again, and the single cross-check reuses them. No WRC 537 number changes.
- **FE next to the estimate (Phase 7.2):** on the unrolled layout, tick "Shell FE next to the estimate" to draw the
  FE stress field of every attachment solved, on the estimate's colours (FE above the estimate's top has its own
  colour). Each element shows the larger surface over the load cases solved. The probe reads the estimate and
  the FE at the same point. The FE has no pressure or Kn/Kb and covers only a patch around each attachment.
- **FE in the reports (Phase 7.3):** once any FE run is solved on the current inputs, the vessel report ends with
  a chapter of its own, "Shell FE for every attachment", and the project report's Part B is that chapter. It
  states the FE model's limits on the page, lists every run (solved, not solved, or cannot be run, with the
  reason), gives WRC 537 and FE with FE / WRC, draws the FE field on the unrolled shell, and gives each solved
  run's 8 points. The WRC 537 sections are unchanged, byte for byte.
- **Benchmarks (Phase 7.4):** the Status & roadmap tab has a "Benchmarks" section with one card per frozen
  benchmark: CAESAR II (γ 48.03, worst point 2.0%, tolerance 3%), the γ = 5 hand calculation (exact, Au 72.67
  MPa), PV Elite's WRC 297 report (a different method: arithmetic, signs and shear), the γ sweep, and the lug FE
  model. Each card names the check that guards it and when it was frozen; a figure no check holds is marked
  "measured once, not re-checked". `scripts/wrc-benchmark-page-check.mjs` re-derives every number on the cards.
- **Certify Kt (Phase 8.1):** for a plate with a hole, "Certify Kt" runs a convergence study on the peak stress at
  the hole edge, with the hole edge cut finer on each mesh (7.5° × h / d). Kt is called certified only when that
  study passes: on the Kt example it does (Kt 3.046, reference 3.025); on other plates it may not, and the page
  says so. `scripts/lafea-plate-kt-study-check.mjs` freezes three plates' verdicts.
- **Plane strain (Phase 8.3):** the plate form's "Analysis" choice: plane stress (thin plate, σz = 0) or plane
  strain (thick or long body, εz = 0), which also shows σz = ν(σx + σy). Plane strain needs ν below 0.45. Older
  plates open as plane stress. `scripts/lafea-plate-plane-strain-check.mjs` checks it against the closed form.
- **Spheres and heads (step E1):** the WRC calculator's "Shell" choice adds spheres, hemispherical and ellipsoidal
  heads, and the crown of torispherical heads, from WRC 537 section 3: rigid charts SR-2/SR-3 for solid
  attachments and square lugs, nozzle charts SP/SM-1 to 10 for nozzles (interpolated between charts, labelled as
  judgement). Each curve is read only over the range it is plotted. `scripts/wrc-sphere-check.mjs` checks it against
  an independent hand sheet.
- **Pressure stress (step E2):** a choice under the design pressure: the thin-shell membrane stress (the default,
  as before) or the thick-wall (Lamé) stress at each surface, higher at the inside points and lower at the
  outside points, for thick shells. The radial stress is named in the note, not added; PL and Pm keep the
  membrane stress. `scripts/wrc-lame-pressure-check.mjs` checks it against the closed form.
- **Kn and Kb (step E3):** typed (the default, as before) or "From fillet radius": Kn and Kb worked out from WRC 537
  Appendix B (eqs. B.54 and B.56, the Figure B-2 curves) for the weld fillet radius r on each location's wall,
  shown as chips and in the report. They multiply both directions (conservative). r/T outside 0.04–3.5 is warned.
  `scripts/wrc-appendix-b-scf-check.mjs` checks it against a hand sheet and the printed chart.
- **Load types (step E4):** each load case can be given a type that sets its code-check limits: Sustained
  (Pm ≤ S, PL ≤ 1.5S, PL+Pb ≤ 1.5S), Occasional (the same × k, k = 1 unless another is typed; 1.2 until 2026-12-29) or Operating / expansion
  (PL+Pb+Q ≤ SPS). No type keeps the old rule. `scripts/wrc-load-types-check.mjs` checks the limits by hand. At a **pad's edge** a
  sustained or occasional total is held to SPS (ASME VIII-2 Table 5.6 by analogy, not yet compared with the printed table; the owner's
  choice of 2026-12-28), for WRC 537 and the shell FE; a pass close to it rests on less than before:
  `docs/STRESS-CATEGORIES.md`, sections 3 and 6, and `scripts/wrc-pad-edge-limits-check.mjs`.
- **Sphere benchmark request:** `docs/SPHERE-BENCHMARK-REQUEST.md` asks for 3 cases (S1–S3) to be run in a licensed
  program; our results are frozen with them in `validation/emp1/sphere-benchmark-request/` before any outside run.
- **Past the end of a curve (step E5):** refused by default. An optional setting holds the curve at its last
  plotted point instead (cylinder γ 5–300 and β 0.05–0.5; sphere U per curve), lists every held read and labels the
  result as judgement. `scripts/wrc-curve-end-check.mjs` checks it against the curves read at their ends.

  For a **lug** the footprint is a stiff plate carrying all six loads (`src/app/lafea/lug-shell.js`). On the
  200 × 100 mm example, FE/WRC is P 0.71, Mc 0.66 and Ml 0.71. A stiff rectangle carries much of its load at the
  corners, so FE finds less than WRC 537 at the middle of the edges and more at the corners. The highest element
  value next to the footprint is shown separately and labelled mesh-dependent: the corner is a singularity in
  this model, and on a real lug the weld fillet sets it.
  - When WRC 537 refuses a lug only for its own lug limits, the FE run is the answer, labelled **FE only**: it
    shows the FE stresses at the 8 points and the corner value, with no WRC column.
  - For a thin plate, enter the weld footprint as the width: plate thickness plus both weld legs.

  A large ratio is a reason to look closer, not a pass or fail. See [docs/AUDIT-AND-ROADMAP.md](docs/AUDIT-AND-ROADMAP.md).
- **Not covered:** spherical shells, saddles, torsion on lugs by WRC 537 (FE only), pressure stress
  concentration at the opening, and fatigue. See [docs/AUDIT-AND-ROADMAP.md](docs/AUDIT-AND-ROADMAP.md).

The calculator is a thin wrapper over the EMP1 core
(`buildEmp1Wrc537InterpolatedTable5Ordinates` and
`evaluateEmp1Wrc537CylindricalTable5`). `npm run check:wrc` checks it against:

- the frozen **γ = 5 independent hand calculation**: all 8 points to 1e‑9; governing Au = 72.67 MPa;
- the **CAESAR II 2017 WRC benchmark** at γ = 48.03 (interpolated): worst point
  +2.0%, never below CAESAR II, same governing point (Du);
- every blocking rule, unit conversion and the corroded mean radius;
- pressure, Kn/Kb, the code check and load-case envelopes, against hand arithmetic;
- a **PV Elite 28 report** for a 36-inch nozzle (γ = 21.6 at the junction, 42.7 at the pad edge).
  PV Elite used **WRC 297**, so this is a different-method reference, not a WRC 537 benchmark. The
  check confirms what does not depend on the method: the 24 printed stress intensities, the sign of
  every load term at every point, and the shear stresses within 1%. With the same 1.2 shell SCF,
  PV Elite's governing load stress is 1.39× ours at the junction and 1.78× at the pad edge; see
  the Phase 5.4 entry in [docs/AUDIT-AND-ROADMAP.md](docs/AUDIT-AND-ROADMAP.md).
- the **pad option** (`scripts/wrc-pad-check.mjs`), against that same PV Elite report. From PV Elite's raw
  inputs, both locations reproduce its printed mean diameter, thickness and attachment diameter (2161/50/914.4
  and 2136/25/1064.4 mm), and its pressure hoop stress within 0.03%. Shear is within 1% at all 16 points. With
  torsion alone, τ = Mt/(2π r0² T) holds at both locations by hand. It also checks that no pad gives exactly the
  old result, and checks the worst-location envelope and code check and the blocking rules.
- **trunnions** (`scripts/wrc-trunnion-check.mjs`): trunnion = nozzle at all 8 points on the γ = 5 hand calculation
  and the CAESAR II case; solid = hollow; the notes, pads, load cases, β limit and report;
- **lugs** (`scripts/wrc-lug-check.mjs`):
  - Tables 6–8 in the code match the `docs/emp1` extraction (116 values, including the parentheses);
  - an independent hand calculation at γ = 100 and β1/β2 = 2, where every factor is a printed value,
    matches all 8 points to 1e-9;
  - a square footprint gives the same normal stresses as a round attachment with r0 = c/0.875;
  - the factor interpolation and every blocking rule are checked.

## Pipe shoe calculator

Empirical tab → **Pipe shoe**. Enter the pipe, an optional pad, the allowables, the shoe's arrangement (A–K) and
its load cases (W, WL, WC in kN). Every case is checked for local stress in the pipe (Kellogg's line-load method, at
the shoe and at the pad's edge), the weld and the shoe's own section, and by WRC 537 as a second opinion where it
applies. The allowable of each kind of case is a·Sc + b·Sh. The shipped multipliers are an example; set your own and
choose "Remember as my criteria". The case is saved in the project file.

To check a shoe that is not one of the arrangements, edit its plates on the plan:
- drag a plate (it snaps to 5 mm), or use the arrow keys;
- type any value in the plate table;
- add or remove webs and gussets.

Undo and Redo (Ctrl+Z, Ctrl+Y) step back one edit at a time.

**Paste loads** takes a table straight from a spreadsheet or a piping program's restraint report:
- Case, Type, W WL WC, or global Fx Fy Fz;
- units in brackets;
- CAESAR II tags such as (SUS) set the kind.

**Allowable loads** shows, for each case, how many times its loads can be multiplied, and the largest W, WL and WC.

**Many supports** checks a whole job with one shoe:
- paste the loads of every support, by tag or node, e.g. a restraint report;
- each support gets its verdict and its worst Kellogg, weld and section ratios;
- Open shows any one in detail.

**Every pipe size** runs one shoe over a size table, as a standard-shoe table does:
- columns OD, wall, and optionally pad and plate sizes, in mm or inches;
- each size gets its verdict and, on request, how much more load it takes.

**Print report** and **Download report** give a calculation report with every number on the screen and its method
label. Use Save as PDF in the print dialog for a PDF.

## Pipe trunnion calculator

Empirical tab → **Pipe trunnion** (loaded when first opened). One trunnion (dummy leg) on a pipe, one load case; each
input shows where its value came from (the CRF trunnion workbook's example, or typed).

- **Hand checks:** Kellogg's line-load method on the round weld line at the trunnion and at the pad's edge (the shoe's
  Kellogg equations), the trunnion's own bending plus axial stress, and WRC 537 for the same trunnion where it applies
  (refused with its reason past β 0.5). The limits of each are listed on the tab.
- **Shell FE, on request:** the pipe and the trunnion tube as shells on their true saddle-shaped weld line, for any
  trunnion up to 0.95 of the pipe's mean radius, so it covers trunnions WRC 537 refuses. Beside Kellogg (no pressure),
  and beside WRC 537's eight points. A cross-check: no hand number changes.
- **Benchmarks:** the CRF workbook's line loads and trunnion stress exactly; EPRI TR-110162's flexibility regression,
  16 of 18 values within the 15 % set beforehand (one small trunnion misses). See [docs/PIPE-TRUNNION.md](docs/PIPE-TRUNNION.md).

## Bare pipe on a bearing

Empirical tab → **Bare pipe on a bearing** (loaded when first opened). A bare pipe resting on a support (shell
indentation), one load; each input shows where its value came from (the CRF bare pipe workbook's example, its table by
pipe size, or typed).

- **The check: shell theory** (owner, 2026-12-26). Bijlaard's double series for the pipe and bearing, in a fraction of a second
  (within 0.1 % of the published pinched-cylinder value); its highest stress intensity against 0.67·Sh. No code gives a
  limit for it: the tab lists the three in use, and the lowest decides. No verdict with a pad: the theory takes one wall.
- **The workbook's figure, for comparison:** S = 1.17·f·√R / t^1.5, f = F / 2(L + W), its example exactly, and Kellogg's
  1.5 on a radial line load. 1.17 is the long-cylinder ring-load constant (1.1669 at ν 0.3). On the workbook's example
  shell theory gives 53.3 MPa against the workbook's 8.2: the formula leaves out the bending round the pipe.
- **Shell FE, on request:** the pipe as shells, the bearing as a pressure on its footprint; the only shell answer with
  a pad. It is within 3 % of shell theory on the benchmarks, all criteria set beforehand met.
  A cross-check: the verdict does not change. See [docs/BARE-PIPE.md](docs/BARE-PIPE.md).

## Branch connection calculator

Empirical tab → **Branch connection** (loaded when first opened). One welded-on branch on a run pipe; each input
shows where its value came from (the CRF branch reinforcement workbook's example, or typed).

- **Hand check (the verdict):** ASME B31.3 304.3.3 area replacement for internal pressure, as the CRF workbook
  computes it, every step shown, with the 304.3.1 limits. The workbook's example matches its cached values exactly.
- **Factors:** B31.3 Table D300 (fabricated tee) and EPRI TR-110996's i and k equations for unreinforced branches.
- **Moments (once typed):** B31.3's sustained, occasional and displacement range stresses on the branch and the run, with ASME B31J factors
  (2017 and 2023 editions) and a verdict of their own. The pressure verdict does not change.
- **Shell FE, on request:** the trunnion model with the hole open; the branch's local flexibility k and stress index C
  (i ≈ C/2) beside the equations. Against EPRI TR-110996's own FE (26 models), k in-plane and
  out-of-plane is within the 15 % set beforehand in 50 of 52 comparisons each; torsion k is low for small branches. C,
  read where the report reads its own, is within its limits on all 26. See [docs/BRANCH.md](docs/BRANCH.md).

## Vessel skirt

Empirical tab → **Vessel skirt** (loaded when first opened). A vessel's support skirt: its temperature, its growth, and
the thermal stress where it meets the vessel; each input shows where its value came from (the CRF vessel skirt
workbook's sample, an example value it does not give, a placeholder, or typed).

- **Hand check:** the CRF workbook's average skirt temperature from its chart of F against K·h/√t, and the skirt's
  growth; its sample matches exactly. The chart is fin theory, F = tanh(mh)/mh with mh = 0.444·K·h/√t (RMS 0.0065).
- **Shell theory:** the bending at the skirt's top with a rigid vessel (an upper estimate). An optional allowable S
  screens the thermal range against 3·S; the sources found for the method, K and 3·S are listed on the tab.
- **Axisymmetric FE, on request:** heat conduction, then thermal stress, of the skirt, the shell's bottom and the 2:1
  head (new Q8 heat and thermoelastic code; no upstream solver changed). Benchmarks set beforehand: conduction, the
  fin and thin-shell theory pass; the radial stress peak in a thick cylinder misses (3.5 % against 3 %). See
  [docs/SKIRT.md](docs/SKIRT.md).

## Run

```powershell
npm install
npm run dev          # http://localhost:5173  (two-view app)
npm run build        # -> dist/  (index.html + modeller.html + lafea.html)
```

`lafea.html` is the original single-view standalone LAFEA entry, kept so the
inherited boundary checks and e2e specs run unchanged.

## What was extracted

The runtime set is the **import closure of the upstream standalone entry**
(`lafea.html` → `src/lafea-app/main.js`): 490 source modules and **no runtime npm
dependencies**.

- `src/app/`: new two-view shell (the only new runtime code)
- `src/lafea-app/`: upstream standalone LAFEA entry and controller
- `src/workspace/`: LAFEA workbench UI, EMP1 workflow, review and presentation views, canvas, mesh custody
- `src/core/`
  - **LAFEA:** `lafea-*`, `local-continuum`, `local-shell`, `local-stress`, `local-trunnion-footprint`, `local-attachment-screening`, `local-attachment-correlation`, `local-load-foundation`
  - **Empirical/WRC:** `emp1` (WRC 537 data, gamma interpolation, A→B refresh, route authority)
  - **Common:** `shared-primitives`, `shared-analysis-contract`
- `validation/emp1/…`: CAUX/WRC benchmark JSON used at runtime by EMP1

## Tests

Results after Phase 6, the project file (2026-11-30), on Windows with Node 22 and Chrome:

| Suite | Command | Result |
|---|---|---|
| Falsifiers (modelling tool, in `check:all`) | `node scripts/<check>-falsifiers.mjs`; coverage: `node scripts/wrc-sketch-falsifier-coverage-check.mjs`; a work package's files: `node scripts/wp-scope.mjs <id>` | every falsifier killed: each breaks the code in memory and the check must fail (docs/SHARED-DRAWING-PLAN.md, step C0) |
| Node checks (LAFEA / EMP1 / WRC) | `npm run check:all` | **326 pass** in CI, 0 fail, 12 skipped as KNOWN (9 real gaps, 2 slow, 1 helper). Locally 324 pass: the 2 B01 route checks need `python3`, and without it they show as SKIPPED. |
| Shell-FE cross-checks (in `check:all`) | `node scripts/wrc-nozzle-fe-check.mjs` (P, Mc, Ml), `node scripts/wrc-nozzle-fe-shear-check.mjs` (Vc, Vl, Mt, contour field), `node scripts/wrc-lug-fe-check.mjs` (lug model, all six loads), `node scripts/wrc-lug-fe-route-check.mjs` (FE-only route, square vs round) | pass, about 1 min each |
| Plate form and mesher (in `check:all`) | `node scripts/lafea-plate-form-check.mjs` (validation, Kt = 3.047 against 3.025, plain plate against σL/E), `node scripts/lafea-mesher-speed-check.mjs` (same flips as the original, h = 10 mesh in seconds, SHA-256 against `node:crypto`) | pass, about 45 s and 4 s |
| Browser e2e (35 specs, 81 tests) | `npx playwright test` (dev server) | The app specs below all pass; the 18 upstream specs were last run for PL-06 part 3 (32 pass, 8 fail) and are not touched by the canvas. The 8 also fail upstream. They run on the original `lafea.html` entry or the `e2e/fixtures/lafea-guided-workbench.html` fixture, not the app. |
| App e2e (WRC calculator, WRC units and help text, WRC sketch, vessel with several attachments, moving them on the unrolled shell, warnings on the layout, loads in global axes, vessel report, method per attachment, stress map, probe, 3-D preview, LAFEA example, plate form, workbench look/technical details/keyboard, status page, tabs/layouts/keyboard, project file/report/CSV) | `npx playwright test e2e/wrc-calculator.spec.js e2e/wrc-units-help.spec.js e2e/wrc-sketch.spec.js e2e/wrc-vessel.spec.js e2e/wrc-unrolled.spec.js e2e/wrc-vessel-checks.spec.js e2e/wrc-vessel-axes.spec.js e2e/wrc-vessel-report.spec.js e2e/wrc-vessel-methods.spec.js e2e/wrc-vessel-stressmap.spec.js e2e/wrc-vessel-probe.spec.js e2e/wrc-3d.spec.js e2e/lafea-example.spec.js e2e/lafea-plate.spec.js e2e/lafea-workbench-ui.spec.js e2e/app-status.spec.js e2e/app-ui.spec.js e2e/app-project.spec.js` | **45 pass** on the dev server. The plate test takes about 1 min; on a busy machine it can pass its 7-minute limit, so run it alone. |
| Isolation | `npm run check:boundary` | pass for both `src/lafea-app/main.js` and `src/app/main.js` |
| WRC calculator | `npm run check:wrc` | pass (γ = 5 hand calc exact; CAESAR II γ = 48 worst point 2.0%, each point within 3%; PV Elite WRC 297 reference: stress intensities, signs and shear agree) |
| Build | `npm run build`, `npm run build:lafea` | pass |
| First-load size | `npm run check:bundle-size` (after `build`) | pass: 262.2 kB of JS (limit 500 kB); the 3-D preview (11.4 kB) loads when opened; the LAFEA workbench is lazy-loaded |

`scripts/known-upstream-failures.json` lists the 12 KNOWN checks that `check:all`
skips, each with a plain reason:

- **9 `REAL_GAP`**: real upstream limitations, with what each means for the app.
  Examples: on a strongly distorted Q8 mesh one thick-cylinder probe converges in an oscillating way; the
  LAFEA.4 shell mesher fails on shells with holes (not used by the app).
- **2 `SLOW`**: the full B02D production runs, too long for `check:all`.
- **1 `HELPER`**: a script another check runs with arguments.

Phase 5.5 triaged the 128 checks that used to be listed here: 18 were fixed (stale
tests, correct code), 92 were deleted (they could not run outside upstream, or only
asserted upstream source shape), and the rest run again. See the Phase 5.5 entry in
`docs/AUDIT-AND-ROADMAP.md`.

The B01 route checks need `python3` for their mesh generator. CI has it; where it is
missing, `check:all` reports them as SKIPPED. Run the KNOWN checks anyway with
`node scripts/run-all-checks.mjs --include-known`.

For e2e, Playwright uses its bundled Chromium. Install it with
`npx playwright install chromium`, or set `PLAYWRIGHT_BROWSER_CHANNEL=chrome`
to use the Chrome you already have.

## Not included

- The combined workspace (`src/main.js`, `bootstrap`).
- LFEA (`src/lfea`, `linear-fea-*`, `linear-piping-*`).
- The pipe model, topology, load-calc, first-cut, sketcher, PCF and 3D.
- **Empirical V3 safety**, the combined app's other empirical piping calc. It
  needs about 240 more modules, including the pipe model, topology,
  `linear-fea-*` and the event bus, which this app's isolation check forbids.
  Its real runs also go through the combined app's `AnalysisCoordinator`.
  Upstream itself only tests it inside the combined app.

- The WRC 537 bulletin PDF and the CAESAR II training PDF from upstream
  `docs/emp1/`. They are third-party copyrighted documents, so they are git-ignored
  here. The checks that read them stay on the known list.

`_source/` (the upstream clone) and `_tools/` (the extraction scripts: `closure.mjs`
and `tests.mjs`) are git-ignored. You can re-run them to re-extract from a newer
upstream commit.
