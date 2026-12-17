# Next phase plan (Phase 5): from working app to everyday tool

Written 2026-11-26, after:
- WRC Phase 1–2: calculator, pressure, Kn/Kb, allowables and load cases;
- the LAFEA example;
- the shell-FE cross-check;
- CI and Pages.

## Where things stand

| Area | State |
|---|---|
| WRC 537 calculator | Usable on real jobs. Cylinders with round attachments, γ 5–300, 20 load cases, pressure membrane, Kn/Kb, screening code check, printable report. Checked against the γ = 5 hand calculation (exact) and CAESAR II (2%). |
| Shell-FE cross-check | Works (≈30 s, in the background). Covers all six loads, with a stress contour, since 5.2. On the CAESAR II case, FE/WRC is 0.95–1.40 for P, Mc, Ml and Mt, 1.27 for Vc and 0.37 for Vl. |
| LAFEA | One worked example goes load → mesh → solve → convergence → published results, and matches beam theory. There is no way yet to enter your own geometry except by importing JSON. |
| Hosting / CI | GitHub Pages and CI on every push. |
| Debt | A 1.9 MB first load. 128 inherited checks are skipped (90 of them are stale upstream assertions). The custody/authority text is noisy. |

## Direction (owner, 2026-11-26)

The app is meant to become a **mini empirical solver**, not only a nozzle-load calculator:

1. a **universal canvas**, where basic geometry is drawn and boundary conditions are specified;
2. a **WRC (empirical) solver** that solves local stress from that model and presents it the way an FE app
   does, but lighter.

**Focus on production.** The first canvas and solver scope is **cylindrical shells** with **round
attachments** (nozzles, trunnions) and **rectangular plate attachments** (lugs). Spheres and heads come
later. The lug rules are confirmed from the licensed bulletin (2026-11-27): Tables 6–8 as extracted in
`docs/emp1`, and equations 28–30 and 50–51 from the PDF.

Production steps (owner, 2026-11-27: pads first):
1. **Reinforcing pads** on round attachments (M): done 2026-11-27, checked at the attachment
   (shell + pad) and at the pad edge. See the AUDIT-AND-ROADMAP progress entry.
2. **Lugs** in the WRC calculator (M): done 2026-11-27, within the WRC 537 rules (no torsion,
   β1/β2 0.25–4, γ ≥ 15 for moments on a non-square lug). See the AUDIT-AND-ROADMAP progress entry.

### Roadmap to finish the first production scope (2026-11-27)

The cheapest, strongest evidence comes first, and FE covers what nothing else does. The same list is
"Improvements planned" (PL-01 to PL-10) in the app's Status & roadmap tab.

| Step | What | Size | Needs | Why this order |
|---|---|---|---|---|
| PL-01 | **Interpolation spread for lugs:** rerun each lug with the nearest printed Table 7/8 rows and show the low–high range. **Done 2026-11-27.** | S | nothing | Shows at once how much the judgement matters for each lug |
| PL-02 | **Lug benchmark:** 3 lug cases (plus an optional one with a pad) run in your licensed program with WRC 537, frozen as checks. Cases: [LUG-BENCHMARK-REQUEST.md](LUG-BENCHMARK-REQUEST.md) | S | **your runs** | The only real WRC 537 evidence for lugs; FE gives only a ratio |
| PL-03 | **Trunnions:** round attachment, solid or hollow, labelled. **Done 2026-11-27.** | S | nothing | Completes the attachment types |
| PL-04 | **FE for lugs:** rectangular-footprint shell mesh; FE/WRC ratios for several shapes; FE as the route for lugs WRC 537 blocks (thin plates, torsion). **Done 2026-11-27.** FE finds less than WRC at the middle of a lug's edges and more at its corners | M | nothing | Covers what WRC 537 cannot; the corner peak is labelled mesh-dependent |
| PL-05 | **Code method for thin plate lugs:** EN 13445-3 clause 16 or PD 5500 Annex G | M | **your copy of the standard, and which one** | Thin plates welded straight to the shell are the usual lug, and outside WRC 537 |
| PL-06 | **Finish the UI**, then the canvas (roadmap stages A–D). In three parts. **Part 1 done 2026-11-27:** one look, laptop/tablet/phone layouts, keyboard tabs and links, a spoken result for screen readers. **Part 2 done 2026-11-27:** help text on every WRC input, inch/lbf/psi units. **Part 3 done 2026-11-28:** the LAFEA workbench and the advanced workflow in the same look, a "Technical details" switch for their custody text and codes, keyboard fixes there (the mesh is one Tab stop), and units and help text in the plate form. The advanced workflow keeps its example (decision 6, 2026-11-28). **Done.** | L | nothing | |

