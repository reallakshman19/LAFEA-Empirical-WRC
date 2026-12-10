# Plan for the low-effort agents: the first six cards (after C3)

Written 2026-12-10, when `main` was at `d6bdc03` (PR #57, step C3, merged), by the high-effort agent that built
the core (C0–C3). This file is what a low-effort agent gets with its card. It matches the code on `main`, not
the earlier plan: where the spec ([../SHARED-DRAWING-PLAN.md](../SHARED-DRAWING-PLAN.md) §6) said something the code
does not support, the card was corrected (§6 below lists each correction).

**How to use it.** Give the agent:
- one card from §4;
- the rules in §2, unchanged;
- the prompt in §7.

Start it on its own branch from `main`. A high-effort agent reviews each PR before the owner merges it (§5).

---

## 1. What the core gives you (read this before any card)

All of this is on `main` and tested. Don't change how any of it behaves; build on it.

| File | What it is | What you call |
|---|---|---|
| `src/app/sketch/scene.js` | The scene model: a drawing as plain data. Pure. | `validateScene(scene)` returns a list of problems (empty = good). `walkItems(items)`. `KINDS`, `LAYERS` = base, dims, others, results, fe. `GLYPHS` = dot, cross, square. |
| `src/app/sketch/render-svg.js` | Scene → SVG text. Pure. | `renderScene(scene, { theme: 'screen' \| 'print', interactive })`. Editing hooks (`data-field`, the select hook, `tabindex`) appear only when `interactive` and the theme is screen. A group with `select` becomes `<g {selectAttribute}="{select}" class="vsketch__att" tabindex="0" role="button">`. |
| `src/app/sketch/hit.js` | Hit-testing and tab order. Pure. | `hitTest`, `tabOrder`, `boundsOf`. |
| `src/app/sketch/adapter-contract.js` | The rules every adapter keeps. **Never edit it.** | `checkAdapter(adapter, fixtures)` returns a list of problems. Read its header comment: it is the adapter's shape. |
| `src/app/sketch/adapters.json` | Every adapter, by path. `wrc-sketch-adapter-contract-check.mjs` checks each one on its fixtures. | Add your adapter here (K3). |
| `src/app/sketch/interact.js` | What a person does on a sketch. DOM code, imports nothing. | `mountSketch(slot, adapter, getModel, options)` returns `{ draw(html), close() }`. `bindUndoKeys(doc, scope, { undo, redo })`. `valueProblem(text, def)`. |
| `src/app/sketch/history.js` | The undo stack. Pure. **Don't edit it** (denied to K16). | `createHistory(initial)` → `{ record(snapshot, key), replace, seal, undo, redo, canUndo, canRedo, present }`. |
| `src/app/wrc/vessel-sketch.js` | The WRC adapter: **the example to copy.** | `wrcVesselAdapter`, `WRC_SKETCH_FIELDS`, `vesselSketchScenes`, `buildVesselSketchHtml`. |
| `src/app/wrc/wrc-panel.js` | How a panel uses the core. Search it for `mountSketch`, `bindUndoKeys`, `recordStep`, `undoStep`. | Read it only. It is denied to the plate cards. |

**`mountSketch`'s options** (as built in C3):
- `select(id)`: called on a click, Enter or Space on a selectable item.
- `selectAttribute`: the attribute that holds the select id (the scene's `selectAttribute`).
- `history`: the undo stack, sealed after each value kept.
- `unitOf(field)`: the unit shown after the number box.
- `root`: where `adapter.commit` finds the form.
- `frame`: the positioned element the box is placed in.

**The adapter's `commit(field, text, root)`** writes the engine's own form box, fires its `input` event, and
returns `true` when it wrote and `false` when the value was unchanged. So the form's units, checks, saving and
undo all apply (INV-3). Never write the model directly.

**CSS:** there is no `src/app/sketch/sketch.css`.
- The sketch's styles (`.vsketch__…`) live in `src/app/wrc/wrc.css`, which loads with the app, so they apply on both tabs.
- Put new sketch styles in `wrc.css`.
- Put plate-only styles in `src/app/lafea/workbench.css`.
- Never import CSS from a file under `src/app/sketch/`: the Node checks import those files, and Node can't load CSS.

**The plate (for K3 and K16):**
- `normalizePlateInput(raw)` in `src/app/lafea/lafea-plate.js` gives:
  - `{ shape: 'HOLE' | 'RECT', length, height, thickness, holeDiameter, units: 'SI' | 'US', edges, probe, … }`;
  - every value stored in mm and MPa.
- **Edges:** `PLATE_EDGES` = LEFT, RIGHT, BOTTOM, TOP. Each edge is `{ support, normal, shear }`.
- **Supports:** `PLATE_SUPPORTS` = FREE, FIXED, ROLLER_X (ux = 0), ROLLER_Y (uy = 0). There is no pinned and no symmetry support.
- **Loads:**
  - `normal` is + for tension (pulling outward);
  - `shear` is + in +x on BOTTOM and TOP, and + in +y on LEFT and RIGHT;
  - `buildPlateModel` applies traction = normal·n + shear·s, with n the outward normal and s that edge direction.
- **Probe:** `plateProbe(p)` gives the probe point, the automatic one included.
- **Form boxes** are in `src/app/lafea/lafea-view.js`:
  - `[data-plate="length"]`, `[data-plate="height"]`, `[data-plate="holeDiameter"]`, `[data-plate="thickness"]`, and the others in that file;
  - `[data-edge="LEFT"][data-field="support"]` (and `normal`, `shear`);
  - the form listens to `input` and `change`.
- **Units:** `toDisplay(kind, stored, unitSystem(plate))` from `src/app/wrc/wrc-units.js`. Import it; never edit it.
- **Lazy loading:** LAFEA loads on first use (a dynamic `import()` in `src/app/main.js`). Anything the plate sketch imports goes into that lazy chunk. Never import plate code from `main.js` or `wrc-panel.js`.

## 2. Rules (put these at the top of every handoff, unchanged)

1. Read your card (§4), this file's §1, `docs/AGENT-HANDOVER.md` §3–§5, and the spec's §2 (invariants).
2. Work on a branch: `git checkout main; git pull --ff-only; git checkout -b wp/<card id>-<short name>`.
3. Change only the files in your card's **Allow** list, plus the common ones:
   - `README.md` and `docs/**`, except the card file;
   - the status page and its check;
   - `.github/workflows/ci.yml`.
   Run `node scripts/wp-scope.mjs <card id>` before you commit. It must say PASS.
4. Never edit these to make a check pass:
   - a fingerprint, oracle, frozen value, or an existing test's expected value;
   - `adapter-contract.js`, `history.js`, `scripts/lib/**`;
   - `docs/modelling-tool/work-packages.json`.
   If one of them fails, **stop and report** what failed and why.
5. Each criterion marked falsifiable in your card gets at least one mutation in your `…-falsifiers.mjs`, with
   `covers` set to the criterion ids. Copy the shape of `scripts/wrc-sketch-interact-falsifiers.mjs`. Each
   mutation's `find` text must occur exactly once in its file, or the harness reports it as stale.
6. Name checks `scripts/wrc-…-check.mjs` or `scripts/lafea-…-check.mjs`, or `check:all` will not run them. Add
   your new scripts to the lint line in `ci.yml` (line 23) and your e2e spec to the e2e line (line 57).
7. Windows details:
   - files are CRLF in the working copy, and that is fine;
   - never put an apostrophe inside a single-quoted JS string;
   - run e2e with `PLAYWRIGHT_BROWSER_CHANNEL=chrome PLAYWRIGHT_SERVER_PORT=5199 npx playwright test <spec>`;
   - write logs to `D:\CodeE\_cache\logs\`.
8. Before you push, run the common gate:
   - `node scripts/run-all-checks.mjs wrc-sketch` (and `node scripts/run-all-checks.mjs lafea-plate` for a plate card), with 0 fail;
   - the falsifier coverage check: `node scripts/wrc-sketch-falsifier-coverage-check.mjs`;
   - the lint line from `ci.yml`, then `npm run check:boundary`;
   - `npm run build`, then `npm run check:bundle-size`;
   - the whole e2e list from `ci.yml` line 57.
9. In the PR body, list each criterion with the test and the falsifier that cover it, and anything you could not
   verify. End it with the footer from AGENT-HANDOVER §3 rule 4. Commit messages end with the Co-Authored-By line.
10. Stop and ask (don't guess) when:
    - the card is unclear;
    - a file you need is not in Allow;
    - a frozen check fails;
    - the first load grows by more than 10 kB;
    - you would need a new dependency.
11. Never merge. The owner merges after the high-effort review.

## 3. Order: four waves

Two cards in the same wave touch different files, so they can run at the same time on separate branches. A
wave starts after the one before it is merged.

| Wave | Cards | Why this order |
|---|---|---|
| A | **K3** (plate adapter) and **K18** (keyboard help) | K3 is the plate side's base. K18 puts the key table in `interact.js`, which the later cards add keys to. They share no file. |
| B | **K16** (plate undo) and **K13** (export) | K16 needs K3. K13 needs K18's key table only if it adds a key. Files are disjoint (`lafea-view.js` against `export.js` and `interact.js`). |
| C | **K4** (two-way highlight) | Needs K3 for the plate side. It touches `interact.js`, so it runs after K13. |
| D | **K12** (layers panel) | Touches `render-svg.js`, `vessel-sketch.js`, `wrc-panel.js` and `interact.js`, so it goes last. |

## 4. The cards

Each card is also in `docs/modelling-tool/work-packages.json`, which is what `wp-scope` and the coverage check
read. If this file and the JSON disagree, the JSON wins for files and this file wins for how; stop and ask.

### K3. Plate adapter: a dimensioned sketch of the LAFEA plate (wave A, LOW–MEDIUM)

**Allow:**
- `src/app/lafea/plate-sketch.js` (new);
- `src/app/lafea/lafea-view.js` (mount only);
- `src/app/lafea/workbench.css`;
- `src/app/sketch/adapters.json`;
- `scripts/lafea-plate-sketch-*.mjs`;
- `e2e/lafea-plate-sketch.spec.js`.

**Deny:** `src/app/lafea/lafea-plate.js`, `src/app/wrc/**`, `src/core/**`.

**Build:**
1. In `plate-sketch.js`, export `PLATE_SKETCH_FIELDS`:
   - `length` (name "Plate length L"), `height` ("Plate height H") and `holeDiameter` ("Hole diameter");
   - each `{ name, kind: 'length', min: 0 }`.
2. Export `plateAdapter`, frozen, shaped like `wrcVesselAdapter`:
   - `id: 'lafea-plate'`, `views: ['plate']`, `readOnly: false`, `fields: PLATE_SKETCH_FIELDS`.
   - `scene(plate, view, { units })`:
     - normalize with `normalizePlateInput`, and return `null` for a view other than `plate`;
     - **outline:** the outline rectangle, on layer `base`;
     - **hole:** a circle when `shape === 'HOLE'`; nothing when `'RECT'`;
     - **dimensions** L, H and Ø, on layer `dims`, each with `field`, its text in display units;
     - **thickness:** a text note, not editable;
     - **supports:** a group per supported edge, with `select: <edge id>` and a `label`:
       - FIXED: a line along the edge, with short hatch strokes outside it;
       - ROLLER_X and ROLLER_Y: a line, with small circles on the side the edge can slide along;
       - FREE: nothing;
     - **loads:** a traction arrow for each non-zero `normal` and `shear`, its direction by sign only, not to
       scale (§1 gives the rule). Remember SVG y points down: flip y when you place points;
     - **probe:** a `glyph` item with `glyph: 'cross'` at `plateProbe(p)`.
     - **set** `selectAttribute: 'data-edge'` on the scene.
   - `value(plate, field, units)`: the stored mm value through `toDisplay('length', …)`, as text.
   - `commit(field, text, root = globalThis.document)`:
     - writes `[data-plate="<field>"]` and fires `input` (bubbling);
     - returns `true` or `false` exactly as `wrcVesselAdapter.commit` does.
   - `selected(plate, edgeId)` returns `plate` unchanged. The plate stores no selection.
   - `snapshot(plate)`: `JSON.stringify(normalizePlateInput(plate))`.
3. Write `scripts/lafea-plate-sketch-fixtures.mjs`, exporting `FIXTURES` as `[{ name, model }]`, the same shape
   as `scripts/wrc-vessel-sketch-fixtures.mjs`. Include:
   - the default hole plate;
   - a RECT plate;
   - a plate with each support on some edge;
   - a plate with negative normal and shear loads;
   - one in US units.
4. Add the adapter to `adapters.json` (id, module, export, fixtures). The existing contract check then runs it.
5. In `lafea-view.js`:
   - add a sketch slot inside the plate form, above the grid: `<div class="app-plate__sketch"><div data-slot="plate-sketch"></div></div>`, with the frame positioned in `workbench.css`;
   - draw `renderScene(plateAdapter.scene(plateInput, 'plate', { units }), { interactive: true })` into it after every change, through the `draw(html)` that `mountSketch` returns;
   - call `mountSketch(slot, plateAdapter, () => plateInput, { selectAttribute: 'data-edge', select: (id) => …, unitOf: …, root: plateForm, frame: … })`, where `select(id)` focuses that edge's support box `[data-edge="<id>"][data-field="support"]`, and `unitOf` reads the `<em data-plate-unit>` next to the box.
   - Don't add the sketch to any report (owner answer 4).

**Criteria and how to cover them:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| K3-AC1 | L, H and Ø are dimensions with `field`, in display units | `lafea-plate-sketch-check.mjs`: find the three `dimension` items, and check `field` and text in SI and US | swap the `length` and `height` fields |
| K3-AC2 | no hole for RECT | check: no `circle` item for the RECT fixture, and one for HOLE | draw the hole for RECT too |
| K3-AC3 | each edge's glyph matches its support | check: each edge's group label and drawing kind against `edges[id].support` | draw ROLLER_X as ROLLER_Y |
| K3-AC4 | a traction arrow points the way its sign says | check: the arrow's direction against normal·n and shear·s (in model coordinates) | flip the sign of the normal arrow |
| K3-AC5 | commit goes through the form box | e2e: double-click L, type, Enter → the form box shows it, the saved plate (reload) matches typing in the form; no solve | — (not falsifiable) |
| K3-AC6 | the contract passes | check: `checkAdapter(plateAdapter, FIXTURES)` is empty | make `value()` return `''` for `length` |
| K3-AC7 | LAFEA stays lazy | `npm run check:bundle-size`: first load within 10 kB of before | — |
| K3-AC8 | on screen only | e2e: the project report has no `data-slot="plate-sketch"` and no plate sketch SVG | — |

### K18. Keyboard help (wave A, LOW)

**Allow:**
- `src/app/sketch/interact.js`;
- `src/app/wrc/wrc.css`;
- `scripts/wrc-sketch-keys-*.mjs`;
- `e2e/wrc-sketch-keys.spec.js`.

**Build:**
1. In `interact.js`, export `SKETCH_KEYS`, a frozen list of `{ keys: 'F2', does: 'Edit the dimension that has the focus' }`. It holds one row for every key the file handles:
   - Enter, Space and F2 on the sketch;
   - Enter, Esc, Tab and Shift+Tab in the box;
   - Ctrl+Z, and Ctrl+Y or Ctrl+Shift+Z.
2. `?` (Shift+/) with the focus in the slot opens a small list built from `SKETCH_KEYS`: a `<div role="dialog" aria-label="Sketch keys">` in the frame. Esc or `?` closes it, and the focus goes back where it was. Add `?` and Esc-to-close to the table as well.

**Criteria and how to cover them:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| K18-AC1 | every key handled is in the table | `wrc-sketch-keys-check.mjs`: read `interact.js` as text, collect every `event.key === '…'` and `key !== '…'` literal, and assert each one is named in `SKETCH_KEYS` | remove the F2 row from the table |
| K18-AC2 | Esc closes the list | e2e: `?` opens it, Esc closes it, and the focus is back on the dimension | — |

From now on, any card that adds a key to `interact.js` adds its row to `SKETCH_KEYS`. This check makes sure of it.

### K16. Undo and redo for the plate (wave B, LOW)

**Allow:**
- `src/app/lafea/lafea-view.js`;
- `src/app/lafea/plate-sketch.js`;
- `scripts/lafea-plate-undo-*.mjs`;
- `e2e/lafea-plate-undo.spec.js`.

**Deny:** `src/app/sketch/history.js`.

**Build** (copy the WRC panel's pattern: search `wrc-panel.js` for `recordStep`, `restoreStep`, `undoStep`):
1. In `lafea-view.js`:
   - keep `let plateHistory = null;`;
   - after each change of the plate, record `plateAdapter.snapshot(plateInput)` with the edited box's key, so typing in one box is one step;
   - seal on the box's `change`;
   - pass `history: { seal: () => plateHistory?.seal() }` to `mountSketch`.
2. Add Undo and Redo buttons to the plate bar (`[data-plate-act="undo"]` and `"redo"`), disabled when there is nothing to undo or redo.
3. Call `bindUndoKeys(doc, plateForm, { undo, redo })`. An undo puts the plate back through the form boxes, as the WRC panel does, and saves it.

**Criteria and how to cover them:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| K16-AC1 | the same rules as K2 | e2e: type in L, then H; Ctrl+Z undoes H, then L; Ctrl+Y redoes; a sketch edit is one step | — |
| K16-AC2 | per tab | `lafea-plate-undo-check.mjs`: `lafea-view.js` calls `createHistory(` itself and imports nothing from `../wrc/wrc-panel.js`. e2e: edit the vessel, edit the plate, Ctrl+Z on the LAFEA tab → the plate is back, the vessel unchanged; and the reverse | make the plate record into the vessel's stack (e.g. replace `createHistory(` with a stack imported from the WRC panel) |

### K13. Export the drawing (wave B, LOW)

**Allow:**
- `src/app/sketch/export.js` (new, pure);
- `src/app/sketch/interact.js`;
- `src/app/wrc/wrc-panel.js` (mount options only);
- `src/app/wrc/wrc.css`;
- `scripts/wrc-sketch-export-*.mjs`;
- `e2e/wrc-sketch-export.spec.js`.

**Build:**
1. In `export.js`, add `exportSvg(scene, { title, units, date })`. It returns an outer SVG:
   - `<svg xmlns="http://www.w3.org/2000/svg" width=… height=… viewBox=…>`;
   - inside, first the unchanged output of `renderScene(scene, { theme: 'print' })`, then a title block:
     `<g class="vsketch__titleblock">` with the title, "Units: SI (mm)" or "Units: US (in)", and the date;
   - the outer height is the drawing's plus a band for the title block.
   Pure: no DOM, no `Date.now()`; the caller passes `date`.
2. In `interact.js`:
   - add options `units()` and `title()`;
   - add a small toolbar in the frame, outside the slot (so `draw()` does not remove it): a view choice listing `adapter.views` (hidden when there is one view), "Download SVG" and "Download PNG";
   - SVG: `exportSvg(adapter.scene(getModel(), view, { units: options.units() }), …)`, downloaded as `<adapter id>-<view>.svg`;
   - PNG: draw that SVG on a canvas at 2× through an `Image`, then `canvas.toBlob`, as `<adapter id>-<view>.png`.
   Add any new key to `SKETCH_KEYS`.
3. In `wrc-panel.js`, pass `units` and `title` to `mountSketch`. Nothing else.

**Criteria and how to cover them:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| K13-AC1 | the SVG is the print render plus the title block | `wrc-sketch-export-check.mjs`: for each fixture in `wrc-vessel-sketch-fixtures.mjs` and each view, the inner SVG of `exportSvg(...)` equals `renderScene(scene, { theme: 'print' })` exactly, and the title block has the title, units and date | render the inner drawing with `theme: 'screen'` |
| K13-AC2 | the PNG is the same drawing at 2× | e2e: download both; the PNG's width (bytes 16–19 of the file) is 2× the SVG's `width` | — |
| K13-AC3 | no editing hooks | check: no `data-field`, no `data-select` or `data-attachment`, no `tabindex`, no `var(--` in the export | pass `interactive: true` through to the screen theme |

### K4. Two-way highlight between the sketch and the form (wave C, LOW)

**Allow:**
- `src/app/sketch/interact.js`;
- `src/app/wrc/wrc.css`;
- `src/app/lafea/workbench.css`;
- `src/app/wrc/wrc-panel.js` (mount options only);
- `src/app/lafea/lafea-view.js` (mount options only);
- `e2e/wrc-sketch-highlight.spec.js`.

**Depends on:** K3.

**Build:**
1. Add an option to `mountSketch`: `boxOf(field)`, which returns the form box for a field, or null.
2. Focus or pointer-enter on `[data-field]` in the slot adds `is-linked` to `boxOf(field)`. Blur or pointer-leave removes it.
3. `focusin` on a box under `root` finds its field: the key `f` of `adapter.fields` for which `boxOf(f)` is that box. It adds `is-linked` to every `[data-field="f"]` in the slot (`classList` works on SVG elements). `focusout` removes it.
4. Never call `draw()` and never rebuild the scene for a highlight.
5. Wire the two panels:
   - WRC panel: `boxOf` returns the box `[data-k="<field>"]` (the same box `unitOf` already reads);
   - plate: `boxOf` returns `plateForm.querySelector('[data-plate="<field>"]')`, with the field name in place.
6. Style `.is-linked` (an outline in the accent colour) in `wrc.css` and `workbench.css`.

**Criteria (all checked in the e2e, on both tabs; none falsifiable in Node):**
- **K4-AC1:** exactly the matching items are marked. Include the negative check: no other box or item has `is-linked`.
- **K4-AC2:** the marks clear on blur.
- **K4-AC3:** no redraw. The slot's `innerHTML` is the same before and after the hover.

### K12. Layers panel (wave D, LOW–MEDIUM)

**Allow:**
- `src/app/sketch/render-svg.js` (one option);
- `src/app/sketch/interact.js`;
- `src/app/wrc/vessel-sketch.js` (pass the option through);
- `src/app/wrc/wrc-panel.js` (mount options and the redraw);
- `src/app/wrc/wrc.css`;
- `scripts/wrc-sketch-layers-*.mjs`;
- `e2e/wrc-sketch-layers.spec.js`.

**Build:**
1. In `render-svg.js`, `renderScene(scene, { …, hidden = [] })` leaves out every top-level item whose `layer` is in
   `hidden`. With `hidden` empty, the output must not change by one byte. The freeze check
   (`wrc-drawing-freeze-check.mjs`, 60 fingerprints) proves it. Never edit that check.
2. In `vessel-sketch.js`, `buildVesselSketchHtml(input, { …, hidden })` passes `hidden` to `renderScene` only when
   `interactive` is true and the theme is screen. Reports never pass it.
3. In `interact.js`:
   - add options `layers` (the layer names to offer, e.g. `['dims', 'others']`) and `onLayers(hidden)`;
   - add a toolbar of checkboxes in the frame, outside the slot: "Dimensions", "Other attachments" and the rest;
   - export `hidden()` from the returned object;
   - toggles are per tab and not saved.
4. In `wrc-panel.js`:
   - pass `layers: ['dims', 'others']`;
   - pass an `onLayers` that redraws;
   - pass `hidden: sketchUi?.hidden?.() ?? []` to `buildVesselSketchHtml`.

**Criteria and how to cover them:**

| Id | Criterion | Test | Falsifier |
|---|---|---|---|
| K12-AC1 | a hidden layer's items are not in the DOM and not in the tab order | `wrc-sketch-layers-check.mjs`: `renderScene(scene, { interactive: true, hidden: ['dims'] })` has no `data-field`; with `hidden: []` it equals the plain render. e2e: untick Dimensions → no `[data-field]` in the slot, and Tab skips to the next item | ignore `hidden` in `renderScene` |
| K12-AC2 | print ignores the toggles | check: `buildVesselSketchHtml(input, { theme: 'print', hidden: ['dims'] })` equals it without `hidden`. e2e: untick, open the report → its sketch still has the dimensions | pass `hidden` in the print theme too |

## 5. The high-effort review of each PR (the owner merges only after it)

The reviewer checks, in this order:
1. `node scripts/wp-scope.mjs <id>` passes on the PR branch.
2. Each criterion in the PR body names a test that exists and asserts it. Each falsifiable one names a mutation
   in the falsifiers file, with `covers` set.
3. `node scripts/<check>-falsifiers.mjs` reports every mutation killed, none stale or survived.
4. The freeze check, the adapter contract check and the source guard still pass, unedited.
5. The invariants (spec §2) still hold, in particular:
   - FE never changes an empirical number;
   - the printed drawing has no editing hooks;
   - `src/app/sketch/` imports no engine.
6. CI is green.

Then the reviewer:
- marks the card `built` in `work-packages.json` (the agent can't, since the file is denied to it);
- adds the HANDOVER note if the agent did not;
- asks the owner to merge.

## 6. What changed from the spec's first draft of these cards (2026-12-10)

- **K3:** the plate's supports are FREE, FIXED, ROLLER_X and ROLLER_Y. The spec's "fixed, pinned, roller,
  symmetry" was wrong, and the falsifier "pinned as fixed" is now "ROLLER_X as ROLLER_Y". The scene's `glyph`
  kind has only dot, cross and square, so supports are drawn with lines and circles in a group, and the probe is
  a `cross` glyph. Selecting an edge focuses its support box.
- **K4:** it needs `boxOf(field)` from each panel to find the form box. `interact.js` can't know the engines' box
  attributes. So it now also allows the two panels' mount options, and it depends on K3 for the plate side.
- **K12:** the renderer drew every layer, and the panel builds the HTML, so hiding a layer needs a `hidden`
  option in `renderScene` and a pass-through in `buildVesselSketchHtml`. Effort is now LOW–MEDIUM.
- **K13:** `interact.js` gets the scene from `adapter.scene(getModel(), view, { units })`. It needs the units and
  a title from the panel, so it now allows the WRC panel's mount options. The export nests the unchanged print
  render, so "equals the print render" is an exact string test.
- **All of them:** there is no `sketch.css`. The sketch's styles are in `wrc.css`, so `sketch.css` became
  `wrc.css` in every Allow list.
- **Order:** four waves (§3) instead of one batch, because K4, K12, K13 and K18 all edit `interact.js`.

## 7. Prompt for a low-effort agent (fill in the card id)

> You are carrying out one work package of the modelling tool in the LAFEA + Empirical/WRC app (repo
> reallakshman19/LAFEA-Empirical-WRC, public; checkout `D:\CodeE\LAFEA and Empherical`). Your card is **<K…>**.
> Read `docs/modelling-tool/LOW-EFFORT-PLAN.md`: §1, §2 (the rules: follow every one), and your card in §4.
> Then read the files the card names. Work on the branch `wp/<card id>-<short name>` from an up-to-date `main`.
> Change only the files your card allows. Write the check and the falsifiers the card's table lists, run the
> common gate (§2 rule 8), push, and open a PR whose body lists each criterion with its test and falsifier.
> Do not merge. Stop and ask me if anything in §2 rule 10 happens. Never put a client name in a file, and never
> commit a PDF.
