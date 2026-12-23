# "Open in modeller" for the Pipe trunnion tab (roadmap 2.1)

WRC 537 does not cover a trunnion with β above 0.5 or a pipe with γ below 5. The Pipe trunnion tab has its own shell FE
for those. This link builds that trunnion in 3D in the Local modeller, runs the same FE there, and takes an edit back.

## Use

1. On the Pipe trunnion tab, press **Open in modeller**. The trunnion opens on its pipe and replaces the model there; one
   Undo brings that model back.
2. In the modeller, edit it as any model. **Run the trunnion shell FE** solves it on three meshes. The Results card then
   shows why WRC 537 does or does not cover it, the FE beside Kellogg, Kellogg's ratio to the allowable, and each
   number's convergence verdict and plot.
3. **Send the trunnion to the Pipe trunnion tab** takes the sizes back. The tab lists what changed and can put its case
   back as it was. The printed record is the tab's.

## What travels

| | Tab to modeller and back |
|---|---|
| Pipe | outside diameter, nominal wall |
| Trunnion | outside diameter, wall (0 for solid), length to the load |
| Pad | on or off, width, thickness |
| Stays on the tab | mill tolerance, corrosion, loads, pressure, allowables, weld |

The tab does not ask where the trunnion sits on the pipe. The model puts it half way along, on a pipe long enough to
show it; that length is not an input to the FE, which uses its own.

## The FE is the tab's

The modeller has no solver, mesh or number of its own here. It puts the model's sizes into the tab's case and calls the
tab's input builder, its solver (`src/app/trunnion/trunnion-fe.js`), its comparison and its convergence verdicts
(roadmap 1.1). The numbers shown are the second mesh's, as on the tab. The check solves two trunnions
from the model and from the tab and compares every number to 1e-9; they are equal. The FE is a cross-check: it does
not pass or fail the trunnion.

## Limits

- The pad is drawn round in plan, with its width right along the pipe. A pad that would reach the side of the pipe (the
  tab's starting example is one) is not drawn. The page says so, and the pad stays on the tab and in the FE.
- The FE takes its loads, allowables and tolerances from the Pipe trunnion tab. With nothing saved there it asks for them.
  A load typed in the model is WRC 537's and is not used by this FE.
- Only a round trunnion square to a straight pipe goes back. Anything else is refused with its reason.
- Lugs and branches have their own links (`OPEN-IN-MODELLER-LUG.md`, `OPEN-IN-MODELLER-BRANCH.md`).

## Checks

- `scripts/lafea-modeller-trunnion-link-check.mjs`: 120 round trips, edits, refusals, the FE comparison, the mesh shown and its
  verdicts, blank inputs.
- `scripts/lafea-modeller-trunnion-link-falsifiers.mjs`: thirteen breaks, each caught.
- `e2e/lafea-modeller-trunnion-link.spec.js`: the whole way in the browser, with the tab's FE numbers set beside the modeller's.

Pictures: `modeller-trunnion-2-1/`.
