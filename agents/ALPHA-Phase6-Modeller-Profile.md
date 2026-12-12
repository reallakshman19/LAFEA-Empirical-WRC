# Phase 6: multi-attachment modeller profile

## Baseline

Production-built `2222ff4`, installed Windows Google Chrome 158.0.8127.108 in headless mode, 1440×900, one browser session, one workload at a time. The existing guided benchmark is an editable vessel with two nozzles and one rectangular lug: 43 features, including 12 region references and three WRC cases. No substitute geometry or browser stubs were used. Fixture SHA-256: `75c5aeff109f3984f54dc3f1543d9e54751a0da5a70675a6a58b2aafdf3e5bfe`.

| Operation | Samples | Median | p95 | Max |
| --- | ---: | ---: | ---: | ---: |
| Open saved model → exact geometry ready | 7 | 1,962 ms | 1,981 ms | 1,982 ms |
| Change only N1 signed force → saved | 10 | 104 ms | 162 ms | 174 ms |
| Change N1 diameter → exact geometry ready | 10 | 2,216 ms | 2,759 ms | 2,771 ms |
| Model / Mesh / View Result tab switch | 30 | 43 ms | 56 ms | 65 ms |
| Open WRC case → governing value in calculator | 4 | 171 ms | 198 ms | 201 ms |
| Send WRC result → modeller acknowledgement | 4 | 85 ms | 176 ms | 192 ms |

Open-model measurements start after navigating to the modeller, using fresh browser contexts; they are not network cold-start measurements. Wall times include Playwright input/wait overhead. The WRC popup timings are wall time; CDP main-thread metrics in the raw JSON are for the modeller tab only. Browser task durations, worker lifetime and the production worker round-trip measure different intervals and should not be used interchangeably. p95 is linearly interpolated and descriptive only at these sample sizes. No FPS, memory, CPU utilization, stress convergence or scale limits are claimed.

## Finding

A diameter edit starts a fresh native validation worker before committing. The preflight submits the **full solid plan** with no region queries, then only checks required affected outputs; it disposes of the worker. The normal model update subsequently submits the new plan with regions to its separate geometry worker. Across all 10 edits the validation worker lived for a median **1,144 ms** and the committed worker round trip took **838 ms**, with **13 constructed, 3 reused** on every edit. Modeller main-thread script and layout took medians of **19 ms** and **11 ms** respectively. This identifies native preflight plus rebuild as the primary delay; it does not attribute the entire preflight time to worker startup. On open, the native round trip alone had a 1,371 ms median. After returning to both original diameter and original signed force, the saved topology matched exactly; the only serialized field change was the existing editor making the previously implicit `N1-wrc` case name explicit.

A separate Windows Chrome replay built the vessel from blank, ran all three cases and matched all 24 stress points exactly against the existing direct WRC benchmark. This verifies the transfer, not independent physical validation.

## Next engineering change (not implemented)

Start with a reusable, isolated candidate-validation worker or a dependency-scoped validation plan. Compare these alternatives before adopting production code; retain the atomic commit guard, all affected body checks, model/tolerance identity and stale reply rejection. Never replace exact checks with analytic approximations. Run the same benchmark on unchanged hardware with a minimum of 10 diameter edits, include the existing invalid-geometry, undo/redo and independent WRC parity tests, and compare exact output and p50/p95. Tab UI and solver tuning are lower priority on this evidence.

## Reproduce

Use the compiled modeller preview for the revision under test and the corresponding user-authored `two-nozzles-and-lug.local-stress.json`. Set `TEMP` and `TMP` to the existing D: evidence location before launching Chrome.

```ps1
node scripts/profile-modeller-multi-attachment.mjs --url http://127.0.0.1:5332/ `
  --model $fixture --out $receipt --revision 2222ff4 --opens 7 --edits 10
```

The command creates raw per-operation samples, kernel counts, observed worker lifetimes, long-task observations, and fixture identity. There are no timing pass gates or production instrumentation changes.
