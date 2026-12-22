# "Open in modeller" for a lug on the WRC 537 tab (roadmap 2.1)

WRC 537 gives no result for a rectangular attachment with torsion, with a moment on a non-square footprint
below γ 15, or with a term's β outside its curves. The WRC 537 tab then marks the lug "FE only": its own shell FE still
solves it. This link builds that lug in 3D in the Local modeller, runs the same FE there, and takes an edit back.

## Use

1. On the WRC 537 tab, select a lug and press **Open in modeller**, beside the attachment buttons. (It shows for a
   rectangular attachment on a cylinder.) The lug opens on its shell and replaces the model there; one Undo brings that
   model back.
2. In the modeller, edit it as any model. **Run the lug shell FE** solves it on three meshes. The Results card then shows
   why WRC 537 does or does not cover it, the stress at the eight points with each one's convergence verdict and plot,
   the stress categories against the tab's allowables with their bars, and the stress around the lug.
3. **Send the lug to the WRC 537 tab** takes the sizes and place back. The tab lists what changed and can put its vessel
   back as it was. The printed report is the tab's.

## What travels

| | Tab to modeller and back |
|---|---|
| Shell | outside diameter, nominal wall, length |
| Lug | length along the shell, width around it, distance from the end, angle |
| Stays on the tab | corrosion, loads, pressure, allowables, Kn and Kb, pad |

- The shell is shared: a changed shell size changes it for every attachment on the tab, and the list says so.
- The lug goes back into the attachment it came from, also when another one is selected meanwhile. A lug built in the
  modeller goes into the selected one, if that is rectangular.
- The tab's lug has no height. The one drawn is for the picture only.
- A blank shell length or position is drawn as the FE takes it (8·Rm long, the lug half way). It comes back blank unless
  it was edited.

## The FE is the tab's

The modeller has no solver, mesh or number of its own here. It puts the model's sizes into the tab's vessel and posts the
tab's own message to the tab's own solver (`src/app/lafea/lug-shell.js`, in `nozzle-worker.js`). The numbers shown are the
second mesh's, as on the tab. The check compares that message for five lugs and solves two of them both ways, one at
γ = 5, comparing every number to 1e-9; they are equal.

## Limits

- A rectangular pad is not drawn. It stays on the tab, and the FE checks its edge, as the tab does.
- The loads are those of the load case selected on the tab, never one typed in the model.
- Where the WRC 537 tab cannot run its FE (γ outside 5 to 300, a length rule, a pad input), neither can this link; it
  gives the tab's reason.
- Only a lug square to a straight pipe and in line with it goes back. Anything else is refused with its reason.
- Many of this FE's numbers do not pass the three-mesh check, even where they move by less than 1 %: they go up and down
  between meshes. That is the tab's own verdict, shown as it is.

## Checks

- `scripts/lafea-modeller-lug-link-check.mjs`: 120 round trips, blanks, edits, refusals, the FE's message and numbers.
- `scripts/lafea-modeller-lug-link-falsifiers.mjs`: nineteen breaks, each caught.
- `e2e/lafea-modeller-lug-link.spec.js`: the whole way in the browser, with the tab's numbers beside the modeller's.

Pictures: `modeller-lug-2-1/`.
