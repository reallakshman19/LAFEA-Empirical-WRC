# Roadmap 3.4 and 3.5: whole-vessel FE for interacting attachments, and meshing in the browser (scoping)

Agent ADV/FEA, 2026-12-23 (work-plan row ADV/FEA-44). A scoping note, no code: both steps are 5 working days or
more, 3.5 is research, and 3.4 was deferred by decision 14 (2026-12-03: one FE model per attachment). This says what
each needs, what exists, the options with a pick, and how each would be proved. Nothing here is built yet.

## 1. What exists

- **The shell core takes any triangle mesh.** `src/core/local-shell` (CST membrane + DKT bending, flat triangles,
  the repaired normal rotation rule since 2026-12-23) solves a canonical model of nodes, triangles, ties and loads. It
  does not care how the triangles were made.
- **Every tab meshes one attachment its own way**, structured: a square patch with rings round one hole (nozzle and
  lug), a saddle-line mesh (trunnion, branch), a pipe with plates (shoe). None can take a second hole.
- **The modeller's local shell FE** (roadmap 2.3) is also one attachment: sectors and rings round it.
- **The native route** (decision 23; a CI gate since roadmap 3.1) meshes the modeller's CAD with Gmsh outside the
  browser and solves a host with one attachment as paired shells. Its workspace format already lists joints as an
  array, but every case it has run has one.
- **Attachment spacing** is already screened on the vessel tab (an app advisory, not a WRC rule) by footprint
  distance.

## 2. The real dependency: a mesher that takes several holes

A whole-vessel model needs a host shell with several holes, each joined to its attachment. That is a meshing problem
first. So 3.5 (meshing in the browser) is the way to 3.4, not the other way round, unless 3.4 is built on Gmsh outside
the browser.

### Options for the mesher

1. **Pick: a 2-D constrained Delaunay mesher on the unrolled host.** A cylinder (and a cone) is developable: unrolled,
   it is a flat rectangle, and each attachment's footprint is a closed curve on it (the saddle intersection the
   trunnion and branch models already compute). Mesh the rectangle with the footprints as holes (constrained Delaunay
   with refinement to a size field: fine at each footprint, coarser away), roll it back up, and join each attachment's
   structured tube at its footprint, as the trunnion model joins its tube today. Pure JavaScript, small (a constrained
   Delaunay with Ruppert-type refinement is a well-known algorithm, about 1,000 to 1,500 lines), no new dependency or
   licence, and it runs in a Web Worker like every FE tab. Covers pipes and cylindrical shells with any number of
   round or rectangular attachments; heads and spheres need a mapped mesh later (not developable).
2. **Gmsh in WebAssembly.** One mesher for any CAD, the same one the native route uses. No supported browser build was
   found to rely on; building one is its own research project, and Gmsh's licence (GPL, with exceptions) would need
   your decision before it is shipped in the app.
3. **OpenCascade's own triangulation** (already in the app through replicad). Made for display: it sizes triangles by
   how far they stray from the surface, not by stress gradients, and gives long thin triangles at the footprints.
   Not fit for FE without a remesh, which brings back option 1.
4. **3.4 on the native route (Gmsh outside the browser).** Works for any CAD, but only in CI or on a machine with Gmsh,
   never on the page. Useful as the second code for option 1's benchmarks, not as the product.

## 3. Proposed steps, each its own draft PR and your yes

| Step | What | Done when | Effort |
|---|---|---|---|
| 3.5a | Constrained Delaunay mesher on a rectangle with closed-curve holes, size field, quality limits (least angle 20°, area ratio) | Mesh quality checks on 20 random hole layouts; the shell core's patch tests pass on its meshes; no structured-mesh tab changes | 2 to 3 d |
| 3.5b | Roll-up and footprint joining: one nozzle on a pipe meshed this way | The WRC 537 tab's nozzle FE (CAESAR II case) reproduced within 2 % on three meshes, with a Pass verdict (roadmap 1.1) | 1 to 2 d |
| 3.4a | Two or more attachments on one pipe, each with its loads | Two nozzles far apart (beyond 2.5·√(R·t) of each other) reproduce each single-nozzle result within 2 %; close together, CalculiX (already in CI) with the same two nozzles within 3 % at the hot spots | 2 to 3 d |
| 3.4b | On the vessel tab: "Solve the whole shell" beside the per-attachment FE, kept apart from WRC 537 (decision 8), with the interaction shown as the change from each attachment alone | Same verdicts on the page as in the checks; a browser test | 1 to 2 d |

About 6 to 10 working days in all. A published two-nozzle interaction case would be a better benchmark than CalculiX
alone; none has been found yet, so that is open.

## 4. Decisions for you

1. **Go ahead with option 1** (the in-browser unrolled mesher, 3.5a then 3.5b, then 3.4a and 3.4b), or keep 3.4
   deferred as decision 14 left it.
2. Whether whole-vessel FE results should ever change a verdict on the vessel tab. The pick is no: they sit beside
   WRC 537 and the per-attachment FE, as every FE number does today (your rule of 2026-11-28).
