# Modelling tool spec: one drawing tool for the WRC and LAFEA sides (decision 21)

Status: **approved by the owner as recommended, 2026-12-08 (decision 22).** Steps K1 and K2 are done. This spec has two parts:
- **the core** (§4, steps C0–C3), built by a high-effort agent;
- **work packages** (§6, K3–K18) that a low-effort agent can carry out from the card alone, because the core's
  contract checks and falsifiers tell it whether it got them right.

The words MUST, MUST NOT and SHOULD are used as in RFC 2119.

## 1. Purpose and scope

The owner's request: "a robust SVG which can be used for LAFEA, WRC parallel path. Like a modelling tool", then
"a comprehensive modelling tool … once core is ready, offload tasks so that a low thinking agent can do them,
with proper tests and falsifiers, spec like."

**In scope:**
- one SVG drawing and editing tool, used by:
  - the WRC vessel (cylinder, then spheres and heads);
  - the LAFEA plate (rectangle, with a hole);
  - a read-only FE model layer;
- on each drawing, the tool covers:
  - selecting and editing dimensions;
  - dragging, snapping, zoom and pan;
  - undo and redo;
  - layers, results on the drawing, and export of the drawing.

**Out of scope (MUST NOT be built under this spec):**
- a shared saved geometry, or merging the vessel and plate models;
- replacing the forms;
- general CAD: free polylines, a constraint solver, boolean shapes;
- npm drawing libraries, and Canvas or WebGL for the sketch;
- setting loads by dragging arrows;
- a whole-vessel FE model (decision 14);
- an FE badge or FE number on the empirical layer;
- a rewrite of `wrc-panel.js`: each step takes out only what it needs.

## 2. Invariants (every step, every PR)

| ID | Invariant | Enforced by |
|---|---|---|
| INV-1 | FE never changes an empirical number; the FE layer cannot write anything | `wrc-sketch-adapter-contract-check.mjs` (read-only adapters have no `commit`); the K7 check (empirical drawing byte-identical with the FE layer on and off) |
| INV-2 | Nothing new is saved. The drawing is rebuilt from each engine's own model. The vessel file is empirical only (decision 8), and the project file keeps WRC and LAFEA apart (decision 13) | the vessel and project file checks (unchanged schemas); `wrc-sketch-kit-source-guard.mjs` |
| INV-3 | One path into each model: an edit writes that engine's form box and fires `input`, or calls its existing move function | the adapter contract (`commit` is the only writer) |
| INV-4 | `src/app/sketch/` imports nothing from `wrc/`, `lafea/`, `project/`, `core/` or npm; its pure files use no DOM | `wrc-sketch-kit-source-guard.mjs` |
| INV-5 | The printed drawings stay byte-identical, unless a step says it changes one, says why, and updates the fingerprint | `wrc-drawing-freeze-check.mjs` |
| INV-6 | Internal units are mm, N, N·mm and MPa; display units only at the edges | `wrc-units.js`; the adapter contract (field values round-trip) |
| INV-7 | First-load JS stays under 500 kB; LAFEA and the FE solver are not in the first load | `npm run check:bundle-size` |
| INV-8 | Every interactive drawing item is reachable by keyboard and has an `aria-label` that names it | the adapter contract; e2e |
| INV-9 | Frozen results and oracles (HANDOVER §6) do not change | `check:all` |
| INV-10 | Every new check has a falsifier: a deliberate break of the code it guards makes the check fail | `wrc-sketch-falsifier-coverage-check.mjs` (C0) |

## 3. Architecture

```
            engine model (own file)            shared, src/app/sketch/ (no engine imports)
 WRC   vessel ──► wrc adapter ──┐
 LAFEA plate  ──► plate adapter ├─► scene ──► render-svg ──► SVG string
 FE    case   ──► fe adapter ───┘     │
       (read-only)                    └─► hit, interact ◄── pointer/keys
                                             │  select(id) / commit(field, value) / move(id, x, y)
                                             ▼
                                      the adapter's own writer ──► the engine's form box + input
                                             history (snapshots of the engine's inputs, per tab)
```

