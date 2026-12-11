# M01–M03 work report
## 0. PR Mission Control
| Mission | Source | Base | Branch | Stage |
|---|---|---|---|---|
| Linked assembly edits, multi-nozzle host, coordinated drawing | Owner approval after PR63 review | df1bd90abe09d80dc899b436c718824f0969ecb9 | work/m01-m03-parametric-modeller | 1 — implementation |
Handover: preserve native feature document, OCCT and WRC calculation. Highest risk is destructive shared-host edits. Next: implement atomic ownership and host cut chaining.
## 1. Mission and engineering intent
One feature graph, explicit assembly links and atomic edits. Do not change frozen calculator or merge. Browser execution requires CI or a checkout.
## 2. Mission status
| Work | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| M01 | P0 | IN_PROGRESS | 1 | source review |
| M02 | P0 | IN_PROGRESS | 1 | source review |
| M03 | P0 | IN_PROGRESS | 1 | source review |
## 3. Engineering item register
ISS-001 ownership; ISS-002 lost edits; ISS-003 unsafe deletion; ISS-004 multiple bores; RISK-001 kernel evidence not yet available.
