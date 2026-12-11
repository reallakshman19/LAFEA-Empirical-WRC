# PR Mission Control

Mission: M01–M05 local stress modelling, physical intent and interoperability.
Base: PR65 feat/modeller-layout @ fa2587839b1c6a64027c679581de6a2a0a575633 (unmerged).
Branch: work/m01-m05-local-stress
PR: pending; stage 1; engineering status IN_PROGRESS; next action: implement linked parameter editing and safe case transfer.

## Handover in 60 seconds
Preserve the original feature graph and empirical solver. Work on a stacked branch; no merge. Local runtime cannot clone GitHub in this environment.

## Mission and engineering intent
Single model, explicit engineering intent, separate empirical and FE consumers. No mocks or qualification gates.

## Mission status
M01 IN_PROGRESS; M02–M05 NOT_STARTED. No tests run.

## Engineering item register
DEC-001: stack from exact PR65 head, leave its branch unchanged.
RISK-001: native/browser execution requires CI or a real checkout.
ISS-001: generic edits must reuse linkedFeatureChanges to avoid stale bore and pad geometry.
ISS-002: cross-tab handoff needs isolated identities.
