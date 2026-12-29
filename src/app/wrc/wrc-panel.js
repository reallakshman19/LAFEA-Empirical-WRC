/**
 * WRC 537 calculator panel: plain inputs → live results, report, save/open.
 */
import '../convergence/convergence.css';
import { headerHtml, inputCardHtml, showInputStatus } from '../ui-kit/page.js';
import { inputStatus, setOptions, showFieldStates } from '../ui-kit/field-view.js';
import { isBlank } from '../ui-kit/fields.js';
import { saveVessel, storedVessel } from './wrc-lazy.js';
import {
  KIND, WRC_FIELDS, choiceOptions, fieldApplies, figures, isDatabaseChoice, loadsState, missingWrcInputs, shownIn, wrcFieldStates, withWrcInput,
} from './wrc-inputs.js';
import {
  DEFAULT_CASE, EXAMPLE_CASES, FORCE_UNITS, MOMENT_UNITS, WRC_BETA_RANGE, WRC_COORDINATES, WRC_CURVE_END, WRC_CURVE_END_HELP, WRC_LOAD_DIRECTIONS, WRC_LOAD_DIRECTIONS_HELP, WRC_MAXIMUM_CURVES, WRC_MAXIMUM_CURVES_HELP, WRC_SHEAR_CHECK, WRC_SHEAR_CHECK_HELP, WRC_SHEAR_FACTOR_HELP, headRadiusFromInput, wrcTierText,
  WRC_ATTACHMENT_TYPES, WRC_LOAD_TYPES, WRC_LOAD_TYPE_TEXT, WRC_PAD_EDGE_CAUTION, WRC_PAD_EDGE_TEXT, WRC_PRESSURE_METHODS, WRC_SCF_METHODS, WRC_TRUNNION_CONSTRUCTION, WRC_BENDING_CLASS, WRC_FE_MODE, WRC_GAMMA_GRID, WRC_SHELL_TYPES, WRC_TIER, WRC_TIER_TEXT,
  classifyGamma, deriveWrcGeometry, fmt, hasPad, isRectangular, isSphereShell, isTrunnion, loadsToBase, wrcFeReference,
} from './wrc-calc.js';
import { occasionalFactorNote } from './wrc-load-types.js';
import { buildWrcReportHtml } from './wrc-report.js';
import { buildVesselReportHtml } from './vessel-report.js';
import { buildVesselSketchHtml, wrcVesselAdapter } from './vessel-sketch.js';
import { bindUndoKeys, mountSketch } from '../sketch/interact.js';
import { buildUnrolledHtml, positionOf, positionText, toModel, unrolledLayout } from './vessel-unrolled.js';
import { nextGridLine, snapMove, wrapAngle } from '../sketch/canvas-snap.js';
import { createHistory } from '../sketch/history.js';
import { parseLoadsTable, pasteSummary, planLoadsPaste } from './loads-paste.js';
import { SCALE_SCOPES, scaleLoads } from './loads-scale.js';
import { ATTACHMENT_SIDE_TITLE, attachmentSideNotes } from './wrc-attachment-side.js';
import { NOZZLE_WALL_HELP, NOZZLE_WALL_TITLE, attachmentExceptions, uncorrodedText, wallNotes, wallText } from './wrc-nozzle-wall.js';
import { WRC_LOAD_DIRECTIONS_FE_TEXT, loadDirectionsMode } from './wrc-directions.js';
import { loadDirections, loadLimits, scaleLimit, thicknessToPass } from './allowable-loads.js';
import { gapLabel, spacingSentence, vesselChecks, vesselMessages } from './vessel-checks.js';
import { overlapMessages, probeAt, probeText, stressMap, stressMapNote } from './vessel-stressmap.js';
import {
  FE_RUN_STATUS, createFeQueue, estimateFeSeconds, feComparison, feOptionsFor, feRunKey, vesselFeRuns,
} from './vessel-fe.js';
import { FE_MAP_CAPTION, feCoverageText, feFields, feMapLegendHtml, feMapPaths, feProbeAt, sharedScaleMax } from './vessel-fe-map.js';
import {
  CHECKED_TEXT, DIRECTIONS, FORCE_KEYS, GLOBAL_KEYS, UP_AXES, axesText, cleanAxes, cosineText, frameAt, isVertical, toGlobalLoads,
  usesGlobal, withGlobalLoads, withUp, zeroChoices,
} from './vessel-axes.js';
import {
  EXAMPLE_VESSELS, MAX_ATTACHMENTS, MAX_CASES, addAttachment, caseFor, checkVessel, cleanAngle, normalizeCase, normalizeVessel,
  removeAttachment, vesselFile, vesselFromCase, vesselFromFile, withCase,
} from './vessel-model.js';
import {
  FE_CONTOUR_CAPTION, FE_LUG_METHOD_NOTE, FE_ROUND_METHOD_NOTE, buildFeContourHtml, feEdgePeakText, feOnlyReasonText, insideAttachment, triangleAt,
} from './fe-contour.js';
import {
  UNIT_SYSTEMS, convertCaseUnits, feFieldIn, fromDisplay, lengthText, roundSig, stressText, unitSystem,
} from './wrc-units.js';
import { verdictCell } from '../convergence/verdict-chip.js';
import { MODELLER_URL, takeArrival } from '../modeller/tab-arrival.js';

const HELP_KEY = 'lafea-emp-app/wrc-help';

const LOADS = [
  { key: 'P', label: 'P', hint: 'radial force', help: '+ pushes the attachment into the shell, − pulls it out.' },
  { key: 'Vc', label: 'Vc', hint: 'circumferential shear', help: 'Shear force at the shell, around the circumference.' },
  { key: 'Vl', label: 'Vl', hint: 'longitudinal shear', help: 'Shear force at the shell, along the cylinder axis.' },
  { key: 'Mc', label: 'Mc', hint: 'circumferential moment', help: 'Bends the attachment around the circumference: largest at C and D.' },
  { key: 'Ml', label: 'Ml', hint: 'longitudinal moment', help: 'Bends the attachment along the cylinder axis: largest at A and B.' },
  { key: 'Mt', label: 'Mt', hint: 'torsion', help: 'Twists the attachment about its own axis. WRC 537 has no torsion method for a lug; the FE model takes it.' },
];

/** Step E1: on a sphere the same boxes hold the WRC 537 section 3 loads (Table 1). */
const SPHERE_LOADS = Object.freeze({
  P: { label: 'P', hint: 'radial force', help: '+ pushes the attachment into the shell, − pulls it out.' },
  Vc: { label: 'V2', hint: 'shear, at A and B', help: 'Shear force at the shell (WRC 537 V2). Its shear stress is largest at A and B.' },
  Vl: { label: 'V1', hint: 'shear, at C and D', help: 'Shear force at the shell (WRC 537 V1). Its shear stress is largest at C and D.' },
  Mc: { label: 'M1', hint: 'moment, at C and D', help: 'Overturning moment M1 (WRC 537 Table 1): its stress is at C and D.' },
  Ml: { label: 'M2', hint: 'moment, at A and B', help: 'Overturning moment M2 (WRC 537 Table 1): its stress is at A and B.' },
  Mt: { label: 'MT', hint: 'torsion', help: 'Twists the attachment about its own axis. WRC 537 has no torsion method for a square attachment.' },
});
/** Step L1 (decision 24): what the paste box takes. */
const PASTE_HELP = 'Copy rows from a spreadsheet or a piping program report, header row first: Attachment, Case, Type (optional), then Fx Fy Fz Mx My Mz in global axes, or P Vc Vl Mc Ml Mt in WRC 537 axes (P V2 V1 M1 M2 MT on a sphere or head). Attachments are matched by name. A case with a known name is replaced; a new name adds a case, and the starting Case 1 goes if you never changed it. A unit in a header, such as Fx (kN), is that column unit; the other columns use the units below. With no Type column, a CAESAR II tag in the case name, such as (SUS), sets the type. Nothing changes until you press Apply, and Undo takes the whole paste back.';
/** Step L2 (decision 24): what the allowable-loads section does. */
const LIMITS_HELP = 'For the selected attachment and load case, with its pressure, allowables and load type: how far its loads can be multiplied, the largest of each load on its own (the others zero), and the shell or pad thickness at which every load case passes. Each number is found by running the same WRC 537 calculation and code check again, so nothing here is a new method. It runs the calculation a few hundred times, so it waits for the button.';
/** The load boxes' names on a sphere or head (WRC 537 Table 1), for the paste preview. */
const SPHERE_NAMES = Object.freeze({ P: 'P', Vc: 'V2', Vl: 'V1', Mc: 'M1', Ml: 'M2', Mt: 'MT' });
const SIGNS_TEXT = Object.freeze({
  CYLINDER: 'Signs follow WRC 537 Figure 2. This is the same convention CAESAR II uses for its WRC input, confirmed against a CAESAR II benchmark. Enter 0 for any load you don\'t have.',
  SPHERE: 'Signs follow WRC 537 Table 1 for a sphere: + P pushes the attachment into the shell; M1, M2, V1 and V2 act as drawn there. A and B lie on axis 2-2, C and D on axis 1-1. Enter 0 for any load you don\'t have.',
});
const SPHERE_CANVAS_NOTE = 'A sphere or head is checked with WRC 537 section 3 only. The sketch, the layout, the stress map, the 3-D preview and the shell FE cross-check are for cylinders, so they are not shown.';

const SHORT_LOCATION = Object.freeze({ ATTACHMENT: '', JUNCTION: 'shell + pad', PAD_EDGE: 'pad edge' });
const TIER_SHORT = Object.freeze({ SOURCE_QUALIFIED: 'γ = 5 row', TABULATED_ROW: 'tabulated γ row', INTERPOLATED: 'interpolated γ', HELD: 'held at a curve end' });
const SPHERE_TIER_SHORT = Object.freeze({ TABULATED_ROW: 'WRC 537 sphere chart', INTERPOLATED: 'between sphere charts', HELD: 'held at a curve end' });

const FIELD_OF = Object.fromEntries(WRC_FIELDS.map((f) => [f.key, f]));

