# Native attachment validation worker reuse

Candidate `7d3a734` compared with compiled `2222ff4` on the same Windows Chrome 158.0.8127.108 laptop, viewport and 43-feature two-nozzle-and-lug fixture. Both builds used the [Phase 6 harness](ALPHA-Phase6-Modeller-Profile.md) in sequential fresh browser sessions. The source SHA-256 and final geometry/parameter changes matched. Single-session performance observations, not thresholds.

| Workflow | Samples per build | Baseline median / p95 | Candidate median / p95 |
| --- | ---: | ---: | ---: |
| Diameter save → exact geometry ready | 10 | 2,256 / 2,740 ms | 1,703 / 2,565 ms |
| Same comparison, edit 2–10 median | 9 | 2,258 ms | 1,699 ms |
| Load-only save | 10 | 87 / 100 ms | 96 / 130 ms |
| Change view tab | 30 | 53 / 81 ms | 50 / 67 ms |
| Open model → exact geometry ready | 7 | 1,978 / 5,570 ms | 2,490 / 6,518 ms |

Diameter edits were 24.5% faster at median and 6.4% faster at p95. The candidate launched one validation worker instead of ten; the first edit was cold and slower in this run (2,717 vs 2,207 ms). Initial model opens were slower/noisy (7.10/8.20 s maxima); the candidate uses the same opening path and no candidate worker was launched on model opens. Do not attribute or dismiss those observations without an interleaved larger sample. Both runs retained the committed geometry rebuild: each alternation constructed 13 bodies and reused three in the modeller's regular worker. No first-edit or startup speedup is claimed.

The editor still submits the same complete candidate plan to its isolated exact native worker and applies the same affected-body check. Committing still checks document and tolerance identity. Reuse is limited to successful validations in one model session. Rejected candidates, resets, worker failure, timeout, model replacement, settings changes and page exit discard the worker. Successful validation schedules worker release after 45 seconds of idle time. No production solver or validity criteria changed.

Nine Windows Chrome regressions passed across invalid geometry, repeated edits, exact mass properties after reversals, worker lifetime on model replacement, template reopening, WRC return and project recovery. Node lifecycle coverage separately checks concurrency rejection, stale replies, timeout and expiry. The next optimization target is the second native build, not relaxing preflight checks: test promotion of verified candidate geometry or reducing rebuild scope under exact model/tolerance identity.
