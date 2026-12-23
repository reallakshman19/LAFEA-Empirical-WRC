# FE verdict and stress categories in the modeller (roadmap 2.3)

The modeller has two shell FE runs of its own. Both now solve three meshes and show the app's one convergence verdict
beside each number. The number shown is still the one from the mesh you asked for.

## The meshes

The judging meshes have three quarters and one and a half times the divisions you asked for, the steps between the
WRC 537 tab's own three meshes (12, 16 and 24 divisions per side). A mesh too coarse to have a coarser neighbour is not
judged, and the page says how many divisions would do. You can stop the judging: the numbers stay, marked not judged.

## Shell FE beside WRC 537 (round attachment on a straight pipe)

This is the WRC 537 tab's FE, which models the whole pipe. Its results now have the eight points with their verdicts,
and the stress categories of `docs/STRESS-CATEGORIES.md` with a bar for the share of each limit used.

Four optional boxes on the feature set the limits: load type, allowable stress S, S_PS and the occasional factor k.
A blank S, or a blank k for an occasional load, reads INPUT REQUIRED and the stress is held to no limit. S is typed for
now: the shared table of allowable stresses is not in the app yet.

## Local shell FE (hollow attachment on a pipe or elbow)

It shows the host's stress at four places on the attachment's edge, on both surfaces and mid-wall, read the way the
WRC 537 tab's FE reads its eight points.

**It is held to no limit.** This model clamps the host at the edge of a small patch, at most half the host's radius
away. A clamp that near lowers the stress, and refining the mesh does not show it. In the WRC 537 tab's FE, on a pipe of
500 mm mean radius and 10 mm wall with a 50 mm radius attachment and 10 kN radial load (12 divisions, 8 rings), the
highest stress at the eight points depends on the distance to the clamped ends:

| Clamped ends from the attachment, mm | Highest stress around the pipe, MPa | Before 2026-12-22 |
|---|---|---|
| 240 | 82 | 79 |
| 500 | 102 | 101 |
| 1000 | 116 | 117 |
| 2000 | not solved: its iterative solver stops 20 % short of its own target | 131 |

The first column is with the shell core's repaired rotation rule (docs/SHELL-NORMAL-ROTATION.md). At 2000 mm on this
coarse mesh the IC(0) solve now stops at a residual of 0.0061 against its tightened target of 0.0051 (the qualified
tolerance is 0.51); the Jacobi solver finishes it. With the tab's default mesh a 50 mm nozzle on this pipe does not solve
at 8 radii long with either rule.

It could be held to limits once its patch reaches far enough. That changes the FE model, so it is the owner's decision.

## Open question: which way a typed load acts

The WRC 537 calculation, and the FE beside it, take a typed load as a piping program reports it at a restraint (on the
pipe), as the CAESAR II check case does: +z pushes the attachment into the host. The local shell FE applies the same
load to the attachment itself: +z pulls it out. Without pressure this only changes the sign of every stress, so no
stress intensity is affected. With pressure it would matter. The local shell FE has no pressure, and its page says which
way its load acts. Which rule the modeller should use throughout is the owner's decision.

## Not covered

The native shell route (meshes made outside the app and brought in) solves one mesh per file, so it is not judged.

## Checks

`scripts/lafea-modeller-fe-verdict-check.mjs`, its 17 falsifiers and `e2e/lafea-modeller-fe-verdict.spec.js`.
