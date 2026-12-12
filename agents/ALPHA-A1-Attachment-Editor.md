# Alpha A1: Edit an existing attachment

Base: draft #67, exact commit `ad2d2f16cf1c509994006bf902e481bf416d32ae`. A1 does not change the WRC equations or persisted document schema.

## Workflow

In Model, select the attachment in 3D, the drawing, or the feature list, then choose **Edit attachment** in Properties. Edit geometry, the identified weld intent and size, and the existing local load and screening assumptions. For geometry created without analysis inputs, select **Set up first WRC case** and enter signed loads, units, offsets and pressure basis explicitly. The existing WRC send-and-return workflow still calculates the case.

## Scope and safeguards

- This first editor covers a radial round attachment on a straight pipe with one identified weld and at most one local load / WRC screen. Existing expert paths remain for other geometry or ambiguous ownership.
- Bore, pad and attachment changes use the linked-edit rules. The reinforced geometry is staged off the current document and prebuilt with the native geometry engine. If validation fails, no history entry, partial edit, or result invalidation is committed. Valid Apply makes one undoable revision.
- Stable existing IDs are preserved. First-case setup adds only an explicitly entered load and WRC screen to the existing weld; it does not create geometry. A2 named cases and per-case invalidation are out of scope.
- Source length includes the part extending into the host; the editor does not silently alter placement or overlap. Pressure thrust is not inferred. A valid native rebuild does not verify weld strength or accept a design.

## Evidence

The test uses the retained 36-inch reinforced-nozzle benchmark and explicit modelling fixture dimensions. It compares a real native rebuild, rejects a buried short attachment with no document change, verifies one-step Undo and the prior stress, and adds a first case to geometry-only source. The numerical check compares all 16 WRC rows against direct calculation; the retained governing intensity is 108.779556868 MPa at the pad edge. This is a handoff and workflow benchmark, not an independent design validation.

33 distinct Windows Chrome tests passed across the compiled app and linked-drawing source-server replays. The two A1 browser cases were rerun successfully against the final compiled app. Production build, focused lint, A1 Node checks, linked-assembly regression, WRC bridge and model report checks passed. No GitHub CI run on the local A1 branch.
