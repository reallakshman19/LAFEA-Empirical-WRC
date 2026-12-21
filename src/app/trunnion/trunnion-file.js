/**
 * The pipe trunnion's section of the project file (project-file.js), and back: the case's inputs only, results are
 * recomputed on opening. No imports, so the project file stays light in the first load; the tab normalises the case
 * (trunnion-case.js normalizeTrunnionCase) when it takes it.
 */
export const TRUNNION_CASE_SCHEMA = 'lafea-emp-app/pipe-trunnion/v1';

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const GROUPS = Object.freeze(['pipe', 'trunnion', 'pad', 'design', 'loads', 'weld']);

/** The section for a case (a copy). */
export function trunnionCaseFile(c) {
  if (!isPlainObject(c)) throw new TypeError('A trunnion section needs the case.');
  return { schema: TRUNNION_CASE_SCHEMA, case: JSON.parse(JSON.stringify(c)) };
}

/** The case from a section, checked for shape; throws an Error with a plain message. */
export function trunnionCaseFromFile(file) {
  if (!isPlainObject(file) || file.schema !== TRUNNION_CASE_SCHEMA || !isPlainObject(file.case)) {
    throw new Error('it is not a pipe trunnion case.');
  }
  for (const group of GROUPS) {
    if (file.case[group] !== undefined && !isPlainObject(file.case[group])) throw new Error(`its ${group} part is not a set of inputs.`);
  }
  return JSON.parse(JSON.stringify(file.case));
}
