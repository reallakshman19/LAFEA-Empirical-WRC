# Modeller prototype plan: cards MP1–MP17 for the low-effort agents

> **Written 2026-12-11, before #65 was merged.** No card is on record as started, and decision 24 pauses MP10 to MP17.
> Check every name and line number against the code before using a card. Current state: `docs/HANDOVER-PROMPT-2026-12-20.md`.

Written 2026-12-11 by the high-effort agent that reviewed PR #64 and built PR #65 (the layout). It matches the code on
the branch `feat/modeller-layout` (PR #65, which contains #64 and #62). §10 lists the facts that were checked by
running that code.

**Goal.** Make the local stress modeller (`modeller.html`) a working prototype of the *upstream* tool. It builds the
geometry and engineering intent once, and three users downstream read it:
- the WRC 537 calculator (empirical);
- LAFEA (the shell FE cross-check);
- next, the mesher (Gmsh, outside the browser).

"Prototype" has a test: the six journeys in §2. Card MP9 runs them as one browser test.

**How to use this file.** Give a low-effort agent:
- one card from §7;
- the rules in §4, unchanged;
- the prompt in §9.

The cards run **one at a time, in the order of §6**. Each starts from `main` after the previous card is merged. A
high-effort agent reviews each PR (§8) before the owner merges it.

**Before the first card:** PR #65 must be merged into `main`.
- Check: `git log origin/main --oneline | grep "Lay out the modeller page"` prints a line.
- If it prints nothing, stop and ask the owner.

---

## 1. What the modeller already does (don't rebuild any of it)

| Area | What exists | Where |
|---|---|---|
| Model | A feature graph: `{ schema: 'local-stress/1', revision, features: [{ id, op, params, inputs }] }`. Undo is `history.apply(changes)` (one call = one step). | `document.js` |
| Operations | 38 operations: shells (pipe, elbow, sphere, cone, heads), solids, profiles, place on a surface, trims, Booleans, welds, junction loads, WRC screen, legacy FE, physical shell, regions, assignments. | `operation-fields.js` (labels, fields, inputs), `analytic-operations.js` (registry, line 60) |
| Recipes | One-step assemblies: cylinder nozzle (with optional pad), pipe trunnion, elbow trunnion, sphere nozzle, shell lug, rectangular attachment, custom. They need a host already built, a name prefix and a negative start offset, so they are for experts. | `assembly-recipes.js` → `buildAssembly(spec, features, values)` |
| Samples | Two icons in the bar: a trunnion on a pipe and a nozzle through a pipe. They are frozen: Au 32.082 MPa and Al 17.702 MPa. | `samples.js`, `scripts/lafea-modeller-samples-check.mjs` |
| 3-D view | OpenCascade (replicad) bodies in a worker. The view can sync, select, fit, section, switch projection and give aligned views. Failed bodies stay faded orange. | `viewport.js`, `brep-kernel.js` |
| Drawing | A side view and an end section with linked dimensions; an unrolled layout with drag and snapping; spacing; the estimated stress map. | `vessel-drawing.js`, `vessel-unrolled-ui.js`, `vessel-layout-model.js` |
| WRC | A WRC 537 screen per attachment, calculated in the page by the unchanged calculator, plus "Export WRC case" (`.json`). | `wrc-screen.js`, `panel.js` `renderWrcScreens` |
| FE | The legacy FE request (not solved here); the physical shell FE of the welded pair. | `legacy-fe.js`, `physical-shell*.js` |
| Meshing | "Prepare mesh geometry" exports the packet `local-stress-mesh-preparation/1`: STEP bodies, region faces, the engineering snapshot, one local refinement region. "Inspect returned solid mesh" audits what Gmsh sends back. The Gmsh tool is in `tools/lafea-mesh/`. | `mesh-preparation*.js`, `mesh-handoff*.js`, `tools/lafea-mesh/README.md` |
| Engineering snapshot | `local-stress-engineering/1`. It holds the geometry, assignments (material label and thickness), regions, welds, loads, the WRC inputs, warnings and limitations. "Export engineering model" downloads it as `local-stress-engineering.json`. | `engineering-ownership.js` `engineeringSnapshot` |
| Expert tools | The clash and clearance advisory; native face and edge picking; the coupled shell assembly; tab recovery. | left column "Analysis tools", right column "Picking" |
| Layout | One screen from 851 px wide. A bar; three columns that each scroll; the 3-D view and the drawing side by side; a Results card. | `modeller.html`, `modeller.css`, guarded by `e2e/lafea-modeller-layout.spec.js` |

**What is missing.** The engine is strong; the professional layer around it is thin:
- no quick way to start a model;
- you can't see which feature failed, or hide the pipe to see the nozzle;
- no place to see every dimension at once;
- no geometry check before meshing;
- no supports or pressure for the mesher;
- no guidance on mesh size;
- the WRC calculator is a download and an upload away;
- no report.

The cards below add that layer.

## 2. What "prototype" means here: six journeys

A new user, with no expert fields, at 1400×900, never scrolling the page:

| # | Journey | Cards |
|---|---|---|
| J1 | Make a nozzle-on-pipe model from engineering inputs (diameters, walls, projection, loads) in under a minute. | MP3 |
| J2 | Change any dimension or load in one table, or on the drawing. The 3-D view, the drawing and the WRC result change on the same screen, and Undo puts it back. | MP4 (and #64's drawing) |
| J3 | See which feature failed and why; hide the pipe to look at the nozzle; zoom to it; save a picture. | MP1, MP2 |
| J4 | Open the same case in the full WRC calculator in one click; its governing stress equals the modeller's. | MP5 |
| J5 | Check the geometry; add a support and the internal pressure; get suggested mesh sizes. The checklist says "Ready to mesh", and the exported packet carries the supports, the pressure and the sizes. | MP6, MP7, MP8 |
| J6 | Save, open again, and get the same model, feature for feature. | (exists; MP9 tests it) |

## 3. Features ranked by return on effort

### 3.1 High return (MP1–MP9): the prototype

| Card | What the user gets | Value | Effort |
|---|---|---|---|
| MP1 | Status marks in the feature list (built, failed, waiting); show, hide and isolate bodies | High | Low–medium |
| MP2 | Feature edges, X-ray, a colour per body, axes, zoom to selection, save an image | High | Low–medium |
| MP3 | "New from template": a full nozzle or trunnion model from about 15 engineering inputs | Very high | Medium |
| MP4 | A parameter table: every dimension and load in one place, edited in place | High | Low–medium |
| MP5 | "Open in WRC calculator": one click, same numbers | High | Low |
| MP6 | Geometry health check before meshing: invalid solids, split bodies, tiny edges and faces | High | Medium |
| MP7 | Supports and pressure on regions, carried to the mesher in the engineering snapshot | High (for meshing) | Medium |
| MP8 | Mesh readiness checklist, suggested sizes (with the formulas shown) and the mesher command | High (for meshing) | Medium |
| MP9 | The prototype gate: J1–J6 as one browser test | High | Low–medium |

### 3.2 Medium return (MP10–MP17): polish after the gate

| Card | What the user gets | Value | Effort |
|---|---|---|---|
| MP10 | WRC results as a short table, and a CSV | Medium | Low–medium |
| MP11 | Measure the distance between two points on the model | Medium | Low–medium |
| MP12 | Named materials (E, ν, density) typed once and reused | Medium | Medium |
| MP13 | Pick NPS and schedule instead of typing diameters (the table must be checked by the owner) | Medium | Low |
| MP14 | Click on the unrolled drawing to place a copy of an attachment there | Medium | Low–medium |
| MP15 | Read the estimated stress at any point of the drawing (the probe the WRC calculator has) | Medium | Low–medium |
| MP16 | Compare the current model with a saved file: what was added, removed or changed | Medium | Low |
| MP17 | A printable model report (PDF from the browser's print) | Medium–high | Medium |

### 3.3 Not now (low return, or a risk to what works)

- **Meshing in the browser** (Gmsh compiled to WebAssembly): a download of tens of megabytes, and Gmsh's GPL licence would apply to the app. Gmsh stays outside, as now.
- **A general sketcher with a constraint solver; fillets and chamfers; IGES or Parasolid import; assembly mates.** That is a general CAD system; the modeller is for local stress at attachments.
- **Suppress or rename a feature.** Ids are stored inside other features' params (links, regions). Both need a reference map first, and they touch the producer's `local-stress/1` contract.
- **US units in every modeller form.** The mesh hand-off is millimetres only. Display units exist on the drawing already.
- **Pass/fail or code acceptance in the modeller.** The owner's rule: the modeller reports, the WRC calculator screens; nothing here accepts a design.
- **Solving more FE in the modeller.** The shell FE lives in LAFEA; MP5 sends the case there.

### 3.4 Gaps for the meshing phase (next plan, not these cards)

These are the known limits the mesher work will meet. None is fixed here.
1. **Junction size is fixed across a density sweep.** `--sizes` changes only the far-field size, and `tools/lafea-mesh/region_mesh_sizing.py` keeps one local size (and refuses a local size ≥ the base size). A convergence study at the junction needs one export per local size. MP8 lists those sizes; a later card could add a local/base ratio to the tool.
2. **The mesher makes no physical groups for supports or pressure yet**, and no solver reads them. MP7 only records them in the packet.
3. **The solid route meshes each body on its own** (no shared nodes across a weld), with linear tetrahedra only.
4. **No end-cap thrust** on open pipe ends under pressure.
5. **The native mesh CI steps are diagnostics** (`native-mesh.yml`, continue-on-error). Make them gates when the route is relied on.

## 4. Rules for every MP card (give these to the agent unchanged)

1. **Read first:**
   - this file's §1, §4, §5 and your card;
   - `docs/HANDOVER.md` §3.3zl (the modeller);
   - every file your card names.
2. **Branch:** `git checkout main; git pull --ff-only; git checkout -b wp/<card id>-<short-name>` (for example `wp/MP1-feature-status`).
3. **Scope:**
   - Change only your card's **Allow** files, plus the common ones `wp-scope.mjs` already allows: `README.md`, `docs/**` (except `work-packages.json`), `.github/workflows/ci.yml` and the status page content.
   - Run `node scripts/wp-scope.mjs <card id>` before each commit. It must say PASS.
4. **Never edit**, not even to make a check pass:
   - a frozen value or an existing test's expected value. That includes the samples check (Au 32.082, Al 17.702), the WRC bridge check, the drawing freeze check (60 fingerprints) and `e2e/lafea-modeller-layout.spec.js`;
   - `src/core/**`, `src/app/wrc/**`, `src/app/sketch/**`, `src/app/lafea/**`, `tools/**`;
   - `docs/modelling-tool/work-packages.json`, `scripts/lib/**`, `package.json`, `package-lock.json`. No new dependency.

   If one of these checks fails, **stop and report** what failed and why.
5. **FE never changes an empirical number.**
   - No card changes what the WRC calculator returns for a given input.
   - `node scripts/lafea-modeller-wrc-bridge-check.mjs` and `node scripts/lafea-modeller-samples-check.mjs` must pass, unedited, on your branch.
6. **The document format stays `local-stress/1`.**
   - Never add a top-level key, and never add a feature key other than `id`, `op`, `params`, `inputs`.
   - New meaning goes into a new operation (§5.2).
   - Every change goes through `history.apply([...changes])`; never change `history.current()` in place.
7. **Keep every existing id, label text and button name.** The tests use them.
   - There is exactly one `<form>` in `modeller.html`: the feature form, which `panel.js` finds with `q('form')`. Never add another `<form>`; use `<div role="group">` or a `<dialog>`.
8. **Layout:**
   - At 1400×900 the page must still not scroll: `e2e/lafea-modeller-layout.spec.js` must pass unedited.
   - The bar has about 25 px to spare at 1400 px (measured) and the view strip `#workspace-controls` none. Never add a control to either.
   - Existing tests count `#features button` (one per feature on the page). Never add a `<button>` inside `#features`.
   - Put new things in cards, Results items, the 3-D view's own toolbar (MP2) or dialogs (§5.4).
9. **Checks:**
   - Name them `scripts/lafea-modeller-<name>-check.mjs`, with falsifiers in `scripts/lafea-modeller-<name>-falsifiers.mjs`.
   - Copy the shape of `scripts/lafea-modeller-document-falsifiers.mjs`: `CHECK`, `FALSIFIERS`, each with `covers` set to your criterion ids, and the last line `if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);`.
   - Each mutation's `find` text must occur exactly once in its file.
   - Every criterion marked falsifiable in your card gets at least one mutation.
10. **Browser tests:**
    - Name them `e2e/lafea-modeller-<name>.spec.js`. CI's e2e line runs `e2e/lafea-modeller*.spec.js` by itself.
    - Add every new script **and** spec to the `npx eslint` line in `.github/workflows/ci.yml` (line 23 today).
11. **Windows:**
    - The working copy is CRLF, and that is fine.
    - Never put an apostrophe inside a single-quoted JS string.
    - Write logs and Playwright output under `D:\CodeE\_cache\`.
    - Run e2e with `PLAYWRIGHT_BROWSER_CHANNEL=chrome PLAYWRIGHT_SERVER_PORT=5199 npx playwright test <specs> --workers=1 --output=D:/CodeE/_cache/playwright/out --reporter=line`.
12. **Gate before you push** (all must pass):
    - `node scripts/run-all-checks.mjs modeller`, with 0 fail;
    - your falsifiers file: every mutation killed, none stale;
    - the `npx eslint` line from `ci.yml`;
    - `npm run build`, then `npm run check:bundle-size`. The main app's first load may not grow more than 1 kB, except MP5's 1.5 kB;
    - `node scripts/wrc-drawing-freeze-check.mjs`: 60 unchanged;
    - all `e2e/lafea-modeller*.spec.js` in two batches. `e2e/cross-app-lafea.spec.js` needs the producer checkout (`.producer-upstream`), so it runs only in CI. A test that times out under load: run it again alone and report both runs.
13. **PR:**
    - Title `MPn: <card title>`, base `main`.
    - The body lists each criterion with its test and falsifier, and anything you could not verify.
    - End the body with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
    - Never merge, never enable auto-merge, never push to `main`.
14. **The repo is public:**
    - no client name;
    - no PDF (never the WRC bulletin or the CAESAR or PV Elite manuals);
    - no Google Drive links;
    - no personal data in fixtures.
15. **Don't touch the three CI fixes:**
    - `.gitattributes` `docs/emp1/*.md text eol=crlf`;
    - `build:lafea` before `check:all`;
    - `env -u GITHUB_ACTIONS` before `check:all`.
16. **Stop and ask** (don't guess) when:
    - the card is unclear, or disagrees with the code;
    - a file you need is not in Allow;
    - a frozen check fails;
    - you would need a new dependency;
    - an OpenCascade class you want is not in `node_modules/replicad-opencascadejs/src/replicad_single.d.ts`;
    - the layout test fails and your card's files can't fix it.

## 5. Shared facts the cards rely on

### 5.1 Where things are

- **`modeller.html`**, one `<main id="modeller">`:
  - **bar** `header.model-bar`: groups Samples (`#sample-models`), File, Edit; then Help, Recover edits and `details#model-settings`;
  - **view strip** `#workspace-controls`;
  - **centre** `.model-views`: `section#canvas` (the 3-D view) and `.model-drawing-pane` (holding `details#vessel-drawing`);
  - **Results** `section.model-results` with `.model-results__grid`;
  - **left column** `aside.model-col`: the Features card, then the Analysis tools card;
  - **right column**: Feature properties (holding the one `<form>`), Assembly, Picking.
- **`panel.js`**:
  - `q(selector)` finds inside `#modeller`;
  - `history`, `selection`, `select(id)`, `update(message)`, `checkpoint()`;
  - `renderFeatureTree()` (about line 286);
  - the kernel result handler (about line 120–145) sets `failedGeometry` (a `Set` of ids, from the kernel's `result.diagnostics`, an array of `[id, message]`) and `staleBodies` (a `Map`);
  - `update()` gets the evaluator's `result.diagnostics` (a `Map` id → message, about line 359);
  - `requestKernel(preparation, clashes)` (about line 144), which calls `kernel.submit({...})`;
  - `renderWrcScreens(screens)` and `screenStore.entries` (a Map id → `{ plan, result }`);
  - `visibleBodies(plan, false)` gives the final bodies (no construction bodies);
  - the sample loader (search `sampleFeatures(`) shows how to **replace the whole model**: new history, `selection = null`, `engine.clear()`, `kernel.restart()`, `kernelSignature = null`, `checkpoint()`, `update(...)`, `viewport?.fit()`, `fitPending = true`.
- **`viewport.js`**: `mountViewport(host, onSelect, edgeOptions)` appends its `<canvas>` to `host` (`#canvas`, already `position: relative`). It returns `{ sync(values, segments), select, fit, highlightEdge, showReturnedMesh, showDraft, section, projection, alignedView, destroy }`.
  - Bodies are `entries` (Map id → `{ mesh, value, segments }`). `entry.mesh` is a `THREE.Group` holding one or two `THREE.Mesh` (a sphere has two), all inside `group`.
  - Every body is colour `0x7baac9`, and `select()` paints that colour again on every selection; failed ones are `STALE_COLOR` `0xd9822b`.
  - A click picks with `ray.intersectObjects(group.children, true).find(visibleHit)` and reads `hit.object.userData.featureId`. three.js does **not** skip hidden objects, and a hit's own `visible` stays true when its parent group is hidden.
  - `fit()` boxes the whole `group`, hidden bodies included. `render` is `() => renderer.render(scene, camera)`.
- **`brep-kernel.js`**: `evaluate({ solids, regions, tolerance, angularTolerance, volumeTolerance, preparation, clashes })`. Optional request kinds are answered in the same reply, for example `...(clashes ? { clashes: inspectClashes(clashes, current) } : {})` (`clash-kernel.js` is the template; `current` is a Map id → `{ shape, … }`).
- **`wrc-screen.js`**: `wrcScreenPlan(document, values)` → plans. A ready plan's `input` has `shellOutsideDiameter`, `shellThickness`, `attachmentOutsideDiameter`, `attachmentThickness`, `trunnionConstruction` (`HOLLOW` or `SOLID`), `cylinderLength`, `attachmentStation`, `attachmentAngle` and the loads. Only straight pipes get a WRC screen.
- **Meshing inputs:**
  - `#prepare-size` (requested mesh size), `#prepare-local-region`, `#prepare-local-size`, `#prepare-local-distance`;
  - the packet downloads as `local-stress-mesh-preparation.json`;
  - the mesher command is in `tools/lafea-mesh/README.md`.
- **The calculator page** (`index.html`, `src/app/main.js`):
  - `createProjectActions(...)` returns `{ snapshot, apply, reportHtml, csvFiles, createMenu }`;
  - `apply(parsed)` opens a project, vessel or **case** file (`CASE_SCHEMA = 'lafea-emp-app/wrc537-case/v1'`);
  - `OPEN_CONFIRM_TEXT` is exported from `src/app/project/project-actions.js`;
  - the governing stress shows in `.wrc__gov strong` (for example `17.70 MPa`) and the point in `.wrc__gov b`.

### 5.2 Adding a feature operation

1. Write the operation as `(params, inputValues) => ({ kind: '<op>', ... })` in your new module. Throw `Error('<a plain sentence>')` for a bad input.
2. Register it in `analytic-operations.js` (`operations`, line 60): `'<op>': yourFunction`.
3. In `operation-fields.js`:
   - add the label to `labels`;
   - add the fields to `fields`: `[name, label]` for a number, `[name, label, [choices]]` for a choice, `[name, label, 'text']` for text;
   - add the inputs to `referenceFields(op)`: `[[inputLabel, [allowedOps]]]`.
4. The form, Save, Open, Undo and recovery then work with no other change.

### 5.3 Adding a kernel request (copy the clash check)

- Write `<name>-kernel.js` exporting `inspect<Name>(request, current)`, shaped like `clash-kernel.js`.
- In `brep-kernel.js`:
  - add the request to `evaluate({ ..., <name> })`;
  - add `...(<name> ? { <name>: inspect<Name>(<name>, current) } : {})` to the returned object.
- In `panel.js`:
  - add a third argument to `requestKernel`;
  - pass it in `kernel.submit({ ... })` the way `clashes` is passed;
  - read `result.<name>` where `result.clashes` is read (about line 130).
- Delete every OpenCascade object you create: `try { … } finally { obj.delete(); }`.
- Kernel code doesn't run in the Node checks. Put the decisions in a pure module with a Node check, and test the kernel part in e2e.

### 5.4 Where new UI goes

- **A card:** `<section class="model-card" aria-labelledby="X-h"><h2 class="model-card__h" id="X-h">Title</h2>…</section>`.
- **A Results item:** `<div class="model-results__item"><h3>Title</h3>…</div>` inside `.model-results__grid`.
- **Long explanations:** `<p class="model-help">…</p>`. They show only when Help is ticked.
- **A dialog:** `<dialog id="…" aria-labelledby="…">`, opened with `showModal()`. Put it at the end of `<main>`. Close it with Esc or a Close button.
- **Status text:** `role="status"`. **Toggle buttons:** `aria-pressed`.

### 5.5 Browser-test helpers

- **Load a sample:**
  - `page.getByRole('group', { name: 'Load a sample model' }).getByRole('button', { name: 'Sample: nozzle through a pipe wall' }).click()`;
  - then wait for `[data-wrc-screen="nozzle-wrc"]` to have `data-state="calculated"` (timeout 60000).
- **Add a feature through the form:** copy the `add` helper from `e2e/lafea-modeller-regions.spec.js` lines 5–14.
  - The labels for a region are `'Native host family'`, `'Physical region'`, `'Region tolerance (mm)'`.
  - Its inputs are `'Target body'` and `'Native root'`.
- **Open a model from text:** `page.locator('#open').setInputFiles({ name: 'm.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) })`, where `doc` is `{ schema: 'local-stress/1', revision: 0, features: [...] }`. Opening does not evaluate first, so a model with a failing feature opens.
- **Downloads:** `const [d] = await Promise.all([page.waitForEvent('download'), button.click()])`.
- **Confirm boxes:** `page.once('dialog', (x) => x.accept())`.
- **New tabs:** `context.waitForEvent('page')`.
- **The nozzle sample's ids:** `pipe-section`, `pipe-path`, `pipe`, `nozzle-section`, `nozzle-path`, `nozzle-tube`, `nozzle-bore-tool`, `nozzle-placed`, `nozzle-attachment`, `nozzle-bore-position`, `nozzle-opened-host`, `nozzle-weld`, `nozzle-load`, `nozzle-wrc`.
  - The final bodies are `nozzle-opened-host` (the pipe with its hole) and `nozzle-attachment`.
  - The pipe is outside radius 110 mm, wall 20 mm, length 300 mm; the nozzle is outside radius 30 mm, wall 5 mm.
- **The trunnion sample's ids:** `pipe-section`, `pipe-path`, `pipe`, `trunnion-body`, `trunnion-placed`, `trunnion`, `trunnion-weld`, `trunnion-load`, `trunnion-wrc`.

## 6. Order

One card at a time, each from `main` after the previous one is merged. The order puts the prototype gate (MP9)
right after the high-return cards.

| Step | Card | Depends on | Main files |
|---|---|---|---|
| 1 | MP1 Feature list status and visibility | — | `feature-status.js`, `panel.js`, `viewport.js` |
| 2 | MP2 3-D view quality | MP1 | `viewport.js`, `view-style.js` |
| 3 | MP3 New from template | — | `templates.js`, `template-dialog.js` |
| 4 | MP4 Parameter table | — | `parameter-table.js` |
| 5 | MP5 Open in WRC calculator | — | `src/app/project/modeller-handoff.js`, `src/app/main.js` |
| 6 | MP6 Geometry health check | — | `health-kernel.js`, `health-rules.js`, `health-ui.js` |
| 7 | MP7 Supports and pressure | — | `solver-intent.js`, `engineering-ownership.js` |
| 8 | MP8 Mesh readiness and sizes | MP6, MP7 | `mesh-readiness.js`, `mesh-readiness-ui.js` |
| 9 | MP9 Prototype gate | MP1–MP8 | `e2e/lafea-modeller-prototype.spec.js` |
| 10 | MP10 Results table and CSV | — | `wrc-results-table.js` |
| 11 | MP11 Measure | MP2 | `point-measure.js`, `viewport.js` |
| 12 | MP12 Materials | — | `materials.js`, `engineering-ownership.js` |
| 13 | MP13 Standard pipe sizes | MP3 | `pipe-sizes.js`, `template-dialog.js` |
| 14 | MP14 Place a copy on the drawing | — | `place-copy.js`, `vessel-unrolled-ui.js`, `vessel-drawing.js` |
| 15 | MP15 Stress probe on the drawing | — | `vessel-unrolled-ui.js` |
| 16 | MP16 Compare with a saved model | — | `document-diff.js` |
| 17 | MP17 Model report | MP2, MP4, MP8, MP10 | `model-report.js` |

The reviewer may run two cards at once only when their Allow lists share no file.

## 7. The cards

All paths below are under `src/app/modeller/` unless they start with another folder. Every card's Deny list also
holds the standard MP deny list:
- `src/app/wrc/**`, `src/app/sketch/**`, `src/app/lafea/**`, `tools/**`;
- `src/app/modeller/samples.js`, `src/app/modeller/assembly-recipes.js`, `src/app/modeller/document.js`;
- `scripts/lafea-modeller-samples-check.mjs`, `scripts/lafea-modeller-wrc-bridge-check.mjs`;
- `e2e/lafea-modeller-layout.spec.js`.

---

### MP1. Feature list: status marks, show, hide and isolate

**ROI:** HIGH · **Effort:** LOW-MEDIUM · **Depends on:** —

**Why:** with 14 or more features nobody can tell which one failed, and the nozzle sits inside the pipe where it
can't be seen. Every CAD tree shows status and visibility.

**Allow:**
- `src/app/modeller/feature-status.js` (new, pure)
- `src/app/modeller/panel.js`
- `src/app/modeller/viewport.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-feature-status-*.mjs`
- `e2e/lafea-modeller-feature-status.spec.js`

**Checks:** `scripts/lafea-modeller-feature-status-check.mjs`
**E2E:** `e2e/lafea-modeller-feature-status.spec.js`

**Build:**
1. In `feature-status.js`, export `featureStatus({ features, values, diagnostics, failed, stale })`. It returns a Map id → `{ state, reason }`.
   - **Inputs:**
     - `values`: the evaluator's values;
     - `diagnostics`: the evaluator's Map id → message;
     - `failed`: a Map id → kernel message;
     - `stale`: a Set of ids drawn from the last good build.
   - **Rules, the first that matches wins:**
     1. `failed.has(id)`: state `failed`, reason = the kernel message, plus `' Shown faded from the last good build.'` when `stale.has(id)`.
     2. `diagnostics.has(id)`: state `failed`, reason = that message.
     3. `values.has(id)`: state `built`, reason `''`.
     4. Otherwise: state `waiting`, reason `'Not built yet'`.
   - Also export `STATE_MARK = Object.freeze({ built: '✓', failed: '✗', waiting: '…' })`.
2. In `panel.js`:
   - in the kernel result handler, next to `failedGeometry = new Set(...)`, keep `kernelFailures = new Map(result.diagnostics.filter(([id]) => !exact.has(id)))`;
   - in `update()`, right after `const result = engine.evaluate(documentModel);` (about line 318), keep `analyticDiagnostics = result.diagnostics`;
   - in `renderFeatureTree()`, get the states from `featureStatus({ features, values: currentAnalytic, diagnostics: analyticDiagnostics, failed: kernelFailures, stale: new Set(staleBodies.keys()) })`;
   - clear both where `failedGeometry` is cleared.
3. In `renderFeatureTree()`, each feature becomes `<div class="feature-row" data-feature-row="<id>" data-state="<state>">`, holding in this order:
   - `<span class="feature-state" aria-hidden="true">` with the mark;
   - **the select button exactly as today:** same `data-feature`, text, `aria-pressed`, click and double-click. Add only a `title`: `Built`, `Not built yet`, or `Failed: <reason>`;
   - **for bodies only** (ids in `visibleBodies(plan, showInputs.checked)`): a **checkbox, not a button**, because existing tests count `#features button`: `<input type="checkbox" class="feature-eye" data-eye="<id>" aria-label="Show <id> in the 3-D view">`, ticked while the body is shown.

   Leave line 236 (`tree.querySelectorAll('button')`) alone: it never touches the checkboxes.
4. Keep the list current:
   - call `renderFeatureTree()` at the end of the kernel result handler, after `markWrcGeometry();` (about line 128), so kernel failures show;
   - in the `showInputs` change handler (about line 449), call `renderFeatureTree()` after `renderBodies()`.
5. In `viewport.js`:
   - add `setHidden(ids)`: keep a Set; set `entry.mesh.visible = !hidden.has(id)` for every entry, apply it again at the end of `sync`, then `render()`;
   - write the sorted hidden ids, comma-joined, to `host.dataset.hidden` (empty string when none), for the tests;
   - **picking:** a hidden body must not be clickable. Change `visibleHit` (about line 87) to also require `shown(hit.object)`, with `const shown = (o) => { for (let x = o; x && x !== group; x = x.parent) if (!x.visible) return false; return true; };`;
   - **fit:** box only the visible entries: `const box = new THREE.Box3(); for (const e of entries.values()) if (e.mesh.visible) box.expandByObject(e.mesh); if (box.isEmpty()) box.setFromObject(group);`.
6. In `panel.js`, keep `hiddenBodies` (a Set; view state only, never in the document or history).
   - A checkbox change adds or removes its id and calls `viewport.setHidden(hiddenBodies)`.
   - Right after `#feature-count` (outside `#features`), add `<div class="feature-view-actions" role="group" aria-label="Body visibility">` holding `<button id="isolate-selected" type="button">Isolate selected</button>` and `<button id="show-all-bodies" type="button">Show all</button>`.
     - Isolate hides every id in `visibleBodies(plan, showInputs.checked)` except the selection. If the selection is not one of them, the status says `Select a body to isolate.`
     - Show all clears the set.
   - Clear the set when the model is replaced (Open, a sample, New model).
   - **Keys** (on `document`), only when `event.target` is not an `input`, `select` or `textarea`, and Ctrl, Alt and Meta are up:
     - `h` hides the selected body;
     - `i` isolates it;
     - `H` (Shift+H) shows all.
   - Add `<p class="model-help">Show and hide change only the 3-D view. Saving, exports, meshing and results always use the whole model.</p>`.
7. In `modeller.css`:
   - `.feature-row { display:flex; gap:4px; align-items:center }` and `.feature-row > button[data-feature] { flex:1 }`;
   - `.feature-eye, .feature-state { flex:none }` and `.feature-state { width:1.2em; text-align:center }`;
   - the mark is `var(--ui-accent)` when built and `var(--ui-warn)` when failed;
   - a failed row's select button gets `border-color: var(--ui-warn)`.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP1-AC1 | The status rules apply in order: kernel failure, evaluator diagnostic, built, waiting; a failed body drawn from the last good build says so | check: one feature per rule, and one both failed and stale | move rule 3 (built) before rule 1 |
| MP1-AC2 | Every row shows its state, and the select button's accessible name is unchanged | e2e: nozzle sample → 14 rows with `data-state="built"`; `getByRole('button', { name: 'pipe — Sweep section along path' })` still found. Open the nozzle sample's features with `nozzle-section` thickness 30 (§5.5; the annulus refuses it) → that row is `failed` with the title `Failed: Thickness must be less than outer radius`, and the 6 rows built from it are `failed` with `Dependency unavailable` | — |
| MP1-AC3 | Show, hide and isolate change only the view | e2e: select `nozzle-attachment`, Isolate → `#canvas` `data-hidden="nozzle-opened-host"`, the WRC row's `data-stress` is unchanged, and a Save model download has the same `revision` as before; Show all → `data-hidden=""`; the keys do the same | — |
| MP1-AC4 | One button per feature stays in the list, and a hidden body can't be clicked | e2e: nozzle sample → `#features button` count 14 and `#features input[type=checkbox]` count 2; select `pipe-path`, hide `nozzle-opened-host`, click the centre of `#canvas` → `[data-feature="nozzle-opened-host"]` is not `aria-pressed="true"` | — |

---

### MP2. 3-D view: edges, X-ray, colours, axes, zoom to selection, save image

**ROI:** HIGH · **Effort:** LOW-MEDIUM · **Depends on:** MP1

**Why:** today every body is the same flat blue, with no edges and no axes. That is the single biggest
"not professional" impression, and it is cheap to fix.

**Allow:**
- `src/app/modeller/view-style.js` (new, pure)
- `src/app/modeller/viewport.js`
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-view-style-*.mjs`
- `e2e/lafea-modeller-view-style.spec.js`

**Checks:** `scripts/lafea-modeller-view-style-check.mjs`
**E2E:** `e2e/lafea-modeller-view-style.spec.js`

**Build:**
1. In `view-style.js`:
   - `export const BODY_COLOURS = Object.freeze([0x7baac9, 0x9ccc8a, 0xd8b26e, 0xb59ad6, 0x6fc3b8, 0xd98c8c, 0xa9b4c2, 0xc9c27b])`. The first is today's colour, so a one-body model looks the same.
   - `export function bodyColours(featureIds, drawnIds)` returns a Map id → colour: sort `drawnIds` by their position in `featureIds` (ids not there go last, by name), then give the i-th `BODY_COLOURS[i % 8]`.
   - `export const EDGE_ANGLE_DEG = 20`.
   - `export function snapshotName(revision)` returns `` `local-stress-model-r${revision}.png` ``.
2. In `viewport.js`:
   - **Colours:**
     - `sync(values, segments, featureIds = [])`. After the loop that makes meshes, set `entry.colour` for every entry from `bodyColours(featureIds, [...entries.keys()])` and paint it on each mesh's material (`material[0]` when the material is an array). Never repaint stale bodies (`entry.value.stale`) or the face highlight (`material[1]`);
     - in `select()`, replace `0x7baac9` with `entry.colour ?? 0x7baac9`, so a selection keeps the palette;
     - in `panel.js`, pass `history.current().features.map((f) => f.id)` as the third argument of `viewport?.sync(` (about line 117).
   - **Edges:** keep them out of `group`, so picking and `fit()` never see them.
     - Next to `draftGroup`, make `const edgeLines = new THREE.Group(); scene.add(edgeLines);`.
     - When a body that is not stale is made, make `entry.edges = new THREE.Group()`, add one `new THREE.LineSegments(new THREE.EdgesGeometry(geometry, EDGE_ANGLE_DEG), new THREE.LineBasicMaterial({ color: 0x0b1520 }))` per mesh geometry, and add `entry.edges` to `edgeLines`.
     - In `dispose(entry)`, remove `entry.edges` from `edgeLines` and dispose its geometries and materials.
     - `entry.edges.visible = edgesOn && entry.mesh.visible`. Set it again in `setHidden` (MP1) and in the new `edges(on)`.
     - Write the number of visible `entry.edges` to `host.dataset.edgeLines`.
   - **X-ray:** add `xray(on)`.
     - Every body material that is not stale (`material[0]` of arrays) gets `transparent = on`, `opacity = on ? 0.35 : 1`, `depthWrite = !on`, `needsUpdate = true`.
     - Write `host.dataset.xray = on ? 'on' : 'off'`.
     - Apply the current setting to new bodies in `sync`.
   - **Axes:**
     - make a second scene with `new THREE.AxesHelper(1)` and an `OrthographicCamera(-1.2, 1.2, 1.2, -1.2, 0.1, 10)`;
     - change `render` into a function that, after `renderer.render(scene, camera)`, draws the axes in the bottom-left corner:
       ```js
       const saved = renderer.getViewport(new THREE.Vector4()), planes = renderer.clippingPlanes;
       renderer.clippingPlanes = []; renderer.autoClear = false; renderer.clearDepth();
       renderer.setScissorTest(true); renderer.setScissor(8, 8, 72, 72); renderer.setViewport(8, 8, 72, 72);
       axesCamera.position.set(0, 0, 3).applyQuaternion(camera.quaternion); axesCamera.quaternion.copy(camera.quaternion);
       renderer.render(axesScene, axesCamera);
       renderer.setScissorTest(false); renderer.setViewport(saved); renderer.autoClear = true; renderer.clippingPlanes = planes;
       ```
     - In `modeller.html`, add `<div class="model-axes-legend" aria-hidden="true">X red · Y green · Z blue</div>` inside `#canvas`.
   - **Zoom to selection:**
     - `fit(ids)`: with ids, box only those entries (`box.expandByObject(entry.mesh)`); without, as MP1 left it (the visible bodies);
     - write the radius of the fitted box (`size.length() / 2`, rounded) to `host.dataset.viewRadius`.
   - **Image:** add `snapshot()`: `render(); return new Promise((resolve) => renderer.domElement.toBlob(resolve, 'image/png'));`. If the image comes out blank in the e2e, create the renderer with `preserveDrawingBuffer: true`.
3. In `modeller.html`, inside `section#canvas`, add the 3-D view's own toolbar. It is the only place for new view buttons, since the view strip is full.
   ```html
   <div class="model-viewtools" role="toolbar" aria-label="3-D view tools">
     <button id="view-edges" type="button" aria-pressed="true">Edges</button>
     <button id="view-xray" type="button" aria-pressed="false">X-ray</button>
     <button id="view-zoom-selection" type="button">Zoom to selection</button>
     <button id="view-snapshot" type="button">Save image</button>
   </div>
   ```
4. In `panel.js`:
   - wire the four buttons;
   - Zoom to selection: if the selection is not a drawn body, the status says `Select a body to zoom to.`;
   - `f` (same key rule as MP1) does Zoom to selection;
   - Save image downloads `snapshotName(history.current().revision)`.
5. In `modeller.css`:
   - `.model-viewtools { position:absolute; top:6px; right:6px; z-index:2; display:flex; gap:4px }`;
   - `.model-viewtools button { padding:2px 7px; font-size:12px }`;
   - `.model-viewtools button[aria-pressed="true"] { border-color: var(--ui-accent) }`;
   - `.model-axes-legend { position:absolute; left:84px; bottom:8px; font-size:11px; color: var(--ui-muted); pointer-events:none }`.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP2-AC1 | Eight distinct body colours, the first equal to the old 0x7baac9; bodies coloured in document order, and a selection keeps them | check: `bodyColours(['a', 'b', 'c'], ['c', 'a'])` gives `a` 0x7baac9 and `c` 0x9ccc8a | give every body `BODY_COLOURS[0]` |
| MP2-AC2 | Edges are on by default and can be turned off and on | e2e: nozzle sample → `#canvas` `data-edge-lines` > 0; Edges → `"0"`; Edges → > 0 | — |
| MP2-AC3 | X-ray switches on and off | e2e: `data-xray` goes `on`, then `off` | — |
| MP2-AC4 | Zoom to selection frames the selected body | e2e: Fit → read `data-view-radius`; select `nozzle-attachment`, Zoom to selection → a smaller radius | — |
| MP2-AC5 | Save image downloads a PNG named for the revision | check: `snapshotName(3) === 'local-stress-model-r3.png'`; e2e: the download name, the 8-byte PNG signature, size > 5000 bytes | drop the revision from `snapshotName` |

---

### MP3. New from template

**ROI:** HIGH · **Effort:** MEDIUM · **Depends on:** —

**Why:** this is the fastest route to a correct model. Today a nozzle needs a host built first, a recipe, a prefix
and a negative start offset. A template asks for engineering inputs only.

**Allow:**
- `src/app/modeller/templates.js` (new, pure)
- `src/app/modeller/template-dialog.js` (new)
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-templates-*.mjs`
- `e2e/lafea-modeller-templates.spec.js`

**Checks:** `scripts/lafea-modeller-templates-check.mjs`
**E2E:** `e2e/lafea-modeller-templates.spec.js`

**Build:**
1. In `templates.js`, export `TEMPLATES`, a frozen list of four. Each is `{ id, title, host, recipe, fields }`, and each field is `{ name, label, unit, default, choices? }`.

   | id | title | host | recipe |
   |---|---|---|---|
   | `nozzle-on-pipe` | Nozzle on a straight pipe | pipe | `cylinder-nozzle` |
   | `trunnion-on-pipe` | Trunnion on a straight pipe | pipe | `pipe-trunnion` |
   | `trunnion-on-elbow` | Trunnion on an elbow (extrados) | elbow | `elbow-trunnion` |
   | `nozzle-on-sphere` | Nozzle on a sphere | sphere | `sphere-nozzle` |

   Fields and defaults. The defaults are the samples' values: trunnion values for trunnions, nozzle values for nozzles.
   - **Shell:**
     - `hostOutsideDiameter` "Shell outside diameter" mm 220 (sphere: 1000);
     - `hostThickness` "Shell wall thickness" mm 20;
     - pipe only: `hostLength` "Shell length" mm 300;
     - elbow only: `bendRadius` "Bend radius (to the pipe centre line)" mm 330 and `bendAngle` "Bend angle" degrees 90.
   - **Attachment:**
     - `attachmentOutsideDiameter` mm (nozzle 60, trunnion 50);
     - `attachmentThickness` mm, for nozzles and hollow trunnions (nozzle 5, trunnion 5);
     - `projection` "Projection outside the shell" mm (nozzle 75, trunnion 60);
     - trunnions only: `construction` choices `solid`, `hollow` (default `solid`).
   - **Pad** (`nozzle-on-pipe` only): `pad` choices `no`, `yes` (default `no`); `padOutsideDiameter` mm 120; `padThickness` mm 10.
   - **Position:**
     - `station` "Position along the shell (0–1)" 0.5;
     - `azimuth` "Angle around the shell (degrees, 0 = +X)" 0. Pipe only; the elbow trunnion is always 0 (the extrados).
   - **Weld:** `weldType` choices `groove`, `fillet` (nozzle `groove`, trunnion `fillet`); `weldSize` mm (nozzle 5, trunnion 6).
   - **Loads:**
     - fields `Fx`, `Fy`, `Fz` in N and `Mx`, `My`, `Mz` in N·mm;
     - nozzle defaults: 500, −400, 3000, −150000, −250000, −80000;
     - trunnion defaults: 1000, −800, 5000, −200000, −300000, −100000.
   - **Design pressure:** `designPressure` MPa (nozzle 1, trunnion 0).
   - **Name:** `prefix` text (nozzle `nozzle`, trunnion `trunnion`).
2. Export `templateFeatures(id, inputs)`, which returns a feature list built in this order:
   1. **The host:**
      - pipe: `pipe-section` annulus `{ outerRadius: Do/2, thickness: T }`, `pipe-path` line-path `{ length: L }`, `pipe` sweep-annulus inputs `['pipe-section', 'pipe-path']`;
      - elbow: `elbow-section`, `elbow-path` arc-path `{ radius: bendRadius, angle: bendAngle }`, `elbow`;
      - sphere: `sphere` sphere-shell `{ outerRadius: Do/2, thickness: T }`.
   2. **The recipe**, from `buildAssembly(spec, hostFeatures, values)`:
      - **`values`:** a small Map that tells the recipe the host family, exactly as `samples.js` does (about line 48):
        - pipe: `new Map([['pipe', { kind: 'annular-sweep', path: { kind: 'line-path' } }]])`;
        - elbow: `new Map([['elbow', { kind: 'annular-sweep', path: { kind: 'arc-path' } }]])`;
        - sphere: `new Map([['sphere', { kind: 'sphere-shell' }]])`.
      - **`spec`:**
        - `{ kind, host: hostId, prefix, station, azimuth, offset, inclination: 0, roll: 0, radius: do/2, length }`;
        - nozzles also get `thickness: t` and `pad`, plus `padOuterRadius: Dp/2` and `padThickness: tp` when `pad === 'yes'`;
        - trunnions get `section: construction`, plus `thickness: t` when hollow.
      - **The rules:**
        - nozzles: `offset = -(T + 5)`;
        - trunnions: `offset = -T / 2`;
        - `length = projection - offset`.
   3. **The weld:** `<prefix>-weld`, weld-interface, inputs `[recipe.attachment, recipe.host]`, `{ intent: nozzle ? 'penetrating' : 'external', weldType, size: weldSize, tolerance: 0.001 }`.
   4. **The loads:** `<prefix>-load`, local-load, inputs `[<prefix>-weld]`, `{ frame: 'attachment', forceUnit: 'N', momentUnit: 'N·mm', Fx, Fy, Fz, Mx, My, Mz, rx: 0, ry: 0, rz: 0 }`.
   5. **Pipe hosts only:** `<prefix>-wrc`, wrc-screen, inputs `[<prefix>-load]`, `{ designPressure, corrosionAllowance: 0, pressureStressMethod: 'THIN', coordinate: 'LINEAR_GAMMA', thrustBasis: nozzle ? 'excluded' : 'not-applicable', Kn: 1, Kb: 1 }`.
   6. **Order:** host features, then `recipe.features`, then the weld, the load and the screen. The recipe names the attachment `<prefix>-attachment` and a solid trunnion's body `<prefix>-solid`, so the trunnion template's ids differ from the hand-built trunnion sample. That is expected.
   7. **With a pad,** the page's WRC screen uses it. With the default 120 × 10 pad on the default 220 × 20 pipe, the row says *unavailable*: shell + pad γ = 3.5 is below WRC 537's range (5–300), and the pad-edge β = 0.525 is above 0.5. That is the method's limit, not a template fault: leave `wrc-screen.js` alone.
3. Check the inputs before building. Throw `Error` with these exact sentences:
   - `Shell wall thickness must be more than 0 and less than half the shell outside diameter.`
   - `Attachment outside diameter must be less than the shell outside diameter.`
   - `Attachment wall thickness must be more than 0 and less than half the attachment outside diameter.`
   - `Projection outside the shell must be more than 0.`
   - `Position along the shell must be from 0 to 1.`
   - `Pad outside diameter must be more than the attachment outside diameter.`
   - `Bend radius must be more than half the shell outside diameter.`
   - `Enter a number for <label>.` for any number field that is empty or not finite.
4. In `template-dialog.js`, export `mountTemplateDialog(dialog, { onCreate })`. The dialog is `<dialog id="template-dialog" aria-labelledby="template-dialog-h">` at the end of `<main>`, holding:
   - `<h2 id="template-dialog-h">New from template</h2>`;
   - a select `#template-kind` (label "Template");
   - `<div id="template-fields" role="group" aria-label="Template inputs">`, rebuilt when the template changes. Each field is a `<label>` reading "label (unit)", around an input whose `name` is the field name;
   - `<p class="model-help">Replaces the current model, as Open model does. Save first if you need it.</p>`;
   - `<p id="template-message" role="status">`;
   - buttons `#template-create` "Create model" and `#template-cancel` "Cancel".

   On Create:
   - try `templateFeatures(...)`;
   - on an error, show the message and stay open;
   - on success, close and call `onCreate(features, title)`.
5. In `panel.js`, `onCreate` replaces the model exactly as the sample loader does (§5.1), with the status `<title> created from a template`. It also clears MP1's hidden set.
6. In `modeller.html` (the bar has no room: §4 rule 8):
   - wrap the Features card's `<h2>` in `<div class="model-card__head">…</div>` and add `<button id="new-from-template" type="button">New from template…</button>` after the `<h2>`. CSS: `.model-card__head { display:flex; align-items:center; justify-content:space-between; gap:8px }` and `.model-card__head > h2 { margin:0 }`;
   - inside `#canvas`, add `<div id="empty-hint" class="model-empty" hidden><p>Empty model.</p><button id="empty-template" type="button">Start from a template…</button></div>`, centred over the view. `update()` sets `hidden` to `history.current().features.length > 0`;
   - both buttons open the dialog with `showModal()`.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP3-AC1 | The nozzle template with its defaults builds exactly the nozzle sample | check: `createDocument(templateFeatures('nozzle-on-pipe', defaults), 0).features` deepEquals `createDocument(sampleFeatures('nozzle-on-pipe'), 0).features` | change the nozzle offset rule to `-T` |
| MP3-AC2 | The trunnion template (solid) with its defaults gives the trunnion sample's WRC result | check: evaluate as `lafea-modeller-samples-check.mjs` does; location Au, stress 32.082 ± 0.0005 MPa | set `length = projection` (drop the offset) |
| MP3-AC3 | Every template with its defaults evaluates with no diagnostics, and the shell volume matches the hand formula to a relative 1e-9 | check: pipe π(Ro²−Ri²)L; elbow π(Ro²−Ri²)·Rb·θ (θ in radians); sphere 4/3·π(Ro³−Ri³), against `values.get(<host id>).volume` (with the defaults: 3769911.18, 6513938.90 and 60352089.27 mm³) | use the outside diameter as the shell radius |
| MP3-AC4 | Bad inputs are refused with the sentence that names the field | check: T = Do/2; do = Do; station 1.2; pad OD = do; an empty field | remove the shell wall thickness test |
| MP3-AC5 | The dialog replaces the model and the WRC row is calculated | e2e: New from template…, pick Trunnion on a straight pipe, Create → `#feature-count` reads `9 / 9 features`; `[data-wrc-screen="trunnion-wrc"]` has `data-state="calculated"` and `data-stress` 32.082 to 3 decimals; the layout e2e still passes | — |

---

### MP4. Parameter table

**ROI:** HIGH · **Effort:** LOW-MEDIUM · **Depends on:** —

**Why:** every professional parametric tool has one place to see and change every driving value. It is also how a
reviewer checks a model.

**Allow:**
- `src/app/modeller/parameter-table.js` (new)
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-parameter-table-*.mjs`
- `e2e/lafea-modeller-parameter-table.spec.js`

**Checks:** `scripts/lafea-modeller-parameter-table-check.mjs`
**E2E:** `e2e/lafea-modeller-parameter-table.spec.js`

**Build:**
1. In `parameter-table.js`, write these pure functions:
   - **`parameterRows(features, fields, labels)`:**
     - for each feature in order, and each `[name, label, kind]` of `fields[f.op] ?? []` where `kind === undefined` (a plain number field) and `Number.isFinite(f.params[name])`, give `{ id, op, opLabel: labels[f.op] ?? f.op, name, label, unit, value }`;
     - `unit` is the text in the label's last `(…)`, and `label` is the rest, trimmed;
     - for example `pipe-section`, `outerRadius` gives label `Outer radius`, unit `mm`, value 110.
   - **`filterRows(rows, text)`:** a case-insensitive match on id, label or opLabel.
   - **`editChange(document, id, name, text)`:**
     - `text.trim()` empty, or `Number(text)` not finite → `Error('Enter a number for <label>.')`;
     - an unknown feature → `Error('Unknown feature <id>.')`;
     - the same value → `[]` (no step);
     - otherwise `linkedFeatureChanges(document, { ...f, params: { ...f.params, [name]: value } })`, imported from `./assembly-links.js`. The feature form does the same (`panel.js` about line 415): it keeps linked values in step. For example `nozzle-section` thickness 5 → 6 also sets `nozzle-bore-tool` radius 24, and `nozzle-placed` station 0.4 also moves `nozzle-bore-position`.
2. In `parameter-table.js`, also export `mountParameterTable(dialog, { getDocument, applyChanges })`:
   - a filter box labelled "Find parameter";
   - a table with the columns Feature, Parameter, Value and Unit;
   - each value is `<input type="number" step="any" aria-label="<id> · <label> (<unit>)">`.

   On `change`:
   - `applyChanges(editChange(...))` when there is a change;
   - `<p id="parameter-status" role="status">` shows `<id> · <label>: <old> → <new> <unit>`;
   - on an error it shows the message, and the box goes back to the old value.

   `refresh()` rebuilds the rows. `panel.js` calls it from `update()` while the dialog is open.
3. In `modeller.html`:
   - put `<button id="open-parameters" type="button">Parameters…</button>` in the Features card, after `#feature-relations`;
   - put `<dialog id="parameter-dialog" aria-labelledby="parameter-dialog-h">` at the end of `<main>`, with `<h2 id="parameter-dialog-h">Parameters</h2>`, the filter, `<div id="parameter-rows">`, the status and `<button id="parameter-close" type="button">Close</button>`;
   - CSS: `width: min(900px, 92vw); max-height: 80vh`, with the rows scrolling.
4. In `panel.js`, `applyChanges(changes)` runs `action(() => { history.apply(changes); checkpoint(); update('Parameter saved'); })`, as the form's submit handler does (about line 409). One call is one undo step.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP4-AC1 | The table lists every finite plain-number parameter once, in document order, with the label and unit split | check: nozzle sample → 33 rows; the first is `pipe-section` / Outer radius / mm / 110; `nozzle-wrc` / Design pressure / MPa / 1 is there; no row for a choice or text field | drop the `kind === undefined` test |
| MP4-AC2 | An edit is one step that changes that value and the values linked to it; the same value is no step; text that is not a number is refused | check: `nozzle-section` thickness 6 → puts for `nozzle-section` and `nozzle-bore-tool` (radius 24); `nozzle-load` Fz 6000 → one put; `'abc'` refused | remove the finite-number test |
| MP4-AC3 | Editing in the table updates the results, and Undo restores them | e2e: nozzle sample, Parameters, `nozzle-load` Fz 3000 → 6000 → the WRC row's `data-stress` changes; Close; Undo → `data-stress` is the first value again | — |

---

### MP5. Open in WRC calculator

**ROI:** HIGH · **Effort:** LOW · **Depends on:** —

**Why:** the full calculator has the report, the sketch, the stress map and the shell FE (LAFEA). Today a case gets
there by downloading a file and opening it again.

**Allow:**
- `src/app/project/modeller-handoff.js` (new, pure)
- `src/app/main.js` (the receiver only, at most 15 lines)
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `scripts/lafea-modeller-wrc-handoff-*.mjs`
- `e2e/lafea-modeller-wrc-handoff.spec.js`

**Deny (on top of the standard list):** `src/app/project/project-actions.js`, `src/app/project/project-file.js`

**Checks:** `scripts/lafea-modeller-wrc-handoff-check.mjs`
**E2E:** `e2e/lafea-modeller-wrc-handoff.spec.js`

**Build:**
1. In `src/app/project/modeller-handoff.js`, use no DOM: the caller passes `storage`.
   - `export const MODELLER_CASE_KEY = 'lafea-modeller-wrc-case';`
   - `export const MODELLER_CASE_URL = './index.html?from=modeller#EMPIRICAL';`
   - `export function leaveModellerCase(storage, packet)` calls `storage.setItem(MODELLER_CASE_KEY, JSON.stringify(packet))`.
   - `export function takeModellerCase(storage, search)`:
     - when `new URLSearchParams(search).get('from') !== 'modeller'`, return `null` and touch nothing;
     - otherwise read the key, **remove it**, and return `{ packet: JSON.parse(text) }`;
     - with no key, return `{ error: 'No case was waiting from the modeller. It may have been opened already.' }`.
2. In `panel.js`, inside `renderWrcScreens`, next to each `Export WRC case: <id>` button, add `Open in WRC calculator: <id>`. On click:
   - first, before any `await`, open the tab: `const tab = window.open('about:blank', '_blank');`. A browser allows a pop-up only straight from the click. If `tab` is `null`, the row says `Allow pop-ups for this page, or use Export WRC case.` and stops;
   - build the packet exactly as the export does: `const { CASE_SCHEMA } = await import('../wrc/vessel-model.js');` then `modellerWrcCase({ ...plan, sourceRevision: history.current().revision }, CASE_SCHEMA)`;
   - `leaveModellerCase(localStorage, packet)`, then `tab.location.href = new URL(MODELLER_CASE_URL, location.href).href`;
   - on an error, close the tab and show the message in the row, as the export does.
3. In `src/app/main.js`, right after `globalThis.addEventListener?.('hashchange', onHashChange);`:
   ```js
   // The modeller's "Open in WRC calculator" (MP5): open the case it left, once.
   const fromModeller = takeModellerCase(globalThis.localStorage, globalThis.location?.search ?? '');
   if (fromModeller) {
     globalThis.history?.replaceState(null, '', `${globalThis.location.pathname}${globalThis.location.hash}`);
     if (fromModeller.error) globalThis.alert?.(fromModeller.error);
     else if (!globalThis.confirm || globalThis.confirm(OPEN_CONFIRM_TEXT)) {
       project.apply(fromModeller.packet).catch((error) => globalThis.alert?.(`Could not open the modeller case: ${error.message}`));
     }
   }
   ```
   Import `takeModellerCase` from `./project/modeller-handoff.js`, and `OPEN_CONFIRM_TEXT` from `./project/project-actions.js`. That export exists already.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP5-AC1 | The case is taken once: the key is removed when read; without `from=modeller` nothing is read or removed | check with a Map-backed storage | don't remove the key |
| MP5-AC2 | The calculator shows the same governing result as the modeller | e2e: nozzle sample → Open in WRC calculator → take the new tab with `context.waitForEvent('page')` and at once `newPage.on('dialog', (d) => d.accept())` → `.wrc__gov b` is `Al`, and `.wrc__gov strong` is the modeller row's `data-stress` to 2 decimals (`17.70 MPa`) | — |
| MP5-AC3 | Reloading the calculator does not open the case again | e2e: reload the new tab → no confirm; the URL has no `from=modeller` | — |
| MP5-AC4 | The main app's first load grows by at most 1.5 kB | `npm run check:bundle-size` before and after | — |

---

### MP6. Geometry health check

**ROI:** HIGH · **Effort:** MEDIUM · **Depends on:** —

**Why:** the mesher fails, or makes slivers, on invalid solids, split bodies and tiny edges. A check before export
saves a round trip to Gmsh.

**Allow:**
- `src/app/modeller/health-rules.js` (new, pure)
- `src/app/modeller/health-kernel.js` (new)
- `src/app/modeller/health-ui.js` (new)
- `src/app/modeller/brep-kernel.js` (the pass-through only, as in §5.3)
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-health-*.mjs`
- `e2e/lafea-modeller-health.spec.js`

**Checks:** `scripts/lafea-modeller-health-check.mjs`
**E2E:** `e2e/lafea-modeller-health.spec.js`

**Build:**
1. In `health-rules.js`, write pure functions:
   - **`healthSettings(meshSizeText)`:**
     - when the text is a positive number s: `{ minEdgeMm: s / 2, minFaceMm2: (s / 2) ** 2 }`;
     - otherwise `{ minEdgeMm: 0.5, minFaceMm2: 0.25 }`.
   - **`classifyHealth(m, settings)`:**
     - `m` is `{ valid, solids, faces, edges, minEdgeMm, minFaceMm2, shortEdges, smallFaces }`;
     - returns `{ state, reasons }`;
     - `invalid` when `!m.valid` (`'Not a valid solid: the OpenCascade check failed.'`) or `m.solids !== 1` (`'<n> separate solids in one body.'`);
     - otherwise `warning` when `shortEdges > 0` (`'<n> edges shorter than <minEdgeMm> mm (shortest <m.minEdgeMm to 3 decimals> mm): the mesher will need tiny elements here.'`) or `smallFaces > 0` (`'<n> faces smaller than <minFaceMm2> mm².'`);
     - otherwise `ok`, with reasons `[]`.
2. In `health-kernel.js`, export `inspectHealth(request, current)`, with `request` = `{ id, bodyIds, minEdgeMm, minFaceMm2 }`. For each body id:
   - get `shape = current.get(id)?.shape`; if there is none, give `state: 'unavailable'`;
   - **valid:** `const oc = getOC(); const a = new oc.BRepCheck_Analyzer(shape.wrapped, true, false); try { valid = a.IsValid_2(); } finally { a.delete(); }`;
   - **counts:** count solids, faces and edges with `new oc.TopExp_Explorer_2(shape.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE)` (and `TopAbs_FACE`, `TopAbs_EDGE`), looping `More()` and `Next()`, then `delete()`;
   - **sizes:** take edge lengths with `measureLength(edge)` over `shape.edges`, and face areas with `measureArea(face)` over `shape.faces` (both from `replicad`). Delete each edge and face object after use. Record the minimum and how many are below the thresholds;
   - return `{ id: request.id, results: [{ id, ...measures }], settings }`.
3. In `brep-kernel.js` and `panel.js`, do the pass-through of §5.3 with the name `health`.
4. In `health-ui.js`, export `mountHealth(root, { getBodyIds, getMeshSizeText, submit, select })`. It has `accept(result)`, `invalidate()` and `current()`, the last returning `{ revision, results }` (MP8 reads it).
5. In `modeller.html`, add this Results item:
   ```html
   <div class="model-results__item" id="health-item"><h3>Geometry health</h3>
     <button id="check-geometry" type="button">Check geometry</button><div id="health-results" role="status"></div></div>
   ```
   - Each body is `<p data-health-body="<id>" data-state="ok|warning|invalid|unavailable">` with the reasons and a "Show" button that calls `select(id)`.
   - After an edit (a new revision), every row gets `data-state="stale"` and starts with `Out of date: `.
   - The bodies are `visibleBodies(plan, false)` (§5.1).

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP6-AC1 | The rules: not valid or not one solid is invalid; short edges or small faces are a warning; otherwise ok | check with made-up measures | treat 2 solids as ok |
| MP6-AC2 | The thresholds follow the requested mesh size | check: `healthSettings('4')` → 2 mm and 4 mm²; `''` → 0.5 mm and 0.25 mm² | ignore the mesh size |
| MP6-AC3 | Real bodies are checked: the nozzle sample's are ok; a 0.2 mm plate warns | e2e, with `#prepare-size` empty (its default, so the limits are 0.5 mm and 0.25 mm²): nozzle sample → Check geometry → both final bodies `ok` (if not, stop and report the measures: §4 rule 16); open a model holding only `{ id: 'plate', op: 'solid-box', params: { x: 100, y: 50, z: 0.2 }, inputs: [] }` → `warning` containing `shorter than 0.5 mm` | — |
| MP6-AC4 | Results go stale after an edit, and the check changes no geometry or result | e2e: after Check, edit any value → rows `stale`; the WRC `data-stress` is the same before and after a check | — |

---

### MP7. Supports and pressure on regions (intent for the mesher)

**ROI:** HIGH · **Effort:** MEDIUM · **Depends on:** —

**Why:** the mesher has to give names to the faces where supports and pressure act, so they must be defined on the
model. The engineering regions already map faces; this card adds what acts on them.

**Allow:**
- `src/app/modeller/solver-intent.js` (new, pure)
- `src/app/modeller/analytic-operations.js` (two registry entries and the import)
- `src/app/modeller/operation-fields.js`
- `src/app/modeller/engineering-ownership.js`
- `scripts/lafea-modeller-solver-intent-*.mjs`
- `e2e/lafea-modeller-solver-intent.spec.js`

**Checks:** `scripts/lafea-modeller-solver-intent-check.mjs`
**E2E:** `e2e/lafea-modeller-solver-intent.spec.js`

**Build:**
1. In `solver-intent.js`:
   - **`boundaryConditionOperation(p, inputs)`:**
     - `inputs[0]?.kind` must be `engineering-region` or `box-face-region`; otherwise `Error('Select an engineering region for the support.')`;
     - `p.type` must be one of `fixed`, `slide-on-face`, `free`; otherwise `Error('Choose a support type.')`;
     - returns `{ kind: 'boundary-condition', type: p.type }`.
   - **`pressureLoadOperation(p, inputs)`:**
     - the input must be an `engineering-region`; otherwise `Error('Select an engineering region for the pressure.')`;
     - `p.pressure` must be finite and ≥ 0; otherwise `Error('Enter a pressure of 0 MPa or more.')`;
     - returns `{ kind: 'pressure-load', pressureMPa: p.pressure }`.
   - **`SUPPORT_MEANING`:**
     - `fixed`: `'No movement in any direction.'`;
     - `slide-on-face`: `'No movement through the face; free to slide along it (symmetry or roller).'`;
     - `free`: `'Recorded only; no restraint.'`.
2. Register `boundary-condition` and `pressure-load` (§5.2):
   - labels `Support (boundary condition)` and `Pressure on a region`;
   - fields `[['type', 'Support type', ['fixed', 'slide-on-face', 'free']]]` and `[['pressure', 'Pressure (MPa)']]`;
   - inputs `[['Supported region', ['engineering-region', 'box-face-region']]]` and `[['Loaded region', ['engineering-region']]]`.
3. In `engineeringSnapshot` (`engineering-ownership.js`):
   - collect `boundaryConditions: [{ id, region: f.inputs[0], type, meaning }]` and `pressureLoads: [{ id, region: f.inputs[0], pressureMPa, direction: 'normal to the face, pushing into the solid' }]`;
   - add each key **only when its list is not empty**, so the snapshot of a model without them stays byte-identical;
   - when either is present, add the limitation `'Supports and pressures are recorded for the downstream mesher and solver; the modeller does not apply them.'`.
4. Change nothing in the WRC path. These operations are not inputs to `wrc-screen`.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP7-AC1 | Each operation refuses wrong inputs with its sentence | check: wrong region kind, unknown type, pressure −1, a pressure that is not a number | accept a negative pressure |
| MP7-AC2 | The snapshot records supports and pressures by region, and is unchanged for a model without them | check: the nozzle sample's snapshot has neither key; with a region, a support and a pressure added, the records match | always add the two keys (even when empty) |
| MP7-AC3 | They reach the exported engineering model, and the WRC result is untouched | e2e: nozzle sample; add `pipe-start` (engineering region: pipe, `start`, 0.001; Target body `nozzle-opened-host`, Native root `pipe`), `pipe-fixed` (support, `fixed`, on `pipe-start`), `pipe-inner` (pipe, `inner`) and `pipe-pressure` (1 MPa on `pipe-inner`); Export engineering model → `boundaryConditions[0]` is `{ id: 'pipe-fixed', region: 'pipe-start', type: 'fixed', … }` and `pressureLoads[0].pressureMPa` is 1; `data-stress` is unchanged | — |

---

### MP8. Mesh readiness and suggested mesh sizes

**ROI:** HIGH · **Effort:** MEDIUM · **Depends on:** MP6, MP7

**Why:** the mesh preparation tools need about 12 expert values, with no guidance. This card says when the model
is ready, suggests starting sizes and shows why, and gives the exact command for the mesher.

**Allow:**
- `src/app/modeller/mesh-readiness.js` (new, pure)
- `src/app/modeller/mesh-readiness-ui.js` (new)
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-mesh-readiness-*.mjs`
- `e2e/lafea-modeller-mesh-readiness.spec.js`

**Checks:** `scripts/lafea-modeller-mesh-readiness-check.mjs`
**E2E:** `e2e/lafea-modeller-mesh-readiness.spec.js`

**Build:**
1. In `mesh-readiness.js`, export `meshSizeSuggestion(input)`, where `input` is a ready WRC plan's `input` (§5.1). The rules are starting values for a convergence study, not a proof:
   - **Sizes:**
     - `T = shellThickness`;
     - `Rm = shellOutsideDiameter / 2 − T / 2`;
     - `t = attachmentThickness`, but `T` when `trunnionConstruction === 'SOLID'`;
     - `s = √(Rm·T)`.
   - **Junction size:** `localMm = max(0.1, floor10(min(T, t) / 3))`, where `floor10` rounds down to 0.1 mm. Reason: *three linear elements through the thinner wall.*
   - **Influence distance:** `influenceMm = round(2.5·s)`. Reason: *at 2.5·√(R·T) from the junction, a shell's local bending has fallen to about 4 % (e^(−1.285 × 2.5)).*
   - **Far-field size:** `globalMm = max(localMm, floorHalf(min(T, s / 4)))`, where `floorHalf` rounds down to 0.5 mm. Reason: *about four elements over √(R·T).*
   - **Sweeps:**
     - `globalSweepMm = [2·globalMm, globalMm, globalMm / 2]`;
     - `localSweepMm = [2·localMm, localMm, localMm / 2]`, rounded to 0.01.
   - For the nozzle sample (Rm 100, T 20, t 5): `localMm 1.6`, `influenceMm 112`, `globalMm 11`, `globalSweepMm [22, 11, 5.5]`, `localSweepMm [3.2, 1.6, 0.8]`.
2. Export `readinessChecklist({ failedIds, health, revision, finalBodyIds, snapshot, meshSizeText })`. It returns these items in this order, each `{ id, state: 'ok'|'warning'|'missing', text, target }`:
   1. **`geometry`:** ok when `failedIds` is empty; else missing, `'<n> features failed: <ids>.'`, target the first id.
   2. **`health`:**
      - missing (`'Run Check geometry.'`) when there is no result, or it is for another revision;
      - warning when any body warns;
      - missing when any is invalid;
      - else ok.
   3. **`materials`:** warning listing the final bodies that no `snapshot.assignments[].target` names; else ok.
   4. **`regions`:** warning when any `snapshot.regionOwnership[].state` is not `'mapped'`; else ok.
   5. **`supports`:** ok when `snapshot.boundaryConditions?.length`; else missing, `'Add at least one support (Support (boundary condition)).'`.
   6. **`loads`:** ok when `snapshot.loadReferences.length` or `snapshot.pressureLoads?.length`; else warning.
   7. **`mesh-size`:** ok when `meshSizeText` is a positive number; else missing, `'Set a mesh size (Suggest sizes fills it).'`, target `prepare-size`.

   `ready` is true when no item is missing.
3. Export `mesherCommand(globalSweepMm)`. It returns `python tools/lafea-mesh/native_solid_mesh.py local-stress-mesh-preparation.json --output mesh-output --sizes <a> <b> <c> --distance-tolerance-mm 0.001 --measure-relative-tolerance 0.0001`, with numbers printed without trailing zeros (`22 11 5.5`).
4. In `modeller.html`, add the Results item `<div class="model-results__item" id="readiness-item"><h3>Mesh readiness</h3>…</div>`. It holds:
   - the list `<ul id="readiness-list">`, each item `<li data-readiness="<id>" data-state="…">` with a "Go" button. A feature target calls `select(id)`; a control target opens `details#mesh-preparation` and focuses the control;
   - a headline `<p id="readiness-headline" role="status">`: `Ready to mesh` or `Not ready: <n> missing`;
   - a button `#suggest-sizes` "Suggest sizes" and `<p id="size-suggestion">` with the numbers and the three reasons;
   - `<code id="mesher-command">` and a button `#copy-mesher-command` "Copy mesher command" (`navigator.clipboard.writeText`).
5. In `mesh-readiness-ui.js`:
   - **Suggest sizes:**
     - uses the first ready WRC plan;
     - with none, it shows `No straight-pipe junction with a WRC screen: enter sizes yourself.`;
     - writes `globalMm` to `#prepare-size`, `localMm` to `#prepare-local-size` and `influenceMm` to `#prepare-local-distance`, firing `input` on each;
     - leaves `#prepare-local-region` to the user;
     - shows the junction sweep too: `For a junction study, export once per local size: 3.2, 1.6, 0.8 mm.`
   - **Recompute** the checklist on every `update()`, on every health result, and on `input` in `#prepare-size`.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP8-AC1 | The suggested sizes follow the stated formulas | check: the nozzle sample's plan input → 1.6, 112, 11, [22, 11, 5.5], [3.2, 1.6, 0.8]; a solid trunnion uses T | use the outside radius instead of the mean radius (2.5·√(110·20) = 117) |
| MP8-AC2 | The checklist items, order and states, and `ready` only when nothing is missing | check: the sample without supports or a size → `supports` and `mesh-size` missing; with both, and a current ok health result → ready | treat no supports as ok |
| MP8-AC3 | The mesher command is exact | check: `mesherCommand([22, 11, 5.5])` equals the README's form with `--sizes 22 11 5.5` | print `22.0` |
| MP8-AC4 | In the page, from not ready to ready | e2e: nozzle sample → headline `Not ready`; Suggest sizes → `#prepare-size` 11, `#prepare-local-size` 1.6, `#prepare-local-distance` 112; add MP7's region and support; Check geometry → headline `Ready to mesh`; `#mesher-command` contains `--sizes 22 11 5.5` | — |

---

### MP9. The prototype gate

**ROI:** HIGH · **Effort:** LOW-MEDIUM · **Depends on:** MP1, MP2, MP3, MP4, MP5, MP6, MP7, MP8

**Why:** one test that proves the six journeys of §2 together. When it passes, the modeller is a prototype.

**Allow:**
- `e2e/lafea-modeller-prototype.spec.js`

**Checks:** none
**E2E:** `e2e/lafea-modeller-prototype.spec.js`

**Build:** one test at 1400×900, `test.setTimeout(300000)`, in this order. After each step, assert that
`document.documentElement.scrollHeight <= 901`.
1. **J1:** New from template → Nozzle on a straight pipe, defaults → `[data-wrc-screen="nozzle-wrc"]` calculated; note its `data-stress` (S0).
2. **J2:** Parameters → `nozzle-load` Fz 3000 → 6000 → `data-stress` ≠ S0; Close; Undo → S0.
3. **J3:** select `nozzle-attachment`; Isolate → `data-hidden` is `nozzle-opened-host`; Zoom to selection; X-ray on and off; Show all; Save image downloads a PNG.
4. **J4:** Open in WRC calculator → the new tab shows `.wrc__gov b` `Al` and `.wrc__gov strong` S0 to 2 decimals; close the tab.
5. **J5:**
   - add the MP7 region, support, inner region and 1 MPa pressure;
   - Suggest sizes; Check geometry → headline `Ready to mesh`;
   - open `details#mesh-preparation`; set `#prepare-format` to `packet` (STEP + engineering JSON package), `#prepare-scope` to `visible` (Final visible bodies) and `#prepare-idealization` to `solid` (Solid domain); click Prepare and export native geometry → the download `local-stress-mesh-preparation.json` parses;
   - check: `schema` is `local-stress-mesh-preparation/1`, `meshSizeMm` is 11, `engineering.boundaryConditions.length` is 1, `engineering.pressureLoads.length` is 1, and every `bodies[].state` is `exported`.
6. **J6:** Save model → open the downloaded file with Open model → the feature list (ids, ops, params, inputs) deepEquals the saved one.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP9-AC1 | J1–J6 pass in one browser session without page scroll | the e2e above | — |
| MP9-AC2 | The gate runs in CI | CI's e2e line picks it up (its name starts `lafea-modeller`) | — |

When it passes:
- add a HANDOVER note (§3.3zl): "Prototype gate MP9 passed";
- tick the six journeys in this file's §2.

---

### MP10. Results table and CSV

**ROI:** MEDIUM · **Effort:** LOW-MEDIUM · **Depends on:** —

**Why:** the WRC rows are long sentences (UI audit item 7). A table makes them easy to compare and copy.

**Allow:**
- `src/app/modeller/wrc-results-table.js` (new, pure)
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-wrc-results-*.mjs`
- `e2e/lafea-modeller-wrc-results.spec.js`

**Checks:** `scripts/lafea-modeller-wrc-results-check.mjs`
**E2E:** `e2e/lafea-modeller-wrc-results.spec.js`

**Build:**
1. In `wrc-results-table.js`, export `wrcResultRows(entries, failedIds)`, where `entries` = `screenStore.entries` (Map id → `{ plan, result }`) and `failedIds` = the screen ids whose row has `data-geometry="failed"`.
   - It gives rows `{ screen, attachment, method, point, stressMPa, state }`:
     - `method` = `result.tier`;
     - `point` = `result.governing.location`;
     - `stressMPa` = `result.governing.stressIntensity.toFixed(3)`;
     - `state` = `calculated`, or `unavailable: ` + `result.reasons.map((r) => r.text).join('; ')`, or `geometry failed` when `failedIds` has the screen.
   - Sort by screen id.
2. Export `wrcResultsCsv(rows)`: the header `screen,attachment,method,point,stress_mpa,state`, then one line per row. Quote a field that has a comma or a quote, doubling any quote inside.
3. In `modeller.html`, at the top of the first Results item, add `<table id="wrc-results-table">` (with a header row) and `<button id="wrc-results-csv" type="button">Download CSV</button>`.
   - The file is `local-stress-wrc-results-r<revision>.csv`.
   - **Keep the existing `[data-wrc-screen]` rows** under the table, unchanged; the tests use them.
4. In `panel.js`, rebuild the table at the end of `markWrcGeometry()`. It runs after every screen calculation and every kernel result.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP10-AC1 | The rows and the CSV carry the calculator's numbers to 3 decimals | check with made-up entries, including a comma in a reason | round to 2 decimals |
| MP10-AC2 | The table shows the nozzle sample's result, and the CSV matches it | e2e: a row `nozzle-wrc`, Al, 17.702; the CSV download has the same line | — |

---

### MP11. Measure

**ROI:** MEDIUM · **Effort:** LOW-MEDIUM · **Depends on:** MP2

**Why:** reading a length or a clearance off the model is a basic CAD expectation. This is not card K17, which measures on the WRC drawing.

**Allow:**
- `src/app/modeller/point-measure.js` (new, pure)
- `src/app/modeller/viewport.js`
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-point-measure-*.mjs`
- `e2e/lafea-modeller-point-measure.spec.js`

**Checks:** `scripts/lafea-modeller-point-measure-check.mjs`
**E2E:** `e2e/lafea-modeller-point-measure.spec.js`

**Build:**
1. In `point-measure.js`, export `measureText(a, b)`, for points `{ x, y, z }` in mm. It returns `Distance <d> mm (ΔX <dx>, ΔY <dy>, ΔZ <dz> mm), measured on the displayed facets.`, every number to 3 decimals, with `d = Math.hypot(dx, dy, dz)`.
2. In `viewport.js`:
   - add `measureMode(on, onPoint)`. While it is on, a click on the canvas calls `onPoint({ x, y, z })` at the first hit on a **visible** body (THREE.Raycaster, with MP1's `shown` filter: three.js does not skip hidden objects), or `onPoint(null)`, and does **not** call `onSelect`;
   - add `showMeasure(a, b)`: two small spheres (radius = 0.005 × the fitted radius) and a line between them. `showMeasure(null, null)` clears them.
3. Add `<button id="view-measure" type="button" aria-pressed="false">Measure</button>` to `.model-viewtools`, and `<p id="measure-readout" role="status">` in `#canvas`, bottom right.
   - The first click sets A, the second sets B and shows `measureText`, and the third starts again.
   - Esc, or the button again, ends the mode and clears.
4. Help text: `The distance is measured on the displayed facets; their accuracy is the kernel mesh tolerance in Settings.`

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP11-AC1 | The text and the arithmetic | check: (0,0,0) to (3,4,12) → `Distance 13.000 mm (ΔX 3.000, ΔY 4.000, ΔZ 12.000 mm)…` | leave ΔZ out of the distance |
| MP11-AC2 | Two clicks on the model give a reading, and clicks in measure mode don't select | e2e: nozzle sample, Measure, click two points on the pipe → the readout matches `Distance [0-9.]+ mm`, and the selection is unchanged | — |

---

### MP12. Materials

**ROI:** MEDIUM · **Effort:** MEDIUM · **Depends on:** —

**Why:** E and ν are typed in three places today: physical shell, legacy FE and the shell assembly. A material
typed once, and carried in the packet, avoids mismatches.

**Allow:**
- `src/app/modeller/materials.js` (new, pure)
- `src/app/modeller/analytic-operations.js`
- `src/app/modeller/operation-fields.js`
- `src/app/modeller/engineering-ownership.js`
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `scripts/lafea-modeller-materials-*.mjs`
- `e2e/lafea-modeller-materials.spec.js`

**Checks:** `scripts/lafea-modeller-materials-check.mjs`
**E2E:** `e2e/lafea-modeller-materials.spec.js`

**Build:**
1. Add the operation `material` (§5.2), with no inputs and the label `Material properties`. Its fields:
   - `name` "Material name" (text);
   - `elasticModulus` "Elastic modulus (MPa)";
   - `poissonRatio` "Poisson ratio";
   - `density` "Density (kg/m³, 0 = not given)";
   - `note` "Grade or source" (text).

   Its checks:
   - `Enter a material name.`;
   - E > 0, else `Elastic modulus must be more than 0.`;
   - 0 ≤ ν < 0.5, else `Poisson ratio must be from 0 to less than 0.5.`;
   - density ≥ 0, else `Density must be 0 or more.`

   It returns `{ kind: 'material', name, elasticModulus, poissonRatio, density, note }`.
2. In the snapshot, **only when at least one material exists**:
   - add `materials: [{ id, name, elasticModulus, poissonRatio, density, note }]`;
   - give each assignment whose `material` text equals a material's `name` (exactly) a `properties: { elasticModulus, poissonRatio, density }`;
   - add a warning for each assignment that names no known material.
   - A model with no materials keeps a byte-identical snapshot.
3. In the feature form:
   - **physical-shell:** two selects, "Fill host E and ν from material" and "Fill attachment E and ν from material". They write `hostE` and `hostNu`, or `tubeE` and `tubeNu`;
   - **legacy-fe:** one select writing `elasticModulus` and `poissonRatio`;
   - each write fires `input`, and the user still clicks Apply feature;
   - **engineering-assignment:** the material text box gets `list="material-names"`, with a `<datalist>` of the names.
4. Fixtures use made-up names only (`Steel A`, `Steel B`), with E 200000 and ν 0.3. Write no grade or code values.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP12-AC1 | A material refuses bad values with its sentence | check | accept ν = 0.5 |
| MP12-AC2 | Assignments get the named material's properties; a model with no materials keeps its snapshot | check: the nozzle sample's snapshot is unchanged; with `Steel A` assigned, `properties.elasticModulus` is 200000 | always add `materials: []` |
| MP12-AC3 | The fill helpers write the form boxes and don't apply | e2e: add `Steel A`, add a legacy-fe, fill from `Steel A` → the boxes show 200000 and 0.3; the revision is unchanged until Apply | — |

---

### MP13. Standard pipe sizes in the templates

**ROI:** MEDIUM · **Effort:** LOW · **Depends on:** MP3

**Allow:**
- `src/app/modeller/pipe-sizes.js` (new, pure)
- `src/app/modeller/template-dialog.js`
- `src/app/modeller/modeller.css`
- `scripts/lafea-modeller-pipe-sizes-*.mjs`
- `e2e/lafea-modeller-pipe-sizes.spec.js`

**Checks:** `scripts/lafea-modeller-pipe-sizes-check.mjs`
**E2E:** `e2e/lafea-modeller-pipe-sizes.spec.js`

**Build:**
1. In `pipe-sizes.js`, export `PIPE_SIZES`, a frozen list of `{ nps, outsideDiameterMm, walls: { STD, XS, '40', '80' } }`, copied **exactly** from this table:

   | NPS | OD mm | STD | XS | 40 | 80 |
   |---|---|---|---|---|---|
   | 2 | 60.3 | 3.91 | 5.54 | 3.91 | 5.54 |
   | 3 | 88.9 | 5.49 | 7.62 | 5.49 | 7.62 |
   | 4 | 114.3 | 6.02 | 8.56 | 6.02 | 8.56 |
   | 6 | 168.3 | 7.11 | 10.97 | 7.11 | 10.97 |
   | 8 | 219.1 | 8.18 | 12.70 | 8.18 | 12.70 |
   | 10 | 273.1 | 9.27 | 12.70 | 9.27 | 15.09 |
   | 12 | 323.9 | 9.53 | 12.70 | 10.31 | 17.48 |
   | 14 | 355.6 | 9.53 | 12.70 | 11.13 | 19.05 |
   | 16 | 406.4 | 9.53 | 12.70 | 12.70 | 21.44 |
   | 18 | 457.0 | 9.53 | 12.70 | 14.27 | 23.83 |
   | 20 | 508.0 | 9.53 | 12.70 | 15.09 | 26.19 |
   | 24 | 610.0 | 9.53 | 12.70 | 17.48 | 30.96 |

   **The owner checks every row against their copy of ASME B36.10M before the PR is merged.** Put the table in the PR body with a tick box per row. The reviewer must not mark the card built without the owner's word.
2. In the template dialog, for the shell and for the attachment, add a select "Standard pipe size" (blank, then the NPS values) and a select "Schedule" (STD, XS, 40, 80).
   - Choosing both fills the outside diameter and the wall thickness, and fires `input`.
   - The boxes stay editable; a hand edit doesn't clear the selects.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP13-AC1 | The table equals the card's table, with every wall less than half the OD | check: the 12 rows hard-coded from this card | change NPS 8 Sch 40 to 8.18 → 8.81 |
| MP13-AC2 | Choosing a size fills the boxes | e2e: NPS 8 / 40 for the shell → 219.1 and 8.18 | — |

---

### MP14. Place a copy of an attachment by clicking the drawing

**ROI:** MEDIUM · **Effort:** LOW-MEDIUM · **Depends on:** —

**Why:** the WRC calculator adds attachments in one step, and the modeller doesn't yet (#64 review, parity point
"one-click Add"). PR #64's "Copy attachment geometry" already builds a correct chained copy. This card lets a click
on the unrolled layout give it the position.

**Allow:**
- `src/app/modeller/place-copy.js` (new, pure)
- `src/app/modeller/vessel-unrolled-ui.js`
- `src/app/modeller/vessel-drawing.js` (the `placeCopy` callback only)
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-place-copy-*.mjs`
- `e2e/lafea-modeller-place-copy.spec.js`

**Checks:** `scripts/lafea-modeller-place-copy-check.mjs`
**E2E:** `e2e/lafea-modeller-place-copy.spec.js`

**Build:**
1. In `place-copy.js`:
   - **`placementFromLayout({ x, angle }, hostLength)`** gives `{ station, azimuth }`:
     - `station` = x / hostLength, clamped to 0–1 and rounded to 0.001;
     - `azimuth` = the angle wrapped into [0, 360) and rounded to 0.1.
     - Read `moveAssembly` in `vessel-layout-model.js` first and use the same meaning of x and angle.
   - **`nextCopyName(features, base)`** gives `<base>-copy-<n>` with the smallest n ≥ 1 for which no feature id starts with that prefix.
2. In `vessel-drawing.js`, pass one more callback to `mountModellerUnrolled(root, { …, placeCopy })` (about line 48). Only this file knows the selected attachment (`current`, set in `refresh()`):
   ```js
   placeCopy: ({ station, azimuth }) => {
     if (!current) { message.textContent = 'Select the attachment to copy first.'; return; }
     const name = root.querySelector('#drawing-copy-name');
     if (!name.value.trim()) name.value = nextCopyName(getDoc().features, current.trim.id.replace(/-attachment$/u, ''));
     root.querySelector('#drawing-copy-station').value = String(station);
     root.querySelector('#drawing-copy-angle').value = String(azimuth);
     root.querySelector('#drawing-copy').click();
   },
   ```
   Change nothing else in that file. `#drawing-copy-station` takes the station from 0 to 1.
3. In `modeller.html`, add `<button id="drawing-place-copy" type="button" aria-pressed="false">Place copy by click</button>` next to the unrolled layout's other controls. In `vessel-unrolled-ui.js`:
   - while it is pressed, a click on the shell (not on an attachment) converts the point with the same code the drag uses (`point(event, matrix, L)`), calls `placeCopy(placementFromLayout(...))` and un-presses the button. Handle it before the drag code, and return so no drag starts;
   - loads are not copied; the existing copy message says so.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP14-AC1 | Click positions convert like the drag does; names don't collide | check: x 150 on a 300 mm pipe → 0.5; angle −90 → 270; names with `-copy-1` taken → `-copy-2` | don't wrap negative angles |
| MP14-AC2 | One click adds one copy, and one Undo removes it | e2e: nozzle sample, select `nozzle-attachment`, Place copy by click, click the layout at about 90° → new features with `-copy-1`; Undo → gone | — |

---

### MP15. Stress probe on the drawing

**ROI:** MEDIUM · **Effort:** LOW-MEDIUM · **Depends on:** —

**Why:** the WRC calculator's unrolled map reads the estimated stress under the pointer (stage B4). The modeller's
map, from #64, doesn't.

**Allow:**
- `src/app/modeller/vessel-unrolled-ui.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `e2e/lafea-modeller-stress-probe.spec.js`

**Checks:** none
**E2E:** `e2e/lafea-modeller-stress-probe.spec.js`

**Build:**
1. Read `src/app/wrc/wrc-panel.js` lines 1293–1320 (`readProbe`). Do the same in `vessel-unrolled-ui.js`, importing `probeAt` and `probeText` from `../wrc/vessel-stressmap.js` (import only).
   - On `pointermove`, and on a tap when not dragging, convert the point as the drag does.
   - Outside the shell, show the idle text.
   - With the map off (`#drawing-map`, labelled Estimated stress map, unticked), show `Turn the stress map on to read it here.`
   - Otherwise show `probeText(probeAt(mapped.map, x, angle), { … })`, as the WRC panel builds it. `mapped` is what the layout already draws the map from (see the `showMap.checked` line, about line 24).
2. Under the unrolled drawing, add `<p class="vunroll__probe" data-role="stress-probe">Point at the shell (or tap it) to read the estimated stress there.</p>`. Use the same class and `data-role` as the WRC panel.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP15-AC1 | With the map on, pointing at the shell reads a stress; with it off, the probe says how to turn it on | e2e: nozzle sample, Estimated stress map on, hover the layout → the probe text contains `MPa`; map off, hover → `Turn the stress map on` | — |

---

### MP16. Compare with a saved model

**ROI:** MEDIUM · **Effort:** LOW · **Depends on:** —

**Allow:**
- `src/app/modeller/document-diff.js` (new, pure)
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-document-diff-*.mjs`
- `e2e/lafea-modeller-document-diff.spec.js`

**Checks:** `scripts/lafea-modeller-document-diff-check.mjs`
**E2E:** `e2e/lafea-modeller-document-diff.spec.js`

**Build:**
1. In `document-diff.js`, export `diffDocuments(before, after, labels)`. It returns `{ added: [id], removed: [id], changed: [{ id, field, before, after }], inputs: [{ id, before, after }] }`.
   - Sort each list by id, then by field.
   - `changed` compares params by key, the union of both, with JSON equality.
   - Export `diffLines(diff)`, giving lines such as `nozzle-load · Fz: 3000 → 6000` and `+ nozzle-copy-1 (Place on host surface)`.
2. In the Analysis tools card, add `<label>Compare with saved model<input id="compare-file" type="file" accept=".json,application/json"></label>` and `<div id="compare-results" role="status">`.
   - Read the file with `restoreDocument`.
   - List the lines, or `No differences.`
   - Nothing in the current model changes.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP16-AC1 | Added, removed, changed values and changed inputs are all found, in a stable order | check with three small documents | ignore input changes |
| MP16-AC2 | Comparing in the page shows the difference and changes nothing | e2e: nozzle sample, Save; change Fz; Compare with the saved file → `nozzle-load · Fz: 3000 → 6000`; the revision is unchanged by the compare | — |

---

### MP17. Model report (print to PDF)

**ROI:** MEDIUM · **Effort:** MEDIUM · **Depends on:** MP2, MP4, MP8, MP10

**Why:** a professional tool hands over a record: what was modelled, with what values, and what came out.

**Allow:**
- `src/app/modeller/model-report.js` (new, pure)
- `src/app/modeller/vessel-drawing.js` (add `printSvg()` only)
- `src/app/modeller/panel.js`
- `src/app/modeller/modeller.css`
- `modeller.html`
- `scripts/lafea-modeller-model-report-*.mjs`
- `e2e/lafea-modeller-model-report.spec.js`

**Checks:** `scripts/lafea-modeller-model-report-check.mjs`
**E2E:** `e2e/lafea-modeller-model-report.spec.js`

**Build:**
1. In `vessel-drawing.js`, add `printSvg()`. It returns the side view and the end section, rendered with `renderScene(scene, { theme: 'print' })` from the same scenes the screen uses, or `null` when there is no straight-pipe host. Change nothing else in that file.
2. In `model-report.js`, export `modelReportHtml({ title, revision, date, imageDataUrl, drawingSvg, parameterRows, wrcRows, readiness, assignments, supports, pressures, limitations })`. It returns one complete HTML document:
   - a light theme, A4 print CSS, no scripts and no CSS variables;
   - in this order:
     1. a title block (title, revision, date);
     2. the 3-D image (MP2);
     3. the drawing;
     4. the parameters table (MP4 rows);
     5. the WRC results table (MP10 rows);
     6. assignments, supports and pressures;
     7. the mesh readiness list (MP8);
     8. limitations.
   - Escape every text value (`&`, `<`, `>`, `"`).
3. Add a "Model report" button `#model-report` in the Results card's heading: wrap that `<h2>` in MP3's `<div class="model-card__head">` (not in the bar). It opens `<dialog id="report-dialog">`, which asks for a title (default `Local stress model`) and has "Open report", which `window.open`s a new tab, writes the HTML and calls `print()`, and "Download HTML".
4. The date is passed in by `panel.js` (`new Date().toISOString().slice(0, 10)`), so the builder stays pure.

**Criteria:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| MP17-AC1 | The report has every section, in order, with the given numbers | check with fixture inputs: the section headings in order; `17.702` in the WRC table; the parameter rows | leave out the WRC table |
| MP17-AC2 | No editing hooks or screen styles, and text is escaped | check: no `data-field`, `tabindex`, `var(--` or `<script`; a title `<b>&` comes out escaped | skip escaping |
| MP17-AC3 | The report opens from the page | e2e: nozzle sample → Model report → Download HTML → it holds `Local stress model`, `nozzle-wrc` and `17.702` | — |

## 8. The high-effort review of each MP PR (the owner merges only after it)

1. `node scripts/wp-scope.mjs <id>` passes on the PR branch.
2. Each criterion in the PR body names a test that exists and asserts it. Each falsifiable one names a mutation with
   `covers` set, and the falsifiers file reports every mutation killed.
3. These pass unedited:
   - the samples check (Au 32.082, Al 17.702);
   - the WRC bridge check;
   - the drawing freeze check;
   - the layout e2e;
   - the coverage check (`node scripts/wrc-sketch-falsifier-coverage-check.mjs`).
4. The invariants hold:
   - FE never changes an empirical number;
   - the document is still `local-stress/1` with only `id`, `op`, `params`, `inputs`;
   - one `<form>`;
   - the page is one screen at 1400×900.
5. Try it in the browser at 1400×900 with both samples.
6. MP13 only: the owner has ticked every row of the pipe table.
7. CI is green.

Then the reviewer:
- marks the card `built` in `work-packages.json`;
- adds a HANDOVER note if the agent did not;
- asks the owner to merge.

## 9. Prompt for a low-effort agent (fill in the card id)

> You are carrying out one work package of the local stress modeller in the LAFEA + Empirical/WRC app (repo
> reallakshman19/LAFEA-Empirical-WRC, public; checkout `D:\CodeE\LAFEA and Empherical`). Your card is **MP<n>**.
> Read `docs/modelling-tool/MODELLER-PROTOTYPE-PLAN.md`: §1, §4 (the rules: follow every one), §5 and your card in §7.
> Then read every file your card names. Work on the branch `wp/MP<n>-<short-name>` from an up-to-date `main`.
> Change only the files your card allows, and run `node scripts/wp-scope.mjs MP<n>` before each commit. Write the
> check, the falsifiers and the browser test that your card's criteria table lists. Run the gate in §4 rule 12, push,
> and open a PR to `main` whose body lists each criterion with its test and falsifier, and anything you could not
> verify. Do not merge. Stop and ask me if anything in §4 rule 16 happens. Never put a client name in a file, and
> never commit a PDF.

## 10. Facts checked by running the code (2026-12-11)

Run against `feat/modeller-layout` (PR #65), so the cards ask for things that work:
- **Templates (MP3):** the nozzle rules give exactly `sampleFeatures('nozzle-on-pipe')` (14 features). The solid and the hollow pipe trunnion both give Au 32.082 MPa (9 and 11 features). The elbow trunnion (8) and the sphere nozzle (11) evaluate with no diagnostics. The volumes match the hand formulas: 3769911.18, 6513938.90 and 60352089.27 mm³.
- **Pads:** the page's WRC screen uses a pad: `calculateWrcAttachment` screens the shell + pad junction and the pad edge. With the default 120 × 10 pad on the 220 × 20 pipe it reports *unavailable* (γ = 3.5 < 5; β = 0.525 > 0.5). `calculateWrc537`, which the samples check calls, ignores the pad fields.
- **Failures spread (MP1):** a bad `nozzle-section` gives its own message, and `Dependency unavailable` on the 6 features built from it. Open model does not evaluate first.
- **Linked edits (MP4):** `linkedFeatureChanges` keeps the bore with the nozzle (thickness 6 → bore radius 24; station 0.4 → the bore position moves too).
- **Layout room:** the bar has 25 px spare at 1400 px, and a sample icon is 32 px wide. Existing tests count `#features button`.
- **Picking (MP1, MP2, MP11):** three.js raycasting does not skip hidden objects, and each body is a Group of meshes. `select()` repaints the old blue.
- **Names:** every id, label, option value and download name the cards use was found in the code (`#open`, `#prepare-*`, `details#mesh-preparation`, `#drawing-map`, `#drawing-copy-*`, `readProbe`, `renderScene(…, { theme: 'print' })`, `getOC`, `measureLength`, `measureArea`, `project.apply` (async), `OPEN_CONFIRM_TEXT`, `.wrc__gov`).
- **Worked by hand, not run:** the MP8 sizes (1.6, 112, 11 mm; sweep 22, 11, 5.5).
- **Not run:** the OpenCascade health measures (MP6) need the browser; MP6-AC3 says what to do if the sample is not `ok`.