A simple torsion formula for lugs is not planned. A shear-flow estimate misses the shell bending that WRC 537
§4.3.4 warns about, so torsion goes to FE (PL-04: the FE model now takes a lug with torsion on its own) unless
you ask for a labelled screening value.

The app's **Status & roadmap** tab (`src/app/status/status-content.js`)
holds the known issues, the planned improvements and the staged roadmap (A: canvas, B: empirical solver on
the canvas, C: empirical and FE together, D: wider coverage). Keep that file and this plan in step.

### FE and empirical (owner, 2026-11-28)

Keep FE and empirical (WRC 537) work apart: plan them as separate tracks, and never justify one by the other.
A one-time FE run to build data or fit an approximation for the empirical side is fine (PL-07 is an example).
The empirical solver must not depend on FE when it runs.

### Canvas plan, roadmap stage A (2026-11-28)

The empirical track. You draw the vessel once, a shell with its attachments and their load cases, and each
attachment is checked by the existing WRC 537 core, which does not change. Rules for every step:
- the six examples give exactly the same numbers through the canvas as through the form;
- drawing is 2-D SVG with no new libraries, so the first load stays well under 500 kB;
- the calculator form stays, as the editor for the selected attachment;
- each step is usable on its own and has its own PR, and each starts only on your go-ahead.

Grid snapping, polar and object snaps, dimension lines and a library-free 3-D renderer are ported from Pdf-Hub
(your repository, MIT licence) as plain JS: `core/cad-grid/gridMath.ts`, `core/cad-modeling/draftingMath.ts`,
`core/annotations/cadSnapping.ts`, `components/annotations/DimensionNode.tsx`, `core/cad-3d/software3dRenderer.ts`.

| Step | What you can do when it is done | Size | Needs |
|---|---|---|---|
| A1 | **Sketch:** a dimensioned side view and end section of the calculator's inputs, live, in SI or US, and in the report. **Done 2026-11-28.** | S–M | nothing |
| A2 | **Several attachments** on one shell, each with its type, size, pad, station, angle around and load cases. A table gives the governing result per attachment. A `.vessel.json` model file; an old `.wrc.json` opens as one attachment. **Done 2026-11-28**, in the Empirical tab above the form (decision 7), file empirical only (decision 8) | M | nothing |
| A3 | **Edit on the drawing:** an unrolled view (along × around, wrapping at 360°); select and drag with grid and 15° snaps; arrow keys do the same. **Done 2026-11-28**: also lines up with the other attachments, Shift holds one axis, Esc cancels | M (S–M with the Pdf-Hub port) | A2 |
| A4 | **Range checks on the model:** γ and β out of range, too close to an end (§4.5.2), too close to another attachment, coloured on the drawing. **Done 2026-11-28**: spacing is an edge gap of at least 2.5·√(Rm·T) (decision 9), a warning only | S–M | decision 9 |
| A5 | **Loads in vessel axes** (optional): converted to each attachment's WRC axes from its angle. **Done 2026-11-29**: global axes, CAESAR II with Y up by default and configurable (decision 10); exact against CAESAR II's own conversion on its check case | M | decision 10 |
| A6 | **3-D preview** (optional), view only, loaded only when opened. **Done 2026-11-28** | S–M | nothing |

Out of scope, and blocked with a label on the drawing: hillside or angled nozzles, heads and spheres (stage D),
and stress where two attachments' zones overlap (WRC 537 does not cover it).

## Proposed order

Sizes: S = under ½ day, M = 1–2 days, L = 3+ days.

### 5.1 Fast first load (S–M): done 2026-11-26 (first load 1,991 kB → about 110 kB)
- Load the LAFEA workbench, solver and three.js only when the LAFEA tab or the advanced EMP.1 view
  opens (dynamic `import()`).
- Target: the Empirical tab loads in under 500 kB.
- Done when: the build report shows a small main chunk, and CI and the e2e tests still pass.

