# Plan: the next three coding phases (proposed 2026-11-30)

**Status: proposal.** The working order of the next five steps (7.4, then 8.1–8.4) is in
[NEXT-5-CODING-STEPS.md](NEXT-5-CODING-STEPS.md). Each phase, and each step in it, starts only when the owner says yes (rule 3 in
[AGENT-HANDOVER.md](AGENT-HANDOVER.md)). Sizes: S = under ½ day, M = 1–2 days, L = 3+ days.

They are in the recommended order. None of them needs data from the owner. Items that do need the owner's input
(PL-02 lug benchmark, PL-05 thin-plate lug standard, more WRC 537 benchmarks, stage D spheres) slot in whenever that
input arrives. They are listed at the end.

**FE and empirical stay apart throughout** (owner, 2026-11-28). Phase 6 is empirical and LAFEA files side by side,
neither reading the other's. Phase 7 is FE work that *reads* the canvas geometry one way, and shows FE next to the
estimate without changing any empirical number. Phase 8 is LAFEA only.

| Phase | Goal | Size | Needs from the owner |
|---|---|---|---|
| **6** | One project file and one report (PL-10, eases KI-18). **Done 2026-11-30** (HANDOVER §3.3q) | M | Decision 13: taken as proposed with the go-ahead |
| **7** | Stage C, first half: FE check of the whole canvas, side by side | L | Decision 14: per-attachment FE models (recommended) or one whole-vessel model |
| **8** | LAFEA accuracy and reach: Kt in the study (PL-09), the distorted-Q8 finding, a wider plate form (KI-12) | M–L | Decision 15: which plate shapes come first |

---

## Phase 6: one project file and one report (PL-10): done 2026-11-30

**Done** on the owner's go-ahead, with decision 13 as proposed. One deviation: step 6.4 has one menu item,
"Export tables (CSV)", which downloads every table (one file each), not a button per table. Details are in
HANDOVER §3.3q, and the checks in AUDIT-AND-ROADMAP (2026-11-30).

**Why now:** a job should open, save and print as one thing. Today each tab saves on its own (KI-18), and there are
three reports: per attachment, per vessel, and the plate form. Everyday value is high and the risk is low.

**Decision 13 (ask before starting):** a project file `*.lafea-project.json` has a `wrc` section (exactly
today's `.vessel.json` content) and a `lafea` section (the plate form's inputs). Each tab reads and writes only its
own section, which keeps decision 8 (the vessel file is empirical only). The alternative is to keep separate files
and only add the combined report.

### Steps

| Step | What | Size | Files |
|---|---|---|---|
| 6.1 | **Project file format v1:** `{schema: 'lafea-emp-app/project/v1', savedAt, appVersion, wrc, lafea}`. Pure `buildProject` / `readProject` functions with validation and a migration hook. Opening a `.vessel.json` or `.wrc.json` still works and fills only `wrc`. | S | new `src/app/project/project-file.js` |
| 6.2 | **Save / Open project** in the app header, next to the tabs. Each tab exposes `exportState()` / `importState(section)`. Unsaved-changes prompt on open. | M | `src/app/main.js`, `wrc-panel.js`, `lafea-view.js` |
| 6.3 | **One printable report:** a cover (project, date, app version, contents), then the vessel report (B1) as chapter 1, the FE cross-check results as their own chapter (labelled FE: ratios, not pass/fail), and the plate form results as a third. Separate chapters; no FE number in an empirical table. | M | new `src/app/project/project-report.js`; reuse `reportDocument`, `REPORT_STYLE`, `vessel-report.js` |
| 6.4 | **CSV export:** the vessel summary, each attachment's 8-point table per load case, the envelope, and the plate convergence table. One button per table, and "Export all", which downloads one CSV per table. Numbers in the display units, with a units row. | S | new `src/app/project/csv-export.js` |
| 6.5 | Status page (PL-10 done, KI-18 eased), docs, checks. | S | as in the recipe |

### Done when
- Save → reload the page → open gives back exactly the same inputs in both tabs. The check compares
  `JSON.stringify` of both states. Both tabs' results recompute to the same numbers.
