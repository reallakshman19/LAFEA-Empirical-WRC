# Local modeller: UI audit (2026-12-11)

The owner reported that settings and parameter changes were not visible on the canvas, and that the UI and
workflow were poor. An agent walked through `modeller.html` as a user in the browser: it loaded a model, changed
view settings, and edited feature sizes. This file lists what was found, what was fixed, and what is still open.

## Fixed in the same PR

| # | Finding | Fix |
|---|---|---|
| 1 | Editing a round attachment on a straight pipe to 35 mm radius or more at 0° made it vanish from the canvas. OCCT's exterior trim failed because the pipe envelope's seam starts at 0°, where attachments usually sit. The same post at 90° built correctly. | The straight-pipe envelope's seam is turned to the far side of the attachment, as the elbow envelope already was (`host-geometry.js`). `e2e/lafea-modeller-trim-seam.spec.js` sweeps radii 25–60 mm at 0°, 90°, 180° and 270° against an independent integral; it fails without the fix. |
| 2 | A failed body was dropped from the view. The only sign was a bare number in a status box ("trunnion: 9305456"). | The message now says that OpenCascade could not build the shape, keeps the number, and asks for another size or position. The last good shape of that body stays on the canvas, faded orange, and the status says so. |
| 3 | The WRC screen still showed "calculated" when the geometry it came from had failed. | The screen row now starts with "Geometry failed (ids): this WRC result uses the entered sizes, not a built model." It also carries `data-geometry="failed"`. |
| 4 | Choosing a section axis with the offset left empty did nothing. | The offset is set to 0 when an axis is chosen with no offset. |

## Found open on 2026-12-11, all nine now fixed

1. **Fixed by the layout PR.** ~~The canvas leaves the screen while you edit.~~ From 851 px wide the page is one screen; the form, 3-D view, drawing and results are all in view. The edit form is at the bottom of the right column. Reaching it scrolls the 3-D view out of sight.
2. **Fixed (roadmap 2.4).** A typed size shows in green on the 3-D view, with any problem it would cause; nothing is saved before Apply feature. A blank required box shows INPUT_REQUIRED and its name. ~~No live preview.~~ Nothing changes until you click "Apply feature", at the bottom of the form.
3. **Fixed (roadmap 2.4).** Every feature of both samples now has a gold mark, or is a finished body that lights up as before: sections, paths, placements, tools, welds, loads and checks. A line under the view says what the gold shows (`selection-marks.js`). ~~Selecting most features shows nothing.~~ Only finished bodies are drawn and highlighted. Profiles, paths and placements have no on-canvas mark.
4. **Fixed by PR #64** (linked assemblies; a nozzle Ø edit now resizes its bore). ~~The parts of an assembly are not linked.~~ Changing a nozzle's outer radius leaves its bore at the old size, so the geometry fails. The recipe should stay editable as one unit, or its parts should be tied together.
5. **Fixed by the layout PR.** The bar holds samples, file and edit actions; view controls are in a strip over the 3-D view; tolerances and history limit are in a Settings drop-down; the intro shows only with Help. ~~The toolbar has about 20 controls in one strip.~~ Kernel tolerances, history limit, recovery and export sit next to Undo and Fit. The intro paragraph is full of jargon.
6. **Fixed (roadmap 2.4).** The segments and the angle step of the exact mesh now follow each other, and the old mesh is dropped first, because Open CASCADE keeps a finer mesh it already has. The volumes do not change. The mesh tolerance can still make large circles finer. ~~"Display segments" does nothing once the exact geometry has loaded.~~ It only affects the quick preview drawn before that.
7. **Partly fixed by the layout PR:** the results are now in one Results card, under the views, with the WRC rows first. **The wording is fixed (roadmap 2.4):** results, connections, welds and labels are in plain words (`plain-words.js`); the codes stay in the data attributes and exports. ~~Results and status are spread over several boxes as long paragraphs.~~ They use internal words such as "uncut-native-source", "contact candidate" and "Trim outside host envelope".
8. **Fixed (roadmap 2.4).** The gap between the base and its host is worked out for each attachment (`attachment-contact.js`). A gap is warned about while typing, in the Results card and in red on the 3-D view, with the offset that closes it. The WRC number is struck through and says why. ~~An attachment with offset 0 can float.~~ Its flat base touches the pipe only along a line, and nothing warns about it.
9. **Fixed by PR #64, tested in roadmap 2.4.** The wall's seam is turned clear of the bores (`host-seam.js`). `e2e/lafea-modeller-trim-seam.spec.js` cuts bores of 35, 45 and 60 mm radius at 0°, 90°, 180° and 270°: the volume is right to 1e-4 and no longer depends on the position. No failure was found with the seam at 0° either, only volume differences of about 1e-5. ~~The pipe wall's own seam is still at 0°~~ (`makeWall` is not given the attachment's position). A wide nozzle bore at 0° may hit the same kind of failure. Not reproduced yet.

These worked: Projection, Aligned view, Fit and Undo. The section cut also works once it has an offset.
