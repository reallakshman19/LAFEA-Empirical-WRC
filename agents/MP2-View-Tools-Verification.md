# MP2 view controls verification

- Body colour comes from the document's solid-feature order, not from the current visible list. The eight-colour palette preserves the legacy first colour. Selection adds a highlight without changing the stored display colour; stale geometry remains orange. No display state is added to the engineering model.
- **Axes** shows the global XYZ directions in the current camera orientation. It is non-interactive and does not change the pick surface. The preference survives reload.
- **Save PNG** captures the current 3D viewport with visible axes and stress labels, not the page, and uses the current revision in the filename. The WebGL buffer is read in the render task; permanent buffer preservation is not enabled.
- The Windows Chrome replay verified selection, isolation, construction visibility, reopen, axis orientation, PNG signature and actual model/overlay pixels. The MP9 isolate journey now exercises the in-app PNG download. Orthographic picking and layout were included in the regression suite.
- Existing WRC calculations and model formats are unchanged. This is a local view-feature change, not a new calculation or mesh export.