- Old `.vessel.json` and `.wrc.json` files open unchanged: add frozen sample files of each to the check.
- The combined report prints with all three chapters. The FE chapter appears only if an FE run was done, and says so.
- The CSVs parse back to the table values (a round-trip check), in SI and in US units.
- New checks: `scripts/wrc-project-file-check.mjs`, `scripts/wrc-csv-export-check.mjs`. New e2e:
  `e2e/app-project.spec.js` (save, reload, open, print preview). `check:all` and all app e2e green;
  first-load size still under 500 kB (load the report and CSV modules lazily).

### Risks
- `wrc-panel.js` is large. Keep the new code in `src/app/project/` and touch the panel only through
  `exportState`/`importState`.
- localStorage keys stay as they are. The project file is in addition, not a replacement.

---

## Phase 7: stage C, first half: FE check of the whole canvas, side by side

**Decision 14 taken 2026-12-03: one FE model per attachment.** Steps 7.1, 7.2 and 7.3 are done (HANDOVER §3.3r,
§3.3s, §3.3t). Step 7.4 starts on the owner's yes. 7.2 deviation: the FE drawing sits under the estimate rather than
beside it (the unrolled view is wide), and uses the estimate's colour scale, with FE above its top in its own
colour, so the estimate's drawing stays exactly as it was.

**Why:** the roadmap's stage C, "check the empirical answer, or go beyond it". The single-attachment FE
cross-check exists, and PL-08 made it about twice as fast and able to solve thin shells. This phase runs it for
every attachment on the canvas, and shows FE next to the WRC 537 estimate. **It changes no empirical number.** FE
runs only when the user clicks, and the comparison is shown as a ratio.

**Decision 14 (ask before starting):**
- **Recommended: per-attachment FE.** Each attachment gets its own model, the existing nozzle or lug model,
  with its own geometry and loads. This is proven and checked today.
- **The alternative: one whole-vessel shell model** with every attachment in it. It would capture interaction
  between attachments, but it is a new mesher and much slower. Defer it to a later phase.

### Steps