| File | Kind | Status |
|---|---|---|
| `src/app/sketch/svg-kit.js` | pure: colours, `line`, `text`, `dimension`, `svg` frame | K1, done |
| `src/app/sketch/canvas-snap.js` | pure: grid, lock, align | K1, done |
| `src/app/sketch/history.js` | pure: the undo stack | K2, done |
| `src/app/sketch/scene.js` | pure: the scene model and its validation | C1 |
| `src/app/sketch/render-svg.js` | pure: scene to SVG string | C1 |
| `src/app/sketch/hit.js` | pure: point to item; keyboard order | C1 |
| `src/app/sketch/adapter-contract.js` | pure: `checkAdapter(adapter, fixtures)`, the contract every adapter passes | C2 |
| `src/app/sketch/interact.js` | DOM: selection, the number box, keys, focus, drag, viewport | C3 |
| `src/app/wrc/vessel-sketch.js` | WRC adapter | K1; reworked in C1/C2 |
| `src/app/lafea/plate-sketch.js` | LAFEA plate adapter | K3 |
| `src/app/wrc/fe-model-sketch.js` | FE adapter, read-only | K7 |
| `src/app/wrc/head-sketch.js` | sphere and head adapter | K9 |

## 4. The core (high-effort agent; one PR each, on the owner's go-ahead)

### C0. Falsifier harness and scope guard (built; HANDOVER §3.3zh)

**Why:** a low-effort agent's check is only trusted if breaking the code makes it fail. C0 makes that mechanical.

**How a falsifier runs:**
- `scripts/lib/mutate-register.mjs` is loaded with `node --import` before the check runs. It reads the mutations
  from the environment variable `MUTATIONS` (JSON: `[{ file, find, replace }]`, paths from the repository root) and
  applies them **in memory only**:
  - to modules the check imports, through the hook `scripts/lib/mutate-hooks.mjs`;
  - to files the check reads as text (`fs.readFileSync`, `fs.promises.readFile`), so a source guard can be
    falsified too.
- Line endings are compared as `\n`, so a falsifier works on a CRLF working copy and on CI's LF checkout.
- A `find` that does not occur **exactly once** is stale. This is caught on disk before the run, and again while
  the check loads or reads the file; the run then exits with code 3. So a falsifier can never pass by not
  applying.

**`scripts/lib/falsify.mjs`** has `falsify(check, mutations)` and `runFalsifiers(check, falsifiers)`. The outcomes
are:
- **killed:** exit 1 with an assertion. This is the only good outcome;
- **survived:** exit 0, so the check is too weak;
- **stale:** see above;
- **crashed:** any other failure, such as a syntax error from the mutation, which proves nothing.

`runFalsifiers` fails unless every falsifier is killed.

**A falsifier file** is `scripts/<check name minus -check>-falsifiers.mjs`. `run-all-checks.mjs` already picks
these up, so `check:all` runs them. It exports `CHECK` and
`FALSIFIERS = [{ name, covers: ['K3-AC4'], mutations: [{ file, find, replace }] }]`, and runs them when it is run
itself (`isMain`).

**`docs/modelling-tool/work-packages.json`** holds a `common` allow/deny list and one entry per package:
- `id`, `title`, `status` (`planned`, `built` or `done`), `effort` and `dependsOn`;
- `allow` and `deny` (globs: `**` for any path, `*` for any name part);
- `checks` and `e2e`;
- `criteria`: `[{ id, text, falsifiable }]`.

The common deny list stops a package from changing:
- its own card;
- the harness (`scripts/lib/**`) or the frozen fingerprints;
- the adapter contract;
- `src/core/**`, `validation/**` or `docs/emp1/**`;
- the package files.

**`scripts/wrc-sketch-falsifier-coverage-check.mjs`** checks two things:
- the card file is well formed: unique ids, criterion ids under their package, known dependencies, check names
  that `check:all` runs;
- for every package that is not only planned, each check has its falsifier file, that file falsifies that check,
  and every falsifiable criterion is covered.

**`scripts/wp-scope.mjs <id> [--base main]`** lists the files changed since `base` that are outside the package's
allow list or inside a deny list, and exits 1 if there are any. It is not a `-check`, so `check:all` does not run
it. The agent runs it before committing, and the reviewer runs it on the PR.

**Retrofit:** the K1/K2 checks now have falsifiers:
- freeze: the arrowhead length, and the unrolled margin;
- source guard: a `wrc/` import in the kit, `document` in `history.js`, a copy of `dimension()` in the WRC
  sketch, and the old snapping path;