/** Mounts the calculator in `host`, on `start` (the saved vessel). wrc.css is loaded by main.js: the other calculator tabs use it too. */
export function mountWrcCalculator(host, { vessel: start = storedVessel() } = {}) {
  const doc = host.ownerDocument;
  // The vessel (canvas A2) holds every attachment; `state` is the active one as the calculator's case, which
  // the form edits. sync() writes it back into the vessel.
  let vessel = start;
  let state = caseFor(vessel);
  let check = null;
  let checks = null; // canvas A4: spacing and range checks on the layout (vessel-checks.js)
  let batch = null;
  let result = null;
  let fe = null; // { key, status: 'running' | 'done' | 'error', reference, result, error }
  let drag = null; // canvas A3: an attachment being moved on the unrolled view
  let snapOn = true;
  let mapOn = true; // stage B3: the estimated stress map on the unrolled view
  let lastMap = null; // …as last worked out, for the probe and the overlap warnings (stage B4)
  let preview3d = null; // canvas A6: the 3-D preview, loaded the first time it is opened
  // Phase 7.1: FE results by run key for this session, shared by the single cross-check and the vessel queue.
  const feCache = new Map();
  const feErrors = new Map(); // run key → the last error text
  let feJudging = false; // the single run's shown mesh is solved, and the two meshes that judge it are being solved
  let feView = null; // stress-categories/nozzle-view.js (the convergence plots and stress categories), loaded when an FE run starts
  let feViewLoading = false;
  let feFatigue = null; // wrc-fatigue.js's screen (roadmap 3.2), mounted with the first FE result or by its button
  let feFatigueLoading = false;
  const feQueue = createFeQueue({ solve: solveInWorker, cache: feCache });
  let vfe = null; // the vessel queue while it runs: { started, runStarted, done, total, run }
  let vfeOnly = false;
  let wholeShell = null; // roadmap 3.4b: whole-shell-panel.js, once its box has been opened
  let feMapOn = false; // Phase 7.2: the shell-FE field drawn next to the estimate
  let lastFe = null; // …as last drawn: { fields, cases }, for the probe
  // Shared drawing step K2: undo and redo of the inputs (not of which attachment or load case is selected).
  // Started at the first drawing; not saved, so a reload starts a new one.
  let history = null;
  let editKey = null; // the edit being drawn: steps with the same key, one after another, are one step
  let restoring = false; // an undo or redo being drawn: it is not a new step
  let sketchUi = null; // modelling tool step C3: the sketch's editing and selecting (src/app/sketch/interact.js)

  host.classList.add('wrc', 'kit');
  host.innerHTML = `
    ${headerHtml({ title: 'WRC 537 local stress calculator', basis: 'Local stress in a cylinder, sphere or head at a nozzle, trunnion or lug, by WRC Bulletin 537 (2013), with a shell FE cross-check on request. Code check to ASME VIII-2 Part 5 categories.' })}
    <div class="wrc__bar">
      <label class="wrc__title">Title <input data-k="title" type="text" maxlength="120" aria-describedby="wrc-help-title"></label>
      <span class="ui-sr-only" id="wrc-help-title">The vessel's title. Shown on the report and used for the file names.</span>
      <label class="wrc__sys">Units <select data-k="units" aria-describedby="wrc-help-units">${Object.values(UNIT_SYSTEMS).map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}</select></label>
      <span class="ui-sr-only" id="wrc-help-units">Lengths, pressure and stresses. The loads switch to the matching units, so the case itself does not change.</span>
      <label class="wrc__helptoggle"><input type="checkbox" data-act="helpToggle"> Help text</label>
      <select data-act="example" aria-label="Load an example" aria-describedby="wrc-help-example">
        <option value="">Examples…</option>
        <option value="DEFAULT">Blank nozzle-on-cylinder (starting point)</option>
        <option value="GAMMA5_ORACLE">Check case: γ = 5, hand calc</option>
        <option value="CAESAR_GAMMA48">Check case: CAESAR II, γ = 48</option>
        <option value="PAD_36IN">36-inch nozzle with reinforcing pad</option>
        <option value="TRUNNION_10IN">Trunnion, 10-inch on a 24-inch pipe</option>
        <option value="LUG_200X100">Lug, 200 × 100 mm footprint</option>
        <option value="SPHERE_NOZZLE">Sphere: nozzle, γ = 15, τ = 2</option>
        <option value="HEAD_TRUNNION">Ellipsoidal head: solid trunnion</option>
        <option value="VESSEL:TWO_NOZZLES_LUG">Vessel: two nozzles and a lug</option>
        <option value="VESSEL:CAESAR_GLOBAL">Check case: CAESAR II loads in global axes</option>
      </select>
      <span class="ui-sr-only" id="wrc-help-example">Replaces the whole vessel with a worked case. The units you chose are kept.</span>
      <span class="wrc__spacer"></span>
      <button type="button" data-act="undo" title="Undo the last change (Ctrl+Z)" aria-keyshortcuts="Control+Z" disabled>Undo</button>
      <button type="button" data-act="redo" title="Redo (Ctrl+Y)" aria-keyshortcuts="Control+Y Control+Shift+Z" disabled>Redo</button>
      <button type="button" data-act="open">Open file…</button>
      <button type="button" data-act="save">Save file</button>
      <button type="button" data-act="print">Print report</button>
      <button type="button" data-act="download">Download report</button>
      <input type="file" accept=".json,application/json" data-act="file" hidden>
    </div>
    <div data-slot="modellerNote" hidden></div>
    <section class="wrc__canvas" aria-labelledby="wrc-canvas-heading">
      <h2 class="wrc__canvas-h" id="wrc-canvas-heading">Vessel</h2>
      <div class="wrc__atts" role="group" aria-label="Attachments on this shell" aria-describedby="wrc-help-attachments" data-slot="attachments"></div>
      <p class="wrc__fieldhelp" id="wrc-help-attachments">Pick an attachment to edit it in the form below. The shell, pressure, allowables and method settings are shared by all of them; type, size, pad, position, Kn/Kb and load cases belong to each one.</p>
      <div data-slot="vesselChecks"></div>
      <p class="wrc__fieldhelp" data-role="sphere-canvas-note" hidden>${SPHERE_CANVAS_NOTE}</p>
      <details class="wrc__sketch" open><summary>Sketch</summary><div data-slot="sketch"></div></details>
      <details class="wrc__unrolled"><summary>Layout: the shell unrolled (drag attachments to move them)</summary>
        <p class="wrc__fieldhelp" id="wrc-help-unrolled">Drag an attachment to move it, or focus it and use the arrow keys. It snaps to the grid and lines up with the other attachments; hold Shift to move only along or only around, Alt to move freely. Esc while dragging puts it back. This changes its position along and around, as in the form.</p>
        <label class="wrc__helptoggle wrc__snap"><input type="checkbox" data-act="snapToggle" checked> Snap to the grid and the other attachments</label>
        <label class="wrc__helptoggle wrc__snap"><input type="checkbox" data-act="mapToggle" checked> Stress map (an estimate between the WRC 537 points)</label>
        <div class="vunroll" data-slot="unrolled" aria-describedby="wrc-help-unrolled"></div>
        <p class="vunroll__probe" data-role="stress-probe">Point at the shell (or tap it) to read the estimated stress there.</p>
        <label class="wrc__helptoggle wrc__snap"><input type="checkbox" data-act="feMapToggle"> Shell FE next to the estimate (from "Shell FE for every attachment", below)</label>
        <div class="vunroll vunroll--fe" data-slot="feMap" data-role="fe-map-view" hidden></div>
      </details>
      <details class="wrc__preview3d" data-role="preview3d"><summary>3-D preview</summary>
        <div class="v3d" data-slot="preview3d"></div>
      </details>
      <div data-slot="vesselTable"></div>
      <details class="wrc__vfe" data-role="vessel-fe"><summary>Shell FE for every attachment (on request)</summary>
        <p class="wrc__fieldhelp">Runs the shell FE cross-check below for each attachment and each load case, one at a time, in the background. Each run is the same model and the same comparison as the single cross-check. It changes no WRC 537 number. Results are kept while this page is open, so a run whose inputs have not changed is not solved again. Each attachment has its own FE model: attachments close together do not affect each other in it.</p>
        <label class="wrc__helptoggle"><input type="checkbox" data-act="vfeOnly"> Selected attachment only</label>
        <div class="wrc__vfe-actions">
          <button type="button" data-act="runVesselFe">Run FE for all</button>
          <button type="button" data-act="cancelVesselFe" hidden>Cancel</button>
        </div>
        <p class="wrc__help" data-slot="vfeStatus"></p>
        <div data-slot="vfeTable"></div>
      </details>
      <details class="wrc__vfe" data-role="whole-shell"><summary>Solve the whole shell: attachments that affect each other (on request)</summary>
        <p class="wrc__fieldhelp">Puts every attachment on one shell in one shell FE model and shows how far the others change the stress at each, against the same attachment by itself. Give load cases that act together the same name. It runs in the background, changes no WRC 537 number and no other FE result, and decides no pass or fail.</p>
        <div data-slot="wholeShell"></div>
      </details>
    </section>
    <div class="wrc__body">
      <div class="wrc__summary" data-role="wrc-summary">
        <span data-slot="summary"></span>
        <button type="button" data-act="toResults">Results ↓</button>
      </div>
      ${inputCardHtml({ label: 'Inputs', body: `<div data-slot="fields"></div>
        <fieldset class="wrc__group">
          <legend>Load cases at the attachment</legend>
          <div class="wrc__cases" data-slot="caseTabs"></div>
          <details class="wrc__paste" data-role="loads-paste"><summary>Paste loads (every attachment and load case at once)</summary>
            <p class="wrc__fieldhelp" id="wrc-help-paste">${PASTE_HELP}</p>
            <div class="wrc__units">
              <label>Force <select data-paste="forceUnit" aria-describedby="wrc-help-paste">${Object.keys(FORCE_UNITS).map((u) => `<option>${u}</option>`).join('')}</select></label>
              <label>Moment <select data-paste="momentUnit" aria-describedby="wrc-help-paste">${Object.keys(MOMENT_UNITS).map((u) => `<option>${u}</option>`).join('')}</select></label>
            </div>
            <textarea class="wrc__paste-text" data-paste="text" rows="6" spellcheck="false" aria-label="Loads table to paste" aria-describedby="wrc-help-paste" placeholder="Attachment&#9;Case&#9;Type&#9;Fx&#9;Fy&#9;Fz&#9;Mx&#9;My&#9;Mz"></textarea>
            <div data-slot="pastePreview" aria-live="polite"></div>
            <div class="wrc__paste-actions">
              <button type="button" data-act="pasteApply" disabled>Apply</button>
              <button type="button" data-act="pasteClear">Clear</button>
            </div>
          </details>
          <div class="wrc__scale" role="group" aria-label="Multiply loads" data-role="loads-scale">
            <label>Multiply loads by <input data-scale="factor" type="number" step="any" inputmode="decimal" placeholder="1.2" aria-describedby="wrc-help-scale"></label>
            <select data-scale="scope" aria-label="Which load cases to multiply" aria-describedby="wrc-help-scale">${Object.entries(SCALE_SCOPES).map(([k, v]) => `<option value="${k}"${k === 'ATTACHMENT' ? ' selected' : ''}>${v}</option>`).join('')}</select>
            <button type="button" data-act="scaleApply">Multiply</button>
          </div>
          <p class="wrc__scale-note" data-role="scale-note" hidden></p>
          <p class="wrc__fieldhelp" id="wrc-help-scale">1.2 makes the loads 20 % larger. It multiplies the numbers entered, not the pressure, and Undo takes it back in one step.</p>
          <label class="wrc__row wrc__row--name"><span>Case name</span><input data-casename type="text" maxlength="60" aria-describedby="wrc-help-casename"></label>
          <p class="wrc__fieldhelp" id="wrc-help-casename">Shown in the envelope table and the report.</p>
          <label class="wrc__row"><span>Load type</span><select data-casetype aria-describedby="wrc-help-casetype">${Object.entries(WRC_LOAD_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
          <p class="wrc__fieldhelp" id="wrc-help-casetype">Picks the code-check limits for this case (needs S). Not set: ${WRC_LOAD_TYPE_TEXT['']}. Sustained: ${WRC_LOAD_TYPE_TEXT.SUSTAINED}. Occasional: ${WRC_LOAD_TYPE_TEXT.OCCASIONAL}. Operating / expansion: ${WRC_LOAD_TYPE_TEXT.OPERATING}. At a pad edge a sustained or occasional total is held to SPS instead, as ASME VIII-2 Table 5.6 has it. The loads are still the whole case, with pressure added.</p>
          <div class="wrc__units">
            <label>Force <select data-k="forceUnit" aria-describedby="wrc-help-loadunits"></select></label>
            <label>Moment <select data-k="momentUnit" aria-describedby="wrc-help-loadunits"></select></label>
          </div>
          <p class="wrc__fieldhelp" id="wrc-help-loadunits">The units of the numbers below, for every load case. Changing one does not convert the numbers.</p>
          <label class="wrc__row"><span>Loads entered in</span>
            <select data-act="loadAxes" aria-describedby="wrc-help-loadaxes"><option value="WRC">WRC 537 axes (P, Vc, Vl, Mc, Ml, Mt)</option><option value="GLOBAL">Global axes (Fx … Mz), converted</option></select></label>
          <p class="wrc__fieldhelp" id="wrc-help-loadaxes">For this load case. Global axes: type the forces and moments your piping program reports for this nozzle. They are converted to this attachment's WRC 537 loads from its position around the shell, and the WRC boxes show the result.</p>
          <div class="wrc__global" data-slot="global" data-role="global-loads" hidden>
            <div class="wrc__axes" role="group" aria-label="Global axes, shared by every attachment on this shell">
              <label>Vertical <select data-axes="up">${Object.entries(UP_AXES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
              <label>Shell axis <select data-axes="axis">${DIRECTIONS.map((d) => `<option>${d}</option>`).join('')}</select></label>
              <label>0° around <select data-axes="zero"></select></label>
            </div>
            <p class="wrc__fieldhelp">Shared by every attachment on this shell. Shell axis: the global direction from the end the position along is measured from. 0° around: the global direction of an attachment at 0°, at right angles to the shell axis (the top for a horizontal vessel, a plan direction for a vertical one).</p>
            <p class="wrc__frame" data-role="frame"></p>
            <div class="wrc__loads">${GLOBAL_KEYS.map((k) => `
              <label><span><b>${k}</b> <small>global ${FORCE_KEYS.includes(k) ? 'force' : 'moment'}</small></span>
                <input data-gload="${k}" type="number" step="any" inputmode="decimal" aria-describedby="wrc-help-gloads"><em data-gunit="${k}"></em></label>`).join('')}
            </div>
            <p class="wrc__help" id="wrc-help-gloads">${CHECKED_TEXT}</p>
          </div>
          <div class="wrc__loads">${LOADS.map((l) => `
            <label><span><b data-load-label="${l.key}">${l.label}</b> <small data-load-hint="${l.key}">${l.hint}</small></span>
              <input data-load="${l.key}" type="number" step="any" inputmode="decimal" aria-describedby="wrc-help-load-${l.key} wrc-help-signs"><em data-unit="${l.key}"></em></label>
            <p class="wrc__fieldhelp" id="wrc-help-load-${l.key}">${l.help}</p>`).join('')}
          </div>
          <p class="wrc__fieldhelp kit__source" data-role="loads-source"></p>
          <button type="button" data-act="zeroBlanks" hidden>Set the blank loads to 0</button>
          <p class="wrc__help" id="wrc-help-signs">${SIGNS_TEXT.CYLINDER}</p>
        </fieldset>
        <fieldset class="wrc__group">
          <legend>Code check classification</legend>
          <label class="wrc__row"><span>Load bending stress</span>
            <select data-k="bendingClass" aria-describedby="wrc-help-bendingClass">${Object.entries(WRC_BENDING_CLASS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
          <p class="wrc__help" id="wrc-help-bendingClass">Enter S to check Pm ≤ S, PL ≤ 1.5S and PL+Pb+Q ≤ SPS (ASME VIII-2 Part 5 categories). ASME VIII-2 Table 5.6 classes the shell bending from nozzle loads as Q; choose Pb to be conservative for sustained loads. This applies to load cases with no load type, and at a pad edge to sustained and occasional cases too; elsewhere a load type sets its own limits. Leave S blank for stresses only.</p>
        </fieldset>
        <fieldset class="wrc__group">
          <legend data-role="coordinate-legend">Between tabulated γ rows</legend>
          <label class="wrc__row"><span>Interpolation</span>
            <select data-k="coordinate" aria-describedby="wrc-help-coordinate">${Object.entries(WRC_COORDINATES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
          <p class="wrc__help" id="wrc-help-coordinate">WRC 537 tabulates γ = ${WRC_GAMMA_GRID.join(', ')}. Any other γ is interpolated between the two nearest rows.</p>
        </fieldset>
        <fieldset class="wrc__group">
          <legend>Past the end of a curve</legend>
          <label class="wrc__row"><span>Past a curve end</span>
            <select data-k="curveEnd" aria-describedby="wrc-help-curveEnd">${Object.entries(WRC_CURVE_END).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
          <p class="wrc__help" id="wrc-help-curveEnd">${WRC_CURVE_END_HELP}</p>
        </fieldset>
        <fieldset class="wrc__group" data-role="load-directions">
          <legend>Load directions</legend>
          <label class="wrc__row"><span>Load directions</span>
            <select data-k="loadDirections" aria-describedby="wrc-help-loadDirections">${Object.entries(WRC_LOAD_DIRECTIONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
          <p class="wrc__help" id="wrc-help-loadDirections">${WRC_LOAD_DIRECTIONS_HELP}</p>
        </fieldset>
        <fieldset class="wrc__group" data-role="maximum-curves" hidden>
          <legend>Sphere or head: stress peaks</legend>
          <label class="wrc__row"><span>Curve values</span>
            <select data-k="maximumCurves" aria-describedby="wrc-help-maximumCurves">${Object.entries(WRC_MAXIMUM_CURVES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
          <p class="wrc__help" id="wrc-help-maximumCurves">${WRC_MAXIMUM_CURVES_HELP}</p>
        </fieldset>` })}
      <section class="wrc__results" aria-labelledby="wrc-results-heading">
        <h2 class="ui-sr-only wrc__results-h" id="wrc-results-heading" tabindex="-1">Results</h2>
        <div class="wrc__derived" data-slot="derived"></div>
        <div data-slot="envelope"></div>
        <div data-slot="status"></div>
        <div data-slot="table"></div>
        <div data-slot="check"></div>
        <div data-slot="nozzleWall"></div>
        <div data-slot="attachmentSide"></div>
        <details class="wrc__limits" data-role="allowable-loads">
          <summary>Allowable loads and what to change</summary>
          <p class="wrc__help" id="wrc-help-limits">${LIMITS_HELP}</p>
          <button type="button" data-act="limitsRun" aria-describedby="wrc-help-limits">Find the limits</button>
          <div data-slot="limits" aria-live="polite"></div>
        </details>
        <section class="wrc__fe" data-slot="fe">
          <h3 class="wrc__h">Shell FE cross-check <small>(LAFEA shell solver)</small></h3>
          <p class="wrc__help">Solves this geometry with a thin-shell FE model: a stiff attachment (a round plug 10 shell walls thick, or a plate 4 walls thick the size of a rectangular footprint) on a cylinder with clamped ends, about 10 000 DOF. It uses all six of this case's loads (P, Vc, Vl, Mc, Ml, Mt), but not pressure or Kn/Kb. It compares stress intensity at the 8 WRC points and draws the FE stress around the attachment. It runs in the background: the results come in about 1–2 minutes, then a coarser and a finer mesh judge whether each number has converged, in about three times as long again.</p>
          <p class="wrc__help" data-slot="feScope"></p>
          <button type="button" data-act="runFe">Run shell FE cross-check</button>
          <div data-slot="feResult"></div>
          <section data-slot="feFatigue" data-role="wrc-fatigue"><button type="button" data-act="openFatigue">Open the fatigue screen</button></section>
        </section>
        <div data-slot="notes"></div>
      </section>
    </div>
    <p class="ui-sr-only" role="status" data-role="wrc-live"></p>`;

  // Build geometry fields grouped
  const groups = new Map();
  for (const f of WRC_FIELDS) {
    if (!groups.has(f.group)) groups.set(f.group, []);
    groups.get(f.group).push(f);
  }
  // Each field: its row (label, input, unit) and its help line, hidden together when it does not apply.
  const fieldHtml = (f) => {
    const isValue = !f.select && !f.text; // a value shows its source; a method's list and a name do not
    const described = `aria-describedby="${isValue ? `wrc-source-${f.key}` : ''}${f.help ? ` wrc-help-${f.key}` : ''}"`;
    let control;
    if (f.choice) control = `<select data-k="${f.key}" ${described}></select>`;
    else if (f.select) control = `<select data-k="${f.key}" ${described}>${Object.entries(f.select).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>`;
    else if (f.text) control = `<input data-k="${f.key}" type="text" maxlength="40" ${described}>`;
    else control = `<input data-k="${f.key}" type="number" step="any"${f.signed ? '' : ' min="0"'} inputmode="decimal" ${described}><em${f.kind ? ` data-unit-kind="${f.kind}"` : ''}>${f.unit ?? ''}</em>`;
    return `<div class="wrc__field${isValue ? ' kit__field' : ''}" data-field="${f.key}">
      <label class="wrc__row"><span>${f.label}${f.optional ? ' <small>(optional)</small>' : ''}</span>${control}</label>
      ${isValue ? `<p class="wrc__fieldhelp kit__source" id="wrc-source-${f.key}" data-source="${f.key}"></p>` : ''}${f.help ? `<p class="wrc__fieldhelp" id="wrc-help-${f.key}">${f.help}</p>` : ''}</div>`;
  };
  host.querySelector('[data-slot="fields"]').innerHTML = [...groups].map(([group, fields]) => `
    <fieldset class="wrc__group"><legend>${group}</legend>${fields.map(fieldHtml).join('')}</fieldset>`).join('');
  // The radius helper of an ellipsoidal head: what D, h and the offset give, and a button to use L.
  host.querySelector('[data-slot="fields"] fieldset').insertAdjacentHTML('beforeend', `<div class="wrc__field" data-shell="ELLIPSOIDAL_HEAD" data-role="head-radius">
      <p class="wrc__help" data-role="head-radius-text"></p>
      <button type="button" data-act="useHeadRadius">Use L as the radius at the attachment</button></div>`);

  const $ = (sel) => host.querySelector(sel);
  const form = $('.wrc__inputs');
  // Results are in mm and MPa; these show them in the case's units.
  const U = () => unitSystem(state);
  const L = (mm, digits) => lengthText(mm, digits, U());
  const S = (mpa, digits) => stressText(mpa, digits, U());

  // Help text under every input: on unless turned off, remembered in this browser.
  let showHelp = true;
  try { showHelp = globalThis.localStorage?.getItem(HELP_KEY) !== 'off'; } catch { /* storage optional */ }
  function applyHelp() {
    host.classList.toggle('wrc--nohelp', !showHelp);
    $('[data-act="helpToggle"]').checked = showHelp;
  }
  applyHelp();

  /** A stored value as the form shows it in the case's units. An untouched box keeps its exact stored value (readForm). */
  const shown = (key, u) => shownIn(key, state[key], u);
  /** The database dropdowns' options: the schedules follow the size, and their walls the units. */
  function writeChoiceOptions() {
    for (const f of WRC_FIELDS) if (f.choice) setOptions(host, 'data-k', f.key, choiceOptions(f, state));
  }
  /** The force and moment unit lists for the case's system. */
  function writeLoadUnitOptions(u) {
    for (const [key, list] of [['forceUnit', u.force], ['momentUnit', u.moment]]) {
      const select = $(`[data-k="${key}"]`);
      if ([...select.options].map((o) => o.value).join('|') !== list.join('|')) {
        select.innerHTML = list.map((unit) => `<option>${unit}</option>`).join('');
      }
    }
  }
  function writeForm() {
    const u = unitSystem(state);
    writeLoadUnitOptions(u);
    writeChoiceOptions();
    for (const el of host.querySelectorAll('[data-k]')) el.value = shown(el.dataset.k, u);
    writeCase();
  }
  function activeCase() { return state.loadCases[state.activeCase]; }
  /** A stored load as its box shows it (a converted load has more figures than that). */
  const loadShown = (value) => (value === '' ? '' : roundSig(Number(value ?? 0), figures(U())));
  function writeCase() {
    for (const el of host.querySelectorAll('[data-load]')) el.value = loadShown(activeCase().loads?.[el.dataset.load]);
    $('[data-casename]').value = activeCase().name;
    $('[data-casetype]').value = activeCase().loadType ?? '';
    writeGlobal();
    renderCaseTabs();
  }
  /** Canvas A5: the load case's entry (WRC or global axes), the shell's global axes and the global loads. */
  function writeGlobal() {
    const g = activeCase().global;
    $('[data-act="loadAxes"]').value = g ? 'GLOBAL' : 'WRC';
    const axes = cleanAxes(state.axes);
    $('[data-axes="up"]').value = axes.up;
    $('[data-axes="axis"]').value = axes.axis;
    const zero = $('[data-axes="zero"]');
    zero.innerHTML = zeroChoices(axes.axis).map((d) => `<option value="${d}">${d}${d === `+${axes.up}` ? ' (up)' : ''}</option>`).join('');
    zero.value = axes.zero;
    if (g) for (const el of host.querySelectorAll('[data-gload]')) el.value = loadShown(g[el.dataset.gload]);
  }
  /** Shows the global loads when this case uses them, the WRC boxes as their result, and the attachment's direction. */
  function renderGlobal() {
    const g = activeCase().global;
    $('[data-slot="global"]').hidden = !g;
    for (const el of host.querySelectorAll('[data-load]')) {
      el.readOnly = !!g;
      if (g) el.value = loadShown(activeCase().loads?.[el.dataset.load]);
    }
    if (!g) return;
    for (const k of GLOBAL_KEYS) $(`[data-gunit="${k}"]`).textContent = FORCE_KEYS.includes(k) ? state.forceUnit : state.momentUnit;
    const f = frameAt(state.axes, state.attachmentAngle);
    $('[data-role="frame"]').innerHTML = `${escapeHtml(axesText(state.axes))}. Direction cosines, as CAESAR II shows them: shell axis ${cosineText(f.L)}, ${escapeHtml(state.attachmentName)} at ${fmt(cleanAngle(state.attachmentAngle), 1)}° ${cosineText(f.n)}.${isVertical(state.axes) ? ' The drawings show the shell lying down, with 0° at the top.' : ''}`;
  }
  /** Drawing the case buttons again drops the keyboard focus: note which case button had it… */
  function caseFocus() {
    const el = doc.activeElement;
    if (!el?.matches?.('button[data-case]') || !host.contains(el)) return null;
    return { el, selector: `${el.closest('.wrc__envelope') ? '.wrc__envelope' : '.wrc__cases'} button[data-case="${el.dataset.case}"]` };
  }
  /** …and put it back on the new button for the same case. */
  function restoreCaseFocus(saved) {
    if (saved && !saved.el.isConnected) $(saved.selector)?.focus();
  }
  function renderCaseTabs() {
    const saved = caseFocus();
    drawCaseTabs();
    restoreCaseFocus(saved);
  }
  function drawCaseTabs() {
    $('[data-slot="caseTabs"]').innerHTML = `${state.loadCases.map((c, i) => `
      <button type="button" data-case="${i}" class="${i === state.activeCase ? 'is-active' : ''}" aria-pressed="${i === state.activeCase}">${escapeHtml(c.name)}</button>`).join('')}
      <button type="button" data-act="addCase" title="Copy this case as a new one"${state.loadCases.length >= MAX_CASES ? ' disabled' : ''}>+ Add case</button>
      ${state.loadCases.length > 1 ? '<button type="button" data-act="deleteCase" title="Delete this case">Delete case</button>' : ''}`;
  }
  function selectCase(index) {
    state.activeCase = Math.max(0, Math.min(state.loadCases.length - 1, index));
    writeCase();
    render();
  }
  /** The form as a case: lengths back to mm and stresses to MPa. The system itself changes only in switchUnits. */
  function readForm() {
    const u = unitSystem(state);
    const next = { ...state, loadCases: state.loadCases.map((c) => ({ ...c, loads: { ...c.loads }, ...(c.global ? { global: { ...c.global } } : {}) })) };
    for (const el of host.querySelectorAll('[data-k]')) {
      const key = el.dataset.k;
      if (key === 'units') continue;
      const value = el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value;
      // An untouched box keeps its exact stored value, so showing it in inches does not move it.
      next[key] = KIND[key] && value !== '' ? (String(value) === String(shown(key, u)) ? state[key] : fromDisplay(KIND[key], value, u)) : value;
    }
    const current = next.loadCases[next.activeCase];
    // Loads entered in global axes: those boxes are read, and the WRC boxes only show their conversion.
    const [boxes, key, stored] = current.global
      ? ['[data-gload]', 'gload', state.loadCases[state.activeCase].global ?? {}]
      : ['[data-load]', 'load', state.loadCases[state.activeCase].loads ?? {}];
    const into = current.global ?? current.loads;
    for (const el of host.querySelectorAll(boxes)) {
      const typed = el.value === '' ? '' : Number(el.value); // a blank load is asked for, not taken as 0
      // An untouched box keeps the exact stored load (a converted one has more figures than it shows).
      into[el.dataset[key]] = String(typed) === String(loadShown(stored[el.dataset[key]])) ? stored[el.dataset[key]] : typed;
    }
    current.name = $('[data-casename]').value || `Case ${next.activeCase + 1}`;
    // Step E4: the load type of this case; none is stored as no key, as in older files.
    const type = $('[data-casetype]').value;
    if (type) current.loadType = type; else delete current.loadType;
    return next;
  }

  /** The form as a case after `key` changed. A size, schedule, material or temperature also fills its values, in the boxes too. */
  function readChanged(key) {
    const next = readForm();
    if (!isDatabaseChoice(key) || String(next[key]) === String(state[key])) return next;
    const before = state;
    state = withWrcInput({ ...next, [key]: before[key] }, key, next[key]);
    writeChoiceOptions();
    for (const f of WRC_FIELDS) if (f.key !== key && (f.choice || String(state[f.key]) !== String(next[f.key]))) $(`[data-k="${f.key}"]`).value = shown(f.key, U());
    const after = state;
    state = before;
    return after;
  }

  function sync() {
    state = withGlobalLoads(state); // canvas A5: loads entered in global axes follow the attachment's angle
    vessel = withCase(vessel, vessel.active, state);
    return vessel;
  }

  /** Where each value came from, what is still blank, and the line at the top of the input card (the page kit's). */
  function renderInputStates(sphere) {
    const states = wrcFieldStates(state);
    showFieldStates(host, states);
    showInputStatus(host, inputStatus(missingWrcInputs(state, sphere ? (k) => SPHERE_NAMES[k] : undefined), states));
    const loads = loadsState(state);
    const line = $('[data-role="loads-source"]');
    line.textContent = loads.text;
    line.dataset.state = loads.state;
    $('[data-act="zeroBlanks"]').hidden = !Object.values(activeCase().global ?? activeCase().loads).some(isBlank);
    for (const el of host.querySelectorAll('[data-load], [data-gload]')) el.setAttribute('aria-invalid', String(!el.readOnly && isBlank(el.value)));
  }

  /** Step E1: the texts that change with the shell kind (load signs, interpolation, global-axes entry). */
  function renderShellKind(sphere) {
    $('#wrc-help-signs').textContent = sphere ? SIGNS_TEXT.SPHERE : SIGNS_TEXT.CYLINDER;
    $('[data-role="maximum-curves"]').hidden = !sphere;
    $('[data-role="coordinate-legend"]').textContent = sphere ? 'Between WRC 537 nozzle charts' : 'Between tabulated γ rows';
    $('#wrc-help-coordinate').textContent = sphere
      ? 'A nozzle on a sphere is read on the chart for its γ = rm/t and τ = T/t (γ 5: τ 0.25–4; γ 15: τ 1–10; γ 50: τ 4–10). Between charts the curve values are interpolated in γ, then τ: engineering judgement.'
      : `WRC 537 tabulates γ = ${WRC_GAMMA_GRID.join(', ')}. Any other γ is interpolated between the two nearest rows.`;
    const globalOption = $('[data-act="loadAxes"] option[value="GLOBAL"]');
    globalOption.disabled = sphere && !activeCase().global;
    globalOption.textContent = sphere ? 'Global axes (cylinders only)' : 'Global axes (Fx … Mz), converted';
  }
  /** Step E1: the derived values of a sphere or head. */
  /** Step E3: Kn, Kb and r/T when they come from Appendix B. */
  function scfChips(scf) {
    const a = scf?.appendixB;
    if (!a) return '';
    return `${chip('r/T', fmt(a.rOverT, 3), a.inRange ? 'ok' : 'warn', 'Figure B-2: 0.04–3.5')}${chip('Kn (B.54)', fmt(a.Kn, 3))}${chip('Kb (B.56)', fmt(a.Kb, 3))}`;
  }
  function sphereChips(id, label, g, extra = '') {
    const hollow = g.kind === 'HOLLOW' && !g.rectangular;
    return `<div class="wrc__derived-set" data-location="${id}" data-shell="sphere">
      ${label ? `<span class="wrc__derived-label">${escapeHtml(label)}</span>` : ''}
      ${chip(id === 'JUNCTION' ? 'T, shell + pad' : 'T (corroded)', `${L(g.T, 2)} ${U().length}`)}
      ${chip('Rm', `${L(g.Rm, 1)} ${U().length}`)}
      ${chip(g.rectangular ? 'U = 0.875·c1/√(Rm·T)' : 'U = r0/√(Rm·T)', fmt(g.U, 3), '', 'Each chart curve has its own U range, about 0.05–2.2')}
      ${hollow ? `${chip('γ = rm/t', fmt(g.nozzleGamma, 2))}${chip('τ = T/t', fmt(g.nozzleTau, 2))}` : chip('Charts', id === 'PAD_EDGE' ? 'rigid (pad edge)' : 'rigid')}
      ${chip('Dm/T', fmt(g.DmOverT, 1), g.DmOverT >= 20 ? '' : 'warn', 'Figure A-1: 20 or more')}${extra}</div>`;
  }
  /** The method line of a sphere result: each location's chart, labelled when there is a pad. */
  function sphereTierText(r) {
    const texts = r.locations.map((l) => `${r.padded ? `${l.label}: ` : ''}${l.result.tierText ?? WRC_TIER_TEXT[l.result.tier]}`);
    return [...new Set(texts)].join(' ');
  }

  function render() {
    const savedFocus = caseFocus();
    check = checkVessel(sync()); // every attachment, each on its own
    batch = check.rows[vessel.active].batch;
    result = batch.cases[state.activeCase].result; // calculateWrcAttachment: one location, or two with a pad
    const sphere = isSphereShell(state);
    for (const row of host.querySelectorAll('.wrc__field')) {
      row.hidden = !fieldApplies(FIELD_OF[row.dataset.field] ?? { shell: row.dataset.shell }, state);
    }
    // A fieldset whose every field is hidden (the cylinder length on a sphere) is hidden too.
    for (const set of host.querySelectorAll('[data-slot="fields"] fieldset')) set.hidden = [...set.querySelectorAll('.wrc__field')].every((f) => f.hidden);
    renderShellKind(sphere);
    renderInputStates(sphere);
    renderHeadRadius();
    renderCanvas();
    for (const em of host.querySelectorAll('[data-unit-kind]')) em.textContent = U()[em.dataset.unitKind];
    for (const l of LOADS) {
      host.querySelector(`[data-unit="${l.key}"]`).textContent = ['P', 'Vc', 'Vl'].includes(l.key) ? state.forceUnit : state.momentUnit;
      const shown = sphere ? SPHERE_LOADS[l.key] : l;
      host.querySelector(`[data-load-label="${l.key}"]`).textContent = shown.label;
      host.querySelector(`[data-load-hint="${l.key}"]`).textContent = shown.hint;
      host.querySelector(`#wrc-help-load-${l.key}`).textContent = shown.help;
    }
    renderGlobal();
    const chipSets = result.locations.length
      ? result.locations.map((l) => ({ id: l.id, label: result.padded ? l.label : '', g: l.result.geometry, scf: l.result.stressConcentration }))
      : [{ id: 'ATTACHMENT', label: '', g: deriveWrcGeometry(state) }];
    $('[data-slot="derived"]').innerHTML = chipSets.map(({ id, label, g, scf }) => {
      const extra = scfChips(scf);
      if (g.sphere) return sphereChips(id, label, g, extra);
      const tier = Number.isFinite(g.gamma) ? classifyGamma(g.gamma).tier : WRC_TIER.BLOCKED;
      const gammaTone = Number.isFinite(g.gamma) ? ({ SOURCE_QUALIFIED: 'ok', TABULATED_ROW: 'ok', INTERPOLATED: 'warn' }[tier] ?? 'bad') : '';
      const betaOk = g.beta >= WRC_BETA_RANGE.minimum && g.beta <= WRC_BETA_RANGE.maximum;
      return `<div class="wrc__derived-set" data-location="${id}">
        ${label ? `<span class="wrc__derived-label">${escapeHtml(label)}</span>` : ''}
        ${chip(id === 'JUNCTION' ? 'T, shell + pad' : 'T (corroded)', `${L(g.T, 2)} ${U().length}`)}
        ${chip('Rm', `${L(g.Rm, 1)} ${U().length}`)}
        ${chip('γ = Rm/T', fmt(g.gamma, 2), gammaTone, `Allowed ${WRC_GAMMA_GRID[0]}–${WRC_GAMMA_GRID.at(-1)}`)}
        ${g.rectangular ? `${chip('β1 = c1/Rm', fmt(g.beta1, 3))}${chip('β2 = c2/Rm', fmt(g.beta2, 3))}
        ${chip('β1/β2', fmt(g.ratio, 3), Number.isFinite(g.ratio) ? (g.ratio >= 0.25 - 1e-12 && g.ratio <= 4 + 1e-12 ? 'ok' : 'bad') : '', 'Allowed 0.25–4 (WRC 537 Tables 6–8)')}`
    : chip('β = 0.875·r0/Rm', fmt(g.beta, 3), Number.isFinite(g.beta) ? (betaOk ? 'ok' : 'bad') : '', 'Allowed 0.05–0.5')}${extra}</div>`;
    }).join('');

    renderEnvelope();
    renderCheck();
    renderNozzleWall();
    renderAttachmentSide();
    renderLimitsStale();
    renderFe();
    const tierClass = { SOURCE_QUALIFIED: 'ok', TABULATED_ROW: 'ok', INTERPOLATED: 'warn', HELD: 'warn', BLOCKED: 'bad' }[result.tier];
    if (result.ok) {
      const gov = result.governing;
      $('[data-slot="status"]').innerHTML = `
        <div class="wrc__tier wrc__tier--${tierClass}">${escapeHtml(sphere ? sphereTierText(result) : wrcTierText(result))}</div>
        <div class="wrc__gov"><span>Governing stress intensity</span>
          <strong>${S(gov.stressIntensity, 2)} <small>${U().stress}</small></strong>
          <span>at point <b>${gov.location}</b>${result.padded ? `, ${escapeHtml(gov.label.toLowerCase())}` : ''}. This is the maximum over the 8 WRC points${result.padded ? ' at each location' : ''} only.</span></div>
        ${result.locations.filter((l) => l.result.factorSpread).map((l) => spreadHtml(l, result.padded, U())).join('')}`;
      $('[data-slot="table"]').innerHTML = result.locations.map((l) => {
        const r = l.result;
        const isGovLocation = l.id === gov.locationId;
        return `${result.padded ? `<h3 class="wrc__h" data-location="${l.id}">${escapeHtml(l.label)} <small>${S(r.governing.stressIntensity, 2)} ${U().stress} at ${r.governing.location}</small></h3>` : ''}
        <table class="wrc__table wrc__points" data-location="${l.id}"><thead><tr><th>Point</th>${sphere ? '<th>σx radial</th><th>σy tangential</th>' : '<th>σφ circ.</th><th>σx long.</th>'}<th>τ shear</th><th>Stress intensity</th></tr></thead>
        <tbody>${r.rows.map((row) => `<tr${isGovLocation && row.location === gov.location ? ' class="is-gov"' : ''}>
          <td>${row.location}</td><td>${S(sphere ? row.radial : row.circumferential, 2)}</td><td>${S(sphere ? row.tangential : row.longitudinal, 2)}</td><td>${S(row.shear, 2)}</td><td><b>${S(row.stressIntensity, 2)}</b></td></tr>`).join('')}
        </tbody><caption>${U().stressLong}. u = outside surface, l = inside surface. ${sphere ? 'A and B on axis 2-2 (M2, V2), C and D on axis 1-1 (M1, V1), WRC 537 Table 1. σx is radial from the attachment, σy tangential to it.' : 'A, B on the longitudinal axis; C, D on the circumferential axis.'}${result.padded ? ` T = ${L(r.geometry.T, 2)} ${U().length}, attachment ${r.geometry.rectangular ? `${L(2 * r.geometry.c2, 1)} along × ${L(2 * r.geometry.c1, 1)} around` : `diameter ${L(2 * r.geometry.r0, 1)}`} ${U().length}.` : ''}</caption></table>${r.rectangular ? rectTermsTable(r, l.id) : ''}`;
      }).join('');
    } else {
      $('[data-slot="status"]').innerHTML = `
        <div class="wrc__tier wrc__tier--bad">Not calculated</div>
        <ul class="wrc__reasons">${result.reasons.map((r) => `<li>${escapeHtml(r.text)}${r.fix ? `<br><span>→ ${escapeHtml(r.fix)}</span>` : ''}</li>`).join('')}</ul>`;
      $('[data-slot="table"]').innerHTML = '';
    }
    $('[data-slot="notes"]').innerHTML = `
      ${result.warnings.length ? `<ul class="wrc__notes">${result.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>` : ''}
      <p class="wrc__help">Only stress in the shell at the attachment${hasPad(state) ? ' and at the pad edge' : ''} is calculated, not in the ${attachmentNoun(state)}${hasPad(state) ? ', pad or its welds' : ' or its weld'}${attachmentExceptions(result.attachmentSide, result.nozzleWall)}. ${state.pressureStressMethod === 'LAME' ? 'Pressure adds the thick-wall (Lamé) stress at each surface.' : 'Pressure adds the thin-shell membrane stress only.'}</p>`;
    renderSummary(result.ok ? tierClass : 'bad');
    restoreCaseFocus(savedFocus);
    saveVessel(vessel);
    recordStep();
  }

  /** The ellipsoidal head's radius helper (ASME VIII-2 4.3.7.1), shown only for that shell. */
  function renderHeadRadius() {
    const text = $('[data-role="head-radius-text"]');
    const button = $('[data-act="useHeadRadius"]');
    const hr = headRadiusFromInput(state);
    if (!hr) { text.textContent = 'Give the head\'s inside diameter to work out the radius at the attachment (ASME VIII-2 4.3.7.1).'; button.disabled = true; return; }
    if (!Number.isFinite(hr.k)) { text.textContent = hr.problems.join(' '); button.disabled = true; return; }
    const l = (mm) => `${L(mm, 1)} ${U().length}`;
    text.textContent = [
      `k = D/(2h) = ${fmt(hr.k, 3)}.`,
      hr.inRange ? `ASME VIII-2 4.3.7.1: L = D·(0.44·k + 0.02) = ${l(hr.L)}; knuckle radius ${l(hr.r)}; the crown ends ${l(hr.crownEdge)} from the axis.` : hr.problems.join(' '),
      `The true ellipsoid at the attachment's centre: ${l(hr.R1)} along the meridian, ${l(hr.R2)} around.`,
      hr.inCrown ? '' : `The attachment reaches ${l(hr.edge)} from the axis, past the crown.`,
      hr.used ? 'L is in use as the radius.' : '',
    ].filter(Boolean).join(' ');
    button.disabled = !hr.inRange || hr.used;
  }

  /** Shared drawing step K2: the inputs as drawn become a step (one run of typing in a box is one step). */
  function recordStep() {
    const snapshot = wrcVesselAdapter.snapshot(vessel);
    if (!history) history = createHistory(snapshot);
    else if (restoring) history.replace(snapshot);
    else history.record(snapshot, editKey);
    editKey = null;
    $('[data-act="undo"]').disabled = !history.canUndo;
    $('[data-act="redo"]').disabled = !history.canRedo;
  }
  /**
   * Back to a step: the same path as opening a file (the vessel replaced, the form written, everything drawn),
   * so the results and any FE answer are those of the inputs shown. The selected attachment and load case stay
   * where they are when they still exist.
   */
  function restoreStep(snapshot, done) {
    if (snapshot === null) return;
    const next = JSON.parse(snapshot);
    const n = next.attachments.length;
    const same = n === vessel.attachments.length;
    next.attachments = next.attachments.map((a, i) => {
      const was = same ? vessel.attachments[i].activeCase : 0;
      return { ...a, activeCase: Number.isInteger(was) && was < a.loadCases.length ? was : 0 };
    });
    next.active = Math.min(vessel.active, n - 1);
    restoring = true;
    try {
      vessel = next;
      state = caseFor(vessel);
      writeForm();
      render();
    } finally {
      restoring = false;
    }
    announce(`${done}. ${state.attachmentName} selected.`);
  }
  const undoStep = () => { if (history?.canUndo) restoreStep(history.undo(), 'Undone'); };
  const redoStep = () => { if (history?.canRedo) restoreStep(history.redo(), 'Redone'); };

  /** The other attachments as cases, for the sketch and the report. */
  const otherCases = () => vessel.attachments.map((_, i) => i).filter((i) => i !== vessel.active).map((i) => caseFor(vessel, i));

  /** Every attachment as the calculator's case, in the vessel's units. */
  function allCases() { return vessel.attachments.map((_, i) => caseFor(vessel, i)); }

  /**
   * Canvas A2–A3: the attachment buttons, the sketch of the whole shell, the unrolled layout and the table
   * of all attachments.
   */
  function renderCanvas() {
    const focusedAtt = doc.activeElement?.closest?.('[data-attachment], [data-move]');
    let focusSel = null;
    if (focusedAtt && host.contains(focusedAtt)) {
      focusSel = focusedAtt.dataset.move !== undefined ? `[data-move="${focusedAtt.dataset.move}"]`
        : `${focusedAtt.closest('.wrc__vessel') ? '.wrc__vessel' : '.wrc__atts'} [data-attachment="${focusedAtt.dataset.attachment}"]`;
    }
    const cases = allCases();
    checks = vesselChecks(cases, check.rows.map((r) => r.batch));
    // Step E1: the drawings, the layout and the FE are for a cylinder; a sphere or head shows a note instead.
    const sphere = isSphereShell(state);
    for (const sel of ['.wrc__sketch', '.wrc__unrolled', '[data-role="preview3d"]', '[data-role="vessel-fe"]', '[data-role="whole-shell"]', '[data-slot="fe"]']) $(sel).hidden = sphere;
    $('[data-role="sphere-canvas-note"]').hidden = !sphere;
    if (sphere) {
      lastMap = null;
    } else {
      const layout = unrolledLayout(cases, { span: drag?.span });
      // The map is worked out even when hidden: its overlapping zones (stage B4) are listed with the checks.
      lastMap = stressMap(cases, check.rows.map((r) => r.batch), layout);
      const map = mapOn ? lastMap : null;
      $('[data-slot="unrolled"]').innerHTML = buildUnrolledHtml(cases, vessel.active, {
        layout, how: drag?.how ?? null, flags: checks.flags, methods: checks.methods, map, mapNote: map ? stressMapNote(map, U()) : '',
      });
    }
    const n = vessel.attachments.length;
    const flagWord = { bad: 'not calculated', fe: 'FE only', close: 'too close' };
    $('[data-slot="attachments"]').innerHTML = `${vessel.attachments.map((a, i) => `
      <button type="button" data-attachment="${i}" class="${i === vessel.active ? 'is-active' : ''}" aria-pressed="${i === vessel.active}"${checks.flags[i] ? ` data-flag="${checks.flags[i]}"` : ''}>${escapeHtml(a.attachmentName)} <small>${escapeHtml(attachmentSize(caseFor(vessel, i)))}</small>${checks.flags[i] ? ` <em class="wrc__attflag">${flagWord[checks.flags[i]]}</em>` : ''}</button>`).join('')}
      <button type="button" data-act="addAttachment" title="A new attachment with the selected one's type and size, a quarter turn further round. Its loads are blank, for you to enter."${n >= MAX_ATTACHMENTS ? ' disabled' : ''}>+ Add attachment</button>
      <button type="button" data-act="duplicateAttachment" title="Copy the selected attachment with its load cases and loads, a quarter turn further round"${n >= MAX_ATTACHMENTS ? ' disabled' : ''}>Duplicate ${escapeHtml(state.attachmentName)} with its loads</button>
      ${n > 1 ? '<button type="button" data-act="deleteAttachment" title="Delete the selected attachment">Delete attachment</button>' : ''}
      ${!sphere && isRectangular(state) ? '<button type="button" data-act="openModeller" title="Build the selected lug in 3D on its shell in the Local modeller, and run its shell FE there. It replaces the model there; Undo there brings that model back.">Open in modeller</button>' : ''}`;
    const otherIndexes = vessel.attachments.map((_, i) => i).filter((i) => i !== vessel.active);
    const sketchHtml = sphere ? '' : buildVesselSketchHtml(state, { others: otherCases(), otherIndexes, interactive: true });
    if (sketchUi) sketchUi.draw(sketchHtml); else $('[data-slot="sketch"]').innerHTML = sketchHtml;
    $('[data-slot="vesselTable"]').innerHTML = n > 1 ? `${vesselTableHtml()}
      <div class="wrc__vreport" data-role="vessel-report-actions">
        <button type="button" data-act="printVessel">Print vessel report</button>
        <button type="button" data-act="downloadVessel">Download vessel report</button>
        <span class="wrc__fieldhelp">Every attachment in one report: the shell, a summary, the layout, and each attachment's full calculation. "Print report" above gives the selected attachment only.</span>
      </div>` : '';
    $('[data-slot="vesselChecks"]').innerHTML = vesselChecksHtml(cases);
    renderVesselFe();
    if (wholeShell && (wholeShell.running || $('[data-role="whole-shell"]').open)) wholeShell.refresh();
    if (!sphere && preview3d && $('[data-role="preview3d"]').open) preview3d.update(cases, vessel.active);
    if (focusSel && !focusedAtt.isConnected) $(focusSel)?.focus({ preventScroll: true });
  }
  function attachmentSize(c) {
    const u = unitSystem(c);
    // As typed: 6 significant figures in SI, 4 in US (the sketch's labels read the same).
    const len = (mm) => (mm === '' || !Number.isFinite(Number(mm)) ? '?' : `${Number(roundSig(Number(mm) / u.mmPer, u.id === 'SI' ? 6 : 4))}`);
    if (isRectangular(c)) return `${attachmentNoun(c)} ${len(c.attachmentLength)} × ${len(c.attachmentWidth)} ${u.length}`;
    return `${attachmentNoun(c)} Ø${len(c.attachmentOutsideDiameter)} ${u.length}`;
  }
  /** Canvas A4: what the checks found, worst first; nothing with one attachment that is calculated. */
  function vesselChecksHtml(cases) {
    const messages = [...vesselMessages(cases, checks), ...overlapMessages(cases, lastMap)];
    if (!messages.length) return '';
    const mark = { bad: '✕', fe: '◇', close: '!', zone: '≈', note: '·', ok: '✓' };
    const items = messages.map((m) => `<li class="wrc__vcheck wrc__vcheck--${m.level}" data-level="${m.level}"><span aria-hidden="true">${mark[m.level]}</span> ${escapeHtml(m.text)}</li>`).join('');
    const why = checks.close.length
      ? '<p class="wrc__fieldhelp">WRC 537 has no rule for attachments close together, so this app uses an edge gap of at least 2.5·√(Rm·T). Each attachment is still checked on its own, and nothing is combined: for these, consider FE (LAFEA) or your company rule.</p>'
      : '';
    return `<ul class="wrc__vchecks" data-role="vessel-checks" aria-label="Checks on the layout">${items}</ul>${why}`;
  }
  function nearestCell(i) {
    const near = checks.nearest[i];
    if (!near) return '—';
    const other = escapeHtml(vessel.attachments[near.other].attachmentName);
    if (near.overlap) return `<span class="wrc__bad">overlaps ${other}</span>`;
    const text = `${other}, ${gapLabel(near.gap, U())}`;
    return near.gap < checks.rule.limit ? `<span class="wrc__warn">${text}</span>` : text;
  }
  /** Stage B2: the method and why, in a cell; the whole sentence for the pointer and screen readers. */
  function methodCell(m) {
    return `<td data-col="method" data-method="${m.kind}" title="${escapeHtml(m.reason)}"><span class="wrc__method wrc__method--${m.tone}">${escapeHtml(m.label)}</span><small>${escapeHtml(m.short)}</small><span class="ui-sr-only">. ${escapeHtml(m.reason)}</span></td>`;
  }
  function vesselTableHtml() {
    const rows = check.rows.map((row) => {
      const c = row.input;
      const gov = row.governing;
      const cc = row.batch.codeCheck;
      const station = c.attachmentStation === '' || c.attachmentStation === null || c.attachmentStation === undefined ? '—' : L(Number(c.attachmentStation), 0);
      const govRow = row.index === check.governingIndex;
      return `<tr data-attachment-row="${row.index}" class="${row.index === vessel.active ? 'is-active' : ''}${govRow ? ' is-gov' : ''}">
        <td><button type="button" class="wrc__linkbtn" data-attachment="${row.index}"${row.index === vessel.active ? ' aria-current="true"' : ''}>${escapeHtml(row.name)}</button></td>
        <td>${escapeHtml(attachmentSize(c))}</td>${methodCell(checks.methods[row.index])}<td>${station}</td><td>${fmt(cleanAngle(c.attachmentAngle), 0)}°</td>
        <td data-col="nearest">${nearestCell(row.index)}</td>
        <td>${gov ? `<b>${S(gov.stressIntensity, 2)}</b>` : '<span class="wrc__bad">not calculated</span>'}</td>
        <td>${gov ? `${gov.location}${gov.locationId && gov.locationId !== 'ATTACHMENT' ? ` <small>${SHORT_LOCATION[gov.locationId]}</small>` : ''}` : '—'}</td>
        <td>${gov ? escapeHtml(gov.name) : '—'}</td>
        <td>${cc ? `<span class="${cc.pass ? 'wrc__ok' : 'wrc__bad'}">${cc.pass ? 'pass' : 'FAIL'}</span>` : '—'}</td></tr>`;
    }).join('');
    const g = check.governingIndex === null ? null : check.rows[check.governingIndex];
    return `<div class="wrc__vessel-wrap"><table class="wrc__table wrc__vessel"><thead><tr><th>Attachment</th><th>Type and size</th><th>Method</th><th>Along (${U().length})</th><th>Around</th><th>Nearest, edge gap</th><th>Governing SI (${U().stress})</th><th>Point</th><th>Load case</th><th>Code check</th></tr></thead>
      <tbody>${rows}</tbody>
      <caption>All attachments on this shell, the worst load case of each. Pick one to edit it.${g ? ` Highest: ${escapeHtml(g.name)}, ${S(g.governing.stressIntensity, 2)} ${U().stress}.` : ''} Each attachment is checked on its own: WRC 537 does not cover two attachments close together.${checks.rule ? ` The nearest edge gap is amber under 2.5·√(Rm·T) = ${gapLabel(checks.rule.limit, U())}.` : ''}</caption></table></div>`;
  }
  function selectAttachment(index) {
    sync();
    vessel = { ...vessel, active: Math.max(0, Math.min(vessel.attachments.length - 1, index)) };
    state = caseFor(vessel);
    writeForm();
    render();
  }
  function setVessel(next) {
    vessel = normalizeVessel(next);
    state = caseFor(vessel);
    writeForm();
    render();
  }

  /**
   * Step L1 (decision 24): the paste box. The plan is worked out again on every change of the text or its units,
   * from the inputs as they are now; Apply writes its vessel as one step (one undo), the same path as opening a file.
   */
  let pastePlan = null;
  const FORCE_LOAD_KEYS = new Set([...FORCE_KEYS, 'P', 'Vc', 'Vl']);
  function renderPastePreview() {
    const text = $('[data-paste="text"]').value;
    const slot = $('[data-slot="pastePreview"]');
    const apply = $('[data-act="pasteApply"]');
    if (!text.trim()) { pastePlan = null; slot.innerHTML = ''; apply.disabled = true; return; }
    pastePlan = planLoadsPaste(sync(), parseLoadsTable(text), {
      forceUnit: $('[data-paste="forceUnit"]').value, momentUnit: $('[data-paste="momentUnit"]').value,
    });
    apply.disabled = !pastePlan.vessel;
    if (pastePlan.problems.length) {
      slot.innerHTML = `<p class="wrc__paste-head">Not ready: fix ${pastePlan.problems.length > 1 ? 'these' : 'this'} in the table first.</p>
        <ul class="wrc__notes" data-role="paste-problems">${pastePlan.problems.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`;
      return;
    }
    const names = isSphereShell(state) ? SPHERE_NAMES : null;
    const typeText = (c) => `${WRC_LOAD_TYPES[c.type] ?? ''}${c.typeFrom === 'name' ? ' (from the name)' : c.typeFrom === 'kept' ? ' (kept)' : ''}`;
    const loadText = (c) => Object.entries(c.stored)
      .map(([k, v]) => `${names?.[k] ?? k} ${roundSig(v, 6)} ${FORCE_LOAD_KEYS.has(k) ? c.forceUnit : c.momentUnit}`).join(', ');
    slot.innerHTML = `<p class="wrc__paste-head" data-role="paste-summary">Ready: ${escapeHtml(pasteSummary(pastePlan.changes, pastePlan.dropped))}</p>
      <div class="wrc__paste-wrap"><table class="wrc__table wrc__paste-table" data-role="paste-preview">
        <thead><tr><th>Line</th><th>Attachment</th><th>Load case</th><th>Change</th><th>Type</th><th>Loads, as the attachment will hold them</th></tr></thead>
        <tbody>${pastePlan.changes.map((c) => `<tr><td>${c.line}</td><td>${escapeHtml(c.attachment)}</td><td>${escapeHtml(c.caseName)}</td>
          <td>${c.action === 'add' ? 'Add' : 'Replace'}</td><td>${escapeHtml(typeText(c))}</td>
          <td>${c.axes === 'GLOBAL' ? 'Global axes: ' : ''}${escapeHtml(loadText(c))}</td></tr>`).join('')}</tbody>
      </table></div>`;
  }
  function applyPaste() {
    renderPastePreview(); // the plan for the inputs as they are at this moment
    if (!pastePlan?.vessel) return;
    const done = pasteSummary(pastePlan.changes, pastePlan.dropped);
    setVessel(pastePlan.vessel);
    $('[data-paste="text"]').value = '';
    pastePlan = null;
    $('[data-act="pasteApply"]').disabled = true;
    $('[data-slot="pastePreview"]').innerHTML = `<p class="wrc__paste-head" data-role="paste-done">Pasted ${escapeHtml(done)} Undo takes the whole paste back.</p>`;
    announce(`Pasted ${done}`);
  }
  /** Multiply loads (loads-scale.js): the planned vessel applied as one step, the same path as a paste. */
  function applyScale() {
    const plan = scaleLoads(sync(), $('[data-scale="factor"]').value, $('[data-scale="scope"]').value);
    if (plan.vessel) {
      history?.seal();
      setVessel(plan.vessel);
      $('[data-scale="factor"]').value = ''; // so a second press does not multiply again
    }
    const note = $('[data-role="scale-note"]');
    note.hidden = false;
    note.classList.toggle('wrc__bad', Boolean(plan.problem));
    note.textContent = plan.problem ?? `${plan.text} Undo takes it back.`;
    announce(note.textContent);
  }

  /**
   * The governing result in one line: in the strip that stays in view when the form and the results
   * are in one column (a tablet held upright, a phone), and, as a sentence, for screen readers.
   */
  function renderSummary(tone) {
    const multi = batch.cases.length > 1 ? `${activeCase().name}: ` : '';
    const cc = result.ok ? result.codeCheck : null;
    let line;
    let spoken;
    if (result.ok) {
      const gov = result.governing;
      const where = result.padded ? `, ${gov.label.toLowerCase()}` : '';
      line = `${multi}governing ${S(gov.stressIntensity, 2)} ${U().stress} at ${gov.location}${where} · ${(isSphereShell(state) ? SPHERE_TIER_SHORT : TIER_SHORT)[result.tier]}${cc ? ` · code check ${cc.pass ? 'PASS' : 'FAIL'}` : ''}`;
      spoken = `${multi}governing stress intensity ${S(gov.stressIntensity, 2)} ${U().stress} at point ${gov.location}${where}.${cc ? ` Code check ${cc.pass ? 'passes' : 'fails'}.` : ''}`;
    } else {
      line = `${multi}not calculated: ${result.reasons[0]?.text ?? 'check the inputs.'}`;
      spoken = `${multi}not calculated. ${result.reasons[0]?.text ?? ''}`;
    }
    const strip = $('[data-role="wrc-summary"]');
    strip.className = `wrc__summary wrc__summary--${tone}`;
    strip.querySelector('[data-slot="summary"]').textContent = line.charAt(0).toUpperCase() + line.slice(1);
    announce(spoken.charAt(0).toUpperCase() + spoken.slice(1));
  }

  /** Says `text` to screen readers once typing pauses, instead of reading the whole results panel. */
  let announceTimer = null;
  function announce(text) {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      const live = $('[data-role="wrc-live"]');
      if (live && live.textContent !== text) live.textContent = text;
    }, 500);
  }

  function renderEnvelope() {
    const slot = $('[data-slot="envelope"]');
    if (batch.cases.length < 2) { slot.innerHTML = ''; return; }
    const hasCheck = batch.cases.some((c) => c.result.codeCheck);
    const typed = batch.cases.some((c) => c.loadType);
    slot.innerHTML = `
      <table class="wrc__table wrc__envelope"><thead><tr><th>Load case</th>${typed ? '<th>Type</th>' : ''}<th>Governing SI</th><th>Point</th><th>PL</th>${hasCheck ? '<th>Worst ratio</th>' : ''}</tr></thead>
      <tbody>${batch.cases.map((c, i) => {
        const r = c.result;
        const pl = r.ok ? Math.max(...r.locations.flatMap((l) => l.result.rows.map((row) => row.membraneIntensity))) : NaN;
        const gov = r.ok && batch.governing && batch.governing.name === c.name && r.governing.stressIntensity === batch.governing.stressIntensity;
        return `<tr data-case="${i}" class="${i === state.activeCase ? 'is-active' : ''}${gov ? ' is-gov' : ''}">
          <td><button type="button" class="wrc__linkbtn" data-case="${i}"${i === state.activeCase ? ' aria-current="true"' : ''}>${escapeHtml(c.name)}</button></td>
          ${typed ? `<td>${escapeHtml(WRC_LOAD_TYPES[c.loadType ?? ''])}</td>` : ''}<td>${r.ok ? `<b>${S(r.governing.stressIntensity, 2)}</b>` : '<span class="wrc__bad">not calculated</span>'}</td>
          <td>${r.ok ? `${r.governing.location}${r.padded ? ` <small>${SHORT_LOCATION[r.governing.locationId]}</small>` : ''}` : '—'}</td><td>${S(pl, 2)}</td>
          ${hasCheck ? `<td>${r.codeCheck ? ratioCell(r.codeCheck.worst) : '—'}</td>` : ''}</tr>`;
      }).join('')}</tbody>
      <caption>All load cases, ${U().stress}. Pick a case to see its detail. ${batch.governing ? `Envelope: ${escapeHtml(batch.governing.name)}, ${S(batch.governing.stressIntensity, 2)} ${U().stress} at ${batch.governing.location}${batch.governing.locationId === 'ATTACHMENT' ? '' : ` ${SHORT_LOCATION[batch.governing.locationId]}`}.` : ''}${batch.codeCheck ? ` Code check: <b class="${batch.codeCheck.pass ? 'wrc__ok' : 'wrc__bad'}">${batch.codeCheck.pass ? 'all cases pass' : 'fails'}</b> (worst: ${escapeHtml(batch.codeCheck.worstCase)}).` : ''}</caption></table>`;
  }

  /**
   * The WRC result the FE model stands for: the active case without pressure or Kn/Kb, at the pad edge
   * when there is a pad (see wrcFeReference). `feMode` says whether FE is compared with it, or runs
   * alone for a lug WRC 537 refuses.
   */
  function feReference() {
    return wrcFeReference({ ...state, loads: { ...state.loadCases[state.activeCase].loads } });
  }
  /** What the FE run depends on, with the loads in N and N·mm: switching units does not make a run stale. */
  function feKey() {
    const c = state.loadCases[state.activeCase];
    const toBase = (l) => roundSig(Number(c.loads[l.key]) * (['P', 'Vc', 'Vl'].includes(l.key) ? FORCE_UNITS[state.forceUnit] : MOMENT_UNITS[state.momentUnit]), 6);
    return JSON.stringify([state.shellOutsideDiameter, state.shellThickness, state.corrosionAllowance, state.attachmentType, state.attachmentOutsideDiameter,
      state.attachmentLength, state.attachmentWidth, state.padOutsideDiameter, state.padLength, state.padWidth, state.padThickness,
      state.cylinderLength, state.attachmentStation, state.coordinate, ...LOADS.map(toBase)]);
  }
  /** Whose result an FE run is: the attachment and load case it was solved for. Its table and messages name these, not the ones selected later. */
  const feOwner = () => ({ attachment: state.attachmentName, caseName: activeCase().name, noun: attachmentNoun(state) });
  const ownerText = (of) => `${of.attachment}, case "${of.caseName}"`;
  const staleText = (of, now) => (ownerText(of) === ownerText(now)
    ? `Inputs have changed since this run of ${ownerText(of)}. Run it again to compare the case as it is now.`
    : `An earlier run, for ${ownerText(of)}, on the inputs it had then. The selected case is ${ownerText(now)}: run it again to compare that one.`);
  function runFe() {
    const reference = feReference();
    if (reference.feMode === WRC_FE_MODE.BLOCKED) { fe = { key: feKey(), of: feOwner(), status: 'error', error: 'The WRC calculation for this case is blocked, so there is nothing to compare.' }; renderFe(); return; }
    if (!LOADS.some((l) => reference.loadsBase[l.key])) {
      fe = { key: feKey(), of: feOwner(), status: 'error', error: 'This case has no loads, so there is nothing to compare.' }; renderFe(); return;
    }
    const what = reference.feMode === WRC_FE_MODE.FE_ONLY ? 'Shell FE run' : 'Shell FE cross-check';
    const runKey = feRunKey(reference);
    if (feCache.has(runKey)) {
      fe = { key: feKey(), of: feOwner(), status: 'done', reference, result: feCache.get(runKey) };
      renderFe();
      announce(`${what}: already solved on these inputs. Highest FE stress intensity ${S(fe.result.feGoverning.fe, 2)} ${U().stress} at point ${fe.result.feGoverning.location}.`);
      return;
    }
    let worker;
    try {
      worker = new Worker(new URL('../lafea/nozzle-worker.js', import.meta.url), { type: 'module' });
    } catch (error) {
      fe = { key: feKey(), of: feOwner(), status: 'error', error: `Could not start the background solver: ${error.message}` }; renderFe(); return;
    }
    const key = feKey();
    const of = feOwner();
    const started = Date.now();
    fe = { key, of, status: 'running', reference, started };
    renderFe();
    announce(`${what} started. It takes about 1 to 2 minutes.`);
    // The seconds counter is not announced; the start and the end are.
    const tick = setInterval(() => { if (fe?.status === 'running') renderFe(); }, 1000);
    let shown = null;
    /** The judging meshes are done, or failed: the shown numbers stay as they are. */
    const judged = (result) => {
      worker.terminate();
      feJudging = false;
      feCache.set(runKey, result);
      if (fe?.key === key) fe = { key, of, status: 'done', reference, result };
      renderFe();
      renderVesselFe();
      announce(result.convergence ? `${what}: highest FE stress intensity, convergence: ${result.convergence.items[0].judged.word}.` : `${what}: convergence is not judged.`);
    };
    worker.onmessage = (event) => {
      clearInterval(tick);
      if (shown) { judged(event.data.ok ? event.data.result : { ...shown, convergence: null, convergenceError: event.data.error }); return; }
      if (event.data.partial) { shown = event.data.result; feJudging = true; } else worker.terminate();
      fe = event.data.ok
        ? { key, of, status: 'done', reference, result: event.data.result }
        : { key, of, status: 'error', error: feErrorText(event.data.error) };
      if (event.data.ok) feCache.set(runKey, event.data.result);
      renderFe();
      renderVesselFe();
      announce(fe.status === 'done'
        ? `${what} finished: highest FE stress intensity ${S(fe.result.feGoverning.fe, 2)} ${U().stress} at point ${fe.result.feGoverning.location}.`
        : `${what} failed. ${fe.error}`);
    };
    worker.onerror = (event) => {
      clearInterval(tick);
      if (shown) { judged({ ...shown, convergence: null, convergenceError: event.message || 'the background solver failed' }); return; }
      worker.terminate();
      fe = { key, of, status: 'error', error: event.message || 'The background solver failed.' };
      renderFe();
      announce(`${what} failed. ${fe.error}`);
    };
    worker.postMessage({ wrcResult: JSON.parse(JSON.stringify(reference)), options: { ...feOptionsFor(reference) } });
  }

  /** One FE run in its own background worker, for the vessel queue. Cancel ends the worker at once. */
  function solveInWorker(reference, { signal }) {
    return new Promise((resolve, reject) => {
      let worker;
      try {
        worker = new Worker(new URL('../lafea/nozzle-worker.js', import.meta.url), { type: 'module' });
      } catch (error) { reject(new Error(`Could not start the background solver: ${error.message}`)); return; }
      const stop = () => { worker.terminate(); reject(new Error('Cancelled.')); };
      signal.addEventListener('abort', stop, { once: true });
      let shown = null; // solved: shown at once, and kept if a judging mesh fails or the run is cancelled
      const key = feRunKey(reference);
      worker.onmessage = (event) => {
        if (event.data.partial) {
          shown = { ...event.data.result, convergence: null, convergenceError: 'stopped before it was judged' };
          feCache.set(key, shown);
          renderVesselFe();
          return;
        }
        if (shown && event.data.ok && fe?.result === shown) fe = { ...fe, result: event.data.result };
        signal.removeEventListener('abort', stop);
        worker.terminate();
        if (event.data.ok) resolve(event.data.result); else reject(new Error(feErrorText(event.data.error)));
      };
      worker.onerror = (event) => {
        signal.removeEventListener('abort', stop);
        worker.terminate();
        if (shown) resolve({ ...shown, convergence: null, convergenceError: event.message || 'the background solver failed' });
        else reject(new Error(event.message || 'The background solver failed.'));
      };
      worker.postMessage({ wrcResult: JSON.parse(JSON.stringify(reference)), options: { ...feOptionsFor(reference) } });
    });
  }

  /** Phase 7.1: FE for every attachment and load case, one at a time. */
  async function runVesselFe() {
    if (feQueue.running) return;
    const { runs } = vesselFeRuns(sync(), { only: vfeOnly ? vessel.active : null });
    if (!runs.length) { announce('There is nothing to run: no attachment has a load case the FE model can take.'); renderVesselFe(); return; }
    vfe = { started: Date.now(), runStarted: Date.now(), done: 0, total: runs.length, run: null };
    renderVesselFe();
    announce(`Shell FE for ${runs.length === 1 ? 'one run' : `${runs.length} runs`} started.`);
    const tick = setInterval(() => { if (vfe) renderVesselStatus(); }, 1000);
    let outcome;
    try {
      outcome = await feQueue.run(runs, {
        onProgress: ({ done, run, solving }) => {
          vfe = { ...vfe, done, run, runStarted: solving ? Date.now() : vfe.runStarted };
          renderVesselFe();
        },
      });
    } finally {
      clearInterval(tick);
      vfe = null;
    }
    for (const r of outcome.runs) {
      if (r.status === FE_RUN_STATUS.ERROR) feErrors.set(r.key, r.error);
      else if (r.status !== FE_RUN_STATUS.CANCELLED) feErrors.delete(r.key);
    }
    const count = (status) => outcome.runs.filter((r) => r.status === status).length;
    const parts = [`${count(FE_RUN_STATUS.SOLVED)} solved`];
    if (count(FE_RUN_STATUS.CACHED)) parts.push(`${count(FE_RUN_STATUS.CACHED)} already solved`);
    if (count(FE_RUN_STATUS.ERROR)) parts.push(`${count(FE_RUN_STATUS.ERROR)} failed`);
    if (count(FE_RUN_STATUS.CANCELLED)) parts.push(`${count(FE_RUN_STATUS.CANCELLED)} not run`);
    renderVesselFe();
    renderFe();
    announce(`Shell FE for every attachment ${outcome.cancelled ? 'cancelled' : 'finished'}: ${parts.join(', ')}.`);
  }
  function renderVesselStatus() {
    const status = $('[data-slot="vfeStatus"]');
    if (vfe) {
      const r = vfe.run;
      status.textContent = r
        ? `Solving ${Math.min(vfe.done + 1, vfe.total)} of ${vfe.total}: ${r.name}, ${r.caseName}… ${Math.round((Date.now() - vfe.runStarted) / 1000)} s (${Math.round((Date.now() - vfe.started) / 1000)} s in all)`
        : `Starting ${vfe.total} runs…`;
      return;
    }
    const { runs } = vesselFeRuns(vessel, { only: vfeOnly ? vessel.active : null });
    const left = runs.filter((r) => !feCache.has(r.key)).length;
    const seconds = estimateFeSeconds(runs, feCache);
    status.textContent = !runs.length ? 'No attachment has a load case the FE model can take.'
      : left === 0 ? `All ${runs.length} runs are solved on the current inputs.`
        : `${runs.length} ${runs.length === 1 ? 'run' : 'runs'}, ${left} still to solve: about ${Math.max(1, Math.round(seconds / 60))} min (a rough guide).`;
  }
  /** The table: every run on the current inputs, with its FE result if one is kept; then the runs that cannot be made. */
  /** Phase 7.2: the shell-FE field on the unrolled shell, on the estimate's colours, from the FE results kept. */
  function renderFeMap() {
    const slot = $('[data-slot="feMap"]');
    slot.hidden = !feMapOn;
    if (!feMapOn) { lastFe = null; return; }
    if (drag) return; // redrawn when the attachment is let go
    const cases = allCases();
    const { runs } = vesselFeRuns(vessel);
    const solved = runs.filter((r) => feCache.has(r.key)).map((r) => ({ index: r.index, caseIndex: r.caseIndex, run: r, result: feCache.get(r.key) }));
    const counts = vessel.attachments.map((a) => a.loadCases.length);
    const fields = feFields(solved, counts);
    const layout = unrolledLayout(cases);
    const max = sharedScaleMax(mapOn ? lastMap : null, fields);
    lastFe = { fields, cases };
    if (!fields.length || !layout.ok || !max) {
      slot.innerHTML = '<p class="vsketch__empty" data-role="fe-map-empty">No shell FE results on the current inputs yet. Run them under "Shell FE for every attachment", below the vessel table.</p>';
      return;
    }
    const name = (i) => vessel.attachments[i].attachmentName;
    const note = `${feMapLegendHtml(max, fields, U())}<p class="vunroll__caption vmap__caption" data-role="fe-map-caption">${escapeHtml(feCoverageText(fields, counts, name))} ${escapeHtml(FE_MAP_CAPTION)}${mapOn && lastMap ? '' : ' The estimate is off or has no values, so the FE\'s own peak sets the colours.'}</p>`;
    slot.innerHTML = `<h4 class="vunroll__feh">Shell FE</h4>${buildUnrolledHtml(cases, vessel.active, {
      layout, flags: checks?.flags ?? [], methods: checks?.methods ?? [], interactive: false, fe: { paths: feMapPaths(fields, cases, layout, max) }, id: 'vunroll-fe', mapNote: note,
    })}`;
  }
  function renderVesselFe() {
    loadFeView();
    renderFeMap();
    const box = $('[data-role="vessel-fe"]');
    const running = Boolean(vfe);
    $('[data-act="runVesselFe"]').disabled = running || feJudging || fe?.status === 'running';
    $('[data-act="runVesselFe"]').hidden = running;
    $('[data-act="cancelVesselFe"]').hidden = !running;
    $('[data-act="vfeOnly"]').disabled = running;
    $('[data-act="runFe"]').disabled = fe?.status === 'running' || feJudging || running;
    if (!box.open && !running) return; // worked out only when shown: it repeats the WRC calculation for every case
    renderVesselStatus();
    const { runs, skipped } = vesselFeRuns(vessel, { only: vfeOnly ? vessel.active : null });
    const u = U();
    const rows = runs.map((r) => {
      const result = feCache.get(r.key);
      const solving = running && vfe.run?.key === r.key && !result;
      const name = `<button type="button" class="wrc__linkbtn" data-attachment="${r.index}">${escapeHtml(r.name)}</button>`;
      if (!result) {
        const error = feErrors.get(r.key);
        const what = solving ? 'solving…' : error ? `<span class="wrc__bad">failed: ${escapeHtml(error)}</span>` : 'not run';
        return `<tr data-fe-run="${r.index}:${r.caseIndex}" data-fe-state="${solving ? 'solving' : error ? 'error' : 'none'}"><td>${name}</td><td>${escapeHtml(r.caseName)}</td><td colspan="5">${what}</td></tr>`;
      }
      const c = feComparison(r, result);
      return `<tr data-fe-run="${r.index}:${r.caseIndex}" data-fe-state="done"><td>${name}</td><td>${escapeHtml(r.caseName)}</td>
        <td>${c.wrcSI === null ? '<small>FE only</small>' : `${S(c.wrcSI, 2)} <small>${c.wrcLocation}</small>`}</td>
        <td><b>${S(c.feSI, 2)}</b> <small>${c.feLocation}</small></td><td>${c.ratio === null ? '—' : fmt(c.ratio, 2)}</td>
        ${verdictCell(result.convergence?.items[0].judged, { judging: isJudging(result) })}
        <td><small>${result.mesh.dofs} DOF, ${fmt(result.milliseconds / 1000, 0)} s</small></td></tr>`;
    }).join('');
    const skippedRows = skipped.map((r) => `<tr data-fe-run="${r.index}:${r.caseIndex}" data-fe-state="skipped"><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.caseName)}</td><td colspan="5"><span class="wrc__warn">not run: ${escapeHtml(r.reason)}</span></td></tr>`).join('');
    $('[data-slot="vfeTable"]').innerHTML = runs.length || skipped.length ? `<div class="wrc__vessel-wrap"><table class="wrc__table wrc__vfetable" data-role="vessel-fe-table">
      <thead><tr><th>Attachment</th><th>Load case</th><th>WRC 537 SI (${u.stress})</th><th>Shell FE SI (${u.stress})</th><th>FE / WRC</th><th>Convergence</th><th>Model</th></tr></thead>
      <tbody>${rows}${skippedRows}</tbody>
      <caption>Highest stress intensity of the 8 WRC points, each load case without pressure or Kn/Kb, at the pad edge where there is a pad. FE / WRC is a reason to look closer, not a pass or fail: the FE model is a simplified one (a rigid attachment on a cylinder with clamped ends). Only results solved on the current inputs are shown.</caption></table></div>` : '';
  }
  function loadFeView() {
    if (feView || feViewLoading || !(fe || vfe || feCache.size)) return;
    feViewLoading = true;
    import('../stress-categories/nozzle-view.js').then((view) => { feView = view; renderFe(); }, () => {}).finally(() => { feViewLoading = false; });
  }
  /** An FE result's stress categories for a report. */
  function feCategoriesHtml(run) {
    return feView?.nozzleCategoriesReportHtml(run) ?? '<p data-role="categories-missing"><b>Stress categories are missing: that part of the app had not loaded. Make the report again.</b></p>';
  }
  /** The fatigue screen's runs: the case shown, with its result where it is current, and the attachment's cases. */
  function fatigueRuns() {
    const current = fe?.status === 'done' && fe.key === feKey() ? { name: activeCase().name, result: fe.result } : null;
    // The other cases are worked out only when the screen asks for them: this runs with every edit.
    const loadsOf = (c) => loadsToBase({ ...state, loads: { ...c.loads } });
    return { run: current, attachment: { input: state, name: activeCase().name, loads: loadsOf(activeCase()) }, get cases() {
      return state.loadCases.map((c, i) => {
        const reference = wrcFeReference({ ...state, loads: { ...c.loads } });
        return { id: String(i), name: c.name, loads: loadsOf(c), result: reference.feMode === WRC_FE_MODE.BLOCKED ? null : feCache.get(feRunKey(reference)) ?? null };
      });
    } };
  }
  function renderFatigue(asked = false) {
    if (feFatigue) { feFatigue.refresh(); return; }
    if (feFatigueLoading || !(asked || fe?.status === 'done')) return;
    feFatigueLoading = true;
    import('./wrc-fatigue.js').then((m) => { feFatigue = m.mountWrcFatigue($('[data-slot="feFatigue"]'), { getRuns: fatigueRuns }); }, () => {}).finally(() => { feFatigueLoading = false; });
  }
  function renderFe() {
    renderFeResult();
    renderFatigue();
  }
  function renderFeResult() {
    loadFeView();
    const slot = $('[data-slot="feResult"]');
    const button = $('[data-act="runFe"]');
    button.disabled = fe?.status === 'running' || feJudging || Boolean(vfe);
    const now = feReference();
    // A result the vessel queue (or an earlier run) solved on exactly these inputs is shown without solving again.
    if ((!fe || (fe.status !== 'running' && fe.key !== feKey())) && now.feMode !== WRC_FE_MODE.BLOCKED && feCache.has(feRunKey(now))) {
      fe = { key: feKey(), of: feOwner(), status: 'done', reference: now, result: feCache.get(feRunKey(now)) };
    }
    const scope = [];
    if (isRectangular(state)) {
      scope.push('For a rectangular attachment the FE model is a stiff plate the size of the footprint, carrying the loads. '
        + 'Its corners concentrate stress, so the highest value next to a corner is shown separately; it depends on the mesh.');
    }
    if (now.feMode === WRC_FE_MODE.FE_ONLY) {
      scope.push(`WRC 537 has no result for this ${attachmentNoun(state)} (${feOnlyReasonText(now.reasons)}), so the FE model gives the only stresses here. `
        + 'For a plate welded straight to the shell, enter the weld footprint as the width: plate thickness plus both weld legs.');
    }
    if (hasPad(state)) scope.push('With a pad, the FE model checks the pad edge: the pad is the rigid attachment on the bare shell. The check at the attachment (shell + pad) is not cross-checked.');
    if (loadDirectionsMode(state) === 'WORST') scope.push(WRC_LOAD_DIRECTIONS_FE_TEXT);
    $('[data-slot="feScope"]').textContent = scope.join(' ');
    if (!fe) { slot.innerHTML = ''; return; }
    const stale = fe.key !== feKey();
    if (fe.status === 'running') {
      slot.innerHTML = `<p class="wrc__help" data-role="fe-solving">Solving ${escapeHtml(ownerText(fe.of))}… ${Math.round((Date.now() - fe.started) / 1000)} s</p>`;
      return;
    }
    if (fe.status === 'error') { slot.innerHTML = `<p class="wrc__bad">${stale ? `${escapeHtml(ownerText(fe.of))}: ` : ''}${escapeHtml(fe.error)}</p>`; return; }
    const r = fe.result;
    const ref = fe.reference;
    // On the current inputs the result is the selected case's (whatever it is called now); otherwise it stays the solved one's.
    const of = stale ? fe.of : feOwner();
    const solvedFor = `case "${escapeHtml(of.caseName)}" of ${escapeHtml(of.attachment)}`;
    const u = U();
    const meshText = `Mesh ${r.mesh.nodeCount} nodes, ${r.mesh.dofs} DOF, solved in ${fmt(r.milliseconds / 1000, 0)} s.${r.lengthAssumed ? ` No cylinder length was given, so L = ${L(r.geometry.length, 0)} ${u.length} (8·Rm) was assumed.` : ''}`;
    const padText = ref.feLocation?.id === 'PAD_EDGE' ? ' Compared at the pad edge (shell only).' : '';
    const judgedAt = (id) => r.convergence?.items.find((item) => item.id === id)?.judged;
    const verdictAt = (id) => verdictCell(judgedAt(id), { judging: isJudging(r) });
    let table;
    if (ref.feMode === WRC_FE_MODE.FE_ONLY) {
      table = `<table class="wrc__table wrc__fetable wrc__fetable--only"><thead><tr><th>Point</th><th>σφ circ.</th><th>σx long.</th><th>τ shear</th><th>Shell FE SI</th><th>Convergence</th></tr></thead>
      <tbody>${r.rows.map((row) => `<tr${row.location === r.feGoverning.location ? ' class="is-gov"' : ''}><td>${row.location}</td><td>${S(row.feCircumferential, 2)}</td><td>${S(row.feLongitudinal, 2)}</td><td>${S(row.feShear, 2)}</td><td><b>${S(row.fe, 2)}</b></td>${verdictAt(`point-${row.location}`)}</tr>`).join('')}</tbody>
      <caption>${u.stress}, all six loads of ${solvedFor}, without pressure or Kn/Kb. FE only: WRC 537 has no result for this ${of.noun}.${padText} Highest of the 8 points: FE ${S(r.feGoverning.fe, 2)} at ${r.feGoverning.location}. ${meshText}</caption></table>`;
    } else {
      const wrcGov = ref.governing;
      const ratio = r.feGoverning.fe / wrcGov.stressIntensity;
      table = `<table class="wrc__table wrc__fetable"><thead><tr><th>Point</th><th>WRC 537 SI</th><th>Shell FE SI</th><th>Convergence</th><th>FE / WRC</th></tr></thead>
      <tbody>${r.rows.map((row, i) => {
        const w = ref.rows[i].stressIntensity;
        return `<tr${row.location === r.feGoverning.location ? ' class="is-gov"' : ''}><td>${row.location}</td><td>${S(w, 2)}</td><td><b>${S(row.fe, 2)}</b></td>${verdictAt(`point-${row.location}`)}<td>${w > 0.05 * wrcGov.stressIntensity ? fmt(row.fe / w, 2) : '—'}</td></tr>`;
      }).join('')}</tbody>
      <caption>${u.stress}, all six loads of ${solvedFor}, without pressure or Kn/Kb.${padText} Governing: WRC ${S(wrcGov.stressIntensity, 2)} at ${wrcGov.location}, FE ${S(r.feGoverning.fe, 2)} at ${r.feGoverning.location} (FE / WRC = ${fmt(ratio, 2)}).
      ${meshText}</caption></table>`;
    }
    const peak = r.edgePeak ? `<p class="wrc__fepeak">${escapeHtml(feEdgePeakText(r, ref.feMode === WRC_FE_MODE.COMPARE ? ref.governing.stressIntensity : null, u))}</p>` : '';
    // The contour is drawn, and read by the pointer, in the case's units.
    const field = feFieldIn(r.field, u);
    slot.innerHTML = `
      ${stale ? `<p class="wrc__notes" data-role="fe-stale">${escapeHtml(staleText(fe.of, feOwner()))}</p>` : ''}
      ${table}
      ${peak}
      ${stale || !feView ? '' : feView.nozzleCategoriesHtml({ input: activeInput(), reference: ref, result: r, units: u, judging: isJudging(r) })}
      ${feConvergenceHtml(r, u)}
      ${field ? buildFeContourHtml(field, { caption: FE_CONTOUR_CAPTION, unitsLabel: u.stress, lengthLabel: u.length, stressDigits: u.id === 'SI' ? 2 : 0 }) : ''}
      <p class="wrc__help">${r.rectangular ? FE_LUG_METHOD_NOTE : FE_ROUND_METHOD_NOTE}</p>`;
    const contour = slot.querySelector('.fe-contour');
    if (contour && field) attachContourHover(contour, field, u);
  }

  /** A result whose number is shown while a coarser and a finer mesh are solved: the single run's, or the vessel queue's. */
  function isJudging(r) {
    return r.convergence === undefined ? feJudging : r.convergence === null && Boolean(vfe?.run) && feCache.get(vfe.run.key) === r;
  }

  /** The plots and reasons behind the verdicts (roadmap 1.1), in the case's units; the drawing code loads on first use. */
  function feConvergenceHtml(r, u) {
    if (!r.convergence) return `<p class="wrc__help" data-role="convergence-waiting">${isJudging(r) ? 'Solving a coarser and a finer mesh to judge whether each number has converged…' : `Convergence is not judged${r.convergenceError ? `: a judging mesh could not be solved (${escapeHtml(feErrorText(r.convergenceError))})` : ''}.`}</p>`;
    if (!feView) return '';
    const items = r.convergence.items.map((item) => ({ ...item, unit: u.stress, factor: 1 / u.mpaPer, digits: u.id === 'SI' ? 2 : 0 }));
    return feView.convergenceHtml({ ...r.convergence, items });
  }

  /** `field` is in display units `u` (feFieldIn), so the pointer position reads straight off it. */
  function attachContourHover(contour, field, u) {
    const readout = contour.querySelector('[data-role="fe-contour-readout"]');
    const idle = 'Point at a plot to read the stress intensity there.';
    readout.textContent = idle;
    for (const svg of contour.querySelectorAll('svg[data-surface]')) {
      const surface = svg.dataset.surface;
      // Pointer events: a mouse moving over the plot, or a finger tapping or dragging on a tablet.
      const read = (event) => {
        const matrix = svg.getScreenCTM();
        if (!matrix) return;
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
        const s = point.x;
        const x = -point.y;
        const hit = triangleAt(field, s, x);
        if (hit) {
          const at = (v) => (u.id === 'SI' ? String(Math.round(v)) : v.toFixed(1));
          readout.textContent = `${surface === 'u' ? 'Outside' : 'Inside'} surface: ${hit[surface].toFixed(u.id === 'SI' ? 2 : 0)} ${u.stress} at s = ${at(s)} ${u.length}, x = ${at(x)} ${u.length} (element average).`;
        } else {
          readout.textContent = insideAttachment(field, s, x) ? 'Inside the attachment: not part of the shell result.' : idle;
        }
      };
      svg.addEventListener('pointermove', read);
      svg.addEventListener('pointerdown', read);
      svg.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') readout.textContent = idle; });
    }
  }

  /** Appendix B §B.4: the stress in the attachment at the weld fillet, when Kn and Kb come from its radius. */
  function renderAttachmentSide() {
    const slot = $('[data-slot="attachmentSide"]');
    const a = result.ok ? result.attachmentSide : null;
    if (!a) { slot.innerHTML = ''; return; }
    const noun = attachmentNoun(state);
    const notes = attachmentSideNotes(a, { fmt, noun }).map((t) => `<p class="wrc__help">${escapeHtml(t)}</p>`).join('');
    const row = (label, value, unit = '') => `<tr><td>${label}</td><td>${value}</td><td>${unit}</td></tr>`;
    const table = a.status === 'RECTANGULAR' ? '' : `<table class="wrc__table"><tbody>
      ${row('Kn / Kb, from 2r/d', `${fmt(a.Kn, 3)} / ${fmt(a.Kb, 3)}`, `2r/d = ${fmt(a.abscissa, 3)}`)}
      ${a.status === 'OK' ? `${row('P/A, axial', S(a.axial, 2), U().stress)}${row('M/Z, bending (both moments)', S(a.bending, 2), U().stress)}
      ${row('<b>Peak at the fillet, Kn·P/A + Kb·M/Z</b>', `<b data-role="attachment-side-peak">${S(a.peak, 2)}</b>`, U().stress)}` : ''}</tbody></table>`;
    slot.innerHTML = `<section data-role="attachment-side" data-status="${a.status}"><h3 class="wrc__h">${ATTACHMENT_SIDE_TITLE}: the ${noun}</h3>${table}${notes}</section>`;
  }

  /** The check of the attachment's own wall, when it has an allowable of its own. */
  function renderNozzleWall() {
    const slot = $('[data-slot="nozzleWall"]');
    const w = result.ok ? result.nozzleWall : null;
    if (!w) { slot.innerHTML = ''; return; }
    const row = (label, value) => `<tr><td>${label}</td><td>${S(value, 2)}</td></tr>`;
    const notes = wallNotes(w).map((t) => `<p class="wrc__help">${escapeHtml(t)}</p>`).join('');
    const length = (mm) => `${L(mm, 2)} ${U().length}`;
    const uncorroded = uncorrodedText(w, length);
    const caution = uncorroded ? `<div class="wrc__uncorroded" data-role="nozzle-wall-uncorroded"><p>${escapeHtml(uncorroded)}</p>
      ${w.uncorroded.item ? `<button type="button" data-act="useShellCorrosion">Take ${length(w.uncorroded.shell)} off this wall too</button>` : ''}<small>If it does not corrode, enter 0 as its allowance.</small></div>` : '';
    const p = w.pressure;
    const body = w.status !== 'OK' ? '' : `<table class="wrc__table"><tbody>
      ${row('Axial force, P/A (+ tension)', w.axial)}${row('Bending, M/Z (both moments)', w.bending)}${row('Shear, highest (both forces)', w.shear)}${row('Torsion', w.torsion)}
      ${p?.around ? `${row('Pressure, around the wall', p.around)}${row('Pressure, its own end pull', p.pull)}` : ''}
      <tr><td><b>Stress intensity</b></td><td><b data-role="nozzle-wall-value">${S(w.item.value, 2)}</b></td></tr></tbody>
      <caption>${U().stress}. ${w.solid ? 'Solid' : `Wall ${escapeHtml(wallText(w, length))}`}, outside diameter ${L(w.d, 1)} ${U().length}. Limit ${S(w.item.limit, 1)} (${escapeHtml(w.item.limitText)}).</caption></table>`;
    const verdict = w.status === 'OK' ? `: <span class="${w.item.pass ? 'wrc__ok' : 'wrc__bad'}" data-role="nozzle-wall-verdict">${w.item.pass ? 'PASS' : 'FAIL'}</span>` : '';
    slot.innerHTML = `<section data-role="nozzle-wall" data-status="${w.status}"><h3 class="wrc__h">${NOZZLE_WALL_TITLE} of the ${w.noun}${verdict}</h3>${caution}${body}${notes}</section>`;
  }

  function renderCheck() {
    const slot = $('[data-slot="check"]');
    const cc = result.ok ? result.codeCheck : null;
    if (!cc) { slot.innerHTML = ''; return; }
    const first = result.locations[0].result.codeCheck;
    const rows = result.locations.flatMap((l) => l.result.codeCheck.items.map((i) => `<tr${result.padded ? ` data-location="${l.id}"` : ''}><td>${escapeHtml(i.label)}</td>${result.padded ? `<td>${SHORT_LOCATION[l.id]}</td>` : ''}<td>${i.location}</td><td>${S(i.value, 2)}</td><td>${S(i.limit, 1)} <small>(${i.limitText})</small></td><td>${ratioCell(i)}</td></tr>`));
    if (cc.wall) rows.push(`<tr data-check="WALL"><td>${escapeHtml(cc.wall.label)}</td>${result.padded ? '<td>—</td>' : ''}<td>—</td><td>${S(cc.wall.value, 2)}</td><td>${S(cc.wall.limit, 1)} <small>(${cc.wall.limitText})</small></td><td>${ratioCell(cc.wall)}</td></tr>`);
    slot.innerHTML = `
      <h3 class="wrc__h">Code check: <span class="${cc.pass ? 'wrc__ok' : 'wrc__bad'}">${cc.pass ? 'PASS' : 'FAIL'}</span>${first.loadType ? ` <small data-role="load-type">${escapeHtml(WRC_LOAD_TYPES[first.loadType])} case</small>` : ''}</h3>
      <table class="wrc__table wrc__check"><thead><tr><th>Category</th>${result.padded ? '<th>Location</th>' : ''}<th>Point</th><th>Stress</th><th>Limit</th><th>Ratio</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
      <caption>${U().stress}. S = ${S(first.S, 1)}, SPS = ${S(first.Sps, 1)}${first.loadType === 'OCCASIONAL' ? `, k = ${fmt(first.k, 2)}` : ''}.${first.loadType ? ` ${escapeHtml(WRC_LOAD_TYPES[first.loadType])}: ${escapeHtml(WRC_LOAD_TYPE_TEXT[first.loadType])}.` : ''} Stress intensity (Tresca)${first.items.some((i) => i.id === 'SHEAR') ? ', except τ, a shear stress' : ''}. PL is the membrane part: pressure, WRC membrane and shear.${result.padded ? ' Pm uses the wall at each location.' : ''} A screening check with your allowables, not a full code assessment.</caption></table>${occasionalFactorNote(first.loadType, first.k) ? `<p class="wrc__help" data-role="occasional-factor">${escapeHtml(occasionalFactorNote(first.loadType, first.k))}</p>` : ''}${result.locations.some((l) => l.result.codeCheck.byTable) ? `<p class="wrc__help" data-role="pad-edge-limits">${escapeHtml(WRC_PAD_EDGE_TEXT)} <strong>${escapeHtml(WRC_PAD_EDGE_CAUTION)}</strong></p>` : ''}`;
  }

  // Step L2 (decision 24): allowable loads and what to change. On demand: it runs the calculation a few hundred
  // times. The answer is kept until an input changes, then it says to run again.
  let limitsKey = null;
  /** Rounded down to 4 significant figures, so a shown limit always passes. */
  const down = (v) => {
    if (!(v > 0)) return String(v);
    const unit = 10 ** (Math.floor(Math.log10(v)) - 3);
    return String(roundSig(Math.floor(v / unit) * unit, 4));
  };
  const stepText = () => (U().id === 'US' ? '1/16 in' : '0.5 mm');
  const thick = (mm) => `${L(mm, U().id === 'US' ? 4 : 1)} ${U().length}`;
  function factorHtml(s, name) {
    if (s.status === 'OK') {
      const where = s.worst.locationLabel && result.padded ? `, ${escapeHtml(s.worst.locationLabel.toLowerCase())}` : '';
      return `<p data-role="limits-factor" data-status="OK" data-factor="${s.factor}">The loads of ${name} can be multiplied by <strong>${down(s.factor)}</strong> before the code check fails (the worst ratio now is ${fmt(s.ratio, 3)}). Past that, ${escapeHtml(s.worst.label)} fails first${where}.</p>`;
    }
    const text = {
      BLOCKED: 'WRC 537 does not cover this attachment as it is (see the reasons above), so it has no limits.',
      PRESSURE_FAILS: `The pressure alone fails the code check (${escapeHtml(s.worst?.label ?? '')}, ratio ${fmt(s.worst?.ratio, 3)}), so no load passes.`,
      NO_LOADS: `${name} has no loads, so there is nothing to multiply. Each load on its own is below.`,
      NO_LIMIT: `No limit below 10⁹ times the loads of ${name}: they add no stress that the code check counts.`,
    }[s.status];
    return `<p data-role="limits-factor" data-status="${s.status}"${s.status === 'PRESSURE_FAILS' ? ' class="wrc__bad"' : ''}>${text}</p>`;
  }
  function loadsTableHtml(input, lc) {
    const sphere = isSphereShell(state);
    const global = Boolean(lc.global) && !sphere;
    const now = global ? lc.global : lc.loads;
    const unitOf = (key) => (['P', 'Vc', 'Vl', 'Fx', 'Fy', 'Fz'].includes(key) ? state.forceUnit : state.momentUnit);
    const cell = (side, sign) => {
      if (side.status === 'OK') return `<td data-value="${sign * side.value}">${sign < 0 ? '−' : ''}${down(side.value)}</td>`;
      return `<td>${side.status === 'NO_LIMIT' ? 'no limit' : '—'}</td>`;
    };
    const rows = loadLimits(input, loadDirections(input, global ? 'GLOBAL' : 'WRC')).map(({ key, plus, minus }) => `<tr data-load-limit="${key}">
      <th scope="row">${global || !sphere ? key : SPHERE_NAMES[key]}</th><td>${roundSig(Number(now?.[key]) || 0, 6)}</td>${cell(plus, 1)}${cell(minus, -1)}<td>${escapeHtml(unitOf(key))}</td></tr>`);
    return `<div class="wrc__paste-wrap"><table class="wrc__table wrc__limits-table" data-role="limits-table">
      <caption>Each load on its own, the others zero, in ${global ? 'global axes, as this load case is entered' : 'WRC 537 axes'}; the pressure${lc.loadType ? ' and the load type' : ''} kept. Rounded down to 4 figures, so each passes.</caption>
      <thead><tr><th>Load</th><th>Now</th><th>Largest +</th><th>Largest −</th><th>Unit</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }
  function thicknessHtml(row) {
    const many = check.rows.length > 1;
    const shell = thicknessToPass(check.rows.map((r) => r.input), 'shellThickness');
    const nowShell = Number(row.input.shellThickness);
    const every = many ? `every load case of all ${check.rows.length} attachments` : 'every load case';
    const shellText = {
      PASSES: `The shell passes ${every} at its present thickness, ${thick(nowShell)}.`,
      FOUND: `Shell thickness <strong>${thick(shell.value)}</strong> (now ${thick(nowShell)}) is the first, in ${stepText()} steps, at which ${every} passes${many ? ': the shell is shared, so every attachment is checked' : ''}. The corrosion allowance is still taken off it.`,
      WALL: `The own wall of ${many ? 'an attachment' : `the ${attachmentNoun(state)}`} fails its check, and a thicker shell does not change that. Make that wall thicker first.`,
      BLOCKED: `At a shell thickness of ${thick(shell.value)} WRC 537 does not cover every attachment, so no thickness is offered.`,
      NONE: `No shell thickness within 200 steps of ${stepText()} passes ${every}.`,
    }[shell.status] ?? '';
    const parts = [`<p data-role="limits-shell" data-status="${shell.status}"${shell.value ? ` data-value="${shell.value}"` : ''}>${shellText}</p>`];
    if (hasPad(state)) {
      const pad = thicknessToPass(row.input, 'padThickness');
      const nowPad = Number(row.input.padThickness);
      const padText = {
        PASSES: `The pad passes every load case of this attachment at its present thickness, ${thick(nowPad)}.`,
        FOUND: `Pad thickness <strong>${thick(pad.value)}</strong> (now ${thick(nowPad)}) is the first, in ${stepText()} steps, at which every load case of this attachment passes.`,
        WALL: `The ${attachmentNoun(state)}'s own wall fails its check, and a thicker pad does not change that. Make that wall thicker first.`,
        BLOCKED: `At a pad thickness of ${thick(pad.value)} WRC 537 does not cover this attachment, so no thickness is offered.`,
        NONE: `No pad thickness within 200 steps of ${stepText()} passes every load case of this attachment.`,
      }[pad.status] ?? '';
      parts.push(`<p data-role="limits-pad" data-status="${pad.status}"${pad.value ? ` data-value="${pad.value}"` : ''}>${padText}</p>`);
    }
    return `<h4 class="wrc__limits-h">What to change</h4>${parts.join('')}`;
  }
  function limitsHtml() {
    const row = check.rows[vessel.active];
    if (!(Number(row.input.allowableS) > 0)) {
      return '<p class="wrc__help" data-role="limits-factor" data-status="NO_CHECK">Enter the allowable stress S first (Allowables, in the inputs): the limits are where the code check fails.</p>';
    }
    const lc = row.input.loadCases[state.activeCase];
    const input = { ...row.input, loads: lc.loads ?? {}, ...(lc.loadType ? { loadType: lc.loadType } : {}) };
    const name = `<b>${escapeHtml(lc.name || `Case ${state.activeCase + 1}`)}</b>`;
    const s = scaleLimit(input, input.loads);
    const table = ['BLOCKED', 'PRESSURE_FAILS'].includes(s.status) ? '' : loadsTableHtml(input, lc);
    return `${factorHtml(s, name)}${table}${s.status === 'BLOCKED' ? '' : thicknessHtml(row)}`;
  }
  function runLimits() {
    const slot = $('[data-slot="limits"]');
    slot.innerHTML = '<p class="wrc__help" data-role="limits-working">Working…</p>';
    const key = JSON.stringify(sync());
    // Let the page show "Working…" first: the search takes about a second.
    setTimeout(() => {
      if (JSON.stringify(vessel) !== key) return;
      slot.innerHTML = limitsHtml();
      limitsKey = key;
    }, 30);
  }
  /** After any change the limits shown are for other inputs: say so instead of keeping them. */
  function renderLimitsStale() {
    if (!limitsKey || limitsKey === JSON.stringify(vessel)) return;
    limitsKey = null;
    $('[data-slot="limits"]').innerHTML = '<p class="wrc__help" data-role="limits-stale">The inputs changed. Press Find the limits again.</p>';
  }

  /** One case replaces the whole vessel, as its only attachment (an example, or a case saved before A2). */
  function setCase(next) {
    vessel = vesselFromCase(next);
    state = caseFor(vessel);
    writeForm();
    render();
  }

  /** Show the same case in another unit system: the form and loads are converted, the results do not change. */
  function switchUnits(id) {
    if (id === unitSystem(state).id) return;
    state = convertCaseUnits(state, id);
    writeForm();
    render();
  }

  // The inputs are in the form and the bar (case title, units), so listen on the whole panel.
  const isInput = (el) => el.matches('[data-k], [data-load], [data-gload], [data-casename], [data-casetype]');
  host.addEventListener('input', (event) => {
    if (!isInput(event.target)) return;
    if (event.target.dataset.k === 'units') { switchUnits(event.target.value); return; }
    state = readChanged(event.target.dataset.k);
    if (event.target.matches('[data-casename]')) renderCaseTabs();
    editKey = `input ${vessel.active} ${state.activeCase} ${Object.entries(event.target.dataset).map(([k, v]) => `${k}=${v}`).join(' ')}`;
    render();
  });
  // 'input' has already drawn the result; a 'change' on leaving a box that changes nothing must not draw it
  // again, or the case button the keyboard focus is moving to is replaced under it.
  host.addEventListener('change', (event) => {
    history?.seal(); // leaving a box ends its run of typing: the next edit is a step of its own
    // Canvas A5: this load case in WRC or global axes. Switching keeps the physical loads.
    if (event.target.matches('[data-act="loadAxes"]')) {
      state = readForm();
      const lc = activeCase();
      if (event.target.value === 'GLOBAL' && !lc.global) {
        const g = toGlobalLoads(lc.loads, frameAt(state.axes, state.attachmentAngle));
        lc.global = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, roundSig(v, 10)]));
      }
      if (event.target.value === 'WRC') delete lc.global;
      writeCase();
      render();
      return;
    }
    // The shell's global axes: every attachment's loads entered in global axes are converted again.
    if (event.target.matches('[data-axes]')) {
      state = readForm();
      const { axes: key } = event.target.dataset;
      state.axes = key === 'up' ? withUp(state.axes, event.target.value) : cleanAxes({ ...cleanAxes(state.axes), [key]: event.target.value });
      writeGlobal();
      render();
      return;
    }
    if (!isInput(event.target)) return;
    if (event.target.dataset.k === 'units') { switchUnits(event.target.value); return; }
    const next = readChanged(event.target.dataset.k);
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    state = next;
    render();
  });
  form.addEventListener('submit', (event) => event.preventDefault());
  $('[data-scale="factor"]').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); applyScale(); } });

  host.addEventListener('click', (event) => {
    const caseEl = event.target.closest('[data-case]');
    if (caseEl) { selectCase(Number(caseEl.dataset.case)); return; }
    const attEl = event.target.closest('[data-attachment]');
    if (attEl) { selectAttachment(Number(attEl.dataset.attachment)); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'useHeadRadius') {
      state = readForm();
      const hr = headRadiusFromInput(state);
      if (!hr?.inRange) return;
      state = { ...state, headInsideRadius: hr.L };
      writeForm();
      render();
      announce(`Inside radius at the attachment set to L = ${L(hr.L, 1)} ${U().length}.`);
      return;
    }
    if (act === 'addAttachment' || act === 'duplicateAttachment') {
      const from = state.attachmentName;
      const loads = act === 'duplicateAttachment';
      vessel = addAttachment(sync(), vessel.active, { loads });
      state = caseFor(vessel);
      writeForm();
      render();
      announce(loads ? `${state.attachmentName} is a copy of ${from}, with its loads.` : `${state.attachmentName} added with the size of ${from}. Its loads are blank: enter them.`);
      $('[data-k="attachmentName"]').focus();
      $('[data-k="attachmentName"]').select();
      return;
    }
    if (act === 'deleteAttachment') {
      vessel = removeAttachment(sync());
      state = caseFor(vessel);
      writeForm();
      render();
      $(`.wrc__atts [data-attachment="${vessel.active}"]`)?.focus();
      return;
    }
    if (act === 'undo') { undoStep(); return; }
    if (act === 'redo') { redoStep(); return; }
    if (act === 'pasteApply') { applyPaste(); return; }
    if (act === 'scaleApply') { applyScale(); return; }
    if (act === 'zeroBlanks') {
      state = readForm();
      const own = activeCase().global ?? activeCase().loads;
      for (const [k, v] of Object.entries(own)) if (isBlank(v)) own[k] = 0;
      writeCase();
      render();
      $(activeCase().global ? '[data-gload="Fx"]' : '[data-load="P"]').focus();
      return;
    }
    if (act === 'useShellCorrosion') {
      state = { ...readForm(), attachmentCorrosion: state.corrosionAllowance };
      writeForm();
      render();
      announce(`The shell's corrosion allowance is now taken off the wall of the ${attachmentNoun(state)} too.`);
      return;
    }
    if (act === 'limitsRun') { runLimits(); return; }
    if (act === 'pasteClear') { $('[data-paste="text"]').value = ''; renderPastePreview(); $('[data-paste="text"]').focus(); return; }
    if (act === 'runFe') { runFe(); return; }
    if (act === 'openFatigue') { renderFatigue(true); return; }
    if (act === 'openModeller') { saveVessel(sync()); doc.defaultView.location.assign(`${MODELLER_URL}#wrc-lug`); return; }
    if (act === 'modellerBack') { $('[data-slot="modellerNote"]').hidden = true; setVessel(arrival.before); return; }
    if (act === 'runVesselFe') { runVesselFe(); return; }
    if (act === 'cancelVesselFe') { feQueue.cancel(); return; }
    if (act === 'vfeOnly') { vfeOnly = event.target.checked; renderVesselFe(); return; }
    if (act === 'feMapToggle') { feMapOn = event.target.checked; renderFeMap(); return; }
    if (act === 'snapToggle') { snapOn = event.target.checked; return; }
    if (act === 'mapToggle') { mapOn = event.target.checked; renderCanvas(); return; }
    if (act === 'helpToggle') {
      showHelp = event.target.checked;
      try { globalThis.localStorage?.setItem(HELP_KEY, showHelp ? 'on' : 'off'); } catch { /* storage optional */ }
      applyHelp();
      return;
    }
    if (act === 'toResults') {
      $('.wrc__results').scrollIntoView({ block: 'start' });
      $('#wrc-results-heading').focus({ preventScroll: true });
      return;
    }
    if (act === 'addCase' && state.loadCases.length < MAX_CASES) {
      const from = activeCase();
      state.loadCases.push({ name: `Case ${state.loadCases.length + 1}`, loads: { ...from.loads }, ...(from.global ? { global: { ...from.global } } : {}), ...(from.loadType ? { loadType: from.loadType } : {}) });
      selectCase(state.loadCases.length - 1);
      $('[data-casename]').focus();
    }
    if (act === 'deleteCase' && state.loadCases.length > 1) {
      state.loadCases.splice(state.activeCase, 1);
      selectCase(Math.min(state.activeCase, state.loadCases.length - 1));
      $(`.wrc__cases button[data-case="${state.activeCase}"]`)?.focus();
    }
    if (act === 'save') downloadFile(`${slug(state.title)}.vessel.json`, JSON.stringify(vesselFile(sync()), null, 2), 'application/json');
    if (act === 'open') $('[data-act="file"]').click();
    if (act === 'print') printReport(batch);
    if (act === 'printVessel') printHtml(vesselReportHtml(), `${slug(state.title)}-vessel-report.html`);
    if (act === 'downloadVessel') downloadFile(`${slug(state.title)}-vessel-report.html`, vesselReportHtml(), 'text/html');
    if (act === 'download') downloadFile(`${slug(state.title)}-wrc537-report.html`, reportHtml(batch), 'text/html');
  });
  // Step L1: the paste box reads its own text and units; the form's input handler ignores them.
  const pasteBox = $('[data-role="loads-paste"]');
  pasteBox.addEventListener('input', (event) => { if (event.target.matches('[data-paste="text"]')) renderPastePreview(); });
  pasteBox.addEventListener('change', (event) => { if (event.target.matches('select[data-paste]')) renderPastePreview(); });
  // Opened with an empty box: the units start as the selected attachment's.
  pasteBox.addEventListener('toggle', () => {
    if (!pasteBox.open) return;
    $('[data-paste="text"]').focus(); // ready for Ctrl+V
    if ($('[data-paste="text"]').value.trim()) return;
    $('[data-paste="forceUnit"]').value = state.forceUnit;
    $('[data-paste="momentUnit"]').value = state.momentUnit;
  });
  $('[data-act="example"]').addEventListener('change', (event) => {
    const key = event.target.value;
    event.target.value = '';
    // An example is stored in SI; it opens in the units the user has chosen.
    const units = unitSystem(state).id;
    if (key.startsWith('VESSEL:')) {
      const example = EXAMPLE_VESSELS[key.slice(7)];
      if (example) setVessel({ ...example, shell: { ...example.shell, units } });
      return;
    }
    const example = key === 'DEFAULT' ? DEFAULT_CASE : EXAMPLE_CASES[key];
    if (example) setCase(convertCaseUnits(normalizeCase(example), units));
  });
  $('[data-act="file"]').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      // A vessel file, or a case saved before canvas A2 (it opens as a vessel with one attachment).
      setVessel(vesselFromFile(JSON.parse(await file.text())));
    } catch (error) {
      globalThis.alert?.(`Could not open the file: ${error.message}`);
    }
  });

  // Canvas steps S1 and S2: the sketch can be edited. A click (or Enter) on another attachment selects it; a
  // double-click (or Enter) on a dimension opens a number box on it, which writes to the form field the dimension
  // shows, so the form's units, checks and saving all apply. Modelling tool step C3: the box, the keys and the
  // selecting are the shared sketch's (src/app/sketch/interact.js), driven by the WRC adapter.
  sketchUi = mountSketch($('[data-slot="sketch"]'), wrcVesselAdapter, () => vessel, {
    select: (id) => selectAttachment(Number(id)),
    selectAttribute: 'data-attachment',
    history: { seal: () => history?.seal() },
    unitOf: (field) => $(`[data-k="${field}"]`)?.parentElement?.querySelector('em')?.textContent ?? '',
    root: host,
    frame: $('.wrc__sketch'),
  });

  // Canvas A3: move the selected attachment on the unrolled view, by pointer or by keyboard. The listeners
  // are on the slot, which stays while the drawing inside it is redrawn on every move.
  const unrolled = $('[data-slot="unrolled"]');
  const clean = (v) => Math.round(v * 1e6) / 1e6;
  function layoutNow() { return unrolledLayout(allCases(), { span: drag?.span }); }
  /** The pointer on the shell (mm along, degrees around), through the SVG's own scaling. */
  function pointerAt(event, layout, svg = unrolled.querySelector('svg')) {
    const m = svg?.getScreenCTM?.();
    if (!m) return null;
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse());
    return toModel(layout, pt.x, pt.y);
  }
  /** The snap settings: the grid, the other attachments to line up with, and an 8 px capture radius. */
  function snapOptions(layout) {
    const targets = vessel.attachments.map((_, i) => i).filter((i) => i !== vessel.active).map((i) => {
      const c = caseFor(vessel, i);
      const p = positionOf(layout, c);
      return { x: p.placed ? p.x : NaN, y: p.y, name: c.attachmentName };
    });
    return {
      grid: layout.grid, targets, range: [0, layout.span],
      fine: { x: layout.u.id === 'SI' ? 1 : 0.1 * layout.u.mmPer, y: 1 },
      capture: { x: 8 / layout.s, y: 8 / layout.sy }, px: { x: layout.s, y: layout.sy },
    };
  }
  /** The selected attachment's position along and around set, the two form boxes with it, and all redrawn. */
  function moveTo(x, y) {
    state = { ...state, attachmentStation: x, attachmentAngle: y };
    if (drag) editKey = `drag ${vessel.active}`; // a whole drag is one step
    for (const key of ['attachmentStation', 'attachmentAngle']) $(`[data-k="${key}"]`).value = shown(key, U());
    render();
  }
  // Stage B4: the probe. Pointing at the shell (a mouse moving, or a tap) reads the estimated stress there.
  const probe = $('[data-role="stress-probe"]');
  const PROBE_IDLE = probe.textContent;
  function readProbe(event) {
    if (drag) return;
    const layout = layoutNow();
    const at = pointerAt(event, layout, event.currentTarget.querySelector('svg'));
    if (!at || at.x < 0 || at.x > layout.span || at.y < 0 || at.y > 360) { probe.textContent = PROBE_IDLE; return; }
    const u = U();
    const angle = ((at.y % 360) + 360) % 360;
    // Phase 7.2: with the FE drawing shown, the FE value at the same point, from its own model.
    let feText = '';
    if (feMapOn && lastFe?.fields.length) {
      const f = feProbeAt(lastFe.fields, lastFe.cases, layout, at.x, angle);
      const who = (i) => vessel.attachments[i].attachmentName;
      feText = !f ? ' Shell FE: none here (outside every FE patch).'
        : f.inside ? ` Shell FE: inside ${who(f.index)}.`
          : ` Shell FE: ${S(f.value, 1)} ${u.stress}, from ${who(f.index)}'s model (no pressure or Kn/Kb).`;
    }
    if (!mapOn || !lastMap) { probe.textContent = `${feText ? `${gapLabel(at.x, u)} along, ${Math.round(angle)}° around.${feText}` : 'Turn the stress map on to read it here.'}`; return; }
    const p = probeAt(lastMap, at.x, angle);
    probe.textContent = `${probeText(p, {
      at: `${gapLabel(at.x, u)} along, ${Math.round(angle)}° around`,
      name: (i) => vessel.attachments[i].attachmentName,
      stress: (mpa) => `${S(mpa, 1)} ${u.stress}`,
      length: (mm) => gapLabel(mm, u),
      governing: (i) => { const g = check.rows[i].governing; return g ? `${S(g.stressIntensity, 2)} ${u.stress} at ${g.location}, ${g.name}` : 'not calculated'; },
    })}${feText}`;
  }
  unrolled.addEventListener('pointermove', readProbe);
  unrolled.addEventListener('pointerdown', readProbe);
  unrolled.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse' && !drag) probe.textContent = PROBE_IDLE; });
  const feMapSlot = $('[data-slot="feMap"]');
  feMapSlot.addEventListener('pointermove', readProbe);
  feMapSlot.addEventListener('pointerdown', readProbe);
  feMapSlot.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') probe.textContent = PROBE_IDLE; });

  unrolled.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('[data-move]') || event.button !== 0 || drag) return;
    // Where attachments overlap, the selected one is grabbed first.
    const under = doc.elementsFromPoint?.(event.clientX, event.clientY) ?? [];
    const el = under.map((e) => e.closest?.('[data-move]')).find((m) => m && Number(m.dataset.move) === vessel.active)
      ?? event.target.closest('[data-move]');
    event.preventDefault();
    const index = Number(el.dataset.move);
    if (index !== vessel.active) selectAttachment(index);
    const layout = layoutNow();
    const at = pointerAt(event, layout);
    $(`[data-move="${vessel.active}"]`)?.focus({ preventScroll: true });
    if (!at) return;
    const p = positionOf(layout, state);
    drag = {
      pointerId: event.pointerId, span: layout.span, layout, how: null, moved: false,
      down: { x: event.clientX, y: event.clientY }, grab: { x: p.x - at.x, y: p.y - at.y }, anchor: { x: p.x, y: p.y },
      start: { station: state.attachmentStation, angle: state.attachmentAngle },
    };
    try { unrolled.setPointerCapture(event.pointerId); } catch { /* a pointer that is already up: the drag ends on pointerup anyway */ }
  });
  unrolled.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    // A click that wobbles a pixel or two does not move anything.
    if (!drag.moved && Math.hypot(event.clientX - drag.down.x, event.clientY - drag.down.y) < 4) return;
    const at = pointerAt(event, drag.layout);
    if (!at) return;
    const res = snapMove({ x: at.x + drag.grab.x, y: at.y + drag.grab.y }, {
      ...snapOptions(drag.layout), anchor: drag.anchor, lock: event.shiftKey, snap: snapOn && !event.altKey,
    });
    const same = drag.moved && res.x === Number(state.attachmentStation) && res.y === cleanAngle(state.attachmentAngle)
      && JSON.stringify(res.how) === JSON.stringify(drag.how?.how);
    drag.moved = true;
    drag.how = res;
    if (!same) moveTo(res.x, res.y);
  });
  /** The end of a drag: kept, or with Esc (or a cancelled pointer) put back where it started. */
  function endDrag(cancel) {
    const d = drag;
    drag = null;
    if (unrolled.hasPointerCapture?.(d.pointerId)) unrolled.releasePointerCapture(d.pointerId);
    if (!d.moved) { render(); return; }
    // A drag put back ends where it started, so it leaves no step.
    if (cancel) { editKey = `drag ${vessel.active}`; moveTo(d.start.station, d.start.angle); } else render();
    history?.seal();
    announce(cancel ? `Move cancelled. ${positionText(layoutNow(), state)}` : `Moved. ${positionText(layoutNow(), state)}`);
  }
  unrolled.addEventListener('pointerup', (event) => { if (drag && event.pointerId === drag.pointerId) endDrag(false); });
  unrolled.addEventListener('pointercancel', (event) => { if (drag && event.pointerId === drag.pointerId) endDrag(true); });
  unrolled.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drag) { event.preventDefault(); endDrag(true); return; }
    const el = event.target.closest?.('[data-move]');
    if (!el || drag) return;
    const index = Number(el.dataset.move);
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (index !== vessel.active) selectAttachment(index);
      return;
    }
    const step = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['y', -1], ArrowDown: ['y', 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    if (index !== vessel.active) selectAttachment(index);
    const layout = layoutNow();
    const fine = snapOptions(layout).fine;
    const at = positionOf(layout, state);
    let { x, y } = at;
    const [axis, dir] = step;
    // To the next grid line, or with Shift a small step (1 mm or 0.1 in along, 1° around).
    if (axis === 'x') x = clean(Math.min(Math.max(event.shiftKey ? x + dir * fine.x : nextGridLine(x, layout.grid.x, dir), 0), layout.span));
    else y = clean(wrapAngle(event.shiftKey ? y + dir * fine.y : nextGridLine(y, layout.grid.y, dir)));
    // Up and down change the angle only: an attachment with no position along yet keeps none.
    moveTo(axis === 'x' || at.placed ? x : state.attachmentStation, y);
    announce(positionText(layoutNow(), state));
  });

  // Shared drawing step K2: Ctrl+Z undoes and Ctrl+Y (or Ctrl+Shift+Z) redoes, anywhere in this panel or on the
  // page around it while the panel is shown. In a box being typed in, the box's own undo works as usual.
  bindUndoKeys(doc, host, { undo: undoStep, redo: redoStep });

  $('[data-role="vessel-fe"]').addEventListener('toggle', () => renderVesselFe());
  // Roadmap 3.4b: every attachment in one model, loaded the first time it is opened.
  $('[data-role="whole-shell"]').addEventListener('toggle', async (event) => {
    if (!event.target.open || wholeShell) { wholeShell?.refresh(); return; }
    const slot = $('[data-slot="wholeShell"]');
    try {
      const { mountWholeShell } = await import('../vessel-mesh/whole-shell-panel.js');
      wholeShell ??= mountWholeShell(slot, { getVessel: () => vessel, stress: (mpa) => S(mpa, 2), unit: () => U().stress, announce });
    } catch { slot.innerHTML = '<p class="wrc__help">This part could not be loaded. Check the connection, then close it and open it again.</p>'; }
  });

  // Canvas A6: the 3-D preview's code is fetched the first time it is opened, so the first load does not grow.
  $('[data-role="preview3d"]').addEventListener('toggle', async (event) => {
    if (!event.target.open) return;
    if (preview3d) { preview3d.update(allCases(), vessel.active); return; }
    const slot = $('[data-slot="preview3d"]');
    slot.innerHTML = '<p class="vsketch__empty" data-role="preview3d-loading">Loading the 3-D preview…</p>';
    try {
      const { createVesselPreview } = await import('./vessel-3d.js');
      preview3d = createVesselPreview(slot);
      preview3d.update(allCases(), vessel.active);
    } catch {
      slot.innerHTML = '<p class="vsketch__empty" data-role="preview3d-error">The 3-D preview could not be loaded. Check the connection, then close and open "3-D preview" again.</p>';
    }
  });

  // Roadmap 2.1: the lug sent back from the Local modeller is already in the saved vessel; say what changed.
  const arrival = takeArrival('wrc-lug');
  if (arrival) {
    const box = $('[data-slot="modellerNote"]');
    box.hidden = false;
    box.innerHTML = `<p class="wrc__help" data-role="lug-from-modeller"><strong>${escapeHtml(arrival.note)}</strong> <button type="button" data-act="modellerBack">Put the vessel back as it was</button></p>`;
  }
  writeForm();
  render();

  /** The case as the stress categories read it: the form, with the active load case's type. */
  function activeInput() { return { ...state, loadType: activeCase().loadType }; }
  function reportHtml(r) {
    // Include the FE cross-check only when it was run on the current inputs.
    const currentFe = fe?.status === 'done' && fe.key === feKey()
      ? { caseName: activeCase().name, reference: fe.reference, result: fe.result }
      : null;
    if (currentFe) currentFe.categories = feCategoriesHtml({ input: activeInput(), ...currentFe });
    return buildWrcReportHtml(r, {
      appVersion: typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '',
      fe: currentFe,
      vessel: {
        name: state.attachmentName, count: vessel.attachments.length, others: otherCases(), spacing: spacingSentence(allCases(), checks, vessel.active),
        global: usesGlobal(state) ? { axes: state.axes, angle: state.attachmentAngle, cases: state.loadCases } : null,
      },
    });
  }
  /** Stage B1: every attachment in one report; the FE cross-check goes in when it was run on the current inputs. */
  function vesselReportHtml() {
    const currentFe = fe?.status === 'done' && fe.key === feKey()
      ? { index: vessel.active, caseName: activeCase().name, reference: fe.reference, result: fe.result }
      : null;
    return buildVesselReportHtml(sync(), { appVersion: typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '', fe: currentFe, feResults: new Map(feCache), feCategories: feCategoriesHtml });
  }
  function printReport(r) { printHtml(reportHtml(r), `${slug(state.title)}-wrc537-report.html`); }
  function printHtml(html, fallbackName) {
    const win = doc.defaultView.open('', '_blank');
    if (!win) { downloadFile(fallbackName, html, 'text/html'); return; }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  }
  function downloadFile(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = doc.createElement('a');
    a.href = url;
    a.download = name;
    doc.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    getState: () => cloneCase(state),
    getVessel: () => cloneCase(sync()),
    getResult: () => result,
    getBatch: () => batch,
    getFe: () => fe,
    /** Phase 7.1: the vessel FE queue: whether it runs, and how many FE results are kept for this session. */
    getVesselFe: () => ({ running: Boolean(vfe), kept: feCache.size }),
    /** Phase 7.3: a copy of the FE results kept (run key → result), for the reports; they keep only runs on the current inputs. */
    getVesselFeResults: () => new Map(feCache),
    /** Roadmap 1.2: writes an FE result's stress categories for a report. */
    getFeCategories: () => feCategoriesHtml,
    /** Phase 6: the shell-FE cross-check if it was run on the current inputs (as the vessel report uses it), else null. */
    getCurrentFe: () => (fe?.status === 'done' && fe.key === feKey()
      ? { index: vessel.active, caseName: activeCase().name, reference: fe.reference, result: fe.result }
      : null),
    setCase,
    setVessel,
    destroy() { clearTimeout(announceTimer); wholeShell?.destroy(); host.replaceChildren(); host.classList.remove('wrc', 'kit'); },
  };
}

