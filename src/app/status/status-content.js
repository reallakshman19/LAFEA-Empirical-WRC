/**
 * Content of the "Status & roadmap" tab: known issues, planned improvements and the future roadmap.
 *
 * Pure data, no DOM, so scripts/app-status-content-check.mjs can check it in Node. Keep it in step with
 * docs/AUDIT-AND-ROADMAP.md, docs/NEXT-PHASE-PLAN.md and scripts/known-upstream-failures.json.
 */

export const STATUS_UPDATED = '2026-12-29';

export const STATUS_VISION = Object.freeze({
  title: 'Where this app is going',
  summary: 'A mini empirical solver for local stress. Not only a nozzle-load calculator: you draw the '
    + 'geometry, set supports and loads, and the empirical methods (WRC and similar) solve the local '
    + 'stress and show it the way an FE program does, but in seconds and with the method\'s limits stated.',
  pillars: Object.freeze([
    Object.freeze({
      id: 'CANVAS',
      title: '1. Universal canvas',
      text: 'Draw the shell and its attachments from dimensions, then specify boundary conditions: supports, '
        + 'attachment loads, pressure and load cases. First release: cylindrical shells with round attachments '
        + '(nozzles, trunnions) and rectangular plate attachments (lugs), with or without a reinforcing pad. '
        + 'One model feeds every solver.',
    }),
    Object.freeze({
      id: 'SOLVER',
      title: '2. Empirical local-stress solver',
      text: 'From the canvas model, pick the applicable method for each attachment, check its range, '
        + 'and solve. Results read like a light FE app: stress maps around each attachment, a probe '
        + 'readout, governing point and load case, stress categories and a report.',
    }),
    Object.freeze({
      id: 'FE',
      title: '3. FE when the method runs out',
      text: 'The same model goes to the LAFEA finite-element solver for a cross-check, or when the '
        + 'geometry is outside every empirical method.',
    }),
  ]),
});

