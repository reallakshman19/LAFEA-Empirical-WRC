/**
 * The bare pipe's section of the project file (project-file.js), and back: the case's inputs only, results are
 * recomputed on opening. No imports, so the project file stays light in the first load; the tab normalises the case
 * (barepipe-case.js normalizeBarePipeCase) when it takes it.
 */
export const BARE_PIPE_CASE_SCHEMA = 'lafea-emp-app/bare-pipe/v1';

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const GROUPS = Object.freeze(['pipe', 'pad', 'bearing', 'load', 'design']);

/** The section for a case (a copy). */
export function barePipeCaseFile(c) {
  if (!isPlainObject(c)) throw new TypeError('A bare pipe section needs the case.');
  return { schema: BARE_PIPE_CASE_SCHEMA, case: JSON.parse(JSON.stringify(c)) };
}

/** The case from a section, checked for shape; throws an Error with a plain message. */
export function barePipeCaseFromFile(file) {
  if (!isPlainObject(file) || file.schema !== BARE_PIPE_CASE_SCHEMA || !isPlainObject(file.case)) {
    throw new Error('it is not a bare pipe case.');
  }
  for (const group of GROUPS) {
    if (file.case[group] !== undefined && !isPlainObject(file.case[group])) throw new Error(`its ${group} part is not a set of inputs.`);
  }
  return JSON.parse(JSON.stringify(file.case));
}