function attachmentNoun(c) {
  if (isTrunnion(c)) return 'trunnion';
  if (isRectangular(c)) return 'lug';
  return 'nozzle';
}

/** Plain text for the FE model's own refusals; anything else is shown as it came. */
const FE_ERROR_TEXT = Object.freeze({
  PATCH_OUTSIDE_CYLINDER: 'The FE model needs room around the attachment that does not fit between the cylinder ends. Move the attachment away from the end, or give a longer cylinder.',
  PATCH_WRAPS_CIRCUMFERENCE: 'The attachment is too large around the shell for the FE model.',
});
function feErrorText(message) {
  const key = Object.keys(FE_ERROR_TEXT).find((k) => String(message).includes(k));
  return key ? FE_ERROR_TEXT[key] : message;
}

/** The Table 7/8 interpolation spread of one location (roadmap PL-01), as one line under the governing value. */
function spreadHtml(location, padded, u) {
  const sp = location.result.factorSpread;
  const skipped = sp.corners.filter((c) => c.skipped).length;
  const where = padded ? ` ${escapeHtml(location.label.toLowerCase())}` : '';
  if (!Number.isFinite(sp.low)) {
    return `<p class="wrc__spread wrc__spread--wide" data-location="${location.id}">Table 7/8 interpolation spread${where}: not available, every corner run was outside the method.</p>`;
  }
  return `<p class="wrc__spread${sp.wide ? ' wrc__spread--wide' : ''}" data-location="${location.id}" title="The lug run again with the printed Table 7/8 rows on each side of the interpolation instead (lower or upper β1/β2 row × lower or upper γ row). Not a proven bound.">
    Table 7/8 interpolation spread${where}: <b>${stressText(sp.low, 2, u)}–${stressText(sp.high, 2, u)} ${u.stress}</b> with the nearest printed rows instead
    (${fmt(100 * sp.width, 1)}% of ${stressText(location.result.governing.stressIntensity, 2, u)} ${u.stress}${sp.wide ? ', wide: check it by FE or a benchmark' : ''})${skipped ? `; ${skipped} of ${sp.corners.length} corner runs were outside the method` : ''}.</p>`;
}

