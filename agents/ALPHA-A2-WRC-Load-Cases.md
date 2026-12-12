# Alpha A2: WRC load cases on one attachment

Base: A1 at `76d6d9b`. This is a local implementation checkpoint, not a merge or an engineering release.

## User workflow

In **Model → WRC 537 load cases**, cases are grouped by attachment. Use **New load case** for a blank case or **Manage case → Duplicate case** to explicitly start with the current inputs. **Edit / rename** changes the selected case only. **Delete case** confirms first and is undoable. **Send to WRC 537** opens only that case, with its name, loads and pressure basis. In the calculator, **Send result to model** brings the result back to **View Result** and its 3D plot. Choose a current result by name. The highest stress is labelled as the maximum of the currently calculated cases, not a complete envelope when cases remain unrun or stale.

The guided case editor covers the A1 scope: radial round attachments on straight pipe, with one identified weld. Existing single-case analysis paths for rectangular, spherical, ellipsoidal and other supported cases remain available; A2 does not extend their geometry editor. For an existing attachment without a case, use **Properties → Edit attachment → Set up first WRC case**. Legacy JSON uses the same schema and does not require conversion.

## Result identity

The model graph owns a stable screen ID and linked load ID. Renaming changes neither nor does it invalidate the result. Additional cases do not add BRep bodies. Editing a legacy shared load forks it if other features still reference it. Removal deletes the local load only when nothing else depends on it. Transfer still uses the existing WRC file format and calculator. Concurrent returns match the exact screen, load, launch revision, current case version and modeller session; a newer launch of the same case supersedes the older one. A dependency change, deletion, or opening another model cannot reattach an old result. Geometry changes reach dependent cases including reinforcing pads. Unrelated current results retain their original calculation revision in reports and CSV. The calculator's existing protection against returning edited calculator inputs remains in place.

## Reinforced 36-inch pilot

All three cases share one shell, bore, weld and pad. The direct numbers below are evaluated from the original benchmark input plus the stated explicit load variation, not from the UI's returned table. The source does not contain modeller-only length/station/projection dimensions; the established A1 fixture uses shell length 12,000 mm, station 6,000 mm, nozzle projection 550 mm, overlap 125 mm, and nozzle wall 16 mm.

| Case | Governing stress intensity | Location |
| --- | ---: | --- |
| Normal operation | 108.779556868 MPa | Cu, pad edge |
| Start-up (Fx = 3,400 N) | 108.873644743 MPa | Cu, pad edge |
| Shutdown (Fx = −9,800 N) | 108.905078632 MPa | Cu, pad edge |

Acceptance in `e2e/lafea-modeller-load-cases.spec.js` compares every displayed point against direct WRC (16 per case), plus raw governing stress, geometry equality, no implicit inputs, input isolation, report currentness, and return-channel ownership. Run focused `scripts/lafea-modeller-load-cases-check.mjs` to verify the versioning and legacy shared-load paths without a browser. This establishes transfer and display fidelity, not independent WRC method validation, whole-vessel interaction or design compliance. WRC equations are unchanged.
