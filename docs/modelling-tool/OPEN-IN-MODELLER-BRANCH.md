# "Open in modeller" for the Branch connection tab (roadmap 2.1)

The Branch connection tab checks a branch welded on a run pipe: B31.3's reinforcement for pressure, the i and k factors,
and its own shell FE. This link builds that branch in 3D in the Local modeller, runs the same FE there, and takes an edit
back.

## Use

1. On the Branch connection tab, press **Open in modeller**. The branch opens on its run, with its hole and its pad, and
   replaces the model there; one Undo brings that model back.
2. In the modeller, edit it as any model. **Run the branch shell FE** solves it on three meshes. The Results card then
   shows B31.3's reinforcement check for these sizes, with its bar; the FE's flexibility k and stress index C beside the
   EPRI TR-110996 and B31.3 Table D300 equations; and each number's convergence verdict and plot.
3. **Send the branch to the Branch connection tab** takes the sizes back. The tab lists what changed and can put its case
   back as it was. A size the tab had from its database then shows as overridden. The printed record is the tab's.

## What travels

| | Tab to modeller and back |
|---|---|
| Run | outside diameter, nominal wall |
| Branch | outside diameter, nominal wall, angle to the run |
| Pad | on or off, diameter along the run, thickness |
| Stays on the tab | pressure, temperature, material, S, E, W, Y, mill tolerance, corrosion |

- The tab asks for no lengths. The ones drawn are its shell FE's: the run 4 run diameters long, the branch 1.5 run
  diameters from the run's surface (longer where a slanting branch needs it). They do not come back, and nor does where
  the branch sits on the run.
- The pad is drawn round about the branch's own axis, its diameter along the run being the tab's. On a slanting branch
  its ring is therefore the tab's diameter times sin β.

## The FE is the tab's

The modeller has no solver, mesh or number of its own here. It puts the model's sizes into the tab's case and posts the
tab's own input to the tab's own solver (`src/app/branch/branch-fe.js`, in `branch-worker.js`). The numbers shown are the
second mesh's, as on the tab. The FE is a cross-check: it does not pass or fail the branch.

## Limits

- The FE takes a branch at 90 degrees only, as on the tab. A slanting one is drawn and goes back, and the FE says why it
  will not run.
- The drawing beside the 3D view shows every attachment square to its pipe. For a slanting branch the 3D view has the
  angle, and the page says so.
- An equal-size tee is not drawn, nor a branch whose bore is wider than the run's.
- A pad that would reach the side of the run, or is no wider than the hole, is not drawn. The page says so, and the pad
  stays on the tab and in the FE.
- The FE takes the corrosion from the tab. With nothing saved there it asks for it; a blank one is named, not read as 0.
- A load typed in the model is WRC 537's and is not used by this FE. The Method card offers this FE beside a square
  branch's method, not instead of it.
- Only a hollow round attachment on a straight pipe, with its own bore through the wall, goes back. Anything else is
  refused with its reason.

## Checks

- `scripts/lafea-modeller-branch-link-check.mjs`: 300 round trips with the drawn bodies measured, edits, refusals, the
  FE's input and numbers, the mesh shown and its verdicts, blank inputs, the Method card.
- `scripts/lafea-modeller-branch-link-falsifiers.mjs`: twenty-one breaks, each caught.
- `e2e/lafea-modeller-branch-link.spec.js`: the whole way in the browser, with the tab's numbers beside the modeller's, and
  a 45 degree branch's solids against hand volumes.

Pictures: `modeller-branch-2-1/`.
