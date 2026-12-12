# MP8 mesh handoff verification

## Use it
1. In **Mesh → Prepare mesh geometry**, review selected native bodies, **Geometry health**, and mapped support and pressure intent.
2. Select a mapped region and configure the base/local size, or enter the three ratios in **Suggest mesh sizes from native wall**. Suggestions are editable.
3. Expand **Gmsh command and density sweep**. Enter both STEP matching tolerances; add base sizes only if needed. Export a solid STEP + engineering JSON packet. The command is tied to the downloaded packet and cleared when the model or export settings change. The command preserves the explicit local/base ratio across a sweep. It does not execute in the browser.

## Measured Windows replay
Chrome exported actual STEP bodies and native region faces for a straight hollow pipe with an end support and internal pressure. Gmsh 4.15.2 ran the generated settings unchanged. For the selected support face:

| Base size (mm) | Local target (mm) | Median actual edge (mm) | Region triangles | Tetrahedra |
|---:|---:|---:|---:|---:|
| 8 | 4 | 4.171 | 52 | 1189 |
| 6 | 3 | 3.011 | 107 | 1765 |
| 4 | 2 | 2.069 | 205 | 3955 |

All three runs associated both source region faces and discretized the support and 1 MPa inner pressure. The return explicitly records no solver application and no end-cap thrust. This is a local density demonstration, not a welded-junction/convergence or structural coupling test.

Browser replay: `npx playwright test e2e/lafea-modeller-mesh-readiness.spec.js`. Set `MP8_EVIDENCE` to a local output directory to save the actual packet and command. Keep exported engineering packages out of Git.
