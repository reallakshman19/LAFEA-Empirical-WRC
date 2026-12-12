# MP9 integrated modeller verification

One Windows Chrome session at 1400 × 900, starting from an empty document, replays all six agreed journeys. It checks the page remains within the viewport at the end of each journey; inner panels can scroll.

| Journey | Evidence |
|---|---|
| J1 | Enter geometry, loads and pressure through guided modelling; actual 3D kernel build. Automated entry plus build took about 3 seconds in this replay, not a human timing result. |
| J2 | Edit the linked pipe length from 300 to 330 mm, observe native volume change, then undo. Double the signed axial attachment load and recalculate; undo and recalculate back to baseline. The previous WRC result is marked stale after edits. |
| J3 | Add a deliberately invalid feature as a negative control, see the failure, undo it, isolate and zoom to the nozzle, then show all bodies. Screenshot available from the test; in-app PNG export remains MP2. |
| J4 | Existing calculator returns all 8 stress points to the same modeller; governing intensity 17.702330 MPa at Al, with four visible outside markers. |
| J5 | Add an explicit fixed support and 1 MPa inner pressure with the dedicated Mesh controls. Check geometry, suggest sizes, and export the actual STEP/engineering packet and its Gmsh command. |
| J6 | Save, reopen, and save again; the complete document matches feature for feature. Recalculate and recover the same eight WRC values. |

Gmsh 4.15.2 consumed the exact browser export at a 24 mm base and 10 mm local target. The cut host produced 4,030 tetrahedra and the nozzle 224, as separate bodies. Four host regions matched; the host mesh discretized the intended support on 163 nodes and pressure on 597 nodes. No solver, end-cap thrust or welded coupling is implied.

The test is included by the current Linux CI `e2e/lafea-modeller*.spec.js` pattern when this branch is pushed. Linux CI has not been run on the local MP9 commit.

Use `npx playwright test e2e/lafea-modeller-prototype.spec.js`. Set `MP9_EVIDENCE` to an output folder to capture the editable model, packet, generated command, screenshot and timing report.