const TERM_LABEL = Object.freeze({
  Pmem_AB: 'P membrane, A/B', Pmem_CD: 'P membrane, C/D', Pbend_AB: 'P bending, A/B', Pbend_CD: 'P bending, C/D',
  Mcmem: 'Mc membrane', Mcbend: 'Mc bending', Mlmem: 'ML membrane', Mlbend: 'ML bending',
});
/** The equivalent β of each term of a rectangular attachment (WRC 537 §4.2.2), loads that are not zero only. */
function rectTermsTable(r, locationId) {
  const rows = ['circ', 'long'].flatMap((family) => Object.entries(r.provenance[family])
    .filter(([, p]) => !p.unused)
    .map(([key, p]) => `<tr><td>${family === 'circ' ? 'σφ' : 'σx'}: ${TERM_LABEL[key]}</td><td>${escapeHtml(p.figure)}</td><td>${fmt(p.beta, 4)}</td><td>${p.tableFactor ? `${p.tableFactor.kind} ${fmt(p.tableFactor.value, 3)}` : '—'}${p.factorApproximate ? ' <small>(approx.)</small>' : ''}</td><td>${escapeHtml(p.basis)}</td></tr>`));
  if (!rows.length) return '';
  return `<table class="wrc__table wrc__terms" data-location="${locationId}"><thead><tr><th>Term</th><th>Curve</th><th>β used</th><th>Table factor</th><th>Basis</th></tr></thead>
    <tbody>${rows.join('')}</tbody><caption>Rectangular attachment: β1 = ${fmt(r.rectangular.beta1, 4)}, β2 = ${fmt(r.rectangular.beta2, 4)}, β1/β2 = ${fmt(r.rectangular.ratio, 3)}. Each term is read on its curve at its own β, and that β is used in its stress formula.</caption></table>`;
}

/** A derived value. Out of range, its allowed range is written out too: a tooltip alone is lost on a tablet. */
function chip(label, value, tone = '', title = '') {
  return `<div class="wrc__chip ${tone ? `wrc__chip--${tone}` : ''}" title="${title}"><span>${label}</span><b>${value}</b>${tone === 'bad' && title ? `<em>${title}</em>` : ''}</div>`;
}
function cloneCase(c) { return JSON.parse(JSON.stringify(c)); }
function ratioCell(item) {
  return `<span class="${item.pass ? 'wrc__ok' : 'wrc__bad'}">${fmt(item.ratio, 2)} ${item.pass ? 'pass' : 'FAIL'}</span>`;
}
function slug(text) { return (String(text || 'wrc-case').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'wrc-case').slice(0, 60); }
function escapeHtml(text) { return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
