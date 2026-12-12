# Alpha A5: Solid Gmsh export, return and physical face audit

Base: A4 `2a74c78`. The user path in **Mesh → Prepare mesh geometry → Gmsh command and density sweep** now supplies both existing CLI steps: generate the mesh, then package the selected base size. **Go to mesh inspection** opens the right importer and the instructions identify the assembly JSON to open. Changing the model or export setup clears both recipes. The file picker permits reselecting the same file for a new audit. Nothing installs, runs Gmsh, applies supports, or solves stresses in the browser.

## Reproduction

Use the existing Windows Chrome MP8 and MP9 journeys to export real STEP packets, with `MP8_EVIDENCE` and `MP9_EVIDENCE` pointing respectively at the `pipe` and `nozzle` folders of a new evidence root. Run the captured `gmsh-command.txt`, then run the corresponding captured `gmsh-return-commands.txt` lines in the same directories using the repo’s scripts and the Gmsh Python environment. Set `A5_EVIDENCE` to the evidence root and run `e2e/lafea-modeller-gmsh-roundtrip.spec.js` with Windows Chrome. This optional test consumes only actual outputs from the external tool.

## Measurements

| Geometry / base size | TET4 elements | Support nodes | Pressure nodes | Maximum regional distance |
| --- | ---: | ---: | ---: | ---: |
| Straight pipe / 8 mm | 1,189 | 49 | 188 | 0.406 mm |
| Straight pipe / 6 mm | 1,765 | 84 | 271 | 0.305 mm |
| Straight pipe / 4 mm | 3,955 | 148 | 562 | 0.142 mm |
| Penetrating nozzle with host / 24 mm | 4,030 + 224 | 163 | 597 | 0.993 mm |

Real Gmsh 4.15.2, Windows Chrome on D:, four return bundles and five body meshes. All ten returned physical region checks were corroborated by the finite CAD witness. Independent checks showed restrained nodes on the start plane and pressure nodes at the actual 14 mm or 90 mm bore radius. Local median edge lengths on the straight-pipe start face decreased from 4.171 to 3.011 to 2.069 mm. Explicit spatial tolerances for these test fixtures were 0.6 mm and 3 mm respectively, not application defaults. Maximum whole-body witness distance for the nozzle fixture was 2.6655 mm. Loads were discretized without solver application or added end thrust.

## Negative checks and scope

- An edited pipe length invalidates the earlier mesh binding; its exported engineering groups remain unbound.
- Replacing the nozzle host's start/end triangle groups with the actual opposite-end groups keeps the same model, references and CAD area. The physical comparison flags both regions roughly 300 mm out of place and unbinds the host, while the attachment remains independently corroborated. The tolerance bound accounts for the small in-plane component of the finite Euclidean distance.
- Separate body meshes have no established common interface, overlap clearance, weld/contact coupling or solver readiness. This is not a mesh convergence or design stress study. Prototype WRC handoff stayed at 17.702330212 MPa. A4 persistence regression rechecked the 36-inch nozzle and 10-inch trunnion; projects still do not archive FE meshes or contours.
