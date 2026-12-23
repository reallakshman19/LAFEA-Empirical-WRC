/** One falsifier at a time, for runFalsifiersInParallel (falsify-parallel.mjs). */
import { falsify } from './falsify.mjs';
import { serveJobs } from './parallel.mjs';

serveJobs(({ check, mutations }) => falsify(check, mutations));
