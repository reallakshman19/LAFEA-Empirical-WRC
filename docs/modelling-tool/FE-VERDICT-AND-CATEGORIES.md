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

### The whole host is modelled

The model used to stop at a small round patch and hold it fast there, at most half the host's radius from the
attachment. That lowered the stress, and refining the mesh did not show it. The fine mesh at the attachment is as it
was. The mesh now carries on round the whole circumference and along the whole length, and the host is held fast at its
two ends. The page says how far away they are.

An optional box adds straight pipe beyond each drawn end. Use it for an elbow, or for a pipe drawn short. Blank means the
host ends as drawn. The mesh needs 1.4 times the fine mesh's radius on each side of the attachment.

### Are the ends far enough away?

The shown mesh is solved once more with both ends twice as far away, on straight pipe. If a number that is held to a
limit then changes by more than the meshes' own limit (5 %; 3 % for PL), its result reads "Moves with the ends" and is not
confirmed. There are two reasons this can happen: the ends are so near that they hold the shell round, or the pipe is so
long that its own bending between the ends matters. Draw the host to its real supports, or add straight pipe.

| Host (outside radius × wall, length), attachment radius | Highest PL + Pb, MPa | With the ends twice as far |
|---|---|---|
| Pipe 160 × 12, 1600 long, attachment 40 | 89.6 | 91.4 (+2.0 %) |
| Pipe 160 × 12, 6000 long, attachment 40 | 95.0 | 102.9 (+8.3 %): not confirmed |
| Pipe 505 × 10, 4000 long, attachment 55 | 100.4 | 110.1 (+9.7 %): not confirmed |
| Elbow 160 × 12, bend radius 480, attachment 40 | 88.7 | 88.8 (+0.2 %) |

(24 sectors. Loads: 8 kN and 0.9 kN·m on the first, second and fourth, 10 kN on the third.) These were run before the shell core's
repaired rotation rule became the default (docs/SHELL-NORMAL-ROTATION.md, PR 128); with it each number reads a little
differently.

### The limits

The same four optional boxes as above set the limits, and the results show the stress categories with their bars. A
nozzle takes Table 5.6's nozzle row, an attachment on an unopened pipe the welded attachment row. Internal pressure adds
p·Rm/T around and p·Rm/2T along on a straight pipe. **An elbow under internal pressure is held to no limit:** the app has
no sourced pressure stress for it, and the FE carries the external loads only. The attachment's own wall is not
classified.

## Which way a typed load acts

Owner's decision, 2026-12-23: loads typed in the modeller are the ones CAESAR II reports, on the pipe, everywhere. A
force along +z, out of the host, means the pipe pushes the attachment into the host. The WRC 537 screen and the FE beside
it already read them this way. The local shell FE used to put the typed load on the attachment as it was; it now puts the
reverse on it, forces and moments. Without pressure this turns the sign of every stress and changes no stress intensity;
with pressure it matters.

The native shell tools (meshes from outside) have boxes for what acts on the body itself. They keep that meaning, so a
saved case does not change, and are now labelled "on the body". Their "copy load" buttons put the reverse of the typed
load in them, and say so.

## Against the WRC 537 tab's FE

The same pipe (mean radius 200, wall 10, 800 long), attachment radius 30, one load at a time, the stress across the edge
where it is highest, in MPa. The signs agree for every load.

| Load | Tab's FE, 12 divisions | Local shell FE, 24 sectors | 48 sectors |
|---|---|---|---|
| P = 10 kN (side, around) | −111.7 | −91.9 | −104.7 |
| Mc = 0.5 kN·m (side, around) | 150.5 | 122.2 | 138.6 |
| ML = 0.5 kN·m (end, along) | −94.3 | −84.4 | −91.9 |

The two join the attachment differently (a solid plug in the tab, a tube on rigid offsets here), so they need not meet
exactly. The local FE comes from below: with a coarse mesh it reads low, which its convergence verdict shows.

## Not covered

The native shell route (meshes made outside the app and brought in) solves one mesh per file, so it is not judged.

## Checks

`scripts/lafea-modeller-fe-verdict-check.mjs` (17 falsifiers), `scripts/lafea-modeller-fe-whole-pipe-check.mjs` (18
falsifiers) and `e2e/lafea-modeller-fe-verdict.spec.js`.