### 5.2 Complete the FE cross-check (M): done 2026-11-26 (see the AUDIT-AND-ROADMAP progress entry; Vc and Vl turned out *not* to agree closely with WRC, for physical reasons)
- Add Vc, Vl and Mt:
  - shear forces on the plug centre;
  - torsion through a drilling-free couple on the plug rim.
  Check each against WRC (shear-stress formulas are exact in WRC 537, so they should agree closely).
- Show an FE stress-intensity contour around the attachment. This uses the existing canvas
  renderer, so the engineer can see where the peak really is, not only at the 8 points.
- Done when: all six loads are cross-checked, the check script is extended, and the contour is
  visible in the report.

### 5.3 LAFEA input form (M): done 2026-11-26 (Kt = 3.047 against 3.025; needed three mesher speed fixes, see the AUDIT-AND-ROADMAP progress entry)
- A plain form for a rectangular or holed plate, like the WRC form:
  - dimensions, thickness and material;
  - edge restraints and tractions;
  - mesh size.
- It builds the same domain-first model as the example. This replaces "Import stage JSON" for
  everyday use.
- Done when: an engineer can set up a plate-with-hole stress-concentration check (Kt ≈ 3)
  without writing JSON, and it converges.

### 5.4 Benchmarks (S per case, **needs your data**): partly done 2026-11-26
- Add at least 3 more CAESAR II or PV Elite WRC 537 outputs across γ 10–300 and β 0.05–0.5, as
  frozen checks.
- This is what turns "interpolated γ" from engineering judgement into evidence.
- Done: one PV Elite 28 report (36-inch nozzle, γ 21.6 and 42.7) is frozen as a **different-method
  reference**, because PV Elite used WRC 297. It confirms stress intensity, load signs and shear, and
  records that WRC 297 gives 1.39× (junction) and 1.78× (pad edge) our governing load stress. See the
  AUDIT-AND-ROADMAP progress entry.
- Still open: WRC 537 output from CAESAR II or PV Elite. Rerunning the same nozzle with the local-load
  method set to WRC 537 would add two interpolated-γ cases at once.

### 5.5 Clean up inherited checks (M): done 2026-11-26 for the checks (128 KNOWN → 13, see the AUDIT-AND-ROADMAP progress entry); `lafea.html` kept (owner decision, 2026-11-26)
- Fix, update or delete each of the 90 stale upstream checks, so `check:all` reflects real risk.
- ~~Delete `lafea.html` and the specs that only test it~~: decided 2026-11-26 to keep the single-view entry, its build step and its specs.

### 5.6 Widen WRC 537 (L, **needs your decision and source**)
- Spherical shells and rectangular attachments need their curves digitised from your licensed copy
  of the bulletin, then validated. Only worth it if those jobs come in.

## Decisions needed from you

1. **Benchmarks:** can you supply CAESAR II or PV Elite WRC outputs (inputs and the 8-point stress
   table) for 3 or more nozzles?
2. **Spheres and rectangular attachments:** *decided 2026-11-26: lugs (rectangular attachments on
   cylinders) now, spheres later.* *Resolved 2026-11-27: the curves are in `docs/emp1` and confirmed against the
   PDF; pads go first, then lugs.*
3. **`lafea.html`:** *decided 2026-11-26: keep it.* Keep the original single-view LAFEA page, or remove it with its upstream-only
   tests?
4. **Lug benchmark (PL-02):** can you run the cases in [LUG-BENCHMARK-REQUEST.md](LUG-BENCHMARK-REQUEST.md)
   in PV Elite (or similar) with WRC 537?
5. **Thin plate lugs (PL-05):** do you have EN 13445-3 or PD 5500, and which should the app follow?
6. **Advanced EMP.1 workflow example (PL-06):** *decided 2026-11-28: keep it as it is.* Its "Run complete example"
   loads the γ = 5 qualification sample (four pressure definitions, ten reference points, a 35.43 mm attachment),
   which 19 checks and the γ = 5 hand calculation are built on. The calculator's six examples are the plain
   starting points.
7. **Where the canvas lives (stage A):** *decided 2026-11-28: in the Empirical tab, above the calculator form.*
8. **Canvas model file:** *decided 2026-11-28: empirical only.* LAFEA does not read or write `.vessel.json`; FE
   may later import its geometry one way.
9. **Spacing between attachments (A4):** *decided 2026-11-28: an edge gap of at least 2.5·√(Rm·T)* between
   footprints (pads where fitted), on the shell laid flat. WRC 537 has no such rule, so the app names it as its
   own; a warning only.