/** What can be used today, one line per area. */
export const STATUS_TODAY = Object.freeze([
  Object.freeze({ area: 'WRC 537 calculator', state: 'USABLE', text: 'Cylinders with round attachments, nozzles or trunnions (γ 5–300, β 0.05–0.5), and rectangular attachments such as lugs (β1/β2 0.25–4, no torsion). Step E1: spheres and heads (hemispherical, ellipsoidal, torispherical crown) with round attachments or square lugs, from WRC 537 section 3. Six loads, optional reinforcing pad (checked at the attachment and at the pad edge), up to 20 load cases, pressure (thin-shell membrane, or the thick-wall Lamé stress at each surface, step E2), Kn/Kb typed or from the fillet radius by WRC 537 Appendix B (step E3), screening code check with a load type per case (sustained, occasional, operating; step E4), an optional hold at the last plotted point of a curve (off by default; step E5), printable report, several attachments on one shell (each checked on its own), saved vessel files, and a table of loads for every attachment and load case pasted at once from a spreadsheet or a piping program report (step L1). Loads can be multiplied by one number, for one case or all, and a new attachment asks for its own loads (2026-12-26). The wall of a nozzle or pipe trunnion has its own corrosion allowance: blank takes nothing off, and the check of that wall then says so and gives the ratio with the shell\'s allowance taken off too. For the selected load case it finds the allowable loads: how far the loads can be multiplied, the largest of each load on its own, and the shell or pad thickness at which every case passes (step L2). SI or US units (in, lbf, psi), help text on every input. Works on a laptop, a tablet or a phone, and from the keyboard. The Project menu saves both tabs in one file, prints one report for the whole project and exports the tables as CSV.' }),
  Object.freeze({ area: 'Shell-FE cross-check', state: 'USABLE', text: 'Solves the same nozzle, trunnion or lug with LAFEA shell elements in about 30 s, compares the 8 points and draws a stress-intensity contour. Reports a ratio, not a pass/fail. Since 2026-12-25 an attachment away from mid length is solved at its true place along the shell (its two ends had been changed over). For a lug WRC 537 refuses (a thin plate, torsion), it gives the only answer. Phase 7, step 7.1: one click runs it for every attachment and load case on the vessel, one at a time in the background, with progress and cancel; each attachment has its own FE model (decision 14), results are kept while the page is open, and no WRC 537 number changes. Step 7.2: the FE stress field can be drawn on the unrolled shell next to the estimate, on the same colours (FE above the estimate\'s top in its own colour), and the probe reads both; the FE has no pressure or Kn/Kb and covers only a patch around each attachment. Step 7.3: the vessel report and the project report carry the FE comparison for every attachment as a chapter of its own, with the FE model\'s limits stated on the page; the WRC 537 sections are unchanged.' }),
  Object.freeze({ area: 'Mesh convergence', state: 'USABLE', text: 'Beside every FE number: Pass, Not converged or Singular, from three meshes of the same model, with a plot and a table (2026-12-22). On the nozzle and lug, pipe shoe, trunnion, branch, skirt, bare pipe, external pressure and plate. The number shown is still the second mesh\'s, as before; the third only judges it. A pass needs a converging trend, and both the last change and the estimated error left (grid convergence index, factor 1.25) within the solver core\'s limit for that quantity: 5 % for a structural stress, 3 % for a section stress, 2 % for an energy ratio, 1 % for a displacement. A number that goes up and down between meshes passes only when it swings by no more than 2 % in all, 1 % for a displacement (owner, 2026-12-25). A stress at a sharp corner that keeps growing is singular: no mesh gives it a value. The verdict is about the mesh only, not about the model or the code check.' }),
  Object.freeze({ area: 'Fatigue screen', state: 'PARTIAL', text: 'Beside the shell FE on the WRC 537 calculator (nozzle, trunnion and lug), pipe trunnion, pipe shoe and branch tabs (roadmap 3.2, 2026-12-24): the IIW structural hot-spot route, FAT 90 by default (FAT 100 to choose, for all or for one hot spot), slope 3 to 10 million cycles then 22 (5, and a damage sum of 0.5, for cycles of mixed size), the wall correction over 25 mm and a partial safety factor. The principal hot-spot stress near the perpendicular to the weld toe, from zero to the loads typed (the worst of their signs, the beam stress kept in) or between two load states, gives the cycles it would take and the damage at the cycles typed. A hot spot that has not passed the convergence verdict on three meshes gets that flag and no fatigue verdict. The branch and trunnion screens read the run with the rigid weld, on both sides of the weld and the whole way round it (2026-12-24): against solid models of 20 joints the highest stress reads 20 to 59 % high under a pull and bending, and from 11 % low to 20 % high under torsion. Since 2026-12-25 that weld may twist round the joint, so that its stresses settle as the mesh gets finer. The branch tab, which has no loads, gives the range of each bending moment alone that the cycles allow; a range with torsion in it gets no cycles and no pass on either tab, because torsion reads up to 11 % low on 5 of the 10 branches and 6 % low on 1 of the 10 trunnions, and one that already fails still says so. On the WRC 537 calculator a nozzle or pipe trunnion can be solved with its own wall and weld for this screen, and is then read the same way: against solid models of 10 nozzles 2 to 59 % high under a pull and bending, and from 1 % low to 16 % high under torsion; a range with torsion in it gets no pass there either. A rectangular lug can be solved with its weld too (2026-12-25): against solid models of 13 lugs level to 54 % high under a pull and bending; its torsion is judged up to 2 shell walls of thickness (39 to 82 % high) and gets no pass on a thicker lug, whose own side reads up to 34 % low. The pipe shoe can be solved with its weld for this screen too (2026-12-26), and is then read on both sides of it: against solid models of 11 shoes, with one plate or a web and a gusset that cross, its highest stress reads 1 to 42 % high. A shoe with a plate that ends on another one, or on a pad, gets no cycles and no pass. Without that run, and for a solid bar, the WRC 537 screen reads the shell\'s side at four points only, so it gives no cycles and no pass, and says why; a hot spot that already fails still does. A screen: not an ASME VIII-2 5.5 or B31.3 fatigue assessment, and no hand verdict changes.' }),
  Object.freeze({ area: 'LAFEA plate form', state: 'USABLE', text: 'Rectangular plate in plane stress or plane strain (with σz), with or without a central round hole: edge supports and loads, automatic mesh, convergence study, Kt, and "Certify Kt" (a study on the hole-edge peak). SI or US units (in, psi), help text on every input.' }),
  Object.freeze({ area: 'LAFEA workbench', state: 'PARTIAL', text: 'Worked cantilever example and the plate form go end to end. Other geometry needs stage JSON. Shell and trunnion stages are not wired to a form. Same look as the rest of the app; internal codes and custody text stay hidden until you tick "Technical details".' }),
  Object.freeze({ area: 'Universal canvas', state: 'PARTIAL', text: 'Steps A1 and A2 done, above the WRC calculator form: one shell with up to 20 attachments (nozzles, trunnions, lugs), each with its own position along and around the shell, size, pad and load cases. A dimensioned side view and end section show all of them, live, in SI or US, and in the report. A table gives the governing result of every attachment, each checked on its own. Saved as a vessel file; older case files still open. Step A3: attachments are moved on an unrolled view of the shell, by dragging or with the arrow keys, snapped to a grid and lined up with each other. Steps S1 and S2: sizes can also be changed on the sketch. Double-click a dimension, or focus it and press Enter, and type the new value: it goes into the same form box, with the same units and checks. A click on another attachment in the sketch selects it. Loads are still typed in the form. Step K2: Undo and Redo (Ctrl+Z, Ctrl+Y) for every change to the inputs, in the form, on the sketch, by dragging, by adding or deleting, by loading an example or a file; selecting is not a change. The steps are kept for this visit only. Step A6: a 3-D preview of the vessel, view only, turned by dragging or with the arrow keys, loaded only when opened. Step A4: warnings on the layout, live as attachments move: an attachment the calculator refuses (γ, β, the §4.5.2 end rules) is red with its reason, and two attachments closer than an edge gap of 2.5·√(Rm·T) are amber. The spacing rule is the app\'s (WRC 537 has none); it is a warning only, and nothing is combined. Step A5: a load case can be entered in global axes (Fx Fy Fz, Mx My Mz, as a piping program reports them), CAESAR II with Y up by default; the vertical axis, the shell axis and the 0° direction are settings. They are converted to each attachment\'s WRC 537 loads from its angle, and follow it when it moves. The conversion gives exactly CAESAR II\'s own WRC loads on its check case (a vertical vessel, three load cases); other orientations have not been checked against a piping program. The drawings still show the shell lying down. Stage B, step B1: one report for the whole vessel: the shell, a summary of every attachment\'s governing result, the warnings, the unrolled layout, and each attachment\'s full calculation. Step B2: each attachment\'s method and why, in the table, the report and the drawing: WRC 537 round or rectangular (with how γ was read, β, and a pad\'s two locations), FE only for a lug WRC 537 refuses only for limits the shell FE model has not got (torsion, the footprint ratio), or not calculated with the calculator\'s reason. Step B3: a stress map on the unrolled shell, labelled as the app\'s estimate, not WRC 537: at each attachment\'s edge it is the WRC 537 values on its two axes, decaying as exp(−d/√(Rm·T)) to the pressure stress; where zones meet it shows the larger, never the sum. It can be hidden, and is in the vessel report. Roadmap 3.4: "Solve the whole shell", on request, puts every attachment in one shell FE model and shows how far the others change the stress at each; it changes no WRC 537 number and no verdict. Step B4: point at the shell (or tap it) to read the estimate there, which attachment it comes from, its distance from that edge and that attachment\'s governing WRC 537 value; where two attachments\' zones overlap the map is hatched and the pair is listed, as WRC 537 does not cover it.' }),
  Object.freeze({ area: 'Pipe trunnion', state: 'USABLE', text: 'Its own sub-tab beside the pipe shoe (2026-12-19). One trunnion (dummy leg) on a pipe, one load case, each input showing where its value came from. Hand checks: Kellogg\'s line-load method on the round weld line at the trunnion and at the pad\'s edge (the shoe\'s Kellogg equations), and the trunnion\'s own bending plus axial stress; they give the owner\'s CRF trunnion workbook\'s line loads and trunnion stress exactly, and the app follows Kellogg where the workbook differs (docs/PIPE-TRUNNION.md). WRC 537 for the same trunnion where it applies, refused with its reason past β 0.5. A shell FE of the pipe and the trunnion tube on their true saddle-shaped weld line, run on request, for any trunnion up to 0.95 of the pipe\'s mean radius, so it covers trunnions WRC 537 refuses: benchmarked against EPRI TR-110162\'s published flexibility regression (16 of 18 values within the 15 % set beforehand; the smallest trunnion, d/D 0.34, misses by 21 to 22 %, and CalculiX misses it too). The FE is a cross-check and never changes a hand number. Limits of both are listed on the tab.' }),
  Object.freeze({ area: 'Bare pipe on a bearing', state: 'USABLE', text: 'Its own sub-tab beside the pipe trunnion (2026-12-19). A bare pipe resting on a support (shell indentation), one load, each input showing where its value came from. The check, since 2026-12-26: shell theory, Bijlaard\'s double series for the pipe and bearing, within 0.1 % of the published pinched-cylinder value, its highest stress intensity against 0.67·Sh. No code gives a limit for it; the tab lists the three in use. With a pad there is no verdict, as the theory takes one wall. Beside it, for comparison, the owner\'s CRF bare pipe workbook, S = 1.17·f·√R / t^1.5 with f = F / 2(L + W), its example reproduced exactly; 1.17 is the long-cylinder ring-load constant (1.1669 at ν 0.3, Kellogg 3810 p. 1). For the workbook\'s example shell theory gives 53.3 MPa against the workbook\'s 8.2: the formula leaves out the bending round the pipe. A shell FE, run on request, the only shell answer with a pad: on the benchmarks set beforehand it passes all three: a load all round the pipe (−1.3 % at the finest mesh), the pinched cylinder (−0.8 % against 5 %) and the bending along the pipe under a patch (−0.2 % against 10 %) (docs/BARE-PIPE.md). The FE does not change the verdict. Limits of each are listed on the tab.' }),
  Object.freeze({ area: 'Vessel skirt', state: 'USABLE', text: 'Its own sub-tab beside the branch connection (2026-12-20). The skirt\'s temperature, its growth and the thermal stress where it meets the vessel, each input showing where its value came from. Hand check: the owner\'s CRF vessel skirt workbook (average temperature from its chart of F against K·h/√t), its sample reproduced exactly (T\' 34.9 °C, growth 0.3705 mm). The chart is fin theory: F = tanh(mh)/mh with mh = 0.444·K·h/√t, RMS 0.0065. Shell theory estimates the bending at the skirt\'s top with a rigid vessel. An axisymmetric FE, run on request, of the skirt, the shell\'s bottom and the 2:1 head: heat conduction, then thermal stress. On the benchmarks set beforehand it passes conduction, the fin and thin-shell theory (within 2.2 %) and misses one: the radial stress peak in a thick cylinder, 3.5 % against 3 % (docs/SKIRT.md). On the sample it gives an axial bending at the skirt\'s top of 20.8 MPa, 0.54 times the rigid-vessel estimate. No code table of expansion or conductivity is held: α is typed. Limits are listed on the tab.' }),
  Object.freeze({ area: 'Pipe external pressure', state: 'USABLE', text: 'Its own sub-tab beside the vessel skirt (2026-12-20). A plain pipe between rings that hold it round, under external pressure, with or without the closed ends\' thrust. Classical theory at once: Bresse\'s long tube and Donnell\'s equation with its number of lobes. A linear buckling analysis by shell FE, run on request: the stress before buckling, then the geometric stiffness and the pressure\'s load stiffness, one lobe tied round the pipe and the number of lobes searched. On the benchmarks set beforehand it passes all six: Bresse within 1.9 %, Donnell within 0.9 to 1.6 % (docs/EXTERNAL-PRESSURE.md). It is the pressure a perfect pipe buckles at, not an allowable. Beside it, apart from the FE, the ASME VIII-1 UG-28 code check by the chart method: factor A from Table G (Do/t 10 to 1000; where the excerpts in hand have a gap, Figure G recomputed and anchored to the table, with a warning), factor B from HA-5 (20 to 345 °C), CS-2 (up to 480 °C) or typed in, the allowable Pa against P, for the pipe and a head or sphere (docs/UG28-EXTERNAL-PRESSURE.md, docs/EXTERNAL-PRESSURE-MORE.md). In folds below, each with its own inputs: a stayed flat plate by UG-47, and a cone-to-cylinder junction under external pressure by Appendix 1-8 (area and line of support at both ends; matches the code\'s Appendix L example). Limits are listed on the tab.' }),
  Object.freeze({ area: 'Local stress modeller', state: 'PARTIAL', text: 'Its own page (modeller.html, "Local modeller" in the menu) for one local attachment in 3-D: pipe, elbow, sphere and other shell hosts, attachments placed on the surface, trimmed and welded, with loads at the junction. Solid geometry by OpenCascade (replicad, WebAssembly) on that page only. A round radial attachment on a straight pipe can be sent to the unchanged WRC 537 calculator or saved as a WRC case. Shell FE of the welded pair with an ideal joint, labelled "mesh/domain convergence pending"; no pass/fail. Native shell meshing needs Gmsh, run outside the app (tools/lafea-mesh). Decision 23.' }),
]);