- history: redo kept by a new step, the same inputs making a step, `seal()` not ending a run, an undo not ending
  a run, a run back to its start leaving a step, and no limit.

**Acceptance:**
- C0-AC1: a mutation that breaks what a check guards is killed, whether the check runs the module or reads it as
  text;
- C0-AC2: a `find` that is missing or occurs twice is stale, on disk and while loading;
- C0-AC3: a survivor or a crash is not killed, and the runner fails on either;
- C0-AC4: the coverage check fails when a falsifiable criterion has no falsifier;
- C0-AC5: `wp-scope` reports a file outside `allow`, or one inside `deny`;
- C0-AC6: nothing on disk changes during a falsifier run (the toy file's hash and `git status` are the same
  before and after).

**Tests:**
- `scripts/wrc-falsify-harness-check.mjs`: a self-test on the toy fixtures in `scripts/lib/fixtures/falsify-toy/`;
- `scripts/wrc-sketch-falsifier-coverage-check.mjs`;
- their falsifiers (`wrc-falsify-harness-falsifiers.mjs`, `wrc-sketch-falsifier-coverage-falsifiers.mjs`);
- the retrofitted `wrc-drawing-freeze-falsifiers.mjs`, `wrc-sketch-kit-source-guard-falsifiers.mjs` and
  `wrc-sketch-history-falsifiers.mjs`.

The falsifiers already found two weak spots, now fixed:
- the harness check did not test that "found twice" is caught before the run;
- K2's purity criterion was guarded by a check not listed under K2.

### C1. Scene model, renderer, hit-testing (built; HANDOVER §3.3zi)

- `scene.js`. A scene is `{ view, width, height, title, label, selectAttribute?, items: [Item] }`; items are
  drawn in order, so a later item is on top. Each item has:
  - `id`: unique in the scene;
  - `kind`: `line`, `rect`, `ellipse`, `circle`, `path`, `text`, `dimension`, `angle`, `glyph` or `group` (a
    group may turn its children: `rotate: { angle, cx, cy }`);
  - geometry in **drawing pixels**, and `style`: `stroke` and `fill` are palette keys (or `none`), never a raw
    colour, so one scene draws both the screen and the print;
  - optional `field`: the form key this item edits. Only on `dimension`, `angle`, `text` (the end section's
    `t 12 mm` label) and `glyph`;
  - optional `select`: the id of the thing a click selects (an attachment index, an edge id). The scene's
    `selectAttribute` names the attribute it is written to (the WRC sketch keeps `data-attachment`);
  - optional `move`: `{ axis: 'x' | 'y' | 'xy', fields }`, for draggable items (K6);
  - `layer`: `base`, `dims`, `others`, `results` or `fe` (a group's children take the group's);
  - `label`: the text for `aria-label`; every item with a `field`, `select` or `move` has one (INV-8).
  - `validateScene(scene)` returns a list of problems: duplicate ids, a non-finite number (geometry, style or
    path), missing geometry, an unknown kind, layer, glyph or palette key, `field` on a kind that cannot carry
    one, an interactive item without a `label`, a bad `move`.
- `render-svg.js`: `renderScene(scene, { theme, interactive })` gives an SVG string. It resolves the palette for
  the theme; `interactive` counts on screen only and adds the editing and selecting hooks. The WRC sketch
  (`vessel-sketch.js`, `vesselSketchScenes`) now builds its two views as scenes and draws them with it, byte for
  byte as before.
- `hit.js`:
  - `hitTest(scene, x, y, tolerancePx)` gives the top-most interactive item within the tolerance (a dimension
    counts its badge and its line; a turned group is hit where it is drawn);
  - `tabOrder(scenes)` gives the interactive items in reading order: by view, then top to bottom, then left to
    right; ties keep the drawing order;
  - `boundsOf(item)` and `pathPoints(d)` (arcs included) give the boxes both use.

**Acceptance:**
- C1-AC1: every WRC drawing is byte-identical: the 50 fingerprints, plus 10 new ones (each attachment turned to
  45°, 90°, 180° and 270°, and unnamed), taken on main before the move. The falsifiers showed the examples
  alone never drew an unnamed attachment or a rectangular one on the shell's face;
- C1-AC2: `validateScene` reports each problem class above;
- C1-AC3: `hitTest` picks the top-most item, respects the tolerance, and ignores non-interactive items;
- C1-AC4: `tabOrder` is stable and complete;
- C1-AC5: `scene.js`, `render-svg.js` and `hit.js` are pure, and the WRC sketch writes no SVG element itself.

