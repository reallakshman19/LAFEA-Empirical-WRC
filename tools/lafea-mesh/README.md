# Native solid mesh preparation (optional external tool)

Consumes the existing modeller **STEP + engineering JSON package** with Solid domain selected. This is a separate meshing process, not an in-browser dependency or solver. Install Gmsh in a dedicated environment (Gmsh distribution licensing applies; it is not bundled into the app).

```sh
python -m venv .venv
# activate the environment; install system OpenGL/GLU runtime if required
python -m pip install gmsh==4.15.2
python tools/lafea-mesh/native_solid_mesh.py local-stress-mesh-preparation.json --output mesh-output --sizes 4 2 1 --distance-tolerance-mm 0.001 --measure-relative-tolerance 0.0001
```

Sizes/tolerances shown are example explicit choices, not production defaults. Each selected body is meshed separately using linear tetrahedra; .msh and neutral JSON contain real mesh connectivity. Region STEP faces are imported independently and compared to boundary faces using area, center, bounding box and bidirectional trimmed-surface projection; ambiguous matches remain unresolved. This does not establish general Boolean topology history or interbody conforming/welded connectivity. The manifest is revision-bound and records per-body/density failures; source package remains authoritative for engineering assignments, resultants and interfaces. No pressure/load mapping, shell midsurface meshing, or solver compatibility implied.

The existing Chromium geometry benchmark exports 24 actual trimmed STEP solids and 20 native attachment region references. CI runs 3 explicit sizes, independently audits tetrahedral signed volumes, exterior connectivity, physical boundary area and body ownership, and uploads source, mesh and audit evidence. These 72 solid meshes are attachment-body tests, not coupled vessel/attachment assemblies. Since roadmap 3.1 (2026-12-23) these steps are a CI gate in `.github/workflows/native-mesh.yml`: a failed step fails the job, and the paired shell FE's three densities are judged by the app's convergence verdict (docs/NATIVE-MESH-GATE.md). It is a gate in CI, not an application admission gate: the browser still imports one density at a time.

### Native shell density sweeps

With an existing shell CAD packet or embedded mesher job, pass explicit `--sizes` and `--area-relative-tolerance`. For multiple densities, the return index identifies independently importable `shell-return-batch-00.json`, `-01.json`, etc. Import one variant at a time; per-body overrides are reused in every variant. The per-variant joint manifest records actual pair station correspondence. Missing bodies remain in the index and are never replaced by a different mesh density. A single density retains `shell-return-batch.json`. Read `shell-return-index.json` from the current run; do not mix files from older runs. The current matching-loop shell coupling requires a host boundary trace, not a general interior welded attachment on an intact wall. Draft CAD and mesh export remain available.