export const STATUS_STATES = Object.freeze({
  USABLE: 'Usable',
  PARTIAL: 'Partial',
  NOT_STARTED: 'Not started',
});

export const SEVERITIES = Object.freeze({
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
});

/**
 * Known issues. `what`: what happens; `workaround`: what to do today; `status`: where the fix stands.
 */
export const KNOWN_ISSUES = Object.freeze([
  // WRC calculator
  issue('KI-01', 'WRC calculator', 'HIGH', 'Interpolated γ is engineering judgement',
    'WRC 537 tabulates its curves only at γ = 5, 15, 50, 100 and 300 and gives no rule for values in between. '
    + 'The calculator blends the two nearest rows (linear in γ by default, or log γ). The only external WRC 537 '
    + 'reference is one CAESAR II case at γ = 48 (all 8 points within 2.0%).',
    'Treat interpolated results as screening. Run the shell-FE cross-check, or compare with your own program for important nozzles.',
    'The Benchmarks section above lists every frozen benchmark with the check that guards it (Phase 7.4). More benchmarks wait on your data; see "Decisions".'),
  issue('KI-02', 'WRC calculator', 'MEDIUM', 'β limit assumed above γ = 5',
    'WRC 537 prints the β range 0.05–0.5 only for γ = 5. For other γ the same range is assumed.',
    'Be cautious near β = 0.05 or 0.5 at high γ.',
    'Open: needs the licensed bulletin to confirm.'),
  issue('KI-03', 'WRC calculator', 'HIGH', 'Cylinders and spheres; lugs within the WRC 537 limits',
    'Spheres and heads use WRC 537 section 3 only within its charts (nozzle γ 5, 15, 50 and their τ values, and the U range each curve is plotted over); '
    + 'between nozzle charts the values are interpolated (judgement), and torispherical heads are read as a sphere of the crown radius (common practice). '
    + 'No saddles and no WRC 297 (which accounts for nozzle flexibility). PV Elite '
    + 'results using WRC 297 will differ: on a 36-inch nozzle its governing load stress was 1.39× (junction) and '
    + '1.78× (pad edge) of ours. Lugs (rectangular attachments) follow WRC 537 §4.2.2: torsion on a lug has no WRC '
    + 'method and is blocked; the footprint must have β1/β2 between 0.25 and 4, so a thin plate welded straight to '
    + 'the shell is blocked; moments on a non-square lug need γ ≥ 15. Table 7/8 factors between printed rows are '
    + 'interpolated (judgement), and some printed rows are approximate; the result shows the spread with the nearest printed '
    + 'rows instead, and flags it when wider than 10% (a narrow lug under Mc can reach about 22%).',
    'Run the shell-FE model for these lugs (it takes the blocked cases on its own), or use your licensed program.',
    'Lugs added 2026-11-27 (hand-checked against the bulletin equations), with a rectangular-footprint FE model the same '
    + 'day (PL-04). A lug benchmark is ready to run (PL-02). Eased 2026-12-05 (step E1, decision 16): spheres and heads added from WRC 537 '
    + 'section 3, read from the licensed PDF and checked by an independent hand sheet; no licensed-program benchmark for a sphere yet (3 cases requested 2026-12-07 in docs/SPHERE-BENCHMARK-REQUEST.md). Step E5 (2026-12-07, decision 20): an optional setting, off by default, '
    + 'reads a curve past its plotted range (cylinder γ and β, sphere U) at its last plotted point instead of refusing, labelled as judgement.'),
  issue('KI-04', 'WRC calculator', 'MEDIUM', 'Reinforcing pads use the two-location method',
    'WRC 537 has no pad rule. The calculator checks the shell twice, as PV Elite does: at the attachment with '
    + 'shell + pad thickness, and at the pad edge with the shell alone and the pad diameter. This assumes the pad '
    + 'is fully welded and acts with the shell. Pad welds and stress in the pad itself are not checked.',
    'For a narrow or thin pad, or high loads, look at FE as well. The FE cross-check covers the pad edge only.',
    'Added 2026-11-27; the geometry at both locations matches PV Elite.'),
  issue('KI-05', 'WRC calculator', 'MEDIUM', 'Pressure stress at the opening edge is not included',
    'Design pressure adds the thin-shell membrane stress, p·Rm/T and p·Rm/2T, at every point (the default), or, '
    + 'chosen under "Pressure stress", the thick-wall (Lamé) stress at each surface. Either way the stress '
    + 'concentration of pressure at the opening edge (WRC 368 or FE) is not included.',
    'Check the opening with the code nozzle rules or FE. On a thick shell (Rm/T below about 10), choose the Lamé option.',
    'Eased 2026-12-06 (step E2): the Lamé choice for thick shells. The opening-edge stress is still open.'),
  issue('KI-06', 'WRC calculator', 'MEDIUM', 'Shear loads Vc and Vl are pure shear in WRC',
    'The shell FE shows that Vl is carried mostly as bearing, so WRC overstates it (about 2.7× on the '
    + 'CAESAR II case, conservative). Vc also bends the shell at C/D, which WRC 537 leaves out (FE/WRC 1.21, '
    + 'and the governing point moves).',
    'For nozzles where Vc governs, look at the FE cross-check.',
    'Documented. No change to the method.'),
  issue('KI-07', 'WRC calculator', 'MEDIUM', 'Stresses only at the 8 WRC points',
    'The method gives stress at A–D, outside and inside. The real peak can lie between them.',
    'The shell-FE contour shows where the peak is.',
    'Planned: a stress map in the empirical solver (roadmap stage B).'),
  issue('KI-08', 'WRC calculator', 'LOW', 'Code check is a screening check',
    'Pm, PL and PL+Pb+Q against S, 1.5S and SPS using ASME VIII-2 Part 5 categories, with your choice of how '
    + 'load bending is classified, or limits set by a load type per case (step E4). It is not a full code assessment, and it has no fatigue check.',
    'Use it to find the governing case, then do the code assessment.',
    'A fatigue screen by the IIW hot-spot route sits beside the shell FE on the pipe trunnion, pipe shoe and branch tabs (roadmap 3.2), and beside this calculator\'s own shell FE; it is not part of the code check.'),
  issue('KI-09', 'LAFEA', 'LOW', 'The LAFEA workbench is metric only',
    'The WRC calculator and the plate form show SI or US units (in, lbf, psi). The workbench\'s own stage inputs, '
    + 'results and the advanced EMP.1 workflow stay in mm, N and MPa.',
    'Use the plate form, or convert before editing stage inputs.',
    'US units in the calculator (2026-11-27) and the plate form (2026-11-28). The canvas (roadmap stage A) will use one units setting everywhere.'),
  // Shell-FE cross-check
  issue('KI-10', 'Shell-FE cross-check', 'MEDIUM', 'Simplified FE model',
    'A near-rigid round plug, or a stiff plate the size of a lug footprint, on a full cylinder with clamped ends. '
    + 'Pressure and Kn/Kb are not modelled; with a pad it checks the pad edge only (36-inch example: FE/WRC 1.19, '
    + 'same governing point). On the CAESAR II case FE/WRC is 1.13 (Ml) to 1.45 (Mc). On four lug shapes FE finds 0.64–1.01 '
    + 'of WRC at the middle of the edges and more than WRC at the corners, where the value depends on the mesh '
    + '(+23–29% from 16 to 24 divisions) and on a real lug is set by the weld. So it reports a ratio, not a pass/fail.',
    'Read a large ratio, or a corner value well above WRC, as a reason to look closer.',
    'Kept as is; the canvas will let FE use the real geometry.'),
  issue('KI-11', 'Shell-FE cross-check', 'LOW', 'Loosened solver tolerances',
    'The iterative solver (Jacobi-preconditioned CG) cannot meet the core\'s default 1e-8 equilibrium tolerance '
    + 'on thin shells, so the cross-check uses 0.5 N / 1e-6 for forces and 1e-5 for moments.',
    'None needed for the cross-check; the results are mesh-independent within 2%.',
    'Eased 2026-11-30 (PL-08): the cross-check now solves with incomplete-Cholesky CG aimed 1000× tighter, so its '
    + 'equilibrium residuals sit far inside these tolerances. The tolerances themselves are unchanged.'),
  // LAFEA
  issue('KI-12', 'LAFEA', 'MEDIUM', 'Plate form covers one shape family',
    'A rectangle with at most one central round hole; uniform edge loads; about 4,000 elements at the finest '
    + 'level. No 3-D, no general outlines, no point loads (singular in 2-D).',
    'Other shapes need stage JSON in the workbench.',
    'Eased 2026-12-05 (step 8.3, decision 15): plane strain is now a choice next to plane stress, with σz in the '
    + 'results; plane strain needs ν below 0.45. Next shapes, each on your go-ahead: an off-centre hole, two holes '
    + 'in a row, a rectangular cut-out. Replaced in the end by the universal canvas (roadmap stage A).'),
  issue('KI-13', 'LAFEA', 'LOW', 'Solver stalls on very slender models',
    'On a slender fine-mesh cantilever the iterative solver stopped at residual 1.2e-8 against a 1.1e-10 target '
    + 'after 34,816 iterations, and a thick plane-strain cylinder stalled the same way: a floating-point floor, '
    + 'not a weak preconditioner (incomplete Cholesky only reached 3.3e-9).',
    'None needed now.',
    'Fixed 2026-11-30 (PL-08 step 2): where the iterative solver stalls, the continuum solver now solves directly '
    + '(sparse Cholesky). The cantilever check passes. The thick cylinder now solves too, but its check stops on a '
    + 'separate finding: on the strongly distorted Q8 mesh one probe converges in an oscillating way. '
    + 'Step 8.2 (2026-12-05) diagnosed that finding: on the four meshes the check uses, the probe is still settling '
    + '(its error is already below 0.01% of the hoop stress, and with a fifth, finer mesh it converges steadily), so '
    + 'it is not a solver or element fault. The check stays skipped, with that evidence as its reason. '
    + '2026-12-23 (ADV/FEA-42): the shell core now does the same. Where its incomplete-Cholesky solve stalls (a small '
    + 'nozzle on a long thin pipe with a 20-wall plug, under a radial force), it hands over to '
    + 'the direct solve after 2,000 iterations without progress instead of failing after 50,000. The WRC tab uses a '
    + '4-wall plug and did not stall; since ADV/FEA-43 the nozzle model\'s own default is 10 walls, the tab\'s round plug.'),
  issue('KI-14', 'LAFEA', 'LOW', 'Kt is certified only where its own study passes',
    'The normal study checks an edge displacement. "Certify Kt" runs a second study on the peak at the hole edge, '
    + 'with the hole edge cut finer on each mesh. On the Kt example it passes (Kt 3.046, reference 3.025); on two other '
    + 'plates tried it did not (once up and down, once rising by more each time), because a stress read at one point '
    + 'moves by about 0.5% with small mesh changes.',
    'Use "Certify Kt". Where it does not pass, compare its three Kt values with the reference shown.',
    'Eased 2026-12-04 (PL-09, step 8.1): the Kt study is in the plate form, and says plainly when Kt is not certified. '
    + 'Next: an averaged stress reading at the hole edge, so the study can certify Kt on more plates.'),
  issue('KI-15', 'LAFEA', 'LOW', 'Hand-imported meshes are not fully screened',
    'The direct route accepts an inverted T3 element and misplaced T6/Q8 midside nodes (4 of 16 negative tests). '
    + 'Meshes made by the app\'s mesher have their own quality gate and are not affected.',
    'Let the app mesh the geometry.',
    'Open real gap, inherited from upstream.'),
  issue('KI-16', 'LAFEA', 'LOW', 'Shell stages are not ready for general use',
    'The LAFEA.4 shell mesher fails on shells with holes, and the experimental MITC4 element fails its energy '
    + 'check at t/L = 0.001. LAFEA.6 (weld profile) is not implemented and is hidden.',
    'The WRC cross-check builds its own shell mesh and is not affected.',
    'Open real gaps, inherited from upstream.'),
  // Whole app
  issue('KI-17', 'Whole app', 'LOW', 'Workbench screens still use specialist wording',
    'Internal codes, JSON paths and custody records are hidden until you tick "Technical details", but some '
    + 'sentences in the LAFEA workbench still speak of "governed" sources and authority. The advanced EMP.1 workflow '
    + 'opens on its γ = 5 qualification example (four pressure definitions, ten reference points, a 35.43 mm attachment) '
    + 'and runs only the γ = 5 route.',
    'Use the WRC calculator and the plate form for everyday work.',
    'Technical details switch added 2026-11-28. The example is unchanged: 19 checks and the γ = 5 hand calculation are built on it (open decision).'),
  issue('KI-18', 'Whole app', 'LOW', 'Work is saved per tab, in this browser',
    'Inputs are kept in browser storage per tab. Results are recomputed on opening, and FE results are not saved.',
    'Project menu → Save project: one file with both tabs\' inputs (the vessel and the plate). Open it in any browser.',
    'Eased 2026-11-30 (PL-10): one project file for both tabs. Browser storage is still per tab and per browser.'),
  issue('KI-19', 'Whole app', 'LOW', 'Some inherited tests do not run or fail',
    '8 browser tests of the original single-view LAFEA page fail here and upstream. Two full B02D production '
    + 'checks are too slow to run, so their result is unknown. 12 checks in all are listed as known, each with a reason.',
    'None for users.',
    'Tracked in scripts/known-upstream-failures.json.'),
]);

