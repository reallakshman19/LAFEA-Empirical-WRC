# IIW Structural Hot-Spot Fatigue Screening (Roadmap 3.2)

Roadmap **step 3.2** adds a structural hot-spot fatigue screen to every calculator tab whose shell FE already reports IIW structural hot-spot stress:

1. **Pipe shoe** (`src/app/shoe/shoe-fe-panel.js`)
2. **Pipe trunnion** (`src/app/trunnion/trunnion-panel.js`)
3. **Branch connection** (`src/app/branch/branch-panel.js`)
4. **WRC 537 nozzle** (`src/app/wrc/wrc-panel.js`, round attachment)
5. **WRC 537 lug** (`src/app/wrc/wrc-panel.js`, rectangular attachment)

## Separation from step 1.2 and empirical checks

- The fatigue screen lives in its own panel section (`[data-role="fatigue-screen"]`, `src/app/fatigue/`) strictly separate from **step 1.2 code stress categories** (`docs/STRESS-CATEGORIES.md`) and from every **empirical calculation** (`Kellogg`, `WRC 537`, `ASME B31.3`, `EPRI TR-110996`).
- No existing frozen limit, tolerance, empirical stress, solver default, or convergence verdict is moved.
- For **Pipe shoe** (`total` components) and **Pipe trunnion / Branch** (`totalLongitudinal`), fatigue retains the global pipe beam bending stress per IIW structural hot-spot conventions, whereas Kellogg comparisons continue using the beam-subtracted local stress.

## Basis

All rules, equations, and partial factors follow:

> **IIW Recommendations for Fatigue Design of Welded Joints and Components**, A. F. Hobbacher, IIW-2259-15 (ex XIII-2460-13 / XV-1440-13), 2nd edition, Springer, 2016.

Every fatigue result names the document and applicable sections:

- **Method (§2.2.3 & §2.2.3.4 Eq. 2.7):** Type "a" surface stress linear extrapolation at `0.4·t` and `1.0·t` from the weld toe:
  `σ_hs = 1.67 · σ(0.4t) − 0.67 · σ(1.0t)`.
  Nozzle and lug ring meshes extract `0.4·T` / `1.0·T` tensors in `src/app/lafea/iiw-hot-spots.js` without changing existing WRC 537 `rows`.
- **Two-state stress range & direction (§2.2.3.1 Fig. 2.2-9 & §4.3):** Form the difference tensor `Δσ = σ(State 1) − σ(State 2)` between two user-entered load states (for example operating and shut-down). Select the principal stress range largest in magnitude if its axis is within `±60°` of the weld-toe normal (Fig. 2.2-9a); when outside `±60°`, use the normal range perpendicular to the weld toe `|Δσ_⊥|` (Fig. 2.2-9b).
- **Weld-detail curves per hot spot (§3.3.1 Table 3.3):** User-selectable per hot spot between **FAT 90** (load-carrying fillet weld toe) and **FAT 100** (full-penetration or non-load-carrying weld toe); the class used is shown on every hot-spot row.
- **S-N curves (§3.2 Fig. 3.1, §4.3.1 Eqs. 4.4–4.5, Fig. 4.1, Table 4.1 & Table 4.2):**
  - Up to the constant-amplitude knee point at `N_k = 10^7` cycles (`Δσ >= Δσ_k`):
    `N = 2×10^6 · (FAT_d / Δσ)^3`, with `m = 3.00`.
  - Beyond the knee (`Δσ < Δσ_k`):
    - **Constant amplitude:** horizontal CAFL cut-off (`N_allow = ∞`, usage `0`, verdict `Pass`).
    - **Variable amplitude:** Haibach modified Palmgren-Miner slope `m2 = 2·m1 − 1 = 5`, `N = 10^7 · (Δσ_k / Δσ)^5`, checked against allowable Miner damage sum `D_allow = 0.5` (§4.3.1 Table 4.1).
- **Thickness correction (§3.5.2.1 Eq. 3.6 & Table 3.6):** For `t_eff > 25 mm`, `f(t) = (25 / t_eff)^n` (`1.0` for `t_eff <= 25 mm`); default `n = 0.3` (as-welded T/cruciform/attachment toe), with `0.2` and `0.1` selectable. `f(t)` and `t_eff` are displayed on every row.
- **Mean stress (§3.5.1 Category III):** As-welded joints carry high tensile residual stress included in the S-N curves (`f(R) = 1.0`, no mean stress correction), stated on every result.
- **Partial safety factor `γ_M` (§5.3 Table 5.1):** User input (`FAT_d = FAT · f(t) / γ_M`), citing **IIW Table 5.1** (`1.0–1.40` by consequence and inspection strategy), with default **`1.0` explicitly labelled as a screening value**.

## Step 1.1 convergence gate

Each hot spot evaluates step 1.1 convergence (`src/core/mesh-convergence/verdict.js`) on its stress range across solved meshes. Any hot spot flagged **`NOT_CONVERGED`** or **`SINGULAR`** receives **no fatigue verdict** (`allowableCycles = null`, `usage = null`, verdict withheld) and displays only its step 1.1 flag.

## Checks & worked-example audit

- `scripts/wrc-fatigue-iiw-check.mjs`: reproduces the S-N formula to `<= 1e-9` at **FAT 90** and **FAT 100** for three stress ranges above the `10^7` knee and three below (constant-amplitude cut-off and variable-amplitude `m2 = 5`), verifies thickness reduction, `γ_M`, `±60°` principal/normal selection, and exercises all five shell-FE models end-to-end without moving frozen checks.
- `scripts/wrc-fatigue-iiw-falsifiers.mjs`: falsifies failed step 1.1 convergence (`NOT_CONVERGED` and `SINGULAR`) across core, HTML output, and all five FE models, proving no fatigue verdict is shown.
- `e2e/wrc-fatigue-screen.spec.js`: real-browser Web Worker checks across Pipe shoe, Pipe trunnion (3-mesh including step 1.1 gated rows), Branch connection, WRC Nozzle, and WRC Lug.
- **Published worked-example note:** Available project references (`IIW-1823-07`, Springer `IIW-2259-15` tables, `DNV-RP-C203` 2010, `ASME VIII-2` 2004, `CAESAR II CAUx Fatigue Analysis` 2018) were searched; no complete published worked numerical example using IIW structural hot-spot stress with verifiable primary geometry/load inputs and cycle count was found, so no synthetic external textbook example is claimed.

## Proposed Master Index row

No Master Index file lives inside this repository. Proposed entry (note unmerged draft PRs `#154` / `#155` also reference `ADV/FEA-44`):

| ID | Step | Scope | Status | Verification |
| --- | --- | --- | --- | --- |
| `ADV/FEA-45` | Roadmap 3.2 | IIW-2259-15 (2016) structural hot-spot fatigue screen across Pipe shoe, Trunnion, Branch, Nozzle, and Lug FE tabs, gated by step 1.1 convergence and separate from step 1.2 & empirical results | Draft PR | `scripts/wrc-fatigue-iiw-check.mjs`, `scripts/wrc-fatigue-iiw-falsifiers.mjs`, `e2e/wrc-fatigue-screen.spec.js`, full CI |
