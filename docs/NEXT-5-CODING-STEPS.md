# The next 5 coding steps (planned 2026-12-04)

> **Superseded 2026-12-06.** Steps 1–4 are merged (PRs #40–#43). The new plan (the empirical track, E2–E5 and a
> sphere benchmark) is in [HANDOVER-E1-SPHERES.md](HANDOVER-E1-SPHERES.md) §6. Step 5 (8.4) is parked behind it.

**Status: plan.** Each step starts only when the owner says yes (rule 3 in [AGENT-HANDOVER.md](AGENT-HANDOVER.md)).
Each one ends in its own branch and PR, and is merged only on the owner's words.

**Where this starts:** Phase 7 steps 7.1–7.3 are merged (PRs #36, #37, #38). These five steps finish Phase 7 and
take on Phase 8 from [PLAN-NEXT-3-PHASES.md](PLAN-NEXT-3-PHASES.md). That file has the background and the
reasons; this one is the working order, with what each step changes, how it is checked, and what it needs.

**Sizes:** S = under ½ day, M = 1–2 days, L = 3+ days.

| # | Step | Track | Size | Needs from the owner |
|---|---|---|---|---|
| 1 | 7.4: the benchmark page (read-only) — **merged, PR #40** | Empirical + FE, read-only | M | Given 2026-12-04 |
| 2 | 8.1 (PL-09): Kt from the convergence study — **merged, PR #41** | LAFEA | S | Given 2026-12-04 |
| 3 | 8.2: diagnose the distorted-Q8 finding — **merged, PR #42** | LAFEA core | M | Given 2026-12-05 |
| 4 | 8.3, first shape: plane strain in the plate form — **merged, PR #43** | LAFEA | S–M | Decision 15 given 2026-12-05 (plane strain first) |
| 5 | 8.4: direct solve for small shell models | LAFEA core (shell FE) | M | The go-ahead only |

**Empirical track (decision 16, 2026-12-05):** the owner asked that the WRC module lean on the bulletin, not on
FE. E1, spheres and heads from WRC 537 section 3, is **done** (PR #44; HANDOVER §3.3y).
Then, each on its own go-ahead: E2 Lamé pressure, E3 Kn/Kb from Appendix B, E4 allowables by load type, E5 an
optional "last point of the curve" mode. Step 5 (8.4) waits behind them unless the owner says otherwise.

**The rules for all five:**
- **FE and empirical stay apart.** Steps 2–5 are LAFEA or FE only, and change no WRC 537 number. Step 1 only
  reads frozen results.
- **Frozen results stay frozen.** No inherited check's hash or tolerance moves, unless the step says so and
  records why.
- **Use the recipe** in AGENT-HANDOVER §5.1 every time: node check, e2e spec (if there is UI), `ci.yml` lists,
  status page and its check, the four docs, the client-name grep, then a PR.

---

## Step 1. Phase 7.4: the benchmark page (read-only)

**Why:** the app's accuracy claims rest on a handful of frozen benchmarks, but a user can't see them. This
page shows each one, its result and the check that guards it, so an engineer can judge how far to trust the
calculator.

**What:** a "Benchmarks" section on the Status & roadmap tab (or a sub-page of it). One card per benchmark:
- **CAESAR II nozzle** (`validation/emp1/caux2017-wrc01f`): WRC 537 at the 8 points against CAESAR II's own
  table; within 2.0% at γ 48.
- **PV Elite WRC 297 reference** (`validation/emp1/pvelite28-wrc297-36in-nozzle`): what it checks and the
  agreement; FE / WRC 1.17 on the 36-inch example.
- **γ = 5 hand calculation** (`scripts/emp1-wrc-gamma5-full-table5-independent-handcalc.mjs`): exact, with Au
  = 72.67 MPa.
- **The γ sweep** (`validation/wrc-gamma-sweep`, PL-07): linear γ conservative at all 45 points, and log γ within
  8.1%.
- **The lug FE route** (`scripts/wrc-lug-fe-route-check.mjs`): FE / WRC at the middle of the edges, and the
  corner values that depend on the mesh.

Each card gives:
- the source, the quantity compared, the result and the tolerance;
- the check script's name, and whether it runs in CI;
- the date it was frozen.

**Files:**
- new `src/app/status/benchmarks.js`: pure, the card data plus the numbers it cites;
- `src/app/status/status-panel.js`: renders the cards;
- `status-content.js`: one line.

The card data holds **summary numbers only**: it never imports the frozen JSON into the first-load bundle.

**Checks:**
- new `scripts/wrc-benchmark-page-check.mjs`:
  - every benchmark's frozen file exists;
  - every number on a card matches its frozen JSON (or the check's own output, where there is no JSON);
  - every named check script exists, matches `check:all`'s pattern, and is not in `known-upstream-failures.json`.
- `e2e/app-status.spec.js`: the cards render, and the page still loads without the LAFEA workbench.

**Done when:**
- every listed benchmark has a card;
- the new check passes and is in `check:all`;
- the first-load size is still under 500 kB (now 283.3 kB);
- the status page and docs are updated, and decision 14's Phase 7 is marked done.

**Risk:** a card that claims more than its check shows. Keep each sentence to what the check asserts.

---

## Step 2. Phase 8.1 (PL-09): Kt from the convergence study

**Why:** today the plate form reports Kt from the finest mesh's peak stress, but the convergence study does not
look at that peak (KI-14). So Kt is not certified by the study itself.

**What:**
- **A mesh-profile option** that ties the hole-edge arc length to the mesh size h, so the hole edge refines with
  the mesh.
- **A study point on the hole edge** at the peak (θ = 90° for tension along x).
- The form then reports Kt from that point's converged value, with the study's state (PASS / not converged).

**Files:**
- `src/app/lafea/lafea-plate.js`;
- the mesh-profile contract in `src/workspace/`. This is upstream code: record the reason in HANDOVER and in
  the commit.

**Checks:**
- extend `scripts/lafea-plate-form-check.mjs`: on the plate-with-hole example, Kt from the study is within 1% of
  3.025 (Peterson, already used), and the state is PASS;
- `e2e/lafea-plate.spec.js`: the Kt line names the study.

This spec times out locally even on `main`; run it alone, and rely on CI.

**Done when:** KI-14 is closed on the status page, and no other frozen plate result moves.

**As built (2026-12-04):** a separate "Certify Kt" button rather than a change to the normal solve, and a new
check (`scripts/lafea-plate-kt-study-check.mjs`, about 5 minutes) rather than extending the plate-form check, so
neither the normal study nor its frozen results move. The Kt example passes (Kt 3.046, 0.7% from 3.025), but two
other plates do not, so KI-14 is **eased, not closed**: point readings move about 0.5% between nearby points, and a
steadier verdict needs an averaged reading at the hole edge. Details: HANDOVER §3.3v.

---

## Step 3. Phase 8.2: diagnose the distorted-Q8 finding

**Why:** one inherited check is KNOWN. In `lafea-plane-strain-bbar-lame-check.mjs` (Q8, strong distortion,
ν 0.3), probe LAME-R90-T30-SX converges in an oscillating way. Nobody yet knows why.

**What:** work out whether the cause is:
- (a) the probe's mapping on distorted elements;
- (b) stress recovery;
- (c) the element itself.

**Method:**
1. Write a diagnosis script in `scripts/` that runs the same mesh sequence.
2. Log, at each level, the probe's parent coordinates, the recovered and the raw Gauss-point stress, and the
   error against Lamé.
3. Swap one of (a), (b) or (c) at a time.

**Outcome, one of:**
- a fix in the relevant `src/core/local-continuum` or probe code, with the check passing and **no other frozen
  result changing**;
- a reclassification with evidence. For example, the error bound shrinks every level even though the sequence
  is not monotone; the check's KNOWN reason is then updated to say so.

**Done when:** a written diagnosis in HANDOVER §3.3 (a new section), and the check either passes or carries the
evidenced reason.

**Risk:** this is upstream core code. Any change must leave the Jacobi PCG default path and its evidence keys
unchanged (`scripts/lafea-pl08-ic0-pcg-check.mjs` pins them).

**As built (2026-12-05):** a reclassification with evidence (the owner's option 1); no code under `src/`
changes. The probe is pre-asymptotic: errors −5.3e-5, −6.0e-5, −2.1e-5 MPa on L2–L4 (at most 0.006% of σθ), the
Gauss-point errors fall about 10× per level, the mapping is exact, and with a fifth level it converges steadily.
The check stays KNOWN with that reason. Details: HANDOVER §3.3w.

---

## Step 4. Phase 8.3, first shape: plane strain in the plate form

**Needs decision 15 first:** which plate shapes come first. The proposed order is:
- (a) plane strain as an option;
- (b) an off-centre round hole;
- (c) two holes in a row;
- (d) a rectangular cut-out with a corner radius.

This step is (a) only, if the owner agrees.

**Why:** the plate form is plane stress only (KI-12). Thick plates and long bodies need plane strain, and the core
already has a plane-strain element with B-bar (used by the Lamé checks).

**What:**
- a "Plane stress / Plane strain" choice in the plate form;
- the solve routes to the plane-strain element;
- the results say which was used;
- σz is shown for plane strain.

**Files:**
- `src/app/lafea/lafea-plate.js`;
- `src/app/project/plate-store.js` and `project-file.js`: the new input. Old plate files must still open, as
  plane stress.

**Checks:**
- a frozen check against a closed form: a plate in uniaxial strain, or the Lamé thick cylinder already used
  upstream;
- the project-file round trip with the new field, and an old file opening unchanged;
- an e2e case;
- SI and US units.

**Done when:** KI-12 is updated (one more case covered), and the help text says when to pick plane strain.

**As built (2026-12-05):** decision 15 as proposed. Plane strain uses the core's displacement element
(`PLANE_STRAIN`, ν below 0.45), not B-bar: on the Kt example B-bar gave Kt 2.940 and a DIVERGENT study, the
displacement element 3.062 and a passing one (plane stress 3.047). The closed-form check is uniaxial strain. The
Lamé cylinder is not a plate-form shape. Details: HANDOVER §3.3x.

---

## Step 5. Phase 8.4: direct solve for small shell models

**Why:** the shell FE uses an iterative solver (IC(0) PCG) with tolerances loosened for some models (KI-11). A
direct solve for systems under a size bound would let those tolerances go back to the core's 1e-8, and make the
shell FE's answer less dependent on solver settings.

**What:** in `src/core/local-shell/solver.js`, use the envelope Cholesky (already used by the continuum fallback)
for shell systems under a size bound. Keep PCG for the rest.

This is opt-in or bounded. The Jacobi PCG default path and its evidence keys must not change.

**Checks:**
- the nozzle and lug FE checks (`wrc-nozzle-fe-check`, `wrc-nozzle-fe-shear-check`, `wrc-lug-fe-check`,
  `wrc-lug-fe-route-check`): every frozen FE value stays within its tolerance;
- a new check that the direct and PCG answers agree on the small models, and that KI-11's loosened tolerances can
  be tightened where the direct path runs.

**Done when:**
- KI-11 is updated or closed;
- run times are recorded before and after;
- `check:all` and the FE checks are green.

**Risk:** memory on the bigger lug meshes (the refined lug model already exceeds Node's default heap). Keep the
bound conservative and measure.

---

## After these five (not planned in detail yet)

- **The 8-point WRC / FE table in the app.** The 7.2 plan put it under the FE drawing. The reports have it now
  (7.3), but the app shows only the governing value per run.
- **Keep FE results with the project file.** Today they are lost on reload. This would need a decision, because
  the project file's sections are kept apart (decision 13).
- **Stage C, second half:** an automatic FE route where no empirical method applies, and one-click LAFEA meshing
  of canvas parts.
- **Stage D:** spheres and heads (needs the licensed bulletin's spherical curves), WRC 297 option, pressure stress
  at the opening, fatigue screening.
- **Waiting on the owner's data:**
  - PL-02, the lug benchmark;
  - PL-05, thin-plate lugs (EN 13445-3 or PD 5500);
  - more CAESAR II or PV Elite benchmarks.
