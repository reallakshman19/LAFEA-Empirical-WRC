# Pipe shoe: local stress and weld check (decision 25), the plan in batches

Status (2026-12-16): the owner approved the plan and its order. B0 is done (L1 #70 and L2 #71 merged). B1 is merged
(#72, HANDOVER §3.3zo). B2 is merged (#73). B3a is built (HANDOVER §3.3zr): the shoe is its own "Pipe shoe" sub-tab, not an
attachment type in the WRC vessel model, because a shoe check has its own load cases, criteria and methods. B3a is
merged (#74), B3b too (#75), B3c too (#76). The owner chose batch 6 next, in three PRs: 6a many supports at once
(merged, #77), 6b every pipe size (merged, #78), 6c the report (built, HANDOVER §3.3zw). Type F is three webs of L1
(the owner, 2026-12-16). The owner said "proceed" to B2 with my picks
(an editable criteria set; the "matches the owner's workbook" label until the Kellogg pages arrive). This file is the plan; each batch's handover note goes in
`docs/HANDOVER.md` when it is built.

## 1. What the owner asked

- **The goal:** the app checks a pipe shoe the way the owner's shoe workbook does, with two checks:
  - the local stress in the pipe at the shoe and at the pad edge;
  - the weld and attachment strength.
- **Decision 25 (owner, 2026-12-16, "Yes, this plan"):**
  - Kellogg's line-load method for shoes, as the workbook uses;
  - WRC 537 where it fits;
  - the templates kept private.
- **Refinement (owner, the same day):** "these templates are just benchmark for us. Our app should be able to
  customize, edit geometry in 3D modeller or canvas." So:
  - **The workbook's standard shoes are benchmarks only.** The app must reproduce them, but they are not the
    product's library.
  - **The product is a shoe you build and edit.** Any number of webs and gussets, any sizes, with or without a pad.
    It is edited in the WRC calculator's canvas and in the 3D modeller.
- **How we work (owner, the same day):**
  - "this is a big project, plan in batches";
  - "Always ask me with you suggested choice (provide your reasoning also)".

  Every question below carries my pick and its reasoning.

## 2. Ground rules for every batch

1. **The workbook file stays private; its database is in the app** (the owner, 2026-12-17: "commit it into the
   public repo", and the workbook retires). It carries a company's copyright and the names of the engineers who
   made it.
   - Its tables and rules are in `src/app/shoe/shoe-db.js`, mapped in `docs/PIPE-SHOE-DATABASE.md`.
   - Never commit the file, its scanned pages, its names, calc numbers, customer or project text.
   - Never name the company in the repo.
   - It lives in `validation/`, which batch 1 makes git ignore for `*.xlsx`.
2. **The benchmark reference is private.**
   - Excel recalculates the workbook for every case, and the results go to `D:\CodeE\_cache\shoe-oracle\`
     (outside the repo).
   - The checks that need it run on the owner's machine and are skipped in CI, with a plain "skipped: private
     benchmarks not here" line.
   - The status page shows only "N of M private benchmarks match".
   - The calculated results stay private; the database (above) is in the repo.
3. **The app is built from published methods,** not from the workbook:
   - Kellogg, *Design of Piping Systems*, for the local stress;
   - Blodgett's weld-line properties for the weld group;
   - the existing WRC 537 calculator.
   - Until we have the Kellogg pages, the method label says "matches the owner's workbook", not "checked against
     the source".
4. **FE and empirical stay apart.** The shell FE of the 3D shoe is a cross-check and never changes a Kellogg,
   weld or WRC number.
5. **Every batch is built the same way:**
   - one or more PRs from a branch;
   - a pure engine with a check script and falsifiers;
   - browser tests for any screen;
   - the full gate locally, then CI;
   - merged only on the owner's word.
6. **Every batch starts with a question to the owner,** carrying my pick and its reasoning. I ask again before any
   step that changes the plan.

## 3. What the workbook does (in our words)

- **Local stress (Kellogg line loads):**
  - **Line loads:** the shoe's moments and vertical load become loads per unit length (N/mm) on the outline of the
    welds:
    - f = M·c / I of the weld outline, treated as a line;
    - the vertical load is spread over the weld length.
  - **Pipe stress:** each line load gives a pipe stress of the form k·f·√R / t^1.5, with k = 1.17 along the pipe
    and 1.75 around it. The pressure stress, P·R/2t along the pipe or P·R/t around it, is added.
  - **Two places:**
    - **at the shoe:** t is the corroded pipe wall plus the pad, less mill tolerance;
    - **at the pad edge:** the line loads are taken on the pad's outline, and t is the pipe alone.
  - **Allowables** follow the load case: sustained, thermal, hydrotest, occasional and blast each have their own
    rule. The thermal case also combines the line loads differently.
- **Weld and attachment strength:**
  - **Weld group:** the section of the weld group by shoe type (unbraced, or braced with gussets), with a throat
    of 0.707 × the weld size.
  - **Stresses:** longitudinal and circumferential bending (M/Z) plus axial (W/A). Each combination must be ≤ the
    hot allowable of the shoe material.
  - **Limits:** it also gives the largest axial-stop and lateral-guide loads.
  - **The shoe's own section** is checked the same way.
- **Data:**
  - standard shoes by pipe size, for carbon and stainless steel;
  - pipe wall by schedule;
  - a pad wrapping 120° with the pipe's wall as its thickness;
  - materials and allowables.

  The local-stress sheet and the weld sheet use **different** standard-shoe tables (for example, the 6" shoe's
  loads differ by about 3×). Both become benchmark sets.
- **Quirks to report, not copy:**
  - `#N/A` and `#REF!` cells for the smallest sizes on the weld sheet;
  - a FAIL in its own weld table for one size;
  - only 200 °C or "other" picks the hot allowable;
  - links to outside cover sheets.

## 4. Why WRC 537 alone is not enough

I ran four of the workbook's standard shoes (10", 16", 24" and 48", with and without pad) through the app's WRC
537 calculator. It refused 7 of the 8:

- the shoe is long compared with the pipe's radius, so β is above 0.5;
- with a pad, the pipe + pad wall gives γ below 15, the start of WRC 537's Tables 7 and 8.

Even where it runs, WRC 537 treats the shoe as a solid block, while a shoe is welded only along its webs and
gussets. So WRC 537 stays as a second method where it fits. The main checks are Kellogg and the weld group.

## 5. The design

### 5.1 One shoe definition

A plain object, saved in the project file like every attachment, as attachment type `SHOE` in the vessel model:

| Part | Fields |
|---|---|
| Pipe (the shell) | outside diameter, wall, corrosion allowance, mill tolerance (% or mm), material and allowables |
| Pad (optional) | arc width or angle around the pipe, length along it, thickness, mill tolerance |
| Plates | a list. Each is a web (along the pipe) or a gusset (around it), with length, thickness and position (offset along and around); welded both sides or one |
| Shoe | height (pipe surface to base), base plate (length, width, thickness), shoe material and its hot allowable |
| Welds | fillet size per plate, or one size for all |
| Loads | per load case: vertical W, axial stop WL, lateral guide WC, or WRC 537 loads directly; the case's type picks the allowable rule |

- **Starting shapes:** single web; web with gussets at its ends; several webs with a gusset; and so on. They are
  generic presets that fill the plate list, and every plate can then be changed. The workbook's shoe-type letters
  map onto these shapes, but none of its sizes ship in the app.

### 5.2 Engines (pure, no screen code)

| File | What it does |
|---|---|
| `src/app/shoe/shoe-model.js` | Normalizes a shoe, builds the presets, finds problems (overlaps, a plate off the pad, a zero size) with plain reasons |
| `src/app/shoe/weld-outline.js` | Turns the plates into weld segments. It integrates their line properties (length, centroid, I and c about both axes) exactly, segment by segment, so any arrangement works |
| `src/app/shoe/shoe-kellogg.js` | Line loads from the outline, then the pipe stresses at the shoe and at the pad edge, then the allowable rule of the case, then ratios and what governs |
| `src/app/shoe/shoe-weld.js` | Weld-group and shoe-section stresses, the combined check, and the largest loads |
| `src/app/shoe/shoe-wrc.js` | Maps the shoe onto the existing WRC 537 calculator (the outline's bounding box as a rectangular footprint, the pad as the pad). It runs it where it fits and passes on its reasons where it does not |

### 5.3 Two editors over the same definition

- **The canvas** (the WRC calculator, merged and tested today):
  - side view, end view, the unrolled layout and the 3D preview show the shoe;
  - a new **plan view** shows the weld outline on the pad;
  - double-click a dimension to change it, drag plates in the plan view, and add or remove webs and gussets;
  - Undo works as now.
- **The 3D modeller** (decision 23):
  - a `pipe-shoe` kind next to `shell-lug` and `pipe-trunnion`, built from the same definition;
  - "Open in modeller" (step L3) carries the shoe there and back;
  - the modeller's shell FE gives the cross-check on the real shape.

## 6. The batches

Each batch ends with something checked and usable. Batches 4 and 5 depend on the modeller. Batches 1–3 do not.

### Batch 0: finish the work in flight

- **L1, paste a table of loads:**
  - Built, and the full gate passed.
  - The browser tests are being rerun one at a time, as in CI.
  - Then the PR, and the owner's word to merge.
- **L2, allowable loads and what to change:**
  - The search engine is done: its check passes, with 13 of 13 falsifiers killed.
  - Next:
    - the screen (written, not yet applied);
    - its 3 browser tests;
    - docs and the gate;
    - the PR, opened after L1 merges so the two PRs do not stack.
- **Why first:** both are nearly done, and both serve shoes later: pasting loads per support tag, and the allowable
  loads of a shoe.

### Batch 1: foundations (one PR)

1. `.gitignore`: `validation/*.xlsx` and `validation/*.xlsm`.
2. Run the private oracle script, `D:\CodeE\_cache\shoe-oracle\extract-oracle.ps1`:
   - Excel opens a read-only copy, with links off and nothing saved.
   - It covers every pipe size × CS/SS × pad yes/no × the five load cases on the local-stress sheet, and every
     size × standard/high × CS/SS on the weld sheet.
   - It saves the inputs and every calculated cell to `oracle.json`.
3. A benchmark harness, `scripts/lib/private-benchmarks.mjs`:
   - it finds the oracle (an environment variable, else the path above);
   - it gives each check its cases, or a "skipped" result when the oracle is absent;
   - CI therefore stays green without it.
4. Decision 25 and its refinement go into `docs/NEXT-PHASE-PLAN.md`, the status page and `AGENT-HANDOVER.md`
   §7.2. This file is committed.

- **Acceptance:**
  - SHOE-B1-AC1: the workbook can't be added to git; `git check-ignore` proves it.
  - SHOE-B1-AC2: the oracle has every case, and each case's own inputs are confirmed in its cells.
  - SHOE-B1-AC3: the harness skips cleanly without the oracle.

### Batch 2: the shoe definition and the engines (two PRs, no screen)

- **PR 2a, shoe definition and weld outline:**
  - `shoe-model.js`, its presets and its problems;
  - `weld-outline.js`.
  - Checked against closed forms: a single line, a rectangle of lines, an I and a T outline, and the
    weld-line table formulas that the workbook's two shoe types use. Falsifiers come with it.
- **PR 2b, Kellogg and the weld group:**
  - `shoe-kellogg.js`, `shoe-weld.js` and `shoe-wrc.js`.
  - **Checked by hand calculations** worked from the formulas, with each number written out in the check.
  - **Checked by the private benchmarks:**
    - every local-stress case: the stresses at the shoe and the pad edge, the ratios and the verdict;
    - every weld case: Z, A, the stresses, the verdict and the largest loads.
  - **Agreement:** to 1e-9 relative, because the same arithmetic means the numbers should be equal. Any
    difference is listed with its cause; the workbook's `#N/A` cells are counted apart.
  - Falsifiers come with it.
- **Acceptance:**
  - SHOE-B2-AC1: the outline properties match closed forms.
  - SHOE-B2-AC2: the hand calculations match.
  - SHOE-B2-AC3: all private benchmarks match, or each difference is explained.
  - SHOE-B2-AC4: WRC 537 runs or refuses with its own reasons.
- **Decisions needed at the start of the batch** (each with my pick):
  - **Allowable rules per load case.** My pick: an editable "criteria set" saved with the project. You enter your
    own multipliers once; the repo ships a neutral example clearly labelled "example, set your own". The
    workbook's multipliers are your company's criteria, so they should not ship in a public repo.
  - **Kellogg source.** My pick: go ahead with the label "matches the owner's workbook". The label changes to
    "checked against the source" once you give me the Kellogg pages. This doesn't block the work and stays honest
    about what is proven.

### Batch 3: the pipe shoe in the calculator (two or three PRs), first use on a job

- **PR 3a, shoe as an attachment, with form and results:**
  - attachment type `SHOE` in the vessel model, with project save and open;
  - the form fields;
  - presets;
  - the load mapping: W → P, WL → VL, WC → VC, ML = WL × height, MC = WC × height;
  - a results panel: Kellogg at the shoe and the pad edge, the weld group, the shoe section, and WRC 537 where it
    fits, each labelled with its method and PASS/FAIL.
- **PR 3b, canvas editing:**
  - side and end views, and the 3D preview of the shoe;
  - the new plan view of the weld outline;
  - dimension editing, dragging plates, and adding or removing webs and gussets;
  - Undo.
- **PR 3c, if needed:** the loads paste (L1) and allowable loads (L2) for shoes. L2's search stays exact because
  the Kellogg and weld stresses are linear in the loads.
- **Acceptance:**
  - SHOE-B3-AC1: a preset shoe edited on the canvas gives the same results as the engine.
  - SHOE-B3-AC2: the benchmark geometry typed into the app shows the workbook's numbers (this browser test uses
    the private oracle and is skipped in CI).
  - SHOE-B3-AC3: every edit is one undo step.
  - SHOE-B3-AC4: phone and keyboard work, as in the rest of the app.
  - SHOE-B3-AC5 (3c): a pasted table of loads (the shoe's W WL WC, or global Fx Fy Fz) becomes the load cases,
    with every problem named and nothing applied until it reads cleanly; one undo takes it back.
  - SHOE-B3-AC6 (3c): each load case's allowable loads (the factor on all its loads, and the largest W, WL and WC) are
    exact: the worst ratio is 1 there and the value itself passes.
- **Decisions needed at the start:**
  - **How plates are edited in the plan view.** My pick: drag to move, double-click a dimension to type it, the
    same as the shell canvas today. You already know it, and it's tested.
  - **Presets.** My pick: generic shapes only, no workbook sizes, for confidentiality. You build your own and save
    them as project files.

### Batch 4: settle the modeller PRs (owner decisions, small code)

- **The open PRs:**
  - #62 (samples);
  - #64 (parametric modeller);
  - #65 (layout; CI e2e hung after test 15 of 149);
  - #66 (M01–M05; 9,270 lines whose tests never ran).
- **For each, I report** what it does, its CI and test state, and the risk. **You decide** merge, fix,
  split or close.
- **My pick in advance:**
  - get #62 → #64 → #65 green and merge them in order;
  - run #66's tests before deciding anything on it.
- **Reasoning:**
  - Batch 5 builds on the modeller, so it must be on solid code.
  - #66 is too large to merge without running its tests.

### Batch 5: the shoe in the 3D modeller, Open in modeller, FE cross-check (two or three PRs)

- **PR 5a:** a `pipe-shoe` recipe from the shoe definition: plates as shell bodies welded to the pipe or pad, with
  the pad as a body of its own.
- **PR 5b:** "Open in modeller" both ways (step L3). An edit in either place is the same shoe; the check proves the
  round trip changes nothing.
- **PR 5c:** a shell FE run on the real geometry. Its peak stress at the weld toe is shown next to Kellogg's
  number, as a cross-check, with the mesh study and the FE's own limits stated.
- **Acceptance:**
  - SHOE-B5-AC1: the round trip is exact.
  - SHOE-B5-AC2: the FE runs on the 10", 24" and 48" benchmark shapes, and the comparison is reported honestly,
    with no fitting.
  - SHOE-B5-AC3: no empirical number changes.
- **Decision needed at the start:** what the FE compares with. My pick: the shell stress intensity at the weld
  toe, against Kellogg at the same place. That is where both methods aim, so the comparison means something.

### Batch 6: the job screen and report (one or two PRs)

- **Every size at once:** a table that runs one shoe shape over a list of pipe sizes, as the workbook does, using
  the shoe's own scaling rules or a size table you paste in.
- **Many supports at once:** paste the loads per support tag (L1). Each row gets local-stress and weld verdicts.
- **A report:** HTML and print, with inputs, methods and their labels, results, what governs, and the benchmark
  status.
- **Acceptance:**
  - SHOE-B6-AC1: the table equals the single checks run one by one.
  - SHOE-B6-AC2: the report shows every number on the screen and its method label.
  - SHOE-B6-AC3 (6a): the supports paste reads a tag per row (a blank one is the row above's), takes kinds and
    pressures from the table or the shoe's own load case of the same name, names every problem, and opens any
    support's loads as the load cases with one undo.
  - SHOE-B6-AC4 (6b): the size table reads mm and inches, a blank keeps the shoe's own, own plates keep their sizes,
    every problem is named, and a size's load factor is the smallest of its load cases'.

## 7. Risks and how they are handled

| Risk | Handling |
|---|---|
| The workbook or its numbers leak into the public repo | Ignore rule; private oracle outside the repo; `shoe-confidentiality-check.mjs`, which holds the workbook's identifying words only as hashes |
| The Kellogg source is not in hand | Honest label until the pages arrive; nothing is called "source-checked" before then |
| Workbook quirks (`#N/A`, a FAIL in its own table, the 200 °C switch) | Reported per case and never copied; the app gives a reason where the workbook gives an error |
| The modeller PRs are unstable | Batch 4 settles them before batch 5 starts; batches 1–3 don't touch the modeller |
| Arbitrary shapes break the method's assumptions | The model refuses with a reason (plates off the pad, overlaps, a gusset longer than the pad); the outline engine is proven on closed forms |
| The local browser tests overload this machine (seen on L1) | Heavy tests run one at a time locally, as in CI |

## 8. Owner decisions, in order

| When | Question | My pick and reasoning |
|---|---|---|
| Now | Start Batch 0 → Batch 1 → Batch 2 → Batch 3, with Batches 4–5 after? | Yes. L1 and L2 are nearly done. Batches 1–3 give a shoe you can use on a job, in the tested calculator. The modeller work waits until its PRs are settled. |
| Batch 2 start | Allowable rules per load case | Editable criteria set, with a neutral example in the repo (see Batch 2) |
| Batch 2 start | Kellogg source | Go ahead with the "matches the workbook" label (see Batch 2) |
| Batch 3 start | Plan-view editing and presets | Same interaction as today, generic presets (see Batch 3) |
| Batch 4 | Each modeller PR | Green #62 → #64 → #65 in order; run #66's tests first (see Batch 4) |
| Batch 5 start | FE comparison point | Shell stress at the weld toe vs Kellogg at the same place (see Batch 5) |
