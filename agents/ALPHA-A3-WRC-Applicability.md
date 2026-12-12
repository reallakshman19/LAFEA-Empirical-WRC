# Alpha A3: WRC applicability before handoff

Base: A2 at `e8858d1`. This is a local modeller checkpoint, not a production release or design acceptance.

## Where to look

**Model → WRC 537 load cases** lists each linked attachment, even when there is no WRC case. The first line distinguishes:

- **Geometry only · WRC inputs needed:** the shell/attachment geometry has a route, but there are no case inputs. The existing round-cylinder editor can create the first case without inventing loads or a result.
- **WRC transfer available:** the case can be sent to the existing calculator. This does not mean it passes the calculator's limits. Expand **Check WRC limits** to see the verdict for that exact case.
- **Review model links / WRC inputs:** explain unresolved geometry, weld references or invalid inputs. The original model and feature editor remain available.
- **Separate analysis needed:** the model has no supported WRC mapping for that geometry. **Go to mesh preparation** opens the existing tools for independent analysis; it does not run or recommend a particular solver automatically.

Supported geometry routes are radial round and aligned external rectangular attachments on straight cylinders, and radial round attachments on spheres or at the ellipsoidal crown. Examples outside the modeller's route include elbows, inclined attachments, rotated rectangular footprints and off-crown ellipsoidal attachments. The authoritative route is shared with the actual case planner; there is no duplicate set of chart thresholds.

## Limit checks

The optional check runs only when the user expands it. It uses the ordinary exported WRC case with the calculator's file normalization and evaluator. Chart checks therefore see the same dimensions, signed loads and limit rules, at both junction and pad edge where applicable. The modeller displays reasons and method notes, not stresses, and does not create a returned result. Updates invalidate the cached check for the changed case; renaming an unchanged case does not invalidate it. Out-of-range inputs can still be opened in the calculator to inspect its reasoning. Saving the model, exporting the case or preparing a mesh is not qualification-gated.

## Falsifiers

- Build the established reinforced 36-inch nozzle, check the method, send it, and return all 16 stress points. The governing pad-edge value remains 108.779556868 MPa at Cu. Editing pressure clears the prior method verdict and stales the result.
- Increase the pad OD to 1,500 mm without changing the attachment basis. WRC reports the pad-edge beta limit; it does not return a stress result. The original editable model and exact case JSON remain downloadable.
- Build an actual elbow trunnion. The geometry and signed local load stay in the model without an invented WRC case; the mesh route prepares a native export.
- Open a geometry-only model and a case that is missing the design-pressure field. They must not display a successful check or a transferable case. Off-crown, inclined and rotated-footprint negatives are checked from live geometry definitions in the Node suite.
- The application still uses the same WRC equations. The pilot confirms route, handoff and result consistency, not broader WRC method accuracy or fitness for service.
