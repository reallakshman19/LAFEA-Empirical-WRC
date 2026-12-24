# The native mesh route as a CI gate, its density sweep judged (roadmap 3.1)

Agent ADV/FEA, 2026-12-23 (work-plan row ADV/FEA-44). Workflow: `.github/workflows/native-mesh.yml`. Code:
`src/app/modeller/native-density-verdict.js`, used by `scripts/lafea-native-paired-fe-matrix.mjs`. Check:
`scripts/lafea-native-density-verdict-check.mjs` (in `check:all`).

## Before

The local modeller's native route (decision 23) takes CAD from the modeller, meshes it with Gmsh outside the app,
returns the meshes to the browser and solves the paired shell model. Its CI steps were diagnostics: every command
ended in `|| echo '... inspect actual output'` and every step had `continue-on-error`, so the job was green whatever
happened (docs/HANDOVER.md §3.3zl, §3.4). The paired FE solved each family and joint on three mesh densities, and
only printed the peaks side by side as "observed ideal-joint peak sensitivity".

The last run before this change (weekly, 2026-12-21, main 1d632a1) printed none of those fallback messages: every
step that is now a gate passed on its own merits. One browser test was flaky there (the modeller page reloaded during
`lafea-modeller-stage26.spec.js`) and passed on its retry, which CI allows (two retries).

## After

1. **A gate.** No `|| echo`, no `continue-on-error`. Each step still runs after an earlier one fails
   (`if: always()`), so one run shows every failure, and the job fails if any step does.
2. **When it runs.** On a pull request that changes the route (tools/lafea-mesh, the modeller's native, mesh and
   physical-shell modules, the native scripts and browser tests, the shared convergence module, the workflow), on a
   pull request labelled `native-mesh`, by hand, and weekly. A small `paths` job decides; it is cheap.
3. **The density sweep feeds the verdict (roadmap 1.1).** For each of the six families and joints (cylinder, elbow,
   sphere; penetration and external), the three solves at 8, 6 and 4 mm are judged with the app's own
   `judgeConvergence`:
   - the strain energy of the first signed load case: a smooth number, the core's energy limit (2 %);
   - the peak von Mises stress beside the ideal joint: a sharp corner, so judged as one (never Pass; Singular when it
     grows on every mesh).
   The verdicts are printed (`native density verdict ...`) and written to `paired-fe-matrix.json` as
   `densityVerdicts`.
4. **What fails the gate** (`--gate`): a family and joint missing, a density not solved, fewer than three densities,
   an energy that cannot be judged, or an energy that diverges. An energy that converges slowly or goes up and down is
   reported with its verdict and does not fail the gate: the gate guards the route; the verdict says how far its answer
   can be trusted. These rules were written before the gate first ran in CI.

## Not done

- The browser still imports one density at a time; the modeller's page does not show these verdicts. They are in
  CI only.
- Making the job a required check for merging is a repository setting (branch protection), the owner's to change.
- The solid (tetrahedral) and conformal routes have no FE, so there is nothing to judge there: their mesh audits are
  gated as they are.
