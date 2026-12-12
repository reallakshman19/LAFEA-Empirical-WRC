# Native solid mesh preparation (optional external tool)

Consumes the existing modeller **STEP + engineering JSON package** with Solid domain selected. This is a separate meshing process, not an in-browser dependency or solver. Install Gmsh in a dedicated environment (Gmsh distribution licensing applies; it is not bundled into the app).

```sh
python -m venv .venv
# activate the environment; install system OpenGL/GLU runtime if required
python -m pip install gmsh==4.15.2
python tools/lafea-mesh/native_solid_mesh.py local-stress-mesh-preparation.json --output mesh-output --sizes 4 2 1 --distance-tolerance-mm 0.001 --measure-relative-tolerance 0.0001
```

Sizes/tolerances shown are example explicit choices, not production defaults. Each selected body is meshed separately using linear tetrahedra; .msh and neutral JSON contain real mesh connectivity. Region STEP faces are imported independently and compared to boundary faces using area, center, bounding box and bidirectional trimmed-surface projection; ambiguous matches remain unresolved. This does not establish general Boolean topology history or interbody conforming/welded connectivity. The manifest is revision-bound and records per-body/density failures; source package remains authoritative for engineering assignments, resultants and interfaces. Explicit support and pressure intents may be discretized onto their mapped faces. This is not solver application, shell midsurface meshing, or evidence of solver compatibility.

### Return an actual solid mesh to the modeller

After export, expand **Mesh → Prepare mesh geometry → Gmsh command and density sweep**. Run **Generate the solid mesh**, choose the base size under **Density to return**, then run **Package one density for return**. Both commands use the same original packet and mesh output. Open the assembly JSON from the named return folder using **Go to mesh inspection → External mesh handoff**. The raw per-body mesh JSON and manifest are not the files for that picker.

For physical correspondence, enter an explicit **CAD/mesh spatial tolerance** appropriate to the tessellation and the engineering question. Source linkage plus a volume/area check alone does not prove that the right faces came back. The displayed spatial comparison is a finite tessellation witness, not proof of structural coupling or a solved stress field.

The existing Chromium geometry benchmark exports 24 actual trimmed STEP solids and 20 native attachment region references. CI runs 3 explicit sizes, independently audits tetrahedral signed volumes, exterior connectivity, physical boundary area and body ownership, and uploads source, mesh and audit evidence. These 72 solid meshes are attachment-body tests, not coupled vessel/attachment assemblies. The diagnostic is advisory, not an application admission gate. Inspect the diagnostic logs and artifact; a green overall CI is not proof that the advisory mesh diagnostic passed.

### Native shell density sweeps

With an existing shell CAD packet or embedded mesher job, pass explicit `--sizes` and `--area-relative-tolerance`. For multiple densities, the return index identifies independently importable `shell-return-batch-00.json`, `-01.json`, etc. Import one variant at a time; per-body overrides are reused in every variant. The per-variant joint manifest records actual pair station correspondence. Missing bodies remain in the index and are never replaced by a different mesh density. A single density retains `shell-return-batch.json`. Read `shell-return-index.json` from the current run; do not mix files from older runs. The current matching-loop shell coupling requires a host boundary trace, not a general interior welded attachment on an intact wall. Draft CAD and mesh export remain available.