10. **Vessel axes for loads (A5):** *decided 2026-11-29: CAESAR II's global axes, Y up, by default, and
    configurable* (the vertical axis Y or Z, the shell axis, the 0° direction). The check case is the CAESAR II
    nozzle already in `docs/emp1` (global loads and CAESAR II's converted WRC loads, three load cases).
11. **Stress map (stage B3):** *decided 2026-11-29: show a map between the 8 points, labelled as the app's
    estimate.* WRC 537 gives stresses at 8 points only.
12. **Interpolated γ (PL-07):** *decided 2026-11-29: linear in γ stays the default, with log γ selectable.* The
    shell-FE sweep found linear γ conservative everywhere tested but up to 15% above the FE trend between rows
    (β 0.3, ML, γ 30–40), and log γ within 7% of it. No published source prescribes either interpolation, and
    switching would lower some stresses on in-house FE evidence alone, with γ 50–100 at β 0.2–0.3 untested. The
    rerun with the PL-08 solver (2026-11-30) tested those too: linear γ still conservative at all 45 points, log γ
    within 8.1%.
13. **Project file (Phase 6):** *decided 2026-11-30, as proposed, with your go-ahead for Phase 6: one
    `*.lafea-project.json` with separate `wrc` and `lafea` sections.* Each tab reads only its own, so decision 8
    holds: the vessel data stays empirical only.
14. **FE for the whole canvas (Phase 7):** *decided 2026-12-03: one FE model per attachment* (the nozzle and
    lug models already checked, each with its own geometry and loads). One whole-vessel shell model, which
    would capture interaction between attachments, is deferred. Step 7.1 (FE for every attachment: queue,
    cache, cancel) started on this choice. Steps 7.1–7.3 were merged on 2026-12-03/04 (PRs #36–#38); step 7.4,
    the Benchmarks section, was started on 2026-12-04 on your go-ahead, which finishes Phase 7 when merged. Your
    choice for 7.4: an FE figure no check holds is shown as "measured once, not re-checked", not re-solved.
15. **Plate shapes (Phase 8.3):** *decided 2026-12-05: plane strain first*, then an off-centre hole, two holes in
    a row and a rectangular cut-out, each on your go-ahead. Plane strain was merged in PR #43.
16. **The empirical track:** *decided 2026-12-05: the empirical module leans on the bulletin, not on FE.* Steps
    E1–E5, each on your go-ahead: E1 spheres and heads from WRC 537 section 3 (PR #44); E2 Lamé pressure; E3 Kn/Kb
    from Appendix B; E4 allowables by load type; E5 an optional last-point mode.
17. **Pressure stress (step E2):** *decided 2026-12-06, as proposed:* the thin-shell membrane stress stays the
    default, so no saved result moves; the thick-wall (Lamé) stress at each surface is an option; the radial
    stress (−p inside) is shown in the note, not added to the stress intensity; PL and Pm keep the thin-shell
    membrane stress.
18. **Kn and Kb (step E3):** *decided 2026-12-06, as proposed:* typed values stay the default; "From fillet radius"
    uses WRC 537 Appendix B eqs. B.54 (Kn) and B.56 (Kb) with h = 2T, on each location's wall; the factors
    multiply both directions (conservative against §B.3.1); r/T outside 0.04–3.5 is warned.

19. **Allowables by load type (step E4):** *decided 2026-12-06, as proposed:* no type keeps the old rule;
    Sustained Pm ≤ S, PL ≤ 1.5S, PL+Pb ≤ 1.5S; Occasional the same × k (k = 1.2, editable); Operating / expansion
    PL+Pb+Q ≤ SPS only.
20. **Past the end of a curve (step E5):** *decided 2026-12-07:* an optional hold at the last plotted point, off by
    default, for the cylinder (γ 5–300, β 0.05–0.5) and the sphere (U per curve), each held read listed and labelled.
24. **Who the app is for:** *decided 2026-12-15: the owner's own jobs* (not a team, clients or the public). What
    saves time on a real job comes first; work for other users (onboarding, a verification page, polish for new
    users) waits; a method a current job needs jumps the queue. The order proposed with it, each step on the
    owner's yes: L1 paste a table of loads for every attachment and load case (built, HANDOVER §3.3zm); L2
    allowable loads and what to change; settle the open modeller PRs; L3 "Open in modeller" for an attachment
    WRC 537 cannot cover; then FE stress categories at the junction with a mesh-convergence study. Paused: the
    K cards (first the plate sketch, K3 and K16), the modeller's MP10–MP17 polish, new empirical methods unless
    a job needs one. (Decisions 21–23 are recorded in SHARED-DRAWING-PLAN.md and HANDOVER §3.3zl.)
25. **Pipe shoes:** *decided 2026-12-16*. The app checks a pipe shoe the way the owner's shoe workbook does:
    Kellogg's line-load method for the local stress in the pipe, and the weld group and the shoe's section for
    strength. WRC 537 is used where it fits; it refused 7 of 8 standard shoes tried. The workbook's standard
    shoes are private benchmarks only: the workbook is company copyright and never enters the repo. The product
    is a shoe the owner builds and edits in the canvas and in the 3D modeller. Built in batches, each on the
    owner's yes, in this order: B0 finish L1 and L2 (done), B1 foundations, B2 engines, B3 the shoe in the
    calculator, B4 settle the modeller PRs, B5 the shoe in the 3D modeller with an FE cross-check, B6 the job
    screen and report. The plan, with each batch's pass criteria and the decisions it needs: PIPE-SHOE-PLAN.md.

## Suggested start

5.1, then 5.2, then 5.3 (all done 2026-11-26), then PL-01, PL-03 and PL-04 (done 2026-11-27). PL-06 (the UI) is
done: parts 1 and 2 on 2026-11-27 and part 3 on 2026-11-28 (decision 6: keep the advanced workflow's example).
Canvas steps A1 (the sketch), A2 (several attachments), A3 (moving them on the unrolled shell), A4 (warnings on
the layout) and A6 (the 3-D preview) were done on 2026-11-28, and A5 (loads in global axes, decision 10) on
2026-11-29, which completes the canvas steps of stage A. Stage B (the empirical solver on the canvas) started on
2026-11-29 with B1, one report for the whole vessel, B2, the method per attachment, and B3, the stress map
labelled as an estimate (decision 11), and B4, the probe and overlapping zones; the four steps of stage B are
done. PL-07's shell-FE sweep for interpolated γ is done (decision 12: linear γ stays the default). PL-08 step 1
(2026-11-30), incomplete Cholesky for the shell FE, solved the thin shells and filled the sweep's gap (all 45
points); step 2 (2026-11-30), a direct sparse solve where the continuum's iterative solve stalls, fixed the
slender-cantilever stall (KI-13). PL-02 and PL-05 start as soon
as your runs or your standard arrive.

**Next (proposed 2026-11-30, each on your yes):** [PLAN-NEXT-3-PHASES.md](PLAN-NEXT-3-PHASES.md):
- Phase 6, one project file and one report (PL-10): **done 2026-11-30** (decision 13);
- Phase 7, stage C's first half: FE for the whole canvas, side by side with the estimate: steps 7.1–7.3
  done (2026-12-03/04), 7.4 (the Benchmarks section) in review (2026-12-04);
- Phase 8, LAFEA accuracy and reach (PL-09, the distorted-Q8 finding, a wider plate form): step 8.1 (PL-09,
  "Certify Kt") in review (2026-12-04). Kt is certified only when its own study passes; an averaged reading at the
  hole edge is the follow-up.

Decisions 14 and 15 are asked there.

### Stage B plan (2026-11-29)

| Step | What you can do when it is done | Size | Needs |
|---|---|---|---|
| B1 | **One report for the whole vessel:** the shell, a summary of every attachment's governing result, the checks on the layout, the unrolled layout, then each attachment's full calculation. **Done 2026-11-29** | M | nothing |
| B2 | **Method per attachment, with the reason**, in the table and on the drawing: WRC 537 round, WRC 537 rectangular, FE only, or not calculated and why. **Done 2026-11-29**, also in the vessel report | S | nothing |
| B3 | **Stress map around each attachment** on the unrolled view, from the 8 WRC points and the decay length √(Rm·T). **Done 2026-11-29**: labelled as the app's estimate (decision 11), the larger where zones meet, also in the vessel report | M | decision 11 |
| B4 | **Probe readout** (estimated stress, nearest attachment, governing case) and a warning where two zones overlap. **Done 2026-11-29** | S–M | B3 |
