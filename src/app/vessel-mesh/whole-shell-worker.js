/**
 * Web Worker for "Solve the whole shell" (whole-shell.js), off the main thread, one model at a time.
 * In: { jobs }. Out, for each job in order: { start: id }, then { done: id, result } or { failed: id, error }; last { finished: true }.
 */
import { solveVesselFe } from './vessel-fe.js';
import { slimResult } from './whole-shell.js';

self.onmessage = (event) => {
  for (const { id, input, level } of event.data.jobs) {
    self.postMessage({ start: id });
    try {
      self.postMessage({ done: id, result: slimResult(solveVesselFe(input, { level })) });
    } catch (error) {
      self.postMessage({ failed: id, error: String(error?.message ?? error) });
    }
  }
  self.postMessage({ finished: true });
};
