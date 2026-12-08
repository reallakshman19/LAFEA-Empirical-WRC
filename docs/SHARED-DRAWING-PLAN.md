# One drawing tool for the WRC and LAFEA sides (decision 21)

Planned 2026-12-08 on the owner's request: "a robust SVG which can be used for LAFEA, WRC parallel path. Like a
modelling tool." Each step is its own branch and PR, on the owner's go-ahead. This replaces the sketch steps S3–S6
proposed earlier (they are folded in as K2, K4, K8 and K9).

## The idea: one drawing tool, two models

- **Shared, in `src/app/sketch/`:** the drawing pieces (colours, lines, text, dimension lines, the `<svg>` frame),
  snapping, and later hit-testing, undo, zoom and pan, and the number box that edits a dimension. It holds no engine
  code: it imports nothing from `wrc/`, `lafea/`, `project/` or `core/` (`scripts/wrc-sketch-kit-source-guard.mjs`).
- **Per engine, an adapter** that draws its own model and owns its own edits:
  - WRC: `src/app/wrc/vessel-sketch.js` reads the case; an edit writes the form box and fires `input`, as today;
  - LAFEA plate (K3): `src/app/lafea/plate-sketch.js` reads the plate inputs and writes the plate form;
  - FE cross-check (K7): `src/app/wrc/fe-model-sketch.js`, **read-only**, drawn from `wrcFeReference(case).geometry`,
    the same geometry the FE run uses. It has no way to write anything.
- **Nothing new is saved.** The drawing is rebuilt every time. The vessel file stays empirical only (decision 8)
  and the project file keeps its WRC and LAFEA sections apart (decision 13).

## Steps

| # | What the owner sees | Size | ROI |
|---|---|---|---|
| K1 (done, PR #51) | Nothing on screen: the printed drawings are frozen, then the drawing pieces move to `src/app/sketch/` | S | High |
| K2 (built, HANDOVER §3.3zg) | Undo and redo (Ctrl+Z, Ctrl+Y) for every vessel edit (was S3) | M | High |
| K3 | A dimensioned sketch of the LAFEA plate; double-click to edit | M | High |
| K4 | The sketch and the form highlight each other, in both tabs (was S4) | S | Medium |
| K5 | Zoom, pan and Fit on both sketches; the number box comes from the shared code | M | Medium |
| K6 | Drag an attachment on the sketch, with the same snapping | M | Medium |
| K7 | A "Show FE model" layer: the patch, the clamped ends, or why FE is blocked | M | Medium |
| K8 | Results on the sketch; FE/WRC only on the FE layer (was S5) | S–M | Medium |
| K9 | A sketch for spheres and heads (was S6) | M | Medium |
| K10 (optional) | The real FE mesh drawn on the sketch, built on request, no solve | M | Low–medium |
| K11 (optional) | The FE result drawn on the plate sketch | L | Low |

Every step updates the status page and its check, the README, HANDOVER §3.3, an AUDIT entry, and the lint and e2e
lists in `ci.yml`. A new check's name must contain `wrc` or `lafea`.

## The owner's answers (2026-12-08, as recommended)

1. The FE geometry is derived from the WRC case and read-only. Any later FE-only setting is held for the session only.
2. The stage A roadmap says "one drawing tool for both; each keeps its own model and file" (changed in K1).
3. Undo covers inputs only, not selection; per tab; not saved.
4. The plate and sphere sketches are on screen only for now, not in the reports.
5. Order: K1, K2, K3, then the rest.

## Not in scope

- A shared saved geometry, or merging the vessel and plate models.
- Replacing the forms.
- General CAD: free polylines, a constraint solver, boolean shapes.
- Drawing libraries, Canvas or WebGL for the sketch.
- Setting loads by dragging arrows.
- A rewrite of `wrc-panel.js`: each step takes out only what it needs.
- A whole-vessel FE model (decision 14).
- An FE badge on the empirical drawing.

## Guards

- `scripts/wrc-drawing-freeze-check.mjs`: fingerprints of every example's sketch (screen, print, with editing hooks;
  SI and US), unrolled shell, and the drawings in the whole-vessel report, taken on main before K1. A step that
  changes a drawing on purpose updates them, and says why.
- `scripts/wrc-sketch-kit-source-guard.mjs`: the shared folder imports only itself and is pure.
- First-load size: the FE layer must not pull the FE solver into the first load (`npm run check:bundle-size`).