**Tests:** `scripts/wrc-sketch-scene-check.mjs`, the freeze check and the source guard, each with its
falsifiers (14, 5 and 7).

### C2. The adapter contract and its contract suite (built; HANDOVER §3.3zj)

An adapter is a plain object:

```js
{
  id: 'wrc-vessel',                       // unique
  views: ['side', 'end'],                 // the drawings it makes
  readOnly: false,                        // true for the FE layer: then there is no commit and no move
  scene(model, view, { units }) → Scene | null,  // pure; null when there is nothing to draw yet
  fields: { [field]: { name, kind: 'length' | 'angle' | 'count' | 'choice', optional, min, max, choices } },
  value(model, field, units) → string,    // what the number box shows, in display units
  commit(field, text) → void,             // the ONLY writer: the engine's form box + input (INV-3)
  selected(model, selectId) → model,      // pure: the same inputs with another thing selected
  move(selectId, x, y) → void,            // optional; K6
  snapshot(model) → string,               // the inputs for undo: no selection, no view state
}
```

`src/app/sketch/adapter-contract.js` exports `checkAdapter(adapter, fixtures)`. It is pure, returns the problems
as sentences, and runs these checks on every fixture model (`{ name, model }`), in every view, in SI and US:
1. the scene passes `validateScene`;
2. every `field` (and `move` field) in the scene is in `adapter.fields`, and every field the adapter lists appears
   in at least one fixture; each field has a name and a known kind;
3. `value(model, field)` is text that parses as a number, or is empty only when the field is optional;
4. `scene()` does not change the model (the same JSON before and after);
5. `scene()` is deterministic (two calls give the same scene and the same SVG);
6. a read-only adapter has no `commit` and no `move`, and its scene has no `field` or `move` items; any other
   adapter has `commit`;
7. `snapshot()` ignores selection: selecting anything the scene can select (`selected(model, id)`) leaves the
   snapshot the same;
8. print theme: no `field`, no select hook, no CSS variables in the output.

`src/app/sketch/adapters.json` lists every adapter by path: `{ id, module, export, fixtures }`, so the folder
still imports no engine. The fixtures file (`scripts/<adapter>-fixtures.mjs`, exporting `FIXTURES`) covers every
field the adapter lists. `scripts/wrc-sketch-adapter-contract-check.mjs` runs `checkAdapter` on every registered
adapter. A new adapter is done only when this check passes for it.

The WRC adapter is `wrcVesselAdapter` in `vessel-sketch.js`. Its model is the vessel (`{ shell, attachments,
active }`); its fixtures are `scripts/wrc-vessel-sketch-fixtures.mjs` (every example, each attachment selected in
turn, and edges: a corrosion allowance, a lug with a pad, an attachment on the shell's face, no name, no length).
The panel does not use it yet: C3 switches the panel's editing, selection and undo snapshot to it.

**Acceptance:**
- C2-AC1…C2-AC8: each rule above, each with a falsifier, for example: an adapter that mutates its model; one that
  lists a field it never draws; a read-only adapter that has `commit`;
- C2-AC9: `adapter-contract.js` is pure and imports no adapter (the source guard).

### C3. Shared interaction (from `wrc-panel.js`) (built; HANDOVER §3.3zk)

- `interact.js` (DOM; the only file in the folder that is not pure; it imports nothing) exports:
  - `mountSketch(slot, adapter, getModel, { select, selectAttribute, history, unitOf, root, frame })`, which
    returns `{ draw(html), close() }`. It holds what moved out of `wrc-panel.js`:
    - the number box: open, place, clamp, Enter, Esc, Tab and Shift+Tab, focus-out. Its value is
      `adapter.value()`, and the refusal messages come from `adapter.fields` (`valueProblem`: min, max, optional).
      A kept value goes through `adapter.commit(field, text, root)`, which returns true when it wrote, and then
      `history.seal()`;
    - selection: click, Enter and Space on `.vsketch__att`, calling `select(id)`;
    - F2 and Enter on a dimension;
    - focus restoration after a redraw (`draw(html)`);
  - `bindUndoKeys(doc, scope, { undo, redo })`: Ctrl+Z, and Ctrl+Y or Ctrl+Shift+Z.
- The WRC panel uses it. Its undo snapshot is `wrcVesselAdapter.snapshot`. The **existing e2e specs pass
  unchanged** (`wrc-sketch.spec.js`, `wrc-undo.spec.js`): that is the proof.

**Acceptance:**
- C3-AC1: all existing sketch and undo e2e pass with no edit to the spec files;
- C3-AC2: `wrc-panel.js` no longer contains `openSketchEditor`;
- C3-AC3: the number box's refusal rules come from `adapter.fields` (falsifier: drop `min` and the refusal test
  fails).