/**
 * Near-term improvements, in the recommended order: what, why, size (S under ½ day, M 1–2 days, L 3+ days)
 * and what it needs. PL-02 to PL-05 finish and prove the first production scope (nozzles, trunnions and
 * lugs on cylinders); the cheapest, strongest evidence comes first and FE covers what nothing else does.
 * PL-01 (interpolation spread for lugs), PL-03 (trunnions) and PL-04 (FE for lugs) were done on 2026-11-27 and are now
 * part of the calculator. PL-06 (finish the UI) was done in three parts on 2026-11-27 and 2026-11-28.
 */
export const PLANNED_IMPROVEMENTS = Object.freeze([
  plan('PL-02', 'Lug benchmark from your licensed program', 'S', 'Your runs of 3 lug cases with WRC 537 (docs/LUG-BENCHMARK-REQUEST.md)',
    'The only real WRC 537 evidence for lugs: the same footprints run in PV Elite or similar, compared point by point. '
    + 'FE (PL-04) gives only a ratio, and on lugs it differs from WRC 537 in kind: less at the middle of the edges, more at the corners.',
    ['Cases ready: L1 (γ 100, β1/β2 2, printed factors), L2 (γ 62, ratio 0.5, interpolated), L3 (γ 50, ratio 0.25, edge of range), optional L4 with a pad',
      'Freeze each report as a JSON reference and check our 8 points against it, as for the CAESAR II nozzle',
      'Trace any large difference to its load term: interpolation, curve reading or convention']),
  plan('PL-05', 'A code method for thin plate lugs', 'M', 'Your copy of the standard, and which one: EN 13445-3 (clause 16) or PD 5500 (Annex G)',
    'Thin plates welded straight to the shell are the most common lug and are outside WRC 537; a code method written for them is a cheaper everyday answer than FE.',
    ['Confirm the method\'s range and formulas from your copy', 'Implement it as a separate, labelled route next to WRC 537',
      'Check it against the standard\'s worked example, if it has one, and against the lug FE model (PL-04, done)']),
  plan('PL-07', 'Evidence for interpolated γ', 'M', 'Optional: WRC 537 output from your program',
    'Turns interpolated γ from judgement into evidence (Phase 5.4). The shell-FE sweep is done: linear in γ, the default, was never below the FE trend (conservative) but up to 15% above it (β 0.3, ML, γ 30–40); log γ stayed within 8.1%. All 45 points tested (2026-11-30, with the PL-08 solver; 30 on 2026-11-29). Run again on 2026-12-22 with the shell core\'s repaired rotation rule: linear γ is still never below the trend (up to 14.0% above); log γ misses 10% at two points, by up to 12.3%, on the safe side. Decision 12: linear γ stays the default.',
    ['Done: shell-FE sweep across γ 15–100 at β 0.1, 0.2, 0.3, frozen and checked on every run (no FE at run time)',
      'Done: decision 12, linear γ stays the default and log γ stays selectable',
      'Done: the 15 points the first run could not test (γ 50–100 at β 0.2–0.3, γ 75 at β 0.1), rerun with the PL-08 solver',
      'A WRC 537 rerun of the 36-inch PV Elite nozzle, if available (adds two cases at once)',
      'Search the CAESAR II conference paper for more worked examples']),
  plan('PL-08', 'Stronger FE solver', 'M', 'Nothing',
    'Fixes the stall on slender models (KI-13) and the loosened shell tolerances (KI-11). Step 1 is done (2026-11-30): '
    + 'the WRC shell FE cross-check uses incomplete-Cholesky CG, about twice as fast with the same stresses, and it '
    + 'solves the thin shells (γ 75–100) Jacobi could not. Step 2 is done (2026-11-30): where Jacobi CG stalls, '
    + 'the continuum solver falls back to a direct sparse Cholesky, which fixes the slender-cantilever stall (KI-13).',
    ['Done: incomplete Cholesky, IC(0), for the shell FE cross-check; the other FE routes keep Jacobi CG unchanged',
      'Done: a direct sparse solve (RCM-ordered envelope Cholesky) as the continuum fallback; systems Jacobi CG solves keep their result',
      'Keep every frozen result within its tolerance']),
  plan('PL-09', 'Kt through the convergence study', 'S', 'Nothing',
    'Lets the study certify the peak stress itself (KI-14). Done 2026-12-04 (step 8.1): "Certify Kt" in the plate form; '
    + 'Kt is certified only when that study passes.',
    ['Done: a study option tying the hole-edge segment to h (7.5° × h / d); other studies are unchanged',
      'Done: a study point on the hole edge at the peak, with the verdict shown as the study gives it',
      'Next: an averaged reading at the hole edge, so the study can certify Kt on more plates']),
  plan('PL-10', 'One project file and one report', 'M', 'Nothing',
    'A job should open and print as one thing. Done 2026-11-30 (Phase 6): the Project menu saves and opens one file for '
    + 'both tabs, prints one report in three separate parts (WRC 537; the FE cross-check; the LAFEA plate), and '
    + 'exports the tables as CSV.',
    ['Done: save and open both tabs\' inputs together (separate sections, decision 13); vessel and case files still open',
      'Done: combined report: Part A WRC 537, Part B FE cross-check (a ratio, only if run on the current inputs), Part C plate',
      'Done: tables as CSV (vessel summary, eight-point stresses, plate convergence), in the display units']),
]);
/** Longer-term stages toward the universal canvas and the empirical solver. */
export const ROADMAP = Object.freeze([
  stage('A', 'Universal canvas', 'L', 'Draw the model once, use it everywhere. First release: cylindrical shells.', [
    'Cylindrical shell from OD, thickness, corrosion allowance and length, in 2-D (unrolled and section views) with a 3-D preview',
    'Round attachments: nozzles (hollow) and trunnions (solid or hollow), at any angle around and position along the shell',
    'Rectangular plate attachments: lugs, given by length, width and orientation',
    'Optional reinforcing pad on any attachment',
    'Everything driven by dimensions: edit a number and the shape updates; snaps and a grid for placement',
    'Boundary conditions: fixed, pinned, roller and symmetry supports; forces and moments at attachments; pressure; edge tractions',
    'Named load cases (sustained, operating, occasional) on the model',
    'One drawing tool for both the empirical solver and LAFEA (the shared drawing spec: core C0 to C3, then steps K1 to K18); each keeps its own model and its own file (decisions 8 and 13)',
  ], 'The WRC form and the plate form stay. Each sketch edits the same form boxes, so a form and its sketch are one model, not two.'),
  stage('B', 'Empirical solver on the canvas', 'L', 'Solve local stress like an FE app, without a mesh.', [
    'For each attachment, choose the applicable method and say why: WRC 537 round-attachment curves for nozzles and trunnions, WRC 537 rectangular-attachment rules for lugs, FE otherwise',
    'Pads checked twice: at the attachment (shell + pad) and at the pad edge (already in the WRC calculator)',
    'Range checks shown on the model: γ, β, cylinder length, end distance, spacing to the next attachment',
    'Stress map around each attachment built from the method\'s points and the shell\'s decay length √(Rm·T), clearly labelled as an estimate between the points',
    'Probe readout, governing point and load case, membrane / bending / total, stress categories and allowables',
    'Warnings where two local zones overlap, which the methods do not cover',
    'Report generated from the model',
  ], 'Uses the existing WRC 537 core, which is already checked against the γ = 5 hand calculation and CAESAR II.'),
  stage('C', 'Empirical and FE together', 'L', 'Check the empirical answer, or go beyond it.', [
    'One click: mesh the canvas model and solve with LAFEA',
    'Side-by-side empirical and FE stress maps, with the ratio at each point',
    'Automatic FE route when the geometry is outside every empirical method',
    'A benchmark library in the app: CAESAR II, PV Elite, hand calculations and FE sweeps, with their status (done: the Benchmarks section, step 7.4)',
  ], 'Builds on the shell-FE cross-check and the plate form.'),
  stage('D', 'Wider coverage', 'L', 'More shapes and methods, each validated before release.', [
    'Spherical shells and heads (WRC 537 spherical curves) (done for the calculator: step E1)',
    'Flat plates and other shell shapes on the canvas',
    'WRC 297 for flexible nozzles, so results can match programs that use it',
    'Pressure stress at the opening (WRC 368 or FE)',
    'Fatigue screening and a material and allowable-stress library (fatigue: an IIW hot-spot screen beside the shell FE on the calculator and the trunnion, shoe and branch tabs, roadmap 3.2)',
  ], 'Spheres were read from your licensed WRC 537 bulletin (step E1); the FE cross-check and the canvas stay cylinder-only.'),
]);

