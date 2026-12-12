# Phase 8: promote exact candidate geometry

The validator and committed modeller use the same native kernel. The validator now evaluates the exact solid and region requests. After the normal atomic edit commits, the modeller compares the actual geometry plan, region requests and tolerance input strings against the validated signature. It takes the single-use receipt only while that worker is idle and the response has no diagnostics. The accepted worker becomes the modeller's live native worker; an idle former live worker can become the next validator. A mismatching or advisory-bearing receipt follows the normal rebuild path, rather than transferring old evidence. Native picks are keyed by worker namespace as well as local body generation. No solver, geometry validity criteria, or export format changed.

## Paired Windows Chrome results

Compiled baseline `7d3a734` and candidate `73a1928`. Same headless Windows Chrome, laptop, 1440×900 viewport and existing 43-feature two-nozzle-and-lug vessel. Ten diameter saves per pattern per build. The two patterns were run in reverse build order relative to each other. Measured from Save to exact geometry ready; medians include the first edit.

| Diameter pattern | Baseline p50 / p95 | Candidate p50 / p95 | Post-save rebuilds |
| --- | --- | --- | --- |
| New diameter values, then restore original | 1,720 / 2,256 ms | 894 / 1,400 ms | 10 → 0 |
| Alternate the same two diameters | 1,719 / 2,293 ms | 112 / 823 ms | 10 → 0 |

The first row is representative of exploring dimensions; its median fell 48%. The second row is a cache-hit case: after the first change, both exact versions were already held by the two workers. Do not generalize 112 ms to novel geometry. The first edited model was ready in 1,400 ms versus 2,240 ms in the varied run. No startup gain is claimed. No change to load values, final topology, or fixture identity was observed; both builds made the existing default case name explicit.

Nine Windows Chrome checks covered invalid-edit rollback, exact volume parity, repeated candidate admission, stale WRC returns, and saved project reopening. The repeated-edit test also exported original native STEP bodies and named host faces from the newly live worker with zero bodies constructed. The separate vessel correctness replay checked the 24 WRC values against the direct calculator. Node checks covered receipt identity and single use, standby rotation, cancellation, expired workers and stale replies.

Use `scripts/profile-modeller-multi-attachment.mjs --pattern unique` for varying dimensions or `--pattern alternate` for the two-value cache-hit example. The raw receipt records adoption and post-save pending events separately.
