# Handover: the next 3 steps (2026-12-18, 21:10)

> **History, not instructions.** Kept for the record. Start from `docs/HANDOVER-PROMPT-2026-12-20.md` instead.
> Its three steps are done (#91, #92, #93 and #94), and so are the decisions it calls open, D2 to D5.

## Where things stand

- `main` is at cda061f. Merged today:
  - #88: the pipe shoe's shell FE beside Kellogg, and the weld in the modeller (5c2);
  - #89: the WRC 537 sphere's worked-example check, and the "Load directions" option;
  - #90: the ellipsoidal head's radius helper (ASME VIII-2 4.3.7.1).
- Branch `fix/wrc-worst-direction-search` is cut from origin/main. It has **no edits yet** and no PR.
- No PRs are open.
- Leave these untracked docs uncommitted: `docs/HANDOVER-NEXT-5-STEPS.md`, `docs/modelling-tool/MODELLER-PROTOTYPE-PLAN.md`, `docs/modelling-tool/MODELLER-PROTOTYPE-HANDOVER.md` and this file.
- The owner said "Start the fix PR" for step 1.

## The bug that step 1 fixes (unsafe, in #89)

The sphere's "Worst of every direction" makes every load positive, then adds |shear from V| and |shear from MT| at each point. That is the exact worst case only **without pressure**: reversing every load leaves each stress intensity unchanged only when there is no pressure. Pressure does not reverse with the loads, so with design pressure the option can fall below the true worst, and even below "As entered":

| Example | p, MPa | As entered | "Worst" option | True worst of the 64 sign combinations |
|---|---|---|---|---|
| SPHERE_NOZZLE | 0.5 | 60.37 | **42.43** | 60.37 |
| SPHERE_NOZZLE | 2 | 98.25 | **80.31** | 98.25 |
| HEAD_TRUNNION | 0.5 | 147.65 | 147.67 | **180.00** |
| HEAD_TRUNNION | 2 | 232.40 | 232.42 | **264.75** |

- The default, "As entered", is not affected, and neither is any job without pressure.
- `scripts/wrc-sphere-directions-check.mjs` proved the shortcut on pressure-free engine runs only, so it missed this.

**Cylinders.** Each figure is the worst sign combination against "As entered", over 40 random load sets per example:

| Example | No pressure | With pressure |
|---|---|---|
| 36" pad | ≤ 5 % | median +2.8 %, max **+22 %** |
| 10" trunnion | ≤ 0.1 % | median +7.8 %, max **+47 %** |
| gamma-5 example | ≤ 2 % | max +10 % |

So the cylinder needs the option too.

The probe scripts are in `D:\CodeE\_cache\cyl-dir\` (`probe.mjs`, `random.mjs`, `sphere-p.mjs`, `time.mjs`).

## Step 1: make "Worst of every direction" an exact search (the fix PR, on `fix/wrc-worst-direction-search`)

- **Where.** `src/app/wrc/wrc-calc.js` `calculateWrc537` (one shell location, any shell):
  - Rename the present body `calculateWrc537One`.
  - In WORST mode, run every sign combination of the non-zero loads (up to 2^6 = 64), with the pressure as entered.
  - If any combination is not ok, return that result (fail closed).
  - Otherwise keep the combination with the highest code-check ratio when there is an allowable, or the highest stress intensity when there is not.
  - Its warning names the signs that govern. On a sphere, use `WRC_SPHERE_LOAD_NAMES` (P, V2, V1, M1, M2, MT).
  - With a pad, each location searches on its own, which is exact per location.
- **Sphere.** In `src/app/wrc/wrc-sphere-calc.js` line ~266, stop passing `directions: loadDirectionsMode(input)` to the engine; pass AS_ENTERED.
  - Keep the engine's own WORST: it is exact for its pressure-free output, and its check proves that. But say in its doc comment that the calculator searches instead.
  - Remove the WORST warning at line ~298; the new search writes its own.
  - Rewrite `WRC_LOAD_DIRECTIONS_HELP` and `WRC_LOAD_DIRECTIONS_TEXT`: every direction is tried and the worst kept, with the pressure as entered.
- **Speed.** One location takes 0.1 ms (sphere), about 1.5 ms (round cylinder) or 4.6 ms (rectangular), so 64 runs cost up to about 0.3 s per location and case. If many attachments or cases make the screen slow:
  - superpose instead: run each load alone once (6 runs), then sum the rows with the signs, add the pressure stress and take Tresca;
  - otherwise run only the non-zero loads' combinations.

  Time a 10-attachment vessel before choosing.
- **Check.** `scripts/wrc-sphere-directions-check.mjs` currently tests `warnings.includes(WRC_LOAD_DIRECTIONS_TEXT)` and the report row. Update it, and add a brute-force test through `calculateWrc537Cases`:
  - sphere and head, at p = 0, 0.5 and 2;
  - WORST must equal the largest of the 64 runs and never fall below "As entered".
  - The table above is the regression.
- **Falsifiers.** Add these: the pressure-free shortcut put back; the search skipping a load; a failing combination ignored; the governing signs not named.

## Step 2: the same option for cylinders (same PR, or a second one if step 1 is big)

- **Panel.** `src/app/wrc/wrc-panel.js` ~line 547: `host.querySelector('[data-role="load-directions"]').hidden = !sphere;` becomes always shown.
- **Help.** Drop "Sphere and heads" from the help.
- **Report.** `src/app/wrc/wrc-report.js` ~line 345 drops the `sphere &&` from the `report-load-directions` row.
- **Checks.**
  - Today's check asserts that a cylinder is untouched by the choice. Turn that into: a cylinder in WORST equals the brute force, and "As entered" is unchanged.
  - e2e `e2e/wrc-sphere.spec.js` "load directions" test: the choice is now visible on a cylinder too, so move or extend the test.
- **Docs.** Add a HANDOVER.md section (next number after §3.3zz8) that names the #89 bug plainly, with the table above.
- **Gates.**
  - `node scripts/run-all-checks.mjs wrc-` and `project`;
  - the chunked eslint from ci.yml;
  - `npx vite build`, then `node scripts/bundle-size-check.mjs` (`npm run` fails here with "Could not determine Node.js install directory", so call the tools directly);
  - the wrc and app-project e2e specs with `PLAYWRIGHT_BROWSERS_PATH=D:/CodeE/_cache/ms-playwright PLAYWRIGHT_SERVER_PORT=5193`;
  - `scripts/shoe-confidentiality-check.mjs`.

  Then commit, push, open the PR, call get_status, and merge only on the owner's word with `--match-head-commit`.

## Step 3: the next item from the WRC 537 hemisphere guide (the owner picks)

The guide itself is never committed; its text is in `D:\CodeE\_cache\wrc537-guide\`. Remaining items:

- **Max-stress curves option.** The data is already in `emp1-wrc537-spherical-data.generated.js` (e.g. "My(max)"), unused by the engine.
- **Shear check.** About 0.6·S on the shear stress.
- **Nozzle-side Appendix B factors.** Kn and Kb with h = 2·r0. `appendixBTension` and `appendixBBending` already take r/h.

Pick: max-stress curves. They are the guide's main extra for spheres, and the data is already there.

Owner decisions still open:
- D2–D5 (shoe tables, the 316L row, shoe temperature, pipe Sh);
- pads in WRC;
- #66;
- free space on C:.

## Standing rules (short)

- **Branches and merging:** a branch and PR for every change; never push to main; merge only on the owner's word, with `--match-head-commit`; never auto-merge.
- **Separation:** keep FE and empirical apart.
- **What never goes in the repo:**
  - the WRC bulletin, CAESAR/PV Elite PDFs, or the guide PDF;
  - the shoe workbook or its names;
  - Drive links.
- **Every message to the owner:** plain words, my pick with a one-line reason, and the OTM header.
- **Checkpoint:** update memory `checkpoint-latest.md` at the end of every task.