/** Decisions only the owner can make, kept on the page so they are not lost. */
export const OPEN_DECISIONS = Object.freeze([
  'Benchmarks: can you supply WRC 537 output (inputs and the 8-point table) from CAESAR II or PV Elite for more nozzles?',
  'Lug benchmark (PL-02): can you run the 3 cases in docs/LUG-BENCHMARK-REQUEST.md in PV Elite (or similar) with WRC 537?',
  'Thin plate lugs (PL-05): do you have EN 13445-3 or PD 5500, and which should the app follow?',
  'Sphere benchmark (step E1): can you run the 3 cases in docs/SPHERE-BENCHMARK-REQUEST.md (a nozzle on one chart, a trunnion on a head, a nozzle between charts) in CAESAR II or PV Elite with WRC 537?',
]);

/** Decisions already made, with their date. */
export const DECISIONS_MADE = Object.freeze([
  '2026-11-26: focus on production. First canvas and solver scope: cylindrical shells, with round attachments (nozzles, trunnions) and rectangular plate attachments (lugs).',
  '2026-11-26: spherical shells and heads come later.',
  '2026-11-26: keep the original single-view LAFEA page (lafea.html).',
  '2026-11-27: lug data comes from the licensed WRC 537 bulletin: Tables 6–8 as extracted in docs/emp1, the equations from the PDF.',
  '2026-11-27: reinforcing pads before lugs.',
  '2026-11-27: lugs in the WRC calculator, within the WRC 537 rules; cases outside them are blocked and sent to FE.',
  '2026-11-27: lugs WRC 537 refuses (thin plates, torsion) get a shell-FE answer, labelled FE only. No simple torsion formula.',
  '2026-11-28: the advanced EMP.1 workflow keeps its γ = 5 qualification example (19 checks and the hand calculation are built on it); the WRC calculator\'s six examples are the plain starting points.',
  '2026-11-28: keep FE and empirical (WRC 537) work apart. A one-time FE run to build data or fit an approximation for the empirical side is fine; the empirical solver does not depend on FE when it runs.',
  '2026-11-28: canvas step A1 (the sketch) started; A2–A6 stay proposed until you approve each one. Grid, snapping, dimension and 3-D code is ported from Pdf-Hub (MIT) as plain JS, with no React, Konva or three.js.',
  '2026-11-28: the canvas lives in the Empirical tab, above the calculator form.',
  '2026-11-28: the canvas model file (.vessel.json) is empirical only. LAFEA does not read or write it; FE may later import its geometry one way.',
  '2026-11-28: the canvas spacing warning (A4) uses an edge gap of at least 2.5·√(Rm·T) between footprints (pads where fitted), on the shell laid flat. A warning only; each attachment is still checked on its own.',
  '2026-11-29: canvas loads in global axes (A5) use CAESAR II\'s axes, Y up, by default, and the axes are configurable (vertical Y or Z, the shell axis, the 0° direction).',
  '2026-11-29: stage B (the empirical solver on the canvas) starts with B1, one report for the whole vessel; each later step on your go-ahead.',
  '2026-11-29: stage B3 shows a stress map between the 8 WRC 537 points, clearly labelled as the app\'s estimate, not WRC 537.',
  '2026-11-29: interpolated γ (PL-07, decision 12): linear in γ stays the default, with log γ selectable. It was conservative at every point the FE sweep tested; log γ would lower some stresses by up to 15% on in-house FE evidence alone, with γ 50–100 at β 0.2–0.3 untested.',
  '2026-11-30: Phase 6 (PL-10) started on your go-ahead, with decision 13 as proposed: one project file with separate WRC and LAFEA sections; each tab reads only its own, so the vessel data stays empirical only (decision 8).',
  '2026-12-03: Phase 7 (stage C, first half) uses one FE model per attachment (decision 14): the nozzle and lug models already checked, each with its own geometry and loads. One whole-vessel model is deferred. Step 7.1 (FE for every attachment) started on your choice.',
  '2026-12-04: step 7.4, the Benchmarks section, started on your go-ahead. Each card says only what its check asserts; FE figures no check holds are shown as "measured once, not re-checked".',
  '2026-12-04: step 8.1 (PL-09), "Certify Kt", finished as built on your choice: Kt is certified only when its own study passes, and the verdict is shown as the study gives it. A steadier, averaged reading is a later step.',
  '2026-12-05: step 8.2, the distorted-Q8 finding is reclassified with evidence on your choice (option 1): the thick-cylinder check stays skipped with the diagnosis as its reason; no solver, element or frozen ladder changes.',
  '2026-12-05: decision 15, the plate form\'s shapes: plane strain first (step 8.3), then an off-centre hole, two holes in a row and a rectangular cut-out, each on your go-ahead. Plane strain uses the core\'s displacement element (ν below 0.45), not B-bar, which settled too slowly at a hole edge.',
  '2026-12-08: the modelling tool spec (decision 22), approved as recommended: docs/SHARED-DRAWING-PLAN.md. Falsifiers by in-memory mutation; the core (C0 to C3) before the plate sketch, which replaces answer 5 of decision 21; work packages K3 to K18 kept (K17, the measure tool, is nice to have); low-effort agents take the LOW cards, and each of their PRs is reviewed at high effort before you merge it.',
  '2026-12-08: the shared drawing tool (decision 21), planned on your go-ahead: one drawing tool for the WRC and LAFEA sides, in steps K1 to K11, each on your go-ahead. The drawing is rebuilt each time and never saved; each engine keeps its own model and file (decisions 8 and 13). The FE model is drawn read-only from the WRC case. Undo covers inputs only, per tab, and is not saved. The plate and sphere sketches are on screen only for now. Step K1 moves the drawing pieces to src/app/sketch/, with the printed drawings frozen first.',
  '2026-12-07: the sphere benchmark request, on your go-ahead: 3 cases (S1 a nozzle on chart SP-6/SM-6, S2 a solid trunnion on a 2:1 head, S3 a nozzle between charts) in docs/SPHERE-BENCHMARK-REQUEST.md, with our results frozen before any outside run, and a sphere card in Benchmarks that says the outside benchmark is requested.',
  '2026-12-07: step E5, an optional hold at the last plotted point of a curve (decision 20), for the cylinder and the sphere as you chose: off by default (refuse, as before, so no saved result moves); when on, a cylinder γ outside 5–300 is read on the end row and β outside 0.05–0.5 at 0.05 or 0.5, and a sphere curve at the end of its own U range. Only the curve value is held; the stress formula keeps the real sizes. Each held read is listed in the result and the report, and the result is labelled as extrapolation (judgement). Limits that are not curves still refuse, and the FE cross-check ignores the setting.',
  '2026-12-06: step E4, allowables by load type (decision 19), built as proposed on your go-ahead: each load case can be Sustained (Pm ≤ S, PL ≤ 1.5S, PL+Pb ≤ 1.5S), Occasional (those limits × k, k = 1.2 by default and editable), or Operating / expansion (PL+Pb+Q ≤ SPS only); a case with no type keeps the old rule, so no saved result moves. The type picks the limits only; the case is still all its loads with pressure.',
  '2026-12-06: step E3, Kn and Kb from WRC 537 Appendix B (decision 18), built as proposed on your go-ahead: typed values stay the default, so no saved result moves; "From fillet radius" works out Kn by eq. B.54 and Kb by eq. B.56 (the Figure B-2 curves) from r/T on the wall of each location; they multiply both directions (conservative against §B.3.1); r/T outside 0.04–3.5 is warned. The secondary-copy formulas in the method document were wrong and are corrected.',
  '2026-12-06: step E2, the pressure stress (decision 17), built as proposed on your go-ahead: the thin-shell membrane stress stays the default, so no saved result moves; the thick-wall (Lamé) stress at each surface is an option; the radial stress (−p inside) is shown in the note, not added to the stress intensity; PL and Pm keep the thin-shell membrane stress.',
  '2026-12-05: decision 16, the empirical module leans on the bulletin, not on FE: step E1 adds spherical shells and heads from WRC 537 section 3 (hemispherical and ellipsoidal heads by §3.5.3, torispherical crown as common practice). Between nozzle charts the values are interpolated with the spread shown; no curve is read past its plotted range. Then E2 Lamé pressure, E3 Kn/Kb from Appendix B, E4 allowables by load type and E5 an optional last-point mode, each on your go-ahead.',
  '2026-12-20: pipe external pressure, on your pick ("Buckling"): a linear buckling analysis by shell FE beside Bresse and Donnell, with benchmarks set beforehand (docs/EXTERNAL-PRESSURE.md).',
  '2026-12-20: Table G to Do/t 1000 and CS-2 from the values you supplied (II-D 2015 and 2019, on your judgement that they are public domain), and the UG-47 stayed plate check, benchmarked against a public external pressure example; then (2026-12-22) the Appendix 1-8 cone junction from your package, benchmarked against the code\'s Appendix L example (docs/EXTERNAL-PRESSURE-MORE.md).',
  '2026-12-20: the UG-28 code check on the same tab, from Table G and HA-5 typed in from a public Bentley article on your judgement that the numbers are public domain; checked against COMPRESS 2021, Bentley and engtool cases (docs/UG28-EXTERNAL-PRESSURE.md).',
  '2026-12-20: vessel skirt, on your go-ahead: the CRF workbook\'s skirt temperature check, fin and shell theory, and an axisymmetric FE with heat conduction, with benchmarks set beforehand (docs/SKIRT.md).',
  '2026-12-29: the WRC 537 calculator takes an occasional factor k of 1 unless another is typed, on your word ("Draft it"). It was 1.2, the rule of ASME VIII-1 UG-23(d); a published description of ASME VIII-2 has 1, and Table 5.3 is not yet compared with print. A typed 1.2 works as before. A case saved before keeps the 1.2 it holds, and the check and the print now say so (docs/STRESS-CATEGORIES.md, section 9).',
  '2026-12-28: at a pad\'s edge the WRC 537 calculator holds sustained and occasional cases to the ASME limits, on your word ("Use the ASME limits"): the membrane to 1.5·S and the total to 3·S (or S_PS), for WRC 537 and the shell FE. The table\'s row is used by analogy and not yet compared with the printed page. No stress changes; a saved case is judged again when it opens (docs/STRESS-CATEGORIES.md, sections 3 and 6).',
  '2026-12-27: the last four usability fixes from the reviews of tabs 2 to 7, on your word ("Build all four"): Undo and Redo on tabs 3 to 7, a standard shoe that keeps the load cases you typed, FE run buttons that wait for their inputs, and tables that fit at 1440 px. No result moves (docs/TABS-2-TO-7-REVIEW.md, section 4).',
  '2026-12-27: the external pressure tab starts with a mill tolerance of 12.5 %, not 0 %, on your word ("Yes to all three"); a saved case keeps its own, so no saved result moves. A wall typed in metres is warned about there too, and then, on "Build it", each length that could pass a check in metres, such as the ring spacing (docs/EXTERNAL-PRESSURE.md).',
  '2026-12-26: the bare pipe check goes by shell theory, on your word ("Yes to both"): the CRF workbook\'s figure stays beside it for comparison. The limit is still 0.67·Sh, the lowest of three in use, until you pick another (docs/BARE-PIPE.md).',
  '2026-12-19: bare pipe on a bearing, on your go-ahead: the CRF workbook\'s hand check, Bijlaard\'s shell-theory series and a shell FE, with benchmarks set beforehand (docs/BARE-PIPE.md).',
  '2026-12-19: pipe trunnions, on your go-ahead: Kellogg at the trunnion and the pad edge, the trunnion stress, WRC 537 where it applies, and a shell FE of the pipe and trunnion tube that also covers trunnions past β 0.5, benchmarked against EPRI TR-110162 (docs/PIPE-TRUNNION.md).',
  '2026-12-16: decision 25, pipe shoes: the local stress in the pipe by Kellogg\'s line-load method and the weld check, as your shoe workbook does them, on a shoe you build and edit in the canvas and the 3D modeller. WRC 537 where it fits. The workbook\'s standard shoes are private benchmarks and never enter the repo. Built in batches B1–B6 (docs/PIPE-SHOE-PLAN.md); batch 1, the foundations, is done.',
  '2026-12-15: decision 24, the app is for your own jobs: what saves time on a real job comes first. Step L1, pasting a table of loads for every attachment and load case at once, is built on your go-ahead, then step L2, allowable loads and what to change. Work aimed at other users (onboarding, a verification page) waits, and a method a current job needs jumps the queue.',
  '2026-12-11: the local stress modeller (decision 23), merged on your go-ahead: PR #59 and its stages 52 to 65 land as their own page, modeller.html. It is outside the modelling-tool spec (decision 22), which still governs the shared SVG sketch. It brings OpenCascade (replicad, WebAssembly) on that page only; you confirmed there is no licence issue. Its WRC link feeds the unchanged WRC 537 calculator; its shell FE is labelled convergence pending and writes no number to the empirical side. Its Gmsh meshing steps run in CI as diagnostics that report but cannot fail the build.',
]);

function issue(id, area, severity, title, what, workaround, status) {
  return Object.freeze({ id, area, severity, title, what, workaround, status });
}
function plan(id, title, size, needs, why, items) {
  return Object.freeze({ id, title, size, needs, why, items: Object.freeze(items) });
}
function stage(id, title, size, goal, items, note) {
  return Object.freeze({ id, title, size, goal, items: Object.freeze(items), note });
}