| Step | What | Size | Files |
|---|---|---|---|
| 7.1 | **Run FE for all attachments:** a queue in the existing worker, one attachment and load case at a time. Progress ("3 of 8"), cancel, and a result cache keyed by the attachment's geometry and loads, so an unchanged attachment is not re-solved. Attachments FE cannot model, and the reason, are listed and skipped. | M | `nozzle-worker.js`, new `src/app/wrc/vessel-fe.js`, `wrc-panel.js` |
| 7.2 | **Side-by-side view:** the unrolled shell with the FE stress-intensity field (from `fe-contour.js`'s field, mapped to the unrolled coordinates) next to the B3 estimate, on one colour scale. Below it, a table of WRC 537 / FE at the 8 points for each attachment. The probe (B4) reads both. | L | new `src/app/wrc/vessel-fe-map.js`, `vessel-unrolled.js`, `vessel-stressmap.js` (read-only use) |
| 7.3 | **Report chapter:** the FE comparison in the vessel or project report, with the model limits (KI-10) stated on the page. | S | `vessel-report.js` or `project-report.js` |
| 7.4 | **Benchmark page (read-only):** the frozen benchmarks the checks already use, with their status and the check that guards each: the CAESAR II nozzle, the PV Elite WRC 297 reference, the γ = 5 hand calculation, the γ sweep, the lug FE route. | M | new `src/app/status/benchmarks.js`, from the frozen JSON in `validation/` |

### Done when
- One click solves the FE for every attachment of the example vessels, with a running total and a working cancel.
  A second click with nothing changed solves nothing (cache).
- At each attachment the FE values equal a single-attachment cross-check run on the same input. The check runs
  both on one example and asserts equality.
- The empirical results are byte-identical with and without an FE run. The check asserts the vessel table and the
  B3 map are unchanged after FE runs.
- New checks: `scripts/wrc-vessel-fe-check.mjs` (queue, cache, equality, no empirical change) and
  `scripts/wrc-benchmark-page-check.mjs` (every listed benchmark exists and its check is in `check:all`).
  New e2e: `e2e/wrc-vessel-fe.spec.js`. CI time: keep the e2e FE run to one small vessel.

### Risks
- **Run time:** 20 attachments × 3 cases × about 30 s is 30 minutes in the browser. Show the estimate before
  starting, and allow "selected attachments only".
- **Memory:** solve one attachment at a time and release its model before the next.
- **Interaction between attachments** is still not modelled: say so on the page (the B4 overlap note already does).

---

## Phase 8: LAFEA accuracy and reach

**Why:** three known gaps in the LAFEA side that need no owner data. PL-09 makes the plate form's Kt certified by
the study itself (KI-14). The thick-cylinder check (KNOWN since PL-08) needs a diagnosis. The plate form covers only
one shape family (KI-12).

**Decision 15 (ask before step 8.3):** which plate shapes come first. Proposed, in order:
- (a) plane strain as an option;
- (b) an off-centre round hole;
- (c) two holes in a row (interaction Kt);
- (d) a rectangular cut-out with corner radius.

### Steps

| Step | What | Size | Files |
|---|---|---|---|
| 8.1 | **PL-09, Kt through the convergence study:** a mesh-profile option that ties the hole-edge arc length to h, so the hole edge refines with the mesh, and a study point on the hole edge. The study then certifies the peak stress, and the form reports Kt from it, with its convergence state. | S | `src/app/lafea/lafea-plate.js`, the mesh-profile contract in `src/workspace/` (upstream; record the reason) |
| 8.2 | **Diagnose the distorted-Q8 finding:** in `lafea-plane-strain-bbar-lame-check.mjs`, Q8, strong distortion, ν 0.3, probe LAME-R90-T30-SX converges in an oscillating way. Work out whether it is the probe's mapping on distorted elements, stress recovery, or the element. Outcome: either a fix, or a documented reclassification with evidence (for example, the error bound shrinking even though the sequence is not monotone). Either way the check's KNOWN reason is updated. | M | diagnosis script in `scripts/`, then the relevant `src/core/local-continuum` or probe code |
| 8.3 | **Wider plate form (KI-12):** the shapes from decision 15. Each is a new geometry builder in the form, with its own reference: Peterson/Pilkey Kt charts, or a closed form where one exists. Each shape gets a frozen check before release. | M–L | `lafea-plate.js`, new builders, `scripts/lafea-plate-*-check.mjs` |
| 8.4 | (Optional) **Direct solve for small shell models:** use the envelope Cholesky for shell systems under a size bound. This would let KI-11's loosened tolerances be tightened back to the core's 1e-8. Frozen FE values must stay within their tolerances. | M | `src/core/local-shell/solver.js` |

### Done when
- 8.1: the plate-with-hole example reports Kt from the study with a PASS convergence state, within 1% of 3.025
  (the Peterson value already used). `lafea-plate-form-check.mjs` is extended; KI-14 is closed.
- 8.2: a written diagnosis (in HANDOVER §3.3x), and the thick-cylinder check either passes or carries an evidenced
  reason. No change to any other frozen result.
- 8.3: each new shape has a frozen check against its reference, help text, SI/US units and an e2e case. KI-12 is
  updated.
- `check:all` and all app e2e green; status page and docs updated.

---

## Waiting on the owner (slot in when the input arrives)

| Item | Needs | Size once it arrives |
|---|---|---|
| PL-02 lug benchmark | Runs of the 3 cases in `docs/LUG-BENCHMARK-REQUEST.md` in PV Elite or similar | S: freeze each report as JSON, compare the 8 points |
| PL-05 thin-plate lugs | EN 13445-3 (clause 16) or PD 5500 (Annex G), and which one | M: a separate, labelled route next to WRC 537 |
| More WRC 537 benchmarks | Inputs and the 8-point table from CAESAR II or PV Elite | S per case |
| Stage D spheres and heads | The licensed bulletin's spherical curves | L |

## After these three

Stage C second half (an automatic FE route where no empirical method applies; one-click LAFEA continuum meshing of
canvas parts), then stage D (spheres and heads, WRC 297 option, pressure stress at the opening, fatigue screening),
as in the roadmap on the status page.
