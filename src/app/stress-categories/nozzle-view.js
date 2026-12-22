/** What the WRC 537 tab draws under an FE result, loaded with the first one: the convergence plots and the stress categories. */
import './stress-categories.css';
import { categoriesHtml, categoriesReportHtml } from './category-view.js';
import { unitSystem } from '../wrc/wrc-units.js';
import { nozzleCategories, nozzleVerdictId } from './nozzle-categories.js';

export { convergenceHtml } from '../convergence/convergence-view.js';

const verdictFrom = (result) => (item) => result.convergence?.items.find((i) => i.id === nozzleVerdictId(item))?.judged;
export function nozzleCategoriesHtml({ input, reference, result, units, judging }) {
  return categoriesHtml(nozzleCategories({ input, reference, result }), { units, judging, verdictOf: verdictFrom(result) });
}
/** For the reports, in the case's units. */
export function nozzleCategoriesReportHtml({ input, reference, result }) {
  return categoriesReportHtml(nozzleCategories({ input, reference, result }), { units: unitSystem(input), verdictOf: verdictFrom(result) });
}