After C3, the core is ready and the work packages below can be handed out.

## 5. Rules for a low-effort agent (put this at the top of every handoff)

> **2026-12-10, after C3:** the first six cards (K3, K4, K12, K13, K16, K18) have a step-by-step plan that matches
> the built core, with the rules below made concrete, the order in four waves, and the review:
> [modelling-tool/LOW-EFFORT-PLAN.md](modelling-tool/LOW-EFFORT-PLAN.md). Hand a low-effort agent that file and its
> card. Its §6 lists what changed from the cards below; the cards below have been corrected to match.

1. **Read** the card, `docs/AGENT-HANDOVER.md` §3–§5, and this spec's §2.
2. **Change only** the files in the card's `allow` list. Run `node scripts/wp-scope.mjs <id>` before you commit.
3. **Never edit** these to make a check pass:
   - a fingerprint, oracle, frozen value, or an existing test's expected value;
   - `adapter-contract.js`.

   If one fails, **stop and report** what failed and why.
4. **Every acceptance criterion** marked falsifiable gets at least one mutation in your `…-falsifiers.mjs`, with
   `covers` set.
5. **Name** checks `scripts/wrc-…-check.mjs` or `scripts/lafea-…-check.mjs`, and add them and the e2e spec to the
   lists in `ci.yml`.
