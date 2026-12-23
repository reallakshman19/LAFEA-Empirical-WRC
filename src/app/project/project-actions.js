/**
 * Phase 6 (PL-10): the "Project" menu in the app bar: open and save one project file for both tabs, print one
 * report, and export the tables as CSV. Glue between the menu and the two tabs; the file format is in
 * project-file.js, the report in project-report.js and the CSV in csv-export.js (both loaded on first use).
 *
 * `getCalculator()` returns the WRC panel (mounting it if needed). `getLafea()` returns the LAFEA tab's handle or
 * null; when the LAFEA tab was never opened, the plate inputs are read and written in browser storage
 * (plate-store.js), so the LAFEA workbench is not downloaded just to save or open a project.
 */
import { buildProject, projectFileName, readProject, samePlate } from './project-file.js';
import { readStoredPlate, writeStoredPlate } from './plate-store.js';

export const OPEN_CONFIRM_TEXT = 'Opening a project replaces the vessel, the pipe shoe, the pipe trunnion, the bare pipe and the plate inputs on this page. Continue?';

export function createProjectActions({ doc, getCalculator, getLafea, getShoe = () => null, getTrunnion = () => null, getBarePipe = () => null, appVersion = '' }) {
  const lafeaLoaded = () => Boolean(getLafea()?.isLoaded?.());

  async function currentPlate() {
    if (lafeaLoaded()) return getLafea().getPlateInput();
    return readStoredPlate();
  }
  async function plateResult() {
    return lafeaLoaded() ? (await getLafea().whenReady()).getPlateResult() : null;
  }

  /** The project for the current inputs (a plain object, ready for JSON). */
  async function snapshot() {
    return buildProject({ vessel: getCalculator().getVessel(), plate: await currentPlate(), shoe: getShoe()?.getCase() ?? null, trunnion: getTrunnion()?.getCase() ?? null, barePipe: getBarePipe()?.getCase() ?? null, appVersion });
  }

  /** Apply a parsed file (project, vessel or case). Returns what was read. */
  async function apply(parsed) {
    return applyRead(readProject(parsed));
  }
  async function applyRead(read) {
    getCalculator().setVessel(read.vessel);
    if (read.shoe) getShoe()?.setCase(read.shoe);
    if (read.trunnion) getTrunnion()?.setCase(read.trunnion);
    if (read.barePipe) getBarePipe()?.setCase(read.barePipe);
    if (read.hasPlateSection) {
      if (lafeaLoaded()) (await getLafea().whenReady()).setPlateInput(read.plate);
      else writeStoredPlate(read.plate);
    }
    return read;
  }

  async function reportHtml() {
    const { buildProjectReportHtml } = await import('./project-report.js');
    const calculator = getCalculator();
    return buildProjectReportHtml({
      vessel: calculator.getVessel(), fe: calculator.getCurrentFe(), feResults: calculator.getVesselFeResults?.() ?? null, feCategories: calculator.getFeCategories?.(), plate: await currentPlate(), plateResult: await plateResult(), appVersion,
    });
  }

  async function csvFiles() {
    const { projectCsvFiles } = await import('./csv-export.js');
    const vessel = getCalculator().getVessel();
    const base = projectFileName(vessel.shell?.title).replace(/\.lafea-project\.json$/u, '');
    const plate = await currentPlate();
    const result = await plateResult();
    return projectCsvFiles({ vessel, plateResult: result && plate && samePlate(plate, result.input) ? result : null, baseName: base });
  }

  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = doc.createElement('a');
    a.href = url;
    a.download = name;
    doc.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printHtml(html, fallbackName) {
    const win = doc.defaultView.open('', '_blank');
    if (!win) { download(fallbackName, html, 'text/html'); return; }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  }

  /** The menu element for the app bar. */
  function createMenu() {
    const menu = doc.createElement('details');
    menu.className = 'app-project';
    menu.dataset.role = 'project-menu';
    menu.innerHTML = `<summary class="app-project__summary">Project</summary>
<div class="app-project__list" role="group" aria-label="Project">
  <button type="button" data-project-act="open">Open project…</button>
  <button type="button" data-project-act="save">Save project</button>
  <button type="button" data-project-act="report">Print project report</button>
  <button type="button" data-project-act="csv">Export tables (CSV)</button>
  <p class="app-project__note">One file for everything: the vessel (WRC), the pipe shoe, the pipe trunnion, the bare pipe and the plate (LAFEA), inputs only. Opens vessel and case files too.</p>
  <input type="file" accept=".json,application/json" data-project-file hidden>
</div>`;
    const fileInput = menu.querySelector('[data-project-file]');
    menu.addEventListener('click', async (event) => {
      const act = event.target.closest('[data-project-act]')?.dataset.projectAct;
      if (!act) return;
      try {
        if (act === 'open') { fileInput.click(); return; }
        if (act === 'save') {
          const project = await snapshot();
          download(projectFileName(project.wrc.vessel.shell?.title), JSON.stringify(project, null, 2), 'application/json');
        }
        if (act === 'report') {
          const title = projectFileName(getCalculator().getVessel().shell?.title).replace(/\.lafea-project\.json$/u, '');
          printHtml(await reportHtml(), `${title}-project-report.html`);
        }
        if (act === 'csv') for (const file of await csvFiles()) download(file.name, file.text, 'text/csv');
        menu.open = false;
      } catch (error) {
        globalThis.alert?.(`Could not ${act === 'csv' ? 'export the tables' : `${act} the project`}: ${error.message}`);
      }
    });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      try {
        // Read and check the file first, so a wrong file is refused before anything is asked or replaced.
        const read = readProject(JSON.parse(await file.text()));
        if (globalThis.confirm && !globalThis.confirm(OPEN_CONFIRM_TEXT)) return;
        await applyRead(read);
        menu.open = false;
      } catch (error) {
        globalThis.alert?.(`Could not open the file: ${error.message}`);
      }
    });
    return menu;
  }

  return Object.freeze({ snapshot, apply, reportHtml, csvFiles, createMenu });
}