6. **Windows details:**
   - files are CRLF in the working copy; that is fine;
   - never put an apostrophe inside a single-quoted JS string;
   - run e2e with `PLAYWRIGHT_BROWSER_CHANNEL=chrome PLAYWRIGHT_SERVER_PORT=5199`;
   - logs go in `D:\CodeE\_cache\logs\`.
7. **Done** means every line of the card's "Done when" passes, and the PR body lists each criterion with the test
   and the falsifier that cover it.
8. **Stop and ask** (do not guess) when:
   - the card is unclear;
   - a needed file is outside `allow`;
   - a frozen check fails;
   - the bundle grows by more than 10 kB;
   - you would need a new dependency.

## 6. Work packages (after C3)

Each card lists its dependencies, effort, files, criteria, tests and falsifiers, and what "done" means. The
machine-readable copy is `docs/modelling-tool/work-packages.json` (C0).

Every card's "Done when" includes the **common gate**:
- `node scripts/run-all-checks.mjs wrc-` (and, for a LAFEA card, `node scripts/run-all-checks.mjs lafea-plate-sketch`) with 0 fail;
- the CI lint line and `npm run check:boundary`;
- `npm run build` and `npm run check:bundle-size`;
- the CI e2e list;
- `node scripts/wp-scope.mjs <id>`.

### K3. Plate adapter: a dimensioned sketch of the LAFEA plate
- **Depends on:** C3. **Effort:** LOW–MEDIUM.
- **Allow:**
  - `src/app/lafea/plate-sketch.js` (new);
  - `src/app/lafea/lafea-view.js` (mount only);
  - `src/app/lafea/workbench.css`;
  - `src/app/sketch/adapters.json`;
  - `scripts/lafea-plate-sketch-*.mjs`;
  - `e2e/lafea-plate-sketch.spec.js`;
  - docs, status, `ci.yml`.
- **Deny:** `src/app/lafea/lafea-plate.js`, `src/core/**`, `src/app/wrc/**`.
- **What:**
  - the plate drawn from `normalizePlateInput` (length, height, central hole Ø, thickness as a note);
  - edge supports drawn per edge: FREE (nothing), FIXED, ROLLER_X and ROLLER_Y (the plate's `PLATE_SUPPORTS`),
    each a group with its edge id as `select`;
  - edge tractions as arrows (normal and shear, length by sign only, not to scale);
  - the probe point as a cross;
  - dimensions L, H and Ø are editable, and commit writes `[data-plate=…]` and fires `input`.
- **Criteria:**
  - AC1: L, H and Ø are dimensions with `field`, in display units;
  - AC2: no hole is drawn when `shape` is `RECT`;
  - AC3: each edge's drawing matches its support;
  - AC4: a traction arrow points the way its sign says;
  - AC5: commit goes through the form box: the result and the saved plate match typing in the form;
  - AC6: the adapter contract passes;
  - AC7: LAFEA is still lazy-loaded (the bundle check);
  - AC8: screen only, not in any report (owner answer 4).
- **Tests:**
  - `lafea-plate-sketch-check.mjs`, for AC1–4 and AC6;
  - `e2e/lafea-plate-sketch.spec.js`, for AC5 (no solve) and AC8.
- **Falsifiers:**
  - swap the L and H fields;
  - draw the hole for `RECT`;
  - invert the arrow sign;
  - draw ROLLER_X as ROLLER_Y.

### K4. Two-way highlight between the sketch and the form
- **Depends on:** K3 (for the plate side). **Effort:** LOW.
- **Allow:** `src/app/sketch/interact.js`, `wrc.css`, `workbench.css`, the two panels' `mountSketch` options
  (`wrc-panel.js`, `lafea-view.js`), e2e, docs.
- **What:**
  - focus or hover on a drawing item adds `is-linked` to its form box, and focus on a form box adds it to the
    drawing item(s) with the same `field`;
  - works in both tabs, through `adapter.fields` and a new `mountSketch` option `boxOf(field)` that each panel
    passes (the shared code cannot know an engine's box attributes).
- **Criteria:**
  - AC1: in each direction, exactly the matching items are marked;
  - AC2: the marks are cleared on blur;
  - AC3: no redraw on hover (the scene string is unchanged).
- **Tests:** e2e on both tabs.
- **Falsifiers:** none in Node (DOM only). The e2e has a negative assertion: the other boxes are not marked.

### K5. Zoom, pan and Fit
- **Depends on:** C3. **Effort:** MEDIUM.
- **Allow:** `interact.js`, `src/app/sketch/viewport.js` (new, pure), its check and e2e, docs.
- **What:**
  - wheel or pinch zooms about the pointer, and dragging the background pans;
  - Fit and 1:1 buttons; `+`, `-` and `0` keys when the drawing has focus;
  - this changes the `viewBox` only;
  - kept per view while the page is open, and not saved.
- **Criteria:**
  - AC1: zoom keeps the point under the pointer still (to 0.5 px);
  - AC2: zoom is clamped to 0.25–8×;
  - AC3: Fit shows the whole scene with a margin;
  - AC4: the scene string never changes with zoom (INV-5);
  - AC5: hit-testing is right at 0.5× and 4×.
- **Tests:** `wrc-sketch-viewport-check.mjs` (pure maths, AC1–3, AC5); e2e.
- **Falsifiers:** zoom about the origin, not the pointer; remove the clamp; Fit without its margin.

### K6. Drag an attachment on the sketch
- **Depends on:** C3. **Effort:** MEDIUM.
- **Allow:** `vessel-sketch.js` (`move` on items), `interact.js` (drag), e2e, docs.
- **What:**
  - drag along in the side view and around in the end section, with `canvas-snap.js`;
  - Shift locks one direction, Esc puts it back, and Alt turns snapping off;
  - one drag is one undo step, as on the unrolled view.
- **Criteria:**
  - AC1: the side view moves the station only, and the end view the angle only;
  - AC2: the same snapping as the unrolled view;
  - AC3: Esc leaves no step;
  - AC4: an attachment at 0° can now get an angle by dragging (fixes the S2 gap).
- **Tests:** e2e; the contract (each `move` item names real fields).
- **Falsifiers:** a side-view move that changes the angle (a contract-level check on the `move` fields).

### K7. FE model layer (read-only)
- **Depends on:** C2. **Effort:** MEDIUM.
- **Allow:**
  - `src/app/wrc/fe-model-sketch.js` (new);
  - `src/app/wrc/fe-patch.js` (new, pure);
  - `nozzle-shell.js` and `lug-shell.js`: an import of `fe-patch.js` only, no number changes;
  - `wrc-panel.js` (toggle);
  - its checks, e2e, docs.
- **What:**
  - a "Show FE model" toggle draws the FE patch extent (`patchFactor` 2.5), the model length, the clamped
    ends, and "length assumed" when the cylinder length is empty;
  - when FE is blocked, it draws nothing and shows the reason from `wrcFeReference`;
  - `fe-patch.js` holds the patch-extent formulas, moved unchanged from the two shell models, so the layer does
    not import the solver (INV-7).
- **Criteria:**
  - AC1: the patch drawn equals the one the FE model builds (same function);
  - AC2: the adapter is read-only (contract rule 6);
  - AC3: the empirical drawing is byte-identical with the layer on and off;
  - AC4: blocked FE shows its reason, not a drawing;
  - AC5: the frozen FE results are unchanged (`check:all`);
  - AC6: the first load does not grow by more than 5 kB.
- **Tests:** `wrc-fe-model-sketch-check.mjs`; e2e.
- **Falsifiers:**
  - `patchFactor` 2.5 → 2.0 in the drawing only (AC1 fails);
  - give the adapter a `commit` (AC2 fails);
  - draw on the empirical layer (AC3 fails).

### K8. Results on the sketch
- **Depends on:** C2. **Effort:** LOW–MEDIUM.
- **Allow:** `vessel-sketch.js` (the `results` layer), `fe-model-sketch.js`, checks, e2e, docs.
- **What:**
  - each attachment gets a badge with its governing SI and a method colour (WRC round, WRC rect, FE only, not
    calculated);
  - FE/WRC appears only on the FE layer, and a layer toggle hides the results.
- **Criteria:**
  - AC1: each badge equals the vessel table's governing SI (same rounding);
  - AC2: no FE number on the `results` layer (INV-1);
  - AC3: print unchanged (INV-5).
- **Tests:** a check; e2e.
- **Falsifiers:** a badge from the wrong load case; an FE ratio on the results layer.

### K9. Sphere and head adapter
- **Depends on:** C2. **Effort:** MEDIUM.
- **Allow:** `src/app/wrc/head-sketch.js` (new), `wrc-panel.js` (choose the adapter by `shellType`), checks, e2e,
  docs.
- **What:**
  - a sphere, a hemispherical head, an ellipsoidal (2:1) head or a torispherical head, as a section, with the
    attachment;
  - dimensions: OD, t, CA, the head inside radius where used, and the attachment size;
  - on screen only (owner answer 4).
- **Criteria:**
  - AC1: each shell type draws its own profile;
  - AC2: the dimensions read the inputs;
  - AC3: the contract passes;
  - AC4: the cylinder drawings are unchanged (INV-5).
- **Tests:** a check; e2e on the two sphere examples.
- **Falsifiers:** an ellipsoid drawn as a hemisphere; a wrong head radius field.

### K10 (optional). FE mesh overlay
- **Depends on:** K7. **Effort:** MEDIUM.
- **What:** the worker builds the mesh only (a new `mesh` message, no solve) on request, and the FE layer draws
  its element edges.
- **Criteria:**
  - AC1: no solve runs;
  - AC2: the node count equals the solver's for the same input;
  - AC3: the main bundle is unchanged.

### K11 (optional). Plate FE result on the plate sketch
- **Depends on:** K3. **Effort:** MEDIUM.
- **What:** after a solve, the plate's stress contour is drawn under the outline, with its legend; it is cleared
  when an input changes.
- **Criteria:**
  - AC1: never shown for stale inputs;
  - AC2: the legend range equals the result's range.

### K12. Layers panel
- **Depends on:** C3. **Effort:** LOW–MEDIUM.
- **What:** toggles for dimensions, other attachments, results and FE, per tab, not saved. `renderScene` gets a
  `hidden` option (no change in output when empty: the freeze check proves it) and `buildVesselSketchHtml` passes
  it on screen only.
- **Criteria:**
  - AC1: a hidden layer's items are not in the DOM and not in the tab order;
  - AC2: print ignores the toggles.

### K13. Export the drawing
- **Depends on:** C1. **Effort:** LOW.
- **What:** "Download SVG" and "Download PNG" of the current view, in the print theme, with a title block (title,
  units, date). The scene comes from `adapter.scene()`, with the units and title from the panel's `mountSketch`
  options; the export nests the unchanged print render, so AC1 is an exact string test.
- **Criteria:**
  - AC1: the SVG equals `renderScene(scene, { theme: 'print' })` plus the title block;
  - AC2: the PNG is the same drawing at 2×;
  - AC3: no editing hooks in either.

### K14. Context menu on the sketch
- **Depends on:** C3. **Effort:** MEDIUM.
- **What:** a right-click, or the Menu key, on an attachment offers Duplicate, Delete and Edit in form. Each uses
  the panel's existing actions.
- **Criteria:**
  - AC1: each action equals its button (same vessel afterwards);
  - AC2: one undo step each;
  - AC3: keyboard reachable.

### K15. Plate edges on the sketch
- **Depends on:** K3. **Effort:** MEDIUM.
- **What:** click an edge glyph to choose its support, and double-click a traction arrow to type its value. Both
  write the plate form's edge boxes.
- **Criteria:**
  - AC1: the same model as choosing in the form;
  - AC2: undo, once the plate has history (K16).

### K16. Undo and redo for the plate
- **Depends on:** K3. **Effort:** LOW.
- **What:** the same `history.js`, with the plate adapter's `snapshot`.
- **Criteria:**
  - AC1: the same rules as K2;
  - AC2: per tab: an undo in LAFEA never changes the vessel, and the reverse.
- **Falsifiers:** a shared stack (AC2 fails).

### K17. Measure tool
- **Depends on:** C3. **Effort:** LOW–MEDIUM.
- **What:** press M, then click two snap points; it shows the distance in display units and draws nothing
  permanent.
- **Criteria:**
  - AC1: the distance is right to 0.1 mm on a known case;
  - AC2: nothing is saved or added to undo.

### K18. Keyboard help
- **Depends on:** C3. **Effort:** LOW.
- **What:** `?` opens a list of the sketch keys, built from one table in `interact.js`, so it cannot drift from
  the code.
- **Criteria:**
  - AC1: every key handled in `interact.js` is in the table (a source check);
  - AC2: Esc closes the list.

## 7. Order and who does what

| Order | Steps | Who |
|---|---|---|
| 1 | C0 → C1 → C2 → C3 (done: PRs #54, #55, #56, #57) | high-effort agent, one PR each |
| 2 | K3, K4, K12, K13, K16, K18, in four waves: K3 + K18, then K16 + K13, then K4, then K12 ([LOW-EFFORT-PLAN.md](modelling-tool/LOW-EFFORT-PLAN.md) §3) | low-effort agents: the plate and the small, well-fenced ones |
| 3 | K5, K6, K7, K8, K9, K14, K15, K17 | medium effort |
| 4 | K10, K11 | optional; on the owner's call |

Every work-package PR is reviewed by a high-effort agent before the owner merges it. The review checks four
things:
- `wp-scope` passes;
- each criterion has a test and a falsifier;
- the falsifiers fail the check when applied (`run-all-checks` runs them);
- the invariants still hold.

## 8. Decisions (approved as recommended, 2026-12-08, decision 22)

1. **Falsifiers by in-memory mutation** (C0's Node loader; nothing on disk changes). Recommended.
2. **The order:** the core (C0–C3) before the plate sketch. This changes answer 5 of 2026-12-08 ("K1, K2, K3"),
   because the plate is the first job handed to a low-effort agent. Recommended.
3. **Which extra packages to keep:** K12–K18. All are recommended except K17 (measure), which is nice to have.
4. **The low-effort agent:** a smaller model at low effort for the LOW cards, with a high-effort review on each
   PR. Recommended.

## 9. History of this plan

- **2026-12-08:** planned with an agent as K1–K11, and the owner took the recommended answers (decision 21).
  K1 is done (PR #51) and K2 is done (PR #52).
- **2026-12-08:** rewritten as this spec, on the owner's request: the core first, then work packages with tests
  and falsifiers that a low-effort agent can carry out. Approved the same day with the four recommended answers
  (decision 22).
- **2026-12-10:** the core C0–C3 is done (PRs #54–#57). The first six cards were checked against the built code
  and corrected (the plate's supports, where the sketch's CSS lives, what K4, K12 and K13 need from the panels),
  and given a step-by-step plan for the low-effort agents: [modelling-tool/LOW-EFFORT-PLAN.md](modelling-tool/LOW-EFFORT-PLAN.md).
- **2026-12-11:** the local stress modeller (PR #59 and stages 52–65) landed on the owner's go-ahead as its own
  page, `modeller.html` (decision 23). It is not part of this spec and changes nothing in it: the out-of-scope
  list in §1 still applies to the shared SVG sketch.
